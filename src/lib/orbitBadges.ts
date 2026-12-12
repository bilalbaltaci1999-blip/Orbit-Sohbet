import type {
  BetaFeedbackCategory,
  BetaFeedbackItem,
  BugContributorItem,
  JoinedServerRef,
  OrbitAvatarId,
  OrbitUserSettings,
  ServerMemberItem,
  ServerRoleItem,
  UserPublicProfile,
} from './orbitTypes';
import { ORBIT_BOT_UID, ORBIT_BOT_USERNAME } from './orbitBot';

export type OrbitBadgeId =
  | 'founding_beta'
  | 'open_beta'
  | 'orbit_nova'
  | 'bug_hunter_gold'
  | 'bug_hunter_silver'
  | 'orbit_booster'
  | 'orbit_moderator'
  | 'quest_completed'
  | 'verified_bot_dev';

export type OrbitBadgeCategory =
  | 'beta'
  | 'membership'
  | 'contribution'
  | 'community'
  | 'moderation'
  | 'quest'
  | 'developer';

export interface OrbitBadgeDefinition {
  id: OrbitBadgeId;
  title: string;
  shortTitle: string;
  category: OrbitBadgeCategory;
  rarityLabel: string;
  description: string;
  howToEarn: string;
  perks: string[];
  accentHex: string;
  secondaryHex: string;
  pillClass: string;
  glowClass: string;
}

export const ORBIT_BADGE_ORDER: OrbitBadgeId[] = [
  'founding_beta',
  'open_beta',
  'orbit_nova',
  'bug_hunter_gold',
  'bug_hunter_silver',
  'orbit_booster',
  'orbit_moderator',
  'quest_completed',
  'verified_bot_dev',
];

