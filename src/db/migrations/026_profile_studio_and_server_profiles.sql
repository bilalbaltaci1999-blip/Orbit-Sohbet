ALTER TABLE profiles ADD COLUMN display_name_style TEXT NOT NULL DEFAULT 'default';
ALTER TABLE profiles ADD COLUMN nameplate_style TEXT NOT NULL DEFAULT 'none';
ALTER TABLE profiles ADD COLUMN card_frame_style TEXT NOT NULL DEFAULT 'none';
ALTER TABLE profiles ADD COLUMN featured_server_id TEXT;

ALTER TABLE server_members ADD COLUMN server_pronouns TEXT NOT NULL DEFAULT '';
ALTER TABLE server_members ADD COLUMN server_bio TEXT NOT NULL DEFAULT '';
ALTER TABLE server_members ADD COLUMN server_avatar_frame TEXT NOT NULL DEFAULT 'inherit';
ALTER TABLE server_members ADD COLUMN server_profile_effect TEXT NOT NULL DEFAULT 'inherit';
ALTER TABLE server_members ADD COLUMN server_nameplate_style TEXT NOT NULL DEFAULT 'inherit';
ALTER TABLE server_members ADD COLUMN server_display_name_style TEXT NOT NULL DEFAULT 'inherit';
ALTER TABLE server_members ADD COLUMN server_card_frame_style TEXT NOT NULL DEFAULT 'inherit';
