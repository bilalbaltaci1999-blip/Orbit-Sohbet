export type BadgeRarityKey =
  | 'standard'
  | 'uncommon'
  | 'rare'
  | 'epic'
  | 'legendary'
  | 'cosmic';

export const BADGE_RARITIES: Record<
  BadgeRarityKey,
  { label: string; color: string; glow: string; order: number }
> = {
  standard: { label: 'Standart', color: '#94A3B8', glow: 'rgba(148,163,184,0.24)', order: 1 },
  uncommon: { label: 'Seçkin', color: '#22C55E', glow: 'rgba(34,197,94,0.28)', order: 2 },
  rare: { label: 'Nadir', color: '#38BDF8', glow: 'rgba(56,189,248,0.34)', order: 3 },
  epic: { label: 'Epik', color: '#A855F7', glow: 'rgba(168,85,247,0.42)', order: 4 },
  legendary: { label: 'Efsanevi', color: '#F59E0B', glow: 'rgba(245,158,11,0.48)', order: 5 },
  cosmic: { label: 'Kozmik · Eşsiz', color: '#EC4899', glow: 'rgba(236,72,153,0.55)', order: 6 },
};

export type BadgeCategoryKey =
  | 'founder'
  | 'staff'
  | 'nitro'
  | 'booster'
  | 'moderator'
  | 'bug_hunter'
  | 'developer'
  | 'pioneer'
  | 'verified'
  | 'identity'
  | 'community'
  | 'achievement'
  | 'social'
  | 'voice'
  | 'quest'
  | 'event'
  | 'secret'
  | 'custom';

export const BADGE_CATEGORIES: Record<BadgeCategoryKey, string> = {
  founder: 'Kurucu',
  staff: 'ORBIT Ekibi',
  nitro: 'Orbit Nova',
  booster: 'Yörünge Koruyucusu',
  moderator: 'Moderasyon',
  bug_hunter: 'Hata Avcısı',
  developer: 'Geliştirici & Bot',
  pioneer: 'İlk Üyeler',
  verified: 'Doğrulama',
  identity: 'Kimlik',
  community: 'Topluluk',
  achievement: 'Başarı',
  social: 'Sosyal',
  voice: 'Ses & Müzik',
  quest: 'Görev',
  event: 'Etkinlik',
  secret: 'Gizli Keşif',
  custom: 'Özel Rozet',
};

export type CustomBadgeSvgKey =
  | 'sparkles'
  | 'orbit'
  | 'crown'
  | 'shield'
  | 'star'
  | 'gem'
  | 'flame'
  | 'bolt'
  | 'rocket'
  | 'calendar'
  | 'compass'
  | 'music';

export const CUSTOM_BADGE_SVG_KEYS: Array<{ key: CustomBadgeSvgKey; label: string }> = [
  { key: 'sparkles', label: 'Yıldız Parıltısı' },
  { key: 'orbit', label: 'Yörünge Halkası' },
  { key: 'crown', label: 'Kraliyet Tacı' },
  { key: 'shield', label: 'Koruma Kalkanı' },
  { key: 'star', label: 'Süpernova Yıldızı' },
  { key: 'gem', label: 'Kozmik Kristal' },
  { key: 'flame', label: 'Ateş Kıvılcımı' },
  { key: 'bolt', label: 'Enerji Yıldırımı' },
  { key: 'rocket', label: 'Uzay Roketi' },
  { key: 'calendar', label: 'Etkinlik Takvimi' },
  { key: 'compass', label: 'Keşif Pusulası' },
  { key: 'music', label: 'Ses Dalgası' },
];

export type BadgeKey =
  | 'platform_founder'
  | 'orbit_staff'
  | 'orbit_nitro'
  | 'server_booster'
  | 'orbit_partner'
  | 'orbit_moderator'
  | 'bug_hunter'
  | 'bot_developer'
  | 'verified_account'
  | 'orbit_member';

export const ALL_BADGE_KEYS: BadgeKey[] = [
  'platform_founder',
  'orbit_staff',
  'orbit_nitro',
  'server_booster',
  'orbit_partner',
  'orbit_moderator',
  'bug_hunter',
  'bot_developer',
  'verified_account',
  'orbit_member',
];

export const CURATED_BADGE_KEYS: BadgeKey[] = [
  'platform_founder',
  'orbit_staff',
  'orbit_nitro',
  'server_booster',
  'orbit_partner',
  'orbit_moderator',
  'bug_hunter',
  'bot_developer',
  'verified_account',
  'orbit_member',
];

export type ServerOfficialBadgeKey =
  | 'none'
  | 'orbit_official'
  | 'orbit_partner'
  | 'verified_community'
  | 'orbit_guardian';

export const ALL_SERVER_OFFICIAL_BADGE_KEYS: ServerOfficialBadgeKey[] = [
  'none',
  'orbit_official',
  'orbit_partner',
  'verified_community',
  'orbit_guardian',
];

export interface ServerOfficialBadgeMeta {
  key: Exclude<ServerOfficialBadgeKey, 'none'>;
  label: string;
  shortLabel: string;
  description: string;
  color: string;
  rarity: string;
  founderOnly?: boolean;
}

export const SERVER_OFFICIAL_BADGE_CATALOG: Record<
  Exclude<ServerOfficialBadgeKey, 'none'>,
  ServerOfficialBadgeMeta
> = {
  orbit_official: {
    key: 'orbit_official',
    label: 'Orbit Resmî Sunucusu',
    shortLabel: 'Resmî',
    description: 'Orbit platformunun kurucu onaylı resmî topluluk merkezi.',
    color: '#6366F1',
    rarity: 'Kozmik · Resmî',
    founderOnly: true,
  },
  orbit_partner: {
    key: 'orbit_partner',
    label: 'Orbit Partneri',
    shortLabel: 'Partner',
    description: 'Orbit topluluk ortaklığı programına seçilmiş örnek sunucu.',
    color: '#38BDF8',
    rarity: 'Efsanevi · Partner',
    founderOnly: true,
  },
  verified_community: {
    key: 'verified_community',
    label: 'Doğrulanmış Topluluk',
    shortLabel: 'Doğrulanmış',
    description: 'Aktif kuralları ve kimliği doğrulanmış güvenilir topluluk sunucusu.',
    color: '#22C55E',
    rarity: 'Seçkin · Doğrulanmış',
  },
  orbit_guardian: {
    key: 'orbit_guardian',
    label: 'Yörünge Koruyucusu Sunucu',
    shortLabel: 'Koruyucu',
    description: 'Yörünge Koruyucusu desteğiyle güçlendirilmiş topluluk.',
    color: '#EC4899',
    rarity: 'Epik · Koruyucu',
  },
};

export type ServerBadgeKey =
  | 'founder_official'
  | 'boost_tier_1'
  | 'boost_tier_2'
  | 'boost_tier_3'
  | 'verified_community'
  | 'orbit_bot_powered';

export interface ServerBadgeMeta {
  key: ServerBadgeKey;
  label: string;
  description: string;
  color: string;
  rarity: string;
}

