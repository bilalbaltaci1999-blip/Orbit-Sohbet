CREATE TABLE IF NOT EXISTS user_authorized_apps (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  app_key TEXT NOT NULL,
  app_name TEXT NOT NULL,
  app_type TEXT NOT NULL DEFAULT 'oauth_app',
  description TEXT NOT NULL DEFAULT '',
  scopes_json TEXT NOT NULL DEFAULT '[]',
  last_used_at TEXT,
  authorized_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(user_id, app_key)
);

CREATE INDEX IF NOT EXISTS idx_user_authorized_apps_user ON user_authorized_apps(user_id);
