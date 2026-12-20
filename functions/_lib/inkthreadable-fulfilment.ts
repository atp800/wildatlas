import type { Resend } from 'resend';
import { createInkthreadableClient, InkthreadableApiError } from '../../scripts/lib/inkthreadable-client.mjs';
import { inkthreadableOrderDesigns } from '../../src/lib/inkthreadable-designs.mjs';
import { shippingCountry } from '../../src/lib/shipping.ts';
import { inkthreadableShippingMethods } from './inkthreadable-config.ts';
import { markFullyShipped, type ShopDb } from './shop-orders.ts';

const HOUR = 3600;
type Inkthreadable = ReturnType<typeof createInkthreadableClient>;
type Options = {
  since: string;
  routes: ReturnType<typeof inkthreadableShippingMethods>;
  pilotOrder?: string;
  brandName?: string;
};
type Job = { id: string; order_id: string; submission_reference: string; external_order_id: string | null;
  status: string; checked_at: number; attempted_at: number | null };
type Line = { id: string; supplier_sku: string | null; designs: string | null; quantity: number };
type Order = { email: string | null; order_number: string; recipient_name: string | null;
  shipping_address: string | null; shipping_phone: string | null; payment_status: string };
type Address = { country?: string; line1?: string; line2?: string; city?: string; state?: string; postal_code?: string };
class FulfilmentHold extends Error {}

const time = (seconds: number) => new Date(seconds * 1000).toISOString();
const clean = (value: unknown) => typeof value === 'string' ? value.trim() : '';

async function write(db: ShopDb, ...statements: Parameters<ShopDb['batch']>[0]) {
  if ((await db.batch(statements)).some(result => !result.success)) throw new Error('Could not persist Inkthreadable fulfilment');
}

function submission(job: Job, order: Order, lines: Line[], options: Options) {
  let address: Address;
  try { address = JSON.parse(order.shipping_address ?? 'null') ?? {}; }
  catch { throw new FulfilmentHold('Invalid customer shipping address'); }
  const country = shippingCountry(address.country);
  const method = country && options.routes.get(country);
  if (!country || !method) throw new FulfilmentHold('No reviewed Inkthreadable shipping route for the order destination');
  const [firstName, ...lastName] = clean(order.recipient_name).split(/\s+/);
  if (!firstName || !clean(address.line1) || !clean(address.city) || !clean(address.postal_code) ||
      !clean(order.shipping_phone) || (['US','CA','AU'].includes(country) && !clean(address.state))) {
    throw new FulfilmentHold('Incomplete shipping address or phone for Inkthreadable');
  }
  const items = lines.map(line => {
    if (!line.designs) throw new FulfilmentHold('An Inkthreadable item has no artwork saved at checkout');
    let designs;
    try { designs = inkthreadableOrderDesigns(line.designs); }
    catch { throw new FulfilmentHold('An Inkthreadable item has invalid artwork or decoration settings saved at checkout'); }
    return { pn: clean(line.supplier_sku), quantity: line.quantity, designs };
  });
  return {
    external_id: job.submission_reference,
    ...(options.brandName ? { brandName: options.brandName } : {}),
    shipping_address: {
      firstName, lastName: lastName.join(' '), address1: clean(address.line1), address2: clean(address.line2),
      city: clean(address.city), county: clean(address.state), postcode: clean(address.postal_code),
      country: new Intl.DisplayNames('en', { type: 'region' }).of(country), phone1: clean(order.shipping_phone),
    },
    shipping: { shippingMethod: method }, items,
  };
}

function matchesItems(items: unknown, lines: Line[]) {
  if (!Array.isArray(items)) return false;
  const totals = new Map<string, number>();
  for (const line of lines) {
    const code = clean(line.supplier_sku);
    totals.set(code, (totals.get(code) ?? 0) + line.quantity);
  }
  for (const item of items) {
    const code = clean(item?.pn);
    const quantity = /^\d+$/.test(String(item?.quantity)) ? Number(item.quantity) : 0;
    const remaining = totals.get(code) ?? 0;
    if (!Number.isSafeInteger(quantity) || quantity <= 0 || quantity > remaining) return false;
    totals.set(code, remaining - quantity);
  }
  return [...totals.values()].every(quantity => quantity === 0);
}

function issue(db: ShopDb, job: Job, status: string, message: string | null = null) {
  return write(db, db.prepare('UPDATE supplier_orders SET status=? WHERE id=?').bind(status, job.id),
    db.prepare('UPDATE inkthreadable_fulfilment SET issue=? WHERE supplier_order_id=?').bind(message, job.id));
}

