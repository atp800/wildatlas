import * as yaml from 'js-yaml';

export function parseProduct(source) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(source.replace(/^\uFEFF/, ''));
  if (!match) throw new Error('Product is missing YAML frontmatter.');
  const data = yaml.load(match[1], { schema: yaml.JSON_SCHEMA });
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid product frontmatter.');
  return { data, body: source.replace(/^\uFEFF/, '').slice(match[0].length) };
}

export function serializeProduct(data, body = '') {
  return `---\n${yaml.dump(data, { lineWidth: -1, noRefs: true, quotingType: '"' })}---\n${body}`;
}

export function validateSlug(slug) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug ?? '') || slug.length > 100) {
    throw new Error('Use a slug of lowercase letters, numbers and hyphens (maximum 100 characters).');
  }
  return slug;
}

export function pricePence(value) {
  if (!/^\d+(\.\d{1,2})?$/.test(String(value))) throw new Error('Retail price must be a positive GBP amount with at most two decimal places.');
  const amount = Math.round(Number(value) * 100);
  if (!Number.isSafeInteger(amount) || amount < 1 || amount > 99999999) throw new Error('Retail price is outside the supported range.');
  return amount;
}

export function selectVariant(product, vid) {
  if (!product?.pid || !Array.isArray(product.variants)) throw new Error('CJ returned no product variants.');
  const variant = product.variants.find(item => item.vid === vid);
  if (!variant?.variantSku) throw new Error('Select a valid variant ID from the details command.');
  if (variant.pid && variant.pid !== product.pid) throw new Error('CJ returned a variant for a different product.');
  if (String(product.status) !== '3') throw new Error('CJ has not approved this product for sale.');
  return variant;
}

export function imageUrls(product, variant) {
  const unpack = value => {
    if (Array.isArray(value)) return value;
    if (typeof value !== 'string' || !value.trim()) return [];
    try { const parsed = JSON.parse(value); return Array.isArray(parsed) ? parsed : [parsed]; }
    catch { return [value]; }
  };
  return [...new Set([variant.variantImage, product.bigImage,
    ...unpack(product.productImageSet), ...unpack(product.productImage)]
    .filter(url => typeof url === 'string' && url))].slice(0, 6);
}

export function makeDraft(product, variant, { title, price, category, type, subcategory, images, date = new Date().toISOString() }) {
  if (!images.length) throw new Error('At least one product image is required.');
  const name = title || variant.variantNameEn || `${product.productNameEn} — ${variant.variantKey || variant.variantSku}`;
  return {
    title: name, description: name, price: pricePence(price) / 100,
    stripePriceId: '', physical: true, category, ...(type ? { type } : {}), subcategory,
    image: images[0], gallery: images, inStock: false, live: false,
    supplier: 'cj', cjProductId: product.pid, cjVariantId: variant.vid,
    cjSku: variant.variantSku, cjVariantName: variant.variantKey || variant.variantNameEn || variant.variantSku,
    cjImportedAt: date, created_at: date.slice(0, 10),
  };
}

export function stripeMetadata(data, slug) {
  return { physical: 'true', supplier: 'cj', wildatlas_product_id: slug,
    cj_product_id: data.cjProductId, cj_variant_id: data.cjVariantId, cj_sku: data.cjSku };
}
