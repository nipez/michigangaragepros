-- Homeowner opener error-code lookup funnel counters (privacy-light, no PII).
-- Tracks /opener-error-codes/ views → code lookups → quote CTA clicks.
-- Lead submits are counted via quote_funnel_daily with source_page = 'error-codes'.

CREATE TABLE IF NOT EXISTS error_codes_funnel_daily (
  day TEXT NOT NULL PRIMARY KEY,
  views INTEGER NOT NULL DEFAULT 0,
  lookups INTEGER NOT NULL DEFAULT 0,
  ctas INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_error_codes_funnel_daily_day
  ON error_codes_funnel_daily(day);
