import { Resend } from 'resend';
import { CJError, createCJClient } from '../../scripts/lib/cj-client.mjs';
import { shippingCountry } from '../../src/lib/shipping.ts';
import type { ShopDb } from './shop-orders.ts';

const ORDER_CAP = 10_000;
const DAY_CAP = 20_000;
const enc = new TextEncoder();
type CJ = ReturnType<typeof createCJClient>;
type Job = { id: string; order_id: string; submission_reference: string; external_order_id: string | null;
  status: string; payment_parent_id: string | null; reserved_cents: number | null; checked_at: number };
type Line = { id: string; supplier_variant_id: string | null; quantity: number };
type Destination = { country?: string; line1?: string; line2?: string; city?: string; state?: string; postal_code?: string };
type Order = { email: string | null; order_number: string; recipient_name: string | null;
  shipping_address: string | null; shipping_phone: string | null; payment_status: string };
type CJOrder = { orderId?: string; orderNum?: string; cjOrderCode?: string; isSandbox?: number; currency?: string;
  orderStatus?: string; postageAmount?: number; trackNumber?: string; trackingProvider?: string; trackingUrl?: string;
  outWarehouseTime?: string; productList?: { vid: string; quantity: number; storeLineItemId?: string; sellPrice?: number }[] };
type PaymentQuote = {
  result?: number; payId?: string; orderMoney?: number; successOrders?: string[] | null;
  interceptOrders?: unknown[]; unMatchOrderCodes?: unknown[]; unMatchProductCodes?: unknown[];
  paymentInformation?: { payableAmount?: number; actualPayment?: number; balanceDeduction?: number };
};
class FulfilmentHold extends Error {}

function cents(value: unknown) {
  const amount = String(value ?? '');
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(amount)) throw new FulfilmentHold('Missing or invalid CJ USD amount');
  return Math.round(Number(amount) * 100);
}

function exactItems(detail: CJOrder, lines: Line[]) {
  return detail.productList?.length === lines.length && lines.every(line =>
    detail.productList!.filter(x => x.storeLineItemId === line.id && x.vid === line.supplier_variant_id &&
      x.quantity === line.quantity).length === 1);
}

async function write(db: ShopDb, ...statements: Parameters<ShopDb['batch']>[0]) {
  if ((await db.batch(statements)).some(result => !result.success)) throw new Error('Could not persist CJ fulfilment');
}

export async function cjClient(db: ShopDb, apiKey: string) {
  // CJ access and refresh tokens are cached encrypted with a key derived from
  // the CJ API secret. D1 exports alone cannot be used to call CJ.
  const key = await crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', enc.encode('wildatlas-cj-cache:' + apiKey)),
    'AES-GCM', false, ['encrypt', 'decrypt']);
  let cached: unknown;
  return createCJClient({ apiKey, cache: {
    async read() {
      if (cached !== undefined) return cached;
      const row = await db.prepare('SELECT encrypted_tokens FROM cj_api_session WHERE id=1').bind()
        .first<{ encrypted_tokens: string }>();
      if (!row) return null;
      try {
        const b = Uint8Array.from(atob(row.encrypted_tokens), c => c.charCodeAt(0));
        cached = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0,12) }, key, b.slice(12))));
        return cached;
      } catch { return null; }
    },
    async write(tokens: unknown) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(tokens))));
      const payload = btoa(String.fromCharCode(...iv, ...data));
      await write(db, db.prepare(`INSERT INTO cj_api_session VALUES (1,?) ON CONFLICT(id) DO UPDATE SET
        encrypted_tokens=excluded.encrypted_tokens`).bind(payload));
      cached = tokens;
    },
  } });
}

