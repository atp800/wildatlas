CREATE TABLE inkthreadable_order_artwork (
  order_item_id TEXT PRIMARY KEY NOT NULL REFERENCES order_items(id),
  designs TEXT NOT NULL CHECK (length(designs) BETWEEN 2 AND 500)
) STRICT;

CREATE TABLE inkthreadable_fulfilment (
  supplier_order_id TEXT PRIMARY KEY NOT NULL REFERENCES supplier_orders(id),
  lease_until INTEGER NOT NULL DEFAULT 0,
  checked_at INTEGER NOT NULL DEFAULT 0,
  attempted_at INTEGER,
  issue TEXT
) STRICT;
