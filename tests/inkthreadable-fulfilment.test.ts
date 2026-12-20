import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { runInkthreadableFulfilment } from '../functions/_lib/inkthreadable-fulfilment.ts';
import { reconcileShop } from '../functions/_lib/shop-reconciliation.ts';
import { savePaidOrder } from '../functions/_lib/shop-orders.ts';
import { createCheckoutHandler } from '../functions/api/checkout.ts';
import { createInkthreadableClient } from '../scripts/lib/inkthreadable-client.mjs';

const since = '2026-12-09T09:00:00Z';
const captured = Date.parse('2026-12-09T10:00:00Z') / 1000;
const designs = { front: 'https://art.example.com/shark-v1.png' };
const route = { since, routes: new Map([['GB', 'recorded' as const]]) };

function fixture(t) {
  const sql = new DatabaseSync(':memory:');
  t.after(() => sql.close());
  for (const name of ['0001_shop','0004_shop_operations','0005_cj_fulfilment','0007_inkthreadable_fulfilment']) {
    sql.exec(readFileSync(new URL(`../migrations/${name}.sql`, import.meta.url), 'utf8'));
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
  } as any;
  async function save(id: string, metadata: Record<string, string>, lines: { id: string; price: string }[], paidAt = captured) {
    const stripe = { paymentIntents: { retrieve: async () => ({ latest_charge: { paid: true, captured: true,
      created: paidAt, shipping: { name: 'Sample Recipient', address: {
        country: 'GB', line1: '1 Sample Street', city: 'London', postal_code: 'SW1A 1AA',
      } },
    } }) } };
    await savePaidOrder(db, stripe as any, {
      id, mode: 'payment', payment_status: 'paid', payment_intent: 'pi_' + id, currency: 'gbp',
      amount_total: 3500 * lines.length + 400, shipping_cost: { amount_total: 400, amount_tax: 0 },
      customer_details: { email: 'sample@example.com', phone: '+447700900123' }, metadata,
    } as any, lines.map(line => ({ id: line.id, amount_total: 3500, amount_discount: 0, amount_tax: 0,
      quantity: 1, price: { id: line.price, unit_amount: 3500 },
    })) as any);
  }
  return { db, sql, save };
}