export async function reserveCjPayment(db: ShopDb, jobId: string, payId: string, amount: number, day: string) {
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > ORDER_CAP) return false;
  return !!await db.prepare(`UPDATE cj_fulfilment SET reserved_cents=?,reserved_day=?,payment_quote_id=?
    WHERE supplier_order_id=? AND reserved_cents IS NULL AND EXISTS (
      SELECT 1 FROM supplier_orders s JOIN orders o ON o.id=s.order_id
      WHERE s.id=cj_fulfilment.supplier_order_id AND o.payment_status='paid'
        AND NOT EXISTS (SELECT 1 FROM refunds r WHERE r.order_id=o.id AND r.status IN ('pending','requires_action')))
    AND ? + (SELECT COALESCE(SUM(f.reserved_cents),0) FROM cj_fulfilment f
      WHERE f.reserved_day=? OR f.observed_paid_day IS NULL OR f.observed_paid_day>=?) <= ?
    RETURNING supplier_order_id`).bind(amount, day, payId, jobId, amount, day, day, DAY_CAP).first();
}

function quoteTotal(quote: PaymentQuote, orderCode: string) {
  if (quote?.result !== 0 || typeof quote.payId !== 'string' || !quote.payId ||
      (quote.successOrders != null && (quote.successOrders.length !== 1 || quote.successOrders[0] !== orderCode)) ||
      quote.interceptOrders?.length || quote.unMatchOrderCodes?.length || quote.unMatchProductCodes?.length) {
    throw new FulfilmentHold('CJ did not provide a complete single-order payment quote');
  }
  const payment = quote.paymentInformation;
  return { payId: quote.payId, amount: Math.max(cents(quote.orderMoney), cents(payment?.payableAmount),
    cents(payment?.actualPayment) + cents(payment?.balanceDeduction ?? 0)) };
}

async function dispatch(db: ShopDb, job: Job, order: Order, lines: Line[], detail: CJOrder, resend: Resend, now: number) {
  if (!exactItems(detail, lines) || !detail.trackNumber?.trim()) throw new FulfilmentHold('CJ shipment cannot be matched to the order lines');
  const tracking = detail.trackNumber.trim();
  let url: string | null = null;
  try { if (detail.trackingUrl && new URL(detail.trackingUrl).protocol === 'https:') url = detail.trackingUrl; } catch { /* Tracking number is enough. */ }
  const status = detail.orderStatus === 'DELIVERED' ? 'delivered' : 'shipped';
  const id = 'cj-shipment:' + job.id;
  const at = new Date(now * 1000).toISOString();
  const parsed = Date.parse((detail.outWarehouseTime ?? '').replace(' ', 'T') + 'Z');
  const shippedAt = Number.isFinite(parsed) ? new Date(parsed).toISOString() : at;
  await write(db,
    db.prepare(`INSERT INTO shipments (id,order_id,supplier_order_id,carrier,tracking_number,tracking_url,status,shipped_at,delivered_at)
      VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET carrier=excluded.carrier,
      tracking_number=excluded.tracking_number,tracking_url=excluded.tracking_url,status=excluded.status,
      delivered_at=COALESCE(shipments.delivered_at,excluded.delivered_at)`)
      .bind(id, job.order_id, job.id, detail.trackingProvider ?? null, tracking, url, status, shippedAt, status === 'delivered' ? at : null),
    ...lines.map(line => db.prepare(`INSERT INTO shipment_items VALUES (?,?,?) ON CONFLICT DO NOTHING`).bind(id, line.id, line.quantity)),
    db.prepare(`UPDATE orders SET fulfilment_status='fulfilled' WHERE id=?
      AND fulfilment_status IN ('unfulfilled','partially_fulfilled') AND NOT EXISTS (
        SELECT 1 FROM order_items i WHERE i.order_id=orders.id AND i.fulfilment_type='physical' AND i.quantity >
          (SELECT COALESCE(SUM(si.quantity),0) FROM shipment_items si JOIN shipments s ON s.id=si.shipment_id
          WHERE si.order_item_id=i.id AND s.order_id=orders.id AND s.shipped_at IS NOT NULL))`).bind(job.order_id));
  if (!order.email) throw new FulfilmentHold('Missing recipient for dispatch email');
  const attempt = await db.prepare(`UPDATE shipments SET dispatch_email_started_at=COALESCE(dispatch_email_started_at,?)
    WHERE id=? AND dispatch_email_sent_at IS NULL AND (dispatch_email_started_at IS NULL OR dispatch_email_started_at>?)
    RETURNING id`).bind(now,id,now - 23 * 3600).first();
  if (!attempt) {
    const sent = await db.prepare('SELECT 1 FROM shipments WHERE id=? AND dispatch_email_sent_at IS NOT NULL').bind(id).first();
    if (!sent) throw new FulfilmentHold('Dispatch confirmation needs manual review');
    return;
  }
  const { data, error } = await resend.emails.send({ from:'Wild Atlas <orders@wildatlas.org>', to:order.email,
    subject:`Wild Atlas order ${order.order_number} has shipped`,
    text:`Your physical order has shipped.\nOrder: ${order.order_number}\nTracking number: ${tracking}${url ? '\nTracking link: ' + url : ''}`,
  }, { idempotencyKey:'cj-dispatch/' + job.order_id });
  if (error || !data?.id) throw new FulfilmentHold('Dispatch email needs retry');
  await write(db, db.prepare('UPDATE shipments SET dispatch_email_sent_at=? WHERE id=?').bind(now,id));
}