export const SERVER_BADGE_CATALOG: Record<ServerBadgeKey, ServerBadgeMeta> = {
  founder_official: {
    key: 'founder_official',
    label: 'Orbit Resmî Sunucusu',
    description: 'Orbit platform kurucusuna ait doğrulanmış resmî topluluk.',
    color: '#6366F1',
    rarity: 'Kozmik · Resmî',
  },
  boost_tier_3: {
    key: 'boost_tier_3',
    label: 'Yörünge Koruyucusu · Sv.3',
    description: '10 ve üzeri Yörünge Koruyucusu desteğiyle maksimum ayrıcalıklara ulaşan sunucu.',
    color: '#F472B6',
    rarity: 'Efsanevi · Seviye 3',
  },
  boost_tier_2: {
    key: 'boost_tier_2',
    label: 'Yörünge Koruyucusu · Sv.2',
    description: '5 ve üzeri Yörünge Koruyucusu desteğine sahip yüksek ses ve yayın kaliteli sunucu.',
    color: '#EC4899',
    rarity: 'Epik · Seviye 2',
  },
  boost_tier_1: {
    key: 'boost_tier_1',
    label: 'Yörünge Koruyucusu · Sv.1',
    description: 'En az 1 Yörünge Koruyucusu ile desteklenen topluluk sunucusu.',
    color: '#A855F7',
    rarity: 'Nadir · Koruyuculu',
  },
  verified_community: {
    key: 'verified_community',
    label: 'Keşfe Açık Topluluk',
    description: 'Orbit Keşfet vitrininde listelenen doğrulanmış topluluk sunucusu.',
    color: '#22C55E',
    rarity: 'Seçkin · Topluluk',
  },
  orbit_bot_powered: {
    key: 'orbit_bot_powered',
    label: 'Orbit Bot Destekli',
    description: 'Resmî Orbit akıllı bot ve otomasyon entegrasyonu etkin sunucu.',
    color: '#38BDF8',
    rarity: 'Teknoloji',
  },
};

export type AvatarFrameKey =
  | 'none'
  | 'orbit'
  | 'minimal_premium'
  | 'emerald'
  | 'amber'
  | 'crimson'
  | 'violet'
  | 'cosmic_ring'
  | 'galaxy_ring'
  | 'digital_circuit'
  | 'ice_crystal'
  | 'starburst'
  | 'crystal'
  | 'aurora'
  | 'cyber'
  | 'flame_halo'
  | 'cosmic_mist'
  | 'holographic_wave'
  | 'stardust_crown'
  | 'nova_singularity'
  | 'eclipse_halo'
  | 'quantum_prism';

export const ALL_AVATAR_FRAME_KEYS = [
  'none',
  'orbit',
  'minimal_premium',
  'emerald',
  'amber',
  'crimson',
  'violet',
  'cosmic_ring',
  'galaxy_ring',
  'digital_circuit',
  'ice_crystal',
  'starburst',
  'crystal',
  'aurora',
  'cyber',
  'flame_halo',
  'cosmic_mist',
  'holographic_wave',
  'stardust_crown',
  'nova_singularity',
  'eclipse_halo',
  'quantum_prism',
] as const satisfies readonly [AvatarFrameKey, ...AvatarFrameKey[]];

export type ProfileEffectKey =
  | 'none'
  | 'aurora'
  | 'embers'
  | 'stardust'
  | 'nebula_pulse'
  | 'starfall'
  | 'supernova_glow'
  | 'comet_trail'
  | 'electric_arc';
export const ALL_PROFILE_EFFECT_KEYS = [
  'none',
  'aurora',
  'embers',
  'stardust',
  'nebula_pulse',
  'starfall',
  'supernova_glow',
  'comet_trail',
  'electric_arc',
] as const satisfies readonly [ProfileEffectKey, ...ProfileEffectKey[]];

export type BannerPresetKey = 'none' | 'nebula' | 'aurora_wave' | 'supernova' | 'cyber_grid' | 'eclipse';
export const ALL_BANNER_PRESET_KEYS = [
  'none',
  'nebula',
  'aurora_wave',
  'supernova',
  'cyber_grid',
  'eclipse',
] as const satisfies readonly [BannerPresetKey, ...BannerPresetKey[]];

export type DisplayNameStyleKey = 'default' | 'cosmic' | 'cyber' | 'arcade' | 'editorial' | 'nova_kinetic';
export const ALL_DISPLAY_NAME_STYLE_KEYS = [
  'default',
  'cosmic',
  'cyber',
  'arcade',
  'editorial',
  'nova_kinetic',
] as const satisfies readonly [DisplayNameStyleKey, ...DisplayNameStyleKey[]];

export type NameplateStyleKey =
  | 'none'
  | 'nebula_ribbon'
  | 'gold_orbit'
  | 'cyber_scan'
  | 'aurora_veil'
  | 'supernova_flare';
export const ALL_NAMEPLATE_STYLE_KEYS = [
  'none',
  'nebula_ribbon',
  'gold_orbit',
  'cyber_scan',
  'aurora_veil',
  'supernova_flare',
] as const satisfies readonly [NameplateStyleKey, ...NameplateStyleKey[]];

export type CardFrameStyleKey =
  | 'none'
  | 'orbit_edge'
  | 'neon_prism'
  | 'royal_gold'
  | 'galaxy_rim'
  | 'supernova_aura';
export const ALL_CARD_FRAME_STYLE_KEYS = [
  'none',
  'orbit_edge',
  'neon_prism',
  'royal_gold',
  'galaxy_rim',
  'supernova_aura',
] as const satisfies readonly [CardFrameStyleKey, ...CardFrameStyleKey[]];

export type ActivityTypeKey = '' | 'playing' | 'listening' | 'coding' | 'watching';

export type ChatThemeKey =
  | 'minimal'
  | 'cosmic'
  | 'neon'
  | 'aurora'
  | 'glass'
  | 'pastel'
  | 'terminal'
  | 'classic'
  | 'high_contrast'
  | 'eclipse';

export type BubbleStyleKey =
  | 'modern'
  | 'compact'
  | 'flat'
  | 'glass'
  | 'rounded'
  | 'nova_pulse'
  | 'aurora_glass'
  | 'nebula_shimmer'
  | 'cyber_edge';

export const ALL_BUBBLE_STYLE_KEYS = [
  'modern',
  'rounded',
  'glass',
  'flat',
  'compact',
  'nova_pulse',
  'aurora_glass',
  'nebula_shimmer',
  'cyber_edge',
] as const satisfies readonly [BubbleStyleKey, ...BubbleStyleKey[]];

export type ServerCategoryKey =
  | 'general'
  | 'gaming'
  | 'tech'
  | 'creative'
  | 'music'
  | 'education'
  | 'community';

export const SERVER_CATEGORIES: Array<{ key: ServerCategoryKey; label: string }> = [
  { key: 'general', label: 'Genel' },
  { key: 'community', label: 'Topluluk' },
  { key: 'gaming', label: 'Oyun & Espor' },
  { key: 'tech', label: 'Yazılım & Teknoloji' },
  { key: 'creative', label: 'Tasarım & Sanat' },
  { key: 'music', label: 'Müzik & Sahne' },
  { key: 'education', label: 'Eğitim & Bilim' },
];

export interface OrbitBadge {
  key: BadgeKey | string;
  label: string;
  description: string;
  color: string;
  rarity: string;
  rarityTier?: BadgeRarityKey;
  badgeCategory?: BadgeCategoryKey;
  svgKey?: CustomBadgeSvgKey;
  simplicity: string;
  cap?: number;
  grantedAt?: string;
  isCustom?: boolean;
  isSecret?: boolean;
}

export const ORBIT_MEMBER_CAP = 100;

