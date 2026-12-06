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
  const request = (items: any[]) => handler({ request: new Request('https://wildatlas.org/api/checkout', {
    method: 'POST', body: JSON.stringify({ items }), headers: { 'Content-Type': 'application/json' },
  }), env: { STRIPE_SECRET_KEY: 'test-only' } });
  assert.equal((await request([{ id: 'bottle::blue', quantity: 2, price: 1 }, { id: 'bottle::green', quantity: 1 }])).status, 200);
  assert.deepEqual(created.line_items, [{ price: 'price_blue', quantity: 2 }, { price: 'price_green', quantity: 1 }]);
  for (const id of ['bottle', 'bottle::missing', 'bottle::red', '__proto__']) {
    created = null;
    assert.equal((await request([{ id, quantity: 1 }])).status, 400);
    assert.equal(created, null);
  }
  assert.equal((await request([{ id: 'bottle::blue', quantity: 6 }, { id: 'bottle::blue', quantity: 5 }])).status, 400);
  badPrice = true;
  assert.equal((await request([{ id: 'bottle::blue', quantity: 1 }])).status, 409);
});
