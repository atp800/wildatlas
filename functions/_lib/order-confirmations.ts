import { Resend } from 'resend';
import { grantDownloads } from './private-downloads.ts';
import type { ShopDb } from './shop-orders.ts';

export interface ConfirmationEnv {
  SHOP_DB?: ShopDb;
  RESEND_API_KEY?: string;
  DOWNLOAD_LINK_SECRET?: string;
}

export function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);
}

export async function sendConfirmation(input: {
  orderId: string; email: string; total: string; physical: boolean; origin: string;
  env: ConfirmationEnv; requestId?: string; tracked?: boolean;
}) {
  const { orderId, email, total, physical, origin, env, requestId = 'initial', tracked = true } = input;
  const db = tracked ? env.SHOP_DB : undefined;
  const now = Math.floor(Date.now() / 1000);
  if (db) {
    const claimed = await db.prepare(`INSERT INTO order_confirmation_attempts
      (order_id,request_id,status,created_at,attempted_at) VALUES (?,?,'sending',?,?)
      ON CONFLICT(order_id,request_id) DO UPDATE SET status='sending',attempted_at=excluded.attempted_at
      WHERE status<>'sent' AND attempted_at <= ? AND created_at > ?
      RETURNING request_id`).bind(orderId, requestId, now, now, now - 120, now - 23 * 3600).first();
    if (!claimed) {
      const existing = await db.prepare('SELECT status FROM order_confirmation_attempts WHERE order_id=? AND request_id=?')
        .bind(orderId, requestId).first<{ status: string }>();
      if (existing?.status === 'sent') return { state: 'already_sent' };
      return { state: 'retry_later' };
    }
  }

  try {
    if (!env.RESEND_API_KEY) throw new Error('Missing email configuration');
    const files = db ? await grantDownloads(db, orderId, env.DOWNLOAD_LINK_SECRET ?? '', origin) : [];
    let html = `<h1>Thank you for your Wild Atlas order!</h1><p>Your payment of £${escapeHtml(total)} was successful.</p>`;
    if (files.length) {
      html += '<h2>Your Digital Downloads:</h2><ul>' + files.map(file =>
        `<li><a href="${escapeHtml(file.url)}">Download ${escapeHtml(file.name)}</a></li>`).join('') + '</ul>';
    }
    if (physical) html += "<p>We are currently preparing the physical items in your order. We'll send another email as soon as they ship!</p>";
    const { data, error } = await new Resend(env.RESEND_API_KEY).emails.send({
      from: 'Wild Atlas <orders@wildatlas.org>', to: email,
      subject: 'Order Confirmation & Downloads - Wild Atlas', html,
    }, { idempotencyKey: requestId === 'initial' ? `order-confirmation/${orderId}` : `order-confirmation/${orderId}/${requestId}` });
    if (error || !data?.id) throw new Error('Email provider did not accept confirmation');
    if (db) {
      const [saved] = await db.batch([db.prepare(`UPDATE order_confirmation_attempts SET status='sent',
        provider_id=?,delivery_status='queued' WHERE order_id=? AND request_id=? AND attempted_at=?`)
        .bind(data.id, orderId, requestId, now)]);
      if (!saved?.success) throw new Error('Could not record provider confirmation');
    }
    return { state: 'sent' };
  } catch {
    if (db) await db.batch([db.prepare(`UPDATE order_confirmation_attempts SET status='failed'
      WHERE order_id=? AND request_id=? AND attempted_at=? AND status='sending'`).bind(orderId, requestId, now)]);
    throw new Error('Order confirmation failed');
  }
}
