import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  Award,
  Ban,
  Bot,
  Calendar,
  Check,
  Clock,
  Copy,
  Crown,
  Disc3,
  Edit3,
  ExternalLink,
  Flag,
  Flame,
  Gavel,
  Globe,
  Headphones,
  History,
  KeyRound,
  Layers,
  MessageSquare,
  MoreHorizontal,
  Palette,
  Plus,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserMinus,
  UserPlus,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { apiFetch, ApiError, resolveMediaUrl } from '../client/api.ts';
import { useAuth } from '../client/AuthContext.tsx';
import { useToast } from '../client/ToastContext.tsx';
import { wsClient } from '../client/wsClient.ts';
import {
  ACTIVITY_LABELS,
  ANIMATION_CATALOG,
  AVATAR_FRAMES,
  BADGE_CATALOG,
  CARD_FRAME_STYLES,
  CURATED_BADGE_KEYS,
  PROFILE_BG_CATALOG,
  PROFILE_EFFECTS,
  TITLE_CATALOG,
  calculateLevelFromXp,
  type AvatarFrameKey,
  type BadgeKey,
  type CardFrameStyleKey,
  type DisplayNameStyleKey,
  type NameplateStyleKey,
  type ProfileEffectKey,
} from '../shared/badges.ts';
import { PERMISSION_LABELS, type Permission } from '../shared/permissions.ts';
import type { MemberWarning, ModerationLog, Role, UserProfile } from '../shared/types.ts';
import { BadgeGlyph, BadgeStrip, fetchBadgeStats } from './BadgeStrip.tsx';
import { BotBadge, FlameStreakBadge, NitroBadge } from './BotBadge.tsx';
import {
  DisplayNameText,
  getStatusLabel,
  ProfileBannerSurface,
  ProfileNameplateSurface,
  UserAvatar,
} from './UserAvatar.tsx';

export interface ProfileServerContext {
  serverId?: string;
  serverName: string;
  serverIconUrl?: string | null;
  serverBadgeLabel?: string;
  serverBadgeColor?: string;
  nickname?: string | null;
  serverPronouns?: string;
  serverBio?: string;
  serverAvatarFrame?: AvatarFrameKey | 'inherit';
  serverProfileEffect?: ProfileEffectKey | 'inherit';
  serverNameplateStyle?: NameplateStyleKey | 'inherit';
  serverDisplayNameStyle?: DisplayNameStyleKey | 'inherit';
  serverCardFrameStyle?: CardFrameStyleKey | 'inherit';
  isOwner: boolean;
  viewerIsOwner?: boolean;
  viewerPermissions?: Permission[];
  viewerHighestRolePosition?: number;
  targetHighestRolePosition?: number;
  mutedUntil?: string | null;
  muteScope?: 'all' | 'text' | 'voice';
  roles: Role[];
  memberRoleIds: string[];
  joinedAt?: string;
}

const REPORT_CATEGORIES = [
  'Spam / Reklam',
  'Taciz / Hakaret',
  'Uygunsuz İçerik',
  'Dolandırıcılık / Güvenlik',
  'Diğer',
] as const;

interface Props {
  userId: string;
  serverContext?: ProfileServerContext;
  onClose: () => void;
  onOpenDm: (conversationId: string) => void;
  onEditProfile?: (scope?: 'global' | 'server', serverId?: string) => void;
  onOpenAppearance?: () => void;
  onOpenNitro?: () => void;
  onOpenBadges?: () => void;
  onOpenAchievements?: () => void;
  onOpenBotProfile?: () => void;
  onOpenBotPanel?: () => void;
  onModerationApplied?: () => void;
}

function formatTurkishDate(iso?: string): string {
  if (!iso) return '';
  const normalized = iso.endsWith('Z') || iso.includes('+') ? iso : `${iso.replace(' ', 'T')}Z`;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
}

function sanitizeHttpUrl(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const u = new URL(withProto);
    if (u.protocol === 'http:' || u.protocol === 'https:') return u.toString();
  } catch {
    return null;
  }
  return null;
}

