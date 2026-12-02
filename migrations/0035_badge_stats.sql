-- Embeddable review-badge counters (privacy-light, no PII).
-- One row per company per UTC day. Impressions = badge SVG loads;
-- clicks = referral redirects through /api/badge/<slug>/go/.

CREATE TABLE IF NOT EXISTS badge_stats_daily (
  company_slug TEXT NOT NULL,
  day TEXT NOT NULL,
  impressions INTEGER NOT NULL DEFAULT 0,
  clicks INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (company_slug, day)
);

CREATE INDEX IF NOT EXISTS idx_badge_stats_daily_day
  ON badge_stats_daily(day);
