CREATE TABLE IF NOT EXISTS inquiry_email_settings (
  id INTEGER PRIMARY KEY CHECK(id=1),
  required INTEGER NOT NULL CHECK(required IN (0,1))
);
