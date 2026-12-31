-- Automatic post-job review requests when a claimed pro marks a lead as won.
-- Cron (hourly) sends after AUTO_REVIEW_REQUEST_HOURS (~3 days).
-- Default ON for claimed companies (opt_out = 0).
-- One row per lead_routings id enforces idempotency for (lead, company).

ALTER TABLE companies ADD COLUMN auto_review_request_opt_out INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS auto_review_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  -- Unique: at most one auto request per company↔lead routing.
  lead_routing_id INTEGER NOT NULL,
  lead_id INTEGER NOT NULL,
  company_slug TEXT NOT NULL,
  -- scheduled | sent | skipped | cancelled
  status TEXT NOT NULL DEFAULT 'scheduled',
  -- Why skipped/cancelled (company-opt-out, already-requested, already-reviewed,
  -- homeowner-hired-invite, not-won, no-email, checkin-opt-out, no-resend, …).
  skip_reason TEXT,
  -- Earliest time the hourly cron may send (UTC ISO / SQLite datetime).
  scheduled_for TEXT NOT NULL,
  sent_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (lead_routing_id)
);

CREATE INDEX IF NOT EXISTS idx_auto_review_requests_due
  ON auto_review_requests(status, scheduled_for);

CREATE INDEX IF NOT EXISTS idx_auto_review_requests_company
  ON auto_review_requests(company_slug, status);

CREATE INDEX IF NOT EXISTS idx_auto_review_requests_lead
  ON auto_review_requests(lead_id);

CREATE INDEX IF NOT EXISTS idx_companies_auto_review_opt_out
  ON companies(auto_review_request_opt_out);
