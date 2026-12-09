-- Claimed-company specials & offers (admin-moderated).
-- company_offers: owner-authored promotions awaiting / after review.
-- offer_stats_daily: privacy-light offer views + quote clicks per company/day.
-- leads.offer_id / offer_title: which approved offer was shown at quote time.

CREATE TABLE IF NOT EXISTS company_offers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_slug TEXT NOT NULL,
  title TEXT NOT NULL,
  details TEXT,
  fine_print TEXT,
  -- Inclusive UTC end date (YYYY-MM-DD). Public after that day (filter by date).
  ends_on TEXT NOT NULL,
  -- pending | approved | rejected | ended
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  reviewed_at TEXT,
  review_notes TEXT,
  ended_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_company_offers_slug
  ON company_offers(company_slug);

CREATE INDEX IF NOT EXISTS idx_company_offers_status
  ON company_offers(status);

CREATE INDEX IF NOT EXISTS idx_company_offers_created_at
  ON company_offers(created_at);

CREATE INDEX IF NOT EXISTS idx_company_offers_public
  ON company_offers(company_slug, status, ends_on);

CREATE TABLE IF NOT EXISTS offer_stats_daily (
  company_slug TEXT NOT NULL,
  day TEXT NOT NULL,
  offer_views INTEGER NOT NULL DEFAULT 0,
  quote_clicks INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (company_slug, day)
);

CREATE INDEX IF NOT EXISTS idx_offer_stats_daily_day
  ON offer_stats_daily(day);

-- Rate-limit log for manage-page offer writes (create / edit / end).
CREATE TABLE IF NOT EXISTS company_offer_write_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_slug TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_company_offer_write_attempts_slug
  ON company_offer_write_attempts(company_slug, created_at);

CREATE INDEX IF NOT EXISTS idx_company_offer_write_attempts_ip
  ON company_offer_write_attempts(ip_hash, created_at);

ALTER TABLE leads ADD COLUMN offer_id INTEGER;
ALTER TABLE leads ADD COLUMN offer_title TEXT;