function formatListeningTime(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function UserProfileModal({
  userId,
  serverContext,
  onClose,
  onOpenDm,
  onEditProfile,
  onOpenAppearance,
  onOpenNitro,
  onOpenBadges,
  onOpenAchievements,
  onOpenBotProfile,
  onOpenBotPanel,
  onModerationApplied,
}: Props) {
  const { profile: me, updateProfileState } = useAuth();
  const { showToast } = useToast();
  const [target, setTarget] = useState<UserProfile | null>(null);
  const [mutualServers, setMutualServers] = useState<Array<{ id: string; name: string; iconUrl: string | null }>>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'overview' | 'activity' | 'collection'>('overview');
  const [menuOpen, setMenuOpen] = useState(false);
  const [statusEditing, setStatusEditing] = useState(false);
  const [serverNickEditing, setServerNickEditing] = useState(false);
  const [serverNickDraft, setServerNickDraft] = useState(serverContext?.nickname || '');
  const [savingServerNick, setSavingServerNick] = useState(false);
  const [upsellDismissed, setUpsellDismissed] = useState(() => {
    try {
      return window.localStorage.getItem('orbit_profile_style_card_dismissed') === '1';
    } catch {
      return false;
    }
  });
  const [reportOpen, setReportOpen] = useState(false);
  const [reportCategory, setReportCategory] = useState<string>(REPORT_CATEGORIES[0]);
  const [reportReason, setReportReason] = useState('');
  const [reportError, setReportError] = useState<string | null>(null);
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [blockBusy, setBlockBusy] = useState(false);
  const [copiedTag, setCopiedTag] = useState(false);
  const [quickCustomStatus, setQuickCustomStatus] = useState('');
  const [savingQuickStatus, setSavingQuickStatus] = useState(false);
  const [badgeActionKey, setBadgeActionKey] = useState<BadgeKey | null>(null);

  // Moderation UI state
  const [modPanel, setModPanel] = useState<'none' | 'timeout' | 'warn' | 'kick' | 'roles' | 'history' | 'perms'>('none');
  const [modBusy, setModBusy] = useState(false);
  const [timeoutMinutes, setTimeoutMinutes] = useState(10);
  const [timeoutScope, setTimeoutScope] = useState<'all' | 'text' | 'voice'>('all');
  const [timeoutReason, setTimeoutReason] = useState('');
  const [warnReason, setWarnReason] = useState('');
  const [kickReason, setKickReason] = useState('');
  const [banModalOpen, setBanModalOpen] = useState(false);
  const [banReason, setBanReason] = useState('');
  const [roleDraftIds, setRoleDraftIds] = useState<string[]>(serverContext?.memberRoleIds || []);
  const [modHistory, setModHistory] = useState<{ logs: ModerationLog[]; warnings: MemberWarning[]; isBanned: boolean } | null>(null);
  const [effectivePerms, setEffectivePerms] = useState<{ permissions: Permission[]; isOwner: boolean; highestRolePosition: number } | null>(null);
  const [localMutedUntil, setLocalMutedUntil] = useState<string | null | undefined>(serverContext?.mutedUntil);
  const [listenNowMs, setListenNowMs] = useState(() => Date.now());

  useEffect(() => {
    let active = true;
    setLoading(true);
    (async () => {
      try {
        const res = await apiFetch<{
          profile: UserProfile;
          mutualServers: Array<{ id: string; name: string; iconUrl: string | null }>;
        }>(`/users/${userId}/profile`);
        if (active) {
          setTarget(res.profile);
          setQuickCustomStatus(res.profile.customStatus || '');
          setMutualServers(res.mutualServers);
        }
      } catch {
        if (active) showToast('Profil yüklenemedi.', 'error');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [userId, showToast]);

  useEffect(() => {
    return wsClient.onEvent((ev) => {
      if (ev.type !== 'presence:update') return;
      const p = ev.payload;
      if (String(p.userId) !== userId) return;
      setTarget((prev) =>
        prev
          ? {
              ...prev,
              status: (p.status as UserProfile['status']) ?? prev.status,
              isOnline: p.isOnline !== undefined ? Boolean(p.isOnline) : prev.isOnline,
              ...(p.customStatus !== undefined ? { customStatus: String(p.customStatus || '') } : {}),
              ...(p.listening !== undefined ? { listening: (p.listening as UserProfile['listening']) ?? null } : {}),
            }
          : prev
      );
    });
  }, [userId]);

  useEffect(() => {
    if (!target?.listening?.isPlaying) return;
    setListenNowMs(Date.now());
    const id = window.setInterval(() => setListenNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [target?.listening?.isPlaying, target?.listening?.startedAt, target?.listening?.sourceUrl]);

  const handleCopyTag = async () => {
    if (!target) return;
    const fullTag = `${target.username}#${target.discriminator || '0000'}`;
    await navigator.clipboard?.writeText(fullTag).catch(() => {});
    setCopiedTag(true);
    showToast(`Etiket kopyalandı: ${fullTag}`, 'success');
    window.setTimeout(() => setCopiedTag(false), 1800);
  };

  const handleSaveQuickStatus = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setSavingQuickStatus(true);
    try {
      const res = await apiFetch<{ profile: UserProfile }>('/users/me/profile', {
        method: 'PATCH',
        body: JSON.stringify({ customStatus: quickCustomStatus.trim() }),
      });
      setTarget(res.profile);
      updateProfileState(res.profile);
      setStatusEditing(false);
      showToast('Durum notunuz güncellendi.', 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Durum güncellenemedi.', 'error');
    } finally {
      setSavingQuickStatus(false);
    }
  };

  const handleSaveServerNickname = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!serverContext?.serverId || !target) return;
    setSavingServerNick(true);
    try {
      const res = await apiFetch<{ nickname: string | null }>(
        `/servers/${serverContext.serverId}/members/${target.userId}/nickname`,
        {
          method: 'PATCH',
          body: JSON.stringify({ nickname: serverNickDraft.trim() }),
        }
      );
      setServerNickDraft(res.nickname || '');
      setServerNickEditing(false);
      onModerationApplied?.();
      showToast(res.nickname ? 'Sunucu takma adınız güncellendi.' : 'Sunucu takma adınız sıfırlandı.', 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Sunucu takma adı güncellenemedi.', 'error');
    } finally {
      setSavingServerNick(false);
    }
  };

  const handleDismissUpsell = () => {
    setUpsellDismissed(true);
    try {
      window.localStorage.setItem('orbit_profile_style_card_dismissed', '1');
    } catch {
      // ignore storage errors
    }
  };

  const handleFounderToggleBadge = async (key: BadgeKey, owned: boolean) => {
    if (!target || !me?.isFounder) return;
    setBadgeActionKey(key);
    try {
      const res = await apiFetch<{ profile: UserProfile }>('/badges/assign', {
        method: owned ? 'DELETE' : 'POST',
        body: JSON.stringify({ userId: target.userId, badgeKey: key }),
      });
      setTarget(res.profile);
      if (target.userId === me.userId) {
        updateProfileState(res.profile);
      }
      await fetchBadgeStats(true);
      showToast(
        owned ? `${BADGE_CATALOG[key].label} rozeti kaldırıldı.` : `${BADGE_CATALOG[key].label} rozeti verildi.`,
        owned ? 'info' : 'success'
      );
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Rozet işlemi başarısız.', 'error');
    } finally {
      setBadgeActionKey(null);
    }
  };

  const handleStartDm = async () => {
    try {
      const res = await apiFetch<{ conversation: { id: string } }>('/dm/conversations', {
        method: 'POST',
        body: JSON.stringify({ participantIds: [userId] }),
      });
      onOpenDm(res.conversation.id);
      onClose();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Sohbet başlatılamadı.', 'error');
    }
  };

  const handleAddFriend = async () => {
    if (!target) return;
    try {
      await apiFetch('/friends/request', {
        method: 'POST',
        body: JSON.stringify({ usernameOrId: `${target.username}#${target.discriminator || '0000'}` }),
      });
      showToast('Arkadaşlık isteği gönderildi.', 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'İstek gönderilemedi.', 'error');
    }
  };

  const handleToggleBlock = async () => {
    if (!target || blockBusy) return;
    setBlockBusy(true);
    try {
      if (target.isBlockedByMe) {
        await apiFetch(`/blocks/${userId}`, { method: 'DELETE' });
        setTarget((prev) => (prev ? { ...prev, isBlockedByMe: false } : prev));
        showToast(`${target.displayName} engeli kaldırıldı.`, 'success');
      } else {
        await apiFetch('/blocks', { method: 'POST', body: JSON.stringify({ userId }) });
        setTarget((prev) => (prev ? { ...prev, isBlockedByMe: true } : prev));
        showToast(`${target.displayName} engellendi. İstediğiniz zaman buradan açabilirsiniz.`, 'info');
      }
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Engelleme durumu güncellenemedi.', 'error');
    } finally {
      setBlockBusy(false);
    }
  };

  const handleReport = async () => {
    if (reportSubmitting) return;
    const trimmed = reportReason.trim();
    if (!trimmed) {
      setReportError('Şikâyet nedeni boş bırakılamaz.');
      return;
    }
    if (trimmed.length < 3) {
      setReportError('Şikâyet nedeni en az 3 karakter olmalıdır.');
      return;
    }
    setReportError(null);
    setReportSubmitting(true);
    try {
      await apiFetch('/reports', {
        method: 'POST',
        body: JSON.stringify({
          targetType: 'user',
          targetId: userId,
          category: reportCategory,
          reason: trimmed,
          serverId: serverContext?.serverId,
        }),
      });
      showToast('Şikâyetiniz moderasyon ekibine iletildi.', 'success');
      setReportOpen(false);
      setReportReason('');
      setReportError(null);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Şikâyet gönderilemedi.';
      setReportError(msg);
      showToast(msg, 'error');
    } finally {
      setReportSubmitting(false);
    }
  };

  useEffect(() => {
    setRoleDraftIds(serverContext?.memberRoleIds || []);
    setLocalMutedUntil(serverContext?.mutedUntil);
    setServerNickDraft(serverContext?.nickname || '');
  }, [userId, serverContext?.memberRoleIds, serverContext?.mutedUntil, serverContext?.nickname]);

  const memberRoles = serverContext
    ? serverContext.roles
        .filter((r) => serverContext.memberRoleIds.includes(r.id) && !r.isDefault)
        .sort((a, b) => b.position - a.position)
    : [];

  const highestColor = memberRoles.find((r) => r.color && r.color !== '#64748B')?.color;
  const safeWebsite = sanitizeHttpUrl(target?.websiteUrl);
  const isSelf = me?.userId === target?.userId;
  const ownedBadgeKeys = new Set((target?.badges || []).map((b) => b.key));
  const isOfficialBot = target?.userId === 'bot-orbit-official';

  const viewerPerms = new Set(serverContext?.viewerPermissions || []);
  const canBeatTarget = Boolean(
    serverContext?.serverId &&
      !isSelf &&
      !serverContext.isOwner &&
      (serverContext.viewerIsOwner ||
        (serverContext.viewerHighestRolePosition ?? 0) > (serverContext.targetHighestRolePosition ?? 0))
  );
  const canTimeout = canBeatTarget && viewerPerms.has('MUTE_MEMBERS');
  const canWarn = canBeatTarget && (viewerPerms.has('MUTE_MEMBERS') || viewerPerms.has('KICK_MEMBERS'));
  const canKick = canBeatTarget && viewerPerms.has('KICK_MEMBERS');
  const canBan = canBeatTarget && viewerPerms.has('BAN_MEMBERS');
  const canManageRoles = canBeatTarget && viewerPerms.has('MANAGE_MEMBERS');
  const canViewModHistory = Boolean(
    serverContext?.serverId &&
      !isSelf &&
      (viewerPerms.has('MUTE_MEMBERS') ||
        viewerPerms.has('KICK_MEMBERS') ||
        viewerPerms.has('BAN_MEMBERS') ||
        viewerPerms.has('MANAGE_SERVER'))
  );
  const canViewPermissions = Boolean(serverContext?.serverId);
  const isCurrentlyMuted = Boolean(localMutedUntil && new Date(localMutedUntil).getTime() > Date.now());

  const loadModerationHistory = async () => {
    if (!serverContext?.serverId) return;
    try {
      const res = await apiFetch<{ logs: ModerationLog[]; warnings: MemberWarning[]; isBanned: boolean }>(
        `/servers/${serverContext.serverId}/members/${userId}/moderation-history`
      );
      setModHistory(res);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Moderasyon geçmişi yüklenemedi.', 'error');
    }
  };

  const loadEffectivePermissions = async () => {
    if (!serverContext?.serverId) return;
    try {
      const res = await apiFetch<{ permissions: Permission[]; isOwner: boolean; highestRolePosition: number }>(
        `/servers/${serverContext.serverId}/members/${userId}/permissions`
      );
      setEffectivePerms(res);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'İzinler yüklenemedi.', 'error');
    }
  };

  const handleApplyTimeout = async (minutes: number) => {
    if (!serverContext?.serverId) return;
    setModBusy(true);
    try {
      const res = await apiFetch<{ mutedUntil: string | null }>(
        `/servers/${serverContext.serverId}/members/${userId}/timeout`,
        {
          method: 'POST',
          body: JSON.stringify({
            minutes,
            scope: timeoutScope,
            reason: timeoutReason.trim(),
          }),
        }
      );
      setLocalMutedUntil(res.mutedUntil);
      setTimeoutReason('');
      setModPanel('none');
      showToast(minutes > 0 ? `Üye ${minutes} dk süreli susturuldu.` : 'Süreli susturma kaldırıldı.', 'success');
      onModerationApplied?.();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Susturma işlemi başarısız.', 'error');
    } finally {
      setModBusy(false);
    }
  };

  const handleApplyWarn = async () => {
    if (!serverContext?.serverId || warnReason.trim().length < 2) {
      showToast('Lütfen en az 2 karakterlik uyarı nedeni yazın.', 'error');
      return;
    }
    setModBusy(true);
    try {
      const res = await apiFetch<{ activeCount: number; escalation: string | null }>(
        `/servers/${serverContext.serverId}/members/${userId}/warn`,
        {
          method: 'POST',
          body: JSON.stringify({ reason: warnReason.trim() }),
        }
      );
      setWarnReason('');
      setModPanel('none');
      showToast(
        res.escalation
          ? `Uyarı verildi (#${res.activeCount}) ve eşik yaptırımı uygulandı (${res.escalation}).`
          : `Uyarı kaydedildi (Aktif uyarı: #${res.activeCount}).`,
        'success'
      );
      onModerationApplied?.();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Uyarı verilemedi.', 'error');
    } finally {
      setModBusy(false);
    }
  };

  const handleRevokeWarning = async (warningId: string) => {
    if (!serverContext?.serverId) return;
    try {
      await apiFetch(`/servers/${serverContext.serverId}/warnings/${warningId}`, { method: 'DELETE' });
      showToast('Uyarı kaldırıldı.', 'info');
      await loadModerationHistory();
      onModerationApplied?.();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Uyarı kaldırılamadı.', 'error');
    }
  };

  const handleKick = async () => {
    if (!serverContext?.serverId) return;
    setModBusy(true);
    try {
      await apiFetch(`/servers/${serverContext.serverId}/members/${userId}/kick`, {
        method: 'POST',
        body: JSON.stringify({ reason: kickReason.trim() }),
      });
      showToast(`${target?.displayName || 'Üye'} sunucudan çıkarıldı.`, 'info');
      onModerationApplied?.();
      onClose();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Üye çıkarılamadı.', 'error');
    } finally {
      setModBusy(false);
    }
  };

  const handleConfirmServerBan = async () => {
    if (!serverContext?.serverId) return;
    setModBusy(true);
    try {
      await apiFetch(`/servers/${serverContext.serverId}/members/${userId}/ban`, {
        method: 'POST',
        body: JSON.stringify({ reason: banReason.trim() }),
      });
      showToast(`${target?.displayName || 'Üye'} "${serverContext.serverName}" sunucusundan yasaklandı.`, 'info');
      setBanModalOpen(false);
      onModerationApplied?.();
      onClose();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Yasaklama işlemi başarısız.', 'error');
    } finally {
      setModBusy(false);
    }
  };

  const handleSaveRoles = async () => {
    if (!serverContext?.serverId) return;
    setModBusy(true);
    try {
      await apiFetch(`/servers/${serverContext.serverId}/members/${userId}/roles`, {
        method: 'PUT',
        body: JSON.stringify({ roleIds: roleDraftIds }),
      });
      showToast('Üye rolleri güncellendi.', 'success');
      setModPanel('none');
      onModerationApplied?.();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Roller güncellenemedi.', 'error');
    } finally {
      setModBusy(false);
    }
  };

  const effectiveName = (serverContext?.nickname || target?.displayName || '').trim();
  const hasServerNickname = Boolean(serverContext?.nickname && target && serverContext.nickname !== target.displayName);
  const effectivePronouns = (serverContext?.serverPronouns || target?.pronouns || '').trim();
  const effectiveBio = (serverContext?.serverBio || target?.bio || '').trim();
  const effectiveFrame: AvatarFrameKey =
    serverContext?.serverAvatarFrame && serverContext.serverAvatarFrame !== 'inherit'
      ? serverContext.serverAvatarFrame
      : (target?.avatarFrame || 'none');
  const effectiveEffect: ProfileEffectKey =
    serverContext?.serverProfileEffect && serverContext.serverProfileEffect !== 'inherit'
      ? serverContext.serverProfileEffect
      : (target?.profileEffect || 'none');
  const effectiveNameplate: NameplateStyleKey =
    serverContext?.serverNameplateStyle && serverContext.serverNameplateStyle !== 'inherit'
      ? serverContext.serverNameplateStyle
      : (target?.nameplateStyle || 'none');
  const effectiveDisplayNameStyle: DisplayNameStyleKey =
    serverContext?.serverDisplayNameStyle && serverContext.serverDisplayNameStyle !== 'inherit'
      ? serverContext.serverDisplayNameStyle
      : (target?.displayNameStyle || 'default');
  const effectiveCardFrame: CardFrameStyleKey =
    serverContext?.serverCardFrameStyle && serverContext.serverCardFrameStyle !== 'inherit'
      ? serverContext.serverCardFrameStyle
      : (target?.cardFrameStyle || 'none');
  const cardFrameMeta = CARD_FRAME_STYLES.find((c) => c.key === effectiveCardFrame);
  const profileBgClass =
    target?.equippedProfileBg && target.equippedProfileBg !== 'none'
      ? PROFILE_BG_CATALOG.find((bg) => bg.key === target.equippedProfileBg)?.bgClass || ''
      : '';
  const profileAnimClass =
    target?.equippedAnimation && target.equippedAnimation !== 'none'
      ? ANIMATION_CATALOG.find((a) => a.key === target.equippedAnimation)?.animClass || ''
      : '';
  const equippedTitleMeta =
    target?.equippedTitle && target.equippedTitle !== 'none'
      ? TITLE_CATALOG.find((t) => t.key === target.equippedTitle)
      : null;
  const effectiveServerBadge =
    serverContext?.serverBadgeLabel && serverContext.serverBadgeLabel.trim()
      ? { label: serverContext.serverBadgeLabel.trim(), color: serverContext.serverBadgeColor || '#7C3AED' }
      : target?.featuredServerBadge?.label
      ? { label: target.featuredServerBadge.label, color: target.featuredServerBadge.color || '#7C3AED' }
      : null;
  const hasActivity = Boolean((target?.activityType && target?.activityText) || target?.listening);

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm sm:p-4" onClick={onClose}>
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        className={`w-full sm:max-w-[440px] max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#131420] border-t sm:border border-slate-200 dark:border-[#29293D] shadow-2xl ${cardFrameMeta?.frameClass || ''} ${profileBgClass} ${profileAnimClass}`}
        onClick={(e) => e.stopPropagation()}
      >
        <ProfileBannerSurface
          bannerUrl={target?.bannerUrl}
          bannerPreset={target?.bannerPreset}
          bannerColor={target?.bannerColor}
          profileEffect={effectiveEffect}
          className="h-28 sm:h-32"
        >
          <div className="w-10 h-1 rounded-full bg-white/40 mx-auto mt-2.5 sm:hidden" aria-hidden="true" />
          <div className="absolute top-3 right-3 z-20 flex items-center gap-1.5">
            {target && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setMenuOpen((v) => !v)}
                  aria-label="Profil seçenekleri"
                  className="w-8 h-8 rounded-full bg-black/45 hover:bg-black/65 text-white flex items-center justify-center backdrop-blur-sm transition-colors orbit-press"
                >
                  <MoreHorizontal className="w-4 h-4" />
                </button>
                {menuOpen && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} aria-hidden="true" />
                    <div className="absolute right-0 top-10 z-30 w-52 rounded-xl bg-white dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] shadow-2xl p-1.5 text-xs space-y-0.5 animate-orbit-pop">
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          void handleCopyTag();
                        }}
                        className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-[#222238] flex items-center gap-2 text-slate-700 dark:text-[#F8FAFC]"
                      >
                        <Copy className="w-3.5 h-3.5 text-slate-400" />
                        <span>ORBIT Etiketini Kopyala</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          void navigator.clipboard?.writeText(target.userId).catch(() => {});
                          showToast('Kullanıcı ID kopyalandı.', 'success');
                        }}
                        className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-[#222238] flex items-center gap-2 text-slate-700 dark:text-[#F8FAFC]"
                      >
                        <Layers className="w-3.5 h-3.5 text-slate-400" />
                        <span>Kullanıcı ID Kopyala</span>
                      </button>
                      {isSelf ? (
                        <>
                          {onOpenAppearance && (
                            <button
                              type="button"
                              onClick={() => {
                                setMenuOpen(false);
                                onOpenAppearance();
                              }}
                              className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-[#222238] flex items-center gap-2 text-[#A855F7]"
                            >
                              <Palette className="w-3.5 h-3.5" />
                              <span>Görünüm &amp; Efektler</span>
                            </button>
                          )}
                          {onOpenBadges && (
                            <button
                              type="button"
                              onClick={() => {
                                setMenuOpen(false);
                                onClose();
                                onOpenBadges();
                              }}
                              className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-[#222238] flex items-center gap-2 text-amber-400"
                            >
                              <Award className="w-3.5 h-3.5" />
                              <span>Rozet Kataloğu</span>
                            </button>
                          )}
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setMenuOpen(false);
                              void handleToggleBlock();
                            }}
                            disabled={blockBusy}
                            className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-rose-500/10 flex items-center gap-2 text-rose-500"
                          >
                            {target.isBlockedByMe ? <ShieldCheck className="w-3.5 h-3.5" /> : <Ban className="w-3.5 h-3.5" />}
                            <span>{target.isBlockedByMe ? 'Engeli Kaldır' : 'Kullanıcıyı Engelle'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setMenuOpen(false);
                              setReportOpen(true);
                              setActiveTab('overview');
                              setReportError(null);
                            }}
                            className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-amber-500/10 flex items-center gap-2 text-amber-500"
                          >
                            <Flag className="w-3.5 h-3.5" />
                            <span>Kullanıcıyı Şikâyet Et</span>
                          </button>
                        </>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Profili kapat"
              className="w-8 h-8 rounded-full bg-black/45 hover:bg-black/65 text-white flex items-center justify-center backdrop-blur-sm transition-colors orbit-press"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </ProfileBannerSurface>

        <div className="px-5 pb-6 -mt-10 relative z-[2] space-y-4">
          {loading || !target ? (
            <div className="py-12 space-y-4">
              <div className="w-20 h-20 rounded-full bg-slate-200 dark:bg-[#19192A] ring-4 ring-white dark:ring-[#131420] orbit-skeleton" />
              <div className="h-5 w-44 rounded-lg bg-slate-200 dark:bg-[#19192A] orbit-skeleton" />
              <div className="h-4 w-32 rounded-lg bg-slate-200 dark:bg-[#19192A] orbit-skeleton" />
              <div className="h-24 w-full rounded-2xl bg-slate-200 dark:bg-[#19192A] orbit-skeleton" />
            </div>
          ) : (
            <>
              {/* Avatar & Primary Companion Action */}
              <div className="flex items-end justify-between gap-3">
                <div className="ring-4 ring-white dark:ring-[#131420] rounded-full shrink-0">
                  <UserAvatar
                    src={target.avatarUrl}
                    name={effectiveName}
                    status={target.status}
                    frame={effectiveFrame}
                    size="xl"
                  />
                </div>

                {isSelf ? (
                  <button
                    type="button"
                    onClick={() => {
                      setQuickCustomStatus(target.customStatus || '');
                      setStatusEditing((v) => !v);
                    }}
                    className="mb-1 max-w-[230px] px-3 py-1.5 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50/95 dark:bg-[#19192A]/95 hover:border-[#A855F7]/60 text-xs text-slate-600 dark:text-[#CBD5E1] flex items-center gap-1.5 transition-colors shadow-sm orbit-press"
                    title="Durum notunu güncelle"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#A855F7] shrink-0" />
                    <span className="truncate">
                      {target.customStatus ? target.customStatus : 'Durum notu ekle...'}
                    </span>
                  </button>
                ) : (
                  <div className="flex items-center gap-1.5 flex-wrap justify-end mb-1">
                    <button
                      type="button"
                      onClick={handleStartDm}
                      disabled={Boolean(target.isBlockedByMe)}
                      title={target.isBlockedByMe ? 'Mesaj göndermek için önce engeli kaldırın' : 'Mesaj Gönder'}
                      className="h-9 px-3.5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap orbit-press"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      Mesaj
                    </button>
                    <button
                      type="button"
                      onClick={handleAddFriend}
                      disabled={Boolean(target.isBlockedByMe)}
                      title="Arkadaş Ekle"
                      className="h-9 w-9 rounded-xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#19192A] hover:border-[#A855F7]/50 disabled:opacity-50 flex items-center justify-center orbit-press"
                    >
                      <UserPlus className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              {/* Inline Status Note Editor (Self) */}
              {isSelf && statusEditing && (
                <form
                  onSubmit={handleSaveQuickStatus}
                  className="p-2.5 rounded-2xl border border-[#A855F7]/40 bg-slate-50 dark:bg-[#19192A] flex items-center gap-1.5 animate-orbit-pop"
                >
                  <input
                    type="text"
                    maxLength={80}
                    autoFocus
                    value={quickCustomStatus}
                    onChange={(e) => setQuickCustomStatus(e.target.value)}
                    placeholder="Bugün aklında ne var? (ör. Yayın açık)"
                    className="flex-1 h-8 px-2.5 rounded-xl bg-white dark:bg-[#10111B] border border-slate-200 dark:border-[#29293D] text-xs outline-none focus:border-[#A855F7]"
                  />
                  {quickCustomStatus && (
                    <button
                      type="button"
                      onClick={() => setQuickCustomStatus('')}
                      title="Temizle"
                      className="h-8 w-8 rounded-xl border border-slate-200 dark:border-[#29293D] text-slate-400 hover:text-rose-400 flex items-center justify-center shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={savingQuickStatus}
                    className="h-8 px-3 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold shrink-0 transition-colors orbit-press"
                  >
                    {savingQuickStatus ? '...' : 'Kaydet'}
                  </button>
                </form>
              )}

              {/* Identity Header + Nameplate + Inline Server Tag & Earned Badges */}
              <ProfileNameplateSurface styleKey={effectiveNameplate} className="space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3
                    className="text-xl font-bold tracking-tight"
                    style={highestColor && effectiveDisplayNameStyle !== 'nova_kinetic' ? { color: highestColor } : undefined}
                  >
                    <DisplayNameText name={effectiveName} styleKey={effectiveDisplayNameStyle} />
                  </h3>
                  {target.isBot && <BotBadge verified={target.isVerifiedBot} />}
                  {!target.isBot && target.nitroTier === 'nitro' && <NitroBadge />}
                  {equippedTitleMeta && (
                    <span className="text-xs font-semibold" style={{ color: equippedTitleMeta.color }}>
                      {equippedTitleMeta.label}
                    </span>
                  )}
                  {serverContext?.isOwner && (
                    <span
                      title={`${serverContext.serverName} Sahibi`}
                      className="inline-flex items-center text-[#F59E0B]"
                    >
                      <Crown className="w-4 h-4 fill-[#F59E0B]/20" />
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-[#A1A1B5] flex-wrap">
                  <button
                    type="button"
                    onClick={() => void handleCopyTag()}
                    title="Kalıcı ORBIT etiketini kopyala"
                    className="inline-flex items-center gap-1 font-mono hover:text-[#7C3AED] dark:hover:text-[#C084FC] transition-colors"
                  >
                    <span>{target.username}</span>
                    <span className="text-[#7C3AED] dark:text-[#C084FC] font-semibold">
                      #{target.discriminator || '0000'}
                    </span>
                    {copiedTag ? <Check className="w-3 h-3 text-[#22C55E]" /> : <Copy className="w-3 h-3 opacity-60" />}
                  </button>

                  {hasServerNickname && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="truncate max-w-[140px]">Ana ad: {target.displayName}</span>
                    </>
                  )}

                  {effectivePronouns && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{effectivePronouns}</span>
                    </>
                  )}

                  <span aria-hidden="true">·</span>
                  <span>{getStatusLabel(target.status)}</span>
                </div>

                {/* Inline Server Tag + Showcase Badge Icons Row */}
                {(effectiveServerBadge || (target.badges && target.badges.length > 0)) && (
                  <div className="flex items-center gap-2 pt-0.5 flex-wrap">
                    {effectiveServerBadge && (
                      <span
                        className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg text-[11px] font-bold border"
                        style={{
                          borderColor: `${effectiveServerBadge.color}55`,
                          backgroundColor: `${effectiveServerBadge.color}1A`,
                          color: effectiveServerBadge.color,
                        }}
                      >
                        <Shield className="w-3 h-3 shrink-0" />
                        <span>{effectiveServerBadge.label}</span>
                      </span>
                    )}
                    {target.badges && target.badges.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setActiveTab('collection')}
                        title="Rozet koleksiyonunu görüntüle"
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] hover:border-[#A855F7]/50 transition-colors"
                      >
                        {target.badges.slice(0, 4).map((b) => (
                          <BadgeGlyph key={b.key} badgeKey={b.key as BadgeKey} color={b.color} sizePx={13} />
                        ))}
                        {target.badges.length > 4 && (
                          <span className="text-[10px] font-mono text-slate-400">+{target.badges.length - 4}</span>
                        )}
                      </button>
                    )}
                  </div>
                )}

                {!isSelf && target.customStatus && (
                  <p className="text-xs text-slate-600 dark:text-[#CBD5E1] pt-1">
                    “{target.customStatus}”
                  </p>
                )}
              </ProfileNameplateSurface>

              {/* Primary Self Profile Actions (Global + Per-Server Profile) */}
              {isSelf && (onEditProfile || serverContext?.serverId) && (
                <div className="flex items-center gap-2">
                  {onEditProfile && (
                    <button
                      type="button"
                      onClick={() => onEditProfile('global')}
                      className="flex-1 h-9 px-3 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap orbit-press"
                    >
                      <Edit3 className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">Ana Profili Düzenle</span>
                    </button>
                  )}
                  {serverContext?.serverId && onEditProfile && (
                    <button
                      type="button"
                      onClick={() => onEditProfile('server', serverContext.serverId)}
                      className="flex-1 h-9 px-3 rounded-xl border border-slate-200 dark:border-[#29293D] bg-slate-100/80 dark:bg-[#19192A] hover:border-[#A855F7]/50 text-xs font-semibold flex items-center justify-center gap-1.5 text-slate-700 dark:text-[#F8FAFC] transition-colors whitespace-nowrap orbit-press"
                    >
                      <Layers className="w-3.5 h-3.5 shrink-0 text-[#A855F7]" />
                      <span className="truncate">Sunucu Profili</span>
                    </button>
                  )}
                  {serverContext?.serverId && (
                    <button
                      type="button"
                      onClick={() => {
                        setServerNickDraft(serverContext.nickname || '');
                        setServerNickEditing((v) => !v);
                      }}
                      title="Hızlı Sunucu Takma Adı"
                      className={`h-9 w-9 rounded-xl border flex items-center justify-center shrink-0 transition-colors orbit-press ${
                        serverNickEditing
                          ? 'border-[#A855F7] bg-[#7C3AED]/15 text-[#7C3AED] dark:text-[#C084FC]'
                          : 'border-slate-200 dark:border-[#29293D] bg-slate-100/80 dark:bg-[#19192A] hover:border-[#A855F7]/50 text-slate-700 dark:text-[#F8FAFC]'
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}

              {/* Inline Per-Server Nickname Editor */}
              {isSelf && serverNickEditing && serverContext?.serverId && (
                <form
                  onSubmit={handleSaveServerNickname}
                  className="p-3 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#19192A] space-y-2 animate-orbit-pop"
                >
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-[#A1A1B5]">
                    <span>
                      <strong className="text-slate-800 dark:text-[#F8FAFC]">{serverContext.serverName}</strong> içindeki görünen adın
                    </span>
                    <button
                      type="button"
                      onClick={() => setServerNickEditing(false)}
                      className="text-slate-400 hover:text-slate-900 dark:hover:text-white"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      maxLength={36}
                      value={serverNickDraft}
                      onChange={(e) => setServerNickDraft(e.target.value)}
                      placeholder={target.displayName}
                      className="flex-1 h-8 px-2.5 rounded-xl bg-white dark:bg-[#10111B] border border-slate-200 dark:border-[#29293D] text-xs outline-none focus:border-[#A855F7]"
                    />
                    <button
                      type="submit"
                      disabled={savingServerNick}
                      className="h-8 px-3 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold shrink-0 orbit-press"
                    >
                      {savingServerNick ? '...' : 'Kaydet'}
                    </button>
                  </div>
                </form>
              )}

              {/* ORBIT 3-Tab Segmented Navigation */}
              <div className="flex items-center gap-1 border-b border-slate-200 dark:border-[#29293D] pt-1">
                {[
                  { id: 'overview' as const, label: 'Genel Bakış' },
                  { id: 'activity' as const, label: hasActivity ? 'Etkinlik · Canlı' : 'Etkinlik' },
                  { id: 'collection' as const, label: 'Koleksiyon' },
                ].map((t) => {
                  const active = activeTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setActiveTab(t.id)}
                      className={`relative px-3 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                        active
                          ? 'text-[#7C3AED] dark:text-[#F8FAFC]'
                          : 'text-slate-500 dark:text-[#A1A1B5] hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {t.label}
                      {active && (
                        <motion.span
                          layoutId="orbitProfileTabBar"
                          className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-[#7C3AED] dark:bg-[#A855F7]"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              <AnimatePresence mode="wait">
                <motion.div
                  key={activeTab}
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                  className="space-y-4"
                >
                  {activeTab === 'overview' && (
                    <>
                      {/* Dismissible ORBIT Personalization Banner (Self) */}
                      {isSelf && !upsellDismissed && (onOpenNitro || onOpenAppearance || onOpenBadges) && (
                        <div className="rounded-2xl border border-[#7C3AED]/30 bg-gradient-to-br from-[#7C3AED]/10 via-slate-50 to-cyan-500/5 dark:from-[#7C3AED]/15 dark:via-[#19192A] dark:to-cyan-500/5 p-3.5 space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-slate-900 dark:text-[#F8FAFC]">
                                {target.nitroTier === 'nitro' ? 'Nova Görünüm Stüdyosu' : 'Profilini Kişiselleştir'}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">
                                {target.nitroTier === 'nitro'
                                  ? 'Özel çerçeve, profil efekti ve mesaj balonunu özelleştir.'
                                  : 'Animasyonlu çerçeveler, efektler ve özel rozetlerle öne çık.'}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={handleDismissUpsell}
                              aria-label="Kartı gizle"
                              className="p-1 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white shrink-0"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            {onOpenNitro && (
                              <button
                                type="button"
                                onClick={onOpenNitro}
                                className="h-8 px-2.5 rounded-xl bg-white dark:bg-[#10111B] border border-slate-200 dark:border-[#29293D] hover:border-[#A855F7]/60 text-xs font-semibold text-[#7C3AED] dark:text-[#C084FC] flex items-center justify-center gap-1.5 transition-colors orbit-press"
                              >
                                <Zap className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate">{target.nitroTier === 'nitro' ? 'Orbit Nova' : "Nova'ya Geç"}</span>
                              </button>
                            )}
                            {onOpenAppearance ? (
                              <button
                                type="button"
                                onClick={onOpenAppearance}
                                className="h-8 px-2.5 rounded-xl bg-white dark:bg-[#10111B] border border-slate-200 dark:border-[#29293D] hover:border-[#A855F7]/60 text-xs font-semibold text-slate-700 dark:text-[#F8FAFC] flex items-center justify-center gap-1.5 transition-colors orbit-press"
                              >
                                <Palette className="w-3.5 h-3.5 shrink-0 text-cyan-500" />
                                <span className="truncate">Görünüm</span>
                              </button>
                            ) : onOpenBadges ? (
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onOpenBadges();
                                }}
                                className="h-8 px-2.5 rounded-xl bg-white dark:bg-[#10111B] border border-slate-200 dark:border-[#29293D] hover:border-[#A855F7]/60 text-xs font-semibold text-slate-700 dark:text-[#F8FAFC] flex items-center justify-center gap-1.5 transition-colors orbit-press"
                              >
                                <Award className="w-3.5 h-3.5 shrink-0 text-amber-400" />
                                <span className="truncate">Rozetler</span>
                              </button>
                            ) : null}
                          </div>
                        </div>
                      )}

                      {(effectiveBio || safeWebsite) ? (
                        <div className="space-y-2">
                          {effectiveBio && (
                            <div className="space-y-1">
                              <p className="text-[11px] font-semibold text-slate-500 dark:text-[#A1A1B5]">Hakkında</p>
                              <p className="text-xs sm:text-[13px] text-slate-700 dark:text-[#F8FAFC] whitespace-pre-wrap leading-relaxed">
                                {effectiveBio}
                              </p>
                            </div>
                          )}
                          {safeWebsite && (
                            <a
                              href={safeWebsite}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#7C3AED] dark:text-[#C084FC] hover:underline"
                            >
                              <Globe className="w-3.5 h-3.5" />
                              <span className="truncate max-w-[280px]">{safeWebsite.replace(/^https?:\/\//i, '')}</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-400 dark:text-[#A1A1B5]">
                          Henüz biyografi eklenmemiş.
                        </p>
                      )}

                      {serverContext && (memberRoles.length > 0 || serverContext.isOwner) && (
                        <div className="space-y-2 border-t border-slate-200 dark:border-[#29293D] pt-3.5">
                          <p className="text-[11px] font-semibold text-slate-500 dark:text-[#A1A1B5]">
                            {serverContext.serverName} Rolleri
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {serverContext.isOwner && (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F59E0B]/10 border border-[#F59E0B]/30 text-[#F59E0B] text-xs font-medium">
                                <Crown className="w-3 h-3" />
                                Sunucu Sahibi
                              </span>
                            )}
                            {memberRoles.map((role) => (
                              <span
                                key={role.id}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] text-xs font-medium"
                              >
                                <span
                                  className="w-2.5 h-2.5 rounded-full shrink-0"
                                  style={{ backgroundColor: role.color || '#64748B' }}
                                />
                                <span>{role.name}</span>
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {(target.createdAt || serverContext?.joinedAt) && (
                        <div className="grid grid-cols-2 gap-3 border-t border-slate-200 dark:border-[#29293D] pt-3.5 text-xs">
                          {target.createdAt && (
                            <div className="space-y-0.5">
                              <p className="text-[11px] font-semibold text-slate-500 dark:text-[#A1A1B5] flex items-center gap-1">
                                <Calendar className="w-3 h-3 text-[#A855F7]" />
                                ORBIT Üyeliği
                              </p>
                              <p className="text-slate-700 dark:text-[#F8FAFC] tabular-nums">
                                {formatTurkishDate(target.createdAt)}
                              </p>
                            </div>
                          )}
                          {serverContext?.joinedAt && (
                            <div className="space-y-0.5">
                              <p className="text-[11px] font-semibold text-slate-500 dark:text-[#A1A1B5] flex items-center gap-1.5">
                                {serverContext.serverIconUrl ? (
                                  <img
                                    src={resolveMediaUrl(serverContext.serverIconUrl)}
                                    alt={serverContext.serverName}
                                    referrerPolicy="no-referrer"
                                    className="w-3.5 h-3.5 rounded object-cover"
                                  />
                                ) : (
                                  <Shield className="w-3 h-3 text-cyan-500" />
                                )}
                                <span className="truncate">Sunucuya Katılım</span>
                              </p>
                              <p className="text-slate-700 dark:text-[#F8FAFC] tabular-nums">
                                {formatTurkishDate(serverContext.joinedAt)}
                              </p>
                            </div>
                          )}
                        </div>
                      )}
                    </>
                  )}

                  {activeTab === 'activity' && (
                    <div className="space-y-3.5">
                      {target.listening && (() => {
                        const l = target.listening;
                        const startedMs = Date.parse(l.startedAt);
                        const elapsedRaw = l.isPlaying && !Number.isNaN(startedMs)
                          ? l.positionSec + Math.max(0, (listenNowMs - startedMs) / 1000)
                          : l.positionSec;
                        const elapsed = l.durationSec > 0 ? Math.min(l.durationSec, Math.max(0, elapsedRaw)) : Math.max(0, elapsedRaw);
                        const pct = l.durationSec > 0 ? Math.min(100, Math.round((elapsed / l.durationSec) * 100)) : 45;
                        const providerMeta =
                          l.provider === 'spotify'
                            ? { label: "Spotify'da Dinliyor", accent: '#1DB954', border: 'border-emerald-500/35', bg: 'from-emerald-500/15 via-slate-50 to-white dark:via-[#151522] dark:to-[#19192A]' }
                            : l.provider === 'youtube'
                            ? { label: "YouTube'da Dinliyor", accent: '#EF4444', border: 'border-rose-500/35', bg: 'from-rose-500/15 via-slate-50 to-white dark:via-[#151522] dark:to-[#19192A]' }
                            : { label: "Orbit Müzik'te Dinliyor", accent: '#A855F7', border: 'border-[#A855F7]/35', bg: 'from-[#7C3AED]/15 via-slate-50 to-white dark:via-[#151522] dark:to-[#19192A]' };
                        const safeTrackUrl = sanitizeHttpUrl(l.sourceUrl);
                        return (
                          <div className={`rounded-2xl border ${providerMeta.border} bg-gradient-to-br ${providerMeta.bg} p-3 space-y-2.5 text-xs shadow-sm`}>
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <Headphones className="w-3.5 h-3.5 shrink-0" style={{ color: providerMeta.accent }} />
                                <span className="text-[11px] font-bold uppercase tracking-wider truncate" style={{ color: providerMeta.accent }}>
                                  {providerMeta.label}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {l.roomTitle && (
                                  <span className="text-[10px] font-mono text-slate-400 dark:text-[#A1A1B5] truncate max-w-[120px]">
                                    🔊 {l.roomTitle}
                                  </span>
                                )}
                                {l.isPlaying && (
                                  <span className="inline-flex items-end gap-[2px] h-3" aria-hidden="true">
                                    <span className="w-[2px] h-3 rounded-full orbit-eq-bar" style={{ backgroundColor: providerMeta.accent, animationDelay: '0ms' }} />
                                    <span className="w-[2px] h-3 rounded-full orbit-eq-bar" style={{ backgroundColor: providerMeta.accent, animationDelay: '180ms' }} />
                                    <span className="w-[2px] h-3 rounded-full orbit-eq-bar" style={{ backgroundColor: providerMeta.accent, animationDelay: '340ms' }} />
                                    <span className="w-[2px] h-3 rounded-full orbit-eq-bar" style={{ backgroundColor: providerMeta.accent, animationDelay: '110ms' }} />
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-3 min-w-0">
                              {l.coverUrl ? (
                                <img
                                  src={l.coverUrl}
                                  alt={l.title}
                                  referrerPolicy="no-referrer"
                                  className="w-12 h-12 rounded-xl object-cover border border-white/10 shrink-0 shadow"
                                />
                              ) : (
                                <div
                                  className="w-12 h-12 rounded-xl flex items-center justify-center shrink-0 border border-white/10 bg-[#0B0B12]"
                                  style={{ color: providerMeta.accent }}
                                >
                                  <Disc3 className={`w-6 h-6 ${l.isPlaying ? 'orbit-spin-slow' : ''}`} />
                                </div>
                              )}
                              <div className="min-w-0 flex-1">
                                {safeTrackUrl ? (
                                  <a
                                    href={safeTrackUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="font-semibold text-[13px] text-slate-900 dark:text-[#F8FAFC] hover:underline truncate block"
                                  >
                                    {l.title}
                                  </a>
                                ) : (
                                  <p className="font-semibold text-[13px] text-slate-900 dark:text-[#F8FAFC] truncate">{l.title}</p>
                                )}
                                <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5] truncate">{l.artist}</p>
                              </div>
                            </div>

                            <div className="space-y-1">
                              <div className="h-1.5 rounded-full bg-slate-200 dark:bg-[#0B0B12] overflow-hidden">
                                <div
                                  className="h-full rounded-full transition-all duration-300"
                                  style={{ width: `${pct}%`, backgroundColor: providerMeta.accent }}
                                />
                              </div>
                              <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 dark:text-[#A1A1B5] tabular-nums">
                                <span>{formatListeningTime(elapsed)}</span>
                                <span>{l.durationSec > 0 ? formatListeningTime(l.durationSec) : (l.isPlaying ? 'Canlı Akış' : 'Duraklatıldı')}</span>
                              </div>
                            </div>
                          </div>
                        );
                      })()}

                      {target.activityType && target.activityText && (
                        <div className="rounded-xl bg-slate-100 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] px-3 py-2.5 flex items-center gap-2.5 text-xs">
                          <Sparkles className="w-4 h-4 text-[#A855F7] shrink-0" />
                          <div className="min-w-0">
                            <span className="text-[11px] font-semibold text-slate-500 dark:text-[#A1A1B5]">
                              {ACTIVITY_LABELS[target.activityType]}:{' '}
                            </span>
                            <span className="font-medium text-slate-800 dark:text-[#F8FAFC]">{target.activityText}</span>
                          </div>
                        </div>
                      )}

                      {!hasActivity && (
                        <div className="rounded-2xl border border-dashed border-slate-200 dark:border-[#29293D] p-5 text-center space-y-2">
                          <p className="text-xs font-semibold text-slate-700 dark:text-[#F8FAFC]">
                            Şu an aktif etkinlik veya müzik paylaşımı yok
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">
                            {isSelf
                              ? 'Hesap ayarlarından oynadığınız oyunu, dinlediğiniz müziği veya anlık durumunuzu gösterebilirsiniz.'
                              : `${effectiveName} şu an bir aktivite paylaşmıyor.`}
                          </p>
                          {isSelf && onEditProfile && (
                            <button
                              type="button"
                              onClick={() => onEditProfile('global')}
                              className="mt-1 h-8 px-3 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold inline-flex items-center gap-1.5 orbit-press"
                            >
                              <Sparkles className="w-3.5 h-3.5" />
                              Etkinlik Ayarla
                            </button>
                          )}
                        </div>
                      )}

                      {!target.isBot && (typeof target.xp === 'number' || target.streak) && (
                        <div className="rounded-2xl bg-slate-50 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] px-3.5 py-3 flex items-center justify-between gap-3 text-xs">
                          {(() => {
                            const lvl = calculateLevelFromXp(target.xp || 0);
                            return (
                              <div className="flex-1 min-w-0 space-y-1.5">
                                <div className="flex items-center justify-between text-[11px]">
                                  <span className="font-semibold text-[#7C3AED] dark:text-[#C084FC]">
                                    Seviye {lvl.level}
                                  </span>
                                  <span className="font-mono text-slate-400 dark:text-[#A1A1B5] tabular-nums">
                                    {target.xp || 0} XP
                                  </span>
                                </div>
                                <div className="h-1.5 rounded-full bg-slate-200 dark:bg-[#0B0B12] overflow-hidden">
                                  <div className="h-full bg-[#A855F7] rounded-full" style={{ width: `${lvl.progressPct}%` }} />
                                </div>
                              </div>
                            );
                          })()}
                          {target.streak && (
                            <div className="shrink-0 text-right pl-3 border-l border-slate-200 dark:border-[#29293D] space-y-0.5">
                              <FlameStreakBadge streak={target.streak} />
                              <p className="text-[10px] font-mono text-slate-400 dark:text-[#A1A1B5] tabular-nums">
                                Rekor: {target.streak.longestStreak} Gün
                              </p>
                            </div>
                          )}
                        </div>
                      )}

                      {isSelf && onOpenAchievements && (
                        <button
                          type="button"
                          onClick={onOpenAchievements}
                          className="w-full h-9 rounded-xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#19192A] hover:border-orange-500/40 text-xs font-semibold text-orange-500 dark:text-orange-400 flex items-center justify-center gap-1.5 transition-colors orbit-press"
                        >
                          <Flame className="w-3.5 h-3.5" />
                          Başarımlar &amp; Günlük Seri Takibi
                        </button>
                      )}
                    </div>
                  )}

                  {activeTab === 'collection' && (
                    <div className="space-y-4">
                      {!target.isBot && (
                        <div className="grid grid-cols-3 gap-2 text-center">
                          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D]">
                            <p className="text-[10px] text-slate-500 dark:text-[#A1A1B5]">Çerçeve</p>
                            <p className="text-xs font-semibold text-slate-900 dark:text-[#F8FAFC] truncate mt-0.5">
                              {AVATAR_FRAMES.find((f) => f.key === effectiveFrame)?.label || 'Yok'}
                            </p>
                          </div>
                          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D]">
                            <p className="text-[10px] text-slate-500 dark:text-[#A1A1B5]">Efekt</p>
                            <p className="text-xs font-semibold text-slate-900 dark:text-[#F8FAFC] truncate mt-0.5">
                              {PROFILE_EFFECTS.find((e) => e.key === effectiveEffect)?.label || 'Yok'}
                            </p>
                          </div>
                          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D]">
                            <p className="text-[10px] text-slate-500 dark:text-[#A1A1B5]">Üyelik</p>
                            <p className="text-xs font-semibold text-[#7C3AED] dark:text-[#C084FC] truncate mt-0.5">
                              {target.nitroTier === 'nitro' ? 'Orbit Nova' : 'Standart'}
                            </p>
                          </div>
                        </div>
                      )}

                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <p className="text-[11px] font-semibold text-slate-500 dark:text-[#A1A1B5]">
                            Kazanılan Rozetler ({target.badges?.length || 0})
                          </p>
                          {onOpenBadges && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenBadges();
                              }}
                              className="text-[11px] font-semibold text-[#7C3AED] dark:text-[#C084FC] hover:underline"
                            >
                              Kataloğu Aç
                            </button>
                          )}
                        </div>
                        {target.badges && target.badges.length > 0 ? (
                          <BadgeStrip
                            badges={target.badges}
                            onOpenCatalog={
                              onOpenBadges
                                ? () => {
                                    onClose();
                                    onOpenBadges();
                                  }
                                : undefined
                            }
                          />
                        ) : (
                          <p className="text-xs text-slate-400 dark:text-[#A1A1B5]">Henüz rozet kazanılmamış.</p>
                        )}
                      </div>

                      {me?.isFounder && (
                        <div className="space-y-2 border-t border-slate-200 dark:border-[#29293D] pt-3.5">
                          <p className="text-xs font-semibold text-[#F59E0B] flex items-center gap-1.5">
                            <Crown className="w-3.5 h-3.5" />
                            Kurucu Rozet Yönetimi (1-Tık Ver / Kaldır)
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {CURATED_BADGE_KEYS.filter((k) => k !== 'platform_founder').map((key) => {
                              const meta = BADGE_CATALOG[key];
                              const owned = ownedBadgeKeys.has(key);
                              const busy = badgeActionKey === key;
                              return (
                                <button
                                  key={key}
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleFounderToggleBadge(key, owned)}
                                  className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[11px] font-medium transition-colors ${
                                    owned
                                      ? 'bg-[#7C3AED]/15 border-[#A855F7]/50 text-[#C084FC] hover:bg-[#EF4444]/15 hover:border-[#EF4444]/40 hover:text-[#EF4444]'
                                      : 'bg-slate-100 dark:bg-[#19192A] border-slate-200 dark:border-[#29293D] text-slate-500 dark:text-[#A1A1B5] hover:border-[#A855F7]'
                                  }`}
                                >
                                  <BadgeGlyph badgeKey={key} color={meta.color} sizePx={13} />
                                  <span>{meta.label}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {!isSelf && (
                        <div className="space-y-2 border-t border-slate-200 dark:border-[#29293D] pt-3.5">
                          <p className="text-[11px] font-semibold text-slate-500 dark:text-[#A1A1B5]">
                            Ortak Sunucular ({mutualServers.length})
                          </p>
                          {mutualServers.length === 0 ? (
                            <p className="text-xs text-slate-400 dark:text-[#A1A1B5]">Ortak sunucu bulunmuyor.</p>
                          ) : (
                            <div className="flex flex-wrap gap-2">
                              {mutualServers.map((s) => (
                                <div
                                  key={s.id}
                                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-[#19192A] text-xs font-medium"
                                >
                                  <span className="w-5 h-5 rounded-md bg-[#7C3AED]/20 text-[#C084FC] flex items-center justify-center font-bold text-[10px]">
                                    {s.name[0]?.toUpperCase()}
                                  </span>
                                  <span>{s.name}</span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>

              {isOfficialBot && (onOpenBotProfile || (onOpenBotPanel && viewerPerms.has('MANAGE_SERVER'))) && (
                <div className="border-t border-slate-200 dark:border-[#29293D] pt-3.5 flex flex-wrap gap-2">
                  {onOpenBotProfile && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenBotProfile();
                      }}
                      className="h-9 px-3 rounded-xl bg-[#5865F2] hover:bg-[#4752C4] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Bot className="w-3.5 h-3.5" />
                      Resmî Orbit Bot Profilini Aç
                    </button>
                  )}
                  {onOpenBotPanel && viewerPerms.has('MANAGE_SERVER') && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenBotPanel();
                      }}
                      className="h-9 px-3 rounded-xl bg-slate-100 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Shield className="w-3.5 h-3.5 text-[#A855F7]" />
                      Bot Yönetim Paneli
                    </button>
                  )}
                </div>
              )}

              {serverContext?.serverId && !isSelf && (canTimeout || canWarn || canKick || canBan || canManageRoles || canViewModHistory || canViewPermissions) && (
                <div className="space-y-2.5 border-t border-slate-200 dark:border-[#29293D] pt-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-500 dark:text-[#A1A1B5] flex items-center gap-1.5">
                      <Gavel className="w-3.5 h-3.5 text-[#A855F7]" />
                      Sunucu Moderasyon İşlemleri
                    </p>
                    {isCurrentlyMuted && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-amber-500/15 text-amber-400">
                        Süreli Susturuldu
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {canTimeout && !isCurrentlyMuted && (
                      <button
                        type="button"
                        onClick={() => setModPanel(modPanel === 'timeout' ? 'none' : 'timeout')}
                        className={`h-8 px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 ${
                          modPanel === 'timeout'
                            ? 'bg-amber-500/20 border-amber-500/50 text-amber-400'
                            : 'bg-slate-100 dark:bg-[#19192A] border-slate-200 dark:border-[#29293D] hover:border-amber-500/40'
                        }`}
                      >
                        <Clock className="w-3 h-3" />
                        Süreli Sustur
                      </button>
                    )}
                    {canTimeout && isCurrentlyMuted && (
                      <button
                        type="button"
                        disabled={modBusy}
                        onClick={() => void handleApplyTimeout(0)}
                        className="h-8 px-2.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 text-emerald-400 text-[11px] font-semibold inline-flex items-center gap-1"
                      >
                        <VolumeX className="w-3 h-3" />
                        Susturmayı Kaldır
                      </button>
                    )}
                    {canWarn && (
                      <button
                        type="button"
                        onClick={() => setModPanel(modPanel === 'warn' ? 'none' : 'warn')}
                        className={`h-8 px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 ${
                          modPanel === 'warn'
                            ? 'bg-amber-500/20 border-amber-500/50 text-amber-400'
                            : 'bg-slate-100 dark:bg-[#19192A] border-slate-200 dark:border-[#29293D] hover:border-amber-500/40'
                        }`}
                      >
                        <AlertTriangle className="w-3 h-3" />
                        Uyar
                      </button>
                    )}
                    {canManageRoles && (
                      <button
                        type="button"
                        onClick={() => setModPanel(modPanel === 'roles' ? 'none' : 'roles')}
                        className={`h-8 px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 ${
                          modPanel === 'roles'
                            ? 'bg-[#7C3AED]/20 border-[#A855F7] text-[#C084FC]'
                            : 'bg-slate-100 dark:bg-[#19192A] border-slate-200 dark:border-[#29293D]'
                        }`}
                      >
                        <Shield className="w-3 h-3" />
                        Rol Yönet
                      </button>
                    )}
                    {canKick && (
                      <button
                        type="button"
                        onClick={() => setModPanel(modPanel === 'kick' ? 'none' : 'kick')}
                        className={`h-8 px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 ${
                          modPanel === 'kick'
                            ? 'bg-orange-500/20 border-orange-500/50 text-orange-400'
                            : 'bg-slate-100 dark:bg-[#19192A] border-slate-200 dark:border-[#29293D] hover:text-orange-400'
                        }`}
                      >
                        <UserMinus className="w-3 h-3" />
                        Çıkar
                      </button>
                    )}
                    {canBan && (
                      <button
                        type="button"
                        onClick={() => setBanModalOpen(true)}
                        className="h-8 px-2.5 rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/10 hover:bg-[#EF4444]/20 text-[#EF4444] text-[11px] font-semibold inline-flex items-center gap-1"
                      >
                        <Ban className="w-3 h-3" />
                        Yasakla
                      </button>
                    )}
                    {canViewModHistory && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = modPanel === 'history' ? 'none' : 'history';
                          setModPanel(next);
                          if (next === 'history') void loadModerationHistory();
                        }}
                        className={`h-8 px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 ${
                          modPanel === 'history'
                            ? 'bg-[#7C3AED]/20 border-[#A855F7] text-[#C084FC]'
                            : 'bg-slate-100 dark:bg-[#19192A] border-slate-200 dark:border-[#29293D]'
                        }`}
                      >
                        <History className="w-3 h-3" />
                        Geçmiş
                      </button>
                    )}
                    {canViewPermissions && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = modPanel === 'perms' ? 'none' : 'perms';
                          setModPanel(next);
                          if (next === 'perms') void loadEffectivePermissions();
                        }}
                        className={`h-8 px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 ${
                          modPanel === 'perms'
                            ? 'bg-[#7C3AED]/20 border-[#A855F7] text-[#C084FC]'
                            : 'bg-slate-100 dark:bg-[#19192A] border-slate-200 dark:border-[#29293D]'
                        }`}
                      >
                        <KeyRound className="w-3 h-3" />
                        İzinler
                      </button>
                    )}
                  </div>

                  {modPanel === 'timeout' && (
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] space-y-2.5">
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { label: '1 dk', val: 1 },
                          { label: '5 dk', val: 5 },
                          { label: '10 dk', val: 10 },
                          { label: '1 saat', val: 60 },
                          { label: '24 saat', val: 1440 },
                        ].map((p) => (
                          <button
                            key={p.val}
                            type="button"
                            onClick={() => setTimeoutMinutes(p.val)}
                            className={`px-2 py-1 rounded-lg text-[11px] font-semibold border ${
                              timeoutMinutes === p.val
                                ? 'bg-amber-500/20 border-amber-500 text-amber-400'
                                : 'bg-white dark:bg-[#151522] border-slate-200 dark:border-[#29293D]'
                            }`}
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="number"
                          min={1}
                          max={10080}
                          value={timeoutMinutes}
                          onChange={(e) => setTimeoutMinutes(Math.max(1, Math.min(10080, Number(e.target.value) || 1)))}
                          placeholder="Dakika"
                          className="h-8 px-2.5 rounded-lg bg-white dark:bg-[#151522] border border-slate-200 dark:border-[#29293D] text-xs"
                        />
                        <select
                          value={timeoutScope}
                          onChange={(e) => setTimeoutScope(e.target.value as 'all' | 'text' | 'voice')}
                          className="h-8 px-2 rounded-lg bg-white dark:bg-[#151522] border border-slate-200 dark:border-[#29293D] text-xs"
                        >
                          <option value="all">Metin + Ses</option>
                          <option value="text">Yalnızca Metin</option>
                          <option value="voice">Yalnızca Ses</option>
                        </select>
                      </div>
                      <input
                        type="text"
                        maxLength={200}
                        value={timeoutReason}
                        onChange={(e) => setTimeoutReason(e.target.value)}
                        placeholder="Susturma nedeni (isteğe bağlı)"
                        className="w-full h-8 px-2.5 rounded-lg bg-white dark:bg-[#151522] border border-slate-200 dark:border-[#29293D] text-xs"
                      />
                      <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => setModPanel('none')} className="text-xs px-2.5 py-1 text-slate-400">
                          İptal
                        </button>
                        <button
                          type="button"
                          disabled={modBusy}
                          onClick={() => void handleApplyTimeout(timeoutMinutes)}
                          className="h-8 px-3 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold"
                        >
                          Uygula
                        </button>
                      </div>
                    </div>
                  )}

                  {modPanel === 'warn' && (
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] space-y-2">
                      <input
                        type="text"
                        maxLength={300}
                        value={warnReason}
                        onChange={(e) => setWarnReason(e.target.value)}
                        placeholder="Uyarı nedeni..."
                        className="w-full h-8 px-2.5 rounded-lg bg-white dark:bg-[#151522] border border-slate-200 dark:border-[#29293D] text-xs"
                      />
                      <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => setModPanel('none')} className="text-xs px-2.5 py-1 text-slate-400">
                          İptal
                        </button>
                        <button
                          type="button"
                          disabled={modBusy}
                          onClick={() => void handleApplyWarn()}
                          className="h-8 px-3 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold"
                        >
                          Uyarı Gönder
                        </button>
                      </div>
                    </div>
                  )}

                  {modPanel === 'kick' && (
                    <div className="p-3 rounded-xl bg-orange-500/10 border border-orange-500/30 space-y-2">
                      <p className="text-xs font-semibold text-orange-400">
                        {target.displayName} üyesini &quot;{serverContext.serverName}&quot; sunucusundan çıkarmak üzeresiniz.
                      </p>
                      <input
                        type="text"
                        maxLength={200}
                        value={kickReason}
                        onChange={(e) => setKickReason(e.target.value)}
                        placeholder="Çıkarma nedeni (isteğe bağlı)"
                        className="w-full h-8 px-2.5 rounded-lg bg-white dark:bg-[#151522] border border-slate-200 dark:border-[#29293D] text-xs"
                      />
                      <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => setModPanel('none')} className="text-xs px-2.5 py-1 text-slate-400">
                          İptal
                        </button>
                        <button
                          type="button"
                          disabled={modBusy}
                          onClick={() => void handleKick()}
                          className="h-8 px-3 rounded-lg bg-orange-500 text-white text-xs font-semibold"
                        >
                          Sunucudan Çıkar
                        </button>
                      </div>
                    </div>
                  )}

                  {modPanel === 'roles' && (
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] space-y-2.5">
                      <div className="flex flex-wrap gap-1.5">
                        {serverContext.roles
                          .filter((r) => !r.isDefault && (serverContext.viewerIsOwner || r.position < (serverContext.viewerHighestRolePosition ?? 0)))
                          .map((r) => {
                            const selected = roleDraftIds.includes(r.id);
                            return (
                              <button
                                key={r.id}
                                type="button"
                                onClick={() =>
                                  setRoleDraftIds((prev) => (selected ? prev.filter((id) => id !== r.id) : [...prev, r.id]))
                                }
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border flex items-center gap-1.5 ${
                                  selected
                                    ? 'bg-[#7C3AED]/15 border-[#A855F7] text-[#C084FC]'
                                    : 'bg-white dark:bg-[#151522] border-slate-200 dark:border-[#29293D] text-slate-500'
                                }`}
                              >
                                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: r.color || '#64748B' }} />
                                {r.name}
                              </button>
                            );
                          })}
                      </div>
                      <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => setModPanel('none')} className="text-xs px-2.5 py-1 text-slate-400">
                          İptal
                        </button>
                        <button
                          type="button"
                          disabled={modBusy}
                          onClick={() => void handleSaveRoles()}
                          className="h-8 px-3 rounded-lg bg-[#7C3AED] text-white text-xs font-semibold"
                        >
                          Rolleri Kaydet
                        </button>
                      </div>
                    </div>
                  )}

                  {modPanel === 'history' && modHistory && (
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] space-y-2 max-h-52 overflow-y-auto text-xs">
                      <p className="font-semibold">Uyarılar ({modHistory.warnings.length}) & Kayıtlar ({modHistory.logs.length})</p>
                      {modHistory.warnings.map((w) => (
                        <div key={w.id} className="p-2 rounded-lg bg-white dark:bg-[#151522] border border-slate-200 dark:border-[#29293D] flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className={`font-medium truncate ${w.revokedAt ? 'line-through opacity-50' : ''}`}>⚠️ {w.reason}</p>
                            <p className="text-[10px] text-slate-400">{w.moderatorName} · {new Date(w.createdAt).toLocaleDateString('tr-TR')}</p>
                          </div>
                          {!w.revokedAt && canWarn && (
                            <button
                              type="button"
                              onClick={() => void handleRevokeWarning(w.id)}
                              title="Uyarıyı Kaldır"
                              className="p-1 text-slate-400 hover:text-[#EF4444]"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                      {modHistory.logs.slice(0, 8).map((l) => (
                        <div key={l.id} className="text-[11px] text-slate-500 dark:text-[#A1A1B5] border-t border-slate-200/60 dark:border-[#29293D] pt-1">
                          <span className="font-semibold text-slate-700 dark:text-slate-200">{l.action}</span> — {l.details || 'Detay yok'} ({l.actorName})
                        </div>
                      ))}
                      {modHistory.warnings.length === 0 && modHistory.logs.length === 0 && (
                        <p className="text-slate-400">Bu üye için moderasyon kaydı yok.</p>
                      )}
                    </div>
                  )}

                  {modPanel === 'perms' && effectivePerms && (
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] space-y-2 max-h-48 overflow-y-auto">
                      <p className="text-xs font-semibold">
                        Etkili Sunucu İzinleri ({effectivePerms.permissions.length})
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {effectivePerms.permissions.map((perm) => (
                          <span
                            key={perm}
                            className="px-2 py-0.5 rounded bg-white dark:bg-[#151522] border border-slate-200 dark:border-[#29293D] text-[10px] font-medium"
                          >
                            {PERMISSION_LABELS[perm]?.label || perm}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {reportOpen && (
                <div className="space-y-2.5 border-t border-slate-200 dark:border-[#29293D] pt-4">
                  <p className="text-xs font-semibold text-[#F59E0B] flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5" />
                    Kullanıcıyı Şikâyet Et
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {REPORT_CATEGORIES.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setReportCategory(cat)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors ${
                          reportCategory === cat
                            ? 'bg-[#F59E0B]/15 border-[#F59E0B]/50 text-[#F59E0B]'
                            : 'bg-slate-100 dark:bg-[#19192A] border-slate-200 dark:border-[#29293D] text-slate-500 dark:text-[#A1A1B5]'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                  <textarea
                    rows={2}
                    maxLength={400}
                    value={reportReason}
                    onChange={(e) => {
                      setReportReason(e.target.value);
                      if (reportError) setReportError(null);
                    }}
                    placeholder="Şikâyet nedeninizi kısaca açıklayın..."
                    className={`w-full rounded-xl bg-slate-100 dark:bg-[#19192A] border p-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#A855F7] ${
                      reportError ? 'border-[#EF4444]' : 'border-slate-200 dark:border-[#29293D]'
                    }`}
                  />
                  {reportError && (
                    <p role="alert" className="text-xs text-[#EF4444]">
                      {reportError}
                    </p>
                  )}
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setReportOpen(false);
                        setReportError(null);
                      }}
                      className="px-3 py-1.5 text-xs rounded-lg text-slate-400 hover:text-slate-200"
                    >
                      İptal
                    </button>
                    <button
                      type="button"
                      disabled={reportSubmitting}
                      onClick={() => void handleReport()}
                      className="px-3 py-1.5 text-xs rounded-lg bg-[#F59E0B] hover:bg-amber-500 disabled:opacity-50 text-slate-950 font-semibold"
                    >
                      {reportSubmitting ? 'Gönderiliyor...' : 'Şikâyeti Gönder'}
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </motion.div>

      {banModalOpen && target && serverContext?.serverId && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4"
          onClick={() => setBanModalOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#151522] border border-[#EF4444]/40 p-5 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 text-[#EF4444]">
              <Ban className="w-5 h-5" />
              <h4 className="font-bold text-sm">Sunucudan Yasakla</h4>
            </div>
            <p className="text-xs text-slate-600 dark:text-[#CBD5E1] leading-relaxed">
              <strong>{target.displayName}</strong> (@{target.username}) yalnızca{' '}
              <strong>{serverContext.serverName}</strong> sunucusundan yasaklanacaktır. Diğer sunuculara ve platform hesabına erişimi etkilenmez.
            </p>
            <textarea
              rows={2}
              maxLength={200}
              value={banReason}
              onChange={(e) => setBanReason(e.target.value)}
              placeholder="Yasaklama nedeni (isteğe bağlı)..."
              className="w-full p-2.5 rounded-xl bg-slate-100 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] text-xs"
            />
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setBanModalOpen(false)}
                className="h-9 px-3 rounded-xl border border-slate-200 dark:border-[#29293D] text-xs font-semibold"
              >
                İptal
              </button>
              <button
                type="button"
                disabled={modBusy}
                onClick={() => void handleConfirmServerBan()}
                className="h-9 px-3.5 rounded-xl bg-[#EF4444] hover:bg-red-600 disabled:opacity-50 text-white text-xs font-semibold"
              >
                {modBusy ? 'Yasaklanıyor...' : 'Sunucudan Yasakla'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
