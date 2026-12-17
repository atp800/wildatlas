import type Stripe from 'stripe';
import type { Resend } from 'resend';
import { CONSERVATION_PERCENTAGE, CONSERVATION_PROGRAM } from '../../src/lib/conservation.ts';
import { calculateMonthProfit, profitAmountPence, profitPledgePence, type ProfitMonth } from './profit-tracker.ts';
import type { ShopDb } from './shop-orders.ts';

export function previousMonth(now = new Date()) {
  const first = new Date(now.toISOString().slice(0, 7) + '-01T00:00:00Z');
  first.setUTCMonth(first.getUTCMonth() - 1);
  return first.toISOString().slice(0, 7);
}

export function closedMonth(value: unknown, now = new Date()): value is string {
  return typeof value === 'string' && /^20\d{2}-(0[1-9]|1[0-2])$/.test(value) &&
    value < now.toISOString().slice(0, 7);
}

async function* records<T extends { id: string }>(fetch: (cursor?: string) => Promise<Stripe.ApiList<T>>) {
  let cursor: string | undefined;
  for (let page = 0; page < 12; page++) {
    const batch = await fetch(cursor);
    yield* batch.data;
    if (!batch.has_more) return;
    const next = batch.data.at(-1)?.id;
    if (!next || next === cursor) break;
    cursor = next;
  }
  throw new Error('Stripe scan exceeded the monthly report page limit');
}

const fee = (transaction: Stripe.BalanceTransaction | string | null) =>
  transaction && typeof transaction !== 'string' && transaction.currency === 'gbp' &&
    Number.isSafeInteger(transaction.fee) ? transaction.fee : null;
const decimal = (pence: number) => (pence / 100).toFixed(2);
const gbp = (pence: number) => new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' }).format(pence / 100);
const ref = (value: string | { id: string } | null) => typeof value === 'string' ? value : value?.id;

type Order = {
  stripe_payment_intent_id: string | null; total_paid: string; product_tax: string;
  shipping_tax: string; refunded: number; physical: number;
};

