import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createCJClient } from '../scripts/lib/cj-client.mjs';
import { makeDraft, parseProduct, serializeProduct, selectVariant, pricePence, validateSlug, imageUrls } from '../scripts/lib/product-files.mjs';
import { trustedImageUrl, syncStripe, importProduct } from '../scripts/cj.mjs';
import { productOffers } from '../src/lib/products.mjs';
import { createComplianceRecord, renderCompliance, COMPLIANCE_MARKETS } from '../scripts/lib/compliance.mjs';

const now = Date.parse('2026-12-05T12:00:00Z');
const tokens = { accessToken: 'private-access', refreshToken: 'private-refresh',
  accessTokenExpiryDate: '2026-12-06T12:00:00Z', refreshTokenExpiryDate: '2027-01-01T00:00:00Z' };
function harness(responses, saved = null) {
  const calls = [], waits = [];
  const cache = { read: async () => saved, write: async value => { saved = value; } };
  const cj = createCJClient({ apiKey: 'private-key', cache, now: () => now, sleep: async ms => { waits.push(ms); },
    fetcher: async (url, options) => {
      calls.push({ url: new URL(url), ...options });
      assert.ok(responses.length, 'Unexpected CJ request');
      const next = responses.shift();
      return next instanceof Response ? next : Response.json({ code: 200, result: true, data: next });
    } });
  return { cj, calls, waits };
}

test('first connection exchanges only API key and reuses cached token for product calls', async () => {
  const h = harness([tokens, { pid: 'product-1' }, { content: [] }]);
  assert.deepEqual(await h.cj.connect(), { connected: true });
  await h.cj.product('product-1');
  await h.cj.search('bottle & cup', 2, 'GB');
  assert.deepEqual(JSON.parse(h.calls[0].body), { apiKey: 'private-key' });
  assert.equal(h.calls[1].headers['CJ-Access-Token'], 'private-access');
  assert.equal(h.calls[2].url.searchParams.get('keyWord'), 'bottle & cup');
  assert.equal(h.calls[2].url.searchParams.get('countryCode'), 'GB');
  assert.equal(h.calls[2].url.searchParams.get('page'), '2');
  assert.ok(h.waits.includes(1100));
});

test('expired access token uses refresh token; expired refresh falls back to API key', async () => {
  const old = { ...tokens, accessTokenExpiryDate: '2026-01-01' };
  const h = harness([tokens], old);
  await h.cj.connect();
  assert.match(h.calls[0].url.pathname, /refreshAccessToken$/);
  assert.deepEqual(JSON.parse(h.calls[0].body), { refreshToken: 'private-refresh' });
  const h2 = harness([tokens], { ...old, refreshTokenExpiryDate: '2026-01-01' });
  await h2.cj.connect();
  assert.match(h2.calls[0].url.pathname, /getAccessToken$/);
});

test('invalid refresh falls back once; rejected cached access token is renewed once', async () => {
  const invalid = code => Response.json({ result: false, code, message: 'private-key' });
  const h = harness([invalid(1600003), tokens], { ...tokens, accessTokenExpiryDate: '2026-01-01' });
  await h.cj.connect();
  assert.equal(h.calls.length, 2);
  const h2 = harness([invalid(1600001), tokens, { pid: 'p' }], tokens);
  assert.equal((await h2.cj.product('p')).pid, 'p');
  assert.equal(h2.calls.length, 3);
});

test('rate limits are bounded and upstream secrets never appear in errors', async () => {
  const limited = () => Response.json({ message: 'private-key private-access' }, { status: 429 });
  const h = harness([limited(), limited(), limited()], tokens);
  await assert.rejects(h.cj.product('p'), error => /429/.test(error.message) && !/private/.test(error.message));
  assert.equal(h.calls.length, 3);
});

test('concurrent requests serialize authentication and reject expired token responses', async () => {
  const h = harness([tokens, {}, {}]);
  await Promise.all([h.cj.product('p'), h.cj.stock('v')]);
  assert.equal(h.calls.filter(c => c.url.pathname.endsWith('getAccessToken')).length, 1);
  const bad = harness([{ ...tokens, accessTokenExpiryDate: 'invalid' }]);
  await assert.rejects(bad.cj.connect(), /invalid or expired/);
});

