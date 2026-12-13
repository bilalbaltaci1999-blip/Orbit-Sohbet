import React, { useEffect, useMemo, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import {
  ArrowUpRight,
  BadgeCheck,
  Ban,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Coins,
  Compass,
  Copy,
  Crown,
  Edit3,
  EyeOff,
  Flag,
  Heart,
  Layers,
  LayoutGrid,
  Leaf,
  MessageCircle,
  MoreHorizontal,
  NotebookPen,
  Pencil,
  Phone,
  Settings,
  Smile,
  Store,
  Tag,
  Trash2,
  Trophy,
  UserCheck,
  UserPlus,
  Users,
  Video,
  X,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  Dropdown,
  Icon,
  IconButton,
  Input,
  Modal,
  ScrollArea,
  Tabs,
  Textarea,
  type DropdownItem,
} from '../../design-system';
import { useOrbitSettings } from '../../context/SettingsContext';
import { db } from '../../lib/firebase';
import {
  resolveUserOrbitBadges,
  type OrbitBadgeId,
} from '../../lib/orbitBadges';
import {
  notifyFriendAddedOrAccepted,
  sendVoiceCallNotification,
  updateOrbitStatus,
  updateUserEconomyOrCosmetic,
  upsertPersonalNote,
} from '../../lib/orbitFirestore';
import {
  ORBIT_BANNER_PRESETS,
  ORBIT_STATUS_META,
  type BetaCohortStats,
  type BugContributorItem,
  type JoinedServerRef,
  type OrbitPresenceStatus,
  type ServerMemberItem,
  type ServerRoleItem,
  type UserPersonalNote,
  type UserPublicProfile,
} from '../../lib/orbitTypes';
import { formatOrbsBalance, resolveActiveCustomStatus } from '../../lib/orbitValidation';
import {
  ORBIT_LOGO_SRC,
  OrbitAvatar,
  OrbitDisplayName,
  OrbitNameplateBackdrop,
  OrbitProfileEffectOverlay,
} from '../OrbitBrand';
import { OrbitBadgeStrip } from '../OrbitBadges';
import { OrbitMarkdown } from '../OrbitMarkdown';
import { OrbitBetaBadgeModal } from './OrbitBetaBadgeModal';
import { useDeletedUserFlag } from '../../lib/orbitAdminService';
import { DELETED_USER_DISPLAY_NAME, DELETED_USER_HANDLE } from '../../lib/orbitAdminTypes';

const BANNER_GRADIENTS: Record<string, string> = Object.fromEntries(
  ORBIT_BANNER_PRESETS.map((b) => [b.id, b.grad])
);

const WISHLIST_CATALOG: Record<string, { name: string; category: string; price: number }> = {
  orbit_pulse: { name: 'Yörünge Nabzı Çerçeve', category: 'Çerçeve', price: 0 },
  nova_gold: { name: 'Nova Altın Hale Çerçeve', category: 'Çerçeve', price: 650 },
  azure_flame: { name: 'Mavi Alev Çerçeve', category: 'Çerçeve', price: 900 },
  aurora_prism: { name: 'Aurora Prizması Çerçeve', category: 'Çerçeve', price: 1200 },
  nebula: { name: 'Derin Nebula Afiş', category: 'Afiş', price: 0 },
  azure: { name: 'Okyanus Ufku Afiş', category: 'Afiş', price: 450 },
  aurora: { name: 'Kuzey Işıkları Afiş', category: 'Afiş', price: 700 },
  gold: { name: 'Güneş Tutulması Afiş', category: 'Afiş', price: 850 },
};

const ACTIVITY_TAG_PRESETS = ['Sohbet', 'Kodlama', 'Oyun', 'Tasarım', 'Müzik', 'Sesli Oda'];
const STATUS_EMOJI_CHOICES = ['🛠️', '🚀', '🎧', '🎮', '☕', '🌙', '⚡', '✨', '📚', '🪐'];

type StatusExpiryChoice = 'never' | '30m' | '1h' | '4h' | 'today';

function resolveExpiryTimestamp(choice: StatusExpiryChoice): number {
  const now = Date.now();
  switch (choice) {
    case '30m':
      return now + 30 * 60 * 1000;
    case '1h':
      return now + 60 * 60 * 1000;
    case '4h':
      return now + 4 * 60 * 60 * 1000;
    case 'today': {
      const end = new Date();
      end.setHours(23, 59, 59, 999);
      return end.getTime();
    }
    default:
      return 0;
  }
}

export function SetStatusModal({
  open,
  profile,
  serverIds,
  dmThreadIds,
  onClose,
  onSaved,
}: {
  open: boolean;
  profile: UserPublicProfile | null;
  serverIds?: string[];
  dmThreadIds?: string[];
  onClose: () => void;
  onSaved?: (msg: string) => void;
}) {
  const [statusText, setStatusText] = useState('');
  const [statusEmoji, setStatusEmoji] = useState('🛠️');
  const [presence, setPresence] = useState<OrbitPresenceStatus>('online');
  const [expiryChoice, setExpiryChoice] = useState<StatusExpiryChoice>('never');
  const [showEmojiRow, setShowEmojiRow] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !profile) return;
    const active = resolveActiveCustomStatus(profile);
    setStatusText(active?.text || '');
    setStatusEmoji(active?.emoji || '🛠️');
    setPresence(profile.status || 'online');
    setExpiryChoice('never');
    setShowEmojiRow(false);
    setSaving(false);
  }, [open, profile]);

  if (!open || !profile) return null;

  const bannerGrad =
    BANNER_GRADIENTS[profile.bannerStyle || 'nebula'] || BANNER_GRADIENTS.nebula;

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const cleanText = statusText.trim().slice(0, 64);
      const cleanEmoji = cleanText ? statusEmoji.trim().slice(0, 16) : '';
      const expiresAtMs = cleanText ? resolveExpiryTimestamp(expiryChoice) : 0;

      await updateUserEconomyOrCosmetic(profile.uid, {
        customStatus: cleanText,
        customStatusEmoji: cleanEmoji,
        customStatusExpiresAtMs: expiresAtMs,
      });
      if (presence !== profile.status) {
        await updateOrbitStatus(profile.uid, presence, { serverIds, dmThreadIds });
      }
      onSaved?.(cleanText ? 'Özel durumun güncellendi.' : 'Çevrimiçi durumun güncellendi.');
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleClearStatus = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await updateUserEconomyOrCosmetic(profile.uid, {
        customStatus: '',
        customStatusEmoji: '',
        customStatusExpiresAtMs: 0,
      });
      setStatusText('');
      onSaved?.('Özel durum temizlendi.');
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const expiryLabels: Record<StatusExpiryChoice, string> = {
    never: 'Temizleme',
    '30m': '30 dakika',
    '1h': '1 saat',
    '4h': '4 saat',
    today: 'Bugün',
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      title="Durumunu ayarla"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            İptal
          </Button>
          <Button variant="primary" loading={saving} onClick={() => void handleSave()}>
            Kaydet
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {/* Live Mini Preview Card */}
        <Card padding="none" surface="dock" className="overflow-hidden border border-[var(--orb-border-subtle)]">
          <div className={`h-20 bg-gradient-to-br ${bannerGrad} relative overflow-hidden`}>
            {profile.customBannerUrl && (
              <img
                src={profile.customBannerUrl}
                alt={`${profile.displayName} afişi`}
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover"
              />
            )}
            <OrbitProfileEffectOverlay effectId={profile.profileEffect} />
          </div>
          <div className="px-4 pb-4 relative">
            <div className="-mt-9 flex items-end gap-3">
              <div className="relative p-1 rounded-full bg-[var(--orb-bg-dock)] shrink-0">
                <OrbitAvatar
                  avatarId={profile.avatarId}
                  customUrl={profile.customAvatarUrl}
                  displayName={profile.displayName}
                  size="lg"
                  frame={profile.avatarFrame || 'orbit_pulse'}
                  decoration={profile.avatarDecoration}
                />
                <span
                  className={`absolute bottom-1 right-1 w-3.5 h-3.5 rounded-full border-2 border-[var(--orb-bg-dock)] ${ORBIT_STATUS_META[presence].dotClass}`}
                />
              </div>

              {/* Thought-bubble Preview */}
              <div className="relative mb-1.5 min-w-0">
                <span
                  aria-hidden="true"
                  className="absolute -left-2.5 bottom-3 w-2 h-2 rounded-full bg-[var(--orb-bg-elevated)] border border-[var(--orb-border-subtle)]"
                />
                <span
                  aria-hidden="true"
                  className="absolute -left-0.5 bottom-1.5 w-3 h-3 rounded-full bg-[var(--orb-bg-elevated)] border border-[var(--orb-border-subtle)]"
                />
                <div className="relative z-10 px-3 py-1.5 rounded-[var(--orb-radius-xl)] bg-[var(--orb-bg-elevated)] border border-[var(--orb-border-subtle)] shadow-[var(--orb-shadow-2)] inline-flex items-center gap-1.5 max-w-[220px]">
                  {statusEmoji && <span className="text-sm shrink-0">{statusEmoji}</span>}
                  <span className="text-xs font-medium text-[var(--orb-text-primary)] truncate">
                    {statusText.trim() || 'Ne yaptığını paylaş...'}
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-2.5 space-y-0.5">
              <p className="text-base font-bold text-[var(--orb-text-primary)] truncate">
                <OrbitDisplayName name={profile.displayName} styleId={profile.displayNameStyle} />
              </p>
              <p className="text-xs font-mono text-[var(--orb-text-muted)] truncate">
                @{profile.username}
                {profile.pronouns ? ` · ${profile.pronouns}` : ''}
              </p>
            </div>
          </div>
        </Card>

        {/* Presence Switcher */}
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-[var(--orb-text-muted)]">Çevrimiçi Durumu</p>
          <div className="grid grid-cols-2 gap-1.5">
            {(Object.keys(ORBIT_STATUS_META) as OrbitPresenceStatus[]).map((st) => {
              const active = presence === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setPresence(st)}
                  className={`min-h-[38px] px-3 py-2 rounded-[var(--orb-radius-lg)] border text-left flex items-center gap-2 text-xs font-semibold cursor-pointer transition-colors ${
                    active
                      ? 'bg-[var(--orb-accent-soft)] border-[var(--orb-accent)] text-[var(--orb-text-primary)]'
                      : 'bg-[var(--orb-bg-dock)] border-[var(--orb-border-subtle)] text-[var(--orb-text-muted)] hover:bg-[var(--orb-bg-hover)]'
                  }`}
                >
                  <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${ORBIT_STATUS_META[st].dotClass}`} />
                  <span className="truncate">{ORBIT_STATUS_META[st].label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Custom Status Text & Emoji */}
        <div className="space-y-2">
          <p className="text-xs font-semibold text-[var(--orb-text-muted)]">Durum</p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowEmojiRow((v) => !v)}
              aria-label="Durum emojisi seç"
              className="w-11 h-11 rounded-[var(--orb-radius-lg)] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] hover:bg-[var(--orb-bg-hover)] flex items-center justify-center text-lg shrink-0 cursor-pointer"
            >
              {statusEmoji || <Icon icon={Smile} size="sm" tone="muted" />}
            </button>
            <div className="flex-1 min-w-0">
              <Input
                value={statusText}
                maxLength={64}
                onChange={(e) => setStatusText(e.target.value)}
                placeholder="Örn. StorexDev | Orbit"
                aria-label="Özel durum metni"
                rightElement={
                  statusText ? (
                    <button
                      type="button"
                      onClick={() => setStatusText('')}
                      aria-label="Metni temizle"
                      className="text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] cursor-pointer"
                    >
                      <Icon icon={X} size="xs" />
                    </button>
                  ) : undefined
                }
              />
            </div>
          </div>

          {showEmojiRow && (
            <div className="p-2 rounded-[var(--orb-radius-lg)] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] flex flex-wrap gap-1.5">
              {STATUS_EMOJI_CHOICES.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => {
                    setStatusEmoji(em);
                    setShowEmojiRow(false);
                  }}
                  className={`w-9 h-9 rounded-[var(--orb-radius-md)] text-base flex items-center justify-center cursor-pointer transition-colors ${
                    statusEmoji === em
                      ? 'bg-[var(--orb-accent-soft)] ring-1 ring-[var(--orb-accent)]'
                      : 'hover:bg-[var(--orb-bg-hover)]'
                  }`}
                >
                  {em}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Expiry Selector */}
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-[var(--orb-text-muted)]">Temizle</p>
          <div className="flex flex-wrap gap-1.5">
            {(['never', '30m', '1h', '4h', 'today'] as StatusExpiryChoice[]).map((opt) => (
              <Button
                key={opt}
                type="button"
                size="sm"
                variant={expiryChoice === opt ? 'primary' : 'secondary'}
                onClick={() => setExpiryChoice(opt)}
              >
                {expiryLabels[opt]}
              </Button>
            ))}
          </div>
        </div>

        {(profile.customStatus || statusText) && (
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleClearStatus()}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-[var(--orb-radius-xl)] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] hover:bg-[var(--orb-danger-soft)] flex items-center gap-2.5 text-sm font-semibold text-[var(--orb-danger-text)] cursor-pointer transition-colors"
          >
            <Icon icon={Trash2} size="sm" tone="danger" />
            <span>Durumu sil</span>
          </button>
        )}
      </div>
    </Modal>
  );
}

type ProfileTab = 'home' | 'board' | 'activity' | 'wishlist';

function buildConnectionHref(platform: string, handle: string): string | null {
  const trimmed = handle.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (platform === 'website' && /^[a-z0-9.-]+\.[a-z]{2,}/i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  if (platform === 'github' && /^[a-zA-Z0-9-]+$/.test(trimmed)) {
    return `https://github.com/${trimmed}`;
  }
  return null;
}

export function UserProfileSheet({
  open,
  viewer,
  targetUser,
  mutualServersCount,
  mutualServers = [],
  dmThreadIds,
  memberRoles = [],
  activeServerInviteCode,
  serverMember = null,
  activeServerName,
  activeServerInitials,
  activeServerIconColor,
  activeServerIconUrl,
  canModerateMember = false,
  developerMode = false,
  onClose,
  onStartDm,
  onStartCall,
  onOpenShop,
  onOpenWallet,
  onSelectMutualServer,
  onReportUser,
  onEditProfile,
  onOpenServerProfile,
  onOpenModeration,
  onOpenQuests,
  onOpenReportBug,
  onOpenSettings,
  onOpenFriends,
  onOpenInviteToServers,
}: {
  open: boolean;
  viewer: UserPublicProfile;
  targetUser: UserPublicProfile | null;
  mutualServersCount: number;
  mutualServers?: JoinedServerRef[];
  dmThreadIds?: string[];
  memberRoles?: ServerRoleItem[];
  activeServerInviteCode?: string;
  serverMember?: ServerMemberItem | null;
  activeServerName?: string;
  activeServerInitials?: string;
  activeServerIconColor?: string;
  activeServerIconUrl?: string;
  canModerateMember?: boolean;
  developerMode?: boolean;
  onClose: () => void;
  onStartDm: (peer: UserPublicProfile) => void;
  onStartCall?: (peer: UserPublicProfile, mode: 'voice' | 'video') => void;
  onOpenShop: () => void;
  onOpenWallet?: () => void;
  onSelectMutualServer?: (serverId: string) => void;
  onReportUser?: (target: UserPublicProfile) => void;
  onEditProfile?: (tab: 'main' | 'server') => void;
  onOpenServerProfile?: () => void;
  onOpenModeration?: (member: ServerMemberItem) => void;
  onOpenQuests?: () => void;
  onOpenReportBug?: () => void;
  onOpenSettings?: () => void;
  onOpenFriends?: () => void;
  onOpenInviteToServers?: (target: UserPublicProfile) => void;
}) {
  const { settings } = useOrbitSettings();
  const [activeTab, setActiveTab] = useState<ProfileTab>('home');
  const [profileScope, setProfileScope] = useState<'server' | 'main'>('server');
  const [noteState, setNoteState] = useState<UserPersonalNote>({
    ownerUid: viewer.uid,
    targetUid: targetUser?.uid || '',
    note: '',
    ignored: false,
    blocked: false,
    isFriend: false,
  });
  const [noteDraft, setNoteDraft] = useState('');
  const [editingBoard, setEditingBoard] = useState(false);
  const [boardDraft, setBoardDraft] = useState('');
  const [savingBoard, setSavingBoard] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [badgeModalOpen, setBadgeModalOpen] = useState(false);
  const [badgeModalInitialId, setBadgeModalInitialId] = useState<OrbitBadgeId>('open_beta');
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [appsModalOpen, setAppsModalOpen] = useState(false);
  const [betaStats, setBetaStats] = useState<BetaCohortStats | null>(null);
  const [targetContributor, setTargetContributor] = useState<BugContributorItem | null>(null);
  const [confirmAction, setConfirmAction] = useState<'block' | 'ignore' | null>(null);

  const hasServerOverrides = Boolean(
    serverMember &&
      (serverMember.nickname ||
        serverMember.serverBio ||
        serverMember.serverPronouns ||
        serverMember.serverBannerStyle ||
        serverMember.serverBannerUrl ||
        serverMember.serverNameplate ||
        serverMember.serverAvatarId ||
        serverMember.serverAvatarUrl ||
        (serverMember.displayNameStyle && serverMember.displayNameStyle !== 'default'))
  );

  useEffect(() => {
    if (!open) return;
    setActiveTab('home');
    setProfileScope(hasServerOverrides ? 'server' : 'main');
    setEditingBoard(false);
    setConfirmAction(null);
    setStatusModalOpen(false);
    setAppsModalOpen(false);
    setBoardDraft(targetUser?.boardNote || '');
  }, [open, targetUser?.uid, targetUser?.boardNote, hasServerOverrides]);

  useEffect(() => {
    if (!open) return;
    const unsub = onSnapshot(
      doc(db, 'orbitStats', 'beta'),
      (snap) => {
        if (snap.exists()) setBetaStats(snap.data() as BetaCohortStats);
      },
      (err) => console.error('betaStats profile listener error:', err)
    );
    return () => unsub();
  }, [open]);

  useEffect(() => {
    if (!open || !targetUser) return;
    const unsub = onSnapshot(
      doc(db, 'users', viewer.uid, 'notes', targetUser.uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as UserPersonalNote;
          setNoteState(data);
          setNoteDraft(data.note || '');
        } else {
          const empty: UserPersonalNote = {
            ownerUid: viewer.uid,
            targetUid: targetUser.uid,
            note: '',
            ignored: false,
            blocked: false,
            isFriend: false,
          };
          setNoteState(empty);
          setNoteDraft('');
        }
      },
      (err) => {
        console.error('Personal note listener error:', err);
      }
    );
    return () => unsub();
  }, [open, targetUser, viewer.uid]);

  useEffect(() => {
    if (!open || !targetUser?.uid) {
      setTargetContributor(null);
      return;
    }
    const unsub = onSnapshot(
      doc(db, 'orbitStats', 'beta', 'contributors', targetUser.uid),
      (snap) => {
        setTargetContributor(snap.exists() ? (snap.data() as BugContributorItem) : null);
      },
      () => undefined
    );
    return () => unsub();
  }, [open, targetUser?.uid]);

  const displayedMutualServers = useMemo(
    () => (mutualServers.length > 0 ? mutualServers.slice(0, 6) : []),
    [mutualServers]
  );

  const resolvedTargetBadges = useMemo(() => {
    if (!targetUser) return [] as OrbitBadgeId[];
    const selfViewer = targetUser.uid === viewer.uid;
    return resolveUserOrbitBadges({
      profile: targetUser,
      settings: selfViewer ? settings : null,
      contributor: targetContributor,
      serverMember,
      memberRoles,
      joinedServers: selfViewer ? mutualServers : undefined,
      localProgress: selfViewer ? undefined : {
        completedQuests: [],
        boostedServerIds: [],
        boostedCount: 0,
        verifiedBotDev: false,
      },
    });
  }, [targetUser, viewer.uid, settings, targetContributor, serverMember, memberRoles, mutualServers]);

  const isDeletedUser = useDeletedUserFlag(targetUser?.uid, targetUser?.displayName);

  if (!open || !targetUser) return null;

  const isSelf = targetUser.uid === viewer.uid;
  const isDeletedView = isDeletedUser && !isSelf;
  const liveStatus: OrbitPresenceStatus = isDeletedView
    ? 'offline'
    : (isSelf ? viewer.status : targetUser.status) || 'online';
  const showingServerProfile = Boolean(!isDeletedView && serverMember && profileScope === 'server');

  const shownDisplayName = isDeletedView
    ? DELETED_USER_DISPLAY_NAME
    : (showingServerProfile && serverMember?.nickname) || targetUser.displayName;
  const shownHandle = isDeletedView ? DELETED_USER_HANDLE : targetUser.username;
  const shownAvatarId = isDeletedView
    ? 'monogram'
    : (showingServerProfile && serverMember?.serverAvatarId) || targetUser.avatarId;
  const shownCustomAvatarUrl = isDeletedView
    ? ''
    : (showingServerProfile && serverMember?.serverAvatarUrl) || targetUser.customAvatarUrl || '';
  const shownBio = isDeletedView
    ? 'Bu hesap kalıcı olarak silinmiştir.'
    : (showingServerProfile && serverMember?.serverBio) || targetUser.bio;
  const shownPronouns = isDeletedView
    ? undefined
    : (showingServerProfile && serverMember?.serverPronouns) || targetUser.pronouns;
  const shownBannerId = isDeletedView
    ? 'nebula'
    : (showingServerProfile && serverMember?.serverBannerStyle) || targetUser.bannerStyle || 'nebula';
  const shownCustomBannerUrl = isDeletedView
    ? ''
    : (showingServerProfile && serverMember?.serverBannerUrl) || targetUser.customBannerUrl || '';
  const shownFrame = isDeletedView
    ? 'none'
    : (showingServerProfile && serverMember?.avatarFrame) || targetUser.avatarFrame || 'orbit_pulse';
  const shownDecoration = isDeletedView
    ? 'none'
    : (showingServerProfile && serverMember?.avatarDecoration) || targetUser.avatarDecoration || 'none';
  const shownNameplate = isDeletedView
    ? undefined
    : (showingServerProfile && serverMember?.serverNameplate) || targetUser.nameplateStyle;
  const shownDisplayNameStyle = isDeletedView
    ? 'default'
    : (showingServerProfile &&
        serverMember?.displayNameStyle &&
        serverMember.displayNameStyle !== 'default'
        ? serverMember.displayNameStyle
        : targetUser.displayNameStyle) || 'default';

  const activeCustomStatus = isDeletedView
    ? null
    : resolveActiveCustomStatus(isSelf ? viewer : targetUser);
  const bannerGrad = BANNER_GRADIENTS[shownBannerId] || BANNER_GRADIENTS.nebula;

  const memberSince = targetUser.createdAt?.toDate
    ? targetUser.createdAt.toDate().toLocaleDateString('tr-TR', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : 'Beta 2026';

  const serverJoinedSince = serverMember?.joinedAt?.toDate
    ? serverMember.joinedAt.toDate().toLocaleDateString('tr-TR', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : null;

  const flashNotice = (msg: string) => {
    setSavedNotice(msg);
    window.setTimeout(() => setSavedNotice(null), 2200);
  };

  const saveRelation = async (patch: Partial<UserPersonalNote>, feedback?: string) => {
    if (isSelf) return;
    const next: UserPersonalNote = {
      ...noteState,
      ...patch,
      ownerUid: viewer.uid,
      targetUid: targetUser.uid,
    };
    setNoteState(next);
    await upsertPersonalNote({
      ownerUid: viewer.uid,
      targetUid: targetUser.uid,
      note: next.note,
      ignored: next.ignored,
      blocked: next.blocked,
      isFriend: next.isFriend,
    });
    if (patch.isFriend === true && !noteState.isFriend) {
      void notifyFriendAddedOrAccepted({
        sender: viewer,
        targetUid: targetUser.uid,
      });
    }
    if (feedback) flashNotice(feedback);
  };

  const savePersonalNoteText = async (nextText: string) => {
    const clean = nextText.slice(0, 300);
    if (clean === noteState.note) return;
    const next: UserPersonalNote = {
      ...noteState,
      note: clean,
      ownerUid: viewer.uid,
      targetUid: targetUser.uid,
    };
    setNoteState(next);
    await upsertPersonalNote({
      ownerUid: viewer.uid,
      targetUid: targetUser.uid,
      note: clean,
      ignored: isSelf ? false : next.ignored,
      blocked: isSelf ? false : next.blocked,
      isFriend: isSelf ? false : next.isFriend,
    });
    flashNotice('Özel not kaydedildi.');
  };

  const handleSaveBoardNote = async () => {
    if (!isSelf || savingBoard) return;
    setSavingBoard(true);
    try {
      await updateUserEconomyOrCosmetic(viewer.uid, {
        boardNote: boardDraft.trim().slice(0, 200),
      });
      setEditingBoard(false);
      flashNotice('Pano notun güncellendi.');
    } finally {
      setSavingBoard(false);
    }
  };

  const handleToggleActivityTag = async (tag: string) => {
    if (!isSelf) return;
    const current = viewer.activityTags || [];
    const next = current.includes(tag)
      ? current.filter((t) => t !== tag)
      : [...current, tag].slice(0, 6);
    await updateUserEconomyOrCosmetic(viewer.uid, { activityTags: next });
    flashNotice('Etkinlik etiketlerin güncellendi.');
  };

  const handleToggleWishlistItem = async (itemId: string) => {
    if (!isSelf) return;
    const current = viewer.wishlistIds || [];
    const next = current.includes(itemId)
      ? current.filter((id) => id !== itemId)
      : [...current, itemId].slice(0, 12);
    await updateUserEconomyOrCosmetic(viewer.uid, { wishlistIds: next });
    flashNotice(current.includes(itemId) ? 'İstek listesinden çıkarıldı.' : 'İstek listesine eklendi.');
  };

  const dropdownItems: DropdownItem[] = isDeletedView
    ? [
        ...(developerMode
          ? ([
              {
                id: 'copy-uid',
                label: 'Kullanıcı ID Kopyala (Geliştirici)',
                icon: Copy,
                onSelect: () => {
                  void navigator.clipboard?.writeText(targetUser.uid);
                  flashNotice('Kullanıcı ID panoya kopyalandı.');
                },
              },
            ] satisfies DropdownItem[])
          : []),
      ]
    : [
    ...(hasServerOverrides
      ? ([
          {
            id: 'toggle-scope',
            label:
              profileScope === 'server'
                ? 'Ana Profili Görüntüle'
                : 'Sunucu Profilini Görüntüle',
            icon: Layers,
            onSelect: () =>
              setProfileScope((prev) => (prev === 'server' ? 'main' : 'server')),
          },
        ] satisfies DropdownItem[])
      : []),
    {
      id: 'apps',
      label: 'Uygulamalar',
      icon: LayoutGrid,
      onSelect: () => setAppsModalOpen(true),
    },
    {
      id: 'shop',
      label: 'Bu Görünümü Satın Al',
      icon: Store,
      onSelect: () => {
        onClose();
        onOpenShop();
      },
    },
    ...(!isSelf && (onOpenInviteToServers || activeServerInviteCode)
      ? ([
          {
            id: 'invite-srv',
            label: 'Sunuculara Davet Et',
            icon: UserPlus,
            onSelect: () => {
              if (onOpenInviteToServers) {
                onClose();
                onOpenInviteToServers(targetUser);
              } else if (activeServerInviteCode) {
                void navigator.clipboard?.writeText(
                  `https://orbitsohbet.com/davet/${activeServerInviteCode}`
                );
                flashNotice(`Davet bağlantısı kopyalandı: ${activeServerInviteCode}`);
              }
            },
          },
        ] satisfies DropdownItem[])
      : []),
    {
      id: 'copy',
      label: 'Kullanıcı Bilgisini Kopyala',
      icon: Copy,
      onSelect: () => {
        void navigator.clipboard?.writeText(
          `https://orbitsohbet.com/kullanici/${targetUser.username}`
        );
        flashNotice('Kullanıcı bilgisi panoya kopyalandı.');
      },
    },
    ...(developerMode
      ? ([
          {
            id: 'copy-uid',
            label: 'Kullanıcı ID Kopyala (Geliştirici)',
            icon: Copy,
            onSelect: () => {
              void navigator.clipboard?.writeText(targetUser.uid);
              flashNotice('Kullanıcı ID panoya kopyalandı.');
            },
          },
        ] satisfies DropdownItem[])
      : []),
    ...(!isSelf
      ? ([
          {
            id: 'ignore',
            label: noteState.ignored ? 'Yok Saymayı Kaldır' : 'Yok Say',
            icon: EyeOff,
            onSelect: () => {
              if (noteState.ignored) {
                void saveRelation({ ignored: false }, 'Yok sayma kaldırıldı.');
              } else {
                setConfirmAction('ignore');
              }
            },
          },
          {
            id: 'block',
            label: noteState.blocked ? 'Engeli Kaldır' : 'Engelle',
            icon: Ban,
            tone: 'danger',
            onSelect: () => {
              if (noteState.blocked) {
                void saveRelation({ blocked: false }, 'Engel kaldırıldı.');
              } else {
                setConfirmAction('block');
              }
            },
          },
          {
            id: 'report',
            label: 'Kullanıcı Profilini Bildir',
            icon: Flag,
            tone: 'danger',
            onSelect: () => {
              if (onReportUser) {
                onClose();
                onReportUser(targetUser);
              } else {
                flashNotice('Güvenlik ekibine bildirim kaydı oluşturuldu.');
              }
            },
          },
        ] satisfies DropdownItem[])
      : []),
  ];

  const resolvedMutualCount =
    displayedMutualServers.length > 0 ? displayedMutualServers.length : mutualServersCount;
  const wishlistItems = (targetUser.wishlistIds || []).filter((id) => Boolean(WISHLIST_CATALOG[id]));

  const statusSwitchItems: DropdownItem[] = [
    ...(Object.keys(ORBIT_STATUS_META) as OrbitPresenceStatus[]).map((st) => ({
      id: `st-${st}`,
      label: ORBIT_STATUS_META[st].label,
      onSelect: () => {
        void updateOrbitStatus(viewer.uid, st, {
          serverIds: mutualServers.map((s) => s.serverId),
          dmThreadIds,
        }).then(() => {
          flashNotice(`Durumun "${ORBIT_STATUS_META[st].label}" olarak ayarlandı.`);
        });
      },
    })),
    {
      id: 'edit-custom-status',
      label: 'Özel Durumu Düzenle...',
      icon: Smile,
      onSelect: () => setStatusModalOpen(true),
    },
  ];

  return (
    <Modal
      open={Boolean(open && targetUser)}
      onClose={onClose}
      size="md"
      closeOnEsc={
        !badgeModalOpen &&
        !confirmAction &&
        !statusModalOpen &&
        !appsModalOpen
      }
      bodyClassName="p-0 overflow-hidden flex-1 min-h-0 flex flex-col relative"
    >
      {/* Floating Top-Right Actions (Always Accessible) */}
      <div className="absolute top-3 right-3 flex items-center gap-2 z-30">
        {dropdownItems.length > 0 && (
          <Dropdown
            align="end"
            menuLabel="Profil seçenekleri"
            items={dropdownItems}
            trigger={({ buttonProps }) => (
              <IconButton
                icon={MoreHorizontal}
                label="Profil seçenekleri"
                size="sm"
                tone="secondary"
                className="rounded-full !bg-black/45 hover:!bg-black/65 !text-white !border-white/15 backdrop-blur-xs"
                {...buttonProps}
              />
            )}
          />
        )}
        <IconButton
          icon={X}
          label="Profili kapat"
          size="sm"
          tone="secondary"
          className="rounded-full !bg-black/45 hover:!bg-black/65 !text-white !border-white/15 backdrop-blur-xs"
          onClick={onClose}
        />
      </div>

      <ScrollArea className="flex-1 min-h-0">
        {/* Banner + Drag Pill + Profile Effect (inside ScrollArea so avatar never clips & pill never overlaps scrolled buttons) */}
        <div className={`h-28 bg-gradient-to-br ${bannerGrad} relative overflow-hidden`}>
          {shownCustomBannerUrl && (
            <img
              src={shownCustomBannerUrl}
              alt={`${shownDisplayName} profil afişi`}
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover"
            />
          )}
          {!isDeletedView && <OrbitProfileEffectOverlay effectId={targetUser.profileEffect} />}
          <div
            className="absolute inset-0 bg-gradient-to-t from-[var(--orb-backdrop)] to-transparent"
            aria-hidden="true"
          />
          <div
            aria-hidden="true"
            className="absolute top-2.5 left-1/2 -translate-x-1/2 w-9 h-1 rounded-full bg-white/80 shadow-xs z-20"
          />
        </div>

        <div className="px-5 pb-6 space-y-4">
          {/* Avatar & Thought-bubble Custom Status */}
          <div className="-mt-11 relative z-10 flex items-end justify-between gap-2">
            <div className="flex items-end gap-2 min-w-0">
              <div className="relative p-1 rounded-full bg-[var(--orb-bg-surface)] shrink-0 shadow-[var(--orb-shadow-2)]">
                <OrbitAvatar
                  avatarId={shownAvatarId}
                  customUrl={shownCustomAvatarUrl}
                  displayName={shownDisplayName}
                  size="xl"
                  frame={shownFrame}
                  decoration={shownDecoration}
                />
                <span
                  title={ORBIT_STATUS_META[liveStatus].label}
                  className={`absolute bottom-1.5 right-1.5 w-4 h-4 rounded-full border-2 border-[var(--orb-bg-surface)] ${
                    ORBIT_STATUS_META[liveStatus].dotClass
                  }`}
                  aria-label={`Durum: ${ORBIT_STATUS_META[liveStatus].label}`}
                />
              </div>

              {(activeCustomStatus || isSelf) && (
                <div className="relative mb-1.5 min-w-0">
                  <span
                    aria-hidden="true"
                    className="absolute -left-2.5 bottom-3 w-2 h-2 rounded-full bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)]"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute -left-0.5 bottom-1.5 w-3 h-3 rounded-full bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)]"
                  />
                  {isSelf ? (
                    <button
                      type="button"
                      onClick={() => setStatusModalOpen(true)}
                      className="relative z-10 px-3 py-1.5 rounded-[16px] bg-[var(--orb-bg-dock)] hover:bg-[var(--orb-bg-hover)] border border-[var(--orb-border-subtle)] shadow-[var(--orb-shadow-2)] inline-flex items-center gap-1.5 max-w-[225px] cursor-pointer transition-colors"
                    >
                      {activeCustomStatus?.emoji ? (
                        <span className="text-sm shrink-0">{activeCustomStatus.emoji}</span>
                      ) : (
                        <Icon icon={Smile} size="xs" tone="muted" />
                      )}
                      <span className="text-xs font-medium text-[var(--orb-text-primary)] truncate">
                        {activeCustomStatus?.text || 'Durum ekle'}
                      </span>
                    </button>
                  ) : (
                    activeCustomStatus && (
                      <div className="relative z-10 px-3 py-1.5 rounded-[16px] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] shadow-[var(--orb-shadow-2)] inline-flex items-center gap-1.5 max-w-[225px]">
                        {activeCustomStatus.emoji && (
                          <span className="text-sm shrink-0">{activeCustomStatus.emoji}</span>
                        )}
                        <span className="text-xs font-medium text-[var(--orb-text-primary)] truncate">
                          {activeCustomStatus.text}
                        </span>
                      </div>
                    )
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Identity & Badges */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                {isSelf ? (
                  <Dropdown
                    align="start"
                    menuLabel="Çevrimiçi durumu değiştir"
                    items={statusSwitchItems}
                    trigger={({ buttonProps }) => (
                      <button
                        type="button"
                        {...buttonProps}
                        className="inline-flex items-center gap-1 text-[22px] leading-tight font-bold text-[var(--orb-text-primary)] hover:opacity-90 cursor-pointer"
                      >
                        <span className="truncate">
                          <OrbitDisplayName name={shownDisplayName} styleId={shownDisplayNameStyle} />
                        </span>
                        <Icon icon={ChevronDown} size="sm" tone="muted" />
                      </button>
                    )}
                  />
                ) : (
                  <h2 className="text-[22px] leading-tight font-bold text-[var(--orb-text-primary)] truncate">
                    <OrbitDisplayName name={shownDisplayName} styleId={shownDisplayNameStyle} />
                  </h2>
                )}
                {isDeletedView && <Badge tone="danger">Silinmiş Hesap</Badge>}
                {!isDeletedView && noteState.blocked && <Badge tone="danger">Engellendi</Badge>}
                {!isDeletedView && noteState.ignored && !noteState.blocked && (
                  <Badge tone="warning">Yok Sayıldı</Badge>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <p className="text-xs text-[var(--orb-text-muted)]">
                @{shownHandle}
                {shownPronouns ? ` • ${shownPronouns}` : ''}
              </p>

              {isSelf ? (
                <Dropdown
                  align="start"
                  menuLabel="Çevrimiçi durumu değiştir"
                  items={statusSwitchItems}
                  trigger={({ buttonProps }) => (
                    <button
                      type="button"
                      {...buttonProps}
                      className="px-2 py-0.5 rounded-[var(--orb-radius-md)] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] hover:border-[var(--orb-accent)] inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--orb-text-primary)] cursor-pointer transition-colors"
                    >
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${ORBIT_STATUS_META[liveStatus].dotClass}`}
                      />
                      <span>{ORBIT_STATUS_META[liveStatus].label}</span>
                      <Icon icon={ChevronDown} size="xs" tone="muted" className="w-3 h-3" />
                    </button>
                  )}
                />
              ) : (
                <span className="px-2 py-0.5 rounded-[var(--orb-radius-md)] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--orb-text-muted)]">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${ORBIT_STATUS_META[liveStatus].dotClass}`}
                  />
                  <span>{isDeletedView ? 'Silinmiş Hesap' : ORBIT_STATUS_META[liveStatus].label}</span>
                </span>
              )}

              {!isDeletedView && targetUser.serverTagLabel && (
                isSelf && onEditProfile ? (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onEditProfile('main');
                    }}
                    title="Sunucu etiketini düzenle"
                    className="px-2 py-0.5 rounded-[var(--orb-radius-md)] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] hover:border-[var(--orb-accent)] inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[var(--orb-text-primary)] cursor-pointer transition-colors"
                  >
                    <Leaf className="w-3 h-3 text-[var(--orb-success-text)] shrink-0" />
                    <span>{targetUser.serverTagLabel}</span>
                  </button>
                ) : (
                  <span className="px-2 py-0.5 rounded-[var(--orb-radius-md)] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[var(--orb-text-primary)]">
                    <Leaf className="w-3 h-3 text-[var(--orb-success-text)] shrink-0" />
                    <span>{targetUser.serverTagLabel}</span>
                  </span>
                )
              )}

              {!isDeletedView && targetUser.showBadges !== false && resolvedTargetBadges.length > 0 && (
                <OrbitBadgeStrip
                  badgeIds={resolvedTargetBadges}
                  maxVisible={8}
                  size="sm"
                  onSelectBadge={(id) => {
                    setBadgeModalInitialId(id);
                    setBadgeModalOpen(true);
                  }}
                />
              )}

              {!isDeletedView && targetUser.showBadges === false && isSelf && (
                <Badge tone="neutral" size="sm">
                  Rozetler gizli
                </Badge>
              )}
            </div>

            {!isSelf && !isDeletedView && (
              <p className="text-xs text-[var(--orb-text-muted)] pt-0.5 inline-flex items-center gap-1.5">
                <Icon icon={Compass} size="xs" tone="muted" />
                <span>{resolvedMutualCount} Ortak Sunucu</span>
              </p>
            )}

            {shownNameplate && shownNameplate !== 'none' && (
              <div className="relative rounded-[var(--orb-radius-lg)] border border-[var(--orb-border-subtle)] overflow-hidden px-3 py-2 flex items-center justify-between gap-2 mt-1">
                <OrbitNameplateBackdrop styleId={shownNameplate} />
                <span className="relative z-10 text-xs font-semibold text-white">
                  <OrbitDisplayName name={shownDisplayName} styleId={shownDisplayNameStyle} />
                </span>
                <span className="relative z-10 text-[10px] font-medium text-white/75">
                  İsim Plakası
                </span>
              </div>
            )}
          </div>

          {/* Contextual Action Buttons */}
          {isSelf ? (
            serverMember ? (
              <div className="space-y-2">
                <Button
                  variant="primary"
                  size="md"
                  fullWidth
                  leftIcon={Pencil}
                  className="!rounded-full"
                  onClick={() => {
                    if (onEditProfile) {
                      onClose();
                      onEditProfile('main');
                    } else {
                      onClose();
                      onOpenShop();
                    }
                  }}
                >
                  Ana Profili Düzenle
                </Button>
                <Button
                  variant="primary"
                  size="md"
                  fullWidth
                  leftIcon={Pencil}
                  className="!rounded-full"
                  onClick={() => {
                    onClose();
                    if (onOpenServerProfile) {
                      onOpenServerProfile();
                    } else {
                      onEditProfile?.('server');
                    }
                  }}
                >
                  Sunucu Başına Profilini Düzenle
                </Button>
              </div>
            ) : (
              <Button
                variant="primary"
                size="md"
                fullWidth
                leftIcon={Pencil}
                className="!rounded-full"
                onClick={() => {
                  onClose();
                  if (onEditProfile) {
                    onEditProfile('main');
                  } else {
                    onOpenShop();
                  }
                }}
              >
                Profili Düzenle
              </Button>
            )
          ) : isDeletedView ? (
            <div className="rounded-[var(--orb-radius-lg)] border border-[var(--orb-border-subtle)] bg-[var(--orb-bg-dock)] px-3.5 py-2.5 text-xs text-[var(--orb-text-muted)]">
              Bu hesap kalıcı olarak silinmiştir. Mesaj gönderilemez veya arkadaşlık işlemi yapılamaz.
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="md"
                fullWidth
                leftIcon={noteState.isFriend ? UserCheck : UserPlus}
                onClick={() =>
                  void saveRelation(
                    { isFriend: !noteState.isFriend },
                    noteState.isFriend ? 'Arkadaşlıktan çıkarıldı.' : 'Arkadaş olarak eklendi.'
                  )
                }
              >
                {noteState.isFriend ? 'Arkadaş' : 'Arkadaş Ekle'}
              </Button>
              <IconButton
                icon={MessageCircle}
                label="Mesaj Gönder"
                tone="secondary"
                size="md"
                onClick={() => {
                  onClose();
                  onStartDm(targetUser);
                }}
              />
              <IconButton
                icon={Phone}
                label="Sesli Arama"
                tone="secondary"
                size="md"
                onClick={() => {
                  onClose();
                  if (onStartCall) {
                    onStartCall(targetUser, 'voice');
                  } else {
                    const sorted = [viewer.uid, targetUser.uid].sort();
                    const dmThreadId = `dm-${sorted[0].slice(0, 12)}-${sorted[1].slice(0, 12)}`;
                    void sendVoiceCallNotification({
                      sender: viewer,
                      recipientUid: targetUser.uid,
                      dmThreadId,
                    });
                    onStartDm(targetUser);
                  }
                }}
              />
              <IconButton
                icon={Video}
                label="Görüntülü Arama"
                tone="secondary"
                size="md"
                onClick={() => {
                  onClose();
                  if (onStartCall) {
                    onStartCall(targetUser, 'video');
                  } else {
                    const sorted = [viewer.uid, targetUser.uid].sort();
                    const dmThreadId = `dm-${sorted[0].slice(0, 12)}-${sorted[1].slice(0, 12)}`;
                    void sendVoiceCallNotification({
                      sender: viewer,
                      recipientUid: targetUser.uid,
                      dmThreadId,
                      isVideo: true,
                    });
                    onStartDm(targetUser);
                  }
                }}
              />
            </div>
          )}

          {savedNotice && (
            <div
              role="status"
              className="rounded-[var(--orb-radius-lg)] border border-[var(--orb-success)] bg-[var(--orb-success-soft)] px-3 py-2 text-xs text-[var(--orb-success-text)] flex items-center gap-2"
            >
              <Icon icon={Check} size="sm" tone="success" />
              <span>{savedNotice}</span>
            </div>
          )}

          {/* Profile Tabs */}
          <Tabs
            variant="underline"
            ariaLabel="Profil sekmeleri"
            value={activeTab}
            onChange={(id) => setActiveTab(id as ProfileTab)}
            className="space-y-0"
            items={[
              { id: 'home', label: 'Ana Sayfa' },
              { id: 'activity', label: 'Etkinlik' },
              {
                id: 'wishlist',
                label: 'İstek Listesi',
                badge: wishlistItems.length > 0 ? wishlistItems.length : undefined,
              },
              { id: 'board', label: 'Pano' },
            ]}
          />

          {activeTab === 'home' && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-[var(--orb-text-muted)]">Biyografi</p>
                {shownBio ? (
                  <div className="text-sm text-[var(--orb-text-primary)] leading-relaxed">
                    <OrbitMarkdown content={shownBio} currentUsername={viewer.username} />
                  </div>
                ) : (
                  <p className="text-sm text-[var(--orb-text-muted)]">
                    Henüz biyografi eklenmemiş.
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-[var(--orb-text-muted)]">
                  Şu Tarihten Beri Üye:
                </p>
                <div className="flex items-center gap-2.5 flex-wrap text-xs text-[var(--orb-text-primary)]">
                  <span className="inline-flex items-center gap-1.5">
                    <img
                      src={ORBIT_LOGO_SRC}
                      alt="Orbit"
                      className="w-4 h-4 rounded-full object-cover shrink-0"
                    />
                    <span>{memberSince}</span>
                  </span>
                  {serverJoinedSince && activeServerName && (
                    <>
                      <span className="text-[var(--orb-text-muted)]">•</span>
                      <span className="inline-flex items-center gap-1.5">
                        {activeServerIconUrl ? (
                          <img
                            src={activeServerIconUrl}
                            alt={activeServerName}
                            referrerPolicy="no-referrer"
                            className="w-4 h-4 rounded-full object-cover shrink-0"
                          />
                        ) : (
                          <span
                            className={`w-4 h-4 rounded-full bg-gradient-to-br ${
                              activeServerIconColor || 'from-indigo-600 to-violet-700'
                            } text-[9px] font-bold text-white flex items-center justify-center shrink-0`}
                          >
                            {activeServerInitials || activeServerName[0]}
                          </span>
                        )}
                        <span>{serverJoinedSince}</span>
                      </span>
                    </>
                  )}
                </div>
              </div>

              {!isSelf && canModerateMember && serverMember && onOpenModeration && (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-[var(--orb-text-muted)]">
                    Moderatör Eylemleri
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenModeration(serverMember);
                    }}
                    className="w-full px-4 py-3.5 rounded-[16px] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] hover:bg-[var(--orb-bg-hover)] flex items-center justify-between gap-3 cursor-pointer transition-colors"
                  >
                    <span className="inline-flex items-center gap-3 text-sm font-semibold text-[var(--orb-text-primary)]">
                      <Icon icon={Settings} size="sm" tone="muted" />
                      <span>Yönet</span>
                    </span>
                    <Icon icon={ChevronRight} size="sm" tone="muted" />
                  </button>
                </div>
              )}

              {isSelf && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenShop();
                    }}
                    className="px-4 py-3 rounded-[16px] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] hover:bg-[var(--orb-bg-hover)] flex items-center justify-between gap-2 cursor-pointer transition-colors"
                  >
                    <span className="text-xs font-semibold text-[var(--orb-text-primary)]">
                      Orbs Bakiyesi
                    </span>
                    <span className="px-2 py-0.5 rounded-[var(--orb-radius-md)] bg-[var(--orb-bg-elevated)] border border-[var(--orb-border-subtle)] text-xs font-bold text-[var(--orb-text-primary)] inline-flex items-center gap-1 tabular-nums">
                      <Icon icon={Coins} size="xs" tone="warning" />
                      <span>{formatOrbsBalance(viewer.orbsBalance ?? 0)}</span>
                    </span>
                  </button>
                  {onOpenFriends && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenFriends();
                      }}
                      className="px-4 py-3 rounded-[16px] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] hover:bg-[var(--orb-bg-hover)] flex items-center justify-between gap-2 cursor-pointer transition-colors"
                    >
                      <span className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--orb-text-primary)]">
                        <Icon icon={Users} size="xs" tone="muted" />
                        <span>Arkadaşlar</span>
                      </span>
                      <Icon icon={ChevronRight} size="xs" tone="muted" />
                    </button>
                  )}
                </div>
              )}

              {displayedMutualServers.length > 0 && !isSelf && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[var(--orb-text-muted)] flex items-center gap-1.5">
                    <Icon icon={Layers} size="xs" tone="muted" />
                    <span>Ortak Sunucular ({displayedMutualServers.length})</span>
                  </p>
                  <div className="bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] rounded-[var(--orb-radius-xl)] divide-y divide-[var(--orb-divider)] overflow-hidden">
                    {displayedMutualServers.map((srv) => {
                      const srvJoinedLabel = srv.joinedAt?.toDate
                        ? srv.joinedAt.toDate().toLocaleDateString('tr-TR', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })
                        : null;
                      return (
                        <button
                          key={srv.serverId}
                          type="button"
                          onClick={() => {
                            if (onSelectMutualServer) {
                              onSelectMutualServer(srv.serverId);
                              onClose();
                            }
                          }}
                          className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-[var(--orb-bg-hover)] text-left cursor-pointer transition-colors"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {srv.iconUrl ? (
                              <img
                                src={srv.iconUrl}
                                alt={srv.name}
                                referrerPolicy="no-referrer"
                                className="w-7 h-7 rounded-[var(--orb-radius-md)] object-cover border border-[var(--orb-border-subtle)] shrink-0"
                              />
                            ) : (
                              <div
                                className={`w-7 h-7 rounded-[var(--orb-radius-md)] bg-gradient-to-br ${srv.iconColor} flex items-center justify-center text-[11px] font-bold text-white shrink-0`}
                              >
                                {srv.initials}
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[var(--orb-text-primary)] truncate">
                                {srv.name}
                              </p>
                              {srvJoinedLabel && (
                                <p className="text-[10px] text-[var(--orb-text-muted)] inline-flex items-center gap-1">
                                  <Icon icon={Calendar} size="xs" className="w-2.5 h-2.5" />
                                  <span>{srvJoinedLabel}</span>
                                </p>
                              )}
                            </div>
                          </div>
                          {onSelectMutualServer && (
                            <Icon icon={ArrowUpRight} size="sm" tone="muted" className="shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {memberRoles.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[var(--orb-text-muted)]">Roller</p>
                  <div className="flex flex-wrap gap-1.5">
                    {memberRoles.map((r) => (
                      <span
                        key={r.id}
                        className="px-2.5 py-1 rounded-[var(--orb-radius-md)] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] text-xs font-medium text-[var(--orb-text-primary)] inline-flex items-center gap-1.5"
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: r.color }}
                          aria-hidden="true"
                        />
                        <span>{r.name}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {!isDeletedView && targetUser.connections && targetUser.connections.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[var(--orb-text-muted)]">Bağlantılar</p>
                  <div className="bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] rounded-[var(--orb-radius-xl)] divide-y divide-[var(--orb-divider)] overflow-hidden">
                    {targetUser.connections.map((conn) => {
                      const href = buildConnectionHref(conn.platform, conn.handle);
                      return href ? (
                        <a
                          key={conn.id}
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-[var(--orb-bg-hover)] transition-colors"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <p className="text-xs font-semibold text-[var(--orb-text-primary)] inline-flex items-center gap-1.5">
                              <span className="truncate">{conn.handle}</span>
                              {conn.verified && (
                                <BadgeCheck className="w-3.5 h-3.5 text-[var(--orb-accent-text)] shrink-0" />
                              )}
                            </p>
                            <p className="text-[11px] text-[var(--orb-text-muted)] uppercase">
                              {conn.platform}
                              {conn.followersLabel ? ` · ${conn.followersLabel}` : ''}
                            </p>
                          </div>
                          <Icon icon={ArrowUpRight} size="md" tone="muted" />
                        </a>
                      ) : (
                        <button
                          key={conn.id}
                          type="button"
                          onClick={() => {
                            void navigator.clipboard?.writeText(conn.handle);
                            flashNotice(`${conn.handle} kopyalandı.`);
                          }}
                          className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-[var(--orb-bg-hover)] text-left cursor-pointer"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <p className="text-xs font-semibold text-[var(--orb-text-primary)] inline-flex items-center gap-1.5">
                              <span>{conn.handle}</span>
                              {conn.verified && (
                                <BadgeCheck className="w-3.5 h-3.5 text-[var(--orb-accent-text)] shrink-0" />
                              )}
                            </p>
                            <p className="text-[11px] text-[var(--orb-text-muted)] uppercase">
                              {conn.platform}
                              {conn.followersLabel ? ` · ${conn.followersLabel}` : ''}
                            </p>
                          </div>
                          <Icon icon={Copy} size="sm" tone="muted" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="rounded-[16px] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] px-4 py-3 space-y-1.5">
                <label
                  htmlFor="private-user-note"
                  className="text-xs font-medium text-[var(--orb-text-muted)] flex items-center justify-between"
                >
                  <span>Not (sadece sana görünür)</span>
                  <Icon icon={NotebookPen} size="sm" tone="muted" />
                </label>
                <input
                  id="private-user-note"
                  type="text"
                  maxLength={300}
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  onBlur={() => void savePersonalNoteText(noteDraft)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.currentTarget.blur();
                    }
                  }}
                  placeholder="Not ekle..."
                  className="w-full bg-transparent text-xs text-[var(--orb-text-primary)] placeholder:text-[var(--orb-text-subtle)] focus:outline-none"
                />
              </div>
            </div>
          )}

          {activeTab === 'board' && (
            <Card surface="dock" padding="md" elevation={0} className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[var(--orb-text-muted)]">Pano Notu</p>
                {isSelf && !editingBoard && (
                  <Button
                    variant="ghost"
                    size="sm"
                    leftIcon={Edit3}
                    onClick={() => {
                      setBoardDraft(targetUser.boardNote || '');
                      setEditingBoard(true);
                    }}
                  >
                    Düzenle
                  </Button>
                )}
              </div>

              {isSelf && editingBoard ? (
                <div className="space-y-2.5">
                  <Textarea
                    rows={3}
                    maxLength={200}
                    value={boardDraft}
                    onChange={(e) => setBoardDraft(e.target.value)}
                    placeholder="Profil panona arkadaşlarının görebileceği bir not yaz..."
                  />
                  <div className="flex items-center justify-end gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setEditingBoard(false)}
                    >
                      Vazgeç
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      loading={savingBoard}
                      onClick={() => void handleSaveBoardNote()}
                    >
                      {savingBoard ? 'Kaydediliyor...' : 'Panoya Kaydet'}
                    </Button>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-[var(--orb-text-primary)] leading-relaxed whitespace-pre-wrap">
                  {targetUser.boardNote || 'Orbit Beta topluluklarında aktif.'}
                </p>
              )}
            </Card>
          )}

          {activeTab === 'activity' && (
            <div className="space-y-3">
              <Card surface="dock" padding="md" elevation={0} className="space-y-2">
                <p className="text-xs font-semibold text-[var(--orb-text-muted)]">Güncel Etkinlik</p>
                <p className="text-sm text-[var(--orb-text-primary)]">
                  {activeCustomStatus
                    ? `${activeCustomStatus.emoji ? `${activeCustomStatus.emoji} ` : ''}${activeCustomStatus.text}`
                    : 'Orbit Resmi Topluluğu kanallarında çevrimiçi.'}
                </p>
              </Card>

              <Card surface="dock" padding="md" elevation={0} className="space-y-2.5">
                <p className="text-xs font-semibold text-[var(--orb-text-muted)] flex items-center gap-1.5">
                  <Icon icon={Tag} size="xs" tone="accent" />
                  <span>Etkinlik Etiketleri</span>
                </p>
                {isSelf ? (
                  <div className="flex flex-wrap gap-1.5">
                    {ACTIVITY_TAG_PRESETS.map((tag) => {
                      const active = Boolean(viewer.activityTags?.includes(tag));
                      return (
                        <Button
                          key={tag}
                          variant={active ? 'primary' : 'secondary'}
                          size="sm"
                          onClick={() => void handleToggleActivityTag(tag)}
                        >
                          {tag}
                        </Button>
                      );
                    })}
                  </div>
                ) : targetUser.activityTags && targetUser.activityTags.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {targetUser.activityTags.map((tag) => (
                      <Badge key={tag} tone="accent" size="sm">
                        {tag}
                      </Badge>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[var(--orb-text-muted)]">
                    Henüz etkinlik etiketi seçilmemiş.
                  </p>
                )}
              </Card>
            </div>
          )}

          {activeTab === 'wishlist' && (
            <Card surface="dock" padding="md" elevation={0} className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[var(--orb-text-muted)]">
                  İstek Listesi &amp; Profil Kozmetikleri
                </p>
                <Badge tone="accent" size="sm">
                  {shownFrame}
                </Badge>
              </div>

              {wishlistItems.length === 0 ? (
                <p className="text-xs text-[var(--orb-text-muted)] leading-relaxed">
                  {isSelf
                    ? 'İstek listen henüz boş. Aşağıdaki görünümleri ekleyebilir veya Orbit Mağazasından keşfedebilirsin.'
                    : 'Bu kullanıcı henüz istek listesine kozmetik eklememiş.'}
                </p>
              ) : (
                <div className="divide-y divide-[var(--orb-divider)] rounded-[var(--orb-radius-lg)] border border-[var(--orb-border-subtle)] bg-[var(--orb-bg-primary)] overflow-hidden">
                  {wishlistItems.map((id) => {
                    const item = WISHLIST_CATALOG[id];
                    return (
                      <div
                        key={id}
                        className="px-3 py-2.5 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[var(--orb-text-primary)] truncate">
                            {item.name}
                          </p>
                          <p className="text-[11px] text-[var(--orb-text-muted)]">
                            {item.category} · {item.price === 0 ? 'Ücretsiz' : `${item.price} ORBS`}
                          </p>
                        </div>
                        {isSelf && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => void handleToggleWishlistItem(id)}
                            className="text-[var(--orb-danger-text)]"
                          >
                            Kaldır
                          </Button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {isSelf && (
                <div className="space-y-1.5 pt-1">
                  <p className="text-[11px] text-[var(--orb-text-muted)]">Hızlı İstek Listesi Ekle</p>
                  <div className="flex flex-wrap gap-1.5">
                    {Object.entries(WISHLIST_CATALOG)
                      .filter(([, v]) => v.price > 0)
                      .map(([id, item]) => {
                        const inList = Boolean(viewer.wishlistIds?.includes(id));
                        return (
                          <Button
                            key={id}
                            variant={inList ? 'primary' : 'secondary'}
                            size="sm"
                            leftIcon={Heart}
                            onClick={() => void handleToggleWishlistItem(id)}
                          >
                            {item.name.split(' ')[0]} {item.name.split(' ')[1]}
                          </Button>
                        );
                      })}
                  </div>
                </div>
              )}

              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  onClose();
                  onOpenShop();
                }}
                className="px-0 text-[var(--orb-accent-text)]"
              >
                Orbit Mağazasında tüm görünümleri gör →
              </Button>
            </Card>
          )}
        </div>
      </ScrollArea>

      {/* Own Profile Bottom Dock */}
      {isSelf && (
        <div className="shrink-0 border-t border-[var(--orb-divider)] bg-[var(--orb-bg-surface)] px-3 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] flex justify-center">
          <div className="inline-flex items-center gap-1 px-2 py-1 rounded-[var(--orb-radius-xl)] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)]">
            {onOpenQuests && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenQuests();
                }}
                className="px-3 py-1.5 rounded-[var(--orb-radius-lg)] hover:bg-[var(--orb-bg-hover)] flex flex-col items-center gap-0.5 text-[11px] font-medium text-[var(--orb-text-primary)] cursor-pointer"
              >
                <Icon icon={Trophy} size="sm" tone="warning" />
                <span>Görevler</span>
              </button>
            )}
            {onOpenWallet && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenWallet();
                }}
                className="px-3 py-1.5 rounded-[var(--orb-radius-lg)] hover:bg-[var(--orb-bg-hover)] flex flex-col items-center gap-0.5 text-[11px] font-medium text-[var(--orb-text-primary)] cursor-pointer"
              >
                <Icon icon={Crown} size="sm" tone="accent" />
                <span>NOVA</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenShop();
              }}
              className="px-3 py-1.5 rounded-[var(--orb-radius-lg)] hover:bg-[var(--orb-bg-hover)] flex flex-col items-center gap-0.5 text-[11px] font-medium text-[var(--orb-text-primary)] cursor-pointer"
            >
              <Icon icon={Store} size="sm" tone="accent" />
              <span>Mağaza</span>
            </button>
            {onOpenSettings && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSettings();
                }}
                className="px-3 py-1.5 rounded-[var(--orb-radius-lg)] hover:bg-[var(--orb-bg-hover)] flex flex-col items-center gap-0.5 text-[11px] font-medium text-[var(--orb-text-primary)] cursor-pointer"
              >
                <Icon icon={Settings} size="sm" tone="muted" />
                <span>Ayarlar</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Block / Ignore Confirmation Dialog */}
      <Modal
        open={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        title={confirmAction === 'block' ? 'Kullanıcıyı Engelle' : 'Kullanıcıyı Yok Say'}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmAction(null)}>
              Vazgeç
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                if (confirmAction === 'block') {
                  void saveRelation({ blocked: true }, 'Kullanıcı engellendi.');
                } else if (confirmAction === 'ignore') {
                  void saveRelation({ ignored: true }, 'Kullanıcı sessize alındı (Yok Say).');
                }
                setConfirmAction(null);
              }}
            >
              {confirmAction === 'block' ? 'Evet, Engelle' : 'Evet, Yok Say'}
            </Button>
          </>
        }
      >
        <p className="text-xs text-[var(--orb-text-muted)] leading-relaxed">
          <strong className="text-[var(--orb-text-primary)]">{targetUser.displayName}</strong>{' '}
          {confirmAction === 'block'
            ? 'adlı kullanıcıyı engellemek istediğine emin misin? Engellenen kullanıcıların mesajları sohbet akışında gizlenir ve DM başlatmaları engellenir.'
            : 'adlı kullanıcıyı yok saymak istediğine emin misin? Bu kullanıcının mesajları varsayılan olarak daraltılır.'}
        </p>
      </Modal>

      <OrbitBetaBadgeModal
        open={badgeModalOpen}
        cohort={targetUser.betaCohort || 'open_beta'}
        holderName={targetUser.displayName}
        initialBadgeId={badgeModalInitialId}
        earnedBadgeIds={resolvedTargetBadges}
        onNavigateToReport={
          onOpenReportBug
            ? () => {
                onClose();
                onOpenReportBug();
              }
            : undefined
        }
        onNavigateToQuests={
          onOpenQuests
            ? () => {
                onClose();
                onOpenQuests();
              }
            : undefined
        }
        onClose={() => setBadgeModalOpen(false)}
      />

      <SetStatusModal
        open={statusModalOpen}
        profile={viewer}
        serverIds={mutualServers.map((s) => s.serverId)}
        dmThreadIds={dmThreadIds}
        onClose={() => setStatusModalOpen(false)}
        onSaved={(msg) => flashNotice(msg)}
      />

      {/* Uygulamalar Modal */}
      <Modal
        open={appsModalOpen}
        onClose={() => setAppsModalOpen(false)}
        size="sm"
        title="Uygulamalar ve Bağlı Entegrasyonlar"
        footer={
          <Button variant="secondary" onClick={() => setAppsModalOpen(false)}>
            Kapat
          </Button>
        }
      >
        <div className="space-y-3">
          <Card surface="dock" padding="sm" elevation={0} className="space-y-2">
            <p className="text-xs font-semibold text-[var(--orb-text-muted)]">
              Profil Kartı Paylaşım Özeti
            </p>
            <p className="text-xs text-[var(--orb-text-primary)]">
              <strong className="font-semibold">{shownDisplayName}</strong> (@{targetUser.username}) ·{' '}
              {resolvedMutualCount} ortak sunucu
            </p>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={Copy}
              onClick={() => {
                const summaryText = `${shownDisplayName} (@${targetUser.username})${
                  shownBio ? ` — ${shownBio}` : ''
                } | https://orbitsohbet.com/kullanici/${targetUser.username}`;
                void navigator.clipboard?.writeText(summaryText);
                flashNotice('Profil kartı özeti panoya kopyalandı.');
              }}
            >
              Profil Kartı Özetini Kopyala
            </Button>
          </Card>

          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-[var(--orb-text-muted)]">
              Bağlı Uygulamalar ve Hesaplar ({targetUser.connections?.length || 0})
            </p>
            {targetUser.connections && targetUser.connections.length > 0 ? (
              <div className="rounded-[var(--orb-radius-lg)] border border-[var(--orb-border-subtle)] bg-[var(--orb-bg-dock)] divide-y divide-[var(--orb-divider)] overflow-hidden">
                {targetUser.connections.map((conn) => {
                  const href = buildConnectionHref(conn.platform, conn.handle);
                  return (
                    <div
                      key={conn.id}
                      className="px-3 py-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[var(--orb-text-primary)] truncate">
                          {conn.handle}
                        </p>
                        <p className="text-[11px] text-[var(--orb-text-muted)] uppercase">
                          {conn.platform}
                          {conn.verified ? ' · Doğrulandı' : ''}
                        </p>
                      </div>
                      {href ? (
                        <a
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-semibold text-[var(--orb-accent-text)] inline-flex items-center gap-1 hover:underline shrink-0"
                        >
                          <span>Aç</span>
                          <Icon icon={ArrowUpRight} size="xs" />
                        </a>
                      ) : (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            void navigator.clipboard?.writeText(conn.handle);
                            flashNotice(`${conn.handle} kopyalandı.`);
                          }}
                        >
                          Kopyala
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-[var(--orb-text-muted)]">
                Bu profile bağlı uygulama bulunmuyor.
              </p>
            )}
          </div>

          {displayedMutualServers.length > 0 && !isSelf && (
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-[var(--orb-text-muted)]">
                Ortak Sunucu Kısayolları
              </p>
              <div className="flex flex-wrap gap-1.5">
                {displayedMutualServers.map((srv) => (
                  <Button
                    key={srv.serverId}
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setAppsModalOpen(false);
                      onSelectMutualServer?.(srv.serverId);
                      onClose();
                    }}
                  >
                    {srv.name}
                  </Button>
                ))}
              </div>
            </div>
          )}
        </div>
      </Modal>
    </Modal>
  );
}
