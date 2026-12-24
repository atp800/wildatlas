# Inkthreadable products

WildAtlas imports Inkthreadable product details and mockups into its local Git catalogue. The published Inkthreadable API covers orders. Choose the product and variants in Inkthreadable, then use the steps below to create the WildAtlas listing. [Inkthreadable API endpoints](https://help.inkthreadable.co.uk/en/articles/429293-api-request-endpoints)

## Add a product

1. Create the design under **Products** in Inkthreadable and download the mockups for the colours you plan to sell. Confirm the exact part number (SKU) of each colour and size. Check availability and shipping for the markets you intend to sell to. [Creating products](https://help.inkthreadable.co.uk/en/articles/758645-creating-new-products) · [Downloading mockups](https://help.inkthreadable.co.uk/en/articles/461827-how-to-download-your-product-mockups)
2. Put the mockups and a `product.json` file in `.inkthreadable-local/` in the project root. Paths in the JSON are relative to that file. Use your own SKUs and GBP retail price in place of the examples.

   ```json
   {
     "slug": "ocean-sweatshirt",
     "title": "Ocean Sweatshirt",
     "category": "clothing",
     "subcategory": "sweatshirt",
     "price": 35.00,
     "image": "black-front.png",
     "gallery": ["black-back.png"],
     "designs": { "front": "https://assets.example.com/prints/ocean-v1.png" },
     "variants": [
       { "id": "black-small", "label": "Black / S", "sku": "REPLACE-WITH-SMALL-SKU", "image": "black-front.png" },
       { "id": "black-medium", "label": "Black / M", "sku": "REPLACE-WITH-MEDIUM-SKU" }
     ]
   }
   ```

   Add a `"type"` field when the product belongs to a named group such as `"tops"`. For a single-option product, use a top-level `"sku"` field and omit `"variants"`. `gallery` is optional. Each variant can override the listing’s `price`, `image` and complete `designs` map. The `id` identifies an option in WildAtlas, so keep it stable after publishing. Use lowercase letters, numbers and hyphens. Use the same supplier part number on different listings if they use the same blank for different artwork.

3. Run the import from the project root. It works without API credentials.

   ```powershell
   npm run inkthreadable -- import .inkthreadable-local/product.json
   ```

   The command creates an unpublished, out-of-stock Markdown product, local WebP mockups and a product compliance record. It preserves any listing or compliance record already using that slug. Edit the draft under **Products** in `/admin/` or directly in `src/content/products/`.

4. Set the **Inkthreadable artwork** fields for basic print placements such as `front` and `back`. For embroidery or an exact print placement, use **Inkthreadable print and embroidery placements** as shown below. Confirm the exact placement and product codes with Inkthreadable. Use publicly accessible HTTPS URLs and keep them reachable while orders are pending. Give replacement artwork a new URL so older orders keep their original design. Checkout saves the artwork settings at purchase. The compact JSON settings for each variant must fit in one 500-character Stripe metadata value. [Inkthreadable API schema](https://www.inkthreadable.co.uk/api/openapi.yml) · [Stripe metadata limits](https://support.stripe.com/questions/metadata-limits?locale=en-GB)

## Add an embroidered product

1. Open the product in Inkthreadable’s designer. Choose the embroidery position, upload the artwork at the intended stitch size, and check **Choose threads**. The black Beechfield Organic Cotton 6-Panel Cap uses `BC054-BLK`. Its designer lists `Embroidery` and `Front`, which form the API title `Embroidery Front`. The listing gives a maximum size of 12 × 5.5 cm. For other products, copy the decoration name and side from that product’s designer. [Cap listing](https://www.inkthreadable.co.uk/beechfield-organic-cotton-6-panel-cap) · [Inkthreadable embroidery guide](https://help.inkthreadable.co.uk/en/articles/5508592-how-to-create-sell-embroidered-products) · [Inkthreadable API schema](https://www.inkthreadable.co.uk/api/openapi.yml)
2. Have Inkthreadable digitise the design at the size you want and confirm which design-file URL to send if you’re reusing an existing digitisation. Use the approved artwork at that size for `src` and export the mockup separately. WildAtlas sends the chosen decoration and palette with each order. Digitising and confirming the physical stitch size happen in Inkthreadable. [Inkthreadable artwork and digitising guidelines](https://help.inkthreadable.co.uk/en/articles/598083-embroidery-design-guidelines)
3. Use `decorations` in the import file. The following example shows the black cap. Replace the URL and example colours with your own settings. Keep the thread hex codes in the order selected for the design.

   ```json
   {
     "slug": "ocean-cap",
     "title": "Ocean Cap",
     "category": "clothing",
     "subcategory": "cap",
     "price": 24.00,
     "image": "ocean-cap-black.png",
     "sku": "BC054-BLK",
     "decorations": [
       {
         "title": "Embroidery Front",
         "src": "https://assets.example.com/embroidery/ocean-cap-v1.png",
         "palette": ["#CB333B", "#43B02A"]
       }
     ]
   }
   ```

   Use one to six approved thread colours as `#RRGGBB` values. You can add other exact placements to the same list. A variant with its own `decorations` or simple `designs` replaces the full listing-level artwork settings for that variant. Each product or variant can use one of those two fields. To update an existing draft, use the CMS fields under **Inkthreadable print and embroidery placements** or edit `inkthreadableDecorations` in the Markdown.

4. Run the [paid pilot](#turn-on-automatic-fulfilment) with one embroidered variant. Check the physical sample’s placement, dimensions and thread colours against the design before using the setup for customer orders.

## Prepare Stripe and publish

Copy `.env.inkthreadable.example` to `.env.inkthreadable.local` and set `INKTHREADABLE_STRIPE_SECRET_KEY` to a key for the same Stripe account and mode as WildAtlas checkout. The local file is ignored by Git. Keep credentials in that file or in your private environment, especially if you sync the workspace through OneDrive.

```powershell
npm run inkthreadable -- stripe ocean-sweatshirt --mode live
```

Use `--mode test` with a test key and a separate test product file. The command saves each one-time GBP Stripe price ID and reuses matching prices. Run it again after editing retail prices. Finish the product copy and review the mockups and fulfilment process. When ready, enable the stock flags and publish the listing through your usual Git deployment. Run `npm run build` before deploying, with live Stripe prices on all published variants.

## Connect the account locally

Copy the **App ID** and **Secret Key** from Inkthreadable’s API Settings page to `INKTHREADABLE_APP_ID` and `INKTHREADABLE_SECRET_KEY` in `.env.inkthreadable.local`. Run the read-only connection check or look up an existing order by its numeric Inkthreadable ID. [Inkthreadable API settings](https://www.inkthreadable.co.uk/api-settings) · [Request signing](https://help.inkthreadable.co.uk/en/articles/426508-making-api-requests)

```powershell
npm run inkthreadable -- connect
npm run inkthreadable -- order 12345
```

## Turn on automatic fulfilment

1. Enable automatic payment of API orders with available prepaid credits in Inkthreadable. Load enough credit for the pilot order. Disable card auto-top-up if you want the prepaid balance to limit the funds available for automatic orders. The documented order API has no separate freight quote or payment endpoint. Inkthreadable handles supplier payment according to your account settings. [Automatic payment options](https://help.inkthreadable.co.uk/en/articles/10147155-understanding-inkthreadable-s-automatic-payment-options) · [Credit payment for API orders](https://help.inkthreadable.co.uk/en/articles/5908256-personalise-print-on-demand-products-with-etsy)
2. Apply `0007_inkthreadable_fulfilment.sql` to the shop’s production D1 database, and to preview D1 if you test checkout there. Use the existing migration setup. Review pending migrations and run production and preview commands from the repository root. [Cloudflare D1 migrations](https://developers.cloudflare.com/d1/reference/migrations/) · [WildAtlas database guide](DATABASE.md)

   ```powershell
   npx wrangler d1 migrations list SHOP_DB --remote --config database/wrangler.production.jsonc
   npx wrangler d1 migrations apply SHOP_DB --remote --config database/wrangler.production.jsonc
   ```

3. In **Cloudflare Pages → Production → Variables and Secrets**, add `INKTHREADABLE_APP_ID` and `INKTHREADABLE_SECRET_KEY` as encrypted secrets. Set `INKTHREADABLE_SHIPPING_METHODS` to a JSON map of reviewed destination countries and Inkthreadable methods, for example `{"GB":"recorded"}`. Use `regular`, `recorded` or `courier` only where Inkthreadable supports the route and the cost fits your shop’s delivery price. The map controls destinations for Inkthreadable carts while automation is enabled. Optionally set `INKTHREADABLE_BRAND_NAME` to the exact name of an Inkthreadable brand already configured in your account. The existing shop operations Worker, Resend sender and D1 binding are used. Leave the five Inkthreadable webhook URL fields empty. [Cloudflare Pages secrets](https://developers.cloudflare.com/pages/functions/bindings/#secrets)
4. Deploy with `INKTHREADABLE_FULFILMENT_START` unset. Use `ink-check` below to verify the deployed connection and migration. Prepare a real low-cost sample product and complete a paid live checkout using an address and email you control. The sample involves a real production and shipping charge. Keep the **WA-…** order number from WildAtlas.
5. Set `INKTHREADABLE_FULFILMENT_START` to a UTC ISO timestamp just before the sample was paid, and `INKTHREADABLE_PILOT_ORDER` to that specific **WA-…** reference. Redeploy and wait for the hourly check. Review the SKU, artwork, payment, shipping cost and delivery address in Inkthreadable. Verify the WildAtlas tracking email when Inkthreadable marks the sample shipped. Handle any other Inkthreadable orders received during the pilot manually. [Inkthreadable order status](https://help.inkthreadable.co.uk/en/articles/761514-checking-your-order-status-in-your-account)
6. To start taking new customer orders automatically, remove `INKTHREADABLE_PILOT_ORDER`, set `INKTHREADABLE_FULFILMENT_START` to your chosen go-live time, and redeploy. Use a cutoff after any orders already handled manually. Clear the start setting and redeploy to pause Inkthreadable submission and tracking. Keep the appropriate cutoff when resuming.

```powershell
node --env-file=.env.shop-ops.local scripts/shop-ops.mjs ink-check
node --env-file=.env.shop-ops.local scripts/shop-ops.mjs list
```

The hourly job submits only the Inkthreadable items of each eligible paid WildAtlas order. After an uncertain submission it checks Inkthreadable for the original `INK-WA-…` reference. It never automatically submits that reference again. Review any hold through [shop operations](SHOP_OPERATIONS.md). The dispatch email covers the Inkthreadable items once the supplier reports the full supplier order shipped and exposes tracking. Use the supplier dashboard for tracking on earlier partial parcels. [Inkthreadable partial shipments](https://help.inkthreadable.co.uk/en/articles/12819088-why-has-my-order-been-part-shipped)