export const BADGE_CATALOG: Record<BadgeKey, Omit<OrbitBadge, 'grantedAt'>> = {
  platform_founder: {
    key: 'platform_founder',
    label: 'ORBIT Kurucusu',
    description: 'ORBIT iletişim platformunun kurucusu ve baş yöneticisi.',
    color: '#6366F1',
    rarity: 'Kozmik · Kurucu',
    rarityTier: 'cosmic',
    badgeCategory: 'founder',
    svgKey: 'crown',
    simplicity: 'Çok Özel — Yalnızca ORBIT kurucusuna özel tekil rozettir.',
  },
  orbit_staff: {
    key: 'orbit_staff',
    label: 'Orbit Ekibi',
    description: 'ORBIT platformunun resmî geliştirme, güvenlik ve operasyon ekibi üyesi.',
    color: '#5865F2',
    rarity: 'Kozmik · Resmî Ekip',
    rarityTier: 'cosmic',
    badgeCategory: 'staff',
    svgKey: 'shield',
    simplicity: 'Çok Özel — Yalnızca ORBIT resmî ekibine kurucu tarafından tanımlanır.',
  },
  orbit_nitro: {
    key: 'orbit_nitro',
    label: 'Orbit Nova',
    description: 'Aktif Orbit Nova abonesi; 50 MB yükleme, HD yayın, hareketli sohbet balonu ve kozmik profil ayrıcalıklarına sahip.',
    color: '#EC4899',
    rarity: 'Epik · Nova Abonesi',
    rarityTier: 'epic',
    badgeCategory: 'nitro',
    svgKey: 'gem',
    simplicity: 'Abonelik — Aktif aylık veya yıllık Orbit Nova aboneliği ile kazanılır.',
  },
  server_booster: {
    key: 'server_booster',
    label: 'Yörünge Koruyucusu',
    description: 'Orbit Nova gücüyle bir topluluk sunucusuna aktif koruyucu desteği sağlayan üye.',
    color: '#F472B6',
    rarity: 'Epik · Koruyucu',
    rarityTier: 'epic',
    badgeCategory: 'booster',
    svgKey: 'shield',
    simplicity: 'Destekçi — Orbit Nova ile bir sunucuya Yörünge Koruyucusu desteği vererek kazanılır.',
  },
  orbit_partner: {
    key: 'orbit_partner',
    label: 'Orbit Partneri',
    description: 'Keşfe açık, örnek ve aktif bir topluluk sunucusu yöneten resmi partner.',
    color: '#4E7FFF',
    rarity: 'Efsanevi · Partner',
    rarityTier: 'legendary',
    badgeCategory: 'community',
    svgKey: 'orbit',
    simplicity: 'Orta — Keşfe açık (en az 2 kanallı) bir sunucuyu yönetmek gerekir.',
  },
  orbit_moderator: {
    key: 'orbit_moderator',
    label: 'Orbit Moderatör',
    description: 'Topluluk düzenini ve güvenliğini aktif moderasyon ile koruyan yetkili.',
    color: '#3BA55C',
    rarity: 'Nadir · Muhafız',
    rarityTier: 'rare',
    badgeCategory: 'moderator',
    svgKey: 'shield',
    simplicity: 'Orta — Sunucularda susturma, çıkarma veya yasaklama moderasyonu yapmak gerekir.',
  },
  bot_developer: {
    key: 'bot_developer',
    label: 'Bot Geliştiricisi',
    description: 'Sunucular için Webhook ve otomatik bot entegrasyonu geliştiren üye.',
    color: '#00AFF4',
    rarity: 'Nadir · Geliştirici',
    rarityTier: 'rare',
    badgeCategory: 'developer',
    svgKey: 'bolt',
    simplicity: 'Basit — Sunucu ayarlarından bir Webhook / Bot entegrasyonu oluşturmak yeterlidir.',
  },
  bug_hunter: {
    key: 'bug_hunter',
    label: 'Hata Avcısı',
    description: 'Platform hatalarını ve güvenlik/moderasyon bildirimlerini raporlayan araştırmacı.',
    color: '#F59E0B',
    rarity: 'Nadir · Katkıcı',
    rarityTier: 'rare',
    badgeCategory: 'bug_hunter',
    svgKey: 'compass',
    simplicity: 'Orta — Hata, destek veya moderasyon bildirimi göndermek yeterlidir.',
  },
  orbit_member: {
    key: 'orbit_member',
    label: 'Orbit Üyesi · İlk 100',
    description: 'ORBIT platformunu kullanan ilk 100 üyeden biri.',
    color: '#F47FFF',
    rarity: 'Efsanevi · İlk 100',
    rarityTier: 'legendary',
    badgeCategory: 'pioneer',
    svgKey: 'orbit',
    simplicity: 'Sınırlı Kontenjan — İlk 100 kayıtlı üyeye otomatik tanımlanır.',
    cap: ORBIT_MEMBER_CAP,
  },
  verified_account: {
    key: 'verified_account',
    label: 'Doğrulanmış Hesap',
    description: 'E-posta adresini doğrulamış güvenilir üye.',
    color: '#23A55A',
    rarity: 'Standart · Güvenilir',
    rarityTier: 'standard',
    badgeCategory: 'verified',
    svgKey: 'sparkles',
    simplicity: 'Basit — E-posta doğrulamasını tamamlamak yeterlidir.',
  },
};

export interface AvatarFrameMeta {
  key: AvatarFrameKey;
  label: string;
  description: string;
  ringClass: string;
  swatch: string;
  rarity: BadgeRarityKey;
  unlockType: 'free' | 'nitro' | 'level' | 'quest';
  requiredLevel?: number;
  questCosmeticKey?: string;
  unlockHint?: string;
  nitroOnly?: boolean;
  isAnimated?: boolean;
  decorationKind?:
    | 'orbit'
    | 'pulse'
    | 'prism'
    | 'flame'
    | 'galaxy'
    | 'crown'
    | 'starburst'
    | 'crystal'
    | 'circuit'
    | 'ice'
    | 'mist'
    | 'holo';
}

