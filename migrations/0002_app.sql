-- Application tables: billing, quotas, metering, style profiles, scripts.

CREATE TABLE IF NOT EXISTS subscriptions (
  user_id                TEXT NOT NULL PRIMARY KEY,
  stripe_subscription_id TEXT,
  tier                   TEXT NOT NULL DEFAULT 'free',
  status                 TEXT NOT NULL DEFAULT 'active',
  current_period_end     TEXT,
  updated_at             TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_subscriptions_stripe_id ON subscriptions (stripe_subscription_id);

CREATE TABLE IF NOT EXISTS token_quotas (
  user_id           TEXT NOT NULL PRIMARY KEY,
  tier              TEXT NOT NULL DEFAULT 'free',
  monthly_allowance INTEGER NOT NULL DEFAULT 10000,
  used_this_period  INTEGER NOT NULL DEFAULT 0,
  period_start      TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  period_end        TEXT
);

CREATE TABLE IF NOT EXISTS token_ledger (
  id                TEXT NOT NULL PRIMARY KEY,
  user_id           TEXT NOT NULL,
  request_id        TEXT NOT NULL,
  purpose           TEXT NOT NULL DEFAULT 'generate',
  model             TEXT,
  prompt_tokens     INTEGER NOT NULL DEFAULT 0,
  completion_tokens INTEGER NOT NULL DEFAULT 0,
  created_at        TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_ledger_user_created ON token_ledger (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ledger_request ON token_ledger (request_id);

CREATE TABLE IF NOT EXISTS style_profiles (
  user_id           TEXT NOT NULL PRIMARY KEY,
  voice_profile_json TEXT NOT NULL,
  exemplars_json     TEXT NOT NULL,
  source_count       INTEGER NOT NULL DEFAULT 0,
  updated_at         TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS scripts (
  id                 TEXT NOT NULL PRIMARY KEY,
  user_id            TEXT NOT NULL,
  title              TEXT NOT NULL,
  format             TEXT NOT NULL CHECK (format IN ('long', 'shorts')),
  brief_json         TEXT NOT NULL,
  content            TEXT NOT NULL DEFAULT '',
  verification_json  TEXT,
  passed             INTEGER NOT NULL DEFAULT 0,
  rounds             INTEGER NOT NULL DEFAULT 0,
  token_cost         INTEGER NOT NULL DEFAULT 0,
  status             TEXT NOT NULL DEFAULT 'complete',
  created_at         TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_scripts_user_created ON scripts (user_id, created_at DESC);
