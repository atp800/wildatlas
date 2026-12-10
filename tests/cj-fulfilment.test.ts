import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { reserveCjPayment, runCjFulfilment } from '../functions/_lib/cj-fulfilment.ts';

function fixture() {
  const sql = new DatabaseSync(':memory:');
  for (const migration of ['0001_shop', '0005_cj_fulfilment']) {
    sql.exec(readFileSync(new URL(`../migrations/${migration}.sql`, import.meta.url), 'utf8'));
  }
  const db = {
    prepare: (statement: string) => ({ bind: (...values: any[]) => ({
      first: async () => sql.prepare(statement).get(...values) ?? null,
      all: async () => ({ results: sql.prepare(statement).all(...values) }),
      run: () => sql.prepare(statement).run(...values),
    }) }),
    batch: async (statements: any[]) => {
      sql.exec('BEGIN');
      try {
        const results = statements.map(s => { s.run(); return { success: true }; });
        sql.exec('COMMIT');
        return results;
      } catch (error) {
        sql.exec('ROLLBACK');
        throw error;
      }
    },
  };
  function order(suffix: string, prefix = 'cs_live_') {
    const id = prefix + suffix;
    sql.prepare(`INSERT INTO orders (id,order_number,stripe_checkout_session_id,paid_at,email,recipient_name,
      shipping_address,shipping_phone,currency,product_total,product_tax,shipping_total,shipping_tax,discount,total_paid,
      payment_status,fulfilment_status) VALUES (?,?,?,'2026-12-09T10:00:00Z','buyer@example.com','Test Person',
      '{"country":"GB","postal_code":"SW1A 1AA","city":"London","line1":"1 Test Street"}','+447700900123',
      'GBP','10.00','0.00','4.00','0.00','0.00','14.00','paid','unfulfilled')`).run(id, 'WA-' + suffix, id);
    sql.prepare(`INSERT INTO order_items (id,order_id,stripe_line_item_id,sku,name_at_purchase,fulfilment_type,quantity,
      regular_price,price,discount,tax,total,supplier_ref,supplier_variant_id)
      VALUES (?,?,?,'bottle','Bottle','physical',1,'10.00','10.00','0.00','0.00','10.00','cj','variant')`).run(id + '-line', id, id + '-line');
    return id;
  }
  return { db, sql, order };
}

test('CJ caps are enforced atomically across orders, days, repeats and unresolved payments', async () => {
  const {db, sql, order} = fixture();
  for (const suffix of ['A','B','C','D']) order(suffix);
  sql.exec(`INSERT INTO supplier_orders (id,order_id,supplier_ref,submission_reference,status,currency)
    SELECT id,id,'cj',order_number,'created','USD' FROM orders;
    INSERT INTO cj_fulfilment (supplier_order_id) SELECT id FROM supplier_orders`);
  const reserve = (suffix: string, amount: number, day = '2026-12-09') =>
    reserveCjPayment(db, 'cs_live_' + suffix, 'payment-' + suffix, amount, day);
  assert.equal(await reserve('A', 10001), false);
  assert.deepEqual(await Promise.all([reserve('A', 10000), reserve('B', 10000), reserve('C', 1)]), [true,true,false]);
  assert.equal(await reserve('A', 1), false);
  assert.equal(await reserve('C', 1, '2026-12-10'), false);
  sql.exec("UPDATE cj_fulfilment SET observed_paid_day='2026-12-09' WHERE supplier_order_id='cs_live_A'");
  assert.equal(await reserve('C', 10000, '2026-12-10'), true);
  sql.exec("UPDATE orders SET payment_status='refunded' WHERE id='cs_live_D'");
  assert.equal(await reserve('D', 10, '2026-12-11'), false);
});

test('a mixed order submits only its CJ item, never retries payment, and emails tracking once', async () => {
  const {db, sql, order} = fixture();
  const id = order('MIXED');
  order('TEST', 'cs_test_');
  sql.prepare(`INSERT INTO order_items (id,order_id,stripe_line_item_id,sku,name_at_purchase,fulfilment_type,
    quantity,regular_price,price,discount,tax,total) VALUES ('pdf',?,'pdf','pdf','PDF','digital',1,
    '3.00','3.00','0.00','0.00','3.00')`).run(id);
  let now = Date.parse('2026-12-09T12:00Z') / 1000;
  let status = 'CREATED';
  let created = 0;
  let payments = 0;
  let emails = 0;
  const cj = {
    freight: async () => [{logisticName: 'Courier', logisticPrice: 4}],
    createOrder: async body => {
      created++;
      assert.equal(body.payType, 3);
      assert.equal(body.isSandbox, 0);
      assert.deepEqual(body.products, [{vid:'variant',quantity:1,storeLineItemId:id + '-line'}]);
      return {orderId:'cj-order'};
    },
    order: async () => ({isSandbox:0,orderId:'cj-order',orderNum:'WA-MIXED',cjOrderCode:'SD-MIXED',orderStatus:status,
      currency:'USD',postageAmount:4,productList:[{storeLineItemId:id + '-line',vid:'variant',quantity:1}],
      trackNumber: status === 'SHIPPED' ? 'TEST-123' : undefined}),
    addCart: async () => ({successCount:1,addSuccessOrders:['SD-MIXED']}),
    confirmCart: async () => ({result:0,submitSuccess:false,successCount:1,shipmentsId:'cj-parent'}),
    shipmentOrders: async () => ({total:1,list:[{orderId:'cj-order',orderNum:'WA-MIXED',orderStatus:'UNPAID',isSandbox:0}]}),
    quote: async () => ({result:0,submitSuccess:false,successOrders:null,payId:'cj-quote',orderMoney:15,
      paymentInformation:{actualPayment:15,payableAmount:0,balanceDeduction:0}}),
    pay: async (parent, quote) => {
      payments++;
      assert.deepEqual([parent,quote],['cj-parent','cj-quote']);
      status = 'UNPAID';
      throw new Error('Connection lost after payment request');
    },
  };
  const resend = {emails:{send:async (message, options) => {
    assert.match(message.text, /Tracking number: TEST-123/);
    assert.equal(options.idempotencyKey, 'cj-dispatch/' + id);
    emails++;
    return {data:{id:'email-1'}};
  }}};
  const run = () => runCjFulfilment(db, cj as any, resend as any, '2026-12-09T09:00Z', 'CN', () => now++);
  await Promise.all([run(),run()]);
  assert.equal(sql.prepare('SELECT status FROM supplier_orders').get()?.status, 'payment_uncertain');
  await run();
  assert.equal(payments, 1);
  assert.equal(created, 1);
  assert.equal(sql.prepare('SELECT count(*) AS total FROM supplier_orders').get()?.total, 1);
  status = 'SHIPPED';
  await run();
  await run();
  assert.equal(emails, 1);
  assert.equal(sql.prepare('SELECT fulfilment_status FROM orders WHERE id=?').get(id)?.fulfilment_status, 'fulfilled');
  assert.equal(sql.prepare('SELECT tracking_number FROM shipments').get()?.tracking_number, 'TEST-123');
  assert.equal(sql.prepare('SELECT count(*) AS total FROM shipment_items').get()?.total, 1);
});
