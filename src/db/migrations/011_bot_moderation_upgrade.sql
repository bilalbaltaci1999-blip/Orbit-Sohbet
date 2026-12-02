-- Migration 011: Official Orbit Bot, Advanced Bot Management, Channel Locks/Slowmode, Warnings & Audit Upgrades

UPDATE profiles
SET display_name = 'Orbit Bot',
    custom_status = '/help · Resmî Asistan',
    bio = 'Orbit platformunun resmî doğrulanmış topluluk, moderasyon ve yardımcı asistan botu. Komutlar için /help yazın.',
    updated_at = datetime('now')
WHERE user_id = 'bot-orbit-official';

ALTER TABLE server_bots ADD COLUMN allowed_channel_ids_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE server_bots ADD COLUMN bot_permissions_json TEXT NOT NULL DEFAULT '["SEND_MESSAGES","DELETE_MESSAGES","MUTE_MEMBERS","KICK_MEMBERS","BAN_MEMBERS","MANAGE_CHANNELS","MANAGE_MEMBERS"]';
ALTER TABLE server_bots ADD COLUMN command_permissions_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE server_bots ADD COLUMN disabled_commands_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE server_bots ADD COLUMN leave_enabled INTEGER NOT NULL DEFAULT 0;
ALTER TABLE server_bots ADD COLUMN leave_channel_id TEXT;
ALTER TABLE server_bots ADD COLUMN leave_message TEXT NOT NULL DEFAULT '{user} sunucudan ayrıldı. Görüşmek üzere!';
ALTER TABLE server_bots ADD COLUMN auto_role_id TEXT;
ALTER TABLE server_bots ADD COLUMN mod_log_channel_id TEXT;
ALTER TABLE server_bots ADD COLUMN automod_enabled INTEGER NOT NULL DEFAULT 0;
ALTER TABLE server_bots ADD COLUMN spam_protection INTEGER NOT NULL DEFAULT 1;
ALTER TABLE server_bots ADD COLUMN link_filter_enabled INTEGER NOT NULL DEFAULT 0;
ALTER TABLE server_bots ADD COLUMN invite_filter_enabled INTEGER NOT NULL DEFAULT 0;
ALTER TABLE server_bots ADD COLUMN blocked_words TEXT NOT NULL DEFAULT '';
ALTER TABLE server_bots ADD COLUMN warn_threshold INTEGER NOT NULL DEFAULT 3;
ALTER TABLE server_bots ADD COLUMN warn_action TEXT NOT NULL DEFAULT 'timeout';
ALTER TABLE server_bots ADD COLUMN notify_on_mod INTEGER NOT NULL DEFAULT 1;
ALTER TABLE server_bots ADD COLUMN notify_on_join_leave INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS bot_activity_logs (
  id TEXT PRIMARY KEY,
  server_id TEXT NOT NULL REFERENCES servers(id) ON DELETE CASCADE,
  bot_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  actor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL,
  channel_id TEXT,
  command_name TEXT,
  details TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'success',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_bot_activity_logs_server ON bot_activity_logs(server_id, created_at DESC);

CREATE TABLE IF NOT EXISTS member_warnings (
  id TEXT PRIMARY KEY,
  server_id TEXT NOT NULL REFERENCES servers(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  moderator_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason TEXT NOT NULL DEFAULT '',
  revoked_at TEXT,
  revoked_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_member_warnings_lookup ON member_warnings(server_id, user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS voice_music_queue (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL,
  server_id TEXT,
  requested_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  source_url TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_voice_music_room ON voice_music_queue(room_id, created_at ASC);

ALTER TABLE channels ADD COLUMN is_locked INTEGER NOT NULL DEFAULT 0;
ALTER TABLE channels ADD COLUMN slowmode_seconds INTEGER NOT NULL DEFAULT 0;

ALTER TABLE server_members ADD COLUMN muted_at TEXT;
ALTER TABLE server_members ADD COLUMN mute_reason TEXT NOT NULL DEFAULT '';
ALTER TABLE server_members ADD COLUMN mute_scope TEXT NOT NULL DEFAULT 'all';

ALTER TABLE moderation_logs ADD COLUMN channel_id TEXT;
ALTER TABLE moderation_logs ADD COLUMN outcome TEXT NOT NULL DEFAULT 'success';
