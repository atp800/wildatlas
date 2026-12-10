import Stripe from 'stripe';
import { sendConfirmation } from '../_lib/order-confirmations.ts';
import { liveMode } from '../_lib/conservation.ts';
import { grantDownloads } from '../_lib/private-downloads.ts';
import { checkoutLines, savePaidOrder, syncRefund, trackedOrder, type ShopDb } from '../_lib/shop-orders.ts';

function requireEnv(env: any, name: string) {
  const value = env?.[name];
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (!trimmed) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return trimmed;
}


export async function onRequestPost({ request, env }: { request: Request; env: Record<string, unknown> }) {
  const signature = request.headers.get('stripe-signature');

  if (!signature) return new Response('No signature', { status: 400 });

  try {
    // Initialized inside the try so a missing variable returns a readable error
    // instead of throwing before the error handling is set up.
    const key = requireEnv(env, 'STRIPE_SECRET_KEY');
    const stripe = new Stripe(key, {
      // @ts-expect-error Keep the existing API contract; SDK types only allow their latest version.
      apiVersion: '2023-10-16',
      httpClient: Stripe.createFetchHttpClient()
    });
    const webhookSecret = requireEnv(env, 'STRIPE_WEBHOOK_SECRET');

    const body = await request.text();
    let event: Stripe.Event;
    try {
      event = await stripe.webhooks.constructEventAsync(body, signature, webhookSecret,
        undefined, Stripe.createSubtleCryptoProvider());
    } catch {
      return new Response('Invalid signature', { status: 400 });
    }

    const db = env.SHOP_DB as ShopDb | undefined;
    const live = db ? liveMode({ CONSERVATION_MODE: env.CONSERVATION_MODE as string | undefined }) : undefined;
    if (db && (event.livemode !== live || !key.match(live ? /^(sk|rk)_live_/ : /^(sk|rk)_test_/))) {
      return new Response('Stripe mode mismatch', { status: 400 });
    }
    if (db && (event.type === 'refund.created' || event.type === 'refund.updated' || event.type === 'refund.failed')) {
      await syncRefund(db, stripe, event.data.object.id, live!);
    }

    if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
      const session = event.data.object as Stripe.Checkout.Session;
      
      if (session.payment_status === 'paid') {
        const lineItems = await checkoutLines(stripe, session.id);
        if (db && trackedOrder(session)) {
          await savePaidOrder(db, stripe, session, lineItems);
          const order = await db.prepare('SELECT payment_status FROM orders WHERE id = ?')
            .bind(session.id).first<{ payment_status: string }>();
          if (order?.payment_status === 'refunded') return Response.json({ received: true });
        }
        const email = session.customer_details?.email ?? session.customer_email;
        const origin = new URL(request.url).origin;
        if (env.CONSERVATION_MODE === 'test' &&
          !(env.PREVIEW_EMAIL_TEST === 'true' && email === 'delivered@resend.dev')) {
          if (db && trackedOrder(session)) await grantDownloads(db, session.id, String(env.DOWNLOAD_LINK_SECRET ?? ''), origin);
          return Response.json({ received: true });
        }
        if (email) {
          const result = await sendConfirmation({
            orderId: session.id, email, origin, env, tracked: trackedOrder(session),
            total: ((session.amount_total ?? 0) / 100).toFixed(2),
            physical: lineItems.some(item => (item.price?.product as Stripe.Product | undefined)?.metadata?.physical === 'true'),
          });
          if (result.state === 'retry_later') return new Response('Confirmation needs retry', { status: 503 });
        }
      }
    } 

    return new Response(JSON.stringify({ received: true }), { status: 200 });

  } catch (err: any) {
    console.error(`❌ Webhook Error: ${err.message}`);
    // Stripe retries transient API failures; don't reveal internal errors.
    return new Response('Webhook processing failed', { status: 500 });
  }
}
