import type Stripe from 'stripe';
import { CONSERVATION_PERCENTAGE, CONSERVATION_PROGRAM } from '../../src/lib/conservation.ts';
import { productAmount, shippingRefundPence } from './conservation.ts';

type SqlValue = string | number | null;
interface Statement {
  bind(...values: SqlValue[]): Statement;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<{ results: T[] }>;
}
export interface ShopDb {
  prepare(sql: string): Statement;
  batch(statements: Statement[]): Promise<{ success: boolean }[]>;
}

export function markFullyShipped(db: ShopDb, orderId: string) {
  return db.prepare(`UPDATE orders SET fulfilment_status='fulfilled' WHERE id=?
    AND fulfilment_status IN ('unfulfilled','partially_fulfilled') AND NOT EXISTS (
      SELECT 1 FROM order_items i WHERE i.order_id=orders.id AND i.fulfilment_type='physical' AND i.quantity >
        (SELECT COALESCE(SUM(si.quantity),0) FROM shipment_items si JOIN shipments s ON s.id=si.shipment_id
        WHERE si.order_item_id=i.id AND s.order_id=orders.id AND s.shipped_at IS NOT NULL))`).bind(orderId);
}

function stripeId(value: string | { id: string } | null | undefined) {
  return typeof value === 'string' ? value : value?.id ?? null;
}

function timestamp(seconds: number) {
  return new Date(seconds * 1000).toISOString();
}

function money(pence: number) {
  if (!Number.isSafeInteger(pence) || pence < 0) throw new Error('Invalid GBP amount');
  return (pence / 100).toFixed(2);
}

function decimal(value: unknown): string {
  if (typeof value !== 'string' || !/^\d{1,12}\.\d{2}$/.test(value)) throw new Error('Invalid price snapshot');
  return value;
}

// Only use sessions started by Wild Atlas after catalogue snapshots were added.
export function trackedOrder(session: Stripe.Checkout.Session) {
  return session.mode === 'payment' && session.payment_status === 'paid' &&
    session.metadata?.conservation_program === CONSERVATION_PROGRAM &&
    Boolean(session.metadata?.item_1);
}

export async function checkoutLines(stripe: Stripe, sessionId: string) {
  const items: Stripe.LineItem[] = [];
  let cursor: string | undefined;
  do {
    const page = await stripe.checkout.sessions.listLineItems(sessionId, {
      limit: 100, expand: ['data.price.product'], ...(cursor ? { starting_after: cursor } : {}),
    });
    items.push(...page.data);
    if (!page.has_more) break;
    const next = page.data.at(-1)?.id;
    if (!next || next === cursor) throw new Error('Invalid Checkout line pagination');
    cursor = next;
  } while (cursor);
  return items;
}

