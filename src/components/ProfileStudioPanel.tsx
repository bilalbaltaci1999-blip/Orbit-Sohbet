import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Award,
  Check,
  ChevronDown,
  Crown,
  Edit3,
  Eye,
  Globe,
  ImagePlus,
  Layers,
  Lock,
  Palette,
  RotateCcw,
  Save,
  Server as ServerIcon,
  Sparkles,
  Tag,
  Trash2,
  Type,
  Upload,
  User as UserIcon,
  X,
} from 'lucide-react';
import { apiFetch, ApiError, resolveMediaUrl } from '../client/api.ts';
import { useAuth } from '../client/AuthContext.tsx';
import { useToast } from '../client/ToastContext.tsx';
import {
  AVATAR_FRAMES,
  BANNER_PRESETS,
  CARD_FRAME_STYLES,
  DISPLAY_NAME_STYLES,
  NAMEPLATE_STYLES,
  PROFILE_EFFECTS,
  calculateLevelFromXp,
  type AvatarFrameKey,
  type BannerPresetKey,
  type CardFrameStyleKey,
  type DisplayNameStyleKey,
  type NameplateStyleKey,
  type ProfileEffectKey,
} from '../shared/badges.ts';
import { evaluateDisplayNameRules } from '../shared/nameRules.ts';
import type { UserProfile } from '../shared/types.ts';
import { BadgeGlyph } from './BadgeStrip.tsx';
import {
  DisplayNameText,
  ProfileBannerSurface,
  ProfileNameplateSurface,
  UserAvatar,
} from './UserAvatar.tsx';

interface ServerProfileEntry {
  serverId: string;
  serverName: string;
  iconUrl: string | null;
  badgeLabel: string;
  badgeColor: string;
  nickname: string | null;
  joinedAt: string;
  serverPronouns: string;
  serverBio: string;
  serverAvatarFrame: AvatarFrameKey | 'inherit';
  serverProfileEffect: ProfileEffectKey | 'inherit';
  serverNameplateStyle: NameplateStyleKey | 'inherit';
  serverDisplayNameStyle: DisplayNameStyleKey | 'inherit';
  serverCardFrameStyle: CardFrameStyleKey | 'inherit';
}

type CosmeticDrawerKey = 'avatarFrame' | 'profileEffect' | 'cardFrame' | 'nameplate' | 'serverTag' | 'badges' | null;

const QUICK_BANNER_COLORS = [
  '#7C3AED',
  '#4F46E5',
  '#0EA5E9',
  '#10B981',
  '#EC4899',
  '#F59E0B',
  '#EF4444',
  '#321D23',
];

const QUICK_PRONOUNS = ['o / ona', 'he / him', 'she / her', 'they / them'];

const QUICK_STATUSES = [
  '🚀 Yörüngede üretiyor',
  '🎧 Müzik & odaklanma',
  '🎮 Oyunda',
  '☕ Mola',
];

