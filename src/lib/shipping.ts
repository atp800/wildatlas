// UK, EU/EEA, Canada, United States, Australia and New Zealand.
export const SHIPPING_COUNTRIES = [
  'GB', 'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR',
  'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI',
  'ES', 'SE', 'IS', 'LI', 'NO', 'CA', 'US', 'AU', 'NZ',
] as const;

export function shippingCountry(value: unknown): (typeof SHIPPING_COUNTRIES)[number] | undefined {
  return SHIPPING_COUNTRIES.find(country => country === value);
}

export function shippingRate(country: (typeof SHIPPING_COUNTRIES)[number]) {
  return country === 'GB'
    ? { amount: 400, label: 'UK delivery', minDays: 2, maxDays: 4 }
    : { amount: 1000, label: 'International delivery', minDays: 5, maxDays: 10 };
}