export async function savePaidOrder(db: ShopDb, stripe: Stripe, session: Stripe.Checkout.Session, items: Stripe.LineItem[]) {
  const intent = stripeId(session.payment_intent);
  if (!intent) throw new Error('Paid checkout is missing its payment reference');
  const payment = await stripe.paymentIntents.retrieve(intent, { expand: ['latest_charge'] });
  const charge = payment.latest_charge;
  if (!charge || typeof charge === 'string' || !charge.paid || !charge.captured) {
    throw new Error('Paid checkout is missing its captured charge');
  }
  const { product, shipping } = productAmount(session);
  const snapshots = new Map(Object.entries(session.metadata ?? {})
    .filter(([key]) => /^item_\d+$/.test(key))
    .map(([key, value]) => {
      const item = JSON.parse(value);
      return [item.priceId, { ...item, inkthreadableDesigns: session.metadata?.[`ink_${key.slice(5)}`] }] as const;
    }));
  if (items.length === 0 || snapshots.size !== items.length ||
      items.reduce((sum, item) => sum + item.amount_total, 0) !== product) {
    throw new Error('Checkout lines do not reconcile to the order');
  }

  // The endpoint uses Stripe API version 2023-10-16, where shipping_details
  // is top-level. Also accept the current collected_information shape.
  const shippingDetails = (session as Stripe.Checkout.Session & {
    shipping_details?: { name?: string; address?: Stripe.Address };
  }).shipping_details ?? session.collected_information?.shipping_details ?? charge.shipping;
  const email = session.customer_details?.email ?? session.customer_email ?? null;
  const customerRef = stripeId(session.customer);
  const discount = session.discounts?.[0]?.promotion_code;
  const code = typeof discount === 'string'
    ? (await stripe.promotionCodes.retrieve(discount)).code : discount?.code ?? null;
  const orderId = session.id;
  const referenceBytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(orderId));
  const orderNumber = 'WA-' + [...new Uint8Array(referenceBytes).slice(0, 8)].map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  const statements: Statement[] = [];
  if (email) {
    statements.push(db.prepare(`INSERT INTO customers (id, email, stripe_customer_id)
      SELECT ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM orders WHERE id = ?)
      ON CONFLICT DO NOTHING`).bind(crypto.randomUUID(), email.trim(), customerRef, orderId));
  }
  statements.push(db.prepare(`INSERT INTO orders (
      id, order_number, customer_id, stripe_checkout_session_id, stripe_payment_intent_id,
      paid_at, email, recipient_name, shipping_address, currency, product_total, product_tax,
      shipping_total, shipping_tax, discount_code, discount, total_paid, payment_status,
      fulfilment_status, conservation_rate_bps, shipping_phone
    ) VALUES (?, ?, (SELECT id FROM customers WHERE stripe_customer_id = ? OR email = ? COLLATE NOCASE
        ORDER BY CASE WHEN stripe_customer_id = ? THEN 0 ELSE 1 END LIMIT 1),
      ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'paid', 'unfulfilled', ?, ?)
    ON CONFLICT(id) DO NOTHING`).bind(orderId, orderNumber, customerRef, email?.trim() ?? null, customerRef,
    session.id, intent, timestamp(charge.created), email, shippingDetails?.name ?? null,
    shippingDetails?.address ? JSON.stringify(shippingDetails.address) : null, 'GBP', money(product),
    money((session.total_details?.amount_tax ?? 0) - (session.shipping_cost?.amount_tax ?? 0)),
    money(shipping), money(session.shipping_cost?.amount_tax ?? 0), code,
    money(session.total_details?.amount_discount ?? 0), money(product + shipping), CONSERVATION_PERCENTAGE * 100,
    shippingDetails && session.customer_details?.phone || null));

  for (const item of items) {
    const snapshot = snapshots.get(item.price?.id);
    if (!snapshot?.sku || typeof snapshot.physical !== 'boolean' || !item.quantity ||
        decimal(snapshot.price) !== money(item.price?.unit_amount ?? -1)) {
      throw new Error('Checkout line is missing its original catalogue snapshot');
    }
    statements.push(db.prepare(`INSERT INTO order_items (
      id, order_id, stripe_line_item_id, sku, name_at_purchase, variant_at_purchase, fulfilment_type,
      quantity, regular_price, price, discount, tax, total, supplier_ref, supplier_sku, supplier_cost, supplier_currency,
      supplier_variant_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING`).bind(
      item.id, orderId, item.id, snapshot.sku, snapshot.name ?? item.description, snapshot.variant ?? null,
      snapshot.physical ? 'physical' : 'digital', item.quantity, decimal(snapshot.regularPrice),
      decimal(snapshot.price), money(item.amount_discount), money(item.amount_tax), money(item.amount_total),
      snapshot.supplier ?? null, snapshot.supplierSku ?? null, snapshot.supplierCost ?? null, snapshot.supplierCurrency ?? null,
      snapshot.supplierVariantId ?? null));
    if (snapshot.supplier === 'inkthreadable' && typeof snapshot.inkthreadableDesigns === 'string' &&
        snapshot.inkthreadableDesigns.length >= 2 && snapshot.inkthreadableDesigns.length <= 500) {
      statements.push(db.prepare(`INSERT INTO inkthreadable_order_artwork (order_item_id,designs) VALUES (?,?)
        ON CONFLICT DO NOTHING`).bind(item.id, snapshot.inkthreadableDesigns));
    }
  }
  await writeBatch(db, statements);
}

async function writeBatch(db: ShopDb, statements: Statement[]) {
  if ((await db.batch(statements)).some(result => !result.success)) throw new Error('D1 shop write failed');
}

export async function syncRefund(db: ShopDb, stripe: Stripe, refundId: string, live: boolean) {
  // A delayed event can describe an older status or metadata revision.
  const refund = await stripe.refunds.retrieve(refundId);
  const intent = stripeId(refund.payment_intent);
  if (!intent) return;
  const orderQuery = () => db.prepare('SELECT id, currency, shipping_total, total_paid FROM orders WHERE stripe_payment_intent_id = ?')
    .bind(intent).first<{ id: string; currency: string; shipping_total: string; total_paid: string }>();
  let order = await orderQuery();
  if (!order) {
    // A refund may arrive before Stripe delivers the checkout notification.
    const sessions = await stripe.checkout.sessions.list({ payment_intent: intent, limit: 10 });
    const session = sessions.data.find(s => s.livemode === live && trackedOrder(s));
    if (!session) return; // Outside the integrated catalogue or payment flow.
    await savePaidOrder(db, stripe, session, await checkoutLines(stripe, session.id));
    order = await orderQuery();
    if (!order) throw new Error('Could not match the refund to its order');
  }
  if (order.currency !== 'GBP') throw new Error('Unsupported order currency');
  const amount = money(refund.amount);
  const shipping = shippingRefundPence(refund);
  const shippingAmount = refund.metadata?.conservation_shipping_refund_pence == null && amount === order.total_paid
    ? order.shipping_total : money(shipping);
  if (!refund.status) throw new Error('Missing Stripe refund status');
  await writeBatch(db, [
    db.prepare(`INSERT INTO refunds (id, order_id, stripe_refund_id, created_at, status, amount, shipping_refund, reason)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(stripe_refund_id) DO UPDATE SET
        status = excluded.status, amount = excluded.amount, shipping_refund = excluded.shipping_refund, reason = excluded.reason`)
      .bind(refund.id, order.id, refund.id, timestamp(refund.created), refund.status, amount, shippingAmount, refund.reason ?? null),
    db.prepare(`UPDATE orders SET payment_status = (
      SELECT CASE
        WHEN COALESCE(SUM(CAST(replace(amount, '.', '') AS INTEGER)), 0) >= CAST(replace(total_paid, '.', '') AS INTEGER)
          THEN 'refunded'
        WHEN COUNT(*) > 0 THEN 'partially_refunded'
        ELSE 'paid'
      END FROM refunds WHERE order_id = orders.id AND status = 'succeeded'
    ) WHERE id = ?`).bind(order.id),
  ]);
}
