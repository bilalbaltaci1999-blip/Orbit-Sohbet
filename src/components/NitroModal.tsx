import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  Award,
  Check,
  CreditCard,
  Crown,
  Flame,
  Info,
  MessageSquare,
  MonitorPlay,
  ShieldCheck,
  SmilePlus,
  Sparkles,
  Upload,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import { apiFetch, ApiError } from '../client/api.ts';
import { useAuth } from '../client/AuthContext.tsx';
import { useToast } from '../client/ToastContext.tsx';
import {
  AVATAR_FRAMES,
  BUBBLE_STYLES,
  PROFILE_EFFECTS,
  type AvatarFrameKey,
  type BubbleStyleKey,
  type ProfileEffectKey,
} from '../shared/badges.ts';
import type { NitroOverview, UserProfile, UserSettings } from '../shared/types.ts';
import { NitroBadge } from './BotBadge.tsx';
import { ProfileBannerSurface, UserAvatar } from './UserAvatar.tsx';

const NOVA_SHOWCASE_FRAMES: AvatarFrameKey[] = [
  'nova_singularity',
  'eclipse_halo',
  'quantum_prism',
  'stardust_crown',
];

const NOVA_SHOWCASE_EFFECTS: ProfileEffectKey[] = [
  'starfall',
  'supernova_glow',
  'comet_trail',
  'electric_arc',
];

const NOVA_SHOWCASE_BUBBLES: BubbleStyleKey[] = [
  'nova_pulse',
  'aurora_glass',
  'nebula_shimmer',
  'cyber_edge',
];