export async function runCjFulfilment(db: ShopDb, cj: CJ, resend: Resend, since: string, origin: string,
  clock = () => Math.floor(Date.now()/1000)) {
  await write(db, db.prepare(`INSERT INTO supplier_orders
    (id,order_id,supplier_ref,submission_reference,status,currency)
    SELECT 'cj:'||o.id,o.id,'cj',o.order_number,'queued','USD' FROM orders o
    WHERE substr(o.id,1,8)='cs_live_' AND o.payment_status='paid' AND o.fulfilment_status='unfulfilled'
      AND julianday(o.paid_at)>=julianday(?)
      AND EXISTS (SELECT 1 FROM order_items i WHERE i.order_id=o.id AND i.fulfilment_type='physical' AND i.supplier_ref='cj')
      AND NOT EXISTS (SELECT 1 FROM supplier_orders s WHERE s.order_id=o.id AND s.supplier_ref='cj')
    ON CONFLICT DO NOTHING`).bind(since));
  await write(db, db.prepare(`INSERT INTO cj_fulfilment(supplier_order_id) SELECT id FROM supplier_orders
    WHERE substr(id,1,11)='cj:cs_live_' AND supplier_ref='cj' ON CONFLICT DO NOTHING`).bind());
  const {results: jobs} = await db.prepare(`SELECT s.*, f.reserved_cents,f.payment_parent_id,f.checked_at FROM supplier_orders s
    JOIN cj_fulfilment f ON f.supplier_order_id=s.id WHERE f.lease_until<=? AND s.status NOT IN ('delivered','review')
    ORDER BY f.checked_at,s.id LIMIT 1`).bind(clock()).all<Job>();
  for (const job of jobs) {
    const now = clock();
    const revision = Math.max(now, job.checked_at + 1);
    if (!await db.prepare(`UPDATE cj_fulfilment SET lease_until=?,checked_at=? WHERE supplier_order_id=? AND lease_until<=?
      AND checked_at=? RETURNING supplier_order_id`).bind(now + 600,revision,job.id,now,job.checked_at).first()) continue;
    const setStatus = (status: string) => write(db, db.prepare('UPDATE supplier_orders SET status=? WHERE id=?').bind(status,job.id));
    try {
      const order = await db.prepare('SELECT * FROM orders WHERE id=?').bind(job.order_id).first<Order>();
      if (!order) throw new FulfilmentHold('Missing customer order');
      const {results: lines} = await db.prepare(`SELECT id,supplier_variant_id,quantity FROM order_items
        WHERE order_id=? AND supplier_ref='cj' AND fulfilment_type='physical' ORDER BY id`).bind(job.order_id).all<Line>();
      if (!lines.length || lines.some(x => !x.supplier_variant_id)) throw new FulfilmentHold('Missing CJ variant mapping');
      if (job.status === 'queued') {
        if (order.payment_status !== 'paid') throw new FulfilmentHold('Customer payment changed');
        const address = JSON.parse(order.shipping_address ?? '{}') as Destination;
        const country = shippingCountry(address.country);
        if (!country || !address.postal_code || !address.city || !address.line1 || !order.recipient_name ||
          !order.shipping_phone || (['US','CA','AU'].includes(country) && !address.state)) throw new FulfilmentHold('Incomplete shipping address');
        const products = lines.map(x => ({ vid:x.supplier_variant_id, quantity:x.quantity, storeLineItemId:x.id }));
        const estimates = await cj.freight({startCountryCode:origin,endCountryCode:country,zip:address.postal_code,
          products: products.map(({vid, quantity}) => ({vid, quantity}))});
        const method = (Array.isArray(estimates) ? estimates : []).filter(x => x.logisticName && x.logisticPrice != null)
          .sort((a,b) => Number(a.totalPostageFee ?? a.logisticPrice) - Number(b.totalPostageFee ?? b.logisticPrice))[0];
        if (!method || cents(method.totalPostageFee ?? method.logisticPrice) >= ORDER_CAP) throw new FulfilmentHold('No CJ route under the cap');
        await setStatus('creating');
        const created = await cj.createOrder({orderNumber:job.submission_reference,fromCountryCode:origin,
          shippingCountryCode:country,shippingCountry:new Intl.DisplayNames('en',{type:'region'}).of(country),
          shippingZip:address.postal_code,shippingProvince:address.state || address.city,shippingCity:address.city,
          shippingAddress:address.line1,shippingAddress2:address.line2 ?? '',shippingPhone:order.shipping_phone,
          shippingCustomerName:order.recipient_name,logisticName:method.logisticName,products,payType:3,isSandbox:0});
        if (!created?.orderId || created.interceptOrderReasons?.length) throw new FulfilmentHold('CJ order needs review');
        job.external_order_id = created.orderId;
        await write(db, db.prepare('UPDATE supplier_orders SET external_order_id=? WHERE id=?').bind(created.orderId,job.id));
      }
      // After a create timeout, use the stable Wild Atlas reference to recover.
      // An ambiguous response never triggers a second create or payment.
      const detail: CJOrder = await cj.order(job.external_order_id ?? job.submission_reference);
      if (detail.isSandbox !== 0 || !detail.orderId || detail.orderNum !== job.submission_reference ||
        !exactItems(detail, lines)) throw new FulfilmentHold('Unexpected CJ order details');
      await write(db, db.prepare(`UPDATE supplier_orders SET external_order_id=?,submitted_at=COALESCE(submitted_at,?),
        shipping_cost=COALESCE(?,shipping_cost) WHERE id=?`)
        .bind(detail.orderId, new Date(now*1000).toISOString(), detail.postageAmount == null ? null : (cents(detail.postageAmount)/100).toFixed(2),job.id),
        ...lines.map(line => db.prepare('INSERT INTO supplier_order_items VALUES (?,?,?) ON CONFLICT DO NOTHING')
          .bind(job.id,line.id,line.quantity)));
      if (['UNSHIPPED', 'SHIPPED', 'DELIVERED'].includes(detail.orderStatus ?? '')) {
        await write(db, db.prepare(`UPDATE cj_fulfilment SET observed_paid_day=COALESCE(observed_paid_day,?),issue=NULL
          WHERE supplier_order_id=?`).bind(new Date(now*1000).toISOString().slice(0,10),job.id));
      }
      if (detail.orderStatus === 'SHIPPED' || detail.orderStatus === 'DELIVERED') {
        if (!['paid','partially_refunded'].includes(order.payment_status)) throw new FulfilmentHold('Shipped order was refunded');
        if (!detail.trackNumber?.trim()) {
          await setStatus('paid');
          await write(db, db.prepare('UPDATE cj_fulfilment SET issue=? WHERE supplier_order_id=?')
            .bind('CJ reports dispatch but has not supplied a tracking number',job.id));
          continue;
        }
        await dispatch(db,job,order,lines,detail,resend,now);
        await setStatus(detail.orderStatus.toLowerCase());
      } else if (detail.orderStatus === 'UNSHIPPED') {
        if (order.payment_status !== 'paid') throw new FulfilmentHold('Supplier paid, customer payment changed');
        await setStatus('paid');
      } else if (['CREATED','IN_CART','UNPAID'].includes(detail.orderStatus ?? '')) {
        if (job.reserved_cents) {
          await setStatus('payment_uncertain');
          await write(db, db.prepare('UPDATE cj_fulfilment SET issue=? WHERE supplier_order_id=?')
            .bind('CJ has not confirmed the wallet payment. Check billing before paying manually.',job.id));
          continue;
        }
        if (order.payment_status !== 'paid' || detail.currency !== 'USD' || !detail.cjOrderCode) throw new FulfilmentHold('CJ payment needs review');
        await setStatus('created');
        let parent = job.payment_parent_id;
        if (!parent) {
          if (detail.orderStatus === 'UNPAID') throw new FulfilmentHold('CJ payment order was created outside automation');
          if (detail.orderStatus === 'CREATED') {
            const added = await cj.addCart(detail.cjOrderCode);
            if (added?.successCount !== 1 || added.addSuccessOrders?.[0] !== detail.cjOrderCode ||
              added.interceptOrders?.length) throw new FulfilmentHold('CJ cart rejected the order');
          }
          const confirmed = await cj.confirmCart(detail.cjOrderCode);
          if (confirmed?.result !== 0 || confirmed.successCount !== 1 || !confirmed.shipmentsId ||
            confirmed.interceptOrders?.length || confirmed.unMatchOrderCodes?.length ||
            confirmed.unMatchProductCodes?.length) throw new FulfilmentHold('CJ cart could not be confirmed');
          parent = String(confirmed.shipmentsId);
          await write(db, db.prepare('UPDATE cj_fulfilment SET payment_parent_id=? WHERE supplier_order_id=?').bind(parent,job.id));
        }
        const shipment = await cj.shipmentOrders(parent);
        const member = shipment?.list?.[0];
        if (shipment?.total !== 1 || shipment.list?.length !== 1 || member?.orderId !== detail.orderId ||
          member?.orderNum !== job.submission_reference || member?.orderStatus !== 'UNPAID' || member?.isSandbox !== 0) {
          throw new FulfilmentHold('CJ payment group does not match this order');
        }
        const { payId, amount } = quoteTotal(await cj.quote(parent),detail.cjOrderCode);
        if (amount <= 0 || amount > ORDER_CAP) throw new FulfilmentHold('CJ order exceeds the per-order cap');
        // Keep the reservation and the payment request within the same UTC day.
        const paymentAt = clock();
        if (paymentAt % 86400 >= 86280) continue;
        if (!await reserveCjPayment(db,job.id,payId,amount,new Date(paymentAt*1000).toISOString().slice(0,10))) {
          await setStatus('awaiting_budget');
          continue;
        }
        await setStatus('payment_uncertain');
        await cj.pay(parent,payId);
        // Read CJ on the next pass before treating the funds as settled.
      } else { throw new FulfilmentHold('Unknown or closed CJ order state'); }
    } catch (error) {
      const issue = error instanceof SyntaxError ? 'Invalid saved shipping address' :
        error instanceof FulfilmentHold || error instanceof CJError ? error.message : 'CJ fulfilment needs review';
      await write(db, db.prepare('UPDATE cj_fulfilment SET issue=? WHERE supplier_order_id=?')
        .bind(issue.slice(0,200),job.id));
      const state = (await db.prepare('SELECT status FROM supplier_orders WHERE id=?').bind(job.id).first<{status:string}>())?.status;
      const retryRead = error instanceof CJError && ['queued','paid','shipped','awaiting_budget'].includes(state ?? '');
      if (!retryRead && state !== 'creating' && state !== 'payment_uncertain' &&
        !await db.prepare('SELECT 1 FROM shipments WHERE supplier_order_id=? AND dispatch_email_sent_at IS NULL').bind(job.id).first()) {
        await setStatus('review');
      }
    } finally {
      await write(db, db.prepare('UPDATE cj_fulfilment SET lease_until=0 WHERE supplier_order_id=? AND checked_at=?').bind(job.id,revision));
    }
  }
}
