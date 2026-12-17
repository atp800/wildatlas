import type Stripe from 'stripe';
import { Resend } from 'resend';
import { CONSERVATION_PROGRAM } from '../../src/lib/conservation.ts';
import type { ShopDb } from './shop-orders.ts';

const HOUR = 3600;
type Alert = { kind: string; reference: string };

export async function reconcileShop(db: ShopDb, stripe: Stripe, live: boolean, resend?: Resend,
  now = Math.floor(Date.now() / 1000), cjFailed = false, inkthreadableFailed = false) {
  const eligible = new Set<string>();
  let cursor: string | undefined;
  let incomplete = false;
  let stripeUnavailable = false;
  try {
    for (let page = 0; page < 10; page++) {
      const batch = await stripe.charges.list({ created: { gte: now - 7 * 24 * HOUR }, limit: 100,
        ...(cursor ? { starting_after: cursor } : {}) });
      for (const charge of batch.data) {
        if (charge.livemode === live && charge.paid && charge.captured &&
          charge.metadata?.conservation_program === CONSERVATION_PROGRAM &&
          typeof charge.payment_intent === 'string') eligible.add(charge.payment_intent);
      }
      if (!batch.has_more) break;
      const next = batch.data.at(-1)?.id;
      if (!next || next === cursor) { incomplete = true; break; }
      cursor = next;
      incomplete = page === 9;
    }
  } catch {
    stripeUnavailable = true;
  }

  let emailUnavailable = false;
  if (resend) {
    const { results } = await db.prepare(`SELECT provider_id FROM order_confirmation_attempts
      WHERE status='sent' AND provider_id IS NOT NULL AND created_at >= ?
        AND delivery_status NOT IN ('delivered','opened','clicked','bounced','failed','suppressed','complained')
      ORDER BY attempted_at LIMIT 10`).bind(now - 7 * 24 * HOUR).all<{ provider_id: string }>();
    const updates = [];
    for (const { provider_id } of results) {
      try {
        const { data, error } = await resend.emails.get(provider_id);
        if (error || !data?.last_event) { emailUnavailable = true; continue; }
        updates.push(db.prepare('UPDATE order_confirmation_attempts SET delivery_status=? WHERE provider_id=?')
          .bind(data.last_event, provider_id));
      } catch {
        emailUnavailable = true;
      }
    }
    if (updates.length) await db.batch(updates);
  }

  const { results: alerts } = await db.prepare(`WITH latest AS (
      SELECT a.* FROM order_confirmation_attempts a
      WHERE NOT EXISTS (SELECT 1 FROM order_confirmation_attempts b
        WHERE b.order_id=a.order_id AND (b.created_at > a.created_at OR (b.created_at = a.created_at AND b.rowid>a.rowid)))
    )
    SELECT 'missing_order' AS kind, x.value AS reference FROM json_each(?) x
      WHERE NOT EXISTS (SELECT 1 FROM orders WHERE stripe_payment_intent_id=x.value)
    UNION ALL SELECT 'confirmation_issue', o.id FROM orders o LEFT JOIN latest a ON a.order_id=o.id
      WHERE o.payment_status IN ('paid','partially_refunded') AND julianday(o.paid_at) <= julianday(?, 'unixepoch')
       AND (a.status IS NULL OR a.status <> 'sent'
        OR a.delivery_status IN ('bounced','failed','suppressed','complained')
        OR (a.delivery_status NOT IN ('delivered','opened','clicked') AND a.attempted_at<=?))
    UNION ALL SELECT 'awaiting_dispatch', o.id FROM orders o
      WHERE o.payment_status IN ('paid','partially_refunded') AND o.fulfilment_status NOT IN ('fulfilled','cancelled')
        AND julianday(o.paid_at) <= julianday(?, 'unixepoch')
        AND EXISTS (SELECT 1 FROM order_items i WHERE i.order_id=o.id AND i.fulfilment_type='physical'
          AND i.quantity > (SELECT COALESCE(SUM(si.quantity),0) FROM shipment_items si
            JOIN shipments s ON s.id=si.shipment_id WHERE si.order_item_id=i.id AND s.order_id=o.id AND s.shipped_at IS NOT NULL))
    UNION ALL SELECT * FROM (
      SELECT DISTINCT 'cj_fulfilment_issue', s.order_id FROM supplier_orders s JOIN cj_fulfilment f ON f.supplier_order_id=s.id
      WHERE s.status IN ('review','awaiting_budget') OR f.issue IS NOT NULL
      UNION SELECT 'cj_dispatch_email_issue', sh.order_id FROM shipments sh JOIN cj_fulfilment f ON f.supplier_order_id=sh.supplier_order_id
      WHERE sh.shipped_at IS NOT NULL AND sh.dispatch_email_sent_at IS NULL
    )
    UNION ALL SELECT 'inkthreadable_fulfilment_issue', s.order_id FROM supplier_orders s
      WHERE s.supplier_ref='inkthreadable' AND s.status IN ('review','awaiting_payment','submission_uncertain',
        'tracking_uncertain','missing_tracking','supplier_query')
    UNION ALL SELECT DISTINCT 'inkthreadable_dispatch_email_issue', sh.order_id FROM shipments sh
      JOIN supplier_orders s ON s.id=sh.supplier_order_id WHERE s.supplier_ref='inkthreadable'
      AND sh.shipped_at IS NOT NULL AND sh.dispatch_email_sent_at IS NULL`)
    .bind(JSON.stringify([...eligible]), now - 15 * 60, now - HOUR, now - 48 * HOUR).all<Alert>();
  if (stripeUnavailable || incomplete) alerts.push({ kind: 'stripe_scan_incomplete', reference: 'stripe' });
  if (emailUnavailable) alerts.push({ kind: 'email_scan_incomplete', reference: 'resend' });
  if (cjFailed) alerts.push({ kind: 'cj_scan_incomplete', reference: 'cj' });
  if (inkthreadableFailed) alerts.push({ kind: 'inkthreadable_scan_incomplete', reference: 'inkthreadable' });

  const found = JSON.stringify(alerts);
  await db.batch([
    db.prepare(`INSERT INTO shop_alerts (kind,reference,first_seen,last_seen)
      SELECT json_extract(value,'$.kind'),json_extract(value,'$.reference'),?,? FROM json_each(?) WHERE 1
      ON CONFLICT(kind,reference) DO UPDATE SET last_seen=excluded.last_seen,
      first_seen=CASE WHEN resolved_at IS NULL THEN first_seen ELSE excluded.first_seen END,
      notified_at=CASE WHEN resolved_at IS NULL THEN notified_at ELSE NULL END,resolved_at=NULL`).bind(now, now, found),
    db.prepare(`UPDATE shop_alerts SET resolved_at=? WHERE resolved_at IS NULL AND (
      (kind='missing_order' AND EXISTS (SELECT 1 FROM orders WHERE stripe_payment_intent_id=shop_alerts.reference))
      OR (kind<>'missing_order' AND NOT EXISTS (SELECT 1 FROM json_each(?) x
        WHERE json_extract(x.value,'$.kind')=shop_alerts.kind AND json_extract(x.value,'$.reference')=shop_alerts.reference))
    )`).bind(now, found),
  ]);
}