export const ORBIT_BADGE_DEFINITIONS: Record<OrbitBadgeId, OrbitBadgeDefinition> = {
  founding_beta: {
    id: 'founding_beta',
    title: 'Kurucu Beta Rozeti',
    shortTitle: 'Kurucu Beta',
    category: 'beta',
    rarityLabel: 'Efsanevi · Kurucu Dalga',
    description:
      'Orbit Beta sürecinin ilk kurucu dalgasında özel davet anahtarıyla katılan öncü üyelere verilen kalıcı kimlik nişanı.',
    howToEarn: 'Kurucu Beta davet kodu ile hesap oluşturularak kazanılır.',
    perks: [
      'Profil kartında kalıcı Kurucu Beta nişanı',
      '2.500 başlangıç ORBS & Nova Altın Hale çerçeve önceliği',
      'Beta geri bildirimlerinde öncelikli değerlendirme',
    ],
    accentHex: '#F59E0B',
    secondaryHex: '#FDE68A',
    pillClass: 'border-amber-400/35 bg-amber-500/12 text-amber-300',
    glowClass: 'shadow-[0_0_24px_-6px_rgba(245,158,11,0.55)]',
  },
  open_beta: {
    id: 'open_beta',
    title: 'Açık Beta Rozeti',
    shortTitle: 'Açık Beta',
    category: 'beta',
    rarityLabel: 'Nadir · Beta Öncüsü',
    description:
      'Orbit Açık Beta döneminde topluluğa katılıp platformun şekillenmesine eşlik eden üyelere verilen özel rozet.',
    howToEarn: 'Orbit Açık Beta sürecinde hesap oluşturulduğunda otomatik verilir.',
    perks: [
      'Profil kartında kalıcı Açık Beta nişanı',
      '1.200 başlangıç ORBS & Yörünge Nabzı çerçevesi',
      'Görevler ve Görünüm Mağazası erken erişimi',
    ],
    accentHex: '#6366F1',
    secondaryHex: '#38BDF8',
    pillClass: 'border-indigo-400/35 bg-indigo-500/12 text-indigo-300',
    glowClass: 'shadow-[0_0_24px_-6px_rgba(99,102,241,0.5)]',
  },
  orbit_nova: {
    id: 'orbit_nova',
    title: 'Orbit Nova',
    shortTitle: 'Orbit Nova',
    category: 'membership',
    rarityLabel: 'Efsanevi · Orbit NOVA',
    description:
      'Orbit NOVA üyeliğini aktifleştiren destekçilere özel prizmatik yıldız ışığı ve kozmik kristal rozeti.',
    howToEarn: 'ORBS Cüzdanı veya Orbit Merkezi üzerinden Orbit NOVA üyeliğini aktifleştir.',
    perks: [
      'Özel prizmatik animasyonlu Orbit Nova rozeti',
      'Sunucu takviyelerinde %50 ORBS indirimi (500 yerine 250 ORBS)',
      'Nova Altın Hale çerçevesi ve seçkin profil efektleri',
    ],
    accentHex: '#A855F7',
    secondaryHex: '#22D3EE',
    pillClass: 'border-fuchsia-400/35 bg-fuchsia-500/12 text-fuchsia-300',
    glowClass: 'shadow-[0_0_26px_-6px_rgba(168,85,247,0.6)]',
  },
  bug_hunter_gold: {
    id: 'bug_hunter_gold',
    title: 'Hata Avcısı · Altın',
    shortTitle: 'Hata Avcısı Altın',
    category: 'contribution',
    rarityLabel: 'Destansı · Altın Avcı',
    description:
      'Orbit’te kritik hataları tespit eden, en az 5 katkısı onaylanan veya önerisi doğrudan Orbit’e eklenen seçkin katkı sahiplerinin nişanı.',
    howToEarn:
      'En az 5 sorun/öneri bildirimi gönder veya paylaştığın bir hata/öneri Orbit’e resmen eklensin.',
    perks: [
      'Teşekkürler Onur Sicili’nde altın taçlı katkı görünümü',
      'Profilde animasyonlu Hata Avcısı · Altın rozeti',
      'Yeni özellik testlerinde erken doğrulama önceliği',
    ],
    accentHex: '#FBBF24',
    secondaryHex: '#FB923C',
    pillClass: 'border-amber-400/40 bg-amber-500/15 text-amber-200',
    glowClass: 'shadow-[0_0_24px_-6px_rgba(251,191,36,0.55)]',
  },
  bug_hunter_silver: {
    id: 'bug_hunter_silver',
    title: 'Hata Avcısı · Gümüş',
    shortTitle: 'Hata Avcısı Gümüş',
    category: 'contribution',
    rarityLabel: 'Nadir · Gümüş Avcı',
    description:
      'Sorun Bildir veya Teşekkürler duvarı üzerinden hata, arayüz ya da özellik önerisi paylaşarak Orbit’i geliştiren üyelere verilir.',
    howToEarn: 'Ayarlar → Sorun Bildir veya Teşekkürler üzerinden en az 1 bildirim gönder.',
    perks: [
      'Teşekkürler duvarında kalıcı katkıcı kaydı',
      'Profilde parlak metalik Gümüş Hata Avcısı rozeti',
      'Altın Hata Avcısı seviyesine ilerleme hakkı',
    ],
    accentHex: '#CBD5E1',
    secondaryHex: '#60A5FA',
    pillClass: 'border-slate-300/35 bg-slate-400/12 text-slate-200',
    glowClass: 'shadow-[0_0_22px_-6px_rgba(148,163,184,0.45)]',
  },
  orbit_booster: {
    id: 'orbit_booster',
    title: 'Orbit Takviyecisi',
    shortTitle: 'Takviyeci',
    category: 'community',
    rarityLabel: 'Destansı · Topluluk Gücü',
    description:
      'ORBS kullanarak bir Orbit sunucusunu takviye eden ve topluluk kapasitesini yükselten destekçilere verilen enerji kristali rozeti.',
    howToEarn: 'Herhangi bir Orbit sunucusunda Sunucu Takviyesi uygulayarak kazanılır.',
    perks: [
      'Profilde yükselen enerji halkalı Orbit Takviyecisi rozeti',
      'Takviye edilen sunuculara seviye ve kalite katkısı',
      'Topluluk destekçisi kimliği',
    ],
    accentHex: '#EC4899',
    secondaryHex: '#F472B6',
    pillClass: 'border-pink-400/35 bg-pink-500/12 text-pink-300',
    glowClass: 'shadow-[0_0_24px_-6px_rgba(236,72,153,0.55)]',
  },
  orbit_moderator: {
    id: 'orbit_moderator',
    title: 'Moderatör',
    shortTitle: 'Moderatör',
    category: 'moderation',
    rarityLabel: 'Özel Yetki · Topluluk Muhafızı',
    description:
      'Orbit sunucularında düzeni, güvenliği ve topluluk kurallarını koruyan kurucu ve moderatörlere özel kalkan rozeti.',
    howToEarn: 'Bir Orbit sunucusunda sahip, yönetici veya moderatör yetkisine sahip olduğunda açılır.',
    perks: [
      'Profil kartında zümrüt koruma kalkanı rozeti',
      'Rol ve kanal güvenliğinde yetkili üye görünürlüğü',
      'Topluluk düzeni ve güvenlik temsili',
    ],
    accentHex: '#10B981',
    secondaryHex: '#34D399',
    pillClass: 'border-emerald-400/35 bg-emerald-500/12 text-emerald-300',
    glowClass: 'shadow-[0_0_24px_-6px_rgba(16,185,129,0.5)]',
  },
  quest_completed: {
    id: 'quest_completed',
    title: 'Görev Tamamlandı',
    shortTitle: 'Görev Ustası',
    category: 'quest',
    rarityLabel: 'Başarım · Görev Tamamlayıcı',
    description:
      'Orbit Görevler merkezindeki topluluk veya keşif görevlerini başarıyla tamamlayıp ödülünü alan üyelere özel defne rozeti.',
    howToEarn: 'Orbit Merkezi → Görevler sekmesinden en az 1 görevi tamamlayıp ödülünü al.',
    perks: [
      'Animasyonlu altın defne çelenkli Görev Tamamlandı rozeti',
      'ORBS ödülleri ve profil başarım görünürlüğü',
      'Orbit etkinlik rozeti serisi',
    ],
    accentHex: '#14B8A6',
    secondaryHex: '#FBBF24',
    pillClass: 'border-teal-400/35 bg-teal-500/12 text-teal-300',
    glowClass: 'shadow-[0_0_24px_-6px_rgba(20,184,166,0.5)]',
  },
  verified_bot_dev: {
    id: 'verified_bot_dev',
    title: 'Doğrulanmış Bot Geliştiricisi',
    shortTitle: 'Bot Geliştiricisi',
    category: 'developer',
    rarityLabel: 'Resmî Doğrulama · Orbit API',
    description:
      'Orbit Bot ekosistemi veya Orbit geliştirici entegrasyonları üreten, doğrulanmış bot geliştiricilerine verilen altıgen devre rozeti.',
    howToEarn:
      'Ayarlar → Gelişmiş bölümünden Geliştirici Modu ve Orbit Bot Geliştirici Doğrulamasını etkinleştir.',
    perks: [
      'Hexagon devre animasyonlu Doğrulanmış Bot Geliştiricisi rozeti',
      'Orbit Bot ve API kimlik araçlarına tam erişim',
      'Geliştirici profilinde resmî rozet nişanı',
    ],
    accentHex: '#38BDF8',
    secondaryHex: '#818CF8',
    pillClass: 'border-sky-400/35 bg-sky-500/12 text-sky-300',
    glowClass: 'shadow-[0_0_24px_-6px_rgba(56,189,248,0.55)]',
  },
};

