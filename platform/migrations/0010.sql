CREATE TABLE IF NOT EXISTS bug_reports (
  id INTEGER PRIMARY KEY,
  reference TEXT NOT NULL UNIQUE,
  reporter TEXT NOT NULL,
  title TEXT NOT NULL,
  page TEXT NOT NULL,
  steps TEXT NOT NULL,
  expected TEXT NOT NULL,
  actual TEXT NOT NULL,
  attachment_name TEXT,
  payload_hash TEXT NOT NULL,
  attempt_at INTEGER,
  sent_at INTEGER
);
CREATE INDEX IF NOT EXISTS bug_reports_sent ON bug_reports(id) WHERE sent_at IS NOT NULL;

CREATE TABLE IF NOT EXISTS bug_report_updates (
  id INTEGER PRIMARY KEY,
  report_id INTEGER NOT NULL REFERENCES bug_reports(id),
  author TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('acknowledged', 'in_progress', 'resolved', 'submitted')),
  note TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS bug_report_updates_by_report ON bug_report_updates(report_id, id);
