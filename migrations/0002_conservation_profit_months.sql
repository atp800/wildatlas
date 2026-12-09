-- Reconciled shop accounts in GBP. One row per closed month, with YYYY-MM keys.
CREATE TABLE conservation_profit_months (
  month TEXT PRIMARY KEY NOT NULL CHECK (month GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]' AND substr(month, 6) BETWEEN '01' AND '12'),
  sales TEXT NOT NULL CHECK (sales GLOB '[0-9]*.[0-9][0-9]' AND length(sales) BETWEEN 4 AND 15 AND substr(sales, 1, length(sales) - 3) NOT GLOB '*[^0-9]*'),
  supplier_costs TEXT NOT NULL CHECK (supplier_costs GLOB '[0-9]*.[0-9][0-9]' AND length(supplier_costs) BETWEEN 4 AND 15 AND substr(supplier_costs, 1, length(supplier_costs) - 3) NOT GLOB '*[^0-9]*'),
  shipping_costs TEXT NOT NULL CHECK (shipping_costs GLOB '[0-9]*.[0-9][0-9]' AND length(shipping_costs) BETWEEN 4 AND 15 AND substr(shipping_costs, 1, length(shipping_costs) - 3) NOT GLOB '*[^0-9]*'),
  payment_fees TEXT NOT NULL CHECK (payment_fees GLOB '[0-9]*.[0-9][0-9]' AND length(payment_fees) BETWEEN 4 AND 15 AND substr(payment_fees, 1, length(payment_fees) - 3) NOT GLOB '*[^0-9]*'),
  marketing_costs TEXT NOT NULL CHECK (marketing_costs GLOB '[0-9]*.[0-9][0-9]' AND length(marketing_costs) BETWEEN 4 AND 15 AND substr(marketing_costs, 1, length(marketing_costs) - 3) NOT GLOB '*[^0-9]*'),
  other_costs TEXT NOT NULL CHECK (other_costs GLOB '[0-9]*.[0-9][0-9]' AND length(other_costs) BETWEEN 4 AND 15 AND substr(other_costs, 1, length(other_costs) - 3) NOT GLOB '*[^0-9]*'),
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;
