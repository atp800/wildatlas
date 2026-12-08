import { parseArgs } from 'node:util';
import { loadEnvFile } from 'node:process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, readdir, open, unlink, rename, access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import Stripe from 'stripe';
import { createCJClient } from './lib/cj-client.mjs';
import { parseProduct, serializeProduct, validateSlug, pricePence, selectVariant, imageUrls, makeDraft, stripeMetadata } from './lib/product-files.mjs';
import { createComplianceRecord } from './lib/compliance.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const privateDir = path.join(root, '.cj-local');
const productDir = path.join(root, 'src/content/products');
const hash = value => createHash('sha256').update(value).digest('hex');
const help = `WildAtlas CJ importer

Put CJ_API_KEY in .env.cj.local (copy .env.cj.example). Never pass keys on the command line.

npm run cj -- connect
npm run cj -- search "travel bottle" [--page 2] [--country GB]
npm run cj -- details PRODUCT_ID
npm run cj -- stock VARIANT_ID
npm run cj -- import PRODUCT_ID --variants ID1,ID2 --slug travel-bottle --price 24.99 --category accessories --type bottle [--title "Travel bottle"]
Use --variants all to import all variants, or --variant ID for a legacy single-variant listing.
npm run cj -- stripe blue-bottle --mode test|live
npm run cj -- compliance PRODUCT_SLUG

Selected variants share one listing. Edit individual prices and availability in the CMS.
Every import also creates an editable compliance record under docs/compliance/products/.
Import does not publish, charge customers, or place CJ orders. Set retail price in GBP yourself;
CJ supplier costs are USD and exclude your shipping/tax/margin decisions.
See docs/CJ_DROPSHIPPING.md for editing, Stripe setup, publishing and manual fulfilment.`;

async function exists(file) { try { await access(file); return true; } catch (error) { if (error.code === 'ENOENT') return false; throw error; } }

async function privateWrite(file, data) {
  await writeFile(`${file}.tmp`, JSON.stringify(data, null, 2), { mode: 0o600 });
  await rename(`${file}.tmp`, file);
}

function client() {
  const apiKey = process.env.CJ_API_KEY?.trim();
  const cacheFile = path.join(privateDir, 'tokens.json');
  const keyHash = hash(apiKey || '');
  return createCJClient({ apiKey, cache: {
    async read() {
      let saved;
      try { saved = JSON.parse(await readFile(cacheFile, 'utf8')); }
      catch (error) { if (error.code === 'ENOENT' || error instanceof SyntaxError) return null; throw error; }
      return saved.keyHash === keyHash ? saved.tokens : null;
    },
    write: tokens => privateWrite(cacheFile, { keyHash, tokens }),
  } });
}

export function trustedImageUrl(value) {
  const url = new URL(value);
  const host = url.hostname.toLowerCase();
  if (url.protocol !== 'https:' || url.username || url.password || url.port ||
    !['cjdropshipping.com', 'aliyuncs.com'].some(domain => host.endsWith(`.${domain}`))) {
    throw new Error('Unsupported CJ image host. Use an HTTPS image on a CJ or Aliyun CDN.');
  }
  return url;
}

async function downloadImage(url) {
  const response = await fetch(trustedImageUrl(url), { redirect: 'error', signal: AbortSignal.timeout(30000) });
  if (!response.ok || !response.headers.get('content-type')?.startsWith('image/')) throw new Error('CJ image download failed. No draft was created.');
  const max = 15 * 1024 * 1024;
  if (Number(response.headers.get('content-length')) > max) { await response.body?.cancel(); throw new Error('CJ image is too large.'); }
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > max) throw new Error('CJ image is too large.');
    chunks.push(chunk);
  }
  // Decode and re-encode rather than writing supplier bytes directly to the site.
  return sharp(Buffer.concat(chunks), { limitInputPixels: 40_000_000 })
    .rotate().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).webp({ quality: 85 }).toBuffer();
}

