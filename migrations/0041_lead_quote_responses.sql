-- Pro quote responses on homeowner leads.
-- One response per company per lead (UNIQUE lead_id + company_slug).
-- Editable until the homeowner hires / still-needs-help / closes.
-- Declines set company_status=lost and count as first_acted_at (stops unanswered
-- fallback for that company; may trigger a re-route when no quotes remain).

CREATE TABLE IF NOT EXISTS lead_quote_responses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  lead_id INTEGER NOT NULL,
  routing_id INTEGER NOT NULL,
  company_slug TEXT NOT NULL,
  -- quote | decline
  kind TEXT NOT NULL DEFAULT 'quote',
  message TEXT NOT NULL DEFAULT '',
  -- single | range | inspect | NULL (decline / unset)
  estimate_kind TEXT,
  estimate_amount REAL,
  estimate_low REAL,
  estimate_high REAL,
  -- today | this_week | date | NULL
  availability_kind TEXT,
  availability_date TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  homeowner_notified_at TEXT,
  -- Set when the homeowner picks this company via Choose this pro.
  chosen_at TEXT,
  FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE,
  FOREIGN KEY (routing_id) REFERENCES lead_routings(id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_lead_quote_responses_lead_company
  ON lead_quote_responses(lead_id, company_slug);

CREATE INDEX IF NOT EXISTS idx_lead_quote_responses_lead_id
  ON lead_quote_responses(lead_id);

CREATE INDEX IF NOT EXISTS idx_lead_quote_responses_company
  ON lead_quote_responses(company_slug, created_at);

CREATE INDEX IF NOT EXISTS idx_lead_quote_responses_created
  ON lead_quote_responses(created_at);

-- Rate-limit log for manage-page quote response writes.
CREATE TABLE IF NOT EXISTS lead_quote_response_write_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_slug TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_lead_quote_response_write_slug
  ON lead_quote_response_write_attempts(company_slug, created_at);

CREATE INDEX IF NOT EXISTS idx_lead_quote_response_write_ip
  ON lead_quote_response_write_attempts(ip_hash, created_at);
