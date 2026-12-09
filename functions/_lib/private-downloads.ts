import type { ShopDb } from './shop-orders.ts';

export interface DownloadBucket {
  get(key: string): Promise<{ body: ReadableStream; httpMetadata?: { contentType?: string } } | null>;
}

const encoder = new TextEncoder();
const hex = (buffer: ArrayBuffer) => Array.from(new Uint8Array(buffer), byte => byte.toString(16).padStart(2, '0')).join('');
async function tokenHash(token: string) {
  return hex(await crypto.subtle.digest('SHA-256', encoder.encode(token)));
}

type FileRow = { line_id: string; file_id: string | null; filename: string; token_hash: string | null };

export async function grantDownloads(db: ShopDb, sessionId: string, secret: string, origin: string) {
  const { results } = await db.prepare(`SELECT i.id AS line_id, f.id AS file_id, f.filename, g.token_hash
      FROM order_items i
      LEFT JOIN digital_files f ON f.sku = i.sku AND (
        EXISTS (SELECT 1 FROM download_grants d WHERE d.order_item_id = i.id AND d.digital_file_id = f.id)
        OR (
          NOT EXISTS (SELECT 1 FROM download_grants d WHERE d.order_item_id = i.id)
          AND f.version = (SELECT MAX(v.version) FROM digital_files v WHERE v.sku = f.sku AND v.filename = f.filename)
        )
      )
      LEFT JOIN download_grants g ON g.order_item_id = i.id AND g.digital_file_id = f.id
      WHERE i.order_id = ? AND i.fulfilment_type = 'digital'
      ORDER BY i.id, f.filename`).bind(sessionId).all<FileRow>();
  if (!results.length) return [];
  if (!secret || results.some(row => !row.file_id)) throw new Error('Private download setup is incomplete');
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const files = await Promise.all(results.map(async row => {
    // Stripe retries generate the same link. D1 stores only the token hash.
    const token = hex(await crypto.subtle.sign('HMAC', key, encoder.encode(JSON.stringify([row.line_id, row.file_id]))));
    const hash = await tokenHash(token);
    if (row.token_hash && row.token_hash !== hash) throw new Error('Download signing key no longer matches the existing grant');
    const insert = db.prepare(`INSERT INTO download_grants (id, order_item_id, digital_file_id, token_hash)
      VALUES (?, ?, ?, ?) ON CONFLICT(order_item_id, digital_file_id) DO NOTHING`)
      .bind(crypto.randomUUID(), row.line_id, row.file_id, hash);
    const url = new URL('/api/download', origin);
    url.searchParams.set('token', token);
    return { name: row.filename, url: url.href, insert };
  }));
  if ((await db.batch(files.map(file => file.insert))).some(result => !result.success)) {
    throw new Error('Could not store private download grants');
  }
  return files.map(({ name, url }) => ({ name, url }));
}

export async function downloadableFile(db: ShopDb, token: string) {
  return db.prepare(`SELECT f.r2_object_key, f.filename FROM download_grants g
    JOIN digital_files f ON f.id = g.digital_file_id
    JOIN order_items i ON i.id = g.order_item_id
    JOIN orders o ON o.id = i.order_id
    WHERE g.token_hash = ? AND g.revoked_at IS NULL
      AND (g.expires_at IS NULL OR julianday(g.expires_at) > julianday('now'))
      AND o.payment_status IN ('paid', 'partially_refunded')`)
    .bind(await tokenHash(token)).first<{ r2_object_key: string; filename: string }>();
}