export interface LocalBadgeProgress {
  completedQuests: string[];
  boostedServerIds: string[];
  boostedCount: number;
  verifiedBotDev: boolean;
  verifiedBotAppName?: string;
}

const BADGE_PROGRESS_KEY_PREFIX = 'orbit_badge_progress_v1_';
const LEGACY_QUESTS_KEY_PREFIX = 'orbit_claimed_quests_';

export function readLocalBadgeProgress(uid?: string | null): LocalBadgeProgress {
  const fallback: LocalBadgeProgress = {
    completedQuests: [],
    boostedServerIds: [],
    boostedCount: 0,
    verifiedBotDev: false,
    verifiedBotAppName: '',
  };
  if (!uid || typeof window === 'undefined') return fallback;

  try {
    const raw = window.localStorage.getItem(`${BADGE_PROGRESS_KEY_PREFIX}${uid}`);
    const parsed = raw ? (JSON.parse(raw) as Partial<LocalBadgeProgress>) : {};
    const legacyQuestsRaw = window.localStorage.getItem(`${LEGACY_QUESTS_KEY_PREFIX}${uid}`);
    const legacyQuests = legacyQuestsRaw ? (JSON.parse(legacyQuestsRaw) as string[]) : [];
    const mergedQuests = Array.from(
      new Set([...(Array.isArray(parsed.completedQuests) ? parsed.completedQuests : []), ...(Array.isArray(legacyQuests) ? legacyQuests : [])])
    );
    const boostedIds = Array.isArray(parsed.boostedServerIds) ? parsed.boostedServerIds : [];
    return {
      completedQuests: mergedQuests,
      boostedServerIds: boostedIds,
      boostedCount: Math.max(Number(parsed.boostedCount || 0), boostedIds.length),
      verifiedBotDev: Boolean(parsed.verifiedBotDev),
      verifiedBotAppName: typeof parsed.verifiedBotAppName === 'string' ? parsed.verifiedBotAppName : '',
    };
  } catch {
    return fallback;
  }
}