test('paid checkout snapshots artwork, recovers a timed-out Inkthreadable POST and sends one mixed-order dispatch email', async t => {
  const { db, sql, save } = fixture(t);
  const embroidery = [{ title: 'Embroidery Front', src: 'https://art.example.com/shark-v1.png', palette: ['#CB333B', '#43B02A'] }];
  const offer = { name: 'Shark cap', regularPrice: '35.00', priceId: 'price_ink', unitAmount: 3500,
    currency: 'gbp', physical: true, live: true, inStock: true };
  let sessionConfig: any;
  const stripe = { prices: { retrieve: async () => ({ active: true, type: 'one_time', currency: 'gbp', unit_amount: 3500 }) },
    checkout: { sessions: { create: async body => { sessionConfig = body; return { url: 'https://checkout.stripe.com/test' }; } } } };
  const checkout = createCheckoutHandler({ ink: { ...offer, supplier: 'inkthreadable', supplierSku: 'BC054-BLK',
    inkthreadableDesigns: JSON.stringify(embroidery) }, cj: { ...offer, priceId: 'price_cj', supplier: 'cj' } }, () => stripe as any);
  const choose = (shippingCountry: string) => checkout({
    request: new Request('https://wildatlas.org/api/checkout', { method: 'POST', body: JSON.stringify({
      shippingCountry, items: [{id:'ink', quantity:1, designs: { front: 'https://ignored.example.com' }}, {id:'cj', quantity:1}],
    }) }), env: { STRIPE_SECRET_KEY: 'sk_live_mock', INKTHREADABLE_FULFILMENT_START: since, INKTHREADABLE_SHIPPING_METHODS: '{"GB":"recorded"}' },
  });
  assert.equal((await choose('US')).status, 400);
  assert.equal((await choose('GB')).status, 200);
  assert.deepEqual(JSON.parse(sessionConfig.metadata.ink_1), embroidery);
  const id = 'cs_live_ink';
  const lines = [{ id: 'li_cj', price: 'price_cj' }, { id: 'li_ink', price: 'price_ink' }];
  await save(id, sessionConfig.metadata, lines);
  // A repeated webhook cannot replace the artwork already stored against the paid Stripe line.
  await save(id, { ...sessionConfig.metadata, ink_1: '{"front":"https://art.example.com/shark-v2.png"}' }, lines);
  assert.deepEqual(sql.prepare('SELECT * FROM inkthreadable_order_artwork').all().map(row => [row.order_item_id, row.designs]),
    [['li_ink', JSON.stringify(embroidery)]]);
  const number = sql.prepare('SELECT order_number FROM orders').get()?.order_number;
  const reference = 'INK-' + number;
  let state = 'received';
  let posted = 0;
  let now = captured + 120;
  let tracking = 'FIRST-PARCEL';
  const supplier = createInkthreadableClient({ appId: 'APP-demo', secretKey: 'demoSecret', fetchImpl: async (url, options) => {
    if (options.method === 'POST') {
      posted++;
      assert.equal(url.pathname, '/api/orders.php');
      assert.equal(url.searchParams.get('Signature'), createHash('sha1').update(options.body + 'demoSecret').digest('hex'));
      assert.deepEqual(JSON.parse(options.body), {
        external_id: reference, brandName: 'Wild Atlas',
        shipping_address: { firstName: 'Sample', lastName: 'Recipient', address1: '1 Sample Street', address2: '',
          city: 'London', county: '', postcode: 'SW1A 1AA', country: 'United Kingdom', phone1: '+447700900123' },
        shipping: { shippingMethod: 'recorded' }, items: [{ pn: 'BC054-BLK', quantity: 1, designs: [
          { title: embroidery[0].title, src: embroidery[0].src, decoration: { palette: embroidery[0].palette } },
        ] }],
      });
      throw new Error('Connection ended after supplier accepted the order');
    }
    if (url.pathname.endsWith('/count.php')) return Response.json({ count: 0 });
    if (url.pathname.endsWith('/orders.php')) {
      assert.ok(url.searchParams.has('created_at_min'));
      return Response.json({ orders: [{ id: '4567', external_id: reference }] });
    }
    assert.equal(url.searchParams.get('id'), '4567');
    return Response.json({ order: { id: '4567', status: state, external_id: reference, items: [{ pn: 'BC054-BLK', quantity: '1' }],
      shipping: { trackingNumber: tracking, shiped_at: '2026-12-09T13:00:00Z' }, summary: { currency: 'GBP', shippingPrice: '4.00' },
    } });
  } });
  const emails: { key: string; text: string }[] = [];
  const resend = { emails: { send: async (message, options) => {
    emails.push({ key: options.idempotencyKey, text: message.text });
    if (emails.length === 1) throw new Error('Email response lost');
    return { data: { id: 'email-1' } };
  } } };
  const run = () => runInkthreadableFulfilment(db, supplier, resend as any, { ...route, brandName: 'Wild Atlas' }, () => now);
  await Promise.all([run(),run()]);
  assert.equal(posted, 1);
  assert.equal(sql.prepare('SELECT status FROM supplier_orders').get()?.status, 'submission_uncertain');
  now += 3 * 3600;
  await run();
  assert.equal(sql.prepare('SELECT status FROM supplier_orders').get()?.status, 'awaiting_payment');
  assert.equal(sql.prepare('SELECT external_order_id FROM supplier_orders').get()?.external_order_id, '4567');
  const scan = () => reconcileShop(db, { charges: { list: async () => ({ data: [], has_more: false }) } } as any, true, undefined, now);
  await scan();
  assert.ok(sql.prepare("SELECT * FROM shop_alerts WHERE kind='inkthreadable_fulfilment_issue' AND resolved_at IS NULL").get());
  state = 'paid'; // The supplier may already expose a partial parcel's tracking number.
  await run();
  assert.equal(sql.prepare('SELECT count(*) AS n FROM shipments').get()?.n, 0);
  assert.equal(emails.length, 0);
  state = 'shipped';
  tracking = 'FINAL-TRACK';
  await run();
  await scan();
  assert.ok(sql.prepare("SELECT * FROM shop_alerts WHERE kind='inkthreadable_dispatch_email_issue' AND resolved_at IS NULL").get());
  tracking = 'UPSTREAM-CHANGED';
  await run();
  await run();
  await scan();
  assert.equal(posted, 1);
  assert.equal(emails.length, 2);
  assert.deepEqual(emails[0], emails[1]);
  assert.equal(emails[0].key, 'inkthreadable-dispatch/' + id);
  assert.match(emails[0].text, /Tracking number: FINAL-TRACK/);
  assert.equal(sql.prepare('SELECT fulfilment_status FROM orders').get()?.fulfilment_status, 'unfulfilled');
  assert.equal(sql.prepare('SELECT order_item_id FROM shipment_items').get()?.order_item_id, 'li_ink');
  assert.equal(sql.prepare('SELECT order_item_id FROM supplier_order_items').get()?.order_item_id, 'li_ink');
  assert.equal(sql.prepare('SELECT status FROM supplier_orders').get()?.status, 'shipped');
  assert.equal(sql.prepare("SELECT count(*) AS n FROM shop_alerts WHERE kind LIKE 'inkthreadable%' AND resolved_at IS NULL").get()?.n, 0);
});

