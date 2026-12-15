-- Cached per-company responsiveness summary for public badges, listing cards,
-- routing tiebreak, and admin metrics. Avoids heavy per-request lead joins.
-- Recomputed hourly (and on demand) from lead_routings + quote/message stamps.
-- Additive and safe: empty until the first refresh run.

CREATE TABLE IF NOT EXISTS company_responsiveness_summary (
  company_slug TEXT PRIMARY KEY,
  window_days INTEGER NOT NULL DEFAULT 90,
  sample_size INTEGER NOT NULL DEFAULT 0,
  responded_count INTEGER NOT NULL DEFAULT 0,
  median_hours_to_response REAL,
  response_rate REAL NOT NULL DEFAULT 0,
  qualifies_for_public INTEGER NOT NULL DEFAULT 0,
  public_label TEXT,
  public_rate_label TEXT,
  computed_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_company_responsiveness_summary_qualifies
  ON company_responsiveness_summary(qualifies_for_public);

CREATE INDEX IF NOT EXISTS idx_company_responsiveness_summary_computed
  ON company_responsiveness_summary(computed_at);
