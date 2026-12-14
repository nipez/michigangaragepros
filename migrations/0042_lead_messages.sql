-- Homeowner ↔ pro message threads on quote requests.
-- One thread per (lead, company) pair; many messages per thread.
-- Email notify throttle stamps live on the thread row (soft-fail Resend).

CREATE TABLE IF NOT EXISTS lead_message_threads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  lead_id INTEGER NOT NULL,
  routing_id INTEGER NOT NULL,
  company_slug TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  message_count INTEGER NOT NULL DEFAULT 0,
  last_message_at TEXT,
  last_sender TEXT,
  -- Throttle: at most one email per side per short window.
  last_homeowner_notified_at TEXT,
  last_company_notified_at TEXT,
  FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE,
  FOREIGN KEY (routing_id) REFERENCES lead_routings(id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_lead_message_threads_lead_company
  ON lead_message_threads(lead_id, company_slug);

CREATE INDEX IF NOT EXISTS idx_lead_message_threads_company
  ON lead_message_threads(company_slug, updated_at);

CREATE INDEX IF NOT EXISTS idx_lead_message_threads_lead
  ON lead_message_threads(lead_id);

CREATE INDEX IF NOT EXISTS idx_lead_message_threads_created
  ON lead_message_threads(created_at);

CREATE TABLE IF NOT EXISTS lead_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  thread_id INTEGER NOT NULL,
  lead_id INTEGER NOT NULL,
  company_slug TEXT NOT NULL,
  -- homeowner | company
  sender TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (thread_id) REFERENCES lead_message_threads(id) ON DELETE CASCADE,
  FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_lead_messages_thread
  ON lead_messages(thread_id, created_at);

CREATE INDEX IF NOT EXISTS idx_lead_messages_lead
  ON lead_messages(lead_id, created_at);

CREATE INDEX IF NOT EXISTS idx_lead_messages_company
  ON lead_messages(company_slug, created_at);

-- Rate-limit log for message writes (homeowner + company).
CREATE TABLE IF NOT EXISTS lead_message_write_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  -- lead:<id> or company:<slug>
  actor_key TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_lead_message_write_actor
  ON lead_message_write_attempts(actor_key, created_at);

CREATE INDEX IF NOT EXISTS idx_lead_message_write_ip
  ON lead_message_write_attempts(ip_hash, created_at);
