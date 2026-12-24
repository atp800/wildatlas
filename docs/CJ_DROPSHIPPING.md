# CJ product imports and fulfilment

[Documentation index](README.md)

WildAtlas imports CJ products locally into its existing Git catalogue. Each chosen
CJ product can contain multiple variants in one editable Markdown listing with downloaded WebP
images. Nothing is published until you edit the draft, set it live, commit/push,
and Cloudflare successfully rebuilds the site.

Use the local importer to create draft listings and set up Stripe prices. The
production shop handles paid CJ fulfilment through the hourly shop operations scan.

## One-time setup

1. Run `npm install` using Node 22.18+ (Node 26 is also supported).
2. Copy `.env.cj.example` to `.env.cj.local` in the project root. Put your CJ API
   key after `CJ_API_KEY=` in that local file. Do not paste it into chat, CMS
   fields, source files, or a terminal command.
3. Run `npm run cj -- connect`. The importer obtains an access token and refresh
   token itself. It caches them in `.cj-local/tokens.json`, refreshes expired
   access tokens and obtains fresh tokens if the refresh token has expired.
4. For Stripe price creation, also set `CJ_STRIPE_SECRET_KEY` in `.env.cj.local`.
   Use the same Stripe account as the site's checkout. This separate variable
   prevents accidentally using a different key from an existing `.env` file.
   Restricted keys need Product and Price read/write access.

The credential file and `.cj-local/` are ignored by Git. They remain sensitive
local files; Git ignore is not encryption. This project is inside OneDrive, so
check your sync/sharing settings for those files. Alternatively set the two
variables through your operating system's private environment settings.
No command prints tokens. A rotated API key automatically invalidates the local
cache for the old key. Run only one importer at a time; its lock also prevents
concurrent imports. If a process crashes, stop it before removing the leftover
`.cj-local/command.lock` file.

## Find a product and select a variant

```sh
npm run cj -- search "travel bottle"
npm run cj -- search "travel bottle" --page 2 --country GB
npm run cj -- details PRODUCT_ID
npm run cj -- stock VARIANT_ID
```

Replace uppercase placeholders with IDs from the results. `--country` filters
warehouse inventory, not customer delivery eligibility. Search uses CJ's current
listV2 API. Supplier costs are USD; the store's retail prices are GBP. Stock
results are a snapshot, not a reservation or a delivery guarantee.

Choose the exact size/colour/variant from `details`. Import it with an explicit
retail price, category and subcategory. Add `--type` when the product belongs to
a named group such as drinkware.

```sh
npm run cj -- import PRODUCT_ID --variants VARIANT_ID_1,VARIANT_ID_2 --slug travel-bottle --price 24.99 --category accessories --subcategory bottle --type drinkware --title "Travel bottle"
```

The command creates:

- `src/content/products/travel-bottle.md`, with `live: false`, `inStock: false`
  and no Stripe price yet.
- Shared and variant images in `src/assets/products/cj/travel-bottle/`. Images are
  decoded, resized and saved as WebP. No remote images are required during builds.
- CJ product ID, variant ID, SKU, variant label and import timestamp in the draft.
- An editable [compliance record](compliance/README.md) in
  `docs/compliance/products/travel-bottle.md`, covering all launch markets and
  selected variants. All decisions start as **Not assessed**; no evidence is
  automatically certified. Existing records are never overwritten.

Use `--variants all` to import all variants (maximum 100), or a comma-separated
list to choose specific ones. They share one shop card/page with a single option
selector, such as “Blue / 500 ml”. Each variant has its own label, price, image,
stock flag and Stripe IDs under **Variants** in the CMS. The import price is an
initial GBP price for every variant; edit individual prices before syncing Stripe.
If you manually group variants from different CJ listings, set each variant's
source CJ product ID in the CMS before syncing Stripe. Variants without a source
override use the listing's CJ product ID.
Keep all variant prices on a listing the same. The shop shows a single price,
and the product page shows the selected option's price. Cart entries keep
different options separate.

The old `--variant ID` syntax still creates a single-option listing. Existing
single-option and non-CJ products continue working. Existing slugs and already
imported variant IDs are rejected to protect editorial changes. Supplier HTML is
not inserted into the site; use the details output as a reference for your own
reviewed description. Import does not add anything to CJ's My Products list.

## Edit and prepare Stripe

Open the existing CMS at `/admin/`, choose **Work with Local Repository**, select
this project and open **Products**. You can also edit the Markdown directly.
Write the description, check images, set the retail price and review supplier
specifications, shipping costs, delivery times, returns and taxes. Do not change
the CJ identity fields to represent a different variant.

For a production catalogue, set a live Stripe key in the local credential file:

```sh
npm run cj -- stripe travel-bottle --mode live
```

This explicitly creates/updates Stripe objects for each variant in the chosen account; it does
not charge anyone. It records an active one-time GBP price ID and Stripe product
ID back into the Markdown. CJ variant/SKU and `physical: true` are attached to
Stripe Product metadata for manual fulfilment and the existing email webhook.
Repeat after changing the site's price. A matching price is reused; a changed
amount creates a new price without altering historical purchases. Old Stripe
prices are not automatically archived. The command does not set a draft live.

For payment testing, use `--mode test` with a test key and a separate disposable
checkout/worktree or test-only product draft. Test prices cannot be used by a
live checkout. Do not publish test price IDs to production. An already linked
Stripe Product cannot be switched between test and live mode by this command;
use a separate test copy. Production Cloudflare checkout still uses its existing
`STRIPE_SECRET_KEY`, not the local `CJ_STRIPE_SECRET_KEY`.

## Publish and fulfil

