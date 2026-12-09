// Prepare a catalogue update for the preview D1 database. Production Stripe
// IDs identify the source offers; only sandbox Prices are created or reused.
import Stripe from 'stripe';
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import catalog from '../functions/_data/catalog.mjs';

const key = process.env.STRIPE_SECRET_KEY?.trim();
if (!/^(sk|rk)_test_/.test(key ?? '')) throw new Error('Set STRIPE_SECRET_KEY to a Stripe test key.');
const stripe = new Stripe(key);
const quote = value => value == null ? 'NULL' : "'" + String(value).replaceAll("'", "''") + "'";
const columns = ['id','sku','content_slug','name','variant_description','fulfilment_type','currency',
  'price','sale_price','stripe_price_id','sale_stripe_price_id','inventory_type','supplier_ref',
  'supplier_sku','supplier_cost','supplier_currency','active'];
const statements = ["UPDATE product_variants SET active=0 WHERE id LIKE 'astro:%';"];

async function sandboxPrice(sku, offer, sourceId, amount) {
  const cents = Math.round(Number(amount) * 100);
  const hash = createHash('sha256').update(JSON.stringify([sku, sourceId, cents])).digest('hex');
  const lookup = 'wildatlas_preview_' + hash;
  const existing = await stripe.prices.list({ lookup_keys: [lookup], limit: 1 });
  const price = existing.data[0] ?? await stripe.prices.create({
    lookup_key: lookup, currency: 'gbp', unit_amount: cents,
    product_data: { name: [offer.name, offer.variant].filter(Boolean).join(' — '),
      metadata: { sku, physical: String(offer.physical), downloadURL: offer.downloadURL ?? '' } },
  }, { idempotencyKey: lookup });
  if (price.livemode || !price.active || price.currency !== 'gbp' || price.unit_amount !== cents) {
    throw new Error('Invalid sandbox price for ' + sku);
  }
  return price.id;
}

for (const [sku, offer] of Object.entries(catalog)) {
  const regular = await sandboxPrice(sku, offer, offer.regularPriceId, offer.regularPrice);
  const sale = offer.salePrice == null ? null : await sandboxPrice(sku, offer, offer.priceId, offer.salePrice);
  const values = ['astro:' + sku, sku, offer.slug, offer.name, offer.variant, offer.physical ? 'physical' : 'digital',
    'GBP', offer.regularPrice, offer.salePrice, regular, sale, offer.physical ? (offer.supplier ? 'supplier_managed' : 'stocked') : 'unlimited',
    offer.supplier, offer.supplierSku, offer.supplierCost, offer.supplierCurrency, 1];
  statements.push(`INSERT INTO product_variants (${columns.join(',')}) VALUES (${values.map(quote).join(',')})
    ON CONFLICT(id) DO UPDATE SET ${columns.slice(1).map(c => c + '=excluded.' + c).join(',')};`);
}
await mkdir('.wrangler', { recursive: true });
await writeFile('.wrangler/preview-catalog.sql', statements.join('\n') + '\n');
console.log(`Prepared ${Object.keys(catalog).length} preview SKUs in .wrangler/preview-catalog.sql`);
