import { shippingCountry } from '../../src/lib/shipping.ts';

export function inkthreadableShippingMethods(value?: string) {
  let entries: [string, unknown][] = [];
  try {
    const input = JSON.parse(value ?? 'null');
    if (input && typeof input === 'object' && !Array.isArray(input)) entries = Object.entries(input);
  } catch { /* Invalid settings follow the same path as a missing map. */ }
  if (!entries.length) throw new Error('Configure INKTHREADABLE_SHIPPING_METHODS with reviewed delivery routes.');
  const routes = new Map<string, 'regular' | 'recorded' | 'courier'>();
  for (const [country, method] of entries) {
    if (!shippingCountry(country) || (method !== 'regular' && method !== 'recorded' && method !== 'courier')) {
      throw new Error('INKTHREADABLE_SHIPPING_METHODS contains an invalid country or shipping method.');
    }
    routes.set(country, method);
  }
  return routes;
}
