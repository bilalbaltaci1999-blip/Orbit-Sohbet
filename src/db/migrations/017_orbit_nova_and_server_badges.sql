-- Migration 017: Orbit Nova rebrand, Founder auto-Nova, listening activity sync & official server badges

ALTER TABLE profiles ADD COLUMN listening_json TEXT;
ALTER TABLE servers ADD COLUMN official_badge_key TEXT NOT NULL DEFAULT 'none';

-- Ensure founder account always has active Orbit Nova lifetime access
UPDATE profiles
SET nitro_tier = 'nitro',
    nitro_expires_at = '2099-12-31T23:59:59.000Z',
    updated_at = datetime('now')
WHERE user_id IN (
  SELECT id FROM users WHERE lower(email) = 'bilalbaltaci1999@gmail.com'
  UNION
  SELECT user_id FROM user_badges WHERE badge_key = 'platform_founder'
);

INSERT OR IGNORE INTO user_badges (user_id, badge_key)
SELECT id, 'orbit_nitro'
FROM users
WHERE lower(email) = 'bilalbaltaci1999@gmail.com';
