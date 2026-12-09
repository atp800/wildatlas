import { profitTotals, type ProfitDb } from '../_lib/profit-tracker.ts';

export async function onRequestGet({ env }: { env: { SHOP_DB?: ProfitDb } }) {
  const headers = { 'Cache-Control': 'no-store' };
  try {
    if (!env.SHOP_DB) throw new Error('Missing SHOP_DB binding');
    return Response.json(await profitTotals(env.SHOP_DB), { headers });
  } catch {
    console.error('Conservation profit totals unavailable');
    return Response.json({ error: 'Conservation totals are temporarily unavailable.' }, { status: 503, headers });
  }
}
