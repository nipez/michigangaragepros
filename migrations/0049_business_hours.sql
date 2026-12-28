-- Structured weekly business hours + 24/7 emergency flag for claimed companies.
-- Powers honest "Open now" / "Closes at…" / "Opens at…" (America/Detroit) and
-- LocalBusiness openingHoursSpecification. Defaults keep every existing row
-- without a schedule (NULL) and emergency_24_7=0 — never invent open/closed.
-- Claimed manage pages edit live (token auth + rate limits); public badges
-- hydrate from a short-TTL API so city HTML stays edge-cacheable.

ALTER TABLE companies ADD COLUMN hours_schedule_json TEXT;
ALTER TABLE companies ADD COLUMN emergency_24_7 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE companies ADD COLUMN hours_schedule_updated_at TEXT;

CREATE INDEX IF NOT EXISTS idx_companies_hours_schedule_updated
  ON companies(hours_schedule_updated_at);

CREATE INDEX IF NOT EXISTS idx_companies_emergency_24_7
  ON companies(emergency_24_7);

-- Rate-limit / audit log for manage-page hours saves (per company + per IP).
CREATE TABLE IF NOT EXISTS hours_schedule_edit_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_slug TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  changed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_hours_schedule_edit_slug_created
  ON hours_schedule_edit_attempts(company_slug, created_at);

CREATE INDEX IF NOT EXISTS idx_hours_schedule_edit_ip_created
  ON hours_schedule_edit_attempts(ip_hash, created_at);

-- Privacy-light daily counters for client-side Open now / 24/7 list filters.
CREATE TABLE IF NOT EXISTS hours_filter_funnel_daily (
  day TEXT NOT NULL PRIMARY KEY,
  open_now_clicks INTEGER NOT NULL DEFAULT 0,
  emergency_24_7_clicks INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_hours_filter_funnel_daily_day
  ON hours_filter_funnel_daily(day);
