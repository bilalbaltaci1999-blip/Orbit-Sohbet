-- Migration 028: ORBIT Ultimate Platform Transformation (ORBS Economy, Expanded Tasks, Market & Inventory, Activity Telemetry, Custom Achievements)

-- 1. Profile cosmetic equip slots
ALTER TABLE profiles ADD COLUMN equipped_title TEXT NOT NULL DEFAULT 'none';
ALTER TABLE profiles ADD COLUMN equipped_chat_effect TEXT NOT NULL DEFAULT 'none';
ALTER TABLE profiles ADD COLUMN equipped_profile_bg TEXT NOT NULL DEFAULT 'none';
ALTER TABLE profiles ADD COLUMN equipped_animation TEXT NOT NULL DEFAULT 'none';
ALTER TABLE profiles ADD COLUMN equipped_server_theme TEXT NOT NULL DEFAULT 'cosmic';

-- 2. Quest / Task Definitions Extensions
ALTER TABLE quest_definitions ADD COLUMN difficulty TEXT NOT NULL DEFAULT 'easy';
ALTER TABLE quest_definitions ADD COLUMN reward_orbs INTEGER NOT NULL DEFAULT 25;
ALTER TABLE quest_definitions ADD COLUMN expires_at TEXT;
ALTER TABLE quest_definitions ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 100;
ALTER TABLE quest_definitions ADD COLUMN requires_start INTEGER NOT NULL DEFAULT 0;

ALTER TABLE user_quests ADD COLUMN started_at TEXT;

