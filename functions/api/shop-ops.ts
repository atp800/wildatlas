import { Resend } from 'resend';
import { liveMode, stripeClient, type ConservationEnv } from '../_lib/conservation.ts';
import { sendConfirmation, type ConfirmationEnv } from '../_lib/order-confirmations.ts';
import { notifyShopAlerts, reconcileShop } from '../_lib/shop-reconciliation.ts';
import { cjClient, runCjFulfilment } from '../_lib/cj-fulfilment.ts';
import { CJError } from '../../scripts/lib/cj-client.mjs';
import { createInkthreadableClient, InkthreadableApiError } from '../../scripts/lib/inkthreadable-client.mjs';
import { inkthreadableShippingMethods } from '../_lib/inkthreadable-config.ts';
import { runInkthreadableFulfilment } from '../_lib/inkthreadable-fulfilment.ts';
import { closedMonth, monthlyProfitDraft, publishProfitMonth, sendMonthlyProfitReport } from '../_lib/monthly-profit-report.ts';

type Env = ConservationEnv & ConfirmationEnv & {
  SHOP_OPS_ADMIN_TOKEN?: string;
  SHOP_OPS_CRON_TOKEN?: string;
  SHOP_ALERT_EMAIL?: string;
  CJ_API_KEY?: string;
  CJ_FULFILMENT_START?: string;
  CJ_FROM_COUNTRY?: string;
  INKTHREADABLE_APP_ID?: string;
  INKTHREADABLE_SECRET_KEY?: string;
  INKTHREADABLE_FULFILMENT_START?: string;
  INKTHREADABLE_SHIPPING_METHODS?: string;
  INKTHREADABLE_PILOT_ORDER?: string;
  INKTHREADABLE_BRAND_NAME?: string;
};
const reply = (data: object, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });

function inkthreadableOptions(env: Env) {
  const since = env.INKTHREADABLE_FULFILMENT_START?.trim();
  const pilotOrder = env.INKTHREADABLE_PILOT_ORDER?.trim() || undefined;
  if (!since || !/^\d{4}-\d{2}-\d{2}T.*Z$/.test(since) || !Number.isFinite(Date.parse(since))) {
    throw new Error('Set INKTHREADABLE_FULFILMENT_START to a UTC ISO timestamp.');
  }
  if (pilotOrder && !/^WA-[A-Z0-9]{1,24}$/.test(pilotOrder)) throw new Error('Invalid Inkthreadable pilot order number.');
  return { since, pilotOrder, brandName: env.INKTHREADABLE_BRAND_NAME?.trim(),
    routes: inkthreadableShippingMethods(env.INKTHREADABLE_SHIPPING_METHODS) };
}

async function matchesSecret(header: string | null, secret?: string) {
  if (!secret || !header?.startsWith('Bearer ') || header.length > 256) return false;
  const enc = new TextEncoder();
  const [provided, expected] = await Promise.all([header.slice(7), secret].map(value =>
    crypto.subtle.digest('SHA-256', enc.encode(value)).then(data => new Uint8Array(data))));
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= provided[i] ^ expected[i];
  return diff === 0;
}

