CREATE TABLE order_confirmation_attempts (
  order_id TEXT NOT NULL REFERENCES orders(id),
  request_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('sending', 'failed', 'sent')),
  provider_id TEXT,
  delivery_status TEXT,
  created_at INTEGER NOT NULL,
  attempted_at INTEGER NOT NULL,
  PRIMARY KEY (order_id, request_id)
) STRICT;

CREATE INDEX order_confirmation_delivery
ON order_confirmation_attempts (status, attempted_at);

CREATE TABLE shop_alerts (
  kind TEXT NOT NULL,
  reference TEXT NOT NULL,
  first_seen INTEGER NOT NULL,
  last_seen INTEGER NOT NULL,
  resolved_at INTEGER,
  notified_at INTEGER,
  PRIMARY KEY (kind, reference)
) STRICT;
