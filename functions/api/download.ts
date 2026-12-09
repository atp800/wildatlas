import { downloadableFile, type DownloadBucket } from '../_lib/private-downloads.ts';
import type { ShopDb } from '../_lib/shop-orders.ts';

export async function onRequestGet({ request, env }: { request: Request; env: { SHOP_DB?: ShopDb; SHOP_DOWNLOADS?: DownloadBucket } }) {
  const headers = { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff' };
  const missing = () => new Response('Download unavailable', { status: 404, headers });
  const token = new URL(request.url).searchParams.get('token');
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return missing();
  try {
    if (!env.SHOP_DB || !env.SHOP_DOWNLOADS) throw new Error('Missing download bindings');
    const file = await downloadableFile(env.SHOP_DB, token);
    if (!file) return missing();
    const object = await env.SHOP_DOWNLOADS.get(file.r2_object_key);
    if (!object) return missing();
    const filename = file.filename.replace(/[^A-Za-z0-9._-]/g, '_');
    return new Response(object.body, { headers: {
      ...headers, 'Content-Type': object.httpMetadata?.contentType ?? 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${filename}"`,
    } });
  } catch {
    return new Response('Download temporarily unavailable', { status: 503, headers });
  }
}