async function recordDispatch(db: ShopDb, job: Job, lines: Line[], detail: { shippedAt: string; tracking: string }) {
  const id = 'ink-shipment:' + job.id;
  if (await db.prepare(`SELECT 1 FROM order_items i JOIN shipment_items si ON si.order_item_id=i.id
    WHERE i.order_id=? AND i.supplier_ref='inkthreadable' AND i.fulfilment_type='physical' AND si.shipment_id<>? LIMIT 1`)
    .bind(job.order_id, id).first()) throw new FulfilmentHold('An Inkthreadable shipment was already recorded outside this job');
  await write(db,
    db.prepare(`INSERT INTO shipments (id,order_id,supplier_order_id,tracking_number,status,shipped_at)
      VALUES (?,?,?,?,'shipped',?) ON CONFLICT(id) DO NOTHING`).bind(id, job.order_id, job.id, detail.tracking, detail.shippedAt),
    ...lines.map(line => db.prepare('INSERT INTO shipment_items VALUES (?,?,?) ON CONFLICT DO NOTHING')
      .bind(id, line.id, line.quantity)),
    markFullyShipped(db, job.order_id),
    db.prepare(`UPDATE supplier_orders SET status='dispatch_email' WHERE id=?`).bind(job.id));
}

async function sendDispatch(db: ShopDb, job: Job, order: Order, resend: Resend, now: number) {
  if (!clean(order.email)) throw new FulfilmentHold('Missing customer email for Inkthreadable dispatch');
  const id = 'ink-shipment:' + job.id;
  const shipped = await db.prepare(`UPDATE shipments SET dispatch_email_started_at=COALESCE(dispatch_email_started_at,?)
    WHERE id=? AND dispatch_email_sent_at IS NULL AND (dispatch_email_started_at IS NULL OR dispatch_email_started_at>?)
    RETURNING tracking_number`).bind(now, id, now - 23 * HOUR).first<{tracking_number: string}>();
  if (!shipped) {
    const sent = await db.prepare('SELECT 1 FROM shipments WHERE id=? AND dispatch_email_sent_at IS NOT NULL').bind(id).first();
    if (sent) { await issue(db, job, 'shipped'); return; }
    throw new FulfilmentHold('Check Resend before manually sending the Inkthreadable dispatch email');
  }
  try {
    const { data, error } = await resend.emails.send({ from: 'Wild Atlas <orders@wildatlas.org>', to: order.email!,
      subject: `Wild Atlas order ${order.order_number} — print-on-demand items shipped`,
      text: `The print-on-demand items in your Wild Atlas order have shipped.\nOrder: ${order.order_number}\nTracking number: ${shipped.tracking_number}`,
    }, { idempotencyKey: 'inkthreadable-dispatch/' + job.order_id });
    if (error || !data?.id) return;
  } catch { return; } // An unsettled send uses the same key and payload on the next pass.
  await write(db, db.prepare('UPDATE shipments SET dispatch_email_sent_at=? WHERE id=?').bind(now, id),
    db.prepare(`UPDATE supplier_orders SET status='shipped' WHERE id=?`).bind(job.id),
    db.prepare('UPDATE inkthreadable_fulfilment SET issue=NULL WHERE supplier_order_id=?').bind(job.id));
}