export function ProfileStudioPanel({
  initialScope = 'global',
  initialServerId,
  onOpenNitro,
  onOpenBadges,
  onServerProfileSaved,
}: {
  initialScope?: 'global' | 'server';
  initialServerId?: string;
  onOpenNitro?: () => void;
  onOpenBadges?: () => void;
  onServerProfileSaved?: (serverId: string) => void;
}) {
  const { profile, updateProfileState } = useAuth();
  const { showToast } = useToast();

  const avatarInputRef = useRef<HTMLInputElement>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);

  const [scope, setScope] = useState<'global' | 'server'>(initialScope);
  const [novaPreviewMode, setNovaPreviewMode] = useState(false);
  const [openDrawer, setOpenDrawer] = useState<CosmeticDrawerKey>('avatarFrame');
  const [actionSheet, setActionSheet] = useState<'avatar' | 'banner' | null>(null);

  // Global draft states
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [displayNameStyle, setDisplayNameStyle] = useState<DisplayNameStyleKey>(profile?.displayNameStyle || 'default');
  const [pronouns, setPronouns] = useState(profile?.pronouns || '');
  const [customStatus, setCustomStatus] = useState(profile?.customStatus || '');
  const [bio, setBio] = useState(profile?.bio || '');
  const [websiteUrl, setWebsiteUrl] = useState(profile?.websiteUrl || '');
  const [bannerColor, setBannerColor] = useState(profile?.bannerColor || '#7C3AED');
  const [bannerPreset, setBannerPreset] = useState<BannerPresetKey>(profile?.bannerPreset || 'none');
  const [avatarFrame, setAvatarFrame] = useState<AvatarFrameKey>(profile?.avatarFrame || 'none');
  const [profileEffect, setProfileEffect] = useState<ProfileEffectKey>(profile?.profileEffect || 'none');
  const [nameplateStyle, setNameplateStyle] = useState<NameplateStyleKey>(profile?.nameplateStyle || 'none');
  const [cardFrameStyle, setCardFrameStyle] = useState<CardFrameStyleKey>(profile?.cardFrameStyle || 'none');
  const [featuredServerId, setFeaturedServerId] = useState<string | null>(profile?.featuredServerId || null);
  const [showcaseBadges, setShowcaseBadges] = useState<string[]>(profile?.showcaseBadges || []);

  const [avatarUploading, setAvatarUploading] = useState(false);
  const [bannerUploading, setBannerUploading] = useState(false);
  const [savingGlobal, setSavingGlobal] = useState(false);

  // Per-server profiles state
  const [serverProfiles, setServerProfiles] = useState<ServerProfileEntry[]>([]);
  const [loadingServers, setLoadingServers] = useState(false);
  const [selectedServerId, setSelectedServerId] = useState<string>(initialServerId || '');
  const [srvNickname, setSrvNickname] = useState('');
  const [srvPronouns, setSrvPronouns] = useState('');
  const [srvBio, setSrvBio] = useState('');
  const [srvAvatarFrame, setSrvAvatarFrame] = useState<AvatarFrameKey | 'inherit'>('inherit');
  const [srvProfileEffect, setSrvProfileEffect] = useState<ProfileEffectKey | 'inherit'>('inherit');
  const [srvNameplateStyle, setSrvNameplateStyle] = useState<NameplateStyleKey | 'inherit'>('inherit');
  const [srvDisplayNameStyle, setSrvDisplayNameStyle] = useState<DisplayNameStyleKey | 'inherit'>('inherit');
  const [srvCardFrameStyle, setSrvCardFrameStyle] = useState<CardFrameStyleKey | 'inherit'>('inherit');
  const [savingServer, setSavingServer] = useState(false);

  useEffect(() => {
    setScope(initialScope);
  }, [initialScope]);

  useEffect(() => {
    if (initialServerId) setSelectedServerId(initialServerId);
  }, [initialServerId]);

  useEffect(() => {
    if (!profile) return;
    setDisplayName(profile.displayName || '');
    setDisplayNameStyle(profile.displayNameStyle || 'default');
    setPronouns(profile.pronouns || '');
    setCustomStatus(profile.customStatus || '');
    setBio(profile.bio || '');
    setWebsiteUrl(profile.websiteUrl || '');
    setBannerColor(profile.bannerColor || '#7C3AED');
    setBannerPreset(profile.bannerPreset || 'none');
    setAvatarFrame(profile.avatarFrame || 'none');
    setProfileEffect(profile.profileEffect || 'none');
    setNameplateStyle(profile.nameplateStyle || 'none');
    setCardFrameStyle(profile.cardFrameStyle || 'none');
    setFeaturedServerId(profile.featuredServerId || null);
    setShowcaseBadges(profile.showcaseBadges || []);
  }, [profile]);

  const loadServerProfiles = async () => {
    setLoadingServers(true);
    try {
      const res = await apiFetch<{ serverProfiles: ServerProfileEntry[] }>('/users/me/server-profiles');
      const list = res.serverProfiles || [];
      setServerProfiles(list);
      if (list.length > 0) {
        const preferred =
          (initialServerId && list.find((s) => s.serverId === initialServerId)?.serverId) ||
          (selectedServerId && list.find((s) => s.serverId === selectedServerId)?.serverId) ||
          list[0].serverId;
        setSelectedServerId(preferred);
      }
    } catch {
      // Ignore transient error
    } finally {
      setLoadingServers(false);
    }
  };

  useEffect(() => {
    void loadServerProfiles();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeServerEntry = useMemo(
    () => serverProfiles.find((s) => s.serverId === selectedServerId) || null,
    [serverProfiles, selectedServerId]
  );

  useEffect(() => {
    if (!activeServerEntry) return;
    setSrvNickname(activeServerEntry.nickname || '');
    setSrvPronouns(activeServerEntry.serverPronouns || '');
    setSrvBio(activeServerEntry.serverBio || '');
    setSrvAvatarFrame(activeServerEntry.serverAvatarFrame || 'inherit');
    setSrvProfileEffect(activeServerEntry.serverProfileEffect || 'inherit');
    setSrvNameplateStyle(activeServerEntry.serverNameplateStyle || 'inherit');
    setSrvDisplayNameStyle(activeServerEntry.serverDisplayNameStyle || 'inherit');
    setSrvCardFrameStyle(activeServerEntry.serverCardFrameStyle || 'inherit');
  }, [activeServerEntry]);

  if (!profile) return null;

  const isNitro = profile.nitroTier === 'nitro';
  const userLevel = calculateLevelFromXp(profile.xp || 0).level;
  const unlockedCosmetics = new Set(profile.unlockedCosmetics || []);

  const canUseFrame = (key: AvatarFrameKey): { ok: boolean; reason?: string } => {
    const meta = AVATAR_FRAMES.find((f) => f.key === key);
    if (!meta) return { ok: true };
    if (meta.unlockType === 'nitro' && !isNitro) return { ok: false, reason: 'Orbit Nova' };
    if (meta.unlockType === 'level' && meta.requiredLevel && userLevel < meta.requiredLevel) {
      return { ok: false, reason: `Sv.${meta.requiredLevel}` };
    }
    if (meta.unlockType === 'quest' && meta.questCosmeticKey && !unlockedCosmetics.has(meta.questCosmeticKey)) {
      return { ok: false, reason: 'Görev' };
    }
    return { ok: true };
  };

  const lockedItemsSelectedGlobal = (() => {
    const issues: string[] = [];
    if (!canUseFrame(avatarFrame).ok) issues.push('Avatar Çerçevesi');
    const eff = PROFILE_EFFECTS.find((e) => e.key === profileEffect);
    if (eff?.nitroOnly && !isNitro) issues.push('Profil Efekti');
    const bp = BANNER_PRESETS.find((b) => b.key === bannerPreset);
    if (bp?.nitroOnly && !isNitro) issues.push('Banner Teması');
    const dn = DISPLAY_NAME_STYLES.find((d) => d.key === displayNameStyle);
    if (dn?.nitroOnly && !isNitro) issues.push('Yazı Stili');
    const np = NAMEPLATE_STYLES.find((n) => n.key === nameplateStyle);
    if (np?.nitroOnly && !isNitro) issues.push('İsim Plakası');
    const cf = CARD_FRAME_STYLES.find((c) => c.key === cardFrameStyle);
    if (cf?.nitroOnly && !isNitro) issues.push('Kart Çerçevesi');
    return issues;
  })();

  const hasGlobalChanges =
    displayName.trim() !== (profile.displayName || '') ||
    displayNameStyle !== (profile.displayNameStyle || 'default') ||
    pronouns.trim() !== (profile.pronouns || '') ||
    customStatus !== (profile.customStatus || '') ||
    bio !== (profile.bio || '') ||
    websiteUrl.trim() !== (profile.websiteUrl || '') ||
    bannerColor !== (profile.bannerColor || '#7C3AED') ||
    bannerPreset !== (profile.bannerPreset || 'none') ||
    avatarFrame !== (profile.avatarFrame || 'none') ||
    profileEffect !== (profile.profileEffect || 'none') ||
    nameplateStyle !== (profile.nameplateStyle || 'none') ||
    cardFrameStyle !== (profile.cardFrameStyle || 'none') ||
    (featuredServerId || null) !== (profile.featuredServerId || null) ||
    JSON.stringify(showcaseBadges) !== JSON.stringify(profile.showcaseBadges || []);

  const hasServerChanges = Boolean(
    activeServerEntry &&
      (srvNickname.trim() !== (activeServerEntry.nickname || '') ||
        srvPronouns.trim() !== (activeServerEntry.serverPronouns || '') ||
        srvBio !== (activeServerEntry.serverBio || '') ||
        srvAvatarFrame !== (activeServerEntry.serverAvatarFrame || 'inherit') ||
        srvProfileEffect !== (activeServerEntry.serverProfileEffect || 'inherit') ||
        srvNameplateStyle !== (activeServerEntry.serverNameplateStyle || 'inherit') ||
        srvDisplayNameStyle !== (activeServerEntry.serverDisplayNameStyle || 'inherit') ||
        srvCardFrameStyle !== (activeServerEntry.serverCardFrameStyle || 'inherit'))
  );

  const resetGlobalDraft = () => {
    setDisplayName(profile.displayName || '');
    setDisplayNameStyle(profile.displayNameStyle || 'default');
    setPronouns(profile.pronouns || '');
    setCustomStatus(profile.customStatus || '');
    setBio(profile.bio || '');
    setWebsiteUrl(profile.websiteUrl || '');
    setBannerColor(profile.bannerColor || '#7C3AED');
    setBannerPreset(profile.bannerPreset || 'none');
    setAvatarFrame(profile.avatarFrame || 'none');
    setProfileEffect(profile.profileEffect || 'none');
    setNameplateStyle(profile.nameplateStyle || 'none');
    setCardFrameStyle(profile.cardFrameStyle || 'none');
    setFeaturedServerId(profile.featuredServerId || null);
    setShowcaseBadges(profile.showcaseBadges || []);
  };

  const resetServerDraftToInherited = () => {
    setSrvNickname('');
    setSrvPronouns('');
    setSrvBio('');
    setSrvAvatarFrame('inherit');
    setSrvProfileEffect('inherit');
    setSrvNameplateStyle('inherit');
    setSrvDisplayNameStyle('inherit');
    setSrvCardFrameStyle('inherit');
  };

  const handleSaveGlobal = async () => {
    const dRules = evaluateDisplayNameRules(displayName);
    if (!dRules.valid) {
      showToast(dRules.error || 'Geçersiz görünen ad.', 'error');
      return;
    }
    if (lockedItemsSelectedGlobal.length > 0) {
      showToast(
        `Canlı önizlemedeki şu özellikler kilitli: ${lockedItemsSelectedGlobal.join(', ')}. Kaydetmek için Orbit Nova’ya geçin veya kilitsiz seçenek seçin.`,
        'info'
      );
      onOpenNitro?.();
      return;
    }
    setSavingGlobal(true);
    try {
      const res = await apiFetch<{ profile: UserProfile }>('/users/me/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          displayName: dRules.normalized,
          displayNameStyle,
          pronouns: pronouns.trim(),
          customStatus,
          bio,
          websiteUrl: websiteUrl.trim(),
          bannerColor,
          bannerPreset,
          avatarFrame,
          profileEffect,
          nameplateStyle,
          cardFrameStyle,
          featuredServerId,
          showcaseBadges,
        }),
      });
      updateProfileState(res.profile);
      showToast('Profil Stüdyosu değişiklikleri kaydedildi.', 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Profil kaydedilemedi.', 'error');
    } finally {
      setSavingGlobal(false);
    }
  };

  const handleSaveServer = async () => {
    if (!activeServerEntry) return;
    setSavingServer(true);
    try {
      const res = await apiFetch<{ serverProfile: Partial<ServerProfileEntry> }>(
        `/servers/${activeServerEntry.serverId}/members/me/profile`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            nickname: srvNickname.trim() || null,
            serverPronouns: srvPronouns.trim(),
            serverBio: srvBio,
            serverAvatarFrame: srvAvatarFrame,
            serverProfileEffect: srvProfileEffect,
            serverNameplateStyle: srvNameplateStyle,
            serverDisplayNameStyle: srvDisplayNameStyle,
            serverCardFrameStyle: srvCardFrameStyle,
          }),
        }
      );
      setServerProfiles((prev) =>
        prev.map((s) =>
          s.serverId === activeServerEntry.serverId
            ? {
                ...s,
                nickname: res.serverProfile.nickname ?? null,
                serverPronouns: res.serverProfile.serverPronouns ?? '',
                serverBio: res.serverProfile.serverBio ?? '',
                serverAvatarFrame: (res.serverProfile.serverAvatarFrame as AvatarFrameKey | 'inherit') || 'inherit',
                serverProfileEffect: (res.serverProfile.serverProfileEffect as ProfileEffectKey | 'inherit') || 'inherit',
                serverNameplateStyle: (res.serverProfile.serverNameplateStyle as NameplateStyleKey | 'inherit') || 'inherit',
                serverDisplayNameStyle: (res.serverProfile.serverDisplayNameStyle as DisplayNameStyleKey | 'inherit') || 'inherit',
                serverCardFrameStyle: (res.serverProfile.serverCardFrameStyle as CardFrameStyleKey | 'inherit') || 'inherit',
              }
            : s
        )
      );
      onServerProfileSaved?.(activeServerEntry.serverId);
      showToast(`${activeServerEntry.serverName} sunucu profiliniz güncellendi.`, 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Sunucu profili kaydedilemedi.', 'error');
    } finally {
      setSavingServer(false);
    }
  };

  const handleUploadAvatar = async (file: File | undefined) => {
    if (!file) return;
    setAvatarUploading(true);
    const fd = new FormData();
    fd.append('avatar', file);
    try {
      const res = await apiFetch<{ profile: UserProfile }>('/users/me/avatar', { method: 'POST', body: fd });
      updateProfileState(res.profile);
      setActionSheet(null);
      showToast('Profil avatarınız güncellendi.', 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Avatar yüklenemedi.', 'error');
    } finally {
      setAvatarUploading(false);
      if (avatarInputRef.current) avatarInputRef.current.value = '';
    }
  };

  const handleRemoveAvatar = async () => {
    try {
      const res = await apiFetch<{ profile: UserProfile }>('/users/me/avatar', { method: 'DELETE' });
      updateProfileState(res.profile);
      setActionSheet(null);
      showToast('Profil fotoğrafı kaldırıldı.', 'info');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Avatar kaldırılamadı.', 'error');
    }
  };

  const handleUploadBanner = async (file: File | undefined) => {
    if (!file) return;
    setBannerUploading(true);
    const fd = new FormData();
    fd.append('banner', file);
    try {
      const res = await apiFetch<{ profile: UserProfile }>('/users/me/banner', { method: 'POST', body: fd });
      updateProfileState(res.profile);
      setActionSheet(null);
      showToast('Profil afişiniz güncellendi.', 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Afiş yüklenemedi.', 'error');
    } finally {
      setBannerUploading(false);
      if (bannerInputRef.current) bannerInputRef.current.value = '';
    }
  };

  const handleRemoveBanner = async () => {
    try {
      const res = await apiFetch<{ profile: UserProfile }>('/users/me/banner', { method: 'DELETE' });
      updateProfileState(res.profile);
      setActionSheet(null);
      showToast('Profil afiş görseli kaldırıldı.', 'info');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Afiş kaldırılamadı.', 'error');
    }
  };

  // Resolved live preview props (merges global + active per-server overrides when in 'server' tab)
  const previewName =
    scope === 'server' && srvNickname.trim()
      ? srvNickname.trim()
      : displayName.trim() || profile.displayName;
  const previewNameStyle: DisplayNameStyleKey =
    scope === 'server' && srvDisplayNameStyle !== 'inherit' ? srvDisplayNameStyle : displayNameStyle;
  const previewPronouns = scope === 'server' && srvPronouns.trim() ? srvPronouns.trim() : pronouns.trim();
  const previewBio = scope === 'server' && srvBio.trim() ? srvBio : bio;
  const previewAvatarFrame: AvatarFrameKey =
    scope === 'server' && srvAvatarFrame !== 'inherit' ? srvAvatarFrame : avatarFrame;
  const previewProfileEffect: ProfileEffectKey =
    scope === 'server' && srvProfileEffect !== 'inherit' ? srvProfileEffect : profileEffect;
  const previewNameplate: NameplateStyleKey =
    scope === 'server' && srvNameplateStyle !== 'inherit' ? srvNameplateStyle : nameplateStyle;
  const previewCardFrame: CardFrameStyleKey =
    scope === 'server' && srvCardFrameStyle !== 'inherit' ? srvCardFrameStyle : cardFrameStyle;
  const previewCardFrameClass = CARD_FRAME_STYLES.find((c) => c.key === previewCardFrame)?.frameClass || '';

  const previewTagServer = useMemo(() => {
    if (featuredServerId) {
      const found = serverProfiles.find((s) => s.serverId === featuredServerId && s.badgeLabel.trim());
      if (found) return found;
    }
    if (scope === 'server' && activeServerEntry?.badgeLabel.trim()) return activeServerEntry;
    return null;
  }, [featuredServerId, serverProfiles, scope, activeServerEntry]);

  const previewBadges = useMemo(() => {
    if (!profile.badges?.length) return [];
    if (showcaseBadges.length > 0) {
      const map = new Map(profile.badges.map((b) => [b.key, b]));
      const chosen = showcaseBadges.map((k) => map.get(k)).filter(Boolean);
      if (chosen.length > 0) return chosen as NonNullable<typeof profile.badges>;
    }
    return profile.badges.slice(0, 4);
  }, [profile.badges, showcaseBadges]);

  const taggedServers = serverProfiles.filter((s) => s.badgeLabel.trim().length > 0);

  return (
    <div className="space-y-4 pb-16">
      <input
        ref={avatarInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => void handleUploadAvatar(e.target.files?.[0])}
      />
      <input
        ref={bannerInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => void handleUploadBanner(e.target.files?.[0])}
      />

      {/* ORBIT Studio Header Bar: Scope Switcher + Nova Live Preview Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="inline-flex p-1 rounded-2xl bg-slate-100 dark:bg-[#10111B] border border-slate-200 dark:border-[#29293D]">
          {[
            { id: 'global' as const, label: 'Genel Profil', icon: UserIcon },
            { id: 'server' as const, label: 'Sunucu Kimlikleri', icon: ServerIcon },
          ].map((item) => {
            const Icon = item.icon;
            const active = scope === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setScope(item.id)}
                className={`relative px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'text-white'
                    : 'text-slate-600 dark:text-[#A1A1B5] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="orbitStudioScopeTab"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    className="absolute inset-0 rounded-xl bg-[#7C3AED] shadow-sm shadow-[#7C3AED]/30"
                  />
                )}
                <Icon className="w-3.5 h-3.5 relative z-[1]" />
                <span className="relative z-[1]">{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          {!isNitro && (
            <button
              type="button"
              onClick={() => setNovaPreviewMode((v) => !v)}
              className={`h-9 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-all orbit-press ${
                novaPreviewMode
                  ? 'border-fuchsia-400 bg-fuchsia-500/15 text-fuchsia-600 dark:text-fuchsia-300 shadow-sm shadow-fuchsia-500/20'
                  : 'border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A] text-slate-700 dark:text-[#A1A1B5] hover:border-fuchsia-400/50'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{novaPreviewMode ? 'Nova Önizleme Açık' : 'Nova Canlı Önizle'}</span>
            </button>
          )}
          {!isNitro && onOpenNitro && (
            <button
              type="button"
              onClick={onOpenNitro}
              className="h-9 px-3 rounded-xl bg-gradient-to-r from-[#7C3AED] to-[#EC4899] hover:opacity-95 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm shadow-[#7C3AED]/25 orbit-press"
            >
              <Crown className="w-3.5 h-3.5" />
              <span>Orbit Nova</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Dual-Column Kinetic Studio Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-[310px_1fr] gap-5 items-start">
        {/* LEFT COLUMN: Live Interactive Kinetic Profile Card Preview */}
        <div className="lg:sticky lg:top-2 space-y-3">
          <div className="flex items-center justify-between px-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5]">
              Canlı Kart Önizlemesi
            </span>
            {scope === 'server' && activeServerEntry && (
              <span className="text-[11px] font-medium text-[#7C3AED] dark:text-[#C084FC] truncate max-w-[160px]">
                {activeServerEntry.serverName}
              </span>
            )}
          </div>

          <motion.div
            layout
            className={`rounded-3xl bg-white dark:bg-[#131420] border border-slate-200 dark:border-[#29293D] overflow-hidden shadow-xl transition-all duration-300 ${previewCardFrameClass}`}
          >
            {/* Interactive Banner + Edit Trigger */}
            <ProfileBannerSurface
              bannerUrl={profile.bannerUrl}
              bannerPreset={bannerPreset}
              bannerColor={bannerColor}
              profileEffect={previewProfileEffect}
              className="h-28"
            >
              <button
                type="button"
                onClick={() => setActionSheet('banner')}
                title="Profil Afişini Düzenle"
                className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-black/55 hover:bg-black/75 backdrop-blur-md border border-white/15 text-white flex items-center justify-center transition-transform hover:scale-105 orbit-press"
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
            </ProfileBannerSurface>

            <div className="px-4 pb-4">
              {/* Avatar + Interactive Edit Trigger + Inline Status Chip */}
              <div className="flex items-end justify-between gap-2 -mt-9 mb-3 relative z-10">
                <button
                  type="button"
                  onClick={() => setActionSheet('avatar')}
                  title="Avatarı veya Çerçeveyi Düzenle"
                  className="group relative rounded-full p-1 bg-white dark:bg-[#131420] shadow-lg transition-transform hover:scale-[1.03] orbit-press"
                >
                  <UserAvatar
                    src={profile.avatarUrl}
                    name={previewName}
                    status={profile.status}
                    frame={previewAvatarFrame}
                    size="xl"
                  />
                  <span className="absolute -top-0.5 -right-0.5 w-6 h-6 rounded-full bg-[#19192A] border border-[#29293D] text-white flex items-center justify-center shadow-md group-hover:bg-[#7C3AED] transition-colors">
                    <Edit3 className="w-3 h-3" />
                  </span>
                </button>

                {customStatus.trim() ? (
                  <div className="mb-1 px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] text-[11px] font-medium text-slate-700 dark:text-slate-200 max-w-[170px] truncate">
                    {customStatus}
                  </div>
                ) : (
                  <span className="mb-1 px-2.5 py-1 rounded-xl border border-dashed border-slate-300 dark:border-[#29293D] text-[11px] text-slate-400 dark:text-[#A1A1B5]">
                    Durum notu yok
                  </span>
                )}
              </div>

              {/* Animated Nameplate + Typography Display Name + Tag + Badges */}
              <ProfileNameplateSurface styleKey={previewNameStyle === 'default' && previewNameplate === 'none' ? 'none' : previewNameplate}>
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <DisplayNameText
                      name={previewName}
                      styleKey={previewNameStyle}
                      className="text-lg font-extrabold text-slate-900 dark:text-[#F8FAFC] leading-tight break-words"
                    />
                  </div>

                  <div className="flex items-center flex-wrap gap-1.5 text-xs text-slate-500 dark:text-[#A1A1B5]">
                    <span className="font-mono text-slate-700 dark:text-slate-300">{profile.username}</span>
                    {previewPronouns && (
                      <>
                        <span>·</span>
                        <span>{previewPronouns}</span>
                      </>
                    )}
                    {previewTagServer && (
                      <span
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10px] font-bold tracking-wide"
                        style={{
                          borderColor: `${previewTagServer.badgeColor}45`,
                          backgroundColor: `${previewTagServer.badgeColor}18`,
                          color: previewTagServer.badgeColor,
                        }}
                      >
                        <Tag className="w-2.5 h-2.5" />
                        {previewTagServer.badgeLabel}
                      </span>
                    )}
                    {previewBadges.length > 0 && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-[#19192A] border border-slate-200/80 dark:border-[#29293D]">
                        {previewBadges.map((b) => (
                          <BadgeGlyph key={b.key} badgeKey={b.key} color={b.color} sizePx={13} svgKey={b.svgKey} />
                        ))}
                      </span>
                    )}
                  </div>
                </div>
              </ProfileNameplateSurface>

              {/* Preview Bio */}
              <div className="mt-3 pt-3 border-t border-slate-200/80 dark:border-[#29293D] space-y-2">
                {previewBio.trim() ? (
                  <p className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed line-clamp-4">
                    {previewBio}
                  </p>
                ) : (
                  <p className="text-xs text-slate-400 dark:text-[#A1A1B5] italic">
                    Henüz biyografi eklenmedi.
                  </p>
                )}
                {websiteUrl.trim() && (
                  <p className="text-[11px] font-medium text-[#7C3AED] dark:text-[#C084FC] truncate flex items-center gap-1">
                    <Globe className="w-3 h-3 shrink-0" />
                    {websiteUrl.replace(/^https?:\/\//i, '')}
                  </p>
                )}
              </div>
            </div>
          </motion.div>

          {/* Subtle Lock Notice when Nova Live Preview tries locked items */}
          {lockedItemsSelectedGlobal.length > 0 && scope === 'global' && (
            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              className="p-3 rounded-2xl border border-fuchsia-500/35 bg-fuchsia-500/10 text-xs space-y-2"
            >
              <p className="font-semibold text-fuchsia-600 dark:text-fuchsia-300 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                Canlı Önizlemede Kilitli Stil Seçili
              </p>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                {lockedItemsSelectedGlobal.join(', ')} şu an yalnızca önizlemededir. Kaydetmek için Orbit Nova’yı etkinleştirebilirsiniz.
              </p>
            </motion.div>
          )}
        </div>

        {/* RIGHT COLUMN: Controls */}
        <AnimatePresence mode="wait">
          {scope === 'global' ? (
            <motion.div
              key="studio-global"
              initial={{ opacity: 0, x: 8 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -8 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-4"
            >
              {/* 1. Identity & Typography */}
              <div className="rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#19192A]/75 p-4 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5] flex items-center gap-1.5">
                    <Type className="w-3.5 h-3.5 text-[#A855F7]" />
                    Kimlik &amp; Yazı Tipi Stüdyosu
                  </h4>
                </div>

                {/* Display Name with Clear X */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">Görünen Ad</label>
                  <div className="relative">
                    <input
                      type="text"
                      maxLength={40}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Görünen adınız"
                      className="w-full h-10 pl-3 pr-9 rounded-xl bg-white dark:bg-[#10111B] border border-slate-200 dark:border-[#29293D] text-sm focus:outline-none focus:ring-2 focus:ring-[#A855F7]/50"
                    />
                    {displayName.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setDisplayName('')}
                        aria-label="Görünen adı temizle"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Display Name Font Styles (6 live animated typography pills!) */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Görünen Ad Stilleri
                    </label>
                    <span className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">Canlı tipografi seçici</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {DISPLAY_NAME_STYLES.map((st) => {
                      const locked = Boolean(st.nitroOnly && !isNitro);
                      const selectable = !locked || novaPreviewMode;
                      const active = displayNameStyle === st.key;
                      return (
                        <button
                          key={st.key}
                          type="button"
                          onClick={() => {
                            if (!selectable) {
                              showToast('Bu hareketli yazı stili Orbit Nova gerektirir. Üstten "Nova Canlı Önizle"yi açarak deneyebilirsiniz.', 'info');
                              onOpenNitro?.();
                              return;
                            }
                            setDisplayNameStyle(st.key);
                          }}
                          className={`p-2.5 rounded-xl border text-left transition-all orbit-press ${
                            active
                              ? 'border-[#A855F7] bg-[#7C3AED]/15 ring-1 ring-[#A855F7]/30'
                              : 'border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#10111B] hover:border-[#A855F7]/40'
                          } ${locked && !novaPreviewMode ? 'opacity-75' : ''}`}
                        >
                          <div className="flex items-center justify-between gap-1 mb-1">
                            <span className="text-[10px] font-semibold text-slate-500 dark:text-[#A1A1B5] truncate">
                              {st.label}
                            </span>
                            {locked && (
                              <Lock className="w-3 h-3 text-fuchsia-400 shrink-0" />
                            )}
                          </div>
                          <div className="truncate">
                            <DisplayNameText
                              name={displayName.trim() || profile.displayName}
                              styleKey={st.key}
                              className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]"
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Hitaplar (Pronouns) */}
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">Hitaplar / Ünvan</label>
                  <div className="relative">
                    <input
                      type="text"
                      maxLength={30}
                      value={pronouns}
                      onChange={(e) => setPronouns(e.target.value)}
                      placeholder="Örn: o / ona, geliştirici, tasarımcı..."
                      className="w-full h-10 pl-3 pr-9 rounded-xl bg-white dark:bg-[#10111B] border border-slate-200 dark:border-[#29293D] text-sm focus:outline-none focus:ring-2 focus:ring-[#A855F7]/50"
                    />
                    {pronouns.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setPronouns('')}
                        aria-label="Hitapları temizle"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_PRONOUNS.map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setPronouns(p)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors ${
                          pronouns === p
                            ? 'border-[#A855F7] bg-[#7C3AED]/15 text-[#7C3AED] dark:text-[#C084FC]'
                            : 'border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#10111B] text-slate-500 dark:text-[#A1A1B5] hover:border-[#A855F7]/40'
                        }`}
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Durum Notu */}
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">Durum Notu</label>
                  <div className="relative">
                    <input
                      type="text"
                      maxLength={80}
                      value={customStatus}
                      onChange={(e) => setCustomStatus(e.target.value)}
                      placeholder="Ne üzerinde çalışıyor veya ne hissediyorsun?"
                      className="w-full h-10 pl-3 pr-9 rounded-xl bg-white dark:bg-[#10111B] border border-slate-200 dark:border-[#29293D] text-sm focus:outline-none focus:ring-2 focus:ring-[#A855F7]/50"
                    />
                    {customStatus.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setCustomStatus('')}
                        aria-label="Durum notunu temizle"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_STATUSES.map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setCustomStatus(st)}
                        className="px-2.5 py-1 rounded-lg text-[11px] border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#10111B] text-slate-600 dark:text-slate-300 hover:border-[#A855F7]/40 transition-colors"
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Biyografi + Counter + Website */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">Biyografi</label>
                    <span className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-[#A1A1B5]">
                      {bio.length}/300
                    </span>
                  </div>
                  <textarea
                    rows={3}
                    maxLength={300}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="Kendinden, ilgi alanlarından veya topluluklarından bahset..."
                    className="w-full p-3 rounded-xl bg-white dark:bg-[#10111B] border border-slate-200 dark:border-[#29293D] text-sm resize-none focus:outline-none focus:ring-2 focus:ring-[#A855F7]/50"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">Web Bağlantısı</label>
                  <input
                    type="url"
                    maxLength={180}
                    value={websiteUrl}
                    onChange={(e) => setWebsiteUrl(e.target.value)}
                    placeholder="https://ornek.com"
                    className="w-full h-10 px-3 rounded-xl bg-white dark:bg-[#10111B] border border-slate-200 dark:border-[#29293D] text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#A855F7]/50"
                  />
                </div>
              </div>

              {/* 2. Kinetic Cosmetic Studio Accordions (Avatar Frame, Profile Effect, Card Frame, Nameplate, Server Tag, Badges) */}
              <div className="rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#19192A]/75 divide-y divide-slate-200/80 dark:divide-[#29293D] overflow-hidden">
                {/* Avatar Dekorasyonu */}
                <div>
                  <button
                    type="button"
                    onClick={() => setOpenDrawer(openDrawer === 'avatarFrame' ? null : 'avatarFrame')}
                    className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-100/80 dark:hover:bg-[#222238]/60 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-500 dark:text-[#A1A1B5]">Avatar Dekorasyonu</p>
                      <p className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC] truncate mt-0.5">
                        {AVATAR_FRAMES.find((f) => f.key === avatarFrame)?.label || 'Çerçevesiz'}
                      </p>
                    </div>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${
                        openDrawer === 'avatarFrame' ? 'rotate-180 text-[#A855F7]' : ''
                      }`}
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {openDrawer === 'avatarFrame' && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                        className="overflow-hidden"
                      >
                        <div className="px-4 pb-4 pt-1 grid grid-cols-2 sm:grid-cols-3 gap-2">
                          {AVATAR_FRAMES.map((frame) => {
                            const status = canUseFrame(frame.key);
                            const selectable = status.ok || novaPreviewMode;
                            const active = avatarFrame === frame.key;
                            return (
                              <button
                                key={frame.key}
                                type="button"
                                onClick={() => {
                                  if (!selectable) {
                                    showToast(frame.unlockHint || 'Bu avatar çerçevesi kilitli.', 'info');
                                    if (frame.unlockType === 'nitro') onOpenNitro?.();
                                    return;
                                  }
                                  setAvatarFrame(frame.key);
                                }}
                                className={`p-2.5 rounded-xl border text-left flex items-center gap-2.5 transition-all orbit-press ${
                                  active
                                    ? 'border-[#A855F7] bg-[#7C3AED]/15 ring-1 ring-[#A855F7]/30'
                                    : 'border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#10111B] hover:border-[#A855F7]/40'
                                } ${!status.ok && !novaPreviewMode ? 'opacity-70' : ''}`}
                              >
                                <UserAvatar
                                  src={profile.avatarUrl}
                                  name={profile.displayName}
                                  frame={frame.key}
                                  size="sm"
                                  showStatus={false}
                                />
                                <div className="min-w-0 flex-1">
                                  <p className="text-[11px] font-semibold text-slate-900 dark:text-[#F8FAFC] truncate">
                                    {frame.label}
                                  </p>
                                  <p className="text-[10px] text-slate-500 dark:text-[#A1A1B5] truncate">
                                    {status.ok ? (frame.isAnimated ? 'Hareketli' : 'Hazır') : `🔒 ${status.reason}`}
                                  </p>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Profil Efekti */}
                <div>
                  <button
                    type="button"
                    onClick={() => setOpenDrawer(openDrawer === 'profileEffect' ? null : 'profileEffect')}
                    className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-100/80 dark:hover:bg-[#222238]/60 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-500 dark:text-[#A1A1B5]">Profil Efekti</p>
                      <p className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC] truncate mt-0.5">
                        {PROFILE_EFFECTS.find((e) => e.key === profileEffect)?.label || 'Efekt Yok'}
                      </p>
                    </div>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${
                        openDrawer === 'profileEffect' ? 'rotate-180 text-[#A855F7]' : ''
                      }`}
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {openDrawer === 'profileEffect' && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                        className="overflow-hidden"
                      >
                        <div className="px-4 pb-4 pt-1 grid grid-cols-2 sm:grid-cols-3 gap-2">
                          {PROFILE_EFFECTS.map((eff) => {
                            const locked = Boolean(eff.nitroOnly && !isNitro);
                            const selectable = !locked || novaPreviewMode;
                            const active = profileEffect === eff.key;
                            return (
                              <button
                                key={eff.key}
                                type="button"
                                onClick={() => {
                                  if (!selectable) {
                                    showToast('Bu hareketli profil efekti Orbit Nova gerektirir.', 'info');
                                    onOpenNitro?.();
                                    return;
                                  }
                                  setProfileEffect(eff.key);
                                }}
                                className={`rounded-xl border overflow-hidden text-left transition-all orbit-press ${
                                  active
                                    ? 'border-[#A855F7] ring-2 ring-[#A855F7]/30'
                                    : 'border-slate-200 dark:border-[#29293D] hover:border-[#A855F7]/40'
                                } bg-white dark:bg-[#10111B] ${locked && !novaPreviewMode ? 'opacity-70' : ''}`}
                              >
                                <ProfileBannerSurface
                                  bannerColor={bannerColor}
                                  bannerPreset={bannerPreset}
                                  profileEffect={eff.key}
                                  className="h-11"
                                />
                                <div className="p-2 flex items-center justify-between gap-1">
                                  <span className="text-[11px] font-semibold truncate">{eff.label}</span>
                                  {locked && <Lock className="w-3 h-3 text-fuchsia-400 shrink-0" />}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Profil Çerçeveleri (Outer Card Frames) */}
                <div>
                  <button
                    type="button"
                    onClick={() => setOpenDrawer(openDrawer === 'cardFrame' ? null : 'cardFrame')}
                    className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-100/80 dark:hover:bg-[#222238]/60 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-500 dark:text-[#A1A1B5]">Profil Çerçeveleri</p>
                      <p className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC] truncate mt-0.5">
                        {CARD_FRAME_STYLES.find((c) => c.key === cardFrameStyle)?.label || 'Standart Kenarlık'}
                      </p>
                    </div>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${
                        openDrawer === 'cardFrame' ? 'rotate-180 text-[#A855F7]' : ''
                      }`}
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {openDrawer === 'cardFrame' && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                        className="overflow-hidden"
                      >
                        <div className="px-4 pb-4 pt-1 grid grid-cols-2 sm:grid-cols-3 gap-2">
                          {CARD_FRAME_STYLES.map((cf) => {
                            const locked = Boolean(cf.nitroOnly && !isNitro);
                            const selectable = !locked || novaPreviewMode;
                            const active = cardFrameStyle === cf.key;
                            return (
                              <button
                                key={cf.key}
                                type="button"
                                onClick={() => {
                                  if (!selectable) {
                                    showToast('Süpernova Aura çerçevesi Orbit Nova gerektirir.', 'info');
                                    onOpenNitro?.();
                                    return;
                                  }
                                  setCardFrameStyle(cf.key);
                                }}
                                className={`p-3 rounded-xl border text-left transition-all orbit-press bg-white dark:bg-[#10111B] ${cf.frameClass} ${
                                  active ? 'ring-2 ring-[#A855F7]' : ''
                                } ${locked && !novaPreviewMode ? 'opacity-70' : ''}`}
                              >
                                <div className="flex items-center justify-between gap-1.5">
                                  <span
                                    className="w-3 h-3 rounded-full shrink-0"
                                    style={{ backgroundColor: cf.swatch }}
                                  />
                                  <span className="text-[11px] font-bold truncate flex-1">{cf.label}</span>
                                  {locked && <Lock className="w-3 h-3 text-fuchsia-400 shrink-0" />}
                                </div>
                                <p className="text-[10px] text-slate-500 dark:text-[#A1A1B5] mt-1 line-clamp-2">
                                  {cf.description}
                                </p>
                              </button>
                            );
                          })}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* İsim Plakası */}
                <div>
                  <button
                    type="button"
                    onClick={() => setOpenDrawer(openDrawer === 'nameplate' ? null : 'nameplate')}
                    className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-100/80 dark:hover:bg-[#222238]/60 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-500 dark:text-[#A1A1B5]">İsim Plakası</p>
                      <p className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC] truncate mt-0.5">
                        {NAMEPLATE_STYLES.find((n) => n.key === nameplateStyle)?.label || 'Plakasız'}
                      </p>
                    </div>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${
                        openDrawer === 'nameplate' ? 'rotate-180 text-[#A855F7]' : ''
                      }`}
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {openDrawer === 'nameplate' && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                        className="overflow-hidden"
                      >
                        <div className="px-4 pb-4 pt-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {NAMEPLATE_STYLES.map((np) => {
                            const locked = Boolean(np.nitroOnly && !isNitro);
                            const selectable = !locked || novaPreviewMode;
                            const active = nameplateStyle === np.key;
                            return (
                              <button
                                key={np.key}
                                type="button"
                                onClick={() => {
                                  if (!selectable) {
                                    showToast('Süpernova isim plakası Orbit Nova gerektirir.', 'info');
                                    onOpenNitro?.();
                                    return;
                                  }
                                  setNameplateStyle(np.key);
                                }}
                                className={`relative overflow-hidden p-3 rounded-xl border text-left transition-all orbit-press ${
                                  np.surfaceClass ? `${np.surfaceClass} orbit-sweep-overlay` : 'bg-white dark:bg-[#10111B]'
                                } ${
                                  active
                                    ? 'border-[#A855F7] ring-2 ring-[#A855F7]/30'
                                    : 'border-slate-200 dark:border-[#29293D]'
                                } ${locked && !novaPreviewMode ? 'opacity-70' : ''}`}
                              >
                                <div className="relative z-[1] flex items-center justify-between gap-2">
                                  <span className="text-xs font-bold text-slate-900 dark:text-[#F8FAFC]">
                                    {np.label}
                                  </span>
                                  {locked && <Lock className="w-3 h-3 text-fuchsia-400 shrink-0" />}
                                </div>
                                <p className="relative z-[1] text-[10px] text-slate-600 dark:text-slate-300 mt-0.5">
                                  {np.description}
                                </p>
                              </button>
                            );
                          })}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Rozet Vitrini */}
                <div>
                  <button
                    type="button"
                    onClick={() => setOpenDrawer(openDrawer === 'badges' ? null : 'badges')}
                    className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-100/80 dark:hover:bg-[#222238]/60 transition-colors"
                  >
                    <div className="min-w-0 flex items-center gap-3">
                      <div>
                        <p className="text-xs font-semibold text-slate-500 dark:text-[#A1A1B5]">Rozetler</p>
                        <div className="flex items-center gap-1.5 mt-1">
                          {previewBadges.length > 0 ? (
                            previewBadges.map((b) => (
                              <BadgeGlyph key={b.key} badgeKey={b.key} color={b.color} sizePx={14} svgKey={b.svgKey} />
                            ))
                          ) : (
                            <span className="text-xs text-slate-400">Rozet yok</span>
                          )}
                        </div>
                      </div>
                    </div>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${
                        openDrawer === 'badges' ? 'rotate-180 text-[#A855F7]' : ''
                      }`}
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {openDrawer === 'badges' && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                        className="overflow-hidden"
                      >
                        <div className="px-4 pb-4 pt-1 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">
                              Profilinde öne çıkarmak için en fazla 4 rozet seç ({showcaseBadges.length}/4)
                            </p>
                            {onOpenBadges && (
                              <button
                                type="button"
                                onClick={onOpenBadges}
                                className="text-[11px] font-semibold text-[#7C3AED] dark:text-[#C084FC] hover:underline"
                              >
                                Rozet Kataloğu →
                              </button>
                            )}
                          </div>
                          {profile.badges.length === 0 ? (
                            <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
                              Henüz rozet kazanmadınız.
                            </p>
                          ) : (
                            <div className="flex flex-wrap gap-2">
                              {profile.badges.map((b) => {
                                const selected = showcaseBadges.includes(b.key);
                                return (
                                  <button
                                    key={b.key}
                                    type="button"
                                    onClick={() => {
                                      setShowcaseBadges((prev) => {
                                        if (prev.includes(b.key)) return prev.filter((k) => k !== b.key);
                                        if (prev.length >= 4) {
                                          showToast('En fazla 4 vitrin rozeti seçebilirsiniz.', 'info');
                                          return prev;
                                        }
                                        return [...prev, b.key];
                                      });
                                    }}
                                    className={`px-2.5 py-1.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-all orbit-press ${
                                      selected
                                        ? 'border-[#A855F7] bg-[#7C3AED]/15 text-[#7C3AED] dark:text-[#C084FC]'
                                        : 'border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#10111B] text-slate-700 dark:text-slate-200'
                                    }`}
                                  >
                                    <BadgeGlyph badgeKey={b.key} color={b.color} sizePx={14} svgKey={b.svgKey} />
                                    <span>{b.label}</span>
                                    {selected && <Check className="w-3 h-3" />}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Sunucu Etiketi */}
                <div>
                  <button
                    type="button"
                    onClick={() => setOpenDrawer(openDrawer === 'serverTag' ? null : 'serverTag')}
                    className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-100/80 dark:hover:bg-[#222238]/60 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-500 dark:text-[#A1A1B5]">Sunucu Etiketi</p>
                      <p className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC] truncate mt-0.5">
                        {previewTagServer ? `${previewTagServer.serverName} · ${previewTagServer.badgeLabel}` : 'Etiket Seçilmedi'}
                      </p>
                    </div>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${
                        openDrawer === 'serverTag' ? 'rotate-180 text-[#A855F7]' : ''
                      }`}
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {openDrawer === 'serverTag' && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                        className="overflow-hidden"
                      >
                        <div className="px-4 pb-4 pt-1 space-y-2">
                          <button
                            type="button"
                            onClick={() => setFeaturedServerId(null)}
                            className={`w-full px-3 py-2 rounded-xl border text-xs font-medium text-left flex items-center justify-between ${
                              featuredServerId === null
                                ? 'border-[#A855F7] bg-[#7C3AED]/15 text-[#7C3AED] dark:text-[#C084FC]'
                                : 'border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#10111B]'
                            }`}
                          >
                            <span>Etiket Gösterme</span>
                            {featuredServerId === null && <Check className="w-3.5 h-3.5" />}
                          </button>
                          {taggedServers.length === 0 ? (
                            <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">
                              Etiket tanımlı bir sunucuda değilsiniz. Sunucu ayarlarından özel etiket ekleyen sunucular burada listelenir.
                            </p>
                          ) : (
                            taggedServers.map((srv) => {
                              const selected = featuredServerId === srv.serverId;
                              return (
                                <button
                                  key={srv.serverId}
                                  type="button"
                                  onClick={() => setFeaturedServerId(srv.serverId)}
                                  className={`w-full px-3 py-2 rounded-xl border text-xs font-medium flex items-center justify-between gap-2 ${
                                    selected
                                      ? 'border-[#A855F7] bg-[#7C3AED]/15'
                                      : 'border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#10111B]'
                                  }`}
                                >
                                  <span className="flex items-center gap-2 min-w-0">
                                    {srv.iconUrl ? (
                                      <img
                                        src={resolveMediaUrl(srv.iconUrl) || ''}
                                        alt={srv.serverName}
                                        className="w-6 h-6 rounded-lg object-cover shrink-0"
                                      />
                                    ) : (
                                      <span className="w-6 h-6 rounded-lg bg-[#7C3AED]/20 text-[#A855F7] font-bold flex items-center justify-center shrink-0">
                                        {srv.serverName.slice(0, 2).toUpperCase()}
                                      </span>
                                    )}
                                    <span className="truncate font-semibold">{srv.serverName}</span>
                                  </span>
                                  <span
                                    className="px-2 py-0.5 rounded-md border text-[10px] font-bold shrink-0"
                                    style={{
                                      borderColor: `${srv.badgeColor}50`,
                                      backgroundColor: `${srv.badgeColor}18`,
                                      color: srv.badgeColor,
                                    }}
                                  >
                                    {srv.badgeLabel}
                                  </span>
                                </button>
                              );
                            })
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="studio-server"
              initial={{ opacity: 0, x: 8 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -8 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-4"
            >
              {/* Server Selector Rail */}
              <div className="rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#19192A]/75 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5] flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-[#A855F7]" />
                    Sunucu Seçimi
                  </h4>
                  {activeServerEntry && (
                    <button
                      type="button"
                      onClick={resetServerDraftToInherited}
                      className="text-[11px] font-semibold text-slate-500 hover:text-[#A855F7] inline-flex items-center gap-1"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Varsayılana Dön
                    </button>
                  )}
                </div>

                {loadingServers ? (
                  <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">Sunucular yükleniyor...</p>
                ) : serverProfiles.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
                    Sunucu başına profil özelleştirmek için önce bir sunucuya katılın.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {serverProfiles.map((srv) => {
                      const active = srv.serverId === selectedServerId;
                      return (
                        <button
                          key={srv.serverId}
                          type="button"
                          onClick={() => setSelectedServerId(srv.serverId)}
                          className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-2 transition-all orbit-press ${
                            active
                              ? 'border-[#A855F7] bg-[#7C3AED]/15 text-[#7C3AED] dark:text-[#C084FC] ring-1 ring-[#A855F7]/30'
                              : 'border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#10111B] text-slate-700 dark:text-slate-200 hover:border-[#A855F7]/40'
                          }`}
                        >
                          {srv.iconUrl ? (
                            <img
                              src={resolveMediaUrl(srv.iconUrl) || ''}
                              alt={srv.serverName}
                              className="w-5 h-5 rounded-md object-cover shrink-0"
                            />
                          ) : (
                            <span className="w-5 h-5 rounded-md bg-[#7C3AED]/20 text-[#A855F7] text-[10px] font-bold flex items-center justify-center shrink-0">
                              {srv.serverName.slice(0, 2).toUpperCase()}
                            </span>
                          )}
                          <span className="truncate max-w-[140px]">{srv.serverName}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {activeServerEntry && (
                <div className="rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#19192A]/75 p-4 space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">Sunucu Takma Adı</label>
                    <div className="relative">
                      <input
                        type="text"
                        maxLength={36}
                        value={srvNickname}
                        onChange={(e) => setSrvNickname(e.target.value)}
                        placeholder={profile.displayName}
                        className="w-full h-10 pl-3 pr-9 rounded-xl bg-white dark:bg-[#10111B] border border-slate-200 dark:border-[#29293D] text-sm focus:outline-none focus:ring-2 focus:ring-[#A855F7]/50"
                      />
                      {srvNickname.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSrvNickname('')}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">Sunucu Hitapları</label>
                    <div className="relative">
                      <input
                        type="text"
                        maxLength={30}
                        value={srvPronouns}
                        onChange={(e) => setSrvPronouns(e.target.value)}
                        placeholder={profile.pronouns || 'Ana profil hitabı'}
                        className="w-full h-10 pl-3 pr-9 rounded-xl bg-white dark:bg-[#10111B] border border-slate-200 dark:border-[#29293D] text-sm focus:outline-none focus:ring-2 focus:ring-[#A855F7]/50"
                      />
                      {srvPronouns.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSrvPronouns('')}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">
                      Boş bırakıldığında ana profil hitabınız kullanılır.
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">Sunucu Biyografisi</label>
                      <span className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-[#A1A1B5]">
                        {srvBio.length}/300
                      </span>
                    </div>
                    <textarea
                      rows={2}
                      maxLength={300}
                      value={srvBio}
                      onChange={(e) => setSrvBio(e.target.value)}
                      placeholder="Boş bırakıldığında ana profil biyografiniz kullanılır..."
                      className="w-full p-3 rounded-xl bg-white dark:bg-[#10111B] border border-slate-200 dark:border-[#29293D] text-sm resize-none focus:outline-none focus:ring-2 focus:ring-[#A855F7]/50"
                    />
                  </div>

                  {/* Per-Server Style Override Selectors */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">Avatar Dekorasyonu</label>
                      <select
                        value={srvAvatarFrame}
                        onChange={(e) => setSrvAvatarFrame(e.target.value as AvatarFrameKey | 'inherit')}
                        className="w-full h-10 px-3 rounded-xl bg-white dark:bg-[#10111B] border border-slate-200 dark:border-[#29293D] text-xs font-medium"
                      >
                        <option value="inherit">Varsayılan (Ana Profil)</option>
                        {AVATAR_FRAMES.filter((f) => canUseFrame(f.key).ok).map((f) => (
                          <option key={f.key} value={f.key}>
                            {f.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">Profil Efekti</label>
                      <select
                        value={srvProfileEffect}
                        onChange={(e) => setSrvProfileEffect(e.target.value as ProfileEffectKey | 'inherit')}
                        className="w-full h-10 px-3 rounded-xl bg-white dark:bg-[#10111B] border border-slate-200 dark:border-[#29293D] text-xs font-medium"
                      >
                        <option value="inherit">Varsayılan (Ana Profil)</option>
                        {PROFILE_EFFECTS.filter((ef) => !ef.nitroOnly || isNitro).map((ef) => (
                          <option key={ef.key} value={ef.key}>
                            {ef.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">Profil Çerçeveleri</label>
                      <select
                        value={srvCardFrameStyle}
                        onChange={(e) => setSrvCardFrameStyle(e.target.value as CardFrameStyleKey | 'inherit')}
                        className="w-full h-10 px-3 rounded-xl bg-white dark:bg-[#10111B] border border-slate-200 dark:border-[#29293D] text-xs font-medium"
                      >
                        <option value="inherit">Varsayılan (Ana Profil)</option>
                        {CARD_FRAME_STYLES.filter((cf) => !cf.nitroOnly || isNitro).map((cf) => (
                          <option key={cf.key} value={cf.key}>
                            {cf.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">İsim Plakası</label>
                      <select
                        value={srvNameplateStyle}
                        onChange={(e) => setSrvNameplateStyle(e.target.value as NameplateStyleKey | 'inherit')}
                        className="w-full h-10 px-3 rounded-xl bg-white dark:bg-[#10111B] border border-slate-200 dark:border-[#29293D] text-xs font-medium"
                      >
                        <option value="inherit">Varsayılan (Ana Profil)</option>
                        {NAMEPLATE_STYLES.filter((np) => !np.nitroOnly || isNitro).map((np) => (
                          <option key={np.key} value={np.key}>
                            {np.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5 sm:col-span-2">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">Görünen Ad Stili</label>
                      <select
                        value={srvDisplayNameStyle}
                        onChange={(e) => setSrvDisplayNameStyle(e.target.value as DisplayNameStyleKey | 'inherit')}
                        className="w-full h-10 px-3 rounded-xl bg-white dark:bg-[#10111B] border border-slate-200 dark:border-[#29293D] text-xs font-medium"
                      >
                        <option value="inherit">Varsayılan (Ana Profil)</option>
                        {DISPLAY_NAME_STYLES.filter((dn) => !dn.nitroOnly || isNitro).map((dn) => (
                          <option key={dn.key} value={dn.key}>
                            {dn.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Floating Unsaved Changes Bar (Spring Physics) */}
      <AnimatePresence>
        {((scope === 'global' && hasGlobalChanges) || (scope === 'server' && hasServerChanges)) && (
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            className="sticky bottom-2 z-30 rounded-2xl border border-[#A855F7]/50 bg-white/95 dark:bg-[#131420]/95 backdrop-blur-md px-4 py-3 shadow-2xl shadow-[#7C3AED]/20 flex flex-wrap items-center justify-between gap-3"
          >
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              {scope === 'global'
                ? 'Kaydedilmemiş profil değişiklikleri var.'
                : `${activeServerEntry?.serverName || 'Sunucu'} profilinde değişiklikler var.`}
            </span>
            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={scope === 'global' ? resetGlobalDraft : () => {
                  if (activeServerEntry) {
                    setSrvNickname(activeServerEntry.nickname || '');
                    setSrvPronouns(activeServerEntry.serverPronouns || '');
                    setSrvBio(activeServerEntry.serverBio || '');
                    setSrvAvatarFrame(activeServerEntry.serverAvatarFrame || 'inherit');
                    setSrvProfileEffect(activeServerEntry.serverProfileEffect || 'inherit');
                    setSrvNameplateStyle(activeServerEntry.serverNameplateStyle || 'inherit');
                    setSrvDisplayNameStyle(activeServerEntry.serverDisplayNameStyle || 'inherit');
                    setSrvCardFrameStyle(activeServerEntry.serverCardFrameStyle || 'inherit');
                  }
                }}
                className="h-9 px-3 rounded-xl border border-slate-200 dark:border-[#29293D] text-xs font-semibold text-slate-600 dark:text-[#A1A1B5] hover:bg-slate-100 dark:hover:bg-[#222238]"
              >
                Sıfırla
              </button>
              <button
                type="button"
                disabled={savingGlobal || savingServer}
                onClick={() => (scope === 'global' ? void handleSaveGlobal() : void handleSaveServer())}
                className="h-9 px-4 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm shadow-[#7C3AED]/30 orbit-press"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{savingGlobal || savingServer ? 'Kaydediliyor...' : 'Kaydet'}</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Avatar & Banner Quick Action Sheet Modal (inspired by user's uploaded action sheets, styled ORBIT-native) */}
      <AnimatePresence>
        {actionSheet && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
            onClick={() => setActionSheet(null)}
          >
            <motion.div
              initial={{ y: 40, opacity: 0, scale: 0.97 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 36, opacity: 0, scale: 0.97 }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#151522] border border-slate-200 dark:border-[#29293D] p-5 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h4 className="text-base font-bold font-display text-slate-900 dark:text-[#F8FAFC]">
                  {actionSheet === 'avatar' ? 'Avatar Yönetimi' : 'Profil Afişi Stüdyosu'}
                </h4>
                <button
                  type="button"
                  onClick={() => setActionSheet(null)}
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#222238] text-slate-500"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {actionSheet === 'avatar' ? (
                <div className="space-y-3">
                  <button
                    type="button"
                    disabled={avatarUploading}
                    onClick={() => avatarInputRef.current?.click()}
                    className="w-full p-3.5 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#19192A] hover:border-[#A855F7]/50 text-left transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-[#F8FAFC] flex items-center gap-2">
                        <Upload className="w-4 h-4 text-[#A855F7]" />
                        {avatarUploading ? 'Yükleniyor...' : 'Görsel Yükle'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5] mt-1">
                      PNG, JPG veya GIF yükle (Standart 8 MB · Orbit Nova ile 50 MB).
                    </p>
                  </button>

                  {!isNitro && onOpenNitro && (
                    <div className="p-3.5 rounded-2xl border border-fuchsia-500/30 bg-fuchsia-500/10 space-y-2">
                      <p className="text-xs font-bold text-slate-900 dark:text-[#F8FAFC] flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-fuchsia-400" />
                        Hareketli Avatarlar &amp; 50 MB Yükleme
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300">
                        GIF avatarlar ve tüm kozmik çerçeveleri Orbit Nova ile açabilirsin.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setActionSheet(null);
                          onOpenNitro();
                        }}
                        className="w-full h-9 rounded-xl bg-gradient-to-r from-[#7C3AED] to-[#EC4899] text-white text-xs font-semibold flex items-center justify-center gap-1.5 orbit-press"
                      >
                        <Crown className="w-3.5 h-3.5" />
                        Orbit Nova ile Aç
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setActionSheet(null);
                      setScope('global');
                      setOpenDrawer('avatarFrame');
                    }}
                    className="w-full h-11 px-4 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#19192A] hover:border-[#A855F7]/50 text-xs font-semibold text-slate-800 dark:text-slate-100 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2">
                      <Award className="w-4 h-4 text-[#A855F7]" />
                      Dekorasyonu Değiştir
                    </span>
                    <Sparkles className="w-3.5 h-3.5 text-[#A855F7]" />
                  </button>

                  {profile.avatarUrl && (
                    <button
                      type="button"
                      onClick={() => void handleRemoveAvatar()}
                      className="w-full h-11 px-4 rounded-2xl border border-[#EF4444]/30 bg-[#EF4444]/10 hover:bg-[#EF4444]/15 text-xs font-semibold text-[#EF4444] flex items-center justify-center gap-2"
                    >
                      <Trash2 className="w-4 h-4" />
                      Avatarı Kaldır
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#19192A] space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                        <Palette className="w-3.5 h-3.5 text-[#A855F7]" />
                        Afiş Rengi
                      </span>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <span className="text-[11px] font-mono uppercase text-slate-500 dark:text-[#A1A1B5]">
                          {bannerColor}
                        </span>
                        <input
                          type="color"
                          value={bannerColor}
                          onChange={(e) => {
                            setBannerColor(e.target.value);
                            setBannerPreset('none');
                          }}
                          className="w-7 h-7 rounded-lg border border-slate-300 dark:border-[#29293D] cursor-pointer bg-transparent"
                        />
                      </label>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_BANNER_COLORS.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => {
                            setBannerColor(hex);
                            setBannerPreset('none');
                          }}
                          style={{ backgroundColor: hex }}
                          className={`w-7 h-7 rounded-lg border transition-transform hover:scale-110 ${
                            bannerColor.toLowerCase() === hex.toLowerCase() && bannerPreset === 'none'
                              ? 'border-white ring-2 ring-[#A855F7]'
                              : 'border-white/20'
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Hareketli Afiş Temaları
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      {BANNER_PRESETS.map((bp) => {
                        const locked = Boolean(bp.nitroOnly && !isNitro);
                        const selectable = !locked || novaPreviewMode;
                        return (
                          <button
                            key={bp.key}
                            type="button"
                            onClick={() => {
                              if (!selectable) {
                                showToast('Bu hareketli afiş teması Orbit Nova gerektirir.', 'info');
                                onOpenNitro?.();
                                return;
                              }
                              setBannerPreset(bp.key);
                            }}
                            className={`rounded-xl border overflow-hidden text-left transition-all ${
                              bannerPreset === bp.key
                                ? 'border-[#A855F7] ring-2 ring-[#A855F7]/30'
                                : 'border-slate-200 dark:border-[#29293D]'
                            }`}
                          >
                            <ProfileBannerSurface
                              bannerColor={bannerColor}
                              bannerPreset={bp.key}
                              className="h-9"
                            />
                            <div className="px-2 py-1.5 bg-white dark:bg-[#10111B] flex items-center justify-between gap-1">
                              <span className="text-[11px] font-semibold truncate">{bp.label}</span>
                              {locked && <Lock className="w-3 h-3 text-fuchsia-400 shrink-0" />}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <button
                      type="button"
                      disabled={bannerUploading}
                      onClick={() => bannerInputRef.current?.click()}
                      className="w-full h-11 px-4 rounded-2xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold flex items-center justify-center gap-2 orbit-press"
                    >
                      <ImagePlus className="w-4 h-4" />
                      {bannerUploading ? 'Afiş Yükleniyor...' : 'Afiş Görseli / GIF Yükle'}
                    </button>
                    {profile.bannerUrl && (
                      <button
                        type="button"
                        onClick={() => void handleRemoveBanner()}
                        className="w-full h-10 px-4 rounded-2xl border border-[#EF4444]/30 bg-[#EF4444]/10 text-xs font-semibold text-[#EF4444] flex items-center justify-center gap-2"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Yüklü Afişi Kaldır
                      </button>
                    )}
                  </div>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
