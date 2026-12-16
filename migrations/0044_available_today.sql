-- Same-day / emergency "Available today" for claimed companies.
-- Pros toggle capacity from /manage/<token>/; status auto-expires (default:
-- end of day America/Detroit, or a shorter pro-chosen window).
-- Safe defaults: every existing row stays inactive. Badge / routing only
-- consider claimed companies with available_today=1 and until > now.

ALTER TABLE companies ADD COLUMN available_today INTEGER NOT NULL DEFAULT 0;
ALTER TABLE companies ADD COLUMN available_today_until TEXT;
ALTER TABLE companies ADD COLUMN available_today_note TEXT;
ALTER TABLE companies ADD COLUMN available_today_after_hours INTEGER NOT NULL DEFAULT 0;
ALTER TABLE companies ADD COLUMN available_today_set_at TEXT;

CREATE INDEX IF NOT EXISTS idx_companies_available_today
  ON companies(available_today, available_today_until);

-- Lead-level stamp: at least one recipient was available-today when routed.
ALTER TABLE leads ADD COLUMN routed_available_today INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_leads_routed_available_today
  ON leads(routed_available_today, created_at);

-- Rate-limit / audit log for manage-page toggles (per company + per IP).
CREATE TABLE IF NOT EXISTS available_today_toggle_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_slug TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 0,
  changed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_available_today_toggle_slug_created
  ON available_today_toggle_attempts(company_slug, created_at);

CREATE INDEX IF NOT EXISTS idx_available_today_toggle_ip_created
  ON available_today_toggle_attempts(ip_hash, created_at);