export const AVATAR_FRAMES: AvatarFrameMeta[] = [
  {
    key: 'none',
    label: 'Çerçevesiz',
    description: 'Temiz, minimal avatar kenarlığı.',
    ringClass: '',
    swatch: '#334155',
    rarity: 'standard',
    unlockType: 'free',
    unlockHint: 'Ücretsiz · Varsayılan',
  },
  {
    key: 'orbit',
    label: 'Orbit Mavisi',
    description: 'Klasik ORBIT çekirdek indigo halkası.',
    ringClass: 'ring-2 ring-indigo-500 ring-offset-2 ring-offset-white dark:ring-offset-[#12151E]',
    swatch: '#6366F1',
    rarity: 'standard',
    unlockType: 'free',
    unlockHint: 'Ücretsiz · Varsayılan',
  },
  {
    key: 'minimal_premium',
    label: 'Minimal İnce Hat',
    description: 'Platin tonunda keskin mimari halka.',
    ringClass: 'ring-2 ring-slate-300 dark:ring-slate-500 ring-offset-2 ring-offset-white dark:ring-offset-[#12151E]',
    swatch: '#CBD5E1',
    rarity: 'standard',
    unlockType: 'free',
    unlockHint: 'Ücretsiz · Başlangıç',
  },
  {
    key: 'emerald',
    label: 'Zümrüt Halka',
    description: 'Canlı zümrüt yeşili enerji kenarlığı.',
    ringClass: 'ring-2 ring-emerald-400 ring-offset-2 ring-offset-white dark:ring-offset-[#12151E]',
    swatch: '#34D399',
    rarity: 'uncommon',
    unlockType: 'free',
    unlockHint: 'Ücretsiz · Başlangıç',
  },
  {
    key: 'amber',
    label: 'Altın Kurucu',
    description: 'Sıcak amber yıldız çerçevesi.',
    ringClass: 'ring-2 ring-amber-400 ring-offset-2 ring-offset-white dark:ring-offset-[#12151E]',
    swatch: '#FBBF24',
    rarity: 'uncommon',
    unlockType: 'free',
    unlockHint: 'Ücretsiz · Başlangıç',
  },
  {
    key: 'crimson',
    label: 'Yakut Işık',
    description: 'Kızıl süpernova parıltılı halka.',
    ringClass: 'ring-2 ring-rose-500 ring-offset-2 ring-offset-white dark:ring-offset-[#12151E]',
    swatch: '#F43F5E',
    rarity: 'uncommon',
    unlockType: 'level',
    requiredLevel: 2,
    unlockHint: 'Seviye 2 ile açılır',
  },
  {
    key: 'violet',
    label: 'Galaksi Moru',
    description: 'Dönen ince mor yörünge halkası.',
    ringClass: 'ring-2 ring-fuchsia-400 ring-offset-2 ring-offset-white dark:ring-offset-[#12151E]',
    swatch: '#E879F9',
    rarity: 'rare',
    unlockType: 'level',
    requiredLevel: 3,
    unlockHint: 'Seviye 3 ile açılır',
    isAnimated: true,
    decorationKind: 'orbit',
  },
  {
    key: 'cosmic_ring',
    label: 'Kozmik Halka',
    description: 'Çift katmanlı yörünge ve yansıma ışığı.',
    ringClass: 'ring-2 ring-violet-500 shadow-[0_0_16px_rgba(124,58,237,0.5)] ring-offset-2 ring-offset-white dark:ring-offset-[#12151E]',
    swatch: '#7C3AED',
    rarity: 'rare',
    unlockType: 'quest',
    questCosmeticKey: 'frame:cosmic_ring',
    unlockHint: 'Haftalık Ses Oturumu görevi ile açılır',
    isAnimated: true,
    decorationKind: 'orbit',
  },
  {
    key: 'galaxy_ring',
    label: 'Yörünge Halkası',
    description: 'Yavaş dönen yıldız ışığı halkası.',
    ringClass: 'ring-2 ring-violet-400 shadow-[0_0_18px_rgba(168,85,247,0.6)] ring-offset-2 ring-offset-white dark:ring-offset-[#12151E]',
    swatch: '#A855F7',
    rarity: 'rare',
    unlockType: 'level',
    requiredLevel: 4,
    unlockHint: 'Seviye 4 ile açılır',
    isAnimated: true,
    decorationKind: 'galaxy',
  },
  {
    key: 'digital_circuit',
    label: 'Dijital Devre',
    description: 'Siber hatlarla çizilmiş neon devre çerçevesi.',
    ringClass: 'ring-2 ring-cyan-400 shadow-[0_0_14px_rgba(6,182,212,0.45)] ring-offset-2 ring-offset-white dark:ring-offset-[#12151E]',
    swatch: '#06B6D4',
    rarity: 'epic',
    unlockType: 'quest',
    questCosmeticKey: 'frame:digital_circuit',
    unlockHint: 'Gizli Yıldız Parlaması görevi ile açılır',
    isAnimated: true,
    decorationKind: 'circuit',
  },
  {
    key: 'ice_crystal',
    label: 'Buz Kristali',
    description: 'Soğuk kutup mavisi prizmatik buz parıltısı.',
    ringClass: 'ring-2 ring-sky-300 shadow-[0_0_16px_rgba(125,211,252,0.55)] ring-offset-2 ring-offset-white dark:ring-offset-[#12151E]',
    swatch: '#7DD3FC',
    rarity: 'epic',
    unlockType: 'quest',
    questCosmeticKey: 'frame:ice_crystal',
    unlockHint: 'Topluluk Buluşması görevi ile açılır',
    isAnimated: true,
    decorationKind: 'ice',
  },
  {
    key: 'starburst',
    label: 'Yıldız Patlaması',
    description: 'Merkezden yayılan altın yıldız ışını halkası.',
    ringClass: 'ring-2 ring-amber-300 shadow-[0_0_18px_rgba(252,211,77,0.55)] ring-offset-2 ring-offset-white dark:ring-offset-[#12151E]',
    swatch: '#FCD34D',
    rarity: 'epic',
    unlockType: 'level',
    requiredLevel: 6,
    unlockHint: 'Seviye 6 ile açılır',
    isAnimated: true,
    decorationKind: 'starburst',
  },
  {
    key: 'crystal',
    label: 'Elmas Kristal',
    description: 'Çok yüzlü prizma yansıması sunan kristal hat.',
    ringClass: 'ring-2 ring-teal-300 shadow-[0_0_18px_rgba(94,234,212,0.55)] ring-offset-2 ring-offset-white dark:ring-offset-[#12151E]',
    swatch: '#5EEAD4',
    rarity: 'legendary',
    unlockType: 'level',
    requiredLevel: 8,
    unlockHint: 'Seviye 8 ile açılır',
    isAnimated: true,
    decorationKind: 'crystal',
  },
  {
    key: 'aurora',
    label: 'Aurora Halo (Nova)',
    description: 'Kuzey ışıkları nabız animasyonlu Orbit Nova çerçeve.',
    ringClass: 'ring-2 ring-cyan-400 shadow-[0_0_16px_rgba(34,211,238,0.55)] ring-offset-2 ring-offset-white dark:ring-offset-[#12151E]',
    swatch: '#22D3EE',
    rarity: 'epic',
    unlockType: 'nitro',
    unlockHint: 'Orbit Nova',
    nitroOnly: true,
    isAnimated: true,
    decorationKind: 'pulse',
  },
  {
    key: 'cyber',
    label: 'Prisma Siber (Nova)',
    description: 'Yüksek kontrastlı neon pembe-mavi prizma.',
    ringClass: 'ring-2 ring-pink-500 shadow-[0_0_16px_rgba(236,72,153,0.55)] ring-offset-2 ring-offset-white dark:ring-offset-[#12151E]',
    swatch: '#EC4899',
    rarity: 'epic',
    unlockType: 'nitro',
    unlockHint: 'Orbit Nova',
    nitroOnly: true,
    isAnimated: true,
    decorationKind: 'prism',
  },
  {
    key: 'flame_halo',
    label: 'Ateş Halesi (Nova)',
    description: 'Canlı kor ateşi ve altın kıvılcım halkası.',
    ringClass: 'ring-2 ring-orange-500 shadow-[0_0_18px_rgba(249,115,22,0.65)] ring-offset-2 ring-offset-white dark:ring-offset-[#12151E]',
    swatch: '#F97316',
    rarity: 'legendary',
    unlockType: 'nitro',
    unlockHint: 'Orbit Nova',
    nitroOnly: true,
    isAnimated: true,
    decorationKind: 'flame',
  },
  {
    key: 'cosmic_mist',
    label: 'Kozmik Sis (Nova)',
    description: 'Derin mor ve safir bulutsu katmanı.',
    ringClass: 'ring-2 ring-purple-400 shadow-[0_0_20px_rgba(192,132,252,0.6)] ring-offset-2 ring-offset-white dark:ring-offset-[#12151E]',
    swatch: '#C084FC',
    rarity: 'legendary',
    unlockType: 'nitro',
    unlockHint: 'Orbit Nova',
    nitroOnly: true,
    isAnimated: true,
    decorationKind: 'mist',
  },
  {
    key: 'holographic_wave',
    label: 'Holografik Dalga (Nova)',
    description: 'Çok renkli holografik frekans halkası.',
    ringClass: 'ring-2 ring-fuchsia-400 shadow-[0_0_22px_rgba(232,121,249,0.65)] ring-offset-2 ring-offset-white dark:ring-offset-[#12151E]',
    swatch: '#F0ABFC',
    rarity: 'cosmic',
    unlockType: 'nitro',
    unlockHint: 'Orbit Nova',
    nitroOnly: true,
    isAnimated: true,
    decorationKind: 'holo',
  },
  {
    key: 'stardust_crown',
    label: 'Yıldız Tacı (Nova)',
    description: 'Seçkin taç süslemeli altın kozmik çerçeve.',
    ringClass: 'ring-2 ring-amber-300 shadow-[0_0_20px_rgba(251,191,36,0.65)] ring-offset-2 ring-offset-white dark:ring-offset-[#12151E]',
    swatch: '#FCD34D',
    rarity: 'cosmic',
    unlockType: 'nitro',
    unlockHint: 'Orbit Nova',
    nitroOnly: true,
    isAnimated: true,
    decorationKind: 'crown',
  },
  {
    key: 'nova_singularity',
    label: 'Nova Tekilliği (Nova)',
    description: 'Çift eksenli dönen süpernova yörünge halkası ve mor-pembe enerji çekirdeği.',
    ringClass: 'ring-2 ring-fuchsia-500 shadow-[0_0_26px_rgba(217,70,239,0.75)] ring-offset-2 ring-offset-white dark:ring-offset-[#12151E]',
    swatch: '#D946EF',
    rarity: 'cosmic',
    unlockType: 'nitro',
    unlockHint: 'Orbit Nova',
    nitroOnly: true,
    isAnimated: true,
    decorationKind: 'galaxy',
  },
  {
    key: 'eclipse_halo',
    label: 'Güneş Tutulması (Nova)',
    description: 'Altın korona parıltısı yayan nadir tutulma çerçevesi.',
    ringClass: 'ring-2 ring-amber-400 shadow-[0_0_24px_rgba(245,158,11,0.72)] ring-offset-2 ring-offset-white dark:ring-offset-[#12151E]',
    swatch: '#F59E0B',
    rarity: 'cosmic',
    unlockType: 'nitro',
    unlockHint: 'Orbit Nova',
    nitroOnly: true,
    isAnimated: true,
    decorationKind: 'starburst',
  },
  {
    key: 'quantum_prism',
    label: 'Kuantum Prizma (Nova)',
    description: 'Yüksek frekanslı camgöbeği-indigo neon devre ve kristal katmanı.',
    ringClass: 'ring-2 ring-cyan-300 shadow-[0_0_24px_rgba(34,211,238,0.72)] ring-offset-2 ring-offset-white dark:ring-offset-[#12151E]',
    swatch: '#67E8F9',
    rarity: 'cosmic',
    unlockType: 'nitro',
    unlockHint: 'Orbit Nova',
    nitroOnly: true,
    isAnimated: true,
    decorationKind: 'crystal',
  },
];

