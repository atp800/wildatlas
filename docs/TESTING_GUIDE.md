# Testing

[Documentation index](README.md)

## Routine checks

Run these from the project root:

```sh
npm run test:conservation
npm run test:cj
node --test tests/shop-orders.test.ts
npm run build
npm run check:functions
```

The tracker tests use mocked Stripe responses; they do not charge a card or contact
a live account. They cover money/tax/shipping calculations, refunds, pagination,
cache expiry/concurrency, quarter boundaries, mode validation, error handling and
email-webhook compatibility. The last implementation check passed 14 tests.

`check:functions` compiles all Pages Functions using Wrangler 3.114.17, matching
the Cloudflare builder in the December 2026 deployment logs. Its first run may
download that pinned tool. It writes only to `.wrangler/`, does not deploy and
needs no API keys. Run it after changing functions or generated checkout data.
The catalogue generator writes matching JSON and plain ESM outputs: checkout
imports the ESM file so both Node tests and Cloudflare can parse it without JSON
import attributes. Commit both generated files when product data changes.

The Astro build checks content and produces static pages, but does not compile
the separately deployed Cloudflare Pages Functions. It does not establish
that all TypeScript or .astro type errors are absent. There is currently no
project-wide typecheck script. A previous targeted TypeScript check and function
bundle check passed for the tracking change; these are not a full-project audit.

## Browser checks

Use npm run dev while editing; for production-style static output run npm run build
then npm run preview. Use the terminal's actual URL rather than assuming a fixed port.

Check Home, Travel, Nature, Eco, Store, Conservation, an article and a product:

- Navigation, footer and heading styles at desktop and mobile widths.
- Images, fonts, links and keyboard navigation.
- Site switches after rebuilding, including Conservation menu/page visibility.
- Conservation loading/error states; static-only previews cannot return live totals.

## Payment and refund checks

Use the full [test-mode setup](DEPLOYMENT.md#local-preview-with-payments), including
test Stripe price IDs and a test key. Verify:

1. Successful checkout shows the correct product and shipping amounts.
2. D1 records the customer, order and each purchased line. The success page links to the fund.
3. The order email contains the expected download links or physical-order message.
4. Full and partial refunds update payment status in D1. Partial shipping refunds retain their shipping breakdown.
5. A confirmed month updates the public pledge. Current-month entries are excluded and actual marketing spend lowers profit.
6. Test entries stay in the preview database.

The Cloudflare preview rollout verified real Stripe sandbox payments for digital,
physical and mixed baskets, and reconciled partial, full and shipping refunds
against D1. The email path is covered locally with a mocked Resend response.
See the [rollout checks and webhook setup](DATABASE.md#paid-orders-and-refunds)
and the [refund examples](CONSERVATION_TRACKING.md#refunds).

## Performance and deployment

Measure the production build with the browser's Lighthouse tools. Record the URL,
commit, device profile and date, and compare repeated runs with matching settings.
Old numerical estimates are not current benchmark results.

After deployment, confirm the deployed commit, the API response and visible
Conservation total. Changing local files or checking out a branch does not change
the live site until deployment occurs.
