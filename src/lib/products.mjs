// Stable cart/checkout identity. Parent IDs never stand in for a selected variant.
export function variantItemId(productId, variantId) {
  return `${productId}::${encodeURIComponent(variantId)}`;
}

export function productOffers(id, data) {
  if (!data.variants?.length) return [{ id, ...data }];
  return data.variants.map(variant => ({
    ...data, ...variant,
    id: variantItemId(id, variant.cjVariantId),
    title: `${data.title} — ${variant.label}`,
    cjProductId: variant.cjProductId?.trim() || data.cjProductId,
    // Missing variant prices must never fall back to an obsolete parent Stripe ID.
    price: variant.price,
    stripePriceId: variant.stripePriceId || '',
    stripeProductId: variant.stripeProductId,
    image: variant.image || data.image,
    live: data.live,
    inStock: data.inStock !== false && variant.inStock === true,
  }));
}