export const PROFILE_EFFECTS: Array<{
  key: ProfileEffectKey;
  label: string;
  description: string;
  gradientClass: string;
  nitroOnly?: boolean;
}> = [
  { key: 'none', label: 'Efekt Yok', description: 'Sade klasik profil kartı.', gradientClass: '' },
  {
    key: 'aurora',
    label: 'Kuzey Işıkları',
    description: 'Kart başlığında yumuşak turkuaz-indigo ışık dalgası.',
    gradientClass: 'from-cyan-500/35 via-indigo-500/20 to-fuchsia-500/30',
    nitroOnly: true,
  },
  {
    key: 'embers',
    label: 'Ateş Kıvılcımı',
    description: 'Sıcak amber ve kor kızılı dinamik yansıma.',
    gradientClass: 'from-orange-500/40 via-rose-500/25 to-amber-400/30',
    nitroOnly: true,
  },
  {
    key: 'stardust',
    label: 'Yıldız Tozu',
    description: 'Derin mor ve elmas ışıltılı gece efekti.',
    gradientClass: 'from-violet-600/40 via-fuchsia-500/25 to-sky-400/30',
    nitroOnly: true,
  },
  {
    key: 'nebula_pulse',
    label: 'Galaksi Nabzı',
    description: 'Hareketli mor-mavi yıldız bulutsusu parıltısı.',
    gradientClass: 'from-purple-600/45 via-cyan-500/20 to-pink-500/30',
    nitroOnly: true,
  },
  {
    key: 'starfall',
    label: 'Yıldız Yağmuru (Nova)',
    description: 'Profil bannerı üzerinden akan animasyonlu yıldız yağmuru.',
    gradientClass: 'from-indigo-600/45 via-purple-500/30 to-sky-400/30',
    nitroOnly: true,
  },
  {
    key: 'supernova_glow',
    label: 'Süpernova Işıması (Nova)',
    description: 'Altın-eflatun darbeli kozmik ışık patlaması.',
    gradientClass: 'from-fuchsia-600/45 via-amber-500/25 to-rose-500/35',
    nitroOnly: true,
  },
  {
    key: 'comet_trail',
    label: 'Kuyruklu Yıldız İzi (Nova)',
    description: 'Diagonal kayan parlak meteor izleri.',
    gradientClass: 'from-cyan-500/40 via-blue-600/25 to-violet-500/35',
    nitroOnly: true,
  },
  {
    key: 'electric_arc',
    label: 'Kuantum Arkı (Nova)',
    description: 'Neon enerji dalgası ve elektrik kıvılcımı.',
    gradientClass: 'from-emerald-400/35 via-cyan-500/30 to-indigo-500/35',
    nitroOnly: true,
  },
];

export const BANNER_PRESETS: Array<{
  key: BannerPresetKey;
  label: string;
  previewClass: string;
  animated?: boolean;
  nitroOnly?: boolean;
}> = [
  { key: 'none', label: 'Düz Renk', previewClass: '' },
  {
    key: 'nebula',
    label: 'Galaksi Bulutu',
    previewClass: 'bg-gradient-to-r from-[#4C1D95] via-[#7C3AED] to-[#0EA5E9] orbit-banner-shift',
    animated: true,
  },
  {
    key: 'aurora_wave',
    label: 'Kutup Dalgası',
    previewClass: 'bg-gradient-to-r from-[#0F766E] via-[#6366F1] to-[#A855F7] orbit-banner-shift',
    animated: true,
  },
  {
    key: 'supernova',
    label: 'Süpernova (Nova)',
    previewClass: 'bg-gradient-to-r from-[#EA580C] via-[#DB2777] to-[#7C3AED] orbit-banner-shift',
    animated: true,
    nitroOnly: true,
  },
  {
    key: 'cyber_grid',
    label: 'Siber Yörünge (Nova)',
    previewClass: 'bg-gradient-to-r from-[#0F172A] via-[#7C3AED] to-[#EC4899] orbit-banner-shift',
    animated: true,
    nitroOnly: true,
  },
  {
    key: 'eclipse',
    label: 'Güneş Tutulması',
    previewClass: 'bg-gradient-to-r from-[#1E1B4B] via-[#312E81] to-[#F59E0B]',
    animated: false,
  },
];