export async function monthlyProfitDraft(db: ShopDb, stripe: Stripe, month: string) {
  const start = new Date(month + '-01T00:00:00Z');
  const end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + 1);
  const { results: orders } = await db.prepare(`SELECT o.stripe_payment_intent_id,o.total_paid,
    o.product_tax,o.shipping_tax,
    COALESCE((SELECT SUM(CAST(replace(r.amount,'.','') AS INTEGER)) FROM refunds r
      WHERE r.order_id=o.id AND r.status='succeeded'),0) AS refunded,
    EXISTS(SELECT 1 FROM order_items i WHERE i.order_id=o.id AND i.fulfilment_type='physical') AS physical
    FROM orders o WHERE o.currency='GBP' AND substr(o.id,1,8)='cs_live_' AND o.paid_at>=? AND o.paid_at<?`)
    .bind(start.toISOString(), end.toISOString()).all<Order>();
  const published = await db.prepare('SELECT * FROM conservation_profit_months WHERE month=?').bind(month)
    .first<ProfitMonth & { planned_marketing_budget: string | null }>();
  const charges = new Map<string, { gross: number; refunded: number }>();
  const paymentIntents = new Map<string, { gross: number; refunded: number }>();
  const warnings = new Set<string>();
  let fees = 0;
  let feesMissing = false;
  let pendingRefunds = 0;
  let gross = 0;
  let refunds = 0;
  let tax = 0;
  const cursor = (id?: string) => id ? { starting_after: id } : {};
  const recordFee = (transaction: Stripe.BalanceTransaction | string | null) => {
    const amount = fee(transaction);
    if (amount === null) feesMissing = true;
    else fees += amount;
  };
  for await (const charge of records(id => stripe.charges.list({
    created: { gte: start.getTime() / 1000, lt: end.getTime() / 1000 },
    limit: 100, expand: ['data.balance_transaction'], ...cursor(id),
  }))) {
    if (!charge.livemode || !charge.paid || !charge.captured ||
      charge.metadata?.conservation_program !== CONSERVATION_PROGRAM) continue;
    const intent = ref(charge.payment_intent);
    if (!intent || charge.currency !== 'gbp' || paymentIntents.has(intent)) {
      throw new Error('Unexpected Wild Atlas payment intent or currency');
    }
    const amounts = { gross: charge.amount_captured, refunded: 0 };
    paymentIntents.set(intent, amounts);
    charges.set(charge.id, amounts);
    gross += charge.amount_captured;
    recordFee(charge.balance_transaction);
    if (charge.disputed) warnings.add('At least one charge is disputed. Review its balance movements and fees.');
  }
  if (charges.size) {
    for await (const refund of records(id => stripe.refunds.list({
      created: { gte: start.getTime() / 1000 }, limit: 100, expand: ['data.balance_transaction'], ...cursor(id),
    }))) {
      const charge = charges.get(ref(refund.charge) ?? '');
      if (!charge) continue;
      if (refund.status === 'pending' || refund.status === 'requires_action') pendingRefunds++;
      if (refund.status !== 'succeeded') continue;
      if (refund.currency !== 'gbp') throw new Error('Unexpected Wild Atlas refund currency');
      charge.refunded += refund.amount;
      refunds += refund.amount;
      recordFee(refund.balance_transaction);
    }
  }
  if (orders.length !== charges.size || orders.some(order => {
    const charge = paymentIntents.get(order.stripe_payment_intent_id ?? '');
    return charge?.gross !== profitAmountPence(order.total_paid) || charge.refunded !== order.refunded;
  })) {
    warnings.add('Stripe and D1 disagree on orders or amounts. Resolve the difference before approval.');
  }
  for (const order of orders) {
    const chargedTax = profitAmountPence(order.product_tax) + profitAmountPence(order.shipping_tax);
    const total = profitAmountPence(order.total_paid);
    if (chargedTax && order.refunded > 0 && order.refunded < total) {
      warnings.add('Sales tax includes a partially refunded sale. Confirm its refunded tax before approval.');
    }
    if (order.refunded < total) tax += chargedTax;
  }
  if (feesMissing || fees < 0) warnings.add('Some processing fees require review in Stripe.');
  if (pendingRefunds) warnings.add(`${pendingRefunds} refund(s) are pending and may change this month.`);
  const { results: older } = await db.prepare(`SELECT p.month FROM conservation_profit_months p WHERE p.month<? AND
    CAST(replace(p.sales,'.','') AS INTEGER) <> (
      SELECT COALESCE(SUM(CAST(replace(o.total_paid,'.','') AS INTEGER) - COALESCE((
        SELECT SUM(CAST(replace(r.amount,'.','') AS INTEGER)) FROM refunds r WHERE r.order_id=o.id AND r.status='succeeded'
      ),0)),0) FROM orders o WHERE substr(o.id,1,8)='cs_live_' AND o.currency='GBP' AND substr(o.paid_at,1,7)=p.month
    ) ORDER BY p.month DESC`).bind(month).all<{ month: string }>();
  if (older.length) warnings.add(`Earlier approved sales differ from D1 totals. Review ${older.map(x => x.month).join(', ')} for late refunds or other differences.`);

  const review = {
    month, sales: decimal(gross - refunds), sales_tax: decimal(tax), payment_fees: feesMissing || fees < 0 ? null : decimal(fees),
    supplier_costs: published?.supplier_costs ?? null, shipping_costs: published?.shipping_costs ?? null,
    import_fees: published?.import_fees ?? null, planned_marketing_budget: published?.planned_marketing_budget ?? null,
    actual_marketing_spend: published?.actual_marketing_spend ?? null, other_costs: published?.other_costs ?? null,
  };
  const physical = orders.filter(order => order.physical).length;
  const cj = physical ? await db.prepare(`SELECT COUNT(*) AS orders, COUNT(s.shipping_cost) AS quoted,
    COALESCE(SUM(CAST(replace(s.shipping_cost,'.','') AS INTEGER)),0) AS freight,
    COALESCE(SUM(f.reserved_cents),0) AS reserved FROM supplier_orders s JOIN orders o ON o.id=s.order_id
    LEFT JOIN cj_fulfilment f ON f.supplier_order_id=s.id
    WHERE s.supplier_ref='cj' AND s.currency='USD' AND substr(o.id,1,8)='cs_live_' AND o.paid_at>=? AND o.paid_at<?`)
    .bind(start.toISOString(), end.toISOString()).first<{ orders: number; quoted: number; freight: number; reserved: number }>() : null;
  const estimate = gross >= refunds && !warnings.size && (!physical || published) ?
    calculateMonthProfit({ ...review, supplier_costs: review.supplier_costs ?? '0.00',
      shipping_costs: review.shipping_costs ?? '0.00', import_fees: review.import_fees ?? '0.00',
      payment_fees: review.payment_fees ?? '0.00' }) : null;
  const text = [
    `Wild Atlas profit draft for ${month} (GBP)`,
    '',
    `Paid Stripe orders: ${charges.size} (${physical} with physical items in D1)`,
    `Gross collected, including delivery and any tax: ${gbp(gross)}`,
    `Successful refunds attributed to these sales: ${gbp(refunds)}`,
    `Net sales: ${gbp(gross - refunds)}`,
    `Sales tax from D1: ${gbp(tax)}`,
    `Stripe processing fees: ${review.payment_fees === null ? 'review required' : gbp(fees)}`,
    '',
    ...(['supplier_costs', 'shipping_costs', 'import_fees', 'planned_marketing_budget', 'actual_marketing_spend', 'other_costs'] as const)
      .map(key => `${key.replaceAll('_', ' ')}: ${review[key] === null ? 'enter or confirm' : '£' + review[key] + ' (previously approved)'}`),
    ...(cj?.orders ? [`CJ reference figures in USD: US$${decimal(cj.reserved)} reserved against payment quotes. Quoted freight for ${cj.quoted} of ${cj.orders} supplier orders was US$${decimal(cj.freight)} and may already be included in the reservations.`] : []),
    '',
    ...(estimate ? [
      `Operating reserve at 50% of direct margin: ${gbp(estimate.reserve)}`,
      `Estimated monthly profit: ${gbp(estimate.profit)}`,
      `Indicative pledge for this month alone (at ${CONSERVATION_PERCENTAGE}% of profit): ${gbp(profitPledgePence(estimate.profit))}`,
      ...(published ? [] : ['This estimate assumes £0 for unconfirmed supplier costs, shipping and import fees.']),
    ] : [`Profit and pledge estimates are pending expense and reconciliation review. The pledge rate is ${CONSERVATION_PERCENTAGE}% of profit.`]),
    '',
    ...[...warnings].map(warning => '- ' + warning),
    '',
    'Verify supplier charges and credits at their settled GBP cost, including any CJ and Inkthreadable orders, plus actual business expenses. The public tracker uses approved months and calculates the pledge on quarterly profit.',
    'Use the profit-preview and profit-publish staff commands in the Wild Atlas conservation guide to review and approve.',
  ].join('\n');
  return { review, warnings: [...warnings], text };
}

