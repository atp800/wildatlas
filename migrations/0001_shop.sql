-- Monetary amounts are decimal strings in the stated currency (e.g. '25.00').
-- Two fractional places cover all current shop and supplier examples.
CREATE TABLE customers (
  id TEXT PRIMARY KEY NOT NULL,
  email TEXT NOT NULL COLLATE NOCASE UNIQUE,
  stripe_customer_id TEXT UNIQUE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE TABLE product_variants (
  id TEXT PRIMARY KEY NOT NULL,
  sku TEXT NOT NULL UNIQUE,
  content_slug TEXT NOT NULL,
  name TEXT NOT NULL,
  variant_description TEXT,
  fulfilment_type TEXT NOT NULL CHECK (fulfilment_type IN ('digital', 'physical')),
  currency TEXT NOT NULL CHECK (currency GLOB '[A-Z][A-Z][A-Z]'),
  price TEXT NOT NULL CHECK (price GLOB '[0-9]*.[0-9][0-9]' AND length(price) BETWEEN 4 AND 15 AND substr(price, 1, length(price) - 3) NOT GLOB '*[^0-9]*'),
  sale_price TEXT CHECK (sale_price GLOB '[0-9]*.[0-9][0-9]' AND length(sale_price) BETWEEN 4 AND 15 AND substr(sale_price, 1, length(sale_price) - 3) NOT GLOB '*[^0-9]*'),
  stripe_price_id TEXT NOT NULL UNIQUE,
  sale_stripe_price_id TEXT UNIQUE,
  inventory_type TEXT NOT NULL CHECK (inventory_type IN ('supplier_managed', 'stocked', 'unlimited')),
  stock_on_hand INTEGER CHECK (stock_on_hand >= 0),
  supplier_ref TEXT,
  supplier_sku TEXT,
  supplier_cost TEXT CHECK (supplier_cost GLOB '[0-9]*.[0-9][0-9]' AND length(supplier_cost) BETWEEN 4 AND 15 AND substr(supplier_cost, 1, length(supplier_cost) - 3) NOT GLOB '*[^0-9]*'),
  supplier_currency TEXT CHECK (supplier_currency GLOB '[A-Z][A-Z][A-Z]'),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  CHECK ((sale_price IS NULL) = (sale_stripe_price_id IS NULL)),
  CHECK (CAST(replace(sale_price, '.', '') AS INTEGER) < CAST(replace(price, '.', '') AS INTEGER)),
  CHECK (supplier_cost IS NULL OR supplier_currency IS NOT NULL)
) STRICT;

CREATE TABLE orders (
  id TEXT PRIMARY KEY NOT NULL,
  order_number TEXT NOT NULL UNIQUE,
  customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
  stripe_checkout_session_id TEXT NOT NULL UNIQUE,
  stripe_payment_intent_id TEXT UNIQUE,
  paid_at TEXT NOT NULL,
  email TEXT,
  recipient_name TEXT,
  shipping_address TEXT,
  currency TEXT NOT NULL CHECK (currency GLOB '[A-Z][A-Z][A-Z]'),
  product_total TEXT NOT NULL CHECK (product_total GLOB '[0-9]*.[0-9][0-9]' AND length(product_total) BETWEEN 4 AND 15 AND substr(product_total, 1, length(product_total) - 3) NOT GLOB '*[^0-9]*'),
  product_tax TEXT NOT NULL CHECK (product_tax GLOB '[0-9]*.[0-9][0-9]' AND length(product_tax) BETWEEN 4 AND 15 AND substr(product_tax, 1, length(product_tax) - 3) NOT GLOB '*[^0-9]*'),
  shipping_total TEXT NOT NULL CHECK (shipping_total GLOB '[0-9]*.[0-9][0-9]' AND length(shipping_total) BETWEEN 4 AND 15 AND substr(shipping_total, 1, length(shipping_total) - 3) NOT GLOB '*[^0-9]*'),
  shipping_tax TEXT NOT NULL CHECK (shipping_tax GLOB '[0-9]*.[0-9][0-9]' AND length(shipping_tax) BETWEEN 4 AND 15 AND substr(shipping_tax, 1, length(shipping_tax) - 3) NOT GLOB '*[^0-9]*'),
  discount_code TEXT,
  discount TEXT NOT NULL CHECK (discount GLOB '[0-9]*.[0-9][0-9]' AND length(discount) BETWEEN 4 AND 15 AND substr(discount, 1, length(discount) - 3) NOT GLOB '*[^0-9]*'),
  total_paid TEXT NOT NULL CHECK (total_paid GLOB '[0-9]*.[0-9][0-9]' AND length(total_paid) BETWEEN 4 AND 15 AND substr(total_paid, 1, length(total_paid) - 3) NOT GLOB '*[^0-9]*'),
  payment_status TEXT NOT NULL,
  fulfilment_status TEXT NOT NULL,
  conservation_rate_bps INTEGER NOT NULL DEFAULT 1000 CHECK (conservation_rate_bps BETWEEN 0 AND 10000),
  CHECK (CAST(replace(total_paid, '.', '') AS INTEGER) = CAST(replace(product_total, '.', '') AS INTEGER) + CAST(replace(shipping_total, '.', '') AS INTEGER))
) STRICT;

CREATE TABLE order_items (
  id TEXT PRIMARY KEY NOT NULL,
  order_id TEXT NOT NULL REFERENCES orders(id),
  stripe_line_item_id TEXT NOT NULL UNIQUE,
  sku TEXT NOT NULL,
  name_at_purchase TEXT NOT NULL,
  variant_at_purchase TEXT,
  fulfilment_type TEXT NOT NULL CHECK (fulfilment_type IN ('digital', 'physical')),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  regular_price TEXT NOT NULL CHECK (regular_price GLOB '[0-9]*.[0-9][0-9]' AND length(regular_price) BETWEEN 4 AND 15 AND substr(regular_price, 1, length(regular_price) - 3) NOT GLOB '*[^0-9]*'),
  price TEXT NOT NULL CHECK (price GLOB '[0-9]*.[0-9][0-9]' AND length(price) BETWEEN 4 AND 15 AND substr(price, 1, length(price) - 3) NOT GLOB '*[^0-9]*'),
  discount TEXT NOT NULL CHECK (discount GLOB '[0-9]*.[0-9][0-9]' AND length(discount) BETWEEN 4 AND 15 AND substr(discount, 1, length(discount) - 3) NOT GLOB '*[^0-9]*'),
  tax TEXT NOT NULL CHECK (tax GLOB '[0-9]*.[0-9][0-9]' AND length(tax) BETWEEN 4 AND 15 AND substr(tax, 1, length(tax) - 3) NOT GLOB '*[^0-9]*'),
  total TEXT NOT NULL CHECK (total GLOB '[0-9]*.[0-9][0-9]' AND length(total) BETWEEN 4 AND 15 AND substr(total, 1, length(total) - 3) NOT GLOB '*[^0-9]*'),
  supplier_ref TEXT,
  supplier_sku TEXT,
  supplier_cost TEXT CHECK (supplier_cost GLOB '[0-9]*.[0-9][0-9]' AND length(supplier_cost) BETWEEN 4 AND 15 AND substr(supplier_cost, 1, length(supplier_cost) - 3) NOT GLOB '*[^0-9]*'),
  supplier_currency TEXT CHECK (supplier_currency GLOB '[A-Z][A-Z][A-Z]'),
  CHECK (supplier_cost IS NULL OR supplier_currency IS NOT NULL)
) STRICT;

CREATE TABLE refunds (
  id TEXT PRIMARY KEY NOT NULL,
  order_id TEXT NOT NULL REFERENCES orders(id),
  stripe_refund_id TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  status TEXT NOT NULL,
  amount TEXT NOT NULL CHECK (amount GLOB '[0-9]*.[0-9][0-9]' AND length(amount) BETWEEN 4 AND 15 AND substr(amount, 1, length(amount) - 3) NOT GLOB '*[^0-9]*'),
  shipping_refund TEXT NOT NULL CHECK (shipping_refund GLOB '[0-9]*.[0-9][0-9]' AND length(shipping_refund) BETWEEN 4 AND 15 AND substr(shipping_refund, 1, length(shipping_refund) - 3) NOT GLOB '*[^0-9]*'),
  reason TEXT,
  CHECK (CAST(replace(shipping_refund, '.', '') AS INTEGER) <= CAST(replace(amount, '.', '') AS INTEGER))
) STRICT;

CREATE TABLE supplier_orders (
  id TEXT PRIMARY KEY NOT NULL,
  order_id TEXT NOT NULL REFERENCES orders(id),
  supplier_ref TEXT NOT NULL,
  submission_reference TEXT NOT NULL UNIQUE,
  external_order_id TEXT,
  status TEXT NOT NULL,
  currency TEXT NOT NULL CHECK (currency GLOB '[A-Z][A-Z][A-Z]'),
  shipping_cost TEXT CHECK (shipping_cost GLOB '[0-9]*.[0-9][0-9]' AND length(shipping_cost) BETWEEN 4 AND 15 AND substr(shipping_cost, 1, length(shipping_cost) - 3) NOT GLOB '*[^0-9]*'),
  submitted_at TEXT,
  UNIQUE (supplier_ref, external_order_id)
) STRICT;

CREATE TABLE supplier_order_items (
  supplier_order_id TEXT NOT NULL REFERENCES supplier_orders(id),
  order_item_id TEXT NOT NULL REFERENCES order_items(id),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  PRIMARY KEY (supplier_order_id, order_item_id)
) STRICT;

CREATE TABLE shipments (
  id TEXT PRIMARY KEY NOT NULL,
  order_id TEXT NOT NULL REFERENCES orders(id),
  supplier_order_id TEXT REFERENCES supplier_orders(id),
  carrier TEXT,
  tracking_number TEXT,
  status TEXT NOT NULL,
  shipped_at TEXT,
  delivered_at TEXT
) STRICT;

CREATE TABLE shipment_items (
  shipment_id TEXT NOT NULL REFERENCES shipments(id),
  order_item_id TEXT NOT NULL REFERENCES order_items(id),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  PRIMARY KEY (shipment_id, order_item_id)
) STRICT;

CREATE TABLE refund_items (
  refund_id TEXT NOT NULL REFERENCES refunds(id),
  order_item_id TEXT NOT NULL REFERENCES order_items(id),
  amount TEXT NOT NULL CHECK (amount GLOB '[0-9]*.[0-9][0-9]' AND length(amount) BETWEEN 4 AND 15 AND substr(amount, 1, length(amount) - 3) NOT GLOB '*[^0-9]*'),
  returned_quantity INTEGER CHECK (returned_quantity > 0),
  PRIMARY KEY (refund_id, order_item_id)
) STRICT;

CREATE TABLE newsletter_subscriptions (
  id TEXT PRIMARY KEY NOT NULL,
  customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  topic TEXT NOT NULL CHECK (topic IN ('articles', 'products')),
  status TEXT NOT NULL CHECK (status IN ('pending', 'confirmed', 'unsubscribed')),
  confirmation_token_hash TEXT UNIQUE,
  confirmation_expires_at TEXT,
  unsubscribe_token_hash TEXT NOT NULL UNIQUE,
  UNIQUE (customer_id, topic)
) STRICT;

CREATE TABLE newsletter_consent_events (
  id TEXT PRIMARY KEY NOT NULL,
  subscription_id TEXT NOT NULL REFERENCES newsletter_subscriptions(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (event_type IN ('signup', 'confirmation', 'withdrawal')),
  occurred_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  source TEXT NOT NULL,
  consent_text_version TEXT NOT NULL
) STRICT;

CREATE TABLE voting_periods (
  id TEXT PRIMARY KEY NOT NULL,
  opens_at TEXT NOT NULL,
  closes_at TEXT NOT NULL,
  finalised_at TEXT,
  CHECK (opens_at < closes_at)
) STRICT;

CREATE TABLE period_causes (
  id TEXT PRIMARY KEY NOT NULL,
  period_id TEXT NOT NULL REFERENCES voting_periods(id),
  charity_name TEXT NOT NULL,
  cause_title TEXT NOT NULL,
  website TEXT,
  final_vote_weight INTEGER CHECK (final_vote_weight >= 0),
  final_allocation TEXT CHECK (final_allocation GLOB '[0-9]*.[0-9][0-9]' AND length(final_allocation) BETWEEN 4 AND 15 AND substr(final_allocation, 1, length(final_allocation) - 3) NOT GLOB '*[^0-9]*'),
  currency TEXT NOT NULL CHECK (currency GLOB '[A-Z][A-Z][A-Z]'),
  UNIQUE (period_id, id)
) STRICT;

CREATE TABLE vote_codes (
  id TEXT PRIMARY KEY NOT NULL,
  period_id TEXT NOT NULL REFERENCES voting_periods(id),
  source TEXT NOT NULL CHECK (source IN ('purchase', 'signup')),
  order_id TEXT REFERENCES orders(id),
  customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
  token_hash TEXT NOT NULL UNIQUE,
  weight INTEGER NOT NULL CHECK (weight > 0),
  issued_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  redeemed_at TEXT,
  selected_period_cause_id TEXT,
  revoked_at TEXT,
  CHECK ((source = 'purchase') = (order_id IS NOT NULL)),
  CHECK ((redeemed_at IS NULL) = (selected_period_cause_id IS NULL)),
  FOREIGN KEY (period_id, selected_period_cause_id) REFERENCES period_causes(period_id, id)
) STRICT;

CREATE TABLE conservation_donations (
  id TEXT PRIMARY KEY NOT NULL,
  period_cause_id TEXT NOT NULL REFERENCES period_causes(id),
  amount TEXT NOT NULL CHECK (amount GLOB '[0-9]*.[0-9][0-9]' AND length(amount) BETWEEN 4 AND 15 AND substr(amount, 1, length(amount) - 3) NOT GLOB '*[^0-9]*'),
  currency TEXT NOT NULL CHECK (currency GLOB '[A-Z][A-Z][A-Z]'),
  paid_at TEXT NOT NULL,
  payment_reference TEXT NOT NULL,
  receipt_r2_key TEXT
) STRICT;

CREATE TABLE digital_files (
  id TEXT PRIMARY KEY NOT NULL,
  sku TEXT NOT NULL REFERENCES product_variants(sku),
  filename TEXT NOT NULL,
  version INTEGER NOT NULL CHECK (version > 0),
  r2_object_key TEXT NOT NULL UNIQUE,
  UNIQUE (sku, filename, version)
) STRICT;

CREATE TABLE download_grants (
  id TEXT PRIMARY KEY NOT NULL,
  order_item_id TEXT NOT NULL REFERENCES order_items(id),
  digital_file_id TEXT NOT NULL REFERENCES digital_files(id),
  token_hash TEXT NOT NULL UNIQUE,
  issued_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at TEXT,
  revoked_at TEXT,
  last_accessed_at TEXT,
  UNIQUE (order_item_id, digital_file_id)
) STRICT;

CREATE TABLE marine_animals (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  species TEXT NOT NULL,
  tracking_provider TEXT NOT NULL,
  external_tracking_id TEXT NOT NULL,
  tracking_status TEXT NOT NULL,
  last_observed_at TEXT,
  UNIQUE (tracking_provider, external_tracking_id)
) STRICT;

CREATE TABLE animal_tracking_codes (
  id TEXT PRIMARY KEY NOT NULL,
  order_item_id TEXT NOT NULL REFERENCES order_items(id),
  unit_number INTEGER NOT NULL CHECK (unit_number > 0),
  animal_id TEXT REFERENCES marine_animals(id),
  token_hash TEXT NOT NULL UNIQUE,
  issued_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  activated_at TEXT,
  expires_at TEXT,
  revoked_at TEXT,
  purge_after TEXT,
  UNIQUE (order_item_id, unit_number)
) STRICT;

CREATE TABLE service_requests (
  id TEXT PRIMARY KEY NOT NULL,
  order_id TEXT REFERENCES orders(id),
  requester_email TEXT,
  type TEXT NOT NULL,
  status TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  resolved_at TEXT,
  resolution TEXT
) STRICT;

CREATE UNIQUE INDEX one_purchase_vote ON vote_codes(order_id) WHERE source = 'purchase';

CREATE UNIQUE INDEX one_signup_vote ON vote_codes(customer_id) WHERE source = 'signup';

CREATE INDEX orders_by_customer_id ON orders(customer_id);

CREATE INDEX order_items_by_order_id ON order_items(order_id);

CREATE INDEX refunds_by_order_id ON refunds(order_id);

CREATE INDEX shipments_by_order_id ON shipments(order_id);

CREATE INDEX supplier_orders_by_order_id ON supplier_orders(order_id);

CREATE INDEX newsletter_consent_events_by_subscription_id ON newsletter_consent_events(subscription_id);

CREATE INDEX vote_codes_by_period_id ON vote_codes(period_id);

CREATE INDEX service_requests_by_order_id ON service_requests(order_id);