export const DISPLAY_NAME_STYLES: Array<{
  key: DisplayNameStyleKey;
  label: string;
  description: string;
  fontClass: string;
  nitroOnly?: boolean;
  swatch: string;
}> = [
  {
    key: 'default',
    label: 'Orbit Standart',
    description: 'Keskin Plus Jakarta geometrik başlık.',
    fontClass: 'font-display',
    swatch: '#94A3B8',
  },
  {
    key: 'cosmic',
    label: 'Kozmik Parıltı',
    description: 'Akışkan mor-indigo ışık geçişli tipografi.',
    fontClass: 'orbit-name-cosmic',
    swatch: '#A855F7',
  },
  {
    key: 'cyber',
    label: 'Neon Siber',
    description: 'Space Grotesk keskin hat ve neon vurgu.',
    fontClass: 'orbit-name-cyber',
    swatch: '#22D3EE',
  },
  {
    key: 'arcade',
    label: 'Arcade Piksel',
    description: 'Retro piksel vitrin başlığı.',
    fontClass: 'orbit-name-arcade',
    swatch: '#34D399',
  },
  {
    key: 'editorial',
    label: 'Editoryal Serif',
    description: 'Yüksek kontrastlı zarif serif tipografi.',
    fontClass: 'orbit-name-editorial',
    swatch: '#FBBF24',
  },
  {
    key: 'nova_kinetic',
    label: 'Nova Kinetik',
    description: 'Sürekli akan holografik prizma harf efekti.',
    fontClass: 'orbit-name-nova',
    nitroOnly: true,
    swatch: '#F0ABFC',
  },
];

export const NAMEPLATE_STYLES: Array<{
  key: NameplateStyleKey;
  label: string;
  description: string;
  surfaceClass: string;
  nitroOnly?: boolean;
  swatch: string;
}> = [
  {
    key: 'none',
    label: 'Plakasız',
    description: 'Sade, nötr profil başlık yüzeyi.',
    surfaceClass: '',
    swatch: '#334155',
  },
  {
    key: 'nebula_ribbon',
    label: 'Kozmik Bulutsu',
    description: 'Yumuşak mor-indigo hareketli şerit.',
    surfaceClass: 'orbit-nameplate-nebula',
    swatch: '#7C3AED',
  },
  {
    key: 'gold_orbit',
    label: 'Altın Yörünge',
    description: 'Sıcak altın parıltılı ışık süpürmesi.',
    surfaceClass: 'orbit-nameplate-gold',
    swatch: '#F59E0B',
  },
  {
    key: 'cyber_scan',
    label: 'Siber Dalga',
    description: 'Camgöbeği tarama ışığı ve keskin kenar parlaması.',
    surfaceClass: 'orbit-nameplate-cyber',
    swatch: '#06B6D4',
  },
  {
    key: 'aurora_veil',
    label: 'Kutup Işığı',
    description: 'Zümrüt ve turkuaz akışkan kutup perdesi.',
    surfaceClass: 'orbit-nameplate-aurora',
    swatch: '#10B981',
  },
  {
    key: 'supernova_flare',
    label: 'Süpernova (Nova)',
    description: 'Yıldız kıvılcımlı dinamik kozmik isim plakası.',
    surfaceClass: 'orbit-nameplate-supernova',
    nitroOnly: true,
    swatch: '#EC4899',
  },
];

export const CARD_FRAME_STYLES: Array<{
  key: CardFrameStyleKey;
  label: string;
  description: string;
  frameClass: string;
  nitroOnly?: boolean;
  swatch: string;
}> = [
  {
    key: 'none',
    label: 'Standart Kenarlık',
    description: 'Klasik sade ORBIT kart çerçevesi.',
    frameClass: '',
    swatch: '#334155',
  },
  {
    key: 'orbit_edge',
    label: 'Yörünge Çizgisi',
    description: 'Mor-indigo yumuşak dış ışık çerçevesi.',
    frameClass: 'orbit-card-frame-orbit',
    swatch: '#7C3AED',
  },
  {
    key: 'neon_prism',
    label: 'Neon Prizma',
    description: 'Camgöbeği ve eflatun enerji parıltılı kart çerçevesi.',
    frameClass: 'orbit-card-frame-prism',
    swatch: '#22D3EE',
  },
  {
    key: 'royal_gold',
    label: 'Kraliyet Altını',
    description: 'Sıcak altın yansımalı prestijli dış hat.',
    frameClass: 'orbit-card-frame-gold',
    swatch: '#F59E0B',
  },
  {
    key: 'galaxy_rim',
    label: 'Galaksi Kenarlığı',
    description: 'Dönen derin kozmik enerji katmanı.',
    frameClass: 'orbit-card-frame-galaxy',
    swatch: '#A855F7',
  },
  {
    key: 'supernova_aura',
    label: 'Süpernova Aura (Nova)',
    description: 'Çok renkli hareketli prizma kart çerçevesi.',
    frameClass: 'orbit-card-frame-supernova',
    nitroOnly: true,
    swatch: '#EC4899',
  },
];

export const CHAT_THEMES: Array<{
  key: ChatThemeKey;
  label: string;
  description: string;
  swatch: string;
}> = [
  { key: 'minimal', label: 'Minimal Uzay', description: 'Dengeli, sade varsayılan görünüm.', swatch: '#6366F1' },
  { key: 'cosmic', label: 'Kozmik Mor', description: 'Derin mor yıldız katmanlı sohbet vurgusu.', swatch: '#7C3AED' },
  { key: 'classic', label: 'Klasik Akış', description: 'Geleneksel kompakt satır vurgusu.', swatch: '#64748B' },
  { key: 'neon', label: 'Neon Siber', description: 'Camgöbeği ve fuşya parlak kenar çizgisi.', swatch: '#06B6D4' },
  { key: 'aurora', label: 'Aurora Dalga', description: 'Zümrüt-turkuaz yumuşak ışık geçişi.', swatch: '#10B981' },
  { key: 'glass', label: 'Cam Panel', description: 'Buzlu cam dokulu zarif mesaj kartları.', swatch: '#38BDF8' },
  { key: 'pastel', label: 'Pastel Bulutsu', description: 'Yumuşak lavanta ve şeftali tonları.', swatch: '#F472B6' },
  { key: 'terminal', label: 'Yörünge Terminali', description: 'Geliştirici odaklı keskin monospace estetiği.', swatch: '#22C55E' },
  { key: 'high_contrast', label: 'Yüksek Kontrast', description: 'Maksimum okunabilirlik ve keskin hatlar.', swatch: '#FBBF24' },
  { key: 'eclipse', label: 'Güneş Tutulması', description: 'Amber-kızıl özel etkinlik teması.', swatch: '#F97316' },
];