export async function importProduct(cj, pid, options, { workspace = root, download = downloadImage } = {}) {
  const productDir = path.join(workspace, 'src/content/products');
  const slug = validateSlug(options.slug);
  pricePence(options.price);
  for (const field of ['category', 'type']) {
    if (!options[field]?.trim()) throw new Error(`Import requires --${field}.`);
  }
  const output = path.join(productDir, `${slug}.md`);
  if (await exists(output) || await exists(path.join(productDir, `${slug}.mdx`))) throw new Error('That product slug already exists. Existing content was not changed.');
  if (!!options.variant === !!options.variants) throw new Error('Choose either --variant ID or --variants ID1,ID2 (or all).');
  const product = await cj.product(pid);
  if (product.pid !== pid) throw new Error('CJ returned a different product ID.');
  const ids = options.variants === 'all' ? (product.variants ?? []).map(v => v.vid)
    : (options.variants || options.variant).split(',').map(id => id.trim());
  if (!ids.length || ids.length > 100 || new Set(ids).size !== ids.length) throw new Error('Choose 1–100 unique variant IDs.');
  const selected = ids.map(id => selectVariant(product, id));
  for (const file of await readdir(productDir)) {
    if (!/\.mdx?$/.test(file)) continue;
    const { data } = parseProduct(await readFile(path.join(productDir, file), 'utf8'));
    const existing = data.variants?.map(v => v.cjVariantId) ?? [data.cjVariantId];
    if (data.supplier === 'cj' && ids.some(id => existing.includes(id))) throw new Error(`This variant is already imported in ${file}. Edit that product instead.`);
  }
  const variant = selected[0];
  const urls = [...new Set(selected.flatMap(v => imageUrls(product, v)))];
  if (!urls.length) throw new Error('CJ returned no images.');
  // Fetch and validate all images before creating any public assets or content.
  const images = [];
  for (const url of urls) images.push(await download(url));
  const assetDir = path.join(workspace, 'src/assets/products/cj', slug);
  if (await exists(assetDir)) throw new Error('An image folder already exists for this slug. Inspect it before retrying.');
  await mkdir(path.dirname(assetDir), { recursive: true });
  await mkdir(assetDir);
  const written = [];
  let compliance;
  try {
    for (const [i, bytes] of images.entries()) {
      const file = path.join(assetDir, `${i + 1}.webp`);
      await writeFile(file, bytes, { flag: 'wx' });
      written.push(file);
    }
    const data = makeDraft(product, variant, { ...options,
      images: images.map((_, i) => `../../assets/products/cj/${slug}/${i + 1}.webp`) });
    if (options.variants) {
      data.title = options.title || product.productNameEn;
      data.description = data.title;
      delete data.cjVariantId; delete data.cjSku; delete data.cjVariantName;
      data.variants = selected.map(v => ({
        label: v.variantKey || v.variantNameEn || v.variantSku,
        cjVariantId: v.vid, cjSku: v.variantSku, price: data.price,
        stripePriceId: '', inStock: false,
        image: data.gallery[urls.indexOf(imageUrls(product, v)[0])],
      }));
    }
    compliance = await createComplianceRecord(workspace, slug, data);
    // Do not insert supplier HTML into Markdown/MDX. Review and write original copy in the CMS.
    await writeFile(output, serializeProduct(data, '\nAdd your reviewed product description here before publishing.\n'), { flag: 'wx' });
  } catch (error) {
    for (const file of written) await unlink(file);
    if (compliance?.created) await unlink(compliance.file);
    // Leave the empty directory for inspection; never recursively delete paths.
    throw error;
  }
  console.log(`Created draft: src/content/products/${slug}.md\nImages: src/assets/products/cj/${slug}/\nNext: edit copy, review shipping and price, then run npm run cj -- stripe ${slug} --mode test (or live).\nThe draft is hidden and out of stock until you explicitly enable it.`);
  console.log(`Compliance record: docs/compliance/products/${slug}.md (${compliance.created ? 'created; all markets unassessed' : 'existing record preserved; review variant coverage'}).`);
}

export async function syncStripe(slug, mode, { directory = productDir,
  key = process.env.CJ_STRIPE_SECRET_KEY?.trim(), stripeClient } = {}) {
  validateSlug(slug);
  if (!['test', 'live'].includes(mode)) throw new Error('Choose --mode test or --mode live explicitly.');
  if (!key?.match(new RegExp(`^(sk|rk)_${mode}_`))) throw new Error(`Set a ${mode} CJ_STRIPE_SECRET_KEY in .env.cj.local. This must belong to the same Stripe account/mode as checkout.`);
  const file = path.join(directory, `${slug}.md`);
  const { data, body } = parseProduct(await readFile(file, 'utf8'));
  if (data.supplier !== 'cj' || !data.cjProductId || data.physical !== true) throw new Error('This is not a valid imported CJ product.');
  const rows = data.variants ?? [data];
  if (!Array.isArray(rows) || !rows.length || new Set(rows.map(v => v.cjVariantId)).size !== rows.length) throw new Error('Invalid or duplicate variants.');
  for (const row of rows) {
    if (!row.cjVariantId || !row.cjSku) throw new Error('Missing CJ variant ID or SKU.');
    if (data.variants && (typeof row.label !== 'string' || !row.label.trim())) throw new Error('Every variant needs an option label.');
    pricePence(row.price);
  }
  const stripe = stripeClient ?? new Stripe(key);
  for (const row of rows) {
  const amount = pricePence(row.price);
  const metadata = stripeMetadata({ ...data, ...row, cjProductId: row.cjProductId?.trim() || data.cjProductId }, slug);
  const name = data.variants ? `${data.title} — ${row.label}` : data.title;
  let product;
  if (row.stripeProductId) {
    product = await stripe.products.retrieve(row.stripeProductId);
    if (product.deleted || product.livemode !== (mode === 'live') || product.metadata.cj_variant_id !== row.cjVariantId) {
      throw new Error('Existing Stripe product does not match this variant/account mode. Use separate test product files for test mode.');
    }
    product = await stripe.products.update(product.id, { name, metadata });
  } else {
    const params = { name, metadata };
    product = await stripe.products.create(params, { idempotencyKey: `cj-product-${hash(JSON.stringify(params))}` });
    // Persist immediately so a price API failure can be retried without creating another product.
    row.stripeProductId = product.id;
    await writeFile(file, serializeProduct(data, body));
  }
  let price;
  if (row.stripePriceId) {
    price = await stripe.prices.retrieve(row.stripePriceId);
    if (price.product !== product.id) throw new Error('Existing Stripe price belongs to a different product.');
  }
  if (!price?.active || price.unit_amount !== amount || price.currency !== 'gbp' || price.type !== 'one_time') {
    const params = { product: product.id, currency: 'gbp', unit_amount: amount };
    price = await stripe.prices.create(params, { idempotencyKey: `cj-price-${hash(JSON.stringify({ ...params, previousPrice: row.stripePriceId || '' }))}` });
  }
  row.stripePriceId = price.id;
  await writeFile(file, serializeProduct(data, body));
  console.log(`Saved ${mode} Stripe price ${price.id} (£${(amount / 100).toFixed(2)}) to ${slug}.md. Publishing status was preserved.`);
  }
}

