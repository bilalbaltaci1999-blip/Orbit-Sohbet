-- Migration 014: Server Security Controls, Community Channels & Server Stickers

ALTER TABLE servers ADD COLUMN invites_paused INTEGER NOT NULL DEFAULT 0;
ALTER TABLE servers ADD COLUMN raid_protection INTEGER NOT NULL DEFAULT 0;
ALTER TABLE servers ADD COLUMN require_verified_email INTEGER NOT NULL DEFAULT 0;
ALTER TABLE servers ADD COLUMN rules_channel_id TEXT;
ALTER TABLE servers ADD COLUMN updates_channel_id TEXT;

CREATE TABLE IF NOT EXISTS server_stickers (
  id TEXT PRIMARY KEY,
  server_id TEXT NOT NULL REFERENCES servers(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  tags TEXT NOT NULL DEFAULT '✨',
  url TEXT NOT NULL,
  created_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(server_id, name)
);

CREATE INDEX IF NOT EXISTS idx_server_stickers_server ON server_stickers(server_id);
