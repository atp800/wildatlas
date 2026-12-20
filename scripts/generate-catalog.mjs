// Generates JSON and an ESM catalogue from the product content files.
// The checkout Function uses it to resolve prices server-side, so the browser
// can never choose what a product costs. Run automatically by `npm run build`
// (prebuild) and `npm run dev` (predev).
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseProduct } from './lib/product-files.mjs';
import { optionId, productOffers } from '../src/lib/products.mjs';
import { artworkSnapshot } from '../src/lib/inkthreadable-designs.mjs';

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

function readArtwork(data, file) {
  if (!data) return undefined;
  try {
    return artworkSnapshot({ designs: data.inkthreadableDesigns, decorations: data.inkthreadableDecorations });
  } catch (error) { fail(`${file}: ${error.message}`); }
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
      const variantId = variant && optionId(parent.supplier, variant);
      if (typeof variantId !== 'string' || !variantId.trim() || seen.has(variantId)) fail(`${file}: missing or duplicate variant ID`);
      if (parent.supplier === 'inkthreadable' && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(variantId)) fail(`${file}: invalid Inkthreadable option ID`);
      if (parent.supplier === 'cj' && (typeof variant.cjSku !== 'string' || !variant.cjSku.trim())) fail(`${file}: missing variant cjSku`);
      if (typeof variant.label !== 'string' || !variant.label.trim()) fail(`${file}: missing variant label`);
      seen.add(variantId);
    }
  }
  const isInkthreadable = parent.supplier === 'inkthreadable';
  const parentArtwork = isInkthreadable && readBoolean(parent, 'live', file, false) ? readArtwork(parent, file) : undefined;
  for (const [index, offer] of productOffers(parentId, parent).entries()) {
  const { id, ...frontmatter } = offer;

  // Drafts need no Stripe objects and must never become checkout products.
  if (!readBoolean(frontmatter, 'live', file, false)) continue;

  if (frontmatter.supplier === 'cj') {
    for (const field of ['cjProductId', 'cjVariantId', 'cjSku']) {
      if (typeof frontmatter[field] !== 'string' || !frontmatter[field].trim()) fail(`${file} is missing ${field}`);
    }
    if (frontmatter.physical !== true) fail(`${file}: CJ products must be physical`);
  }
  let inkthreadableDesigns;
  if (isInkthreadable) {
    const sku = frontmatter.inkthreadableSku;
    if (typeof sku !== 'string' || !sku.trim()) fail(`${file} is missing inkthreadableSku`);
    if (frontmatter.physical !== true) fail(`${file}: Inkthreadable products must be physical`);
    inkthreadableDesigns = readArtwork(parent.variants?.[index], file) ?? parentArtwork;
  }

  const priceId = readValue(frontmatter, 'stripePriceId');
  if (!priceId) fail(`${file} is missing "stripePriceId"`);
  if (!/^price_[A-Za-z0-9]+$/.test(priceId)) fail(`${file} has an invalid "stripePriceId": ${priceId}`);

  if (priceOwners.has(priceId)) {
    fail(`${file} and ${priceOwners.get(priceId)} share the same Stripe price ID (${priceId})`);
  }
  priceOwners.set(priceId, file);
  const regularId = frontmatter.regularStripePriceId;
  if (frontmatter.salePrice != null) {
    if (!/^price_[A-Za-z0-9]+$/.test(regularId ?? '') || priceOwners.has(regularId)) {
      fail(`${file}: invalid or duplicate regular Stripe price for ${id}`);
    }
    priceOwners.set(regularId, file);
  }
  const decimal = /^\d+(\.\d{1,2})?$/;
  if (!decimal.test(String(frontmatter.regularPrice))) fail(`${file}: invalid regular price`);
  if (frontmatter.supplierCost != null && (!decimal.test(String(frontmatter.supplierCost)) ||
      !/^[A-Z]{3}$/.test(frontmatter.supplierCurrency ?? ''))) fail(`${file}: invalid supplier cost/currency`);

  const price = readValue(frontmatter, 'price');
  if (!price) fail(`${file} is missing "price"`);
  if (!/^\d+(\.\d{1,2})?$/.test(price)) fail(`${file} has an invalid "price": ${price}`);
  const unitAmount = Math.round(Number(price) * 100);
  if (!Number.isInteger(unitAmount) || unitAmount <= 0) {
    fail(`${file} has a price that is not a positive amount: ${price}`);
  }

  entries.push({
    id,
    slug: parentId,
    name: parent.title,
    variant: frontmatter.label ?? null,
    regularPrice: Number(frontmatter.regularPrice).toFixed(2),
    regularPriceId: regularId,
    salePrice: frontmatter.salePrice == null ? null : Number(frontmatter.salePrice).toFixed(2),
    supplier: frontmatter.supplier ?? null,
    supplierSku: (isInkthreadable ? frontmatter.inkthreadableSku?.trim() : frontmatter.cjSku) ?? null,
    supplierVariantId: optionId(parent.supplier, frontmatter) ?? null,
    supplierCost: frontmatter.supplierCost == null ? null : Number(frontmatter.supplierCost).toFixed(2),
    supplierCurrency: frontmatter.supplierCurrency ?? null,
    inkthreadableDesigns,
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
// Ordinary ESM works in both Node tests and the older Pages Functions compiler.
// JSON import attributes are not supported by Cloudflare's Wrangler 3 builder.
const modulePath = path.join(path.dirname(outputPath), 'catalog.mjs');
const moduleSource = `// Generated by scripts/generate-catalog.mjs; do not edit.\nexport default ${json.trim()};\n`;

await mkdir(path.dirname(outputPath), { recursive: true });
if (await readFile(modulePath, 'utf8').catch(() => null) !== moduleSource) {
  await writeFile(modulePath, moduleSource);
}
const existing = await readFile(outputPath, 'utf8').catch(() => null);

if (existing === json) {
  console.log(`✔ catalog: ${entries.length} products up to date`);
} else {
  await writeFile(outputPath, json);
  console.log(`✔ catalog: wrote ${entries.length} products to ${path.relative(root, outputPath)}`);
}
