ALTER TABLE orders ADD COLUMN shipping_phone TEXT;
ALTER TABLE order_items ADD COLUMN supplier_variant_id TEXT;
ALTER TABLE shipments ADD COLUMN tracking_url TEXT;
ALTER TABLE shipments ADD COLUMN dispatch_email_started_at INTEGER;
ALTER TABLE shipments ADD COLUMN dispatch_email_sent_at INTEGER;

CREATE TABLE cj_fulfilment (
  supplier_order_id TEXT PRIMARY KEY NOT NULL REFERENCES supplier_orders(id),
  lease_until INTEGER NOT NULL DEFAULT 0,
  checked_at INTEGER NOT NULL DEFAULT 0,
  payment_parent_id TEXT,
  payment_quote_id TEXT,
  reserved_cents INTEGER CHECK (reserved_cents > 0),
  reserved_day TEXT,
  observed_paid_day TEXT,
  issue TEXT
) STRICT;

CREATE TABLE cj_api_session (
  id INTEGER PRIMARY KEY CHECK (id=1),
  encrypted_tokens TEXT NOT NULL
) STRICT;
