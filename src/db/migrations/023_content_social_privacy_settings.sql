ALTER TABLE user_settings ADD COLUMN sensitive_media_filter TEXT NOT NULL DEFAULT 'blur';
ALTER TABLE user_settings ADD COLUMN link_previews_enabled INTEGER NOT NULL DEFAULT 1;
ALTER TABLE user_settings ADD COLUMN message_requests_enabled INTEGER NOT NULL DEFAULT 1;
ALTER TABLE user_settings ADD COLUMN analytics_opt_in INTEGER NOT NULL DEFAULT 1;
ALTER TABLE user_settings ADD COLUMN personalize_experience INTEGER NOT NULL DEFAULT 1;
