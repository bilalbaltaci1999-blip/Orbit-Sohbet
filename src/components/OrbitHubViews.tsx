import React, { useEffect, useState } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  AlertCircle,
  Award,
  Check,
  CheckCircle2,
  Coins,
  Compass,
  Crown,
  Heart,
  Menu,
  MessageSquarePlus,
  Search,
  Send,
  ShoppingBag,
  Target,
  Trash2,
  Trophy,
  Wallet,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Badge,
  Button,
  Card,
  Icon,
  IconButton,
  Input,
  Textarea,
} from '../design-system';
import { useOrbitSettings } from '../context/SettingsContext';
import { db } from '../lib/firebase';
import {
  resolveUserOrbitBadges,
  writeLocalBadgeProgress,
} from '../lib/orbitBadges';
import {
  deleteBetaFeedback,
  joinServerViaInvite,
  submitBetaFeedback,
  updateUserEconomyOrCosmetic,
} from '../lib/orbitFirestore';
import {
  ORBIT_BANNER_PRESETS,
  type BetaCohortStats,
  type BetaFeedbackCategory,
  type BetaFeedbackItem,
  type OrbitServer,
  type UserPublicProfile,
} from '../lib/orbitTypes';
import {
  formatOrbsBalance,
  ORBIT_LIMITS,
  validateFeedbackInput,
} from '../lib/orbitValidation';
import { OrbitAvatar, OrbitBetaEmblem, OrbitVerifiedBadge } from './OrbitBrand';
import { OrbitBadgePill } from './OrbitBadges';
import { OrbitEmptyState, OrbitSearchEmptyState } from './OrbitStateViews';
import { OrbitBetaBadgeModal } from './modals/OrbitBetaBadgeModal';

const SHOP_FRAMES = [
  { id: 'orbit_pulse', name: 'Yörünge Nabzı', price: 0, desc: 'Standart Orbit indigo parıltısı' },
  { id: 'nova_gold', name: 'Nova Altın Hale', price: 650, desc: 'Kurucu altın aura çerçevesi' },
  { id: 'azure_flame', name: 'Mavi Alev', price: 900, desc: 'Elektrik mavisi avatar çerçevesi' },
  { id: 'aurora_prism', name: 'Aurora Prizması', price: 1200, desc: 'Kozmik mor & magenta ışık halkası' },
];

const SHOP_BANNERS = [
  { id: 'nebula', name: 'Derin Nebula', grad: 'from-indigo-600 via-violet-700 to-purple-900', price: 0 },
  { id: 'azure', name: 'Okyanus Ufku', grad: 'from-sky-500 via-blue-600 to-indigo-800', price: 450 },
  { id: 'aurora', name: 'Kuzey Işıkları', grad: 'from-emerald-500 via-teal-600 to-cyan-800', price: 700 },
  { id: 'gold', name: 'Güneş Tutulması', grad: 'from-amber-400 via-orange-500 to-rose-700', price: 850 },
];

const QUEST_LIST = [
  { id: 'q-beta', title: 'Kurucu Beta Keşfi', desc: 'Orbit Resmî Topluluğu kanallarına göz at ve bir tepki bırak', reward: 350 },
  { id: 'q-voice', title: 'Akustik Test', desc: 'Sesli Sohbet odasına katıl veya mikrofon testi yap', reward: 500 },
  { id: 'q-feedback', title: 'Topluluk Sesi', desc: 'Beta Merkezi üzerinden bir özellik önerisi paylaş', reward: 750 },
];

const MODE_META: Record<
  'discover' | 'quests' | 'shop' | 'wallet' | 'beta',
  { title: string; icon: typeof Compass; tone: 'success' | 'accent' | 'warning' }
> = {
  discover: { title: 'Toplulukları Keşfet', icon: Compass, tone: 'success' },
  quests: { title: 'Görevler', icon: Target, tone: 'success' },
  shop: { title: 'Görünüm Mağazası', icon: ShoppingBag, tone: 'accent' },
  wallet: { title: 'ORBS Cüzdanı', icon: Wallet, tone: 'warning' },
  beta: { title: 'Beta Merkezi', icon: Trophy, tone: 'accent' },
};

