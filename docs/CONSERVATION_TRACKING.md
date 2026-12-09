# Conservation tracking

[Documentation index](README.md) · [Shop database](DATABASE.md)

Wild Atlas pledges **40% of shop profits** to conservation charities. The public tracker shows the commitment from confirmed monthly accounts, grouped by calendar quarter in UTC. Stripe payments and refunds still reach the order database as they happen. They feed your reconciliation before the public total changes.

## Record a month

After closing a month, use the payment, refund and supplier records alongside your actual expenses. Record one GBP row in `conservation_profit_months`.

| Field | What to enter |
| --- | --- |
| `month` | Month being reconciled, in `YYYY-MM` format. |
| `sales` | Sales after discounts and successful refunds, including delivery income and any sales tax entered below. |
| `sales_tax` | VAT or sales tax included in `sales` and owed to the tax authority, net of refunds. Enter zero if the sales figure already excludes it. |
| `import_fees` | Import duties, non-recoverable import tax and clearance fees the shop paid. Exclude amounts already included in supplier or shipping costs. |
| `supplier_costs` | Actual product and other direct supplier costs, after any supplier credits. |
| `shipping_costs` | Delivery and fulfilment costs you actually incurred. |
| `payment_fees` | Net Stripe/payment processing fees. |
| `planned_marketing_budget` | Optional portion of the operating budget earmarked for marketing. The plan is recorded separately from spending. |
| `actual_marketing_spend` | Actual shop marketing spend, including ads. Leave blank while unknown. |
| `other_costs` | Other actual shop operating costs. Leave blank while unknown. |
| `updated_at` | When the figures were last reconciled. The database supplies it on creation. |

## Operating budget and pledge

The tracker subtracts sales tax, import fees, supplier costs, shipping costs and payment fees to find the direct margin. By default it reserves **50% of positive margin** for marketing and other operating expenses. If only some actual costs are entered, the estimate uses the larger of that reserve and the costs known so far. When both actuals are entered, their total replaces the reserve. Enter `'0.00'` for a confirmed zero cost and `NULL` if it is still unknown.

For example, **£100 of direct margin** leaves £50 after the default reserve. Of that £50, **£20 is pledged** and **£30 stays with the business**. You can earmark £25 of the reserve for marketing without changing the pledge.

In Cloudflare D1, open the console for the database running the profit tracker. Enter or correct a closed month with an upsert like the one below. Replace the example values with your figures. Use exact two-decimal GBP text.

```sql
INSERT INTO conservation_profit_months
  (month, sales, sales_tax, import_fees, supplier_costs, shipping_costs, payment_fees,
   planned_marketing_budget, actual_marketing_spend, other_costs)
VALUES ('2026-11', '250.00', '30.00', '20.00', '70.00', '20.00', '10.00', '25.00', NULL, NULL)
ON CONFLICT(month) DO UPDATE SET
  sales = excluded.sales, sales_tax = excluded.sales_tax, import_fees = excluded.import_fees,
  supplier_costs = excluded.supplier_costs,
  shipping_costs = excluded.shipping_costs, payment_fees = excluded.payment_fees,
  planned_marketing_budget = excluded.planned_marketing_budget,
  actual_marketing_spend = excluded.actual_marketing_spend, other_costs = excluded.other_costs,
  updated_at = CURRENT_TIMESTAMP;
```

## Refunds and totals

Issue refunds through Stripe. Count successful refunds in the original sale month's net sales and update that row if a later refund changes it. Include any restored stock costs or supplier credits consistently in the revised figures. For the separate D1 order history, a partial refund that includes shipping should still carry `conservation_shipping_refund_pence` on the Stripe refund. See [refund recording](DATABASE.md#paid-orders-and-refunds).

The tracker adds the recorded months' profit or loss within a quarter, then calculates 40% of any positive balance. A loss can reduce the pledge for its own quarter to zero. Losses are not carried into other quarters. The current calendar month is excluded until it closes. The public response includes pledge totals, the period, the latest month recorded and whether the current quarter uses an estimate. Monthly sales and costs stay private.

The total is a pledge. The “already donated” amount on the page refers to actual transfers and is still maintained separately. Before switching a live tracker with any existing commitments to this policy, confirm how those commitments should be preserved.

## Deployment

Apply `0002_conservation_profit_months.sql` and `0003_conservation_operating_budget.sql` to `SHOP_DB` before deploying this tracker. Test and production use separate D1 databases. Use the matching [migration config](DATABASE.md#migrations). The second migration preserves prior monthly records and their actual costs. They start with zero separately recorded tax because their previous sales figures already excluded it.

Run `npm run test:conservation` to check the profit calculation, the public API and the original Stripe reconciliation logic. On the Conservation page, verify that a saved closed-month row changes the total, while a current-month row has no effect.