export function NitroModal({
  activeServerId,
  activeServerName,
  onClose,
  onServerUpdated,
}: {
  activeServerId?: string;
  activeServerName?: string;
  onClose: () => void;
  onServerUpdated?: () => void;
}) {
  const { profile: me, settings, updateProfileState, updateSettingsState } = useAuth();
  const { showToast } = useToast();
  const [overview, setOverview] = useState<NitroOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [applyingLook, setApplyingLook] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<'monthly' | 'yearly'>('yearly');
  const [checkoutNotice, setCheckoutNotice] = useState<string | null>(null);

  const [previewFrame, setPreviewFrame] = useState<AvatarFrameKey>(
    NOVA_SHOWCASE_FRAMES.includes(me?.avatarFrame || 'none') ? me!.avatarFrame : 'nova_singularity'
  );
  const [previewEffect, setPreviewEffect] = useState<ProfileEffectKey>(
    NOVA_SHOWCASE_EFFECTS.includes(me?.profileEffect || 'none') ? me!.profileEffect! : 'starfall'
  );
  const [previewBubble, setPreviewBubble] = useState<BubbleStyleKey>(
    NOVA_SHOWCASE_BUBBLES.includes(settings?.bubbleStyle || 'modern')
      ? settings!.bubbleStyle!
      : 'nova_pulse'
  );

  const loadOverview = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<NitroOverview>('/nitro/status');
      setOverview(res);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadOverview();
  }, []);

  const handleStartTrial = async () => {
    setBusy(true);
    setCheckoutNotice(null);
    try {
      const res = await apiFetch<{ ok: boolean; trialDays: number; expiresAt: string; profile: UserProfile }>(
        '/nitro/trial',
        { method: 'POST' }
      );
      if (res.profile) {
        updateProfileState(res.profile);
      }
      await loadOverview();
      onServerUpdated?.();
      showToast(`${res.trialDays} günlük ücretsiz Orbit Nova denemeniz başlatıldı!`, 'success');
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Ücretsiz deneme başlatılamadı.';
      setCheckoutNotice(msg);
      showToast(msg, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCheckout = async () => {
    setBusy(true);
    setCheckoutNotice(null);
    try {
      const res = await apiFetch<{ url: string; sessionId: string }>('/nitro/checkout', {
        method: 'POST',
        body: JSON.stringify({ plan: selectedPlan }),
      });
      if (res.url) {
        window.location.href = res.url;
        return;
      }
      showToast('Ödeme sayfası URL adresi alınamadı.', 'error');
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Ödeme oturumu başlatılamadı.';
      setCheckoutNotice(msg);
      showToast(msg, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async () => {
    setBusy(true);
    try {
      const res = await apiFetch<{ profile: UserProfile }>('/nitro/cancel', { method: 'POST' });
      updateProfileState(res.profile);
      await loadOverview();
      onServerUpdated?.();
      showToast('Orbit Nova aboneliği sonlandırıldı.', 'info');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Orbit Nova iptal edilemedi.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleBoost = async (boosted: boolean) => {
    if (!activeServerId) return;
    setBusy(true);
    try {
      const res = await apiFetch<{ boostCount: number }>(`/nitro/boost/${activeServerId}`, {
        method: boosted ? 'DELETE' : 'POST',
      });
      await loadOverview();
      onServerUpdated?.();
      showToast(
        boosted
          ? 'Yörünge Koruyucusu desteğiniz geri çekildi.'
          : `${activeServerName || 'Sunucu'} için Yörünge Koruyucusu aktif edildi! (${res.boostCount} Koruyucu)`,
        boosted ? 'info' : 'success'
      );
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Yörünge Koruyucusu işlemi başarısız.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleApplyNovaLook = async () => {
    if (!overview?.isNitro) return;
    setApplyingLook(true);
    try {
      const [profRes, setRes] = await Promise.all([
        apiFetch<{ profile: UserProfile }>('/users/me/profile', {
          method: 'PATCH',
          body: JSON.stringify({
            avatarFrame: previewFrame,
            profileEffect: previewEffect,
          }),
        }),
        apiFetch<{ settings: UserSettings }>('/users/me/settings', {
          method: 'PATCH',
          body: JSON.stringify({
            bubbleStyle: previewBubble,
          }),
        }),
      ]);
      updateProfileState(profRes.profile);
      updateSettingsState(setRes.settings);
      showToast('Seçilen Orbit Nova görünümü profilinize uygulandı!', 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Görünüm uygulanamadı.', 'error');
    } finally {
      setApplyingLook(false);
    }
  };

  const isBoostedThisServer = Boolean(activeServerId && overview?.boostedServerIds.includes(activeServerId));

  const perks = [
    {
      icon: Upload,
      color: 'text-[#C084FC]',
      title: '50 MB Yüksek Kapasiteli Yükleme',
      desc: 'Standart 10 MB sınırı yerine yüksek çözünürlüklü video, GIF ve dosya paylaşımı.',
    },
    {
      icon: SmilePlus,
      color: 'text-[#22C55E]',
      title: 'Tüm Sunucu Emojileri Her Yerde',
      desc: 'Üyesi olduğun tüm sunuculardaki özel emojileri herhangi bir kanalda veya DM’de kullan.',
    },
    {
      icon: Sparkles,
      color: 'text-[#F59E0B]',
      title: 'Hareketli Çerçeveler & Profil Efektleri',
      desc: 'Nova Tekilliği, Güneş Tutulması, Yıldız Yağmuru ve Süpernova Işıması gibi animasyonlu süslemeler.',
    },
    {
      icon: MessageSquare,
      color: 'text-[#F472B6]',
      title: 'Hareketli Nova Sohbet Baloncukları',
      desc: 'Mesajların sohbet akışında Nova Nabız, Aurora Cam, Nebula Işıltısı veya Siber Çizgi ile parlasın.',
    },
    {
      icon: MonitorPlay,
      color: 'text-[#38BDF8]',
      title: '1080p 60 FPS HD Canlı Yayın',
      desc: 'Sesli kanallarda ultra akıcı 1080p 60 FPS ekran yayını ve sistem sesi aktarımı.',
    },
    {
      icon: ShieldCheck,
      color: 'text-[#EC4899]',
      title: '2 Adet Yörünge Koruyucusu Hakkı',
      desc: 'Sevdiğin sunuculara Yörünge Koruyucusu desteği vererek seviye atlat ve özel rozet kazan.',
    },
  ];

  const guardianLevels = [
    {
      level: 1,
      required: 2,
      title: 'Koruyucu Seviye 1',
      perks: '128 kbps net ses kalitesi, 50 özel emoji slotu ve özel sunucu etiketi.',
      accent: 'from-violet-500/20 to-fuchsia-500/10 border-violet-500/35 text-violet-300',
    },
    {
      level: 2,
      required: 5,
      title: 'Koruyucu Seviye 2',
      perks: '1080p 60 FPS canlı yayın desteği, sunucu banner afişi ve 100 emoji slotu.',
      accent: 'from-fuchsia-500/20 to-pink-500/10 border-fuchsia-500/35 text-fuchsia-300',
    },
    {
      level: 3,
      required: 10,
      title: 'Koruyucu Seviye 3',
      perks: '256 kbps stüdyo ses, 250 emoji slotu ve öncelikli Yörünge Koruyucusu rozeti.',
      accent: 'from-amber-500/20 to-rose-500/10 border-amber-500/35 text-amber-300',
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-6"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl max-h-[92dvh] rounded-2xl bg-white dark:bg-[#121320] border border-[#A855F7]/35 shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Calm Cosmic Header */}
        <div className="relative overflow-hidden px-6 py-5 bg-gradient-to-r from-[#3B1D7A] via-[#5B21B6] to-[#1E293B] text-white flex items-start justify-between gap-3 border-b border-white/10">
          <div className="relative z-10 space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wider uppercase text-violet-200">
              <Sparkles className="w-3.5 h-3.5" />
              Orbit Nova · Üst Düzey Deneyim
            </div>
            <h3 className="text-xl sm:text-2xl font-bold font-display">
              Profilini, Sohbetini ve Topluluğunu Zirveye Taşı
            </h3>
            <p className="text-xs text-white/85 max-w-xl">
              Hareketli avatar çerçeveleri, yıldız yağmuru profil efektleri, animasyonlu sohbet baloncukları, 1080p 60 FPS yayın ve Yörünge Koruyucusu ayrıcalıkları.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="relative z-10 p-2 rounded-lg bg-black/25 hover:bg-black/40 text-white shrink-0 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {loading || !overview ? (
            <div className="py-12 text-center text-sm text-slate-500 dark:text-[#A1A1B5]">
              Orbit Nova bilgileri yükleniyor...
            </div>
          ) : (
            <>
              {/* Current Subscription Status */}
              <div
                className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
                  overview.isNitro
                    ? 'border-[#A855F7]/45 bg-gradient-to-r from-[#7C3AED]/15 via-fuchsia-500/10 to-cyan-500/10'
                    : 'border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#10111B]'
                }`}
              >
                <div className="space-y-1">
                  <div className="text-sm font-bold flex items-center gap-2 flex-wrap">
                    <Crown className={`w-4 h-4 ${overview.isNitro ? 'text-[#F0ABFC]' : 'text-slate-400'}`} />
                    <span>{overview.isNitro ? 'Orbit Nova Aktif' : 'Standart ORBIT Hesabı'}</span>
                    {overview.isNitro && <NitroBadge />}
                    {overview.trialActive && (
                      <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/35 text-emerald-400 text-[10px] font-bold">
                        Ücretsiz Deneme
                      </span>
                    )}
                    {me?.isFounder && (
                      <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/35 text-amber-400 text-[10px] font-bold">
                        Kurucu Süresiz Nova
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-[#A1A1B5] tabular-nums">
                    Yükleme Limiti: <strong className="text-[#C084FC]">{overview.maxUploadMb} MB</strong>
                    <span className="mx-1.5">·</span>
                    Yörünge Koruyucusu: <strong>{overview.boostedServerIds.length} Sunucu</strong>
                    {overview.isNitro && overview.nitroExpiresAt && !me?.isFounder && (
                      <>
                        <span className="mx-1.5">·</span>
                        Geçerlilik:{' '}
                        <strong>{new Date(overview.nitroExpiresAt).toLocaleDateString('tr-TR')}</strong>
                      </>
                    )}
                  </p>
                </div>

                {overview.isNitro && !me?.isFounder && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleCancel()}
                    className="h-9 px-4 rounded-xl border border-[#EF4444]/40 text-[#EF4444] hover:bg-[#EF4444]/10 text-xs font-semibold transition-colors"
                  >
                    Nova&apos;yı İptal Et
                  </button>
                )}
              </div>

              {/* 1st Month Free Trial Banner */}
              {!overview.isNitro && overview.trialEnabled && (
                <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-emerald-500 dark:text-emerald-300">
                        İlk {overview.trialDays || 30} Gün Ücretsiz Orbit Nova Denemesi
                      </span>
                      <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 text-[10px] font-semibold">
                        Kartsız Başlat
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-[#CBD5E1] leading-relaxed">
                      {overview.trialAvailable
                        ? `Hesap ve e-posta başına bir kez geçerlidir. Kart bilgisi girmeden ${overview.trialDays || 30} gün boyunca tüm Nova özelliklerini deneyin; süre bitiminde otomatik ücret çekilmez.`
                        : 'Ücretsiz deneme hakkınız bu hesap veya e-posta adresi için daha önce kullanılmış.'}
                    </p>
                  </div>
                  {overview.trialAvailable && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleStartTrial()}
                      className="h-10 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-bold shrink-0 transition-colors"
                    >
                      {busy ? 'Başlatılıyor...' : `İlk ${overview.trialDays || 30} Günü Ücretsiz Başlat`}
                    </button>
                  )}
                </div>
              )}

              {/* Interactive Live Orbit Nova Cosmetics Showcase */}
              <div className="rounded-2xl border border-[#A855F7]/30 bg-slate-50/70 dark:bg-[#10111B] p-4 space-y-4">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#7C3AED] dark:text-[#C084FC] flex items-center gap-1.5">
                      <Wand2 className="w-3.5 h-3.5" />
                      Canlı Orbit Nova Görünüm Stüdyosu
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5] mt-0.5">
                      Hareketli avatar çerçevelerini, profil efektlerini ve animasyonlu sohbet baloncuklarını canlı test et.
                    </p>
                  </div>
                  {overview.isNitro && (
                    <button
                      type="button"
                      disabled={applyingLook}
                      onClick={() => void handleApplyNovaLook()}
                      className="h-9 px-3.5 rounded-xl bg-gradient-to-r from-[#7C3AED] to-fuchsia-600 hover:opacity-95 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm"
                    >
                      <Check className="w-3.5 h-3.5" />
                      {applyingLook ? 'Uygulanıyor...' : 'Bu Görünümü Uygula'}
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
                  {/* Live Interactive Preview Card */}
                  <div className="rounded-2xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#151522] overflow-hidden flex flex-col justify-between">
                    <div>
                      <ProfileBannerSurface
                        bannerUrl={me?.bannerUrl}
                        bannerPreset={me?.bannerPreset && me.bannerPreset !== 'none' ? me.bannerPreset : 'supernova'}
                        bannerColor={me?.bannerColor || '#7C3AED'}
                        profileEffect={previewEffect}
                        className="h-24"
                      >
                        <span className="relative z-10 float-right m-2.5 px-2 py-0.5 rounded-md bg-black/50 backdrop-blur-sm text-[10px] font-semibold text-white">
                          Canlı Önizleme
                        </span>
                      </ProfileBannerSurface>
                      <div className="px-4 pb-3 -mt-7 flex items-end gap-3 relative z-10">
                        <div className="ring-4 ring-white dark:ring-[#151522] rounded-full">
                          <UserAvatar
                            src={me?.avatarUrl}
                            name={me?.displayName || 'Orbit Üyesi'}
                            status="online"
                            frame={previewFrame}
                            size="xl"
                          />
                        </div>
                        <div className="pb-1 min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-sm font-bold font-display truncate">
                              {me?.displayName || 'Nova Üyesi'}
                            </span>
                            <NitroBadge />
                          </div>
                          <p className="text-[11px] font-mono text-slate-400">
                            @{me?.username || 'nova'}#{me?.discriminator || '0001'}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Live Animated Bubble Sample */}
                    <div className="px-4 pb-4 pt-2 border-t border-slate-200/80 dark:border-[#29293D]/80 space-y-1.5">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Hareketli Sohbet Baloncuğu Önizlemesi
                      </p>
                      <div className={`orbit-bubble-${previewBubble} text-xs text-slate-800 dark:text-[#F8FAFC]`}>
                        <div className="flex items-center gap-1.5 mb-0.5">
                          <span className="font-semibold text-[#C084FC]">{me?.displayName || 'Nova Üyesi'}</span>
                          <NitroBadge />
                          <span className="text-[10px] text-slate-400 tabular-nums">Şimdi</span>
                        </div>
                        <p>Orbit Nova ile sohbet baloncukları, çerçeveler ve yayın kalitesi bambaşka seviyede!</p>
                      </div>
                    </div>
                  </div>

                  {/* Interactive Selectors */}
                  <div className="space-y-3 text-xs">
                    <div className="space-y-1.5">
                      <p className="font-semibold text-slate-600 dark:text-[#A1A1B5]">1. Nova Avatar Çerçevesi</p>
                      <div className="grid grid-cols-2 gap-1.5">
                        {NOVA_SHOWCASE_FRAMES.map((fk) => {
                          const meta = AVATAR_FRAMES.find((f) => f.key === fk);
                          if (!meta) return null;
                          return (
                            <button
                              key={fk}
                              type="button"
                              onClick={() => setPreviewFrame(fk)}
                              className={`p-2 rounded-xl border text-left flex items-center gap-2 transition-colors ${
                                previewFrame === fk
                                  ? 'border-[#A855F7] bg-[#7C3AED]/15 text-[#7C3AED] dark:text-white'
                                  : 'border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]'
                              }`}
                            >
                              <span
                                className="w-3 h-3 rounded-full shrink-0"
                                style={{ backgroundColor: meta.swatch }}
                              />
                              <span className="truncate font-medium">{meta.label.replace(' (Nova)', '')}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <p className="font-semibold text-slate-600 dark:text-[#A1A1B5]">2. Nova Profil Efekti</p>
                      <div className="grid grid-cols-2 gap-1.5">
                        {NOVA_SHOWCASE_EFFECTS.map((ek) => {
                          const meta = PROFILE_EFFECTS.find((e) => e.key === ek);
                          if (!meta) return null;
                          return (
                            <button
                              key={ek}
                              type="button"
                              onClick={() => setPreviewEffect(ek)}
                              className={`p-2 rounded-xl border text-left transition-colors ${
                                previewEffect === ek
                                  ? 'border-[#A855F7] bg-[#7C3AED]/15 text-[#7C3AED] dark:text-white'
                                  : 'border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]'
                              }`}
                            >
                              <span className="block truncate font-medium">{meta.label.replace(' (Nova)', '')}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <p className="font-semibold text-slate-600 dark:text-[#A1A1B5]">3. Hareketli Sohbet Baloncuğu</p>
                      <div className="grid grid-cols-2 gap-1.5">
                        {NOVA_SHOWCASE_BUBBLES.map((bk) => {
                          const meta = BUBBLE_STYLES.find((b) => b.key === bk);
                          if (!meta) return null;
                          return (
                            <button
                              key={bk}
                              type="button"
                              onClick={() => setPreviewBubble(bk)}
                              className={`p-2 rounded-xl border text-left transition-colors ${
                                previewBubble === bk
                                  ? 'border-fuchsia-500 bg-fuchsia-500/15 text-fuchsia-600 dark:text-white'
                                  : 'border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]'
                              }`}
                            >
                              <span className="block truncate font-medium">{meta.label.replace(' (Nova)', '')}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Monthly / Yearly Paid Plan Selector */}
              {!overview.isNitro && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5]">
                      Orbit Nova Planı Seçin
                    </h4>
                    <span className="text-[11px] text-[#22C55E] font-semibold">Yıllık planda %17 tasarruf</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setSelectedPlan('monthly')}
                      className={`text-left p-4 rounded-2xl border transition-all ${
                        selectedPlan === 'monthly'
                          ? 'border-[#A855F7] bg-[#7C3AED]/12 ring-2 ring-[#A855F7]/25'
                          : 'border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#10111B] hover:border-[#A855F7]/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-700 dark:text-[#F8FAFC]">Aylık Orbit Nova</span>
                        <span className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">Esnek fatura</span>
                      </div>
                      <p className="text-2xl font-bold font-display font-mono tabular-nums mt-2 text-[#C084FC]">
                        {overview.monthlyPriceLabel}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5] mt-1">
                        Her ay yenilenir, dilediğin an iptal edebilirsin.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSelectedPlan('yearly')}
                      className={`text-left p-4 rounded-2xl border transition-all relative ${
                        selectedPlan === 'yearly'
                          ? 'border-[#A855F7] bg-[#7C3AED]/15 ring-2 ring-[#A855F7]/30'
                          : 'border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#10111B] hover:border-[#A855F7]/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-700 dark:text-[#F8FAFC]">Yıllık Orbit Nova</span>
                        <span className="text-[11px] font-bold text-[#22C55E]">2 Ay Hediye</span>
                      </div>
                      <p className="text-2xl font-bold font-display font-mono tabular-nums mt-2 text-[#C084FC]">
                        {overview.yearlyPriceLabel}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5] mt-1">
                        Yıllık tek ödeme ile kesintisiz Orbit Nova ve tüm ayrıcalıklar.
                      </p>
                    </button>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
                    <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">
                      Ücretsiz deneme kartsızdır ve kendiliğinden sona erer. Ücretli planları dilediğiniz an iptal edebilirsiniz.
                    </p>
                    <button
                      type="button"
                      disabled={busy || !overview.priceConfigured}
                      onClick={() => void handleCheckout()}
                      className="w-full sm:w-auto h-11 px-6 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors shrink-0"
                    >
                      <CreditCard className="w-4 h-4" />
                      {busy
                        ? 'Ödeme Sayfasına Yönlendiriliyor...'
                        : !overview.priceConfigured
                        ? 'Ödeme Altyapısı Bekleniyor'
                        : selectedPlan === 'yearly'
                        ? `Yıllık Orbit Nova Başlat (${overview.yearlyPriceLabel})`
                        : `Aylık Orbit Nova Başlat (${overview.monthlyPriceLabel})`}
                    </button>
                  </div>
                </div>
              )}

              {(!overview.priceConfigured || checkoutNotice || overview.checkoutNote) && (
                <div className="rounded-xl border border-[#F59E0B]/35 bg-[#F59E0B]/10 p-3.5 text-xs text-amber-800 dark:text-[#F59E0B] flex items-start gap-2.5">
                  <Info className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-semibold">
                      {checkoutNotice ||
                        (!overview.priceConfigured
                          ? 'Ücretli kart ödemesi şu anda aktif değil.'
                          : 'Abonelik & Ödeme Bilgilendirmesi')}
                    </p>
                    <p className="text-[11px] opacity-90 leading-relaxed">
                      {overview.checkoutNote ||
                        'Stripe ödeme anahtarları (STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, STRIPE_NITRO_PRICE_ID) tanımlanmadığı için kart tahsilatı kapalıdır. Türkiye’de TL sanal POS için üye işyeri başvurusu sonrasında iyzico veya PayTR entegrasyonu eklenmesi önerilir; şu an ilk ay ücretsiz denemeyi güvenle kullanabilirsiniz.'}
                    </p>
                  </div>
                </div>
              )}

              {/* Orbit Nova Perks Grid */}
              <div className="space-y-2.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5]">
                  Orbit Nova Ayrıcalıkları
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {perks.map((perk) => {
                    const Icon = perk.icon;
                    return (
                      <div
                        key={perk.title}
                        className="rounded-xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#19192A]/70 p-3.5 flex items-start gap-3"
                      >
                        <div className="w-9 h-9 rounded-xl bg-white dark:bg-[#10111B] border border-slate-200 dark:border-[#29293D] flex items-center justify-center shrink-0">
                          <Icon className={`w-4 h-4 ${perk.color}`} />
                        </div>
                        <div className="space-y-0.5 min-w-0">
                          <p className="text-xs font-bold flex items-center gap-1.5">
                            <span>{perk.title}</span>
                            {overview.isNitro && <Check className="w-3.5 h-3.5 text-[#22C55E] shrink-0" />}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5] leading-relaxed">{perk.desc}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Yörünge Koruyucusu (Level 1-3) Showcase */}
              <div className="space-y-3 rounded-2xl border border-fuchsia-500/25 bg-gradient-to-br from-[#7C3AED]/10 via-transparent to-fuchsia-500/10 p-4">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-fuchsia-400 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4" />
                      Yörünge Koruyucusu Seviye Sistemi
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5] mt-0.5">
                      Topluluk sunucularına destek olarak yeni ses, yayın ve emoji kademelerinin kilidini aç.
                    </p>
                  </div>
                  <Award className="w-4 h-4 text-fuchsia-400 shrink-0" />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {guardianLevels.map((gl) => (
                    <div
                      key={gl.level}
                      className={`rounded-xl border bg-gradient-to-br p-3 space-y-1 ${gl.accent}`}
                    >
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span>{gl.title}</span>
                        <span className="font-mono text-[10px] tabular-nums">{gl.required} Koruyucu</span>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-[#CBD5E1] leading-snug">{gl.perks}</p>
                    </div>
                  ))}
                </div>

                {activeServerId && (
                  <div className="rounded-xl border border-[#A855F7]/30 bg-white/80 dark:bg-[#10111B] p-3.5 flex items-center justify-between gap-3 flex-wrap">
                    <div>
                      <p className="text-xs font-bold flex items-center gap-1.5">
                        <Zap className="w-4 h-4 text-[#C084FC]" />
                        {activeServerName || 'Bu Sunucu'} · Yörünge Koruyucusu
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5] mt-0.5">
                        {!overview.isNitro
                          ? 'Yörünge Koruyucusu desteği için aktif Orbit Nova aboneliği gerekir.'
                          : isBoostedThisServer
                          ? 'Bu sunucuda aktif Yörünge Koruyucusu desteğiniz bulunuyor.'
                          : 'Nova hakkını bu sunucuya aktararak Yörünge Koruyucusu rozeti ve seviye kazandırabilirsin.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy || !overview.isNitro}
                      onClick={() => void handleToggleBoost(isBoostedThisServer)}
                      className={`h-9 px-4 rounded-xl text-xs font-semibold disabled:opacity-45 transition-colors ${
                        isBoostedThisServer
                          ? 'border border-[#EF4444]/40 text-[#EF4444] hover:bg-[#EF4444]/10'
                          : 'bg-gradient-to-r from-[#7C3AED] to-fuchsia-600 hover:opacity-95 text-white'
                      }`}
                    >
                      {isBoostedThisServer ? 'Koruyucu Desteğini Çek' : 'Yörünge Koruyucusu Ol'}
                    </button>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </motion.div>
    </div>
  );
}
