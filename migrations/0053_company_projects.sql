-- Claimed-company recent projects gallery (admin-moderated).
-- company_projects: owner-authored job photos awaiting / after review.
-- company_project_write_attempts: rate-limit log for manage-page writes.

CREATE TABLE IF NOT EXISTS company_projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_slug TEXT NOT NULL,
  title TEXT NOT NULL,
  service TEXT NOT NULL,
  city_slug TEXT NOT NULL,
  city_name TEXT NOT NULL,
  description TEXT,
  -- Optional completed date (YYYY-MM-DD).
  completed_on TEXT,
  -- R2 object keys (private bucket; served via /api/media/...).
  -- At least one of before_key / after_key is required (enforced in app).
  before_key TEXT,
  after_key TEXT,
  -- Lower sort_order appears first on the public gallery.
  sort_order INTEGER NOT NULL DEFAULT 0,
  -- pending | approved | rejected
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  reviewed_at TEXT,
  review_notes TEXT
);

CREATE INDEX IF NOT EXISTS idx_company_projects_slug
  ON company_projects(company_slug);

CREATE INDEX IF NOT EXISTS idx_company_projects_status
  ON company_projects(status);

CREATE INDEX IF NOT EXISTS idx_company_projects_created_at
  ON company_projects(created_at);

CREATE INDEX IF NOT EXISTS idx_company_projects_public
  ON company_projects(company_slug, status, sort_order);

CREATE INDEX IF NOT EXISTS idx_company_projects_reviewed_at
  ON company_projects(reviewed_at);

CREATE TABLE IF NOT EXISTS company_project_write_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_slug TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_company_project_write_attempts_slug
  ON company_project_write_attempts(company_slug, created_at);

CREATE INDEX IF NOT EXISTS idx_company_project_write_attempts_ip
  ON company_project_write_attempts(ip_hash, created_at);