async function processJob(db: ShopDb, supplier: Inkthreadable, resend: Resend, job: Job, options: Options, now: number, revision: number) {
  const order = await db.prepare('SELECT * FROM orders WHERE id=?').bind(job.order_id).first<Order>();
  if (!order) throw new FulfilmentHold('Missing customer order');
  if (job.status === 'dispatch_email') {
    if (!['paid', 'partially_refunded'].includes(order.payment_status)) throw new FulfilmentHold('Customer payment changed after shipment');
    await sendDispatch(db, job, order, resend, now);
    return;
  }
  const {results: lines} = await db.prepare(`SELECT i.id,i.supplier_sku,i.quantity,a.designs FROM order_items i
    LEFT JOIN inkthreadable_order_artwork a ON a.order_item_id=i.id
    WHERE i.order_id=? AND i.supplier_ref='inkthreadable' AND i.fulfilment_type='physical' ORDER BY i.id`).bind(job.order_id).all<Line>();
  if (!lines.length || lines.some(line => !clean(line.supplier_sku))) throw new FulfilmentHold('Missing Inkthreadable part number');

  if (job.attempted_at === null) {
    const body = submission(job, order, lines, options);
    // A committed attempt permits one POST. The supplier does not document an idempotent POST or a separate payment step.
    const claimed = await db.prepare(`UPDATE inkthreadable_fulfilment SET attempted_at=? WHERE supplier_order_id=?
      AND attempted_at IS NULL AND checked_at=? AND EXISTS (
        SELECT 1 FROM orders o WHERE o.id=? AND o.payment_status='paid' AND o.fulfilment_status IN ('unfulfilled','partially_fulfilled')
        AND NOT EXISTS (SELECT 1 FROM refunds r WHERE r.order_id=o.id AND r.status IN ('pending','requires_action'))
        AND NOT EXISTS (SELECT 1 FROM order_items i JOIN shipment_items si ON si.order_item_id=i.id
          WHERE i.order_id=o.id AND i.supplier_ref='inkthreadable' AND i.fulfilment_type='physical'))
      RETURNING supplier_order_id`).bind(now, job.id, revision, job.order_id).first();
    if (!claimed) throw new FulfilmentHold('Customer payment, refund or shipment needs review before submission');
    await issue(db, job, 'creating');
    const id = await supplier.createOrder(body);
    await write(db, db.prepare(`UPDATE supplier_orders SET external_order_id=?,status='submitted',submitted_at=? WHERE id=?`)
      .bind(id, time(now), job.id));
    return;
  }

  let orderId = job.external_order_id;
  if (!orderId) {
    const matches = await supplier.findOrder(job.submission_reference, time(job.attempted_at - 5 * 60));
    if (matches.length > 1) throw new FulfilmentHold('Several Inkthreadable orders share this reference. Review the supplier account.');
    if (!matches.length) {
      const message = 'Submission unconfirmed. Check Inkthreadable using the stored order reference.';
      if (now - job.attempted_at >= 24 * HOUR) throw new FulfilmentHold(message);
      await issue(db, job, 'submission_uncertain', message);
      return;
    }
    [orderId] = matches;
    await write(db, db.prepare('UPDATE supplier_orders SET external_order_id=? WHERE id=?').bind(orderId, job.id));
  }
  const detail = await supplier.orderDetails(orderId);
  if (detail.external_id !== job.submission_reference || !matchesItems(detail.items, lines)) {
    throw new FulfilmentHold('Inkthreadable returned a different order reference or item list');
  }
  const state = detail.status.trim().toLowerCase();
  if (detail.deleted === true || detail.deleted === 'true' || ['cancelled','canceled','refunded'].includes(state)) {
    throw new FulfilmentHold('Inkthreadable cancelled or refunded the order');
  }
  if (!['paid','partially_refunded'].includes(order.payment_status)) throw new FulfilmentHold('Customer payment changed after submission');
  const postage = String(detail.summary?.shippingPrice ?? '');
  const cost = detail.summary?.currency === 'GBP' && /^\d{1,12}(\.\d{1,2})?$/.test(postage) ? Number(postage).toFixed(2) : null;
  await write(db, db.prepare(`UPDATE supplier_orders SET submitted_at=COALESCE(submitted_at,?),shipping_cost=COALESCE(?,shipping_cost) WHERE id=?`)
    .bind(time(job.attempted_at), cost, job.id),
    ...lines.map(line => db.prepare('INSERT INTO supplier_order_items VALUES (?,?,?) ON CONFLICT DO NOTHING')
      .bind(job.id, line.id, line.quantity)));
  if (state === 'shipped' || state === 'delivered') {
    const rawTracking = detail.shipping?.trackingNumber;
    const tracking = Number.isSafeInteger(rawTracking) ? String(rawTracking) : clean(rawTracking);
    if (!tracking || tracking.length > 200 || /[\r\n]/.test(tracking)) {
      await issue(db, job, 'missing_tracking', 'Inkthreadable reports dispatch but has supplied no usable tracking number');
      return;
    }
    const parsed = Date.parse(detail.shipping?.shiped_at ?? detail.shipping?.shipped_at ?? '');
    await recordDispatch(db, job, lines, { tracking, shippedAt: Number.isFinite(parsed) ? new Date(parsed).toISOString() : time(now) });
    await sendDispatch(db, job, order, resend, now);
  } else if (state === 'internal order query') {
    await issue(db, job, 'supplier_query', 'Inkthreadable placed this order on hold');
  } else if (state === 'received' && !detail.payment?.paid_at) {
    const unpaid = now - job.attempted_at >= 2 * HOUR;
    await issue(db, job, unpaid ? 'awaiting_payment' : 'submitted', unpaid ? 'Check the Inkthreadable credit balance or pay this order in the dashboard' : null);
  } else if (['paid','in progress','stock allocation','printing','quality control','part shipped','part-shipped','partially shipped'].includes(state) ||
      (state === 'received' && detail.payment?.paid_at)) {
    await issue(db, job, 'paid');
  } else {
    throw new FulfilmentHold('Unrecognised Inkthreadable order status');
  }
}

