-- Instant self-serve claim verification (email OTP).
-- Tracks verification method on claims, stores hashed one-time codes,
-- rate-limits send attempts, and extends claim funnel daily counters.

ALTER TABLE claim_requests
  ADD COLUMN verification_method TEXT;

CREATE TABLE IF NOT EXISTS claim_verify_codes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  claim_id INTEGER NOT NULL,
  company_slug TEXT,
  method TEXT NOT NULL,
  target_email_hash TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  ip_hash TEXT
);

CREATE INDEX IF NOT EXISTS idx_claim_verify_codes_claim
  ON claim_verify_codes(claim_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_claim_verify_codes_slug
  ON claim_verify_codes(company_slug, created_at DESC);

CREATE TABLE IF NOT EXISTS claim_verify_send_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  claim_id INTEGER,
  company_slug TEXT,
  email_hash TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_claim_verify_send_ip
  ON claim_verify_send_attempts(ip_hash, created_at);

CREATE INDEX IF NOT EXISTS idx_claim_verify_send_slug
  ON claim_verify_send_attempts(company_slug, created_at);

CREATE INDEX IF NOT EXISTS idx_claim_verify_send_email
  ON claim_verify_send_attempts(email_hash, created_at);

ALTER TABLE claim_funnel_daily
  ADD COLUMN verify_code_sent INTEGER NOT NULL DEFAULT 0;

ALTER TABLE claim_funnel_daily
  ADD COLUMN verify_code_verified INTEGER NOT NULL DEFAULT 0;

ALTER TABLE claim_funnel_daily
  ADD COLUMN verify_manual_fallback INTEGER NOT NULL DEFAULT 0;
