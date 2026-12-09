import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCheckoutHandler } from '../functions/api/checkout.ts';
import { productOffers } from '../src/lib/products.mjs';
import { addToCart, cart, clearCart } from '../src/store/cart.ts';

const parent = { title: 'Bottle', price: 20, physical: true, live: true, inStock: true,
  image: { src: '/bottle.webp' }, variants: [
    { label: 'Blue', cjVariantId: 'blue', price: 20, stripePriceId: 'price_blue', inStock: true },
    { label: 'Green', cjVariantId: 'green', price: 25, stripePriceId: 'price_green', inStock: true },
    { label: 'Red', cjVariantId: 'red', price: 22, stripePriceId: 'price_red', inStock: false },
  ] };
const offers = productOffers('bottle', parent);

test('a sale stays on its variant and preview checkout snapshots the price actually charged', async () => {
  const [blue, green] = productOffers('bottle', { ...parent, variants: [
    { ...parent.variants[0], price: 25, salePrice: 20, saleStripePriceId: 'price_sale' },
    parent.variants[1],
  ] });
  assert.deepEqual([blue.regularPrice, blue.price, blue.stripePriceId], [25, 20, 'price_sale']);
  assert.equal(green.stripePriceId, 'price_green');
  assert.throws(() => productOffers('bad', { price: 25, salePrice: 20 }));
  let session: any;
  let sale = '20.00';
  const stripe = { prices: { retrieve: async () => ({ active: true, type: 'one_time', currency: 'gbp', unit_amount: 2000 }) },
    checkout: { sessions: { create: async (input: any) => { session = input; return { url: 'https://checkout.stripe.com/test' }; } } } };
  const run = createCheckoutHandler({ [blue.id]: { priceId: 'price_sale', regularPrice: '25.00', salePrice: sale,
    unitAmount: 2000, currency: 'gbp', physical: true, live: true, inStock: true, variant: 'Blue', supplierCost: '4.50', supplierCurrency: 'USD' } }, () => stripe as any);
  const db = { prepare: () => ({ bind: (sku: string) => ({ first: async () => sku === blue.id &&
    ({ price: '25.00', sale_price: sale, sale_stripe_price_id: 'price_sandbox' }) }) }) };
  const checkout = () => run({ request: new Request('https://preview.example/api/checkout', { method: 'POST',
    body: JSON.stringify({ items: [{ id: blue.id, quantity: 1, price: 1 }], shippingCountry: 'GB' }) }),
    env: { STRIPE_SECRET_KEY: 'sk_test_mock', CONSERVATION_MODE: 'test', SHOP_DB: db } });
  assert.equal((await checkout()).status, 200);
  assert.equal(session.line_items[0].price, 'price_sandbox');
  const saved = JSON.parse(session.metadata.item_1);
  assert.deepEqual([saved.sku, saved.regularPrice, saved.price, saved.supplierCost, saved.supplierCurrency],
    [blue.id, '25.00', '20.00', '4.50', 'USD']);
  sale = '21.00';
  assert.equal((await checkout()).status, 409);
});
const catalog = Object.fromEntries(offers.map(o => [o.id, { priceId: o.stripePriceId, unitAmount: o.price * 100,
  currency: 'gbp', physical: true, live: true, inStock: o.inStock }]));

test('different variants stay separate in cart and repeated same variant increments only itself', () => {
  clearCart();
  for (const o of [offers[0], offers[1], offers[0]]) addToCart({ id: o.id, name: o.title,
    priceId: o.stripePriceId, price: o.price, image: o.image.src, physical: true });
  assert.equal(Object.keys(cart.get()).length, 2);
  assert.equal(cart.get()['bottle::blue'].quantity, 2);
  assert.equal(cart.get()['bottle::green'].quantity, 1);
  assert.equal(cart.get()['bottle::green'].name, 'Bottle — Green');
  clearCart();
  assert.equal(productOffers('old', { title: 'Old', price: 5 })[0].id, 'old');
  assert.ok(productOffers('bottle', { ...parent, inStock: false }).every(o => !o.inStock));
});

test('checkout charges server prices for separate variants and rejects parent, unknown, sold out, mismatched and excessive requests', async () => {
  let created: any;
  let badPrice = false;
  const stripe = { prices: { retrieve: async (id: string) => ({ active: true, type: 'one_time', currency: 'gbp',
    unit_amount: badPrice ? 1 : id === 'price_blue' ? 2000 : 2500 }) },
    checkout: { sessions: { create: async (params: any) => { created = params; return { url: 'https://checkout.stripe.com/test' }; } } } };
  const handler = createCheckoutHandler(catalog, () => stripe as any);
  const request = (items: any[], shippingCountry = 'GB') => handler({ request: new Request('https://wildatlas.org/api/checkout', {
    method: 'POST', body: JSON.stringify({ items, shippingCountry }), headers: { 'Content-Type': 'application/json' },
  }), env: { STRIPE_SECRET_KEY: 'test-only' } });
  assert.equal((await request([{ id: 'bottle::blue', quantity: 2, price: 1 }, { id: 'bottle::green', quantity: 1 }])).status, 200);
  assert.deepEqual(created.line_items, [{ price: 'price_blue', quantity: 2 }, { price: 'price_green', quantity: 1 }]);
  assert.deepEqual(created.shipping_address_collection.allowed_countries, ['GB']);
  assert.deepEqual(created.shipping_options.map((option: any) => option.shipping_rate_data.fixed_amount.amount), [400]);
  assert.equal(created.automatic_tax, undefined);
  assert.equal((await request([{ id: 'bottle::blue', quantity: 1 }], 'US')).status, 200);
  assert.deepEqual(created.shipping_address_collection.allowed_countries, ['US']);
  assert.deepEqual(created.shipping_options.map((option: any) => option.shipping_rate_data.fixed_amount.amount), [1000]);
  assert.equal((await request([{ id: 'bottle::blue', quantity: 1 }], 'CH')).status, 400);
  assert.equal((await request([{ id: 'bottle::blue', quantity: 1 }], '')).status, 400);
  for (const id of ['bottle', 'bottle::missing', 'bottle::red', '__proto__']) {
    created = null;
    assert.equal((await request([{ id, quantity: 1 }])).status, 400);
    assert.equal(created, null);
  }
  assert.equal((await request([{ id: 'bottle::blue', quantity: 6 }, { id: 'bottle::blue', quantity: 5 }])).status, 400);
  badPrice = true;
  assert.equal((await request([{ id: 'bottle::blue', quantity: 1 }])).status, 409);
});
