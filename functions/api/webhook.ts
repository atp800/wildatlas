import Stripe from 'stripe';
import { Resend } from 'resend';
import { liveMode } from '../_lib/conservation.ts';
import { checkoutLines, savePaidOrder, syncRefund, trackedOrder, type ShopDb } from '../_lib/shop-orders.ts';

function requireEnv(env: any, name: string) {
  const value = env?.[name];
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (!trimmed) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return trimmed;
}

export function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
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
        if (db && trackedOrder(session)) await savePaidOrder(db, stripe, session, lineItems);
        // Preview accepts test orders without emailing the addresses used in tests.
        if (env.CONSERVATION_MODE === 'test') return Response.json({ received: true });
        
        const digitalDownloads: {name: string, url: string}[] =[];
        let hasPhysical = false;

        lineItems.forEach(item => {
          // Because we "expanded" the product, item.price.product is a full Product object
          const product = item.price?.product as Stripe.Product;
          
          if (product && product.metadata) {
            // Read metadata directly from Stripe
            const isPhysical = product.metadata.physical === 'true'; 
            const downloadURL = product.metadata.downloadURL;

            if (!isPhysical && downloadURL) {
              // Ensure URL is absolute so it works in the email
              let fullUrl = downloadURL;
              if (!fullUrl.startsWith('http')) {
                const urlObj = new URL(request.url);
                fullUrl = `${urlObj.origin}${fullUrl.startsWith('/') ? '' : '/'}${fullUrl}`;
              }
              digitalDownloads.push({
                name: product.name,
                url: fullUrl
              });
            } else if (isPhysical) {
              hasPhysical = true;
            }
          }
        });

        const customerEmail = session.customer_details?.email;
        const customerName = escapeHtml(session.customer_details?.name || 'there');

        if (customerEmail) {
          const resend = new Resend(requireEnv(env, 'RESEND_API_KEY'));
          let emailHtml = `<h1>Thank you for your order, ${customerName}! 🌊</h1>`;
          emailHtml += `<p>Your payment of £${(session.amount_total! / 100).toFixed(2)} was successful.</p>`;
          
          if (digitalDownloads.length > 0) {
            emailHtml += `<h2>Your Digital Downloads:</h2><ul>`;
            digitalDownloads.forEach(dl => {
              emailHtml += `<li><a href="${dl.url}" target="_blank">Download ${dl.name}</a></li>`;
            });
            emailHtml += `</ul>`;
          }
          
          if (hasPhysical) {
            emailHtml += `<p>We are currently preparing the physical items in your order. We'll send another email as soon as they ship!</p>`;
          }

          const { error: emailError } = await resend.emails.send({
            from: 'Wild Atlas <orders@wildatlas.org>',
            to: customerEmail,
            subject: 'Order Confirmation & Downloads - Wild Atlas',
            html: emailHtml,
          }, { idempotencyKey: `order-confirmation/${session.id}` });
          
          if (emailError) {
            console.error(`Resend delivery failed: ${emailError.name}`);
            // Non-2xx makes Stripe retry the webhook, so the delivery email isn't silently lost
            return new Response(JSON.stringify({ error: 'Order email delivery failed' }), { status: 500 });
          }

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