export const BUBBLE_STYLES: Array<{
  key: BubbleStyleKey;
  label: string;
  description: string;
  nitroOnly?: boolean;
  animated?: boolean;
}> = [
  { key: 'modern', label: 'Modern Kart', description: 'Yumuşak arka planlı net mesaj satırı.' },
  { key: 'rounded', label: 'Yuvarlak Baloncuk', description: 'Mesajlaşma balonu tarzı kavisli çerçeve.' },
  { key: 'glass', label: 'Cam Efektli', description: 'Şeffaf cam parlaklıklı baloncuk.' },
  { key: 'flat', label: 'Düz Çizgili', description: 'İnce kenarlıklı minimal metin akışı.' },
  { key: 'compact', label: 'Sıkı Yoğun', description: 'Daha fazla mesajı tek ekranda gösterir.' },
  {
    key: 'nova_pulse',
    label: 'Nova Nabız (Nova)',
    description: 'Mor-eflatun parıltılı hareketli Nova mesaj balonu.',
    nitroOnly: true,
    animated: true,
  },
  {
    key: 'aurora_glass',
    label: 'Aurora Cam (Nova)',
    description: 'Kuzey ışıkları geçişli akıcı cam mesaj balonu.',
    nitroOnly: true,
    animated: true,
  },
  {
    key: 'nebula_shimmer',
    label: 'Nebula Işıltısı (Nova)',
    description: 'Kozmik ışık yansımalı premium baloncuk.',
    nitroOnly: true,
    animated: true,
  },
  {
    key: 'cyber_edge',
    label: 'Siber Çizgi (Nova)',
    description: 'Camgöbeği neon kenarlıklı yüksek kontrast balon.',
    nitroOnly: true,
    animated: true,
  },
];

export const ACTIVITY_LABELS: Record<ActivityTypeKey, string> = {
  '': 'Yok',
  playing: 'Oynuyor',
  listening: 'Dinliyor',
  coding: 'Geliştiriyor',
  watching: 'İzliyor',
};

export interface StreakMilestoneDef {
  day: number;
  title: string;
  shortLabel: string;
  color: string;
  isFlame: boolean;
}

export const STREAK_MILESTONES: StreakMilestoneDef[] = [
  { day: 1, title: '1. Gün · Kıvılcım', shortLabel: '1G', color: '#94A3B8', isFlame: false },
  { day: 2, title: '2. Gün · Ritim', shortLabel: '2G', color: '#38BDF8', isFlame: false },
  { day: 3, title: '3. Gün · Odak', shortLabel: '3G', color: '#6366F1', isFlame: false },
  { day: 4, title: '4. Gün · İvme', shortLabel: '4G', color: '#A855F7', isFlame: false },
  { day: 5, title: '5. Gün · Yıldız', shortLabel: '5G', color: '#F59E0B', isFlame: false },
  { day: 6, title: '6. Gün · Süpernova', shortLabel: '6G', color: '#FB7185', isFlame: false },
  { day: 7, title: '7. Gün · Ateşli Seri', shortLabel: '7G', color: '#F97316', isFlame: true },
];

export interface AchievementDef {
  key: string;
  title: string;
  description: string;
  category: 'streak' | 'social' | 'community' | 'nitro';
  rarity: BadgeRarityKey;
  target: number;
  xpReward: number;
  rewardOrbs: number;
  color: string;
}

export const ACHIEVEMENT_CATALOG: AchievementDef[] = [
  {
    key: 'first_step',
    title: 'İlk Adım',
    description: 'ORBIT profilini tamamla ve kozmik kimliğini oluştur.',
    category: 'community',
    rarity: 'standard',
    target: 1,
    xpReward: 40,
    rewardOrbs: 25,
    color: '#38BDF8',
  },
  {
    key: 'first_task',
    title: 'İlk Görev',
    description: 'İlk görevini tamamlayıp ödülünü başarıyla al.',
    category: 'community',
    rarity: 'uncommon',
    target: 1,
    xpReward: 60,
    rewardOrbs: 40,
    color: '#22C55E',
  },
  {
    key: 'first_orbs',
    title: 'İlk ORBS',
    description: 'ORBIT cüzdanına ilk ORBS kazancını ekle.',
    category: 'community',
    rarity: 'uncommon',
    target: 1,
    xpReward: 50,
    rewardOrbs: 30,
    color: '#F59E0B',
  },
  {
    key: 'first_purchase',
    title: 'İlk Alışveriş',
    description: 'ORBIT Market’ten ilk kozmetik veya koleksiyon ürününü satın al.',
    category: 'community',
    rarity: 'rare',
    target: 1,
    xpReward: 80,
    rewardOrbs: 50,
    color: '#A855F7',
  },
  {
    key: 'streak_3',
    title: '3 Günlük Ritim',
    description: 'Üst üste 3 gün ORBIT’e katıl ve etkileşimde kal.',
    category: 'streak',
    rarity: 'uncommon',
    target: 3,
    xpReward: 75,
    rewardOrbs: 45,
    color: '#6366F1',
  },
  {
    key: 'streak_7',
    title: 'Ateşli Seri · 7 Gün',
    description: 'Üst üste 7 gün serini koruyarak Ateşli Seri rozetini yak!',
    category: 'streak',
    rarity: 'epic',
    target: 7,
    xpReward: 250,
    rewardOrbs: 140,
    color: '#F97316',
  },
  {
    key: 'streak_30',
    title: '30 Günlük Yörünge',
    description: 'Üst üste 30 gün aktif kalarak efsanevi devamlılık göster.',
    category: 'streak',
    rarity: 'legendary',
    target: 30,
    xpReward: 600,
    rewardOrbs: 300,
    color: '#F59E0B',
  },
  {
    key: 'first_messages',
    title: 'Sohbet Başlatıcısı',
    description: 'Kanallarda veya sohbetlerde toplam 10 mesaj paylaş.',
    category: 'social',
    rarity: 'standard',
    target: 10,
    xpReward: 50,
    rewardOrbs: 35,
    color: '#38BDF8',
  },
  {
    key: 'active_user',
    title: 'Aktif Üye',
    description: 'Platformda 25 doğrulanmış etkileşim ve sohbet aksiyonu gerçekleştir.',
    category: 'social',
    rarity: 'rare',
    target: 25,
    xpReward: 140,
    rewardOrbs: 80,
    color: '#06B6D4',
  },
  {
    key: 'community_star',
    title: 'Topluluk Yıldızı',
    description: 'Topluluklarda 50 mesaj, tepki veya gönderi katkısı sağla.',
    category: 'social',
    rarity: 'epic',
    target: 50,
    xpReward: 220,
    rewardOrbs: 130,
    color: '#EC4899',
  },
  {
    key: 'community_builder',
    title: 'Topluluk Mimarı',
    description: 'En az 1 sunucu kur veya sunucuda aktif kanal oluştur.',
    category: 'community',
    rarity: 'rare',
    target: 1,
    xpReward: 100,
    rewardOrbs: 60,
    color: '#F0B232',
  },
  {
    key: 'voice_explorer',
    title: 'Sesli Sahne Kaşifi',
    description: 'Sesli kanala katılarak gerçek zamanlı görüşme başlat.',
    category: 'social',
    rarity: 'uncommon',
    target: 1,
    xpReward: 60,
    rewardOrbs: 40,
    color: '#2DC770',
  },
  {
    key: 'task_master',
    title: 'Görev Ustası',
    description: 'Toplam 10 farklı görevi tamamla ve ödüllerini topla.',
    category: 'community',
    rarity: 'epic',
    target: 10,
    xpReward: 280,
    rewardOrbs: 160,
    color: '#8B5CF6',
  },
  {
    key: 'collector',
    title: 'Koleksiyoncu',
    description: 'Envanterinde en az 5 benzersiz market ürünü veya özel kozmetik topla.',
    category: 'community',
    rarity: 'epic',
    target: 5,
    xpReward: 220,
    rewardOrbs: 150,
    color: '#D946EF',
  },
  {
    key: 'server_booster',
    title: 'Yörünge Koruyucusu',
    description: 'Orbit Nova ile bir sunucuya Yörünge Koruyucusu desteği vererek seviye atlat.',
    category: 'nitro',
    rarity: 'epic',
    target: 1,
    xpReward: 150,
    rewardOrbs: 100,
    color: '#EC4899',
  },
];