export async function sendMonthlyProfitReport(
  db: ShopDb, stripe: Stripe, resend: Resend, recipient: string, now = new Date(),
) {
  const month = previousMonth(now);
  const at = Math.floor(now.getTime() / 1000);
  const find = () => db.prepare('SELECT email_body,first_attempt_at,provider_id FROM monthly_profit_reports WHERE month=?')
    .bind(month).first<{ email_body: string; first_attempt_at: number; provider_id: string | null }>();
  let report = await find();
  if (!report) {
    const { text } = await monthlyProfitDraft(db, stripe, month);
    await db.prepare(`INSERT INTO monthly_profit_reports (month,email_body,first_attempt_at)
      VALUES (?,?,?) ON CONFLICT(month) DO NOTHING RETURNING month`).bind(month, text, at).first();
    report = await find();
  }
  if (!report) throw new Error('Could not save the monthly draft');
  if (report.provider_id) return { month, state: 'already_sent' };
  if (at - report.first_attempt_at >= 23 * 3600) {
    throw new Error('Monthly email needs manual delivery verification in Resend');
  }
  const { data, error } = await resend.emails.send({
    from: 'Wild Atlas <orders@wildatlas.org>', to: recipient,
    subject: `Wild Atlas monthly profit draft — ${month}`, text: report.email_body,
  }, { idempotencyKey: `monthly-profit/${month}` });
  if (error || !data?.id) throw new Error('Monthly profit email failed');
  const saved = await db.prepare('UPDATE monthly_profit_reports SET provider_id=? WHERE month=? RETURNING month')
    .bind(data.id, month).first();
  if (!saved) throw new Error('Could not record monthly email delivery attempt');
  return { month, state: 'sent' };
}

export async function publishProfitMonth(db: ShopDb, month: string, values: Record<string, unknown>) {
  const required = ['sales', 'sales_tax', 'payment_fees', 'supplier_costs', 'shipping_costs', 'import_fees'] as const;
  const optional = ['planned_marketing_budget', 'actual_marketing_spend', 'other_costs'] as const;
  const input = [...required, ...optional].map(key => values[key]);
  if (!required.every(key => typeof values[key] === 'string' && /^\d{1,12}\.\d{2}$/.test(values[key])) ||
    !optional.every(key => values[key] === null || (typeof values[key] === 'string' && /^\d{1,12}\.\d{2}$/.test(values[key])))) return false;
  if (profitAmountPence(values.sales_tax as string) > profitAmountPence(values.sales as string)) return false;
  return !!await db.prepare(`INSERT INTO conservation_profit_months
    (month,sales,sales_tax,payment_fees,supplier_costs,shipping_costs,import_fees,planned_marketing_budget,actual_marketing_spend,other_costs)
    VALUES (?,?,?,?,?,?,?,?,?,?) ON CONFLICT(month) DO UPDATE SET sales=excluded.sales, sales_tax=excluded.sales_tax,
    payment_fees=excluded.payment_fees, supplier_costs=excluded.supplier_costs, shipping_costs=excluded.shipping_costs,
    import_fees=excluded.import_fees, planned_marketing_budget=excluded.planned_marketing_budget,
    actual_marketing_spend=excluded.actual_marketing_spend, other_costs=excluded.other_costs, updated_at=CURRENT_TIMESTAMP
    RETURNING month`).bind(month, ...input as (string | null)[]).first();
}