1. Confirm the selected variant is available using `stock`; review its shipping
   quote and service in CJ for the countries you intend to sell to.
2. Finish description/images and create the correct Stripe price.
3. Enable the available variants' stock flags, then set the parent `inStock: true`
   and `live: true` in the CMS or Markdown when ready. The parent stock switch
   pauses all variants. Sold-out options remain visible but cannot be purchased.
4. Run `npm run build`. Live products without valid Stripe price IDs or CJ variant
   mapping fail the catalogue build. Drafts are excluded from checkout and shop
   routes even if their files are committed.
5. Review, commit and push the product, images, integration changes and generated
   catalogue. Wait for Cloudflare's successful deployment.
6. Before opening sales, complete the test checkout/email checks in
   [Testing](TESTING_GUIDE.md). The Store is currently disabled in
   `src/config.ts`; enable it only once shipping and fulfilment are ready.

Check stock periodically and turn off `inStock` when a variant becomes
unavailable. Checkout applies the destination-specific shop rate. CJ freight
is quoted to Wild Atlas after payment and may differ from that rate. Verify
cost, transit time and import arrangements per market before enabling a physical variant.

## Automatic order fulfilment

1. A paid live Stripe checkout writes the selected CJ variant IDs, quantities,
   shipping address and phone to D1. The [hourly shop scan](SHOP_OPERATIONS.md)
   queues eligible orders paid from the activation date. It processes one supplier
   order per scan and can advance additional orders with a staff scan.
2. The scan requests a route from the configured warehouse country and selects
   the lowest CJ freight quote. It creates an unpaid supplier order for the CJ
   items and verifies the order contents and payment group before paying.
3. The CJ wallet payment uses the quoted payment ID. The cap is **US$100 per
   supplier order and US$200 per UTC day**, including freight and fees in that
   quote. An order over the individual cap needs review. A daily cap hold rolls
   to a later scan. An unconfirmed payment continues to reserve budget until CJ
   confirms it or staff resolve it. The scan never repeats a reserved payment.
4. When CJ reports dispatch with a tracking number, the scan updates D1 and
   emails the buyer. It checks for delivery on subsequent scans. In mixed
   orders the existing download flow handles the digital items.

Look up exceptions in [shop operations](SHOP_OPERATIONS.md) and use the Wild Atlas
order number to find the supplier order in My CJ. Check the CJ wallet billing
history before paying a held order. Review incomplete addresses, split or
unmatched parcels, closed orders and refunds with the supplier. A Stripe refund
does not cancel or refund a CJ order. Supplier charges raised after the original
quote, such as a makeup bill, require manual review.

## Cloudflare changes

The local importer uses `.env.cj.local`. Automatic fulfilment uses these
**Production** settings in Cloudflare Workers & Pages → wildatlas → Settings
→ Variables and Secrets.

| Setting | Value |
| --- | --- |
| `CJ_API_KEY` | Encrypted secret from your CJ account. |
| `CJ_FULFILMENT_START` | ISO timestamp in UTC. Only checkouts paid at or after it enter the queue. Leave it unset to pause. Keep the original timestamp when resuming to include orders paid during the pause. |
| `CJ_FROM_COUNTRY` | Optional two-letter warehouse country, defaults to `CN`. |

Apply `0005_cj_fulfilment.sql` before deploying Pages. Redeploy after changing
production variables. The existing shop operations Worker triggers the scan.
Run the staff `cj-check` command for a production credential check. In CJ's
sandbox you can simulate payment, dispatch and tracking without spending wallet
funds. Production requires available wallet funds when a live order is paid.

## Combining previously imported single-option drafts

Keep one draft as the parent listing. In its CMS **Variants** list, add a row for
each option and copy its CJ variant ID, SKU, retail price, image, stock flag and
existing Stripe Product/Price IDs from the old single-option files. All rows must
belong to the parent's CJ product ID. Keep the parent title/description general.
The parent price and top-level Stripe IDs are ignored for grouped listings; the
variant rows are authoritative. Keep a valid parent price for schema compatibility.
Mark the old separate listings unpublished, then run the Stripe command for the
parent and rebuild. Do not keep both old and grouped listings live. Existing cart
entries for retired listings will be rejected at checkout; customers must select
their option from the new listing. Nothing automatically deletes old content or images.

## Checks and troubleshooting

```sh
npm run cj -- help
npm run test:cj
npm run test:conservation
npm run build
```

- Missing key: check `.env.cj.local` is in the project root and is not named `.txt`.
- CJ codes 1600001/1600005: check the API key and account authorisation.
- CJ code 1600014: reactivate API access in CJ; rotating the key does not fix suspension.
- CJ codes 1600200/1600201: wait for the applicable rate/quota reset. HTTP 429 and
  server errors are retried a limited number of times; other CJ errors are reported.
- Image download failure: retry after checking the supplier images. Unrecognised
  hosts, redirects, non-images and oversized images are rejected. If an interrupted
  write left an image folder, inspect it before removing it or using a new slug.
- Missing Stripe permissions or wrong mode: check the local key and the explicit
  `--mode`. Never resolve a mismatch by changing customer-facing prices alone.
- Live connection tests require your key. Mock tests verify authentication,
  variant handling, price creation and draft exclusion without contacting CJ/Stripe.

API references: [CJ authentication](https://developers.cjdropshipping.com/en/api/api2/api/auth.html),
[products and variants](https://developers.cjdropshipping.com/en/api/api2/api/product.html),
[orders, wallet payment and sandbox](https://developers.cjdropshipping.com/en/api/api2/api/shopping.html),
[error codes](https://developers.cjdropshipping.com/en/api/api2/standard/ps-code.html).