test('pilot scope excludes other orders and production holds missing artwork, refunds and previous manual shipments', async t => {
  const { db, sql, save } = fixture(t);
  for (const suffix of ['pilot','refund','manual','missing','old','test']) {
    const id = (suffix === 'test' ? 'cs_test_' : 'cs_live_') + suffix;
    const price = 'price_' + suffix;
    const metadata = { item_1: JSON.stringify({ sku: suffix, name: 'Sample product', priceId: price, regularPrice: '35.00', price: '35.00',
      physical: true, supplier: 'inkthreadable', supplierSku: 'PN-' + suffix }),
      ...(suffix === 'missing' ? {} : { ink_1: JSON.stringify(designs) }),
    };
    await save(id, metadata, [{ id: 'li_' + suffix, price }], suffix === 'old' ? captured - 7200 : captured);
  }
  sql.exec(`INSERT INTO refunds (id,order_id,stripe_refund_id,status,amount,shipping_refund) VALUES
      ('refund','cs_live_refund','re_pending','pending','1.00','0.00');
    INSERT INTO shipments (id,order_id,status,shipped_at) VALUES ('manual','cs_live_manual','shipped','2026-12-09T11:00:00Z');
    INSERT INTO shipment_items VALUES ('manual','li_manual',1);`);
  const posted: string[] = [];
  let now = captured + 3600;
  const supplier = { connect: async () => {}, createOrder: async body => { posted.push(body.items[0].pn); return '9876'; },
    orderDetails: async () => ({ status: 'shipped', external_id: 'INK-' + number,
      items: [{ pn: 'PN-pilot', quantity: 1 }], shipping: { trackingNumber: 'TRACKED' } }), };
  const number = sql.prepare("SELECT order_number FROM orders WHERE id='cs_live_pilot'").get()?.order_number as string;
  const resend = { emails: { send: async () => ({data: {id: 'mail'}}) } };
  const run = (pilotOrder?: string) => runInkthreadableFulfilment(db, supplier as any, resend as any, { ...route, pilotOrder }, () => now++);
  await run(number);
  assert.deepEqual(posted, ['PN-pilot']);
  assert.equal(sql.prepare('SELECT count(*) AS n FROM supplier_orders').get()?.n, 1);
  await run();
  await run();
  assert.deepEqual(posted, ['PN-pilot']);
  assert.equal(sql.prepare("SELECT fulfilment_status FROM orders WHERE id='cs_live_pilot'").get()?.fulfilment_status, 'fulfilled');
  assert.deepEqual(sql.prepare('SELECT status FROM supplier_orders ORDER BY status').all().map(x => x.status),
    ['review','review','review','shipped']);
});
