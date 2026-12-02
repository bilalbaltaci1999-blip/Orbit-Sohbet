ALTER TABLE profiles ADD COLUMN client_updated_at_ms INTEGER NOT NULL DEFAULT 0;
ALTER TABLE user_settings ADD COLUMN client_updated_at_ms INTEGER NOT NULL DEFAULT 0;
