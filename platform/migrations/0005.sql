CREATE TABLE IF NOT EXISTS mail_settings (
  id INTEGER PRIMARY KEY CHECK(id = 1),
  provider TEXT NOT NULL,
  recipient TEXT NOT NULL,
  since INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS mail_digests (
  day TEXT PRIMARY KEY,
  claimed INTEGER NOT NULL,
  sent INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS password_resets (
  email TEXT PRIMARY KEY REFERENCES users(email),
  token TEXT NOT NULL UNIQUE,
  expires INTEGER NOT NULL
);
CREATE TRIGGER IF NOT EXISTS revoke_after_password_change
AFTER UPDATE OF password ON users
WHEN NEW.password <> OLD.password
BEGIN
  DELETE FROM password_resets WHERE email = NEW.email;
  DELETE FROM sessions WHERE email = NEW.email;
END;
