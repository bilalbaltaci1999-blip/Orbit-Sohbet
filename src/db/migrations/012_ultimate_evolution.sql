-- Migration 012: ORBIT Ultimate Platform Evolution (Collections, Quests, Custom Badges, Chat Themes, Synchronized Music, Events, Moments, Profile Visits)

-- 1. User Settings Extensions (Chat Appearance, Privacy, Animations, Pinned Friends)
ALTER TABLE user_settings ADD COLUMN chat_theme TEXT NOT NULL DEFAULT 'cosmic';
ALTER TABLE user_settings ADD COLUMN bubble_style TEXT NOT NULL DEFAULT 'modern';
ALTER TABLE user_settings ADD COLUMN autoplay_animations INTEGER NOT NULL DEFAULT 1;
ALTER TABLE user_settings ADD COLUMN profile_visit_visibility INTEGER NOT NULL DEFAULT 1;
ALTER TABLE user_settings ADD COLUMN activity_visibility INTEGER NOT NULL DEFAULT 1;
ALTER TABLE user_settings ADD COLUMN pinned_friend_ids_json TEXT NOT NULL DEFAULT '[]';

-- 2. Profile Extensions (Spotlight Showcase, Theme Accent, Unlocked Cosmetics)
ALTER TABLE profiles ADD COLUMN showcase_badges_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE profiles ADD COLUMN showcase_achievements_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE profiles ADD COLUMN profile_theme_color TEXT NOT NULL DEFAULT '#7C3AED';
ALTER TABLE profiles ADD COLUMN unlocked_cosmetics_json TEXT NOT NULL DEFAULT '[]';

-- 3. Server Identity Extensions (Banner, Accent, Theme Preset, Category, Custom Server Badge)
ALTER TABLE servers ADD COLUMN banner_url TEXT;
ALTER TABLE servers ADD COLUMN accent_color TEXT NOT NULL DEFAULT '#7C3AED';
ALTER TABLE servers ADD COLUMN theme_preset TEXT NOT NULL DEFAULT 'cosmic';
ALTER TABLE servers ADD COLUMN category TEXT NOT NULL DEFAULT 'general';
ALTER TABLE servers ADD COLUMN custom_badge_label TEXT NOT NULL DEFAULT '';
ALTER TABLE servers ADD COLUMN custom_badge_color TEXT NOT NULL DEFAULT '#A855F7';
ALTER TABLE servers ADD COLUMN custom_badge_icon TEXT NOT NULL DEFAULT 'sparkles';

-- 4. Voice Music Queue Extensions + Authoritative Synchronized State
ALTER TABLE voice_music_queue ADD COLUMN artist TEXT NOT NULL DEFAULT '';
ALTER TABLE voice_music_queue ADD COLUMN cover_url TEXT;
ALTER TABLE voice_music_queue ADD COLUMN request_status TEXT NOT NULL DEFAULT 'approved';
ALTER TABLE voice_music_queue ADD COLUMN duration_sec INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS voice_music_state (
  room_id TEXT PRIMARY KEY,
  current_track_id TEXT,
  is_playing INTEGER NOT NULL DEFAULT 0,
  position_sec REAL NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  repeat_mode TEXT NOT NULL DEFAULT 'off',
  shuffle INTEGER NOT NULL DEFAULT 0,
  require_approval INTEGER NOT NULL DEFAULT 0,
  history_json TEXT NOT NULL DEFAULT '[]'
);