export const MARKET_CATEGORY_META: Record<
  string,
  { label: string; description: string }
> = {
  avatar_frame: { label: 'Avatar Çerçeveleri', description: 'Profil avatarın için ışıklı ve hareketli halkalar' },
  profile_effect: { label: 'Profil Efektleri', description: 'Profil bannerında canlanan kozmik efektler' },
  nameplate: { label: 'İsim Plakaları', description: 'Kullanıcı adın için parlayan arka şeritler' },
  display_name_style: { label: 'İsim Renkleri & Stilleri', description: 'Kinetik ve özel tipografi görünümleri' },
  card_frame: { label: 'Kart Çerçeveleri', description: 'Profil kartının dışını saran enerji çerçeveleri' },
  badge: { label: 'Özel Rozetler', description: 'Vitrinde sergilenebilen nadir rozetler' },
  title: { label: 'Özel Unvanlar', description: 'Profilinde görünen prestijli unvanlar' },
  emoji_pack: { label: 'Özel Emoji & Çıkartma', description: 'Sohbetlerde kullanabileceğin özel paketler' },
  chat_effect: { label: 'Sohbet Balon Efektleri', description: 'Mesajlarına hareket ve parıltı katan stiller' },
  chat_theme: { label: 'Sohbet Temaları', description: 'Kanal ve DM atmosferini değiştiren temalar' },
  profile_bg: { label: 'Profil Arka Planları', description: 'Özel banner dokuları ve derinlik katmanları' },
  animation: { label: 'Animasyonlar', description: 'Kart açılış ve etkileşim animasyon paketleri' },
  server_theme: { label: 'Sunucu Temaları', description: 'Topluluğuna özel renk ve atmosfer temaları' },
  limited_event: { label: 'Sınırlı Süreli Etkinlik', description: 'Özel etkinlik dönemine ait nadir ürünler' },
};

export const TITLE_CATALOG: Array<{
  key: string;
  label: string;
  description: string;
  color: string;
  rarity: BadgeRarityKey;
}> = [
  { key: 'none', label: 'Unvan Yok', description: 'Sade profil görünümü.', color: '#94A3B8', rarity: 'standard' },
  { key: 'orbit_pioneer', label: 'Yörünge Öncüsü', description: 'ORBIT evreninin ilk kaşiflerinden.', color: '#38BDF8', rarity: 'rare' },
  { key: 'starlight_architect', label: 'Yıldız Mimarı', description: 'Topluluk inşasında ustalaşmış lider.', color: '#A855F7', rarity: 'epic' },
  { key: 'nebula_collector', label: 'Bulutsu Koleksiyoncusu', description: 'Nadir kozmetiklerin tutkulu avcısı.', color: '#EC4899', rarity: 'epic' },
  { key: 'solar_guardian', label: 'Güneş Muhafızı', description: 'Topluluk düzenini ve enerjisini koruyan güç.', color: '#F59E0B', rarity: 'legendary' },
  { key: 'quantum_voyager', label: 'Kuantum Gezgini', description: 'Gece gündüz aktif yörünge yolcusu.', color: '#22C55E', rarity: 'rare' },
  { key: 'celestial_crown', label: 'Göksel Taç', description: 'Sınırlı süreli kozmik sezon unvanı.', color: '#FBBF24', rarity: 'cosmic' },
];

export const CHAT_EFFECT_CATALOG: Array<{
  key: string;
  label: string;
  description: string;
  effectClass: string;
  swatch: string;
}> = [
  { key: 'none', label: 'Standart', description: 'Klasik sade mesaj görünümü.', effectClass: '', swatch: '#64748B' },
  { key: 'starlight_trail', label: 'Yıldız İzi', description: 'Mesaj kenarında yumuşak mor-eflatun parıltı.', effectClass: 'orbit-chat-effect-starlight', swatch: '#A855F7' },
  { key: 'cyan_pulse', label: 'Siber Nabız', description: 'Mesajlarda ince camgöbeği enerji vurgusu.', effectClass: 'orbit-chat-effect-cyan', swatch: '#06B6D4' },
  { key: 'amber_flare', label: 'Altın Kıvılcım', description: 'Sıcak amber ve altın ışıltılı sohbet vurgusu.', effectClass: 'orbit-chat-effect-amber', swatch: '#F59E0B' },
];

export const PROFILE_BG_CATALOG: Array<{
  key: string;
  label: string;
  description: string;
  bgClass: string;
  swatch: string;
}> = [
  { key: 'none', label: 'Varsayılan', description: 'Temiz profil kartı yüzeyi.', bgClass: '', swatch: '#19192A' },
  { key: 'deep_cosmos', label: 'Derin Kozmos', description: 'Mor ve safir yıldız derinliği.', bgClass: 'orbit-profile-bg-cosmos', swatch: '#4C1D95' },
  { key: 'obsidian_gold', label: 'Obsidyen Altın', description: 'Siyah ve altın çizgili lüks doku.', bgClass: 'orbit-profile-bg-gold', swatch: '#D97706' },
  { key: 'aurora_veil_bg', label: 'Kutup Perdesi', description: 'Zümrüt-turkuaz yumuşak geçiş.', bgClass: 'orbit-profile-bg-aurora', swatch: '#059669' },
];

export const ANIMATION_CATALOG: Array<{
  key: string;
  label: string;
  description: string;
  animClass: string;
  swatch: string;
}> = [
  { key: 'none', label: 'Standart Geçiş', description: 'Hızlı ve sade kart açılışı.', animClass: '', swatch: '#64748B' },
  { key: 'cosmic_bloom', label: 'Kozmik Açılış', description: 'Kart ve çerçevede yumuşak ışıltı dalgası.', animClass: 'orbit-anim-bloom', swatch: '#A855F7' },
  { key: 'orbital_float', label: 'Yörünge Süzülüşü', description: 'Profil amblemi için akıcı yörünge hareketi.', animClass: 'orbit-anim-float', swatch: '#38BDF8' },
];

export const SERVER_THEME_CATALOG: Array<{
  key: string;
  label: string;
  description: string;
  accentColor: string;
}> = [
  { key: 'cosmic', label: 'Kozmik Mor', description: 'Varsayılan ORBIT derin mor atmosferi.', accentColor: '#7C3AED' },
  { key: 'midnight_gold', label: 'Gece Altını', description: 'Prestijli altın-obsidyen topluluk teması.', accentColor: '#F59E0B' },
  { key: 'cyber_cyan', label: 'Siber Turkuaz', description: 'Yüksek kontrastlı teknoloji topluluğu stili.', accentColor: '#06B6D4' },
  { key: 'emerald_sanctuary', label: 'Zümrüt Vaha', description: 'Sakin ve modern yeşil odak teması.', accentColor: '#10B981' },
];

export function calculateLevelFromXp(xp: number): {
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
  progressPct: number;
} {
  const safeXp = Math.max(0, Math.floor(xp || 0));
  const level = Math.floor(Math.sqrt(safeXp / 50)) + 1;
  const floorXp = Math.pow(level - 1, 2) * 50;
  const ceilXp = Math.pow(level, 2) * 50;
  const span = Math.max(1, ceilXp - floorXp);
  const progressPct = Math.min(100, Math.max(0, Math.round(((safeXp - floorXp) / span) * 100)));
  return {
    level,
    currentLevelXp: safeXp - floorXp,
    nextLevelXp: ceilXp - floorXp,
    progressPct,
  };
}
