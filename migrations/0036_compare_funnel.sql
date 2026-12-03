-- Homeowner "Compare pros" shortlist funnel + lead shortlist storage.
-- Tracks adds → compare page views → quote submits (privacy-light, no PII).

CREATE TABLE IF NOT EXISTS compare_funnel_daily (
  day TEXT NOT NULL PRIMARY KEY,
  adds INTEGER NOT NULL DEFAULT 0,
  views INTEGER NOT NULL DEFAULT 0,
  submits INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_compare_funnel_daily_day
  ON compare_funnel_daily(day);

-- JSON array of up to 3 company slugs the homeowner shortlisted on /compare/.
ALTER TABLE leads ADD COLUMN compare_slugs TEXT;
