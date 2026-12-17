-- Account display names and roles (system_admin vs staff). Additive and idempotent.
-- Existing admin accounts without a profile row are automatically treated as system_admin ("Dex")
-- until renamed, so existing logins continue working with zero manual data edits.
CREATE TABLE IF NOT EXISTS user_profiles (
  email TEXT PRIMARY KEY REFERENCES users(email) ON DELETE CASCADE,
  name TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'staff' CHECK(role IN ('system_admin', 'staff')),
  created_at INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS invitation_profiles (
  token TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'staff' CHECK(role IN ('system_admin', 'staff')),
  created_by TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL DEFAULT 0
);