export async function runInkthreadableFulfilment(db: ShopDb, supplier: Inkthreadable, resend: Resend, options: Options,
  clock = () => Math.floor(Date.now() / 1000)) {
  const pilot = options.pilotOrder ?? null;
  await write(db, db.prepare(`INSERT INTO supplier_orders (id,order_id,supplier_ref,submission_reference,status,currency)
    SELECT 'ink:'||o.id,o.id,'inkthreadable','INK-'||o.order_number,'queued','GBP' FROM orders o
    WHERE substr(o.id,1,8)='cs_live_' AND o.payment_status='paid' AND o.fulfilment_status IN ('unfulfilled','partially_fulfilled')
      AND julianday(o.paid_at)>=julianday(?) AND (? IS NULL OR o.order_number=?)
      AND EXISTS (SELECT 1 FROM order_items i WHERE i.order_id=o.id AND i.fulfilment_type='physical' AND i.supplier_ref='inkthreadable')
      AND NOT EXISTS (SELECT 1 FROM supplier_orders s WHERE s.order_id=o.id AND s.supplier_ref='inkthreadable')
    ON CONFLICT DO NOTHING`).bind(options.since, pilot, pilot));
  await write(db, db.prepare(`INSERT INTO inkthreadable_fulfilment(supplier_order_id) SELECT id FROM supplier_orders
    WHERE substr(id,1,12)='ink:cs_live_' AND supplier_ref='inkthreadable' ON CONFLICT DO NOTHING`).bind());
  const {results: jobs} = await db.prepare(`WITH candidates AS (
    SELECT s.*, f.checked_at, f.attempted_at,
      row_number() OVER (PARTITION BY f.attempted_at IS NULL ORDER BY f.checked_at,s.id) AS position
    FROM supplier_orders s JOIN inkthreadable_fulfilment f ON f.supplier_order_id=s.id JOIN orders o ON o.id=s.order_id
    WHERE f.lease_until<=? AND s.status NOT IN ('shipped','review')
      AND (f.attempted_at IS NOT NULL OR (julianday(o.paid_at)>=julianday(?) AND (? IS NULL OR o.order_number=?)))
  ) SELECT * FROM candidates WHERE position<=CASE WHEN attempted_at IS NULL THEN 2 ELSE 4 END
    ORDER BY attempted_at IS NULL,checked_at,id`).bind(clock(), options.since, pilot, pilot).all<Job>();
  if (jobs.some(job => job.attempted_at === null)) await supplier.connect();
  for (const job of jobs) {
    const now = clock();
    const revision = Math.max(now, job.checked_at + 1);
    const claimed = await db.prepare(`UPDATE inkthreadable_fulfilment SET lease_until=?,checked_at=?
      WHERE supplier_order_id=? AND lease_until<=? AND checked_at=? RETURNING supplier_order_id`)
      .bind(now + 10 * 60, revision, job.id, now, job.checked_at).first();
    if (!claimed) continue;
    try {
      await processJob(db, supplier, resend, job, options, now, revision);
    } catch (error) {
      if (error instanceof FulfilmentHold) await issue(db, job, 'review', error.message);
      else if (error instanceof InkthreadableApiError) {
        const current = await db.prepare('SELECT status FROM supplier_orders WHERE id=?').bind(job.id).first<{status: string}>();
        const recovering = !job.external_order_id && (job.attempted_at === null || now - job.attempted_at < 24 * HOUR);
        await issue(db, job, recovering ? 'submission_uncertain' : job.external_order_id ? 'tracking_uncertain' : 'review',
          current?.status === 'creating' ? 'Submission unconfirmed. Check Inkthreadable using the stored order reference.' : error.message);
      } else throw error;
    } finally {
      await write(db, db.prepare('UPDATE inkthreadable_fulfilment SET lease_until=0 WHERE supplier_order_id=? AND checked_at=?')
        .bind(job.id, revision));
    }
  }
}