async function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: Object.fromEntries(
    ['page', 'country', 'variant', 'variants', 'slug', 'price', 'category', 'type', 'title', 'mode'].map(key => [key, { type: 'string' }])) });
  const [command, arg] = positionals;
  if (!command || command === 'help') { console.log(help); return; }
  if (!['connect', 'search', 'details', 'stock', 'import', 'stripe', 'compliance'].includes(command)) throw new Error('Unknown command. Run npm run cj -- help.');
  if (positionals.length > (command === 'connect' ? 1 : 2) || (command !== 'connect' && !arg)) throw new Error('Check arguments with npm run cj -- help.');
  try { loadEnvFile(path.join(root, '.env.cj.local')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  await mkdir(privateDir, { recursive: true, mode: 0o700 });
  const lockFile = path.join(privateDir, 'command.lock');
  let lock;
  try { lock = await open(lockFile, 'wx', 0o600); }
  catch (error) { if (error.code !== 'EEXIST') throw error; throw new Error('Another CJ command is running. If it crashed, close it and delete .cj-local/command.lock before retrying.'); }
  try {
    if (command === 'compliance') {
      validateSlug(arg);
      const { data } = parseProduct(await readFile(path.join(productDir, `${arg}.md`), 'utf8'));
      const result = await createComplianceRecord(root, arg, data);
      console.log(`${result.created ? 'Created' : 'Preserved existing'} compliance record: docs/compliance/products/${arg}.md`);
      return;
    }
    if (command === 'stripe') { await syncStripe(arg, values.mode); return; }
    const cj = client();
    if (command === 'connect') { await cj.connect(); console.log('CJ connected. Tokens are stored privately; no access token needs to be copied.'); }
    if (command === 'search') {
      const page = Number(values.page ?? 1);
      if (!Number.isInteger(page) || page < 1 || page > 1000 || arg.length > 200) throw new Error('Use a keyword up to 200 characters and a page from 1 to 1000.');
      if (values.country && !/^[A-Z]{2}$/.test(values.country)) throw new Error('Use a two-letter uppercase warehouse country code, such as GB.');
      const result = await cj.search(arg, page, values.country);
      console.log(JSON.stringify({ page: result.pageNumber, pages: result.totalPages,
        products: (result.content ?? []).flatMap(group => group.productList ?? []).map(p => ({
          id: p.id, name: p.nameEn, sku: p.sku, supplierPriceUSD: p.sellPrice,
        })) }, null, 2));
    }
    if (command === 'details') {
      const p = await cj.product(arg);
      console.log(JSON.stringify({ id: p.pid, name: p.productNameEn, status: p.status,
        images: { main: p.bigImage, legacy: p.productImage, gallery: p.productImageSet },
        supplierDescription: p.description, variants: (p.variants ?? []).map(v => ({
          id: v.vid, name: v.variantNameEn, options: v.variantKey, sku: v.variantSku,
          image: v.variantImage,
          supplierPriceUSD: v.variantSellPrice, inventorySnapshot: v.inventories,
        })) }, null, 2));
    }
    if (command === 'stock') console.log(JSON.stringify(await cj.stock(arg), null, 2));
    if (command === 'import') await importProduct(cj, arg, values);
  } finally { await lock.close(); await unlink(lockFile); }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => {
    // Stripe/fetch errors may carry response data. Only our own messages and CJ's
    // sanitised errors are suitable for printing; never dump the error object.
    const message = error.type?.startsWith('Stripe') ? 'Stripe request failed. Check the key, account mode and product/price permissions.'
      : error.message;
    console.error(`CJ: ${message}`);
    process.exitCode = 1;
  });
}
