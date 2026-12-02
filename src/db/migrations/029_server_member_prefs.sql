-- Migration 029: Per-server member menu toggle preferences

ALTER TABLE server_notification_prefs ADD COLUMN show_all_channels INTEGER NOT NULL DEFAULT 1;
ALTER TABLE server_notification_prefs ADD COLUMN hide_muted_channels INTEGER NOT NULL DEFAULT 0;
ALTER TABLE server_notification_prefs ADD COLUMN allow_server_dms INTEGER NOT NULL DEFAULT 1;
ALTER TABLE server_notification_prefs ADD COLUMN allow_message_requests INTEGER NOT NULL DEFAULT 1;
