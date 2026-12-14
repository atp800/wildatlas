import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import Stripe from 'stripe';
import { onRequestPost } from '../functions/api/webhook.ts';
import { onRequestGet as download } from '../functions/api/download.ts';
import { orderStatusHandler } from '../functions/api/order-status.ts';
import { notifyShopAlerts, reconcileShop } from '../functions/_lib/shop-reconciliation.ts';
import { Resend } from 'resend';
import { onRequestPost as shopOps } from '../functions/api/shop-ops.ts';

test('signed webhooks reconcile mixed orders and out-of-order refunds in the real schema', async t => {
  const sql = new DatabaseSync(':memory:');
  sql.exec(readFileSync(new URL('../migrations/0001_shop.sql', import.meta.url), 'utf8'));
  sql.exec(readFileSync(new URL('../migrations/0004_shop_operations.sql', import.meta.url), 'utf8'));
  sql.exec(readFileSync(new URL('../migrations/0005_cj_fulfilment.sql', import.meta.url), 'utf8'));
  sql.exec(`INSERT INTO product_variants (id,sku,content_slug,name,fulfilment_type,currency,price,stripe_price_id,inventory_type)
    VALUES ('art','art','art','Art','digital','GBP','3.00','price_art','unlimited');
    INSERT INTO digital_files VALUES ('file1','art','print.jpg',1,'art/version1.jpg')`);
  const db = {
    prepare: (statement: string) => ({ bind: (...values: any[]) => ({
      first: async () => sql.prepare(statement).get(...values) ?? null,
      all: async () => ({ results: sql.prepare(statement).all(...values) }),
      run: () => sql.prepare(statement).run(...values),
    }) }),
    batch: async (statements: any[]) => {
      sql.exec('BEGIN');
      try {
        const result = statements.map(s => { s.run(); return { success: true }; });
        sql.exec('COMMIT');
        return result;
      } catch (error) {
        sql.exec('ROLLBACK');
        throw error;
      }
    },
  };
  const session = {
    id: 'cs_test_mixed', mode: 'payment', payment_status: 'paid', livemode: false, currency: 'gbp',
    payment_intent: 'pi_test', customer: 'cus_test', customer_details: { email: 'test@example.com' },
    total_details: { amount_tax: 410, amount_shipping: 400, amount_discount: 100 },
    shipping_cost: { amount_total: 400, amount_tax: 60 }, amount_total: 2600,
    discounts: [{ promotion_code: 'promo_test' }],
    metadata: {
      conservation_program: 'wildatlas-v1',
      item_1: JSON.stringify({ sku: 'bracelet', priceId: 'price_sale', name: 'Bracelet', regularPrice: '25.00',
        price: '20.00', physical: true, supplierCost: '5.00', supplierCurrency: 'USD' }),
      item_2: JSON.stringify({ sku: 'art', priceId: 'price_art', name: 'Print', regularPrice: '3.00', price: '3.00', physical: false }),
    },
  };
  const items = [
    { id: 'li_bracelet', amount_total: 1900, amount_discount: 100, amount_tax: 300,
      quantity: 1, price: { id: 'price_sale', unit_amount: 2000, product: { name: 'Bracelet', metadata: { physical: 'true' } } } },
    { id: 'li_art', amount_total: 300, amount_discount: 0, amount_tax: 50,
      quantity: 1, price: { id: 'price_art', unit_amount: 300, product: { name: 'Print', metadata: {
        physical: 'false', downloadURL: '/downloads/example.jpg',
      } } } },
  ];
  let refund = { id: 're_shipping', payment_intent: 'pi_test', currency: 'gbp',
    status: 'pending', amount: 400, created: 1796600002, metadata: { conservation_shipping_refund_pence: '400' } };
  let email: { html: string; key: string | null } | undefined;
  let sent = 0;
  t.mock.method(globalThis, 'fetch', async (input: string, init: RequestInit) => {
    const url = new URL(input);
    const path = url.pathname;
    if (path.endsWith('/line_items')) {
      return Response.json(url.searchParams.has('starting_after')
        ? { data: [items[1]], has_more: false } : { data: [items[0]], has_more: true });
    }
    if (path.endsWith('/sessions')) return Response.json({ data: [session], has_more: false });
    if (path.endsWith('/payment_intents/pi_test')) return Response.json({
      latest_charge: { paid: true, captured: true, created: 1796600000,
        shipping: { name: 'Test Buyer', address: { city: 'London' } } },
    });
    if (path.endsWith('/promotion_codes/promo_test')) return Response.json({ code: 'SAVE1' });
    if (path.includes('/refunds/')) return Response.json(refund);
    if (url.hostname === 'api.resend.com' && path === '/emails') {
      sent++;
      email = { ...JSON.parse(init.body as string), key: new Headers(init.headers).get('Idempotency-Key') };
      return Response.json({ id: 'email_test_' + sent });
    }
    throw new Error('Unexpected request ' + path);
  });
  const env = { SHOP_DB: db, CONSERVATION_MODE: 'test', STRIPE_SECRET_KEY: 'sk_test_fake',
    STRIPE_WEBHOOK_SECRET: 'whsec_test', RESEND_API_KEY: 're_test_only', DOWNLOAD_LINK_SECRET: 'test-download-secret' };
  const stripe = new Stripe(env.STRIPE_SECRET_KEY);
  async function event(type: string, object: unknown, livemode = false) {
    const payload = JSON.stringify({ type, livemode, data: { object } });
    const signature = await stripe.webhooks.generateTestHeaderStringAsync({ payload, secret: env.STRIPE_WEBHOOK_SECRET });
    return onRequestPost({ request: new Request('https://preview.example/api/webhook', {
      method: 'POST', body: payload, headers: { 'stripe-signature': signature },
    }), env });
  }
  const order = () => sql.prepare('SELECT * FROM orders').get()!;
  assert.equal((await event('checkout.session.completed', session, true)).status, 400);
  assert.equal((await event('refund.created', { id: refund.id })).status, 200);
  assert.equal(order().payment_status, 'paid');
  assert.equal(order().conservation_rate_bps, 3000);
  assert.equal(order().product_total, '22.00');
  assert.equal(order().product_tax, '3.50');
  assert.equal(order().discount_code, 'SAVE1');
  assert.equal(JSON.parse(order().shipping_address as string).city, 'London');
  assert.equal(sql.prepare("SELECT regular_price FROM order_items WHERE sku='bracelet'").get()?.regular_price, '25.00');
  assert.equal(sql.prepare("SELECT count(*) AS n FROM order_items").get()?.n, 2);
  refund.status = 'succeeded';
  assert.equal((await event('refund.updated', { id: refund.id, status: 'pending' })).status, 200);
  assert.equal(order().payment_status, 'partially_refunded');
  assert.equal(sql.prepare('SELECT shipping_refund FROM refunds').get()?.shipping_refund, '4.00');
  assert.equal((await event('checkout.session.completed', session)).status, 200);
  assert.equal((await event('checkout.session.async_payment_succeeded', session)).status, 200);
  assert.equal(order().payment_status, 'partially_refunded');
  assert.equal(email, undefined);
  assert.equal(sql.prepare('SELECT count(*) AS n FROM download_grants').get()?.n, 1);
  env.CONSERVATION_MODE = 'live';
  env.STRIPE_SECRET_KEY = 'sk_live_fake';
  assert.equal((await event('checkout.session.completed', { ...session, livemode: true }, true)).status, 200);
  assert.equal(email!.key, 'order-confirmation/cs_test_mixed');
  assert.match(email!.html, /Download print.jpg/);
  assert.match(email!.html, /preparing the physical items/);
  assert.equal((await event('checkout.session.completed', { ...session, livemode: true }, true)).status, 200);
  assert.equal(sent, 1);
  const orderNumber = order().order_number;
  const staffEnv = { ...env, SHOP_DB: db as any, SHOP_OPS_ADMIN_TOKEN: 'staff-test', SHOP_OPS_CRON_TOKEN: 'schedule-test' };
  const staff = (token: string) => shopOps({ env: staffEnv, request: new Request('https://wildatlas.org/api/shop-ops', {
    method: 'POST', headers: { Authorization: 'Bearer ' + token },
    body: JSON.stringify({ action: 'resend', order: orderNumber, requestId: '00000000-0000-4000-8000-000000000001' }),
  }) });
  assert.equal((await staff('schedule-test')).status, 404);
  assert.equal((await staff('staff-test')).status, 200);
  assert.equal((await staff('staff-test')).status, 200);
  assert.equal(sent, 2);
  assert.equal(sql.prepare('SELECT count(*) AS n FROM orders').get()?.n, 1);
  const link = email!.html.match(/https:\/\/wildatlas\.org\/api\/download\?token=[a-f0-9]{64}/)![0];
  const requestDownload = (url: string) => download({ request: new Request(url), env: {
    SHOP_DB: db as any, SHOP_DOWNLOADS: { get: async key => {
      assert.equal(key, 'art/version1.jpg');
      return { body: new Response('private image').body! };
    } },
  } });
  assert.equal((await requestDownload('https://preview.example/api/download')).status, 404);
  const permitted = await requestDownload(link);
  assert.equal(await permitted.text(), 'private image');
  assert.equal(permitted.headers.get('Cache-Control'), 'private, no-store');
  env.CONSERVATION_MODE = 'test';
  env.STRIPE_SECRET_KEY = 'sk_test_fake';
  sql.exec("UPDATE order_confirmation_attempts SET delivery_status='bounced' WHERE provider_id='email_test_2'");
  await reconcileShop(db as any, { charges: { list: async () => ({ has_more: false, data: [
    { id: 'ch_missing', paid: true, captured: true, livemode: false,
      metadata: { conservation_program: 'wildatlas-v1' }, payment_intent: 'pi_missing' },
  ] }) } } as any, false, undefined, 1796600000 + 49 * 3600);
  assert.deepEqual(sql.prepare('SELECT kind FROM shop_alerts ORDER BY kind').all().map(r => r.kind),
    ['awaiting_dispatch', 'confirmation_issue', 'missing_order']);
  const notify = new Resend('re_test_only');
  assert.equal(await notifyShopAlerts(db as any, notify, 'ops@example.com'), 3);
  assert.equal(await notifyShopAlerts(db as any, notify, 'ops@example.com'), 0);
  assert.equal(sent, 3);
  sql.exec("UPDATE orders SET fulfilment_status='fulfilled'; UPDATE order_confirmation_attempts SET delivery_status='delivered'");
  await reconcileShop(db as any, { charges: { list: async () => ({ has_more: false, data: [] }) } } as any, false,
    undefined, 1796600000 + 50 * 3600);
  assert.deepEqual(sql.prepare('SELECT kind FROM shop_alerts WHERE resolved_at IS NULL').all().map(r => r.kind), ['missing_order']);
  refund = { ...refund, id: 're_products', amount: 2200, metadata: {} } as typeof refund;
  assert.equal((await event('refund.created', { id: refund.id })).status, 200);
  assert.equal(order().payment_status, 'refunded');
  assert.equal(sql.prepare('SELECT count(*) AS n FROM refunds').get()?.n, 2);
  assert.equal(sql.prepare('SELECT count(*) AS n FROM customers').get()?.n, 1);
  assert.equal(sql.prepare('SELECT count(*) AS n FROM orders').get()?.n, 1);
  assert.equal((await requestDownload(link)).status, 404);
  sql.close();
});

test('return page only trusts an actual paid Stripe shop session and exposes no customer data', async () => {
  const session = { livemode: false, mode: 'payment', status: 'complete', payment_status: 'unpaid',
    metadata: { conservation_program: 'wildatlas-v1' }, customer_details: { email: 'private@example.com' } };
  let calls = 0;
  const handler = orderStatusHandler(() => ({ checkout: { sessions: {
    retrieve: async () => { calls++; return session; },
  } } }) as any);
  const check = (query = '') => handler({
    request: new Request('https://preview.example/api/order-status' + query),
    env: { CONSERVATION_MODE: 'test' },
  });
  assert.equal((await check()).status, 400);
  assert.equal((await check('?session_id=cs_live_1234567890')).status, 404);
  assert.equal(calls, 0);
  const query = '?session_id=cs_test_1234567890';
  assert.deepEqual(await (await check(query)).json(), { state: 'pending' });
  session.payment_status = 'paid';
  assert.deepEqual(await (await check(query)).json(), { state: 'paid' });
  session.metadata.conservation_program = '';
  assert.equal((await check(query)).status, 404);
});
