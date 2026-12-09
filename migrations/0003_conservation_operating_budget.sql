-- Preserve prior reconciliations. Previously recorded sales already exclude taxes.
CREATE TABLE conservation_profit_months_new (
  month TEXT PRIMARY KEY NOT NULL CHECK (month GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]' AND substr(month, 6) BETWEEN '01' AND '12'),
  sales TEXT NOT NULL CHECK (sales GLOB '[0-9]*.[0-9][0-9]' AND length(sales) BETWEEN 4 AND 15 AND substr(sales, 1, length(sales) - 3) NOT GLOB '*[^0-9]*'),
  supplier_costs TEXT NOT NULL CHECK (supplier_costs GLOB '[0-9]*.[0-9][0-9]' AND length(supplier_costs) BETWEEN 4 AND 15 AND substr(supplier_costs, 1, length(supplier_costs) - 3) NOT GLOB '*[^0-9]*'),
  shipping_costs TEXT NOT NULL CHECK (shipping_costs GLOB '[0-9]*.[0-9][0-9]' AND length(shipping_costs) BETWEEN 4 AND 15 AND substr(shipping_costs, 1, length(shipping_costs) - 3) NOT GLOB '*[^0-9]*'),
  payment_fees TEXT NOT NULL CHECK (payment_fees GLOB '[0-9]*.[0-9][0-9]' AND length(payment_fees) BETWEEN 4 AND 15 AND substr(payment_fees, 1, length(payment_fees) - 3) NOT GLOB '*[^0-9]*'),
  sales_tax TEXT NOT NULL DEFAULT '0.00' CHECK (sales_tax GLOB '[0-9]*.[0-9][0-9]' AND length(sales_tax) BETWEEN 4 AND 15 AND substr(sales_tax, 1, length(sales_tax) - 3) NOT GLOB '*[^0-9]*'),
  import_fees TEXT NOT NULL DEFAULT '0.00' CHECK (import_fees GLOB '[0-9]*.[0-9][0-9]' AND length(import_fees) BETWEEN 4 AND 15 AND substr(import_fees, 1, length(import_fees) - 3) NOT GLOB '*[^0-9]*'),
  planned_marketing_budget TEXT CHECK (planned_marketing_budget GLOB '[0-9]*.[0-9][0-9]' AND length(planned_marketing_budget) BETWEEN 4 AND 15 AND substr(planned_marketing_budget, 1, length(planned_marketing_budget) - 3) NOT GLOB '*[^0-9]*'),
  actual_marketing_spend TEXT CHECK (actual_marketing_spend GLOB '[0-9]*.[0-9][0-9]' AND length(actual_marketing_spend) BETWEEN 4 AND 15 AND substr(actual_marketing_spend, 1, length(actual_marketing_spend) - 3) NOT GLOB '*[^0-9]*'),
  other_costs TEXT CHECK (other_costs GLOB '[0-9]*.[0-9][0-9]' AND length(other_costs) BETWEEN 4 AND 15 AND substr(other_costs, 1, length(other_costs) - 3) NOT GLOB '*[^0-9]*'),
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

INSERT INTO conservation_profit_months_new (
  month, sales, supplier_costs, shipping_costs, payment_fees, actual_marketing_spend, other_costs, updated_at
)
SELECT month, sales, supplier_costs, shipping_costs, payment_fees, marketing_costs, other_costs, updated_at
FROM conservation_profit_months;

DROP TABLE conservation_profit_months;
ALTER TABLE conservation_profit_months_new RENAME TO conservation_profit_months;