export async function notifyShopAlerts(db: ShopDb, resend: Resend, recipient: string, now = Math.floor(Date.now() / 1000)) {
  const { results } = await db.prepare(`SELECT kind, reference, first_seen FROM shop_alerts
    WHERE resolved_at IS NULL AND notified_at IS NULL ORDER BY first_seen,kind,reference LIMIT 20`)
    .bind().all<Alert & { first_seen: number }>();
  if (!results.length) return 0;
  const label: Record<string, string> = {
    missing_order: 'Paid Stripe order missing from D1',
    confirmation_issue: 'Order confirmation needs attention',
    awaiting_dispatch: 'Physical items awaiting dispatch for 48 hours',
    stripe_scan_incomplete: 'Stripe reconciliation scan incomplete',
    email_scan_incomplete: 'Confirmation delivery scan incomplete',
    cj_fulfilment_issue: 'CJ supplier order needs attention',
    cj_dispatch_email_issue: 'CJ dispatch email needs attention',
    cj_scan_incomplete: 'CJ fulfilment scan incomplete',
    inkthreadable_fulfilment_issue: 'Inkthreadable supplier order needs attention',
    inkthreadable_dispatch_email_issue: 'Inkthreadable dispatch email needs attention',
    inkthreadable_scan_incomplete: 'Inkthreadable fulfilment scan incomplete',
  };
  const text = results.map(row => `${label[row.kind] ?? row.kind} (${row.reference})`).join('\n');
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(results)));
  const key = Array.from(new Uint8Array(hash), x => x.toString(16).padStart(2, '0')).join('');
  const { error } = await resend.emails.send({
    from: 'Wild Atlas <orders@wildatlas.org>', to: recipient,
    subject: 'Wild Atlas shop alerts', text: text + '\n\nSee the shop operations guide for follow-up.',
  }, { idempotencyKey: 'shop-alerts/' + key });
  if (error) throw new Error('Shop alert email failed');
  await db.batch(results.map(row => db.prepare(`UPDATE shop_alerts SET notified_at=?
    WHERE kind=? AND reference=? AND first_seen=? AND resolved_at IS NULL`)
    .bind(now, row.kind, row.reference, row.first_seen)));
  return results.length;
}
