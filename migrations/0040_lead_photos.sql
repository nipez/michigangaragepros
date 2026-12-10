-- Lead photo attachments (homeowner quote photos stored in R2 under leads/).
-- Additive: existing leads have zero rows. Photos are private — served only via
-- token-gated Worker URLs (manage / admin / tracker / per-photo access_token).

CREATE TABLE IF NOT EXISTS lead_photos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  lead_id INTEGER,
  object_key TEXT NOT NULL UNIQUE,
  content_type TEXT NOT NULL,
  byte_size INTEGER NOT NULL,
  width INTEGER,
  height INTEGER,
  -- Unguessable token for email / direct gated URLs (?t=…)
  access_token TEXT NOT NULL UNIQUE,
  -- Returned to the homeowner client before lead submit; used to attach.
  upload_token TEXT NOT NULL UNIQUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  attached_at TEXT,
  FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_lead_photos_lead_id
  ON lead_photos(lead_id);

CREATE INDEX IF NOT EXISTS idx_lead_photos_upload_token
  ON lead_photos(upload_token);

CREATE INDEX IF NOT EXISTS idx_lead_photos_created_at
  ON lead_photos(created_at);

-- Staging orphans (lead_id IS NULL) and retention cleanup use created_at.
CREATE INDEX IF NOT EXISTS idx_lead_photos_staging_created
  ON lead_photos(created_at)
  WHERE lead_id IS NULL;
