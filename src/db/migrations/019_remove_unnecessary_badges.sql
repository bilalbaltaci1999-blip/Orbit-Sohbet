-- Remove unnecessary/bloated badges while keeping user accounts, servers, and messages intact

-- 1. Migrate silver/gold bug hunter holders to single unified 'bug_hunter' badge
INSERT OR IGNORE INTO user_badges (user_id, badge_key, granted_at)
SELECT user_id, 'bug_hunter', MIN(granted_at)
FROM user_badges
WHERE badge_key IN ('bug_hunter_silver', 'bug_hunter_gold')
GROUP BY user_id;

-- 2. Remove all unnecessary built-in and seeded custom badges from user_badges
DELETE FROM user_badges
WHERE badge_key IN (
  'bug_hunter_gold',
  'bug_hunter_silver',
  'early_pioneer',
  'community_founder',
  'active_communicator',
  'forum_contributor',
  'voice_pioneer',
  'streak_legend',
  'quest_master',
  'event_champion',
  'moment_creator',
  'music_dj',
  'secret_night_owl',
  'secret_constellation',
  'cosmic_explorer',
  'orbit_event_champion'
);

-- 3. Remove seeded unnecessary custom badges & clear dangling reward references
DELETE FROM custom_badges
WHERE key IN ('cosmic_explorer', 'orbit_event_champion');

UPDATE quest_definitions
SET reward_badge_key = NULL
WHERE reward_badge_key IN (
  'cosmic_explorer',
  'orbit_event_champion',
  'quest_master',
  'event_champion',
  'streak_legend'
);

UPDATE server_events
SET reward_badge_key = NULL
WHERE reward_badge_key IN ('cosmic_explorer', 'orbit_event_champion', 'event_champion');

UPDATE orbit_moments
SET badge_key = NULL
WHERE badge_key IN ('cosmic_explorer', 'orbit_event_champion', 'moment_creator');

UPDATE profiles
SET featured_badge = NULL
WHERE featured_badge IN (
  'bug_hunter_gold',
  'bug_hunter_silver',
  'early_pioneer',
  'community_founder',
  'active_communicator',
  'forum_contributor',
  'voice_pioneer',
  'streak_legend',
  'quest_master',
  'event_champion',
  'moment_creator',
  'music_dj',
  'secret_night_owl',
  'secret_constellation',
  'cosmic_explorer',
  'orbit_event_champion'
);

-- 4. Ensure platform founder account has verified core founder & Nova state
INSERT OR IGNORE INTO user_badges (user_id, badge_key)
SELECT id, 'platform_founder' FROM users WHERE lower(email) = 'bilalbaltaci1999@gmail.com';

INSERT OR IGNORE INTO user_badges (user_id, badge_key)
SELECT id, 'orbit_staff' FROM users WHERE lower(email) = 'bilalbaltaci1999@gmail.com';

INSERT OR IGNORE INTO user_badges (user_id, badge_key)
SELECT id, 'orbit_nitro' FROM users WHERE lower(email) = 'bilalbaltaci1999@gmail.com';

INSERT OR IGNORE INTO user_badges (user_id, badge_key)
SELECT id, 'verified_account' FROM users WHERE lower(email) = 'bilalbaltaci1999@gmail.com';

UPDATE users
SET email_verified = 1,
    is_disabled = 0,
    disabled_at = NULL
WHERE lower(email) = 'bilalbaltaci1999@gmail.com';

UPDATE profiles
SET discriminator = '0001',
    nitro_tier = 'nitro',
    nitro_expires_at = COALESCE(nitro_expires_at, '2099-12-31T23:59:59.000Z')
WHERE user_id IN (SELECT id FROM users WHERE lower(email) = 'bilalbaltaci1999@gmail.com');
