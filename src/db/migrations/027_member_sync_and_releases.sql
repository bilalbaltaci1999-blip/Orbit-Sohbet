ALTER TABLE users ADD COLUMN sync_email_hash TEXT;
CREATE INDEX IF NOT EXISTS idx_users_sync_email_hash ON users(sync_email_hash);

CREATE TABLE IF NOT EXISTS platform_releases (
  id TEXT PRIMARY KEY,
  version TEXT NOT NULL,
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  highlights_json TEXT NOT NULL DEFAULT '[]',
  is_active INTEGER NOT NULL DEFAULT 1,
  published_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_platform_releases_created ON platform_releases(created_at DESC);
