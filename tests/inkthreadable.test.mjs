import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import sharp from 'sharp';
import { importProduct, syncStripe } from '../scripts/inkthreadable.mjs';
import { createInkthreadableClient } from '../scripts/lib/inkthreadable-client.mjs';
import { artworkSnapshot, inkthreadableOrderDesigns } from '../src/lib/inkthreadable-designs.mjs';
import { parseProduct, serializeProduct } from '../scripts/lib/product-files.mjs';

test('Inkthreadable signs the exact query, checks connection and returns only tracking fields', async () => {
  const requests = [];
  const client = createInkthreadableClient({ appId: 'APP-example', secretKey: 'test-key',
    fetchImpl: async (url, options) => {
      requests.push(url);
      assert.equal(options.redirect, 'error');
      const signedQuery = url.search.slice(1).split('&Signature=')[0];
      const expected = createHash('sha1').update(signedQuery + 'test-key').digest('hex');
      assert.equal(url.searchParams.get('Signature'), expected);
      assert.equal(url.searchParams.get('AppId'), 'APP-example');
      assert.equal(url.searchParams.has('format'), false);
      if (url.pathname.endsWith('/count.php')) return Response.json({ count: 0 });
      return Response.json({ order: { id: '12345', status: 'shipped', deleted: 'false',
        shipping_address: { firstName: 'test-customer' },
        shipping: { trackingNumber: 'ABC', shiped_at: '2026-12-17' }, payment: { paid_at: '2026-12-16' },
      } });
    },
  });
  await client.connect();
  assert.deepEqual(await client.order('12345'), {
    id: '12345', status: 'shipped', cancelled: false, trackingNumber: 'ABC', shippedAt: '2026-12-17', paidAt: '2026-12-16',
  });
  assert.deepEqual(requests.map(url => url.pathname), ['/api/orders/count.php', '/api/order.php']);
  assert.equal(requests[1].searchParams.get('id'), '12345');
  await assert.rejects(client.order('&limit=100'), /numeric/);
  assert.equal(requests.length, 2);
  const denied = createInkthreadableClient({ appId: 'APP-example', secretKey: 'test-key',
    fetchImpl: async () => Response.json({ error: 'test-key' }, { status: 403 }),
  });
  await assert.rejects(denied.connect(), error => /rejected/.test(error.message) && !error.message.includes('test-key'));
});

test('Inkthreadable probes the list endpoint if order count returns HTTP 500', async () => {
  const paths = [];
  const client = createInkthreadableClient({ appId: 'APP-example', secretKey: 'test-key', fetchImpl: async (url, options) => {
    paths.push([url.pathname, options.method]);
    if (options.method === 'POST') return Response.json([{ order: { id: 123, external_id: 'REF' } }], { status: 201 });
    if (url.pathname.endsWith('/count.php')) return new Response(null, { status: 500 });
    return Response.json([{ order: { id: 123, external_id: 'REF' } }]);
  } });
  await client.connect();
  assert.deepEqual(await client.findOrder('REF', '2026-12-17T00:00:00Z'), ['123']);
  assert.equal(await client.createOrder({ external_id: 'REF' }), '123');
  assert.deepEqual(paths.slice(0, 2), [['/api/orders/count.php', 'GET'], ['/api/orders.php', 'GET']]);
});

test('embroidery needs a valid ordered palette and HTTPS artwork before it can enter checkout', () => {
  const title = 'Embroidery Left chest';
  const src = 'https://print.example.com/shark.png';
  for (const palette of [undefined, [], ['black'], ['#123'], Array(7).fill('#ff0000')]) {
    assert.throws(() => artworkSnapshot({ decorations: [{ title, src, palette }] }), /one to six/);
  }
  const decoration = { title, src, palette: ['#ffffff', '#005EB8', '#000000'] };
  assert.throws(() => artworkSnapshot({ decorations: [{ ...decoration, src: 'http://example.com/art.png' }] }), /public HTTPS/);
  assert.throws(() => artworkSnapshot({ decorations: [decoration, decoration] }), /unique title/);
  assert.throws(() => artworkSnapshot({ designs: { front: src }, decorations: [decoration] }), /Choose either/);
  assert.deepEqual(inkthreadableOrderDesigns(artworkSnapshot({ designs: {}, decorations: [decoration] })), [
    { title, src, decoration: { palette: decoration.palette } },
  ]);
  assert.deepEqual(inkthreadableOrderDesigns(JSON.stringify({ front: src })), { front: src });
});

