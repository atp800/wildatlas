// Generates functions/_data/catalog.json from the product content files.
// The checkout Function uses it to resolve prices server-side, so the browser
// can never choose what a product costs. Run automatically by `npm run build`
// (prebuild) and `npm run dev` (predev).
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseProduct } from './lib/product-files.mjs';
import { productOffers } from '../src/lib/products.mjs';

const root = process.cwd();
const productsDir = path.join(root, 'src', 'content', 'products');
const outputPath = path.join(root, 'functions', '_data', 'catalog.json');

// Everything in the store is priced in pounds; the checkout Function checks
// that Stripe still agrees before it creates a session.
const CURRENCY = 'gbp';

function fail(message) {
  console.error(`✖ catalog: ${message}`);
  process.exit(1);
}

function readFrontmatter(source, file) {
  try { return parseProduct(source).data; }
  catch (error) { fail(`${file}: ${error.message}`); }
}

function readValue(frontmatter, key) {
  const value = frontmatter[key];
  return value === undefined || value === null || value === '' ? undefined : String(value);
}

function readBoolean(frontmatter, key, file, fallback) {
  const value = readValue(frontmatter, key);
  if (value === undefined) {
    if (fallback === undefined) fail(`${file} is missing "${key}"`);
    return fallback;
  }
  if (value === 'true') return true;
  if (value === 'false') return false;
  fail(`${file} has a non-boolean "${key}": ${value}`);
}

const files = (await readdir(productsDir)).filter((file) => /\.mdx?$/.test(file)).sort();
if (files.length === 0) fail(`no products found in ${path.relative(root, productsDir)}`);

const entries = [];
const priceOwners = new Map();

for (const file of files) {
  const source = await readFile(path.join(productsDir, file), 'utf8');
  const parent = readFrontmatter(source, file);
  const parentId = file.replace(/\.mdx?$/, '');
  if (parent.variants !== undefined) {
    if (!Array.isArray(parent.variants) || !parent.variants.length) fail(`${file}: variants must be a nonempty list`);
    const seen = new Set();
    for (const variant of parent.variants) {
      if (!variant || typeof variant.cjVariantId !== 'string' || !variant.cjVariantId.trim() || seen.has(variant.cjVariantId)) fail(`${file}: missing or duplicate variant ID`);
      if (typeof variant.label !== 'string' || !variant.label.trim()) fail(`${file}: missing variant label`);
      seen.add(variant.cjVariantId);
    }
  }
  for (const offer of productOffers(parentId, parent)) {
  const { id, ...frontmatter } = offer;

  // Drafts need no Stripe objects and must never become checkout products.
  if (!readBoolean(frontmatter, 'live', file, false)) continue;

  if (frontmatter.supplier === 'cj') {
    for (const field of ['cjProductId', 'cjVariantId', 'cjSku']) {
      if (typeof frontmatter[field] !== 'string' || !frontmatter[field].trim()) fail(`${file} is missing ${field}`);
    }
    if (frontmatter.physical !== true) fail(`${file}: CJ products must be physical`);
  }

  const priceId = readValue(frontmatter, 'stripePriceId');
  if (!priceId) fail(`${file} is missing "stripePriceId"`);
  if (!/^price_[A-Za-z0-9]+$/.test(priceId)) fail(`${file} has an invalid "stripePriceId": ${priceId}`);

  if (priceOwners.has(priceId)) {
    fail(`${file} and ${priceOwners.get(priceId)} share the same Stripe price ID (${priceId})`);
  }
  priceOwners.set(priceId, file);

  const price = readValue(frontmatter, 'price');
  if (!price) fail(`${file} is missing "price"`);
  if (!/^\d+(\.\d{1,2})?$/.test(price)) fail(`${file} has an invalid "price": ${price}`);
  const unitAmount = Math.round(Number(price) * 100);
  if (!Number.isInteger(unitAmount) || unitAmount <= 0) {
    fail(`${file} has a price that is not a positive amount: ${price}`);
  }

  entries.push({
    id,
    priceId,
    unitAmount,
    currency: CURRENCY,
    physical: readBoolean(frontmatter, 'physical', file),
    inStock: readBoolean(frontmatter, 'inStock', file, true),
    live: readBoolean(frontmatter, 'live', file, false),
  });
  }
}

const catalog = Object.fromEntries(entries.map(({ id, ...product }) => [id, product]));
const json = `${JSON.stringify(catalog, null, 2)}\n`;

await mkdir(path.dirname(outputPath), { recursive: true });
const existing = await readFile(outputPath, 'utf8').catch(() => null);

if (existing === json) {
  console.log(`✔ catalog: ${entries.length} products up to date`);
} else {
  await writeFile(outputPath, json);
  console.log(`✔ catalog: wrote ${entries.length} products to ${path.relative(root, outputPath)}`);
}