-- 3. ORBS Virtual Economy Wallet & Ledger
CREATE TABLE IF NOT EXISTS user_wallets (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  orb_balance INTEGER NOT NULL DEFAULT 0,
  lifetime_earned INTEGER NOT NULL DEFAULT 0,
  lifetime_spent INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS orb_transactions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL,
  balance_after INTEGER NOT NULL,
  tx_type TEXT NOT NULL,
  reference_id TEXT,
  description TEXT NOT NULL,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  is_flagged INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_orb_tx_user ON orb_transactions(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orb_tx_flagged ON orb_transactions(is_flagged, created_at DESC);

-- 4. ORBIT Market & User Inventory
CREATE TABLE IF NOT EXISTS market_products (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL,
  rarity TEXT NOT NULL DEFAULT 'rare',
  price_orbs INTEGER NOT NULL,
  discount_percent INTEGER NOT NULL DEFAULT 0,
  equip_slot TEXT NOT NULL,
  equip_value TEXT NOT NULL,
  preview_color TEXT NOT NULL DEFAULT '#7C3AED',
  is_featured INTEGER NOT NULL DEFAULT 0,
  is_new INTEGER NOT NULL DEFAULT 0,
  is_limited INTEGER NOT NULL DEFAULT 0,
  is_consumable INTEGER NOT NULL DEFAULT 0,
  stock_total INTEGER,
  stock_remaining INTEGER,
  available_until TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_market_products_cat ON market_products(is_active, category, is_featured DESC);

CREATE TABLE IF NOT EXISTS market_purchases (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES market_products(id) ON DELETE CASCADE,
  price_paid_orbs INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_market_purchases_user ON market_purchases(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS user_inventory (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES market_products(id) ON DELETE CASCADE,
  is_equipped INTEGER NOT NULL DEFAULT 0,
  acquired_via TEXT NOT NULL DEFAULT 'market',
  acquired_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(user_id, product_id)
);

CREATE INDEX IF NOT EXISTS idx_user_inventory_user ON user_inventory(user_id, is_equipped DESC);

-- 5. Custom Achievements (Founder Studio)
CREATE TABLE IF NOT EXISTS custom_achievements (
  key TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'community',
  rarity TEXT NOT NULL DEFAULT 'rare',
  target INTEGER NOT NULL DEFAULT 1,
  xp_reward INTEGER NOT NULL DEFAULT 100,
  reward_orbs INTEGER NOT NULL DEFAULT 50,
  color TEXT NOT NULL DEFAULT '#7C3AED',
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 6. Verified Activity Events (Weekly/Monthly/Active Leaderboards)
CREATE TABLE IF NOT EXISTS user_activity_events (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_kind TEXT NOT NULL,
  weight INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_user_activity_user_time ON user_activity_events(user_id, created_at DESC);

-- 7. Upgrade Existing Quests with Balanced ORBS + Difficulty & Seed All 10 Task Categories
UPDATE quest_definitions SET reward_orbs = 35, difficulty = 'easy', sort_order = 10 WHERE id = 'quest_daily_chat';
UPDATE quest_definitions SET reward_orbs = 25, difficulty = 'easy', sort_order = 12 WHERE id = 'quest_daily_react';
UPDATE quest_definitions SET reward_orbs = 90, difficulty = 'medium', sort_order = 20 WHERE id = 'quest_weekly_voice';
UPDATE quest_definitions SET reward_orbs = 110, difficulty = 'medium', sort_order = 50 WHERE id = 'quest_community_event';
UPDATE quest_definitions SET reward_orbs = 140, difficulty = 'hard', sort_order = 90 WHERE id = 'quest_secret_starburst';

INSERT OR IGNORE INTO quest_definitions (id, title, description, quest_type, target_action, target_count, reward_xp, reward_orbs, difficulty, reward_badge_key, reward_cosmetic_key, is_secret, is_active, sort_order, requires_start)
VALUES
  -- Başlangıç Görevleri (starter)
  ('quest_starter_profile', 'Kozmik Kimliğini Tamamla', 'Görünen adını düzenle ve profiline bir biyografi ekle.', 'starter', 'profile_complete', 1, 50, 45, 'easy', NULL, NULL, 0, 1, 1, 0),
  ('quest_starter_server', 'İlk Topluluğa Katıl', 'Keşfet üzerinden bir sunucuya katıl veya davet kodu kullan.', 'starter', 'join_server', 1, 60, 50, 'easy', NULL, NULL, 0, 1, 2, 0),
  ('quest_starter_post', 'İlk Paylaşımını Yap', 'Bir metin kanalında mesaj, forum konusu veya Orbit Anısı paylaş.', 'starter', 'first_post', 1, 45, 35, 'easy', NULL, NULL, 0, 1, 3, 0),

  -- Günlük Görevler (daily)
  ('quest_daily_login', 'Günlük Giriş Ritüeli', 'Bugün ORBIT platformuna giriş yap ve bağlantıda kal.', 'daily', 'login', 1, 30, 25, 'easy', NULL, NULL, 0, 1, 11, 0),

  -- Haftalık Görevler (weekly)
  ('quest_weekly_messages', 'Haftalık İletişim Ustası', 'Bu hafta topluluklarda veya sohbetlerde toplam 25 mesaj gönder.', 'weekly', 'message', 25, 160, 110, 'medium', NULL, NULL, 0, 1, 21, 0),
  ('quest_weekly_reacts', 'Pozitif Enerji Dalgası', 'Bu hafta mesajlara 15 kez emoji tepkisi bırak.', 'weekly', 'reaction', 15, 110, 75, 'easy', NULL, NULL, 0, 1, 22, 0),

  -- Aylık Görevler (monthly)
  ('quest_monthly_orbit', 'Aylık Yörünge Maratonu', 'Bu ay toplam 100 mesaj paylaşarak topluluğa yön ver.', 'monthly', 'message', 100, 400, 280, 'hard', NULL, NULL, 0, 1, 30, 0),
  ('quest_monthly_social', 'Aylık Sosyal Elçi', 'Bu ay 5 kez sesli veya sahne oturumuna katıl.', 'monthly', 'voice', 5, 320, 220, 'medium', NULL, NULL, 0, 1, 31, 0),

  -- Sosyal Görevler (social)
  ('quest_social_friend', 'Yeni Bağlantılar Kur', 'ORBIT’te 2 yeni arkadaşlık isteğini kabul et.', 'social', 'friend', 2, 120, 90, 'medium', NULL, NULL, 0, 1, 40, 0),
  ('quest_social_invite', 'Topluluğu Büyüt', 'Kişisel davetinle 1 arkadaşını ORBIT’e kazandır.', 'social', 'invite', 1, 180, 150, 'hard', NULL, NULL, 0, 1, 41, 0),

  -- Topluluk Görevleri (community)
  ('quest_community_forum', 'Topluluk Fikir Önderi', 'Topluluk kanallarında veya forumlarda 10 paylaşım/mesaj üret.', 'community', 'message', 10, 140, 95, 'medium', NULL, NULL, 0, 1, 51, 0),

  -- Etkinlik Görevleri (event)
  ('quest_event_festival', 'Kozmik Festival Katılımcısı', 'Özel etkinlik döneminde 2 kez etkinlik RSVP veya sesli sahneye katıl.', 'event', 'event_rsvp', 2, 220, 180, 'medium', 'orbit_event_champion', NULL, 0, 1, 60, 1),

  -- Başarı Görevleri (achievement)
  ('quest_achievement_collector', 'İlk Koleksiyon Adımı', 'ORBIT Market üzerinden 1 kozmetik ürün satın al.', 'achievement', 'market_purchase', 1, 120, 85, 'medium', NULL, NULL, 0, 1, 70, 0),
  ('quest_achievement_hunter', 'Başarı Avcısı', 'ORBIT üzerinde 5 farklı başarı rozeti/kilidi aç.', 'achievement', 'achievement_milestone', 1, 200, 150, 'hard', NULL, NULL, 0, 1, 71, 0),

  -- Challenge / Meydan Okuma (challenge)
  ('quest_challenge_level5', 'Yörünge Kaptanı Mücadelesi', 'Seviye 5’e ulaş ve kendini platformda kanıtla.', 'challenge', 'level_milestone', 1, 350, 260, 'epic', NULL, NULL, 0, 1, 80, 1),
  ('quest_challenge_market3', 'Stil İkonu Mücadelesi', 'Marketten 3 farklı kozmetik veya koleksiyon öğesi edin.', 'challenge', 'market_purchase', 3, 280, 200, 'hard', NULL, NULL, 0, 1, 81, 1),

  -- Gizli Görevler (secret)
  ('quest_secret_architect', 'Gizli Yıldız Mimarı', 'Görevi gizlice keşfedip 15 tepki bırakan seçkin gezgin.', 'secret', 'reaction', 15, 240, 175, 'epic', NULL, 'frame:galaxy_ring', 1, 1, 91, 0);

-- 8. Seed ORBIT Market Catalog (Distinct Curated Products Across Categories)
INSERT OR IGNORE INTO market_products (id, slug, title, description, category, rarity, price_orbs, discount_percent, equip_slot, equip_value, preview_color, is_featured, is_new, is_limited, is_consumable, stock_total, stock_remaining, is_active)
VALUES
  ('mkt_frame_crimson', 'frame-crimson', 'Yakut Işık Çerçevesi', 'Kızıl süpernova parıltılı dinamik avatar çerçevesi.', 'avatar_frame', 'uncommon', 120, 0, 'avatar_frame', 'crimson', '#F43F5E', 0, 0, 0, 0, NULL, NULL, 1),
  ('mkt_frame_galaxy', 'frame-galaxy-ring', 'Yörünge Halkası', 'Yavaş dönen yıldız ışığı avatar halkası.', 'avatar_frame', 'rare', 220, 15, 'avatar_frame', 'galaxy_ring', '#A855F7', 1, 1, 0, 0, NULL, NULL, 1),
  ('mkt_frame_starburst', 'frame-starburst', 'Yıldız Patlaması Çerçevesi', 'Merkezden yayılan altın yıldız ışını halkası.', 'avatar_frame', 'epic', 340, 0, 'avatar_frame', 'starburst', '#FCD34D', 1, 0, 0, 0, NULL, NULL, 1),
  ('mkt_frame_crystal', 'frame-crystal', 'Elmas Kristal Çerçeve', 'Çok yüzlü prizma yansıması sunan nadir kristal hat.', 'avatar_frame', 'legendary', 480, 10, 'avatar_frame', 'crystal', '#5EEAD4', 1, 1, 0, 0, NULL, NULL, 1),
  ('mkt_frame_eclipse', 'frame-eclipse-halo', 'Güneş Tutulması Halesi', 'Sınırlı stoklu altın korona tutulma çerçevesi.', 'limited_event', 'cosmic', 650, 0, 'avatar_frame', 'eclipse_halo', '#F59E0B', 1, 1, 1, 0, 100, 100, 1),

  ('mkt_eff_aurora', 'effect-aurora', 'Kuzey Işıkları Efekti', 'Profil kartının başlığında turkuaz-indigo dalgası.', 'profile_effect', 'rare', 240, 0, 'profile_effect', 'aurora', '#22D3EE', 0, 1, 0, 0, NULL, NULL, 1),
  ('mkt_eff_stardust', 'effect-stardust', 'Yıldız Tozu Efekti', 'Profilinde derin mor ve elmas ışıltılı gece efekti.', 'profile_effect', 'epic', 320, 0, 'profile_effect', 'stardust', '#A855F7', 1, 0, 0, 0, NULL, NULL, 1),
  ('mkt_eff_supernova', 'effect-supernova-glow', 'Süpernova Işıması', 'Altın-eflatun darbeli kozmik profil ışık patlaması.', 'profile_effect', 'legendary', 520, 20, 'profile_effect', 'supernova_glow', '#EC4899', 1, 1, 0, 0, NULL, NULL, 1),

  ('mkt_np_nebula', 'nameplate-nebula', 'Kozmik Bulutsu Plakası', 'Kullanıcı adının arkasında akışkan mor-indigo şerit.', 'nameplate', 'rare', 190, 0, 'nameplate_style', 'nebula_ribbon', '#7C3AED', 0, 0, 0, 0, NULL, NULL, 1),
  ('mkt_np_gold', 'nameplate-gold-orbit', 'Altın Yörünge Plakası', 'Sıcak altın parıltılı ışık süpürmeli isim plakası.', 'nameplate', 'epic', 310, 0, 'nameplate_style', 'gold_orbit', '#F59E0B', 1, 0, 0, 0, NULL, NULL, 1),
  ('mkt_np_cyber', 'nameplate-cyber-scan', 'Siber Dalga Plakası', 'Camgöbeği tarama ışıklı yüksek kontrast isim plakası.', 'nameplate', 'epic', 290, 0, 'nameplate_style', 'cyber_scan', '#06B6D4', 0, 1, 0, 0, NULL, NULL, 1),

  ('mkt_dns_cosmic', 'dnstyle-cosmic', 'Kozmik Parıltı İsim Rengi', 'Görünen adına akışkan mor-indigo gradyan ekler.', 'display_name_style', 'rare', 160, 0, 'display_name_style', 'cosmic', '#A855F7', 0, 0, 0, 0, NULL, NULL, 1),
  ('mkt_dns_cyber', 'dnstyle-cyber', 'Neon Siber Tipografi', 'Keskin neon vurgulu siber görünen ad stili.', 'display_name_style', 'epic', 240, 0, 'display_name_style', 'cyber', '#22D3EE', 0, 1, 0, 0, NULL, NULL, 1),
  ('mkt_dns_nova', 'dnstyle-nova-kinetic', 'Nova Kinetik İsim Stili', 'Sürekli akan holografik prizma harf animasyonu.', 'display_name_style', 'cosmic', 460, 15, 'display_name_style', 'nova_kinetic', '#F0ABFC', 1, 1, 0, 0, NULL, NULL, 1),

  ('mkt_cf_orbit', 'cardframe-orbit-edge', 'Yörünge Kart Çerçevesi', 'Profil kartını saran mor-indigo dış ışık çizgisi.', 'card_frame', 'rare', 210, 0, 'card_frame_style', 'orbit_edge', '#7C3AED', 0, 0, 0, 0, NULL, NULL, 1),
  ('mkt_cf_gold', 'cardframe-royal-gold', 'Kraliyet Altını Kart Çerçevesi', 'Prestijli altın yansımalı profil kartı kenarlığı.', 'card_frame', 'legendary', 420, 0, 'card_frame_style', 'royal_gold', '#F59E0B', 1, 0, 0, 0, NULL, NULL, 1),

  ('mkt_title_pioneer', 'title-orbit-pioneer', 'Unvan: Yörünge Öncüsü', 'Profil başlığında sergilenen Yörünge Öncüsü unvanı.', 'title', 'rare', 140, 0, 'title', 'orbit_pioneer', '#38BDF8', 0, 0, 0, 0, NULL, NULL, 1),
  ('mkt_title_architect', 'title-starlight-architect', 'Unvan: Yıldız Mimarı', 'Topluluk kurucularına yakışan epik profil unvanı.', 'title', 'epic', 280, 0, 'title', 'starlight_architect', '#A855F7', 1, 1, 0, 0, NULL, NULL, 1),
  ('mkt_title_guardian', 'title-solar-guardian', 'Unvan: Güneş Muhafızı', 'Altın parlaklıklı efsanevi topluluk muhafızı unvanı.', 'title', 'legendary', 450, 0, 'title', 'solar_guardian', '#F59E0B', 1, 0, 0, 0, NULL, NULL, 1),
  ('mkt_title_crown', 'title-celestial-crown', 'Unvan: Göksel Taç (Sınırlı)', 'İlk sezon dönemine özel sınırlı stoklu unvan.', 'limited_event', 'cosmic', 580, 0, 'title', 'celestial_crown', '#FBBF24', 1, 1, 1, 0, 75, 75, 1),

  ('mkt_ce_starlight', 'chat-effect-starlight', 'Yıldız İzi Sohbet Efekti', 'Gönderdiğin mesajların kenarına mor yıldız parıltısı ekler.', 'chat_effect', 'rare', 180, 0, 'chat_effect', 'starlight_trail', '#A855F7', 0, 1, 0, 0, NULL, NULL, 1),
  ('mkt_ce_cyan', 'chat-effect-cyan', 'Siber Nabız Sohbet Efekti', 'Mesajlarına ince camgöbeği enerji çizgisi kazandırır.', 'chat_effect', 'epic', 250, 0, 'chat_effect', 'cyan_pulse', '#06B6D4', 0, 1, 0, 0, NULL, NULL, 1),

  ('mkt_ct_aurora', 'chat-theme-aurora', 'Aurora Dalga Sohbet Teması', 'Sohbet ekranına zümrüt-turkuaz atmosfer uygular.', 'chat_theme', 'rare', 170, 0, 'chat_theme', 'aurora', '#10B981', 0, 0, 0, 0, NULL, NULL, 1),
  ('mkt_ct_eclipse', 'chat-theme-eclipse', 'Güneş Tutulması Sohbet Teması', 'Özel amber-kızıl sohbet atmosferi teması.', 'chat_theme', 'epic', 260, 0, 'chat_theme', 'eclipse', '#F97316', 1, 1, 0, 0, NULL, NULL, 1),

  ('mkt_pbg_cosmos', 'profile-bg-cosmos', 'Derin Kozmos Arka Planı', 'Profil kartına mor-safir derin uzay katmanı ekler.', 'profile_bg', 'epic', 290, 0, 'profile_bg', 'deep_cosmos', '#4C1D95', 0, 1, 0, 0, NULL, NULL, 1),
  ('mkt_pbg_gold', 'profile-bg-obsidian-gold', 'Obsidyen Altın Arka Planı', 'Siyah ve altın çizgili lüks profil kartı yüzeyi.', 'profile_bg', 'legendary', 410, 0, 'profile_bg', 'obsidian_gold', '#D97706', 1, 1, 0, 0, NULL, NULL, 1),

  ('mkt_anim_bloom', 'anim-cosmic-bloom', 'Kozmik Açılış Animasyonu', 'Profil kartın açıldığında zarif ışıltı dalgası oynatır.', 'animation', 'epic', 270, 0, 'animation', 'cosmic_bloom', '#A855F7', 0, 1, 0, 0, NULL, NULL, 1),
  ('mkt_anim_float', 'anim-orbital-float', 'Yörünge Süzülüşü Paketi', 'Profil avatar ve rozet amblemi için akıcı hareket.', 'animation', 'rare', 210, 0, 'animation', 'orbital_float', '#38BDF8', 0, 0, 0, 0, NULL, NULL, 1),

  ('mkt_stheme_gold', 'server-theme-midnight-gold', 'Sunucu Teması: Gece Altını', 'Profil vitrininde altın-obsidyen sunucu vurgu teması.', 'server_theme', 'epic', 240, 0, 'server_theme', 'midnight_gold', '#F59E0B', 0, 1, 0, 0, NULL, NULL, 1),
  ('mkt_badge_champion', 'badge-cosmic-explorer', 'Özel Rozet: Kozmik Kaşif', 'Profil rozet vitrinine Kozmik Kaşif rozetini doğrudan ekler.', 'badge', 'epic', 350, 0, 'badge', 'cosmic_explorer', '#38BDF8', 1, 0, 0, 0, NULL, NULL, 1),
  ('mkt_emoji_cosmic', 'emoji-pack-cosmic-stars', 'Kozmik Yıldız İfade Paketi', 'Sohbetlerde kullanabileceğin özel kozmik emoji seti.', 'emoji_pack', 'uncommon', 110, 0, 'emoji_pack', 'cosmic_stars', '#F472B6', 0, 1, 0, 0, NULL, NULL, 1);
