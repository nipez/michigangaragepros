-- Homeowner request tracker: unguessable token per lead for /request/<token>/.
-- Optional view timestamp for admin metrics. Existing leads keep NULL token
-- until (re)issued; new leads always get a token at insert time.

ALTER TABLE leads ADD COLUMN tracking_token TEXT;
ALTER TABLE leads ADD COLUMN tracker_last_viewed_at TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_leads_tracking_token
  ON leads(tracking_token)
  WHERE tracking_token IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_leads_tracker_viewed
  ON leads(tracker_last_viewed_at);
