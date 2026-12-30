-- Homeowner "Repair or replace?" decision-helper funnel (privacy-light, no PII).
-- Tracks /repair-or-replace/ starts → completed results → quote CTA clicks.

CREATE TABLE IF NOT EXISTS repair_replace_funnel_daily (
  day TEXT NOT NULL PRIMARY KEY,
  starts INTEGER NOT NULL DEFAULT 0,
  completes INTEGER NOT NULL DEFAULT 0,
  ctas INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_repair_replace_funnel_daily_day
  ON repair_replace_funnel_daily(day);
