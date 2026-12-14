# Shop database

Each Wild Atlas Pages environment connects to its own Cloudflare D1 database through `SHOP_DB`. Stripe takes payments and issues refunds. Its webhook records those transactions in D1. The [public tracker](CONSERVATION_TRACKING.md) reads reconciled monthly profit from D1 once the profit migration is applied and the new tracker deployed.

| Environment | Database | Wrangler administration config |
| --- | --- | --- |
| Preview | `wildatlas-shop-preview` | [Preview config](../database/wrangler.preview.jsonc) |
| Production | `wildatlas-shop` | [Production config](../database/wrangler.production.jsonc) |

## Connected shop preview

The [preview store](https://shop-db-preview.wildatlas.pages.dev/store/) uses the Pages **Preview** binding `SHOP_DB`, `CONSERVATION_MODE=test`, an encrypted Stripe sandbox key and `PUBLIC_SHOP_PREVIEW=true` at build and runtime.

Edit products in Astro. Preview D1 mirrors published SKUs, including sold-out variants, and stores their sandbox Stripe Price IDs. At checkout the Function reads D1, compares its regular and sale prices with the built catalogue, then verifies the selected price with Stripe. Stock availability comes from Astro.

Refresh the preview catalogue after editing published products:

```powershell
npm run catalog
node --env-file=.env scripts/preview-catalog.mjs
npx wrangler d1 execute SHOP_DB --remote --config database/wrangler.preview.jsonc --file .wrangler/preview-catalog.sql
```

The second command requires a Stripe test key that can manage sandbox prices. It reuses matching prices and prepares a D1 import. If the project token cannot write D1, run the third command in the clean OAuth folder described in [Deployment](DEPLOYMENT.md), using absolute paths for both files. Rebuild and redeploy the preview after syncing. Removed Astro SKUs become inactive and retain their IDs.

Each Checkout Session has an `item_N` metadata entry per distinct SKU. It records the charged Stripe Price ID, regular and active prices, variant, fulfilment type and available supplier details. The webhook combines those values with quantities, tax and final paid totals from Stripe.

## Paid orders and refunds

The sandbox endpoint is `https://shop-db-preview.wildatlas.pages.dev/api/webhook`. The live endpoint is `https://wildatlas.org/api/webhook`. Each listens for `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `refund.created`, `refund.updated` and `refund.failed`. The Function checks Stripe's signature and matches the event mode to the deployment. Its signing secret belongs in the matching Pages environment. Sandbox orders skip confirmation emails.

A paid shop checkout with catalogue snapshots writes its customer, order and purchased lines in one D1 batch. Stripe IDs make repeat deliveries safe. New orders start with fulfilment marked `unfulfilled`. The confirmation email includes per-order links for files purchased. The database capture applies to checkouts with the new snapshots and does not import earlier sales.

Issue refunds in Stripe. The webhook reads the current refund status and metadata from Stripe, then saves the refund and recalculates the order's payment status from its successful refunds. If a refund arrives first, the webhook looks up and records the matching paid checkout. A full one-transaction order refund can infer its shipping portion. For partial refunds that cover postage, set `conservation_shipping_refund_pence` on the Stripe refund (e.g. `400` for £4.00). Partial refunds otherwise default to product refunds. Reflect successful refunds in the [monthly figures](CONSERVATION_TRACKING.md#refunds-and-totals) used by the tracker.

To verify a sandbox purchase, open the preview store and pay with a Stripe test card. Check `orders` and `order_items` by Checkout Session ID. Issue a sandbox refund in Stripe and check `refunds` and the order's `payment_status`. Stripe’s webhook delivery log shows whether each notification reached the Function. Run the local checks with `node --test tests/shop-orders.test.ts`.

The deployed preview was verified with a £6.00 Stripe sandbox order for two digital prints. It recorded one customer, one order and one purchased line. Stripe refunds of £2.00 and £4.00 appeared as separate records, and the order moved from `paid` to `partially_refunded` to `refunded`. Mixed fulfilment, shipping refunds and out-of-order delivery are covered by the local SQLite integration test.

The rollout also tested physical-only and mixed Stripe sandbox payments. The mixed order recorded £14.00 of products after a £1.00 checkout discount, plus £4.00 shipping. The £4.00 shipping refund preserved its £1.40 conservation contribution. Refunding the remaining £14.00 reduced it to zero in Stripe and D1. The email payload was tested locally with a mocked Resend response.

Production has the migration and its live webhook. The custom domain accepted a signed no-op event and rejected an invalid signature. No paid live checkout was used for verification. Stripe had no completed live Checkout Sessions at rollout, so there was no order history to import. The Store's current purchase setting remains controlled by [site config](../src/config.ts).

## Private digital downloads

Pages reads R2 through the `SHOP_DOWNLOADS` binding. Production uses the private `wildatlas-downloads` bucket. Preview uses `wildatlas-downloads-preview` with watermarked samples. Each environment has its own encrypted `DOWNLOAD_LINK_SECRET`. Preserve that secret across redeployments so webhook retries can regenerate the same links.

To add a digital product, enter its SKU in `product_variants`, upload the object to the matching private R2 bucket, and create a `digital_files` row with the SKU, customer-facing filename, version and R2 object key. Give replacement files new versioned keys. The webhook keeps prior grants tied to their original file versions. The checkout endpoint checks that a digital file is registered before it creates a payment session.

The download endpoint serves the file only with its private token. D1 stores the token's hash. A fully refunded order loses download access. For partial refunds on mixed orders, review the affected file and set `download_grants.revoked_at` if access should be withdrawn. Keep every bucket's public access disabled.

The new deployment retires the former public URLs. Older Pages deployment snapshots or copies of the repository may still contain the previous files.

## Access and edit records

Open [D1 in the Cloudflare dashboard](https://dash.cloudflare.com/8191bd63d4a4abcbb9ac6136144cf70e/workers/d1), select **wildatlas-shop-preview**, then open **Console**. Run one SQL statement at a time. To list the tables, run `PRAGMA table_list;`. To see the fields in an empty table, run `PRAGMA table_info(marine_animals);`.

To practise with a fictional record, run each statement below separately. The `WHERE id` condition limits the edit to the demo animal.

```sql
INSERT INTO marine_animals (id, name, species, tracking_provider, external_tracking_id, tracking_status)
VALUES ('demo-turtle-01', 'Fern', 'Green turtle', 'Demo provider', 'demo-tag-01', 'active');

UPDATE marine_animals SET name = 'Kelp' WHERE id = 'demo-turtle-01';

SELECT id, name, species FROM marine_animals WHERE id = 'demo-turtle-01';
```

Saved edits affect the remote preview database. To change the structure of a table (e.g. add a column), use a new migration as described below.

## Schema

The [numbered migrations](../migrations/) define the fields, keys and constraints. [0001_shop.sql](../migrations/0001_shop.sql) creates the initial tables and later migrations add features.

| Records | Tables | Relationship |
| --- | --- | --- |
| Catalogue and buyers | [product_variants](#product_variants), [customers](#customers) | One row per SKU or customer. Email can change independently of the customer ID. |
| Purchases and refunds | [orders](#orders), [order_items](#order_items), [refunds](#refunds), [refund_items](#refund_items) | Store purchase-time snapshots. A shipping-only refund needs no refund item. Stripe object IDs are unique. |
| Supplier fulfilment | [supplier_orders](#supplier_orders), [supplier_order_items](#supplier_order_items), [shipments](#shipments), [shipment_items](#shipment_items), [cj_fulfilment](#cj_fulfilment), [cj_api_session](#cj_api_session) | Record supplier orders and parcels and track automated CJ payment reservations. |
| Newsletter | [newsletter_subscriptions](#newsletter_subscriptions), [newsletter_consent_events](#newsletter_consent_events) | One subscription per customer and topic, with dated consent history. |
| Conservation | [voting_periods](#voting_periods), [period_causes](#period_causes), [vote_codes](#vote_codes), [conservation_donations](#conservation_donations) | A vote selects a cause in its own period. Each order can earn one purchase code and each customer one signup code. Donations record actual transfers. |
| Digital and animal access | [digital_files](#digital_files), [download_grants](#download_grants), [marine_animals](#marine_animals), [animal_tracking_codes](#animal_tracking_codes) | File grants identify a purchased line and a file version. Animal codes identify a unit within a purchased line. |
| Support | [service_requests](#service_requests) | A request can optionally refer to an order. |

Use stable text IDs for records. Store timestamps consistently in UTC. Monetary fields such as `price` use exact two-decimal text in the stated currency, e.g. `'25.00'` for £25.00. When calculating, convert to integer hundredths first (in SQL, `CAST(replace(price, '.', '') AS INTEGER)`); raw text sorts lexicographically. Order line and refund amounts inherit the order currency. If supporting currencies with different precision, revise the scale validation before accepting payments. `conservation_rate_bps = 1000` means 10%.

## Field reference

**Required** means the database requires a value. **Optional** means the field can be `NULL`. When a default is shown, the database supplies that value if the field is omitted. A *primary key* identifies a record. Some linking tables use a pair of fields as their primary key. For private links and codes, the database stores a *hash* so the application can recognise the original token.

### customers

One record per buyer or subscriber. The ID stays the same when their email changes.

| Field | Type | Presence | Meaning |
| --- | --- | --- | --- |
| `id` | Text | Required | Permanent Wild Atlas customer ID. Primary key. |
| `email` | Text | Required | Current contact email. Unique with case-insensitive comparison for ASCII letters. |
| `stripe_customer_id` | Text | Optional | Unique Stripe customer reference, if the buyer has a persistent Stripe customer record. |
| `created_at` | Text | Default: current UTC time | When the contact was created. |

### product_variants

One row per sellable option. Two bracelet colours can share an Astro page but have different SKUs and prices.

| Field | Type | Presence | Meaning |
| --- | --- | --- | --- |
| `id` | Text | Required | Internal ID for this version of the product. Primary key. |
| `sku` | Text | Required | Unique stock-keeping code (SKU) for the sellable option. |
| `content_slug` | Text | Required | Slug identifying the Astro product page. Variants can share this value. |
| `name` | Text | Required | Product name displayed in the catalogue. |
| `variant_description` | Text | Optional | Distinguishing option, such as colour or size. |
| `fulfilment_type` | Text | Required | Delivery method: `physical` or `digital`. |
| `currency` | Text | Required | Currency of the regular and sale prices, e.g. GBP. |
| `price` | Text | Required | Usual selling price for one unit. |
| `sale_price` | Text | Optional | Reduced price per unit. Must be below `price` and supplied together with `sale_stripe_price_id`. Clear both when the sale ends. |
| `stripe_price_id` | Text | Required | Unique Stripe Price ID for the usual price. |
| `sale_stripe_price_id` | Text | Optional | Unique Stripe Price ID for the sale price. |
| `inventory_type` | Text | Required | Stock policy: `supplier_managed`, `stocked` or `unlimited`. |
| `stock_on_hand` | Integer | Optional | Number of units on hand. Zero means none available. An unlimited download can leave this empty. |
| `supplier_ref` | Text | Optional | Wild Atlas reference for the usual supplier. |
| `supplier_sku` | Text | Optional | Supplier’s stock code for this variant. |
| `supplier_cost` | Text | Optional | Expected cost to Wild Atlas per unit. Leave empty while unknown. |
| `supplier_currency` | Text | Optional | Currency of the supplier cost. Required when a cost is supplied. |
| `active` | Integer | Default: 1 | Availability flag: 1 for active, 0 for inactive. |

### orders

One row per checkout. The order contains the amounts paid for the whole purchase, including mixed orders with physical items and downloads.

| Field | Type | Presence | Meaning |
| --- | --- | --- | --- |
| `id` | Text | Required | Permanent internal order ID. Primary key. |
| `order_number` | Text | Required | Unique customer-facing reference used on receipts and in support enquiries. |
| `customer_id` | Text | Optional | Buyer’s `customers.id`. Deleting the customer clears this link. |
| `stripe_checkout_session_id` | Text | Required | Unique Stripe Checkout Session ID identifying the original checkout. |
| `stripe_payment_intent_id` | Text | Optional | Unique Stripe reference for the payment, if available. |
| `paid_at` | Text | Required | When the payment succeeded. This determines the sale’s conservation quarter. |
| `email` | Text | Optional | Receipt email used at checkout, preserved separately from the customer’s current email. |
| `recipient_name` | Text | Optional | Person named on the parcel, including a gift recipient. |
| `shipping_address` | Text | Optional | Delivery address supplied for this order. Can be empty for digital-only orders. |
| `shipping_phone` | Text | Optional | Phone number collected during physical checkout for the carrier. |
| `currency` | Text | Required | Currency the buyer paid in. Line items and refunds inherit this currency. |
| `product_total` | Text | Required | Final product charges after discounts, including product tax. Starting amount for the conservation calculation. |
| `product_tax` | Text | Required | Tax already included in the product total. |
| `shipping_total` | Text | Required | Shipping paid by the buyer, including shipping tax. Excluded from the conservation calculation. |
| `shipping_tax` | Text | Required | Tax already included in the shipping total. |
| `discount_code` | Text | Optional | Promotional code redeemed at checkout, if any. |
| `discount` | Text | Required | Total checkout discount. The product total already reflects the applicable discount. |
| `total_paid` | Text | Required | Original payment before refunds. Must equal product total plus shipping total. |
| `payment_status` | Text | Required | Current payment state, e.g. `paid` or `partially_refunded`. |
| `fulfilment_status` | Text | Required | Overall delivery progress, e.g. `partially_fulfilled` when the download is ready and a parcel is outstanding. |
| `conservation_rate_bps` | Integer | Legacy default: 1000 | Snapshot of the conservation pledge rate. The checkout webhook records 3,000 for the current 30% policy. The public tracker uses quarterly profit to calculate pledges. Allowed range is 0–10,000. |

### order_items

One row per purchased line. For example, two identical bracelets can share a line with a quantity of two. Product details are snapshots of the sale.

| Field | Type | Presence | Meaning |
| --- | --- | --- | --- |
| `id` | Text | Required | Internal ID for this purchase line. Primary key. |
| `order_id` | Text | Required | Parent order’s `orders.id`. |
| `stripe_line_item_id` | Text | Required | Unique Stripe identifier for the purchased line. |
| `sku` | Text | Required | SKU as sold. This historical value is independent of later catalogue edits. |
| `name_at_purchase` | Text | Required | Name shown to the customer at purchase. |
| `variant_at_purchase` | Text | Optional | Chosen colour, size or other option at purchase. |
| `fulfilment_type` | Text | Required | Delivery method for this line: `physical` or `digital`. |
| `quantity` | Integer | Required | Number of units purchased, at least one. |
| `regular_price` | Text | Required | Usual selling price per unit at the time of purchase. |
| `price` | Text | Required | Actual selling price per unit after any storefront sale and before a checkout code. |
| `discount` | Text | Required | Checkout discount applied to the whole line. |
| `tax` | Text | Required | Tax included in the final line total. |
| `total` | Text | Required | Final amount paid for all units on this line, including tax and after discounts. |
| `supplier_ref` | Text | Optional | Supplier used for this purchase. |
| `supplier_sku` | Text | Optional | Supplier’s stock code for the purchased option. |
| `supplier_variant_id` | Text | Optional | Exact supplier variant identifier snapshotted at checkout and used for CJ submission. |
| `supplier_cost` | Text | Optional | Supplier charge per unit on this order. Leave empty until known. |
| `supplier_currency` | Text | Optional | Currency of the supplier charge. Required whenever a supplier cost is supplied. |

### refunds

One row per Stripe refund. One order can have several partial refunds.

| Field | Type | Presence | Meaning |
| --- | --- | --- | --- |
| `id` | Text | Required | Internal ID for the refund. Primary key. |
| `order_id` | Text | Required | Order receiving the refund, via `orders.id`. |
| `stripe_refund_id` | Text | Required | Unique Stripe refund reference. |
| `created_at` | Text | Default: current UTC time | When the refund record was created. |
| `status` | Text | Required | Refund state, e.g. `pending`, `succeeded` or `failed`. Only successful refunds reduce the conservation total. |
| `amount` | Text | Required | Full amount refunded in the order currency, including any refunded shipping. |
| `shipping_refund` | Text | Required | Shipping portion of the refund, at most `amount`. The remainder is the product refund. |
| `reason` | Text | Optional | Reason for the refund, such as a returned item. |

### refund_items

Allocates one refund to purchased lines. A shipping-only refund needs no line allocation.

| Field | Type | Presence | Meaning |
| --- | --- | --- | --- |
| `refund_id` | Text | Required | Refund being allocated, via `refunds.id`. Part of the two-field primary key. |
| `order_item_id` | Text | Required | Purchased line receiving this allocation, via `order_items.id`. Part of the two-field primary key. |
| `amount` | Text | Required | Part of the refund allocated to this line, in the order currency. |
| `returned_quantity` | Integer | Optional | Number of units returned, at least one when supplied. Can be empty for a goodwill adjustment. |

### supplier_orders

One row per order Wild Atlas places with a supplier to fulfil a customer purchase.

| Field | Type | Presence | Meaning |
| --- | --- | --- | --- |
| `id` | Text | Required | Internal supplier order ID. Primary key. |
| `order_id` | Text | Required | Customer order being fulfilled, via `orders.id`. |
| `supplier_ref` | Text | Required | Wild Atlas identifier for the supplier. |
| `submission_reference` | Text | Required | Unique reference generated before submission. Use it to look up the supplier order after a timeout. |
| `external_order_id` | Text | Optional | Order number assigned by the supplier. Unique within that supplier when present. |
| `status` | Text | Required | Supplier’s order progress, e.g. `submitted` or `accepted`. |
| `currency` | Text | Required | Currency charged by the supplier. |
| `shipping_cost` | Text | Optional | Shipping cost paid by Wild Atlas to the supplier. |
| `submitted_at` | Text | Optional | When the order was submitted to the supplier. |

### cj_fulfilment

One automation record per CJ supplier order. See the [CJ fulfilment guide](CJ_DROPSHIPPING.md#automatic-order-fulfilment).

| Field | Type | Presence | Meaning |
| --- | --- | --- | --- |
| `supplier_order_id` | Text | Required | Primary key and link to `supplier_orders.id`. |
| `lease_until` | Integer | Default: 0 | UTC epoch second when another scan may take over this order. |
| `checked_at` | Integer | Default: 0 | Last scan time in UTC epoch seconds, incremented on each claim to prevent duplicate work. |
| `payment_parent_id` | Text | Optional | CJ payment group containing the verified supplier order. |
| `payment_quote_id` | Text | Optional | CJ payment ID used to reserve budget and pay the quoted amount. |
| `reserved_cents` | Integer | Optional | Amount reserved against both caps, in US cents. |
| `reserved_day` | Text | Optional | UTC date when budget was reserved. |
| `observed_paid_day` | Text | Optional | UTC date when CJ payment was first confirmed. Unconfirmed reservations carry forward. |
| `issue` | Text | Optional | Reason a scan could not proceed, for staff review. |

### cj_api_session

One shared CJ API session cache. `id` is always `1`. `encrypted_tokens` contains the access and refresh tokens encrypted with a key derived from the production CJ secret. The worker manages both fields.

### supplier_order_items

Lists units requested from each supplier. One purchase line can be split across supplier orders.

| Field | Type | Presence | Meaning |
| --- | --- | --- | --- |
| `supplier_order_id` | Text | Required | Supplier order containing the request, via `supplier_orders.id`. Part of the two-field primary key. |
| `order_item_id` | Text | Required | Purchased line being fulfilled, via `order_items.id`. Part of the two-field primary key. |
| `quantity` | Integer | Required | Number of units from this line requested in this supplier order, at least one. |

### shipments

One row per physical parcel. A supplier can send one order in several parcels.

| Field | Type | Presence | Meaning |
| --- | --- | --- | --- |
| `id` | Text | Required | Internal parcel ID. Primary key. |
| `order_id` | Text | Required | Customer order the parcel belongs to, via `orders.id`. |
| `supplier_order_id` | Text | Optional | Supplier order that produced the parcel, via `supplier_orders.id`, if applicable. |
| `carrier` | Text | Optional | Delivery company handling the parcel. |
| `tracking_number` | Text | Optional | Parcel tracking reference issued by the carrier. |
| `tracking_url` | Text | Optional | HTTPS tracking link supplied by CJ. |
| `status` | Text | Required | Parcel state, e.g. `in_transit` or `delivered`. |
| `shipped_at` | Text | Optional | When the parcel was dispatched. |
| `delivered_at` | Text | Optional | When delivery was recorded. |
| `dispatch_email_started_at` | Integer | Optional | UTC epoch second of the first dispatch email attempt. |
| `dispatch_email_sent_at` | Integer | Optional | UTC epoch second when Resend accepted the dispatch email. |

### shipment_items

Records the contents of each parcel. Two bracelets requested together can travel in different parcels.

| Field | Type | Presence | Meaning |
| --- | --- | --- | --- |
| `shipment_id` | Text | Required | Parcel containing these units, via `shipments.id`. Part of the two-field primary key. |
| `order_item_id` | Text | Required | Purchased line the units came from, via `order_items.id`. Part of the two-field primary key. |
| `quantity` | Integer | Required | Number of units of this line inside the parcel, at least one. |

### newsletter_subscriptions

One current preference per customer and topic. Article and product alerts can be managed independently.

| Field | Type | Presence | Meaning |
| --- | --- | --- | --- |
| `id` | Text | Required | Permanent ID for the subscription. Primary key. |
| `customer_id` | Text | Required | Person receiving the alerts, via `customers.id`. Deleting the customer also deletes their subscriptions. |
| `topic` | Text | Required | Alert preference: `articles` or `products`. Each customer can have one row per topic. |
| `status` | Text | Required | Subscription state: `pending`, `confirmed` or `unsubscribed`. |
| `confirmation_token_hash` | Text | Optional | Unique hash used to recognise the confirmation link. |
| `confirmation_expires_at` | Text | Optional | When the confirmation link expires. |
| `unsubscribe_token_hash` | Text | Required | Unique hash used to recognise the unsubscribe link for this topic. |

### newsletter_consent_events

Dated history of a subscription. Look here for the original signup, any withdrawal and later signup.

| Field | Type | Presence | Meaning |
| --- | --- | --- | --- |
| `id` | Text | Required | ID for this individual event. Primary key. |
| `subscription_id` | Text | Required | Subscription whose history this records, via `newsletter_subscriptions.id`. Deleting it also deletes its events. |
| `event_type` | Text | Required | Action recorded: `signup`, `confirmation` or `withdrawal`. |
| `occurred_at` | Text | Default: current UTC time | When the action happened. |
| `source` | Text | Required | Where it happened, e.g. the footer signup form or an email link. |
| `consent_text_version` | Text | Required | Version of the consent wording presented to the subscriber. |

### voting_periods

One ballot period, normally a quarter. Finalisation can follow closing so the figures can be reconciled first.

| Field | Type | Presence | Meaning |
| --- | --- | --- | --- |
| `id` | Text | Required | Identifier for the period, e.g. `Q1-27`. Primary key. |
| `opens_at` | Text | Required | When voting begins. |
| `closes_at` | Text | Required | When voting ends. Must be later than opening. |
| `finalised_at` | Text | Optional | When the results were approved as final. |

### period_causes

One cause offered in a particular quarter. These records preserve the choices voters saw and the final allocation.

| Field | Type | Presence | Meaning |
| --- | --- | --- | --- |
| `id` | Text | Required | ID for this ballot choice. Primary key. |
| `period_id` | Text | Required | Ballot containing this cause, via `voting_periods.id`. |
| `charity_name` | Text | Required | Organisation that would receive the allocation. |
| `cause_title` | Text | Required | Voter-facing choice, e.g. “Coral reefs”. |
| `website` | Text | Optional | Website for the charity or project. |
| `final_vote_weight` | Integer | Optional | Final number of weighted votes. Empty while a final count has yet to be recorded. |
| `final_allocation` | Text | Optional | Final amount allocated to this cause. Actual transfers are recorded in `conservation_donations`. |
| `currency` | Text | Required | Currency of the allocation. |

### vote_codes

One voting entitlement. A code carries a weight and can record a choice from its own period.

| Field | Type | Presence | Meaning |
| --- | --- | --- | --- |
| `id` | Text | Required | Internal ID for the entitlement. Primary key. |
| `period_id` | Text | Required | Ballot for which the code is valid, via `voting_periods.id`. |
| `source` | Text | Required | Reason for issue: `purchase` or `signup`. |
| `order_id` | Text | Optional | Qualifying `orders.id`. Required and unique for purchase codes. Must be empty for signup codes. |
| `customer_id` | Text | Optional | Recipient’s `customers.id`. A linked customer can receive only one signup code across topics. Deleting the customer clears the link. |
| `token_hash` | Text | Required | Unique hash used to recognise the private voting link or code. |
| `weight` | Integer | Required | Positive number of votes assigned to the selected cause on redemption. A weight of three counts as three votes. |
| `issued_at` | Text | Default: current UTC time | When the code was issued. |
| `redeemed_at` | Text | Optional | When the vote was cast. Filled in together with the selected cause. |
| `selected_period_cause_id` | Text | Optional | Chosen `period_causes.id`, which must belong to this voting period. Empty until redemption. |
| `revoked_at` | Text | Optional | When the code was withdrawn, if applicable. |

### conservation_donations

One actual payment to a charity. Two instalments towards one allocation produce two transfer records.

| Field | Type | Presence | Meaning |
| --- | --- | --- | --- |
| `id` | Text | Required | Internal transfer ID. Primary key. |
| `period_cause_id` | Text | Required | Ballot choice identifying the quarter and cause, via `period_causes.id`. |
| `amount` | Text | Required | Amount actually transferred. |
| `currency` | Text | Required | Currency sent. |
| `paid_at` | Text | Required | When the transfer was made. |
| `payment_reference` | Text | Required | Bank or payment-provider reference for reconciliation. |
| `receipt_r2_key` | Text | Optional | Storage path of the receipt in private R2 storage. |

### digital_files

One downloadable file version. A replacement gets its own version and storage key so an earlier purchase can still access the original.

| Field | Type | Presence | Meaning |
| --- | --- | --- | --- |
| `id` | Text | Required | ID for this specific file version. Primary key. |
| `sku` | Text | Required | Catalogue variant entitled to the file, via `product_variants.sku`. |
| `filename` | Text | Required | Filename shown to customers, e.g. `whale-print.pdf`. |
| `version` | Integer | Required | Positive version number. SKU, filename and version together must be unique. |
| `r2_object_key` | Text | Required | Unique path of the file in the R2 bucket. |

### download_grants

One purchase line’s access to a particular file version. The combination of purchased line and file is unique.

| Field | Type | Presence | Meaning |
| --- | --- | --- | --- |
| `id` | Text | Required | Internal access-grant ID. Primary key. |
| `order_item_id` | Text | Required | Purchased line that qualified, via `order_items.id`. |
| `digital_file_id` | Text | Required | File version the customer can download, via `digital_files.id`. |
| `token_hash` | Text | Required | Unique hash used to recognise the private download link. |
| `issued_at` | Text | Default: current UTC time | When download access was issued. |
| `expires_at` | Text | Optional | When access is scheduled to end. Empty means no scheduled expiry. |
| `revoked_at` | Text | Optional | When access was withdrawn early. |
| `last_accessed_at` | Text | Optional | Most recent recorded use of this grant. |

### marine_animals

One animal available to follow. Many buyers can follow the same animal. The external provider holds its detailed tracking history.

| Field | Type | Presence | Meaning |
| --- | --- | --- | --- |
| `id` | Text | Required | Internal Wild Atlas animal ID. Primary key. |
| `name` | Text | Required | Display name, e.g. “Fern”. |
| `species` | Text | Required | Species, e.g. “Green turtle”. |
| `tracking_provider` | Text | Required | Organisation or service supplying tracking data. |
| `external_tracking_id` | Text | Required | Reference used to find the animal at that provider. Unique within the provider. |
| `tracking_status` | Text | Required | State of the tracker, e.g. `active` or `ended`. |
| `last_observed_at` | Text | Optional | Time of the latest known observation from the provider. |

### animal_tracking_codes

One tracking entitlement per eligible unit. Two bracelets on the same line can receive separate codes.

| Field | Type | Presence | Meaning |
| --- | --- | --- | --- |
| `id` | Text | Required | Internal entitlement ID. Primary key. |
| `order_item_id` | Text | Required | Purchased line that qualified, via `order_items.id`. |
| `unit_number` | Integer | Required | Positive unit number within the purchased line. The line and unit number together are unique. |
| `animal_id` | Text | Optional | Assigned `marine_animals.id`. Can be empty until assignment. |
| `token_hash` | Text | Required | Unique hash used to recognise the private activation code. |
| `issued_at` | Text | Default: current UTC time | When the code was created. |
| `activated_at` | Text | Optional | When the customer activated it. |
| `expires_at` | Text | Optional | When access is scheduled to end. |
| `revoked_at` | Text | Optional | When access was withdrawn early. |
| `purge_after` | Text | Optional | When the record becomes eligible for deletion. The date itself does not delete the row. |

### service_requests

One enquiry, refund request or erasure request. This table records what was requested and how it was handled. Money actually refunded is recorded in `refunds`.

| Field | Type | Presence | Meaning |
| --- | --- | --- | --- |
| `id` | Text | Required | Internal support reference. Primary key. |
| `order_id` | Text | Optional | Related `orders.id`, if the request concerns a purchase. |
| `requester_email` | Text | Optional | Email supplied for replies, including enquiries from visitors who have never ordered. |
| `type` | Text | Required | Kind of request, e.g. `enquiry`, `refund` or `erasure`. |
| `status` | Text | Required | Progress, e.g. `open`, `in_progress` or `resolved`. |
| `message` | Text | Required | What the requester asked for. |
| `created_at` | Text | Default: current UTC time | When the request was recorded. |
| `resolved_at` | Text | Optional | When the request was resolved. |
| `resolution` | Text | Optional | Outcome, e.g. “One unit refunded”. |

### conservation_profit_months

One row per reconciled month. See the [field reference and input example](CONSERVATION_TRACKING.md#record-a-month).

### monthly_profit_reports

One email record per closed month. `month` is the primary key in `YYYY-MM` format.
`email_body` retains the exact private draft for safe retries. `first_attempt_at`
is the UTC epoch second that starts the retry window. `provider_id` is set once
Resend accepts the email. The public tracker reads approved figures from
`conservation_profit_months`.

## Migrations

Use the config for the database you intend to administer. Test new migrations against preview first:

```powershell
npx wrangler d1 migrations apply SHOP_DB --local --config database/wrangler.preview.jsonc
npx wrangler d1 migrations list SHOP_DB --remote --config database/wrangler.preview.jsonc
npx wrangler d1 migrations apply SHOP_DB --remote --config database/wrangler.preview.jsonc
```

To inspect or apply a reviewed migration in production, substitute `database/wrangler.production.jsonc` for the preview config.

For an OAuth login with a project-local token overriding it, run Wrangler from the clean folder described in [Deployment](DEPLOYMENT.md) and pass the **absolute path** to the preview config. Add future schema changes as new numbered SQL files in `migrations/`. Wrangler records applied files in `d1_migrations`.

The initial schema was tested locally with all 41 fictional records from the workbook. The deployed table definitions were compared with the migration, all 21 application tables were verified empty and the remote foreign-key check returned no violations.
