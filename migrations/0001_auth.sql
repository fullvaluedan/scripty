-- Auth.js (@auth/d1-adapter) tables, extended with the app's own user columns.
-- Column names for the auth columns are fixed by the adapter — do not rename them.

CREATE TABLE IF NOT EXISTS users (
  id                 TEXT NOT NULL PRIMARY KEY,
  name               TEXT DEFAULT NULL,
  email              TEXT DEFAULT NULL,
  emailVerified      DATETIME DEFAULT NULL,
  image              TEXT DEFAULT NULL,
  stripe_customer_id TEXT DEFAULT NULL,
  created_at         TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users (email);
CREATE INDEX IF NOT EXISTS idx_users_stripe_customer ON users (stripe_customer_id);

CREATE TABLE IF NOT EXISTS accounts (
  id                  TEXT NOT NULL PRIMARY KEY,
  userId              TEXT NOT NULL,
  type                TEXT NOT NULL,
  provider            TEXT NOT NULL,
  providerAccountId   TEXT NOT NULL,
  refresh_token       TEXT DEFAULT NULL,
  access_token        TEXT DEFAULT NULL,
  expires_at          NUMBER DEFAULT NULL,
  token_type          TEXT DEFAULT NULL,
  scope               TEXT DEFAULT NULL,
  id_token            TEXT DEFAULT NULL,
  session_state       TEXT DEFAULT NULL,
  oauth_token_secret  TEXT DEFAULT NULL,
  oauth_token         TEXT DEFAULT NULL
);
CREATE INDEX IF NOT EXISTS idx_accounts_user ON accounts (userId);

CREATE TABLE IF NOT EXISTS sessions (
  id           TEXT NOT NULL,
  sessionToken TEXT NOT NULL PRIMARY KEY,
  userId       TEXT NOT NULL,
  expires      DATETIME NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions (userId);

CREATE TABLE IF NOT EXISTS verification_tokens (
  identifier TEXT NOT NULL,
  token      TEXT NOT NULL PRIMARY KEY,
  expires    DATETIME NOT NULL
);
