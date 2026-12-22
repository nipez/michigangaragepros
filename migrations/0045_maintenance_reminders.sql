-- Homeowner seasonal garage-door maintenance reminders (spring + fall).
-- Double opt-in via confirm_token; one-click unsubscribe via unsub_token.
-- maintenance_reminder_sends PRIMARY KEY enforces one email per season.

CREATE TABLE IF NOT EXISTS maintenance_reminder_subscribers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  -- Stored lowercase/trimmed for uniqueness + delivery.
  email TEXT NOT NULL,
  -- Optional location for quote prefills (city slug and/or 5-digit ZIP).
  city_slug TEXT,
  zip TEXT,
  -- pending | confirmed | unsubscribed
  status TEXT NOT NULL DEFAULT 'pending',
  -- Opaque confirm token (cleared after confirm). Expires via confirm_expires_at.
  confirm_token TEXT,
  confirm_expires_at TEXT,
  confirmed_at TEXT,
  -- Stable one-click unsubscribe token (survives confirm).
  unsub_token TEXT NOT NULL,
  unsubscribed_at TEXT,
  -- Funnel surface where they signed up (blog, cost, diagnose, quote, other).
  source_page TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_reminder_subscribers_email
  ON maintenance_reminder_subscribers(email);

CREATE UNIQUE INDEX IF NOT EXISTS idx_reminder_subscribers_confirm
  ON maintenance_reminder_subscribers(confirm_token)
  WHERE confirm_token IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_reminder_subscribers_unsub
  ON maintenance_reminder_subscribers(unsub_token);

CREATE INDEX IF NOT EXISTS idx_reminder_subscribers_status
  ON maintenance_reminder_subscribers(status);

-- One row per subscriber per season_key (e.g. 2026-fall, 2026-spring).
CREATE TABLE IF NOT EXISTS maintenance_reminder_sends (
  subscriber_id INTEGER NOT NULL,
  season_key TEXT NOT NULL,
  sent_at TEXT NOT NULL DEFAULT (datetime('now')),
  -- 1 when Resend accepted; 0 when claimed but send failed.
  emailed INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (subscriber_id, season_key)
);

CREATE INDEX IF NOT EXISTS idx_reminder_sends_sent_at
  ON maintenance_reminder_sends(sent_at);

CREATE INDEX IF NOT EXISTS idx_reminder_sends_season
  ON maintenance_reminder_sends(season_key);

-- Signup abuse protection (hashed IP + email).
CREATE TABLE IF NOT EXISTS maintenance_reminder_signup_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email_hash TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_reminder_signup_ip
  ON maintenance_reminder_signup_attempts(ip_hash, created_at);

CREATE INDEX IF NOT EXISTS idx_reminder_signup_email
  ON maintenance_reminder_signup_attempts(email_hash, created_at);
