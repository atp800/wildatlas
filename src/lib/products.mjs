// Stable cart/checkout identity. Parent IDs never stand in for a selected variant.
export function variantItemId(productId, variantId) {
  return `${productId}::${encodeURIComponent(variantId)}`;
}

export function optionId(supplier, variant) {
  return supplier === 'inkthreadable' ? variant.variantId : variant.cjVariantId;
}

export function productOffers(id, data) {
  if (!data.variants?.length) return [pricedOffer({ id, ...data })];
  return data.variants.map(variant => pricedOffer({
    ...data, ...variant,
    id: variantItemId(id, optionId(data.supplier, variant)),
    title: `${data.title} — ${variant.label}`,
    supplier: data.supplier,
    cjProductId: variant.cjProductId?.trim() || data.cjProductId,
    inkthreadableSku: variant.inkthreadableSku,
    inkthreadableDesigns: !variant.inkthreadableDesigns || Object.keys(variant.inkthreadableDesigns).length === 0
      ? data.inkthreadableDesigns : variant.inkthreadableDesigns,
    // Missing variant prices must never fall back to an obsolete parent Stripe ID.
    price: variant.price,
    salePrice: variant.salePrice,
    saleStripePriceId: variant.saleStripePriceId,
    stripePriceId: variant.stripePriceId || '',
    stripeProductId: variant.stripeProductId,
    image: variant.image || data.image,
    live: data.live,
    inStock: data.inStock !== false && variant.inStock === true,
  }));
}

function pricedOffer(offer) {
  const { price, stripePriceId, salePrice, saleStripePriceId } = offer;
  if ((salePrice != null) !== Boolean(saleStripePriceId) ||
      (salePrice != null && (!Number.isFinite(salePrice) || salePrice <= 0 || salePrice >= price))) {
    throw new Error(`Invalid sale for ${offer.id}: supply a lower positive salePrice and its saleStripePriceId together.`);
  }
  return { ...offer, regularPrice: price, regularStripePriceId: stripePriceId,
    price: salePrice ?? price, stripePriceId: saleStripePriceId || stripePriceId };
}
