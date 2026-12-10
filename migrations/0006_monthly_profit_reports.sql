CREATE TABLE monthly_profit_reports (
  month TEXT PRIMARY KEY NOT NULL,
  email_body TEXT NOT NULL,
  first_attempt_at INTEGER NOT NULL,
  provider_id TEXT
) STRICT;
