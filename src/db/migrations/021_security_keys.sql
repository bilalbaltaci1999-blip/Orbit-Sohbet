-- Migration 021: Security keys and passkeys support
CREATE TABLE IF NOT EXISTS user_security_keys (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  key_type TEXT NOT NULL DEFAULT 'passkey',
  credential_id TEXT NOT NULL UNIQUE,
  public_key TEXT NOT NULL,
  transports_json TEXT NOT NULL DEFAULT '[]',
  last_used_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_user_security_keys_user ON user_security_keys(user_id);
