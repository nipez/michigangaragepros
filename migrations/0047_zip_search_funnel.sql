-- Homeowner ZIP/city finder funnel counters (privacy-light, no PII).
-- Tracks /pros/?q= searches → results/no-match → quote CTA clicks.
-- Lead submits are counted via quote_funnel_daily with source_page = 'zip'.

CREATE TABLE IF NOT EXISTS zip_search_funnel_daily (
  day TEXT NOT NULL PRIMARY KEY,
  searches INTEGER NOT NULL DEFAULT 0,
  results INTEGER NOT NULL DEFAULT 0,
  no_match INTEGER NOT NULL DEFAULT 0,
  ctas INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_zip_search_funnel_daily_day
  ON zip_search_funnel_daily(day);