export function writeLocalBadgeProgress(uid: string, patch: Partial<LocalBadgeProgress>): LocalBadgeProgress {
  const prev = readLocalBadgeProgress(uid);
  const next: LocalBadgeProgress = {
    completedQuests: patch.completedQuests
      ? Array.from(new Set([...prev.completedQuests, ...patch.completedQuests]))
      : prev.completedQuests,
    boostedServerIds: patch.boostedServerIds
      ? Array.from(new Set([...prev.boostedServerIds, ...patch.boostedServerIds]))
      : prev.boostedServerIds,
    boostedCount:
      patch.boostedCount !== undefined
        ? Math.max(prev.boostedCount, patch.boostedCount)
        : prev.boostedCount,
    verifiedBotDev: patch.verifiedBotDev !== undefined ? patch.verifiedBotDev : prev.verifiedBotDev,
    verifiedBotAppName:
      patch.verifiedBotAppName !== undefined ? patch.verifiedBotAppName : prev.verifiedBotAppName,
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(`${BADGE_PROGRESS_KEY_PREFIX}${uid}`, JSON.stringify(next));
      if (next.completedQuests.length > 0) {
        window.localStorage.setItem(
          `${LEGACY_QUESTS_KEY_PREFIX}${uid}`,
          JSON.stringify(next.completedQuests)
        );
      }
    } catch {
      // ignore storage errors
    }
  }
  return next;
}

export interface ResolveOrbitBadgesContext {
  profile: Pick<
    UserPublicProfile,
    'uid' | 'username' | 'betaCohort' | 'isNova' | 'connections' | 'activityTags'
  >;
  settings?: OrbitUserSettings | null;
  contributor?: Pick<BugContributorItem, 'reportCount'> | null;
  hasShippedContribution?: boolean;
  serverMember?: Pick<ServerMemberItem, 'role'> | null;
  memberRoles?: Pick<ServerRoleItem, 'permissions'>[];
  joinedServers?: Pick<JoinedServerRef, 'role'>[];
  localProgress?: LocalBadgeProgress | null;
}

const MODERATOR_PERMISSION_KEYS = [
  'administrator',
  'manageServer',
  'manageChannels',
  'manageRoles',
  'kickMembers',
  'manageMessages',
] as const;

export function resolveUserOrbitBadges(ctx: ResolveOrbitBadgesContext): OrbitBadgeId[] {
  const earned = new Set<OrbitBadgeId>();
  const { profile, settings, contributor, hasShippedContribution, serverMember, memberRoles, joinedServers } =
    ctx;

  const progress = ctx.localProgress ?? readLocalBadgeProgress(profile.uid);

  // 1. Beta cohort badge
  if (profile.betaCohort === 'founding_beta') {
    earned.add('founding_beta');
  } else {
    earned.add('open_beta');
  }

  // 2. Orbit Nova
  if (profile.isNova) {
    earned.add('orbit_nova');
  }

  // 3. Bug Hunters (Silver & Gold)
  const reportCount = contributor?.reportCount ?? 0;
  if (reportCount >= 5 || hasShippedContribution) {
    earned.add('bug_hunter_gold');
    earned.add('bug_hunter_silver');
  } else if (reportCount >= 1) {
    earned.add('bug_hunter_silver');
  }

  // 4. Orbit Booster
  const boostedCount = Math.max(
    settings?.advanced?.boostedCount ?? 0,
    settings?.advanced?.boostedServerIds?.length ?? 0,
    progress.boostedCount,
    progress.boostedServerIds.length
  );
  if (boostedCount > 0 || profile.activityTags?.includes('Takviyeci')) {
    earned.add('orbit_booster');
  }

  // 5. Moderator
  const isMemberMod =
    serverMember?.role === 'owner' ||
    serverMember?.role === 'admin' ||
    (memberRoles ?? []).some(
      (role) =>
        Array.isArray(role.permissions) &&
        MODERATOR_PERMISSION_KEYS.some((perm) => role.permissions.includes(perm))
    ) ||
    (joinedServers ?? []).some((s) => s.role === 'owner' || s.role === 'admin');
  if (isMemberMod) {
    earned.add('orbit_moderator');
  }

  // 6. Quest Completed
  const completedQuestsCount = Math.max(
    settings?.advanced?.completedQuests?.length ?? 0,
    progress.completedQuests.length
  );
  if (completedQuestsCount > 0) {
    earned.add('quest_completed');
  }

  // 7. Verified Bot Developer
  const isOrbitBotAccount =
    profile.uid === ORBIT_BOT_UID || profile.username === ORBIT_BOT_USERNAME;
  const hasBotDevSetting =
    Boolean(settings?.advanced?.verifiedBotDev) || Boolean(progress.verifiedBotDev);
  const hasGitHubAndDevMode =
    Boolean(settings?.advanced?.developerMode) &&
    Boolean(profile.connections?.some((c) => c.platform === 'github'));
  if (isOrbitBotAccount || hasBotDevSetting || hasGitHubAndDevMode) {
    earned.add('verified_bot_dev');
  }

  return ORBIT_BADGE_ORDER.filter((id) => earned.has(id));
}