const product = { pid: 'p1', productNameEn: 'Bottle', status: '3', bigImage: 'https://cf.cjdropshipping.com/1.jpg',
  productImageSet: '["https://cf.cjdropshipping.com/2.jpg"]',
  variants: [{ vid: 'v1', pid: 'p1', variantSku: 'CJ-BLUE', variantKey: 'Blue', variantNameEn: 'Blue bottle', variantSellPrice: 3.5 }] };
function draft() { return makeDraft(product, selectVariant(product, 'v1'), {
  price: '24.99', category: 'accessories', subcategory: 'bottle', images: ['../../assets/products/test.webp'], date: '2026-12-05T12:00:00Z',
}); }

test('drafts preserve exact variant mapping and GBP price without publishing or supplier HTML', () => {
  const data = draft();
  assert.equal(data.price, 24.99);
  assert.equal(data.cjVariantId, 'v1');
  assert.equal(data.cjSku, 'CJ-BLUE');
  assert.equal(data.stripePriceId, '');
  assert.equal(data.live, false);
  assert.equal(data.inStock, false);
  assert.equal(data.physical, true);
  assert.deepEqual(parseProduct(serializeProduct(data)).data, data);
  const unusual = { ...data, title: 'Title: "quoted" # &\nnext line' };
  assert.deepEqual(parseProduct(serializeProduct(unusual)).data, unusual);
  assert.equal(imageUrls(product, product.variants[0]).length, 2);
  assert.deepEqual(imageUrls({ bigImage: 'https://cf.cjdropshipping.com/1.jpg',
    productImage: '["https://cf.cjdropshipping.com/1.jpg","https://cf.cjdropshipping.com/2.jpg"]' }, {}),
    ['https://cf.cjdropshipping.com/1.jpg', 'https://cf.cjdropshipping.com/2.jpg']);
});

test('invalid prices, traversal, unknown variants and unsafe image URLs fail closed', () => {
  for (const value of [0, -1, '12.345', '3-8', 'Infinity', '']) assert.throws(() => pricePence(value));
  for (const slug of ['../outside', 'x/y', 'UPPER', '', 'x'.repeat(101)]) assert.throws(() => validateSlug(slug));
  assert.throws(() => selectVariant(product, 'missing'));
  assert.throws(() => selectVariant({ ...product, status: '2' }, 'v1'));
  for (const url of ['http://cf.cjdropshipping.com/x', 'https://localhost/x', 'https://127.0.0.1/x', 'https://cf.cjdropshipping.com.evil.test/x', 'https://user:pass@cf.cjdropshipping.com/x']) assert.throws(() => trustedImageUrl(url));
  assert.equal(trustedImageUrl(product.bigImage).protocol, 'https:');
});

async function temporary(t) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'wildatlas-cj-test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

test('catalog excludes drafts without prices and rejects live imports without Stripe prices or variant IDs', async t => {
  const root = await temporary(t);
  const products = path.join(root, 'src/content/products');
  await mkdir(products, { recursive: true });
  const file = path.join(products, 'blue-bottle.md');
  const generate = () => spawnSync(process.execPath, [fileURLToPath(new URL('../scripts/generate-catalog.mjs', import.meta.url))], { cwd: root, encoding: 'utf8' });
  const data = draft();
  await writeFile(file, serializeProduct(data));
  assert.equal(generate().status, 0);
  assert.deepEqual(JSON.parse(await readFile(path.join(root, 'functions/_data/catalog.json'), 'utf8')), {});
  data.live = true;
  await writeFile(file, serializeProduct(data));
  assert.match(generate().stderr, /stripePriceId/);
  data.stripePriceId = 'price_123'; data.inStock = true;
  await writeFile(file, serializeProduct(data));
  assert.equal(generate().status, 0);
  const catalog = JSON.parse(await readFile(path.join(root, 'functions/_data/catalog.json'), 'utf8'));
  assert.equal(catalog['blue-bottle'].unitAmount, 2499);
  delete data.cjVariantId;
  await writeFile(file, serializeProduct(data));
  assert.match(generate().stderr, /cjVariantId/);
});

