-- Rate-limit / audit log for homeowner request-link recovery.
-- Homeowners recover existing (or newly issued) tracking_token links by email.
-- This table records attempts so IP + email limits can block spam/scrape abuse
-- and admin metrics can count recoveries / emails sent.
CREATE TABLE IF NOT EXISTS request_link_recover_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email_hash TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  matched INTEGER NOT NULL DEFAULT 0,
  emailed INTEGER NOT NULL DEFAULT 0,
  request_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_request_recover_ip_created
  ON request_link_recover_attempts(ip_hash, created_at);

CREATE INDEX IF NOT EXISTS idx_request_recover_email_created
  ON request_link_recover_attempts(email_hash, created_at);

CREATE INDEX IF NOT EXISTS idx_request_recover_created
  ON request_link_recover_attempts(created_at);
