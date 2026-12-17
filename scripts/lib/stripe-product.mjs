import { createHash, randomUUID } from 'node:crypto';
import { rename, rm, writeFile } from 'node:fs/promises';
import { basename } from 'node:path';
import Stripe from 'stripe';
import { pricePence, serializeProduct } from './product-files.mjs';

function hash(params) {
  return createHash('sha256').update(JSON.stringify(params)).digest('hex');
}

async function saveProduct(file, data, body) {
  const temporary = `${file}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, serializeProduct(data, body), { flag: 'wx' });
    await rename(temporary, file);
  } finally {
    await rm(temporary, { force: true });
  }
}

export function requireStripeKey(mode, key, envName, envFile) {
  if (!['test', 'live'].includes(mode)) throw new Error('Choose --mode test or --mode live explicitly.');
  if (!key?.match(new RegExp(`^(sk|rk)_${mode}_`))) {
    throw new Error(`Set a ${mode} ${envName} in ${envFile}. This must belong to the same Stripe account/mode as checkout.`);
  }
}

export async function syncProductPrices({ file, data, body, mode, key, stripeClient, getMetadata, identityFields }) {
  const rows = data.variants ?? [data];
  const amounts = rows.map(row => pricePence(row.price));
  const stripe = stripeClient ?? new Stripe(key);
  for (const [index, row] of rows.entries()) {
    const amount = amounts[index];
    const metadata = getMetadata(row);
    const name = data.variants ? `${data.title} — ${row.label}` : data.title;
    let product;
    if (row.stripeProductId) {
      product = await stripe.products.retrieve(row.stripeProductId);
      if (product.deleted || product.livemode !== (mode === 'live') ||
          identityFields.some(field => product.metadata[field] !== metadata[field])) {
        throw new Error('Existing Stripe product does not match this variant/account mode. Use separate test product files for test mode.');
      }
      product = await stripe.products.update(product.id, { name, metadata });
    } else {
      const params = { name, metadata };
      product = await stripe.products.create(params, { idempotencyKey: `${data.supplier}-product-${hash(params)}` });
      row.stripeProductId = product.id;
      await saveProduct(file, data, body);
    }
    let price;
    if (row.stripePriceId) {
      price = await stripe.prices.retrieve(row.stripePriceId);
      if (price.product !== product.id) throw new Error('Existing Stripe price belongs to a different product.');
    }
    if (!price?.active || price.unit_amount !== amount || price.currency !== 'gbp' || price.type !== 'one_time') {
      const params = { product: product.id, currency: 'gbp', unit_amount: amount };
      const idempotencyData = { ...params, previousPrice: row.stripePriceId || '' };
      price = await stripe.prices.create(params, { idempotencyKey: `${data.supplier}-price-${hash(idempotencyData)}` });
    }
    row.stripePriceId = price.id;
    await saveProduct(file, data, body);
    console.log(`Saved ${mode} Stripe price ${price.id} (£${(amount / 100).toFixed(2)}) to ${basename(file)}. Publishing status was preserved.`);
  }
}
