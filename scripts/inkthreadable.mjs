import { mkdir, open, readFile, rm, rmdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { loadEnvFile } from 'node:process';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import sharp from 'sharp';
import { createComplianceRecord } from './lib/compliance.mjs';
import { createInkthreadableClient } from './lib/inkthreadable-client.mjs';
import { parseProduct, pricePence, serializeProduct, validateSlug } from './lib/product-files.mjs';
import { requireStripeKey, syncProductPrices } from './lib/stripe-product.mjs';
import { artworkSnapshot } from '../src/lib/inkthreadable-designs.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const envFile = '.env.inkthreadable.local';
const help = `WildAtlas Inkthreadable

npm run inkthreadable -- import PRODUCT.json
npm run inkthreadable -- stripe PRODUCT_SLUG --mode test|live
npm run inkthreadable -- connect
npm run inkthreadable -- order INKTHREADABLE_ORDER_ID

See docs/INKTHREADABLE.md for the product file format and credentials. Imports create
unpublished drafts. Use your Inkthreadable account to place and pay for orders.`;

function requiredText(value, field) {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`Enter ${field} as text.`);
  return value.trim();
}

function artworkFields({ designs, decorations } = {}) {
  const snapshot = artworkSnapshot({ designs, decorations });
  if (!snapshot) return {};
  const artwork = JSON.parse(snapshot);
  return Array.isArray(artwork) ? { inkthreadableDecorations: artwork } : { inkthreadableDesigns: artwork };
}

function requireOptionList(options) {
  if (!Array.isArray(options) || options.length < 1 || options.length > 100) {
    throw new Error('Enter between 1 and 100 variants.');
  }
}

function validateOptions(options) {
  requireOptionList(options);
  const ids = new Set();
  for (const option of options) {
    const id = validateSlug(option?.variantId);
    if (ids.has(id)) throw new Error(`Duplicate option ID ${id}.`);
    ids.add(id);
    requiredText(option.label, 'an option label');
    requiredText(option.inkthreadableSku, 'an Inkthreadable part number for each variant');
  }
}

async function mockup(source) {
  const info = await stat(source);
  if (!info.isFile() || info.size > 15 * 1024 * 1024) throw new Error('Use a local product image up to 15 MB.');
  // Decode and re-encode the downloaded mockup for the same local asset pipeline as CJ.
  return sharp(await readFile(source), { limitInputPixels: 40_000_000 }).rotate()
    .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 85 }).toBuffer();
}