test('Stripe sync preserves draft state, maps fulfilment metadata, reuses matching prices and recovers from price failure', async t => {
  const directory = await temporary(t);
  const file = path.join(directory, 'blue-bottle.md');
  await writeFile(file, serializeProduct(draft(), '\nReviewed description.\n'));
  let productsCreated = 0, pricesCreated = 0, savedProduct, savedPrice, failPrice = true;
  const stripeClient = {
    products: {
      create: async (p, opts) => { assert.ok(opts.idempotencyKey); productsCreated++; return savedProduct = { ...p, id: 'prod_1', livemode: false }; },
      retrieve: async () => savedProduct,
      update: async (_, p) => savedProduct = { ...savedProduct, ...p },
    },
    prices: {
      create: async p => { if (failPrice) { failPrice = false; throw new Error('Network failed'); } pricesCreated++; return savedPrice = { ...p, id: 'price_1', active: true, type: 'one_time' }; },
      retrieve: async () => savedPrice,
    },
  };
  const options = { directory, key: 'sk_test_fake', stripeClient };
  await assert.rejects(syncStripe('blue-bottle', 'live', options), /live CJ_STRIPE_SECRET_KEY/);
  await assert.rejects(syncStripe('blue-bottle', 'test', options), /Network failed/);
  assert.equal(parseProduct(await readFile(file, 'utf8')).data.stripeProductId, 'prod_1');
  await syncStripe('blue-bottle', 'test', options);
  await syncStripe('blue-bottle', 'test', options);
  assert.equal(productsCreated, 1); assert.equal(pricesCreated, 1);
  assert.equal(savedProduct.metadata.physical, 'true');
  assert.equal(savedProduct.metadata.cj_variant_id, 'v1');
  const { data, body } = parseProduct(await readFile(file, 'utf8'));
  assert.equal(data.live, false); assert.equal(data.stripePriceId, 'price_1');
  assert.match(body, /Reviewed description/);
});

test('import writes local assets and an editable draft; re-imports cannot overwrite or duplicate a variant', async t => {
  const workspace = await temporary(t);
  const directory = path.join(workspace, 'src/content/products');
  await mkdir(directory, { recursive: true });
  const options = { variant: 'v1', slug: 'blue-bottle', price: '24.99', category: 'accessories', type: 'bottle' };
  const cj = { product: async () => product };
  let downloads = 0;
  const dependencies = { workspace, download: async () => { downloads++; return Buffer.from('fixture-image'); } };
  await importProduct(cj, 'p1', options, dependencies);
  const original = await readFile(path.join(directory, 'blue-bottle.md'), 'utf8');
  const { data } = parseProduct(original);
  assert.equal(data.cjVariantId, 'v1');
  assert.equal(data.subcategory, 'bottle');
  assert.equal(data.type, undefined);
  assert.equal(data.live, false);
  assert.equal(downloads, 2);
  const compliance = await readFile(path.join(workspace, 'docs/compliance/products/blue-bottle.md'), 'utf8');
  assert.match(compliance, /CJ-BLUE/);
  assert.match(compliance, /Not assessed/);
  for (const image of data.gallery) assert.equal(await readFile(path.resolve(directory, image), 'utf8'), 'fixture-image');
  await assert.rejects(importProduct(cj, 'p1', options, dependencies), /slug already exists/);
  await assert.rejects(importProduct(cj, 'p1', { ...options, slug: 'other' }, dependencies), /already imported/);
  assert.equal(await readFile(path.join(directory, 'blue-bottle.md'), 'utf8'), original);
});

