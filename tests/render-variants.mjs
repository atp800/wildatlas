// Exercises the real Astro schema and grouped route without publishing a demo product.
import { writeFile, readFile, unlink } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { serializeProduct } from '../scripts/lib/product-files.mjs';
const slug = `variant-render-check-${process.pid}`;
const file = new URL(`../src/content/products/${slug}.md`, import.meta.url);
const data = { title: 'Variant render check', description: 'Test only', price: 20, physical: true,
  category: 'test', subcategory: 'bottle', image: '../../assets/products/art_lone_shark/art_lone_shark_1.jpeg',
  live: true, inStock: true, supplier: 'cj', cjProductId: 'fixture', variants: [
    { label: 'Blue / 500 ml', cjVariantId: 'fixture-blue', cjSku: 'blue', price: 20, stripePriceId: 'price_fixtureblue', inStock: true },
    { label: 'Green / 1 L', cjVariantId: 'fixture-green', cjSku: 'green', price: 25, stripePriceId: 'price_fixturegreen', inStock: false },
  ] };
const run = args => {
  const result = spawnSync(process.execPath, args, { encoding: 'utf8' });
  if (result.status !== 0) throw new Error(result.stdout + result.stderr);
};
await writeFile(file, serializeProduct(data, '\nFixture only.\n'), { flag: 'wx' });
try {
  run(['scripts/generate-catalog.mjs']);
  run(['node_modules/astro/bin/astro.mjs', 'build']);
  const html = await readFile(new URL(`../dist/product/${slug}/index.html`, import.meta.url), 'utf8');
  assert.match(html, /id="product-variant"/);
  assert.match(html, /Blue \/ 500 ml/);
  assert.match(html, /Green \/ 1 L/);
  assert.match(html, /£25\.00 — Sold out/);
  assert.match(html, new RegExp(`${slug}::fixture-blue`));
  const store = await readFile(new URL('../dist/store/index.html', import.meta.url), 'utf8');
  assert.match(store, /Choose options/);
  assert.match(store, /From £20\.00/);
  console.log('Grouped product schema, selector, sold-out label and shop card render passed.');
} finally {
  await unlink(file);
  run(['scripts/generate-catalog.mjs']);
  run(['node_modules/astro/bin/astro.mjs', 'build']);
}
