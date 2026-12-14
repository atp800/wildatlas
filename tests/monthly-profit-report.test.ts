import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { closedMonth, monthlyProfitDraft, previousMonth, publishProfitMonth, sendMonthlyProfitReport } from '../functions/_lib/monthly-profit-report.ts';
import { CONSERVATION_PROGRAM } from '../src/lib/conservation.ts';

test('a closed-month report reconciles a late refund, retries consistently and publishes only on approval', async () => {
  const sql = new DatabaseSync(':memory:');
  for (const file of ['0001_shop', '0002_conservation_profit_months', '0003_conservation_operating_budget', '0006_monthly_profit_reports']) {
    sql.exec(readFileSync(new URL(`../migrations/${file}.sql`, import.meta.url), 'utf8'));
  }
  const db = {
    prepare: (statement: string) => ({ bind: (...values: string[]) => ({
      first: async () => sql.prepare(statement).get(...values) ?? null,
      all: async () => ({ results: sql.prepare(statement).all(...values) }),
    }) }),
  } as any;
  sql.exec(`INSERT INTO orders (id,order_number,stripe_checkout_session_id,stripe_payment_intent_id,paid_at,currency,
    product_total,product_tax,shipping_total,shipping_tax,discount,total_paid,payment_status,fulfilment_status)
    VALUES ('cs_live_a','WA-A','cs_live_a','pi_a','2026-12-31T23:59:00.000Z','GBP',
      '26.00','0.00','4.00','0.00','0.00','30.00','partially_refunded','fulfilled');
    INSERT INTO refunds (id,order_id,stripe_refund_id,created_at,status,amount,shipping_refund)
    VALUES ('re_a','cs_live_a','re_a','2027-01-03T00:00:00.000Z','succeeded','5.00','0.00');`);
  const now = new Date('2027-01-04T00:17:00Z');
  assert.equal(previousMonth(now), '2026-12');
  assert.equal(closedMonth('2027-01', now), false);
  let hasPendingRefund = true;
  const stripe = {
    charges: { list: async () => ({ has_more: false, data: [{
      id: 'ch_a', livemode: true, paid: true, captured: true, amount_captured: 3000, currency: 'gbp',
      payment_intent: 'pi_a', metadata: { conservation_program: CONSERVATION_PROGRAM },
      balance_transaction: { currency: 'gbp', fee: 65 },
    }] }) },
    refunds: { list: async () => ({ has_more: false, data: [
      { id: 're_a', charge: 'ch_a', status: 'succeeded', currency: 'gbp', amount: 500, balance_transaction: { currency:'gbp', fee: 0 } },
      ...(hasPendingRefund ? [{ id: 're_b', charge: 'ch_a', status: 'pending', currency: 'gbp', amount: 100 }] : []),
    ] }) },
  } as any;
  let attempts = 0;
  let firstPayload: string;
  const resend = { emails: { send: async (message: { text: string }, options: { idempotencyKey: string }) => {
    assert.equal(options.idempotencyKey, 'monthly-profit/2026-12');
    assert.match(message.text, /Indicative pledge for this month alone \(at 30% of profit\): £3\.65/);
    attempts++;
    const mapped = JSON.stringify(message);
    if (attempts === 1) { firstPayload = mapped; throw new Error('Transport interrupted'); }
    assert.equal(mapped, firstPayload);
    return { data: { id: 'email-a' } };
  } } } as any;
  const draft = await monthlyProfitDraft(db, stripe, '2026-12');
  assert.equal(draft.review.sales, '25.00');
  assert.equal(draft.review.payment_fees, '0.65');
  assert.match(draft.text, /1 refund\(s\) are pending/);
  assert.match(draft.text, /The pledge rate is 30% of profit/);
  hasPendingRefund = false;
  const send = () => sendMonthlyProfitReport(db, stripe, resend, 'owner@example.com', now);
  await assert.rejects(send, /Transport interrupted/);
  assert.equal((await send()).state, 'sent');
  assert.equal((await send()).state, 'already_sent');
  assert.equal(attempts, 2);
  assert.equal(sql.prepare('SELECT COUNT(*) AS count FROM conservation_profit_months').get()?.count, 0);
  assert.equal(await publishProfitMonth(db, '2026-12', draft.review), false);
  assert.equal(await publishProfitMonth(db, '2026-12', {
    ...draft.review, shipping_costs: '0.00', supplier_costs: '0.00', import_fees: '0.00',
  }), true);
  assert.equal(sql.prepare('SELECT sales FROM conservation_profit_months').get()?.sales, '25.00');
});