export async function onRequestPost({ request, env }: { request: Request; env: Env }) {
  const header = request.headers.get('Authorization');
  const [admin, schedule] = await Promise.all([
    matchesSecret(header, env.SHOP_OPS_ADMIN_TOKEN), matchesSecret(header, env.SHOP_OPS_CRON_TOKEN),
  ]);
  if (!admin && !schedule) return reply({ error: 'Not found' }, 404);
  const db = env.SHOP_DB;
  if (!db) return reply({ error: 'Operations database unavailable' }, 503);
  try {
    const input = await request.json().catch(() => null) as {
      action?: string; order?: string; requestId?: string; month?: unknown; review?: Record<string, unknown>;
    } | null;
    if (input?.action === 'scan') {
      const live = liveMode(env);
      const resend = live && env.RESEND_API_KEY ? new Resend(env.RESEND_API_KEY) : undefined;
      let cjFailed = false;
      if (live && env.CJ_FULFILMENT_START) {
        try {
          const origin = env.CJ_FROM_COUNTRY?.trim().toUpperCase() || 'CN';
          if (!env.CJ_API_KEY || !resend || !Number.isFinite(Date.parse(env.CJ_FULFILMENT_START)) || !/^[A-Z]{2}$/.test(origin)) {
            throw new Error('CJ fulfilment configuration incomplete');
          }
          await runCjFulfilment(db, await cjClient(db, env.CJ_API_KEY), resend, env.CJ_FULFILMENT_START, origin);
        } catch {
          cjFailed = true;
          console.error('CJ fulfilment scan failed');
        }
      }
      let inkthreadableFailed = false;
      if (live && env.INKTHREADABLE_FULFILMENT_START) {
        try {
          if (!resend) throw new Error('Inkthreadable dispatch requires Resend');
          const supplier = createInkthreadableClient({ appId: env.INKTHREADABLE_APP_ID, secretKey: env.INKTHREADABLE_SECRET_KEY });
          await runInkthreadableFulfilment(db, supplier, resend, inkthreadableOptions(env));
        } catch {
          inkthreadableFailed = true;
          console.error('Inkthreadable fulfilment scan failed');
        }
      }
      await reconcileShop(db, stripeClient(env), live, resend, undefined, cjFailed, inkthreadableFailed);
      const notified = resend && env.SHOP_ALERT_EMAIL ? await notifyShopAlerts(db, resend, env.SHOP_ALERT_EMAIL) : 0;
      return reply({ ok: true, notified });
    }
    if (input?.action === 'profit-email') {
      if (!liveMode(env)) return reply({ error: 'Monthly emails require production' }, 409);
      if (!env.RESEND_API_KEY || !env.SHOP_ALERT_EMAIL) return reply({ error: 'Monthly report email is unavailable' }, 503);
      return reply(await sendMonthlyProfitReport(db, stripeClient(env), new Resend(env.RESEND_API_KEY), env.SHOP_ALERT_EMAIL));
    }
    if (!admin) return reply({ error: 'Not found' }, 404);
    if (input?.action === 'profit-preview' || input?.action === 'profit-publish') {
      if (!liveMode(env)) return reply({ error: 'Monthly reporting requires production' }, 409);
      if (!closedMonth(input.month)) return reply({ error: 'Supply a closed month in YYYY-MM format' }, 400);
      if (input.action === 'profit-preview') {
        return reply(await monthlyProfitDraft(db, stripeClient(env), input.month));
      }
      if (!input.review || !await publishProfitMonth(db, input.month, input.review)) {
        return reply({ error: 'Supply reviewed GBP amounts. Required fields need two decimal places.' }, 400);
      }
      return reply({ published: input.month });
    }
    if (input?.action === 'cj-check') {
      if (!liveMode(env) || !env.CJ_API_KEY) return reply({ error: 'Production CJ key is unavailable' }, 503);
      try {
        await (await cjClient(db, env.CJ_API_KEY)).connect();
      } catch (error) {
        if (error instanceof CJError) return reply({ error: error.message, code: error.code ?? null }, 503);
        throw error;
      }
      return reply({ connected: true, enabled: !!env.CJ_FULFILMENT_START });
    }
    if (input?.action === 'ink-check') {
      if (!liveMode(env) || !env.INKTHREADABLE_APP_ID?.trim() || !env.INKTHREADABLE_SECRET_KEY?.trim()) {
        return reply({ error: 'Production Inkthreadable credentials are unavailable' }, 503);
      }
      try {
        await createInkthreadableClient({ appId: env.INKTHREADABLE_APP_ID, secretKey: env.INKTHREADABLE_SECRET_KEY }).connect();
        await db.prepare('SELECT 1 FROM inkthreadable_fulfilment LIMIT 1').bind().first();
        await db.prepare('SELECT 1 FROM inkthreadable_order_artwork LIMIT 1').bind().first();
        const options = env.INKTHREADABLE_FULFILMENT_START ? inkthreadableOptions(env) : null;
        const routes = options?.routes ?? (env.INKTHREADABLE_SHIPPING_METHODS ? inkthreadableShippingMethods(env.INKTHREADABLE_SHIPPING_METHODS) : null);
        return reply({ connected: true, migrationReady: true, emailConfigured: !!env.RESEND_API_KEY,
          enabled: !!options, pilotOrder: options?.pilotOrder ?? null, destinations: [...(routes?.keys() ?? [])] });
      } catch (error) {
        return reply({ error: error instanceof InkthreadableApiError ? error.message :
          'Check the Inkthreadable configuration, D1 migration and API credentials' }, 503);
      }
    }
    if (input?.action === 'list') {
      const { results } = await db.prepare(`SELECT a.kind, COALESCE(o.order_number,a.reference) AS reference,
        a.first_seen,a.last_seen,a.notified_at FROM shop_alerts a LEFT JOIN orders o ON o.id=a.reference
        WHERE a.resolved_at IS NULL ORDER BY a.first_seen,a.kind,a.reference LIMIT 100`).bind().all();
      return reply({ alerts: results });
    }
    if (input?.action === 'resend') {
      if (typeof input.order !== 'string' || !/^WA-[A-Z0-9]{1,24}$/.test(input.order) ||
        typeof input.requestId !== 'string' || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(input.requestId)) {
        return reply({ error: 'Supply a valid order number and request ID' }, 400);
      }
      const order = await db.prepare(`SELECT o.id,o.email,o.total_paid,
        EXISTS(SELECT 1 FROM order_items i WHERE i.order_id=o.id AND i.fulfilment_type='physical') AS physical
        FROM orders o WHERE o.order_number=? AND o.payment_status IN ('paid','partially_refunded')`)
        .bind(input.order).first<{ id: string; email: string | null; total_paid: string; physical: number }>();
      if (!order?.email) return reply({ error: 'Order is unavailable for resend' }, 404);
      if (!liveMode(env)) return reply({ error: 'Resending is available only for live orders' }, 409);
      const result = await sendConfirmation({
        orderId: order.id, email: order.email, total: order.total_paid, physical: !!order.physical,
        origin: 'https://wildatlas.org', env, requestId: input.requestId,
      });
      return reply(result, result.state === 'retry_later' ? 409 : 200);
    }
    return reply({ error: 'Unknown action' }, 400);
  } catch {
    console.error('Shop operations request failed');
    return reply({ error: 'Shop operations request failed. Check dashboard logs.' }, 503);
  }
}
