-- Homeowner cost-estimator funnel counters (privacy-light, no PII).
-- Tracks /garage-door-cost-estimator/ starts → computed estimates → quote CTA clicks.
-- Lead submits are counted via quote_funnel_daily with source_page = 'estimator'.

CREATE TABLE IF NOT EXISTS estimate_funnel_daily (
  day TEXT NOT NULL PRIMARY KEY,
  starts INTEGER NOT NULL DEFAULT 0,
  completes INTEGER NOT NULL DEFAULT 0,
  ctas INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_estimate_funnel_daily_day
  ON estimate_funnel_daily(day);
