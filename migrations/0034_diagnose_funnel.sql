-- Homeowner problem-diagnoser funnel counters (privacy-light, no PII).
-- Tracks /diagnose/ starts → completed results → quote CTA clicks.

CREATE TABLE IF NOT EXISTS diagnose_funnel_daily (
  day TEXT NOT NULL PRIMARY KEY,
  starts INTEGER NOT NULL DEFAULT 0,
  completes INTEGER NOT NULL DEFAULT 0,
  ctas INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_diagnose_funnel_daily_day
  ON diagnose_funnel_daily(day);
