# Shop operations

The production Worker `wildatlas-shop-ops` checks the shop hourly at 17 minutes past the hour (UTC). The Pages Function uses its existing Stripe, D1 and Resend credentials. The Worker holds a separate scan-only credential. A staff credential allows manual scans, listing alerts and resending confirmations.

| Alert | What to check |
| --- | --- |
| `missing_order` | A paid, captured shop charge was found in Stripe but its Payment Intent is absent from D1. Find the Payment Intent in Stripe and retry its original Checkout webhook delivery. |
| `confirmation_issue` | A paid order has no confirmation attempt after 15 minutes, the latest attempt failed, Resend reported a delivery problem, or delivery has been unconfirmed for an hour. Check Resend and the order email before resending. |
| `awaiting_dispatch` | At least one physical item on a paid order remains unshipped after 48 hours. Look up the order and record its dispatched quantities in `shipments` and `shipment_items`, or mark the order fulfilled or cancelled when appropriate. |
| `stripe_scan_incomplete`, `email_scan_incomplete` | Check the Stripe or Resend credentials and service status. The Stripe scan covers seven days of captured charges and reads up to 1,000 charges per run. Unresolved missing-order alerts remain visible beyond the lookback. |
| `cj_fulfilment_issue` | Look up the order's `supplier_orders` row and `cj_fulfilment.issue`. Check My CJ and wallet history before taking manual action. Orders held by the daily cap are checked again on a later run. |
| `cj_dispatch_email_issue` | Check the shipment tracking and Resend activity. An unsettled dispatch email is retried with the same idempotency key for up to 23 hours. After that, confirm delivery in Resend before contacting the customer. |
| `cj_scan_incomplete` | Run `cj-check` and verify the production CJ key, activation date and D1 migration. |
| `inkthreadable_fulfilment_issue` | Look up the supplier order by its `INK-WA-…` submission reference. Review `inkthreadable_fulfilment.issue` in D1. For unpaid orders, check the Inkthreadable credits or pay the existing supplier order. For an uncertain submission, check the supplier account before placing any replacement. |
| `inkthreadable_dispatch_email_issue` | Check the Inkthreadable tracking number and delivery in Resend. Automated retries use the same idempotency key for up to 23 hours. Verify the delivery before sending a manual copy. |
| `inkthreadable_scan_incomplete` | Run `ink-check` and verify the Cloudflare Pages secrets, shipping map, activation date, Resend key and D1 migration. |

New incidents are stored in `shop_alerts` and included in an email digest to the configured owner. Alerts resolve on later scans when their condition clears. Scan and delivery errors are visible in Cloudflare Worker and Pages logs. The same hourly scan runs enabled supplier jobs. [CJ fulfilment](CJ_DROPSHIPPING.md#automatic-order-fulfilment) · [Inkthreadable fulfilment](INKTHREADABLE.md#turn-on-automatic-fulfilment)

## Staff commands

Load `SHOP_OPS_ADMIN_TOKEN` from your protected local environment. The ignored `.env.shop-ops.local` file can hold the token.

```powershell
node --env-file=.env.shop-ops.local scripts/shop-ops.mjs list
node --env-file=.env.shop-ops.local scripts/shop-ops.mjs scan
node --env-file=.env.shop-ops.local scripts/shop-ops.mjs resend WA-ORDERNUMBER
node --env-file=.env.shop-ops.local scripts/shop-ops.mjs cj-check
node --env-file=.env.shop-ops.local scripts/shop-ops.mjs ink-check
node --env-file=.env.shop-ops.local scripts/shop-ops.mjs profit-email
```

Resend uses the recipient from the original order and its existing download grants. It refuses fully refunded orders. If the command fails or times out, retry with the **same printed request ID** as a fourth argument. The same request will not send another confirmation after it succeeds. Uncertain sends can only be retried with their original key for 23 hours. For older attempts, check Resend before starting a new resend. A separate intentional resend starts a new delivery attempt and does not create another order.

`profit-email` runs the same monthly report check as the scheduled Worker.
Once Resend accepts a month's email, later checks return `already_sent`.
The [conservation guide](CONSERVATION_TRACKING.md#record-a-month) covers previewing
and approving the month.

## Deployment

Apply `0004_shop_operations.sql` and `0005_cj_fulfilment.sql` to each D1 environment before deploying Pages. Set `SHOP_OPS_ADMIN_TOKEN`, `SHOP_OPS_CRON_TOKEN` and `SHOP_ALERT_EMAIL` in production Pages. Deploy `workers/wrangler.shop-ops.jsonc` with the same scan-only `SHOP_OPS_CRON_TOKEN`. The Worker has no public URL. The Pages webhook records confirmation attempts and provider message IDs in `order_confirmation_attempts`; plaintext download tokens are never stored in D1.