export async function importProduct(manifest, { workspace = root } = {}) {
  let draft;
  try {
    draft = JSON.parse((await readFile(manifest, 'utf8')).replace(/^\uFEFF/, ''));
  } catch (error) {
    if (error instanceof SyntaxError) throw new Error('Check that the product file contains valid JSON.');
    throw error;
  }
  if (!draft || typeof draft !== 'object' || Array.isArray(draft)) throw new Error('Enter a product object in the JSON file.');

  const slug = validateSlug(draft.slug);
  const title = requiredText(draft.title, 'a title');
  const price = pricePence(draft.price) / 100;
  const images = new Map();
  function addImage(value) {
    const filename = requiredText(value, 'a local image path');
    if (/^[a-z][a-z\d+.-]*:\/\//i.test(filename)) throw new Error('Save the mockup locally and enter its file path.');
    const source = path.resolve(path.dirname(manifest), filename);
    if (!images.has(source)) images.set(source, `${images.size + 1}.webp`);
    return `../../assets/products/inkthreadable/${slug}/${images.get(source)}`;
  }

  const image = addImage(draft.image);
  if (draft.gallery !== undefined && !Array.isArray(draft.gallery)) throw new Error('Enter gallery paths as a list.');
  const gallery = [...new Set([image, ...(draft.gallery ?? []).map(addImage)])];
  // Older manifests have a type field where current manifests use subcategory.
  const legacyTaxonomy = draft.subcategory === undefined;
  const subcategory = requiredText(legacyTaxonomy ? draft.type : draft.subcategory, 'a subcategory');
  const type = !legacyTaxonomy && draft.type !== undefined ? requiredText(draft.type, 'a type') : undefined;
  const data = {
    title, description: draft.description === undefined ? title : requiredText(draft.description, 'a description'),
    price, category: requiredText(draft.category, 'a category'), ...(type ? { type } : {}), subcategory,
    image, gallery, physical: true, supplier: 'inkthreadable', inStock: false, live: false,
    stripePriceId: '', created_at: new Date().toISOString().slice(0, 10),
    ...artworkFields(draft),
  };
  if (draft.variants !== undefined) {
    requireOptionList(draft.variants);
    if (draft.sku !== undefined) throw new Error('For a grouped product, enter sku on each variant.');
    data.variants = draft.variants.map(option => ({
      variantId: option?.id, label: requiredText(option?.label, 'an option label'),
      inkthreadableSku: requiredText(option?.sku, 'an Inkthreadable part number for each variant'),
      price: option?.price === undefined ? price : pricePence(option.price) / 100,
      stripePriceId: '', inStock: false,
      ...(option?.image === undefined ? {} : { image: addImage(option.image) }),
      ...artworkFields(option),
    }));
    validateOptions(data.variants);
  } else {
    data.inkthreadableSku = requiredText(draft.sku, 'the Inkthreadable part number (sku)');
  }

  const productDir = path.join(workspace, 'src/content/products');
  const output = path.join(productDir, `${slug}.md`);
  for (const file of [output, path.join(productDir, `${slug}.mdx`)]) {
    const current = await stat(file).catch(error => { if (error.code !== 'ENOENT') throw error; });
    if (current) throw new Error(`The product slug ${slug} already exists. Edit that product instead.`);
  }
  const assetDir = path.join(workspace, 'src/assets/products/inkthreadable', slug);
  await mkdir(path.dirname(assetDir), { recursive: true });
  try {
    await mkdir(assetDir);
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    throw new Error(`The image folder for ${slug} already exists. Check it before retrying.`);
  }

  const written = [];
  let compliance;
  let draftFile;
  try {
    for (const [source, name] of images) {
      const bytes = await mockup(source);
      const file = path.join(assetDir, name);
      written.push(file);
      await writeFile(file, bytes, { flag: 'wx' });
    }
    compliance = await createComplianceRecord(workspace, slug, data);
    draftFile = await open(output, 'wx');
    try {
      await draftFile.writeFile(serializeProduct(data, '\nAdd your reviewed product description here before publishing.\n'));
    } finally {
      await draftFile.close();
    }
  } catch (error) {
    if (draftFile) await rm(output, { force: true });
    if (compliance?.created) await rm(compliance.file, { force: true });
    for (const file of written) await rm(file, { force: true });
    await rmdir(assetDir);
    throw error;
  }
  return { output, assetDir, compliance };
}

export async function syncStripe(slug, mode, { workspace = root, key = process.env.INKTHREADABLE_STRIPE_SECRET_KEY?.trim(), stripeClient } = {}) {
  validateSlug(slug);
  requireStripeKey(mode, key, 'INKTHREADABLE_STRIPE_SECRET_KEY', envFile);
  const file = path.join(workspace, 'src/content/products', `${slug}.md`);
  const lockFile = `${file}.stripe.lock`;
  let lock;
  try {
    lock = await open(lockFile, 'wx');
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    throw new Error(`A Stripe sync for ${slug} already holds the lock. Remove ${path.basename(lockFile)} only if that command has stopped.`);
  }
  try {
    const { data, body } = parseProduct(await readFile(file, 'utf8'));
    if (data.supplier !== 'inkthreadable' || data.physical !== true) throw new Error('Choose a physical Inkthreadable product.');
    if (data.variants !== undefined) validateOptions(data.variants);
    else requiredText(data.inkthreadableSku, 'the Inkthreadable part number');
    await syncProductPrices({ file, data, body, mode, key, stripeClient,
      identityFields: ['supplier', 'wildatlas_product_id', 'wildatlas_variant_id'],
      getMetadata: row => ({
        physical: 'true', supplier: data.supplier, wildatlas_product_id: slug,
        ...(data.variants ? { wildatlas_variant_id: row.variantId } : {}),
        inkthreadable_sku: row.inkthreadableSku.trim(),
      }),
    });
  } finally {
    await lock.close();
    await rm(lockFile, { force: true });
  }
}

async function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { mode: { type: 'string' } } });
  const [command, arg] = positionals;
  if (!command || command === 'help') { console.log(help); return; }
  if (!['import', 'stripe', 'connect', 'order'].includes(command) ||
      positionals.length !== (command === 'connect' ? 1 : 2) || (command !== 'stripe' && values.mode !== undefined)) {
    throw new Error('Check arguments with npm run inkthreadable -- help.');
  }
  if (command === 'import') {
    const { output, assetDir, compliance } = await importProduct(arg);
    console.log(`Draft: ${path.relative(root, output)}\nMockups: ${path.relative(root, assetDir)}\nCompliance: ${path.relative(root, compliance.file)}`);
    return;
  }
  try { loadEnvFile(path.join(root, envFile)); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  if (command === 'stripe') { await syncStripe(arg, values.mode); return; }
  const client = createInkthreadableClient({ appId: process.env.INKTHREADABLE_APP_ID, secretKey: process.env.INKTHREADABLE_SECRET_KEY });
  if (command === 'order') console.log(JSON.stringify(await client.order(arg), null, 2));
  else {
    await client.connect();
    console.log('Inkthreadable API connection verified.');
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => {
    const message = error.type?.startsWith('Stripe') ? 'Stripe request failed. Check the key, account mode and product/price permissions.' : error.message;
    console.error(`Inkthreadable: ${message}`);
    process.exitCode = 1;
  });
}