test('Inkthreadable drafts can be retried after a bad image and keep each SKU and artwork in checkout', async t => {
  const workspace = await mkdtemp(path.join(os.tmpdir(), 'wildatlas-ink-'));
  t.after(() => rm(workspace, { recursive: true, force: true }));
  await mkdir(path.join(workspace, 'src/content/products'), { recursive: true });
  const manifest = path.join(workspace, 'product.json');
  const product = { slug: 'ocean-sweatshirt', title: 'Ocean Sweatshirt', category: 'clothing',
    type: 'tops', subcategory: 'sweatshirt', price: 35, image: 'mockup.png', designs: { front: 'https://print.example.com/black.png' }, variants: [
      { id: 'black-small', label: 'Black / S', sku: 'INK-BLK-S' },
      { id: 'blue-medium', label: 'Blue / M', sku: 'INK-BLU-M', price: 36, image: 'blue.png',
        decorations: [{ title: 'Embroidery Left chest', src: 'https://print.example.com/blue.png', palette: ['#FFFFFF', '#003057'] }] },
    ],
  };
  await writeFile(manifest, JSON.stringify(product));
  const png = await sharp({ create: { width: 4, height: 4, channels: 3, background: 'blue' } }).png().toBuffer();
  await writeFile(path.join(workspace, 'mockup.png'), png);
  await assert.rejects(importProduct(manifest, { workspace }), { code: 'ENOENT' });
  await writeFile(path.join(workspace, 'blue.png'), png);
  const { output, assetDir, compliance } = await importProduct(manifest, { workspace });
  assert.equal((await sharp(await readFile(path.join(assetDir, '2.webp'))).metadata()).format, 'webp');
  const { data } = parseProduct(await readFile(output, 'utf8'));
  assert.equal(data.supplier, 'inkthreadable');
  assert.equal(data.type, 'tops');
  assert.equal(data.subcategory, 'sweatshirt');
  assert.equal(data.live, false);
  assert.deepEqual(data.variants[1].inkthreadableDecorations, product.variants[1].decorations);
  assert.ok(data.variants.every(variant => !variant.inStock && !variant.stripePriceId));
  assert.match(await readFile(compliance.file, 'utf8'), /INK-BLU-M/);
  await assert.rejects(importProduct(manifest, { workspace }), /already exists/);

  const products = new Map();
  const prices = new Map();
  const stripeClient = {
    products: {
      create: async params => {
        const entry = { ...params, id: `prod_${products.size}`, livemode: false };
        products.set(entry.id, entry);
        return entry;
      },
      retrieve: async id => products.get(id),
      update: async (id, params) => ({ ...products.get(id), ...params }),
    },
    prices: {
      create: async params => {
        const entry = { ...params, id: `price_mock${prices.size}`, active: true, type: 'one_time' };
        prices.set(entry.id, entry);
        return entry;
      },
      retrieve: async id => prices.get(id),
    },
  };
  const stripeOptions = { workspace, stripeClient, key: 'sk_test_fake' };
  await syncStripe(product.slug, 'test', stripeOptions);
  await syncStripe(product.slug, 'test', stripeOptions);
  assert.equal(products.size, 2);
  assert.equal(prices.size, 2);
  assert.equal(products.get('prod_1').metadata.inkthreadable_sku, 'INK-BLU-M');
  const updated = parseProduct(await readFile(output, 'utf8'));
  assert.equal(updated.data.live, false);
  const generate = () => spawnSync(process.execPath, [fileURLToPath(new URL('../scripts/generate-catalog.mjs', import.meta.url))],
    { cwd: workspace, encoding: 'utf8' });
  assert.equal(generate().status, 0);
  const readCatalog = async () => JSON.parse(await readFile(path.join(workspace, 'functions/_data/catalog.json'), 'utf8'));
  assert.deepEqual(await readCatalog(), {});

  updated.data.live = true;
  updated.data.inStock = true;
  updated.data.variants[0].inStock = true;
  await writeFile(output, serializeProduct(updated.data, updated.body));
  const generated = generate();
  assert.equal(generated.status, 0, generated.stderr);
  const catalog = await readCatalog();
  assert.deepEqual(Object.keys(catalog), ['ocean-sweatshirt::black-small', 'ocean-sweatshirt::blue-medium']);
  assert.equal(catalog['ocean-sweatshirt::black-small'].inStock, true);
  assert.equal(catalog['ocean-sweatshirt::blue-medium'].supplier, 'inkthreadable');
  assert.equal(catalog['ocean-sweatshirt::blue-medium'].supplierSku, 'INK-BLU-M');
  assert.equal(catalog['ocean-sweatshirt::blue-medium'].supplierVariantId, 'blue-medium');
  assert.equal(catalog['ocean-sweatshirt::blue-medium'].unitAmount, 3600);
  assert.deepEqual(JSON.parse(catalog['ocean-sweatshirt::black-small'].inkthreadableDesigns), product.designs);
  assert.deepEqual(JSON.parse(catalog['ocean-sweatshirt::blue-medium'].inkthreadableDesigns), product.variants[1].decorations);
  updated.data.inkthreadableSku = 'PARENT-SKU';
  delete updated.data.variants[1].inkthreadableSku;
  await writeFile(output, serializeProduct(updated.data));
  assert.match(generate().stderr, /missing inkthreadableSku/);
});