test('grouped import, Stripe sync and generated catalogue preserve every variant and retry without duplicates', async t => {
  const workspace = await temporary(t);
  const directory = path.join(workspace, 'src/content/products');
  await mkdir(directory, { recursive: true });
  const p = { ...product, variants: [...product.variants, { ...product.variants[0], vid: 'v2', variantSku: 'CJ-GREEN', variantKey: 'Green' }] };
  await importProduct({ product: async () => p }, 'p1', { variants: 'all', slug: 'bottle', price: '20', category: 'accessories', type: 'drinkware', subcategory: 'bottle' },
    { workspace, download: async () => Buffer.from('image') });
  const file = path.join(directory, 'bottle.md');
  let { data } = parseProduct(await readFile(file, 'utf8'));
  assert.equal(data.variants.length, 2); assert.equal(data.cjVariantId, undefined);
  assert.equal(data.type, 'drinkware');
  assert.equal(data.subcategory, 'bottle');
  const compliance = await readFile(path.join(workspace, 'docs/compliance/products/bottle.md'), 'utf8');
  assert.match(compliance, /accessories \/ drinkware \/ bottle/);
  assert.match(compliance, /CJ-BLUE/); assert.match(compliance, /CJ-GREEN/);
  data.variants[1].price = 25;
  data.variants[1].cjProductId = 'p2';
  await writeFile(file, serializeProduct(data));
  const products = new Map(), prices = new Map();
  const stripeClient = {
    products: {
      create: async p => { const obj = { ...p, id: `prod_${products.size}`, livemode: false }; products.set(obj.id, obj); return obj; },
      retrieve: async id => products.get(id),
      update: async (id, p) => ({ ...products.get(id), ...p }),
    },
    prices: {
      create: async p => { const obj = { ...p, id: `price_${prices.size}`, active: true, type: 'one_time' }; prices.set(obj.id, obj); return obj; },
      retrieve: async id => prices.get(id),
    },
  };
  await syncStripe('bottle', 'test', { directory, key: 'sk_test_fake', stripeClient });
  await syncStripe('bottle', 'test', { directory, key: 'sk_test_fake', stripeClient });
  assert.equal(products.size, 2); assert.equal(prices.size, 2);
  assert.deepEqual([...products.values()].map(p => p.metadata.cj_variant_id), ['v1', 'v2']);
  assert.deepEqual([...products.values()].map(p => p.metadata.cj_product_id), ['p1', 'p2']);
  data = parseProduct(await readFile(file, 'utf8')).data;
  assert.deepEqual(productOffers('bottle', data).map(offer => offer.cjProductId), ['p1', 'p2']);
  data.live = true; data.inStock = true; data.variants[0].inStock = true;
  await writeFile(file, serializeProduct(data));
  const generate = () => spawnSync(process.execPath, [fileURLToPath(new URL('../scripts/generate-catalog.mjs', import.meta.url))], { cwd: workspace, encoding: 'utf8' });
  assert.equal(generate().status, 0);
  const catalog = JSON.parse(await readFile(path.join(workspace, 'functions/_data/catalog.json'), 'utf8'));
  assert.deepEqual(Object.keys(catalog), productOffers('bottle', data).map(o => o.id));
  assert.equal(catalog['bottle::v2'].unitAmount, 2500);
  const generatedModule = await import(pathToFileURL(path.join(workspace, 'functions/_data/catalog.mjs')).href);
  assert.deepEqual(generatedModule.default, catalog);
  assert.equal(catalog['bottle::v2'].inStock, false);
  assert.equal(catalog.bottle, undefined);
  data.stripePriceId = 'price_parent';
  delete data.variants[1].stripePriceId;
  await writeFile(file, serializeProduct(data));
  assert.match(generate().stderr, /stripePriceId/);
  data.variants[1].stripePriceId = 'price_1';
  data.variants[1].cjVariantId = 'v1';
  await writeFile(file, serializeProduct(data));
  assert.match(generate().stderr, /duplicate variant ID/);
});

test('compliance record includes every launch market, safe product data and no automatic approvals', async t => {
  assert.equal(COMPLIANCE_MARKETS.length, 36);
  assert.equal(COMPLIANCE_MARKETS.filter(m => m[2] === 'EU').length, 27);
  assert.equal(new Set(COMPLIANCE_MARKETS.map(m => m[0])).size, 36);
  const document = await renderCompliance('bottle', { ...draft(), title: '<script>alert(1)</script>\n# bad | title' }, '2026-12-06');
  for (const [code, name] of COMPLIANCE_MARKETS) assert.ok(document.includes(`### ${name} (${code})`));
  assert.ok(!document.includes('<script>')); assert.ok(!document.includes('\n# bad'));
  assert.ok(!document.includes('{{')); assert.match(document, /None recorded/);
  assert.match(document, /State\/local screening/);
  const workspace = await temporary(t);
  const first = await createComplianceRecord(workspace, 'bottle', draft());
  assert.equal(first.created, true);
  await writeFile(first.file, 'Reviewed evidence — preserve this.');
  const second = await createComplianceRecord(workspace, 'bottle', { ...draft(), title: 'Changed' });
  assert.equal(second.created, false);
  assert.equal(await readFile(first.file, 'utf8'), 'Reviewed evidence — preserve this.');
  await assert.rejects(createComplianceRecord(workspace, '../escape', draft()), /slug/);
});
