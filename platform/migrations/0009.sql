CREATE TABLE IF NOT EXISTS mail_connections (
  provider TEXT PRIMARY KEY,
  sender TEXT,
  encrypted_key TEXT,
  test_fingerprint TEXT,
  test_at INTEGER,
  test_recipient TEXT,
  test_status TEXT
);
