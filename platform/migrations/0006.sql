CREATE TABLE IF NOT EXISTS inquiry_email_codes (
  challenge TEXT PRIMARY KEY,
  email_key TEXT NOT NULL UNIQUE,
  digest TEXT NOT NULL,
  expires INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  proof TEXT UNIQUE
);
CREATE INDEX IF NOT EXISTS inquiry_email_codes_expires ON inquiry_email_codes(expires);
