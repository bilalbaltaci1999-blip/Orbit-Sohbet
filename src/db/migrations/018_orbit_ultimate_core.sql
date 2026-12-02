-- Migration 018: ORBIT Ultimate Core (Platform Settings, Founder Audit, Support Tickets, Invite Rewards, Nova Trial & Payment Events)

ALTER TABLE servers ADD COLUMN is_suspended INTEGER NOT NULL DEFAULT 0;
ALTER TABLE servers ADD COLUMN suspended_reason TEXT;

CREATE TABLE IF NOT EXISTS platform_settings (
  id TEXT PRIMARY KEY DEFAULT 'default',
  maintenance_mode INTEGER NOT NULL DEFAULT 0,
  maintenance_message TEXT NOT NULL DEFAULT 'ORBIT şu anda planlı bakım ve iyileştirme çalışmasından geçiyor. Kısa süre içinde geri döneceğiz.',
  app_version TEXT NOT NULL DEFAULT '2.5.0',
  min_supported_version TEXT NOT NULL DEFAULT '2.0.0',
  nova_trial_enabled INTEGER NOT NULL DEFAULT 1,
  nova_trial_days INTEGER NOT NULL DEFAULT 30,
  nova_monthly_price_label TEXT NOT NULL DEFAULT '₺99,90 / ay',
  nova_yearly_price_label TEXT NOT NULL DEFAULT '₺999,90 / yıl',
  nova_checkout_note TEXT NOT NULL DEFAULT 'İlk 1 ay ücretsiz deneme hakkı kişi başına bir kez tanımlanır. Ödeme altyapısı yapılandırıldığında aylık veya yıllık abonelikle devam edebilirsiniz.',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO platform_settings (id) VALUES ('default');

CREATE TABLE IF NOT EXISTS platform_announcements (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'warning', 'success', 'critical')),
  is_active INTEGER NOT NULL DEFAULT 1,
  starts_at TEXT,
  ends_at TEXT,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS founder_audit_logs (
  id TEXT PRIMARY KEY,
  founder_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT,
  details_json TEXT NOT NULL DEFAULT '{}',
  ip_hash TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_founder_audit_created ON founder_audit_logs(created_at DESC);

CREATE TABLE IF NOT EXISTS system_error_logs (
  id TEXT PRIMARY KEY,
  route TEXT NOT NULL,
  method TEXT NOT NULL,
  status_code INTEGER NOT NULL,
  message TEXT NOT NULL,
  user_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_system_error_created ON system_error_logs(created_at DESC);

CREATE TABLE IF NOT EXISTS support_tickets (
  id TEXT PRIMARY KEY,
  ticket_code TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('bug', 'account', 'payment', 'abuse', 'feature', 'other')),
  subject TEXT NOT NULL,
  description TEXT NOT NULL,
  attachment_url TEXT,
  app_version TEXT NOT NULL DEFAULT '2.5.0',
  device_info TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_review', 'resolved', 'closed')),
  assigned_to TEXT REFERENCES users(id) ON DELETE SET NULL,
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_support_tickets_user ON support_tickets(user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_support_tickets_status ON support_tickets(status, updated_at DESC);

CREATE TABLE IF NOT EXISTS support_ticket_replies (
  id TEXT PRIMARY KEY,
  ticket_id TEXT NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
  author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  is_staff INTEGER NOT NULL DEFAULT 0,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_support_replies_ticket ON support_ticket_replies(ticket_id, created_at ASC);

CREATE TABLE IF NOT EXISTS personal_invites (
  code TEXT PRIMARY KEY,
  inviter_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  max_uses INTEGER,
  uses INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_personal_invites_inviter ON personal_invites(inviter_id);

CREATE TABLE IF NOT EXISTS invite_campaigns (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  required_invites INTEGER NOT NULL CHECK (required_invites >= 1),
  reward_type TEXT NOT NULL CHECK (reward_type IN ('nova_trial', 'badge', 'xp')),
  reward_value TEXT NOT NULL,
  trial_days INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO invite_campaigns (id, name, description, required_invites, reward_type, reward_value, trial_days, is_active)
VALUES
  ('camp-orbit-3', '3 Arkadaş Daveti · 7 Gün Orbit Nova', '3 doğrulanmış arkadaşını ORBIT''e davet et, 7 günlük Orbit Nova denemesi kazan.', 3, 'nova_trial', '7 Günlük Orbit Nova', 7, 1),
  ('camp-orbit-5', '5 Arkadaş Daveti · 500 XP Desteği', '5 doğrulanmış arkadaşını ORBIT''e kazandır, profiline 500 XP eklensin.', 5, 'xp', '500', 0, 1);

CREATE TABLE IF NOT EXISTS invite_reward_claims (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  campaign_id TEXT NOT NULL REFERENCES invite_campaigns(id) ON DELETE CASCADE,
  reward_type TEXT NOT NULL,
  reward_value TEXT NOT NULL,
  claimed_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(user_id, campaign_id)
);

CREATE TABLE IF NOT EXISTS referral_redemptions (
  id TEXT PRIMARY KEY,
  invite_code TEXT NOT NULL,
  inviter_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  invited_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  server_id TEXT REFERENCES servers(id) ON DELETE SET NULL,
  ip_hash TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'verified' CHECK (status IN ('pending', 'verified', 'rejected')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(invited_user_id)
);

CREATE INDEX IF NOT EXISTS idx_referral_inviter ON referral_redemptions(inviter_id, status);

CREATE TABLE IF NOT EXISTS payment_events (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  provider TEXT NOT NULL DEFAULT 'stripe',
  event_type TEXT NOT NULL,
  external_id TEXT,
  amount_kurus INTEGER NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'try',
  status TEXT NOT NULL DEFAULT 'recorded',
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_payment_events_created ON payment_events(created_at DESC);

CREATE TABLE IF NOT EXISTS nova_trial_claims (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  email_lower TEXT NOT NULL,
  google_id TEXT,
  started_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL,
  cancelled_at TEXT,
  UNIQUE(user_id),
  UNIQUE(email_lower)
);