export function OrbitHubViews({
  mode,
  profile,
  joinedServerIds,
  onEnterServer,
  onSelectMode,
  onOpenMobileMenu,
  onOpenCredits,
}: {
  mode: 'discover' | 'quests' | 'shop' | 'wallet' | 'beta';
  profile: UserPublicProfile;
  joinedServerIds: string[];
  onEnterServer: (serverId: string) => void;
  onSelectMode?: (mode: 'quests' | 'shop' | 'wallet' | 'beta') => void;
  onOpenMobileMenu?: () => void;
  onOpenCredits?: () => void;
}) {
  const { settings, updateSettings } = useOrbitSettings();
  const [discoverServers, setDiscoverServers] = useState<OrbitServer[]>([]);
  const [discoverSearch, setDiscoverSearch] = useState('');
  const [discoverError, setDiscoverError] = useState<string | null>(null);
  const [claimedQuests, setClaimedQuests] = useState<string[]>(() => {
    try {
      const saved = window.localStorage.getItem(`orbit_claimed_quests_${profile.uid}`);
      const localList = saved ? (JSON.parse(saved) as string[]) : [];
      const settingsList = settings.advanced.completedQuests || [];
      return Array.from(new Set([...localList, ...settingsList]));
    } catch {
      return settings.advanced.completedQuests || [];
    }
  });
  const [shopNotice, setShopNotice] = useState<string | null>(null);
  const [joiningServerId, setJoiningServerId] = useState<string | null>(null);

  const [feedbackCategory, setFeedbackCategory] = useState<BetaFeedbackCategory>('feature');
  const [feedbackTitle, setFeedbackTitle] = useState('');
  const [feedbackDetails, setFeedbackDetails] = useState('');
  const [submittingFeedback, setSubmittingFeedback] = useState(false);
  const [feedbackNotice, setFeedbackNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [myFeedback, setMyFeedback] = useState<BetaFeedbackItem[]>([]);
  const [betaStats, setBetaStats] = useState<BetaCohortStats | null>(null);
  const [betaBadgeModalOpen, setBetaBadgeModalOpen] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(`orbit_claimed_quests_${profile.uid}`);
      const localList = saved ? (JSON.parse(saved) as string[]) : [];
      const settingsList = settings.advanced.completedQuests || [];
      setClaimedQuests(Array.from(new Set([...localList, ...settingsList])));
    } catch {
      setClaimedQuests(settings.advanced.completedQuests || []);
    }
  }, [profile.uid, settings.advanced.completedQuests]);

  useEffect(() => {
    if (mode !== 'discover') return;
    const q = query(collection(db, 'servers'), where('isDiscoverable', '==', true));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const seen = new Set<string>();
        const list: OrbitServer[] = [];
        for (const d of snap.docs) {
          if (seen.has(d.id)) continue;
          seen.add(d.id);
          list.push({ ...(d.data() as OrbitServer), id: d.id });
        }
        setDiscoverServers(list);
      },
      (err) => {
        console.error('Discover servers listener error:', err);
      }
    );
    return () => unsub();
  }, [mode]);

  useEffect(() => {
    if (mode !== 'beta') return;
    const unsubStats = onSnapshot(
      doc(db, 'orbitStats', 'beta'),
      (snap) => {
        if (snap.exists()) setBetaStats(snap.data() as BetaCohortStats);
      },
      (err) => console.error('betaStats hub listener error:', err)
    );
    const q = query(collection(db, 'betaFeedback'), where('uid', '==', profile.uid));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const seen = new Set<string>();
        const list: BetaFeedbackItem[] = [];
        for (const d of snap.docs) {
          if (seen.has(d.id)) continue;
          seen.add(d.id);
          list.push({ ...(d.data() as Omit<BetaFeedbackItem, 'id'>), id: d.id });
        }
        list.sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
        setMyFeedback(list);
      },
      (err) => {
        console.error('betaFeedback listener error:', err);
      }
    );
    return () => {
      unsubStats();
      unsub();
    };
  }, [mode, profile.uid]);

  const currentOrbs = profile.orbsBalance ?? 1200;

  const handleEquipOrBuyFrame = async (frameId: string, price: number) => {
    if (price > 0 && currentOrbs < price && profile.avatarFrame !== frameId) {
      setShopNotice('Yetersiz ORBS bakiyesi. Görevleri tamamlayarak ORBS kazanabilirsin.');
      return;
    }
    const nextBalance = profile.avatarFrame === frameId ? currentOrbs : Math.max(0, currentOrbs - price);
    try {
      await updateUserEconomyOrCosmetic(profile.uid, {
        avatarFrame: frameId,
        orbsBalance: nextBalance,
      });
      setShopNotice('Avatar çerçevesi profiline uygulandı.');
    } catch {
      setShopNotice('Avatar çerçevesi güncellenemedi. Lütfen tekrar dene.');
    }
  };

  const handleEquipOrBuyBanner = async (bannerId: string, price: number) => {
    if (price > 0 && currentOrbs < price && profile.bannerStyle !== bannerId) {
      setShopNotice('Yetersiz ORBS bakiyesi.');
      return;
    }
    const nextBalance = profile.bannerStyle === bannerId ? currentOrbs : Math.max(0, currentOrbs - price);
    try {
      await updateUserEconomyOrCosmetic(profile.uid, {
        bannerStyle: bannerId,
        orbsBalance: nextBalance,
      });
      setShopNotice('Profil afişi güncellendi.');
    } catch {
      setShopNotice('Profil afişi güncellenemedi. Lütfen tekrar dene.');
    }
  };

  const handleToggleWishlist = async (itemId: string) => {
    const current = profile.wishlistIds || [];
    const next = current.includes(itemId)
      ? current.filter((id) => id !== itemId)
      : [...current, itemId].slice(0, 12);
    try {
      await updateUserEconomyOrCosmetic(profile.uid, { wishlistIds: next });
      setShopNotice(
        current.includes(itemId)
          ? 'Öğe profil istek listenden çıkarıldı.'
          : 'Öğe profil istek listene eklendi.'
      );
    } catch {
      setShopNotice('İstek listesi güncellenemedi.');
    }
  };

  const handleClaimQuest = async (questId: string, reward: number) => {
    if (claimedQuests.includes(questId)) return;
    try {
      await updateUserEconomyOrCosmetic(profile.uid, {
        orbsBalance: currentOrbs + reward,
      });
      const next = Array.from(new Set([...claimedQuests, questId]));
      setClaimedQuests(next);
      writeLocalBadgeProgress(profile.uid, { completedQuests: next });
      void updateSettings((prev) => ({
        ...prev,
        advanced: {
          ...prev.advanced,
          completedQuests: Array.from(
            new Set([...(prev.advanced.completedQuests || []), ...next])
          ),
        },
      }));
      setShopNotice(
        `+${reward} ORBS kazanıldı! Animasyonlu "Görev Tamamlandı" Orbit rozetin profilinde aktif edildi.`
      );
    } catch {
      setShopNotice('Görev ödülü alınamadı. Lütfen tekrar dene.');
    }
  };

  const handleActivateNova = async () => {
    if (profile.isNova) return;
    if (currentOrbs < 1000) {
      setShopNotice('Nova üyeliğini aktifleştirmek için en az 1.000 ORBS gerekir.');
      return;
    }
    try {
      await updateUserEconomyOrCosmetic(profile.uid, {
        isNova: true,
        orbsBalance: currentOrbs - 1000,
        avatarFrame: 'nova_gold',
      });
      setShopNotice('Orbit NOVA aktif! Altın çerçeve ve özel rozet eklendi.');
    } catch {
      setShopNotice('Orbit NOVA aktifleştirilemedi. Lütfen tekrar dene.');
    }
  };

  const handleFeedbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedbackNotice(null);
    const err = validateFeedbackInput(feedbackTitle, feedbackDetails);
    if (err) {
      setFeedbackNotice({ type: 'error', text: err });
      return;
    }
    setSubmittingFeedback(true);
    try {
      await submitBetaFeedback({
        uid: profile.uid,
        username: profile.username,
        displayName: profile.displayName,
        avatarId: profile.avatarId,
        betaCohort: profile.betaCohort || 'open_beta',
        category: feedbackCategory,
        title: feedbackTitle,
        details: feedbackDetails,
      });
      setFeedbackTitle('');
      setFeedbackDetails('');
      setFeedbackNotice({
        type: 'success',
        text: 'Geri bildirimin iletildi ve adın Teşekkürler Onur Duvarı’na eklendi!',
      });
    } catch {
      setFeedbackNotice({ type: 'error', text: 'Geri bildirim gönderilirken hata oluştu.' });
    } finally {
      setSubmittingFeedback(false);
    }
  };

  const headerInfo = MODE_META[mode];

  return (
    <div className="flex-1 flex flex-col min-w-0 min-h-0">
      <header className="h-12 px-4 border-b border-[var(--orb-divider)] flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          {onOpenMobileMenu && (
            <div className="lg:hidden -ml-1.5">
              <IconButton icon={Menu} label="Menüyü aç" size="sm" onClick={onOpenMobileMenu} />
            </div>
          )}
          <Icon icon={headerInfo.icon} size="sm" tone={headerInfo.tone} />
          <h1 className="text-sm font-bold text-[var(--orb-text-primary)] truncate">
            {headerInfo.title}
          </h1>
        </div>
        <Badge tone="warning" icon={Coins} size="md">
          {formatOrbsBalance(currentOrbs)} ORBS
        </Badge>
      </header>

      {mode !== 'discover' && onSelectMode && (
        <div className="px-4 sm:px-8 pt-3 pb-1 border-b border-[var(--orb-divider)] bg-[var(--orb-bg-sidebar)]/50 shrink-0">
          <div className="max-w-4xl mx-auto flex items-center gap-1.5 overflow-x-auto orbit-scroll pb-2">
            {(
              [
                { id: 'quests' as const, label: 'Görevler', icon: Target },
                { id: 'shop' as const, label: 'Mağaza', icon: ShoppingBag },
                { id: 'wallet' as const, label: 'ORBS Cüzdanı', icon: Wallet },
                { id: 'beta' as const, label: 'Beta Merkezi', icon: Trophy },
              ]
            ).map((tab) => {
              const active = mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onSelectMode(tab.id)}
                  className={`min-h-[34px] px-3 py-1.5 rounded-[var(--orb-radius-md)] inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--orb-accent)] text-[var(--orb-text-on-accent)] shadow-[var(--orb-shadow-1)]'
                      : 'bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] hover:bg-[var(--orb-bg-hover)]'
                  }`}
                >
                  <Icon icon={tab.icon} size="xs" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto orbit-scroll p-5 sm:p-8 pb-24 lg:pb-8">
        <div className="max-w-4xl mx-auto space-y-6">
          {mode === 'discover' && (() => {
            const q = discoverSearch.trim().toLowerCase();
            const filteredDiscover = q
              ? discoverServers.filter(
                  (srv) =>
                    srv.name.toLowerCase().includes(q) ||
                    srv.description.toLowerCase().includes(q)
                )
              : discoverServers;

            return (
              <>
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div className="space-y-1">
                    <h2 className="text-xl font-bold text-[var(--orb-text-primary)]">
                      Toplulukları Keşfet
                    </h2>
                    <p className="text-sm text-[var(--orb-text-muted)]">
                      Aktif Orbit Beta sunucularına tek tıkla katıl veya doğrudan kanallara geç.
                    </p>
                  </div>
                  <div className="w-full sm:w-72">
                    <Input
                      size="sm"
                      leftIcon={Search}
                      value={discoverSearch}
                      onChange={(e) => setDiscoverSearch(e.target.value)}
                      placeholder="Topluluk veya konu ara..."
                      aria-label="Topluluklarda ara"
                      rightElement={
                        discoverSearch ? (
                          <IconButton
                            icon={X}
                            label="Aramayı temizle"
                            size="sm"
                            onClick={() => setDiscoverSearch('')}
                          />
                        ) : undefined
                      }
                    />
                  </div>
                </div>

                {discoverError && (
                  <div
                    role="alert"
                    className="rounded-[var(--orb-radius-lg)] border border-[var(--orb-danger)] bg-[var(--orb-danger-soft)] px-3.5 py-2.5 text-xs text-[var(--orb-danger-text)] flex items-center justify-between gap-2"
                  >
                    <span>{discoverError}</span>
                    <IconButton
                      icon={X}
                      label="Hatayı kapat"
                      size="sm"
                      onClick={() => setDiscoverError(null)}
                    />
                  </div>
                )}

                {filteredDiscover.length === 0 ? (
                  discoverSearch.trim() ? (
                    <OrbitSearchEmptyState
                      query={discoverSearch}
                      onClear={() => setDiscoverSearch('')}
                    />
                  ) : (
                    <OrbitEmptyState
                      pose="orbit"
                      title="Henüz keşfedilebilir topluluk yok."
                      description="Kendi topluluğunu kurarak Orbit keşif vitrininde ilk sırayı alabilirsin."
                    />
                  )
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {filteredDiscover.map((srv) => {
                      const joined = joinedServerIds.includes(srv.id);
                      const isBusy = joiningServerId === srv.id;
                      const bannerGrad =
                        ORBIT_BANNER_PRESETS.find((b) => b.id === srv.bannerStyle)?.grad ||
                        srv.iconColor;
                      return (
                        <Card
                          key={srv.id}
                          padding="none"
                          surface="surface"
                          className="overflow-hidden flex flex-col justify-between"
                        >
                          <div>
                            <div className={`relative h-20 bg-gradient-to-br ${bannerGrad} overflow-hidden`}>
                              {srv.bannerUrl && (
                                <img
                                  src={srv.bannerUrl}
                                  alt={`${srv.name} afişi`}
                                  referrerPolicy="no-referrer"
                                  className="absolute inset-0 w-full h-full object-cover"
                                />
                              )}
                              <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/10" />
                            </div>
                            <div className="px-4 pb-4 -mt-6 relative z-10 space-y-3">
                              <div className="flex items-end gap-3">
                                <div
                                  className={`w-12 h-12 rounded-[var(--orb-radius-lg)] bg-gradient-to-br ${srv.iconColor} ring-4 ring-[var(--orb-bg-surface)] flex items-center justify-center text-base font-bold text-white shrink-0 overflow-hidden shadow-[var(--orb-shadow-2)]`}
                                >
                                  {srv.iconUrl ? (
                                    <img
                                      src={srv.iconUrl}
                                      alt={srv.name}
                                      referrerPolicy="no-referrer"
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    srv.initials
                                  )}
                                </div>
                                <div className="min-w-0 pb-0.5">
                                  <h3 className="text-base font-bold text-[var(--orb-text-primary)] truncate inline-flex items-center gap-1.5 max-w-full">
                                    {(srv.isVerified || srv.id === 'orbit-resmi') && (
                                      <OrbitVerifiedBadge
                                        variant={srv.id === 'orbit-resmi' ? 'official' : 'partner'}
                                        size="sm"
                                      />
                                    )}
                                    <span className="truncate">{srv.name}</span>
                                  </h3>
                                  <p className="text-xs text-[var(--orb-text-muted)] tabular-nums">
                                    {srv.onlineCount.toLocaleString('tr-TR')} Çevrim içi ·{' '}
                                    {srv.memberCount.toLocaleString('tr-TR')} Üye
                                  </p>
                                </div>
                              </div>
                              <p className="text-xs text-[var(--orb-text-muted)] leading-relaxed line-clamp-2">
                                {srv.description}
                              </p>
                            </div>
                          </div>

                          <div className="px-4 pb-4">
                            <Button
                              variant={joined ? 'secondary' : 'primary'}
                              size="sm"
                              fullWidth
                              loading={isBusy}
                              onClick={() => {
                                if (joined) {
                                  onEnterServer(srv.id);
                                } else {
                                  setDiscoverError(null);
                                  setJoiningServerId(srv.id);
                                  void joinServerViaInvite(profile, {
                                    code: srv.inviteCode,
                                    serverId: srv.id,
                                    serverName: srv.name,
                                    serverInitials: srv.initials,
                                    iconColor: srv.iconColor,
                                    iconUrl: srv.iconUrl,
                                    bannerStyle: srv.bannerStyle,
                                    bannerUrl: srv.bannerUrl,
                                    template: srv.template,
                                    verified: srv.isVerified,
                                    onlineCount: srv.onlineCount,
                                    memberCount: srv.memberCount,
                                    createdBy: srv.ownerUid,
                                  })
                                    .then(() => onEnterServer(srv.id))
                                    .catch((err) => {
                                      setDiscoverError(
                                        err instanceof Error && err.message
                                          ? err.message
                                          : `${srv.name} topluluğuna katılınamadı. Lütfen tekrar dene.`
                                      );
                                    })
                                    .finally(() => setJoiningServerId(null));
                                }
                              }}
                            >
                              {isBusy ? 'Katılınıyor...' : joined ? 'Sunucuyu Aç' : 'Topluluğa Katıl'}
                            </Button>
                          </div>
                        </Card>
                      );
                    })}
                  </div>
                )}
              </>
            );
          })()}

          {mode === 'quests' && (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <h2 className="text-xl font-bold text-[var(--orb-text-primary)]">
                    Görevler ve ORBS Ödülleri
                  </h2>
                  <p className="text-sm text-[var(--orb-text-muted)]">
                    Orbit görevlerini tamamlayarak ORBS kazan ve özel Görev Tamamlandı rozetini aç.
                  </p>
                </div>
                <OrbitBadgePill
                  badgeId="quest_completed"
                  onClick={() => setBetaBadgeModalOpen(true)}
                />
              </div>

              {shopNotice && (
                <div className="rounded-[var(--orb-radius-md)] border border-[var(--orb-border-subtle)] bg-[var(--orb-success-soft)] p-3 text-xs text-[var(--orb-success-text)]">
                  {shopNotice}
                </div>
              )}

              <Card padding="none" surface="surface" className="divide-y divide-[var(--orb-divider)] overflow-hidden">
                {QUEST_LIST.map((q) => {
                  const claimed = claimedQuests.includes(q.id);
                  return (
                    <div
                      key={q.id}
                      className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <p className="text-sm font-bold text-[var(--orb-text-primary)]">{q.title}</p>
                        <p className="text-xs text-[var(--orb-text-muted)]">{q.desc}</p>
                      </div>
                      <Button
                        variant={claimed ? 'secondary' : 'primary'}
                        size="sm"
                        disabled={claimed}
                        leftIcon={claimed ? Check : Coins}
                        onClick={() => void handleClaimQuest(q.id, q.reward)}
                      >
                        {claimed ? 'Ödül Alındı' : `+${q.reward} ORBS Al`}
                      </Button>
                    </div>
                  );
                })}
              </Card>
            </>
          )}

          {mode === 'shop' && (
            <>
              <div className="space-y-1">
                <h2 className="text-xl font-bold text-[var(--orb-text-primary)]">
                  Orbit Görünüm Mağazası
                </h2>
                <p className="text-sm text-[var(--orb-text-muted)]">
                  Profil kartın için çerçeve ve afiş görünümlerini ORBS ile özelleştir.
                </p>
              </div>

              {shopNotice && (
                <div
                  role="status"
                  className="rounded-[var(--orb-radius-lg)] border border-[var(--orb-border-subtle)] bg-[var(--orb-accent-soft)] px-3.5 py-2.5 text-xs text-[var(--orb-accent-text)] flex items-center justify-between gap-2.5"
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <Icon icon={CheckCircle2} size="sm" tone="accent" className="shrink-0" />
                    <span className="leading-relaxed">{shopNotice}</span>
                  </span>
                  <IconButton
                    icon={X}
                    label="Bildirimi kapat"
                    size="sm"
                    onClick={() => setShopNotice(null)}
                  />
                </div>
              )}

              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-[var(--orb-text-primary)]">
                  Avatar Çerçeveleri
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {SHOP_FRAMES.map((frame) => {
                    const equipped = profile.avatarFrame === frame.id;
                    const wishlisted = Boolean(profile.wishlistIds?.includes(frame.id));
                    return (
                      <Card
                        key={frame.id}
                        padding="md"
                        surface="surface"
                        className="flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <OrbitAvatar
                            avatarId={profile.avatarId}
                            customUrl={profile.customAvatarUrl}
                            displayName={profile.displayName}
                            size="md"
                            frame={frame.id}
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-[var(--orb-text-primary)] truncate">
                              {frame.name}
                            </p>
                            <p className="text-xs text-[var(--orb-text-muted)]">{frame.desc}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {frame.price > 0 && (
                            <IconButton
                              icon={Heart}
                              label={wishlisted ? 'İstek listesinden çıkar' : 'İstek listesine ekle'}
                              size="sm"
                              active={wishlisted}
                              onClick={() => void handleToggleWishlist(frame.id)}
                              className={wishlisted ? 'text-[var(--orb-danger-text)]' : ''}
                            />
                          )}
                          <Button
                            variant={equipped ? 'secondary' : 'primary'}
                            size="sm"
                            onClick={() => void handleEquipOrBuyFrame(frame.id, frame.price)}
                            className="tabular-nums"
                          >
                            {equipped ? 'Kullanımda' : frame.price === 0 ? 'Seç' : `${frame.price} ORBS`}
                          </Button>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-[var(--orb-text-primary)]">
                  Profil Afişleri
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {SHOP_BANNERS.map((banner) => {
                    const equipped = profile.bannerStyle === banner.id;
                    const wishlisted = Boolean(profile.wishlistIds?.includes(banner.id));
                    return (
                      <Card key={banner.id} padding="none" surface="surface" className="overflow-hidden">
                        <div className={`h-16 bg-gradient-to-r ${banner.grad}`} />
                        <div className="p-4 flex items-center justify-between gap-2">
                          <p className="text-sm font-bold text-[var(--orb-text-primary)] truncate">
                            {banner.name}
                          </p>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {banner.price > 0 && (
                              <IconButton
                                icon={Heart}
                                label={wishlisted ? 'İstek listesinden çıkar' : 'İstek listesine ekle'}
                                size="sm"
                                active={wishlisted}
                                onClick={() => void handleToggleWishlist(banner.id)}
                                className={wishlisted ? 'text-[var(--orb-danger-text)]' : ''}
                              />
                            )}
                            <Button
                              variant={equipped ? 'secondary' : 'primary'}
                              size="sm"
                              onClick={() => void handleEquipOrBuyBanner(banner.id, banner.price)}
                              className="tabular-nums"
                            >
                              {equipped ? 'Aktif' : banner.price === 0 ? 'Seç' : `${banner.price} ORBS`}
                            </Button>
                          </div>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {mode === 'wallet' && (
            <div className="space-y-6">
              <Card
                padding="none"
                surface="surface"
                className="flex flex-col sm:flex-row sm:items-stretch justify-between overflow-hidden divide-y sm:divide-y-0 sm:divide-x divide-[var(--orb-divider)]"
              >
                <div className="p-6 flex-1 space-y-2 flex flex-col justify-center">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--orb-warning-text)]">
                    <Icon icon={Wallet} size="sm" tone="warning" />
                    ORBS Cüzdanı
                  </span>
                  <p className="text-3xl font-bold text-[var(--orb-text-primary)] tabular-nums">
                    {formatOrbsBalance(currentOrbs)} ORBS
                  </p>
                  <p className="text-xs text-[var(--orb-text-muted)]">
                    Beta boyunca görevlerden ve topluluk etkinliklerinden kazanılır.
                  </p>
                </div>
                <div className="p-6 sm:w-80 bg-[var(--orb-bg-dock)]/60 space-y-2.5 flex flex-col justify-center">
                  <div className="flex items-center gap-2 text-[var(--orb-accent-text)] font-bold text-sm">
                    <Icon icon={Crown} size="sm" tone="warning" />
                    <span>Orbit NOVA</span>
                  </div>
                  <p className="text-xs text-[var(--orb-text-muted)]">
                    Özel altın profil çerçevesi, sınırlı simge temaları ve rozet ayrıcalığı.
                  </p>
                  <Button
                    variant="primary"
                    size="sm"
                    fullWidth
                    disabled={Boolean(profile.isNova)}
                    onClick={() => void handleActivateNova()}
                  >
                    {profile.isNova ? 'NOVA Üyeliğin Aktif ✓' : '1.000 ORBS ile NOVA Aç'}
                  </Button>
                </div>
              </Card>
              {shopNotice && (
                <div
                  role="status"
                  className="rounded-[var(--orb-radius-lg)] border border-[var(--orb-border-subtle)] bg-[var(--orb-accent-soft)] px-3.5 py-2.5 text-xs text-[var(--orb-accent-text)] flex items-center justify-between gap-2.5"
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <Icon icon={CheckCircle2} size="sm" tone="accent" className="shrink-0" />
                    <span className="leading-relaxed">{shopNotice}</span>
                  </span>
                  <IconButton
                    icon={X}
                    label="Bildirimi kapat"
                    size="sm"
                    onClick={() => setShopNotice(null)}
                  />
                </div>
              )}
            </div>
          )}

          {mode === 'beta' && (
            <div className="space-y-7">
              <Card padding="lg" surface="surface" className="space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
                  <div className="flex items-center gap-4">
                    <OrbitAvatar
                      avatarId={profile.avatarId}
                      customUrl={profile.customAvatarUrl}
                      displayName={profile.displayName}
                      size="lg"
                      frame={profile.avatarFrame}
                    />
                    <div className="space-y-1.5">
                      {(() => {
                        const cohort = profile.betaCohort || 'open_beta';
                        const total = Math.max(1, betaStats?.totalUsers || 1);
                        const holdersCount =
                          cohort === 'founding_beta'
                            ? betaStats?.foundingBetaCount ?? 1
                            : betaStats?.openBetaCount ?? 1;
                        const pct = ((holdersCount / total) * 100).toFixed(0);
                        return (
                          <OrbitBetaEmblem
                            cohort={cohort}
                            rarityLabel={`${holdersCount} kişi · %${pct}`}
                            onClick={() => setBetaBadgeModalOpen(true)}
                          />
                        );
                      })()}
                      <h2 className="text-xl font-bold text-[var(--orb-text-primary)]">
                        Hoş geldin, {profile.displayName}
                      </h2>
                      <p className="text-xs font-mono text-[var(--orb-text-muted)]">
                        @{profile.username}
                      </p>
                    </div>
                  </div>

                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => setBetaBadgeModalOpen(true)}
                    className="bg-[var(--orb-bg-dock)] hover:bg-[var(--orb-bg-hover)] rounded-[var(--orb-radius-lg)] px-4 py-3 text-left space-y-1 cursor-pointer shrink-0 border border-[var(--orb-border-strong)]"
                  >
                    <div className="flex items-center gap-2 text-xs font-bold text-[var(--orb-text-primary)]">
                      <Icon icon={Award} size="sm" tone="warning" />
                      <span>Rozet Nadirliği &amp; Sahipler</span>
                    </div>
                    <p className="text-xs text-[var(--orb-text-muted)] tabular-nums">
                      {betaStats?.foundingBetaCount ?? 1} Kurucu · {betaStats?.openBetaCount ?? 0} Açık
                      Beta üyesi
                    </p>
                  </motion.button>
                </div>
              </Card>

              <section className="space-y-4">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <h3 className="text-base font-bold text-[var(--orb-text-primary)] inline-flex items-center gap-2">
                    <Icon icon={MessageSquarePlus} size="sm" tone="accent" />
                    <span>Beta Geri Bildirimi Gönder</span>
                  </h3>
                  {onOpenCredits && (
                    <Button variant="secondary" size="sm" leftIcon={Trophy} onClick={onOpenCredits}>
                      Teşekkürler Duvarı
                    </Button>
                  )}
                </div>

                <AnimatePresence>
                  {feedbackNotice && (
                    <motion.div
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      className={`rounded-[var(--orb-radius-lg)] border border-[var(--orb-border-subtle)] p-3.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        feedbackNotice.type === 'success'
                          ? 'bg-[var(--orb-success-soft)] text-[var(--orb-success-text)]'
                          : 'bg-[var(--orb-danger-soft)] text-[var(--orb-danger-text)]'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <Icon
                          icon={feedbackNotice.type === 'success' ? CheckCircle2 : AlertCircle}
                          size="sm"
                          tone={feedbackNotice.type === 'success' ? 'success' : 'danger'}
                          className="shrink-0"
                        />
                        <span>{feedbackNotice.text}</span>
                      </div>
                      {feedbackNotice.type === 'success' && onOpenCredits && (
                        <Button variant="secondary" size="sm" onClick={onOpenCredits}>
                          Teşekkürler Duvarı’nı Gör
                        </Button>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>

                <form onSubmit={handleFeedbackSubmit}>
                  <Card padding="md" surface="surface" className="space-y-4">
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'feature', label: 'Özellik' },
                          { id: 'bug', label: 'Hata' },
                          { id: 'ui', label: 'Arayüz' },
                        ] as const
                      ).map((cat) => (
                        <Button
                          key={cat.id}
                          variant={feedbackCategory === cat.id ? 'primary' : 'secondary'}
                          size="sm"
                          onClick={() => setFeedbackCategory(cat.id)}
                        >
                          {cat.label}
                        </Button>
                      ))}
                    </div>
                    <Input
                      type="text"
                      maxLength={ORBIT_LIMITS.FEEDBACK_TITLE_MAX}
                      value={feedbackTitle}
                      onChange={(e) => setFeedbackTitle(e.target.value)}
                      placeholder="Başlık (Örn. Ses odalarına ekran kalitesi seçimi eklenebilir)"
                    />
                    <Textarea
                      rows={3}
                      maxLength={ORBIT_LIMITS.FEEDBACK_DETAILS_MAX}
                      value={feedbackDetails}
                      onChange={(e) => setFeedbackDetails(e.target.value)}
                      placeholder="Detayları açıkla..."
                    />
                    <Button
                      type="submit"
                      variant="primary"
                      size="sm"
                      loading={submittingFeedback}
                      leftIcon={Send}
                    >
                      {submittingFeedback ? 'Gönderiliyor...' : 'Gönder'}
                    </Button>
                  </Card>
                </form>

                {myFeedback.length > 0 && (
                  <Card padding="none" surface="surface" className="divide-y divide-[var(--orb-divider)] overflow-hidden">
                    {myFeedback.map((fb) => (
                      <div key={fb.id} className="p-4 flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <p className="text-sm font-semibold text-[var(--orb-text-primary)]">
                            {fb.title}
                          </p>
                          <p className="text-xs text-[var(--orb-text-muted)]">{fb.details}</p>
                        </div>
                        <IconButton
                          icon={Trash2}
                          label="Geri bildirimi sil"
                          tone="danger"
                          size="sm"
                          onClick={() => void deleteBetaFeedback(fb.id)}
                        />
                      </div>
                    ))}
                  </Card>
                )}
              </section>
            </div>
          )}
        </div>
      </div>

      <OrbitBetaBadgeModal
        open={betaBadgeModalOpen}
        cohort={profile.betaCohort || 'open_beta'}
        holderName={profile.displayName}
        initialBadgeId={mode === 'quests' ? 'quest_completed' : undefined}
        earnedBadgeIds={resolveUserOrbitBadges({
          profile,
          settings,
        })}
        onNavigateToQuests={() => onSelectMode?.('quests')}
        onClose={() => setBetaBadgeModalOpen(false)}
      />
    </div>
  );
}