-- 5. Custom Badges Catalog (Created by Founder/Staff)
CREATE TABLE IF NOT EXISTS custom_badges (
  key TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  description TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#A855F7',
  rarity TEXT NOT NULL DEFAULT 'rare',
  category TEXT NOT NULL DEFAULT 'custom',
  svg_key TEXT NOT NULL DEFAULT 'sparkles',
  simplicity TEXT NOT NULL DEFAULT 'Özel Koleksiyon Rozeti',
  is_assignable INTEGER NOT NULL DEFAULT 1,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 6. Orbit Quests & User Progress
CREATE TABLE IF NOT EXISTS quest_definitions (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  quest_type TEXT NOT NULL DEFAULT 'daily',
  target_action TEXT NOT NULL,
  target_count INTEGER NOT NULL DEFAULT 1,
  reward_xp INTEGER NOT NULL DEFAULT 50,
  reward_badge_key TEXT,
  reward_cosmetic_key TEXT,
  is_secret INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS user_quests (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  quest_id TEXT NOT NULL REFERENCES quest_definitions(id) ON DELETE CASCADE,
  period_key TEXT NOT NULL,
  progress INTEGER NOT NULL DEFAULT 0,
  completed_at TEXT,
  claimed_at TEXT,
  UNIQUE(user_id, quest_id, period_key)
);

CREATE INDEX IF NOT EXISTS idx_user_quests_user ON user_quests(user_id, period_key);

-- 7. Server Events & RSVPs
CREATE TABLE IF NOT EXISTS server_events (
  id TEXT PRIMARY KEY,
  server_id TEXT NOT NULL REFERENCES servers(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  starts_at TEXT NOT NULL,
  ends_at TEXT,
  location TEXT NOT NULL DEFAULT '',
  reward_badge_key TEXT,
  status TEXT NOT NULL DEFAULT 'upcoming',
  created_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_server_events_server ON server_events(server_id, starts_at ASC);

CREATE TABLE IF NOT EXISTS server_event_rsvps (
  event_id TEXT NOT NULL REFERENCES server_events(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'going',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY(event_id, user_id)
);

-- 8. Orbit Moments (Community Milestones)
CREATE TABLE IF NOT EXISTS orbit_moments (
  id TEXT PRIMARY KEY,
  server_id TEXT NOT NULL REFERENCES servers(id) ON DELETE CASCADE,
  author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL,
  badge_key TEXT,
  visibility TEXT NOT NULL DEFAULT 'members',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_orbit_moments_server ON orbit_moments(server_id, created_at DESC);

-- 9. GIF Favorites / Recents & Frequent Emojis
CREATE TABLE IF NOT EXISTS user_favorite_gifs (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  gif_id TEXT NOT NULL,
  title TEXT NOT NULL,
  preview_url TEXT NOT NULL,
  url TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY(user_id, gif_id)
);

CREATE TABLE IF NOT EXISTS user_recent_gifs (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  gif_id TEXT NOT NULL,
  title TEXT NOT NULL,
  preview_url TEXT NOT NULL,
  url TEXT NOT NULL,
  used_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY(user_id, gif_id)
);

CREATE TABLE IF NOT EXISTS user_frequent_emojis (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  emoji TEXT NOT NULL,
  use_count INTEGER NOT NULL DEFAULT 1,
  last_used_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY(user_id, emoji)
);

-- 10. Privacy-Respecting Profile Visits
CREATE TABLE IF NOT EXISTS profile_visits (
  id TEXT PRIMARY KEY,
  profile_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  visitor_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  visited_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_profile_visits_target ON profile_visits(profile_user_id, visited_at DESC);

-- 11. Seed Initial Orbit Quests & Collectible Event Custom Badge
INSERT OR IGNORE INTO custom_badges (key, label, description, color, rarity, category, svg_key, simplicity, is_assignable)
VALUES
  ('cosmic_explorer', 'Kozmik Kaşif', 'ORBIT görevlerini ve topluluk etkinliklerini keşfeden öncü üye.', '#38BDF8', 'epic', 'event', 'orbit', 'Görev — Görev Merkezi üzerinden açılır.', 1),
  ('orbit_event_champion', 'Etkinlik Şampiyonu', 'Bir topluluk etkinliğine katılarak özel ödül rozetini kazandı.', '#F59E0B', 'legendary', 'event', 'crown', 'Etkinlik — Sunucu etkinliğine katılım ile kazanılır.', 1);

INSERT OR IGNORE INTO quest_definitions (id, title, description, quest_type, target_action, target_count, reward_xp, reward_badge_key, reward_cosmetic_key, is_secret, is_active)
VALUES
  ('quest_daily_chat', 'Günlük Sinyal Gönder', 'Kanallarda veya direkt mesajlarda bugün 3 mesaj paylaş.', 'daily', 'message', 3, 60, NULL, NULL, 0, 1),
  ('quest_daily_react', 'Kozmik Tepki', 'Sohbetteki mesajlara 2 emoji tepkisi bırak.', 'daily', 'reaction', 2, 40, NULL, NULL, 0, 1),
  ('quest_weekly_voice', 'Yörünge Ses Oturumu', 'Bu hafta bir sesli veya sahne kanalına katıl.', 'weekly', 'voice', 1, 120, NULL, 'frame:cosmic_ring', 0, 1),
  ('quest_community_event', 'Topluluk Buluşması', 'Bir sunucu etkinliğine katılacağım (RSVP) işaretle.', 'community', 'event_rsvp', 1, 150, 'cosmic_explorer', 'frame:ice_crystal', 0, 1),
  ('quest_secret_starburst', 'Gizli Yıldız Parlaması', 'İlk arkadaşlık bağlantını kur veya 5 tepki ver.', 'secret', 'friend', 1, 200, NULL, 'frame:digital_circuit', 1, 1);