export interface OrbitShippedContributionEntry {
  id: string;
  contributorUid: string;
  displayName: string;
  username: string;
  avatarId: OrbitAvatarId;
  badgeId: OrbitBadgeId;
  category: BetaFeedbackCategory;
  reportedSummary: string;
  shippedSolution: string;
  version: string;
  dateLabel: string;
  statusLabel: "Orbit'e Eklendi";
  source: 'live_feedback' | 'orbit_release';
}

export const ORBIT_CORE_SHIPPED_LOG: OrbitShippedContributionEntry[] = [
  {
    id: 'release-official-bot-server',
    contributorUid: ORBIT_BOT_UID,
    displayName: 'Orbit Bot & Çekirdek Ekibi',
    username: ORBIT_BOT_USERNAME,
    avatarId: 'acoustics',
    badgeId: 'verified_bot_dev',
    category: 'feature',
    reportedSummary:
      'Resmî Orbit sunucusunun onaylı rozetle doğrulanması, fazlalıkların temizlenmesi ve özel Orbit Bot komut sisteminin kurulması.',
    shippedSolution:
      'Onaylı Orbit Resmi Sunucu rozeti, temizlenmiş kanal hiyerarşisi ve /yardim, /kurallar, /durum, /anket, /duyuru komutlarına sahip Orbit Bot devreye alındı.',
    version: 'Orbit v2.6',
    dateLabel: 'Aralık 2026',
    statusLabel: "Orbit'e Eklendi",
    source: 'orbit_release',
  },
  {
    id: 'release-channels-roles-voice',
    contributorUid: ORBIT_BOT_UID,
    displayName: 'Orbit Ses & Topluluk Ekibi',
    username: 'orbit_ses',
    avatarId: 'horizon',
    badgeId: 'bug_hunter_gold',
    category: 'ui',
    reportedSummary:
      'Kanallar ve rollerin tek ekrandan yönetilmesi, ses odasına giriş/çıkışta ayırt edici ses efektleri ve mobil DM yanındaki Bildirim sekmesinin açılma sorunu.',
    shippedSolution:
      'Kanallar & Roller düzenleyici ekranı, 3 temalı sesli giriş/çıkış efekt motoru (Orbit / Yumuşak / Klasik) ve mobil Bildirimler sekmesi yönlendirmesi düzeltilip eklendi.',
    version: 'Orbit v2.6',
    dateLabel: 'Aralık 2026',
    statusLabel: "Orbit'e Eklendi",
    source: 'orbit_release',
  },
];

export function buildOfficialThanksEntries(params: {
  liveFeedback?: BetaFeedbackItem[];
  includeCoreReleases?: boolean;
}): OrbitShippedContributionEntry[] {
  const { liveFeedback = [], includeCoreReleases = true } = params;
  const shippedLive: OrbitShippedContributionEntry[] = liveFeedback
    .filter((fb) => fb.status === 'reviewed')
    .map((fb) => ({
      id: `live-${fb.id}`,
      contributorUid: fb.uid,
      displayName: fb.username,
      username: fb.username,
      avatarId: 'eclipse',
      badgeId: 'bug_hunter_gold',
      category: fb.category,
      reportedSummary: `${fb.title} — ${fb.details}`,
      shippedSolution:
        fb.category === 'bug'
          ? 'Tespit edilen hata incelendi, doğrulandı ve Orbit güncel sürümünde çözüldü.'
          : fb.category === 'ui'
            ? 'Arayüz ve deneyim önerisi Orbit tasarım sistemine uyarlanarak yayınlandı.'
            : 'Önerilen özellik geliştirilip Orbit’e resmen eklendi.',
      version: 'Orbit Beta',
      dateLabel: fb.createdAt?.toDate
        ? fb.createdAt.toDate().toLocaleDateString('tr-TR', {
            month: 'long',
            year: 'numeric',
          })
        : 'Güncel Sürüm',
      statusLabel: "Orbit'e Eklendi",
      source: 'live_feedback',
    }));

  return includeCoreReleases ? [...shippedLive, ...ORBIT_CORE_SHIPPED_LOG] : shippedLive;
}
