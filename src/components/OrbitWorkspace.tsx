import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  Award,
  Bell,
  BellOff,
  BookOpen,
  Bot,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  Clock,
  Compass,
  Copy,
  Crown,
  Eye,
  Flame,
  Gamepad2,
  GraduationCap,
  Hash,
  Headphones,
  FolderKanban,
  Home,
  Link2,
  Loader2,
  Lock,
  LogOut,
  MapPin,
  Megaphone,
  Menu,
  MessageSquare,
  MessageSquareText,
  Mic,
  MicOff,
  Moon,
  Palette,
  Phone,
  PhoneOff,
  Pin,
  Plus,
  Radio,
  Rocket,
  Search,
  Settings,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Signal,
  Sliders,
  Sparkles,
  Star,
  Sun,
  Target,
  Trash2,
  Trophy,
  User,
  UserPlus,
  Users,
  Video,
  Volume2,
  VolumeX,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { apiFetch, ApiError, resolveMediaUrl } from '../client/api.ts';
import { useAuth } from '../client/AuthContext.tsx';
import { usePlatformUpdate } from '../client/PlatformUpdateContext.tsx';
import { useToast } from '../client/ToastContext.tsx';
import { formatIsoElapsed, formatVoiceDuration, useVoice } from '../client/VoiceContext.tsx';
import { playNotificationSound } from '../client/soundEffects.ts';
import { scheduleWorkspaceBackup, type WorkspaceRestoreResult } from '../client/workspaceSync.ts';
import { wsClient, type WsConnectionState } from '../client/wsClient.ts';
import type { ActivityTypeKey, AvatarFrameKey, BadgeKey, BannerPresetKey, OrbitBadge, ProfileEffectKey } from '../shared/badges.ts';
import type { Permission } from '../shared/permissions.ts';
import {
  extractOrbitInviteCode,
  formatOrbitInviteDisplay,
  formatOrbitInviteUrl,
  type InvitePreviewInfo,
} from '../shared/invites.ts';
import { CREATE_FLOW_TEMPLATE_IDS, SERVER_TEMPLATES, type ServerTemplateId } from '../shared/templates.ts';
import type {
  Channel,
  ChatMessage,
  DirectConversation,
  NitroTier,
  NotificationItem,
  OnboardingState,
  Role,
  ServerEmoji,
  ServerMember,
  ServerSummary,
  UserProfile,
  UserSettings,
  VoiceParticipant,
} from '../shared/types.ts';
import { AchievementsModal } from './AchievementsModal.tsx';
import { EmailVerificationBanner } from './AuthPages.tsx';
import { BadgeCatalogModal } from './BadgeCatalogModal.tsx';
import { BotBadge, NitroBadge, ServerOfficialBadgeChip } from './BotBadge.tsx';
import { BotManagementModal } from './BotManagementModal.tsx';
import { ChannelEditModal } from './ChannelEditModal.tsx';
import { CommandPaletteModal } from './CommandPaletteModal.tsx';
import { CommunityHubModal } from './CommunityHubModal.tsx';
import { ForwardMessageModal } from './ForwardMessageModal.tsx';
import { ForumView } from './ForumView.tsx';
import { DiscoverServersView, FriendsView } from './FriendsAndDiscoverView.tsx';
import { GroupDmModal } from './GroupDmModal.tsx';
import { InvitePreviewCard } from './InvitePreviewCard.tsx';
import { LeaderboardView } from './LeaderboardView.tsx';
import { MarketInventoryView } from './MarketInventoryView.tsx';
import { MessageTimeline } from './MessageTimeline.tsx';
import { NitroModal } from './NitroModal.tsx';
import { OnboardingModal } from './OnboardingModal.tsx';
import { OrbitBotProfileModal } from './OrbitBotProfileModal.tsx';
import { OrbitLogo } from './OrbitLogo.tsx';
import { OfflineIndicator } from './PWAInstallBanner.tsx';
import { SearchModal } from './SearchModal.tsx';
import { ServerMenuSheet } from './ServerMenuSheet.tsx';
import { ServerSettingsModal, type ServerSettingsTabId } from './ServerSettingsModal.tsx';
import { SettingsModal, type SettingsTabId } from './SettingsModal.tsx';
import { TasksView } from './TasksView.tsx';
import { ThreadDrawer } from './ThreadDrawer.tsx';
import { getStatusLabel, UserAvatar } from './UserAvatar.tsx';
import { UserProfileModal } from './UserProfileModal.tsx';
import { VoiceStageView } from './VoiceStageView.tsx';
import { WalletView } from './WalletView.tsx';

function formatShortRelativeTr(iso?: string | null): string {
  if (!iso) return '';
  const normalized = iso.endsWith('Z') || iso.includes('+') ? iso : `${iso.replace(' ', 'T')}Z`;
  const ts = new Date(normalized).getTime();
  if (!Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'şimdi';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} dk`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours} sa`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `${diffDays} g`;
  const diffMonths = Math.floor(diffDays / 30);
  if (diffMonths < 12) return `${diffMonths} ay`;
  const diffYears = Math.floor(diffMonths / 12);
  return `${diffYears} y`;
}

export function OrbitWorkspace({
  viewMode,
}: {
  viewMode: 'home' | 'server' | 'discover' | 'tasks' | 'wallet' | 'market' | 'leaderboard';
}) {
  const { serverId, channelId, conversationId } = useParams();
  const navigate = useNavigate();
  const { profile: me, settings, updateProfileState, updateSettingsState, logout } = useAuth();
  const { showToast } = useToast();
  const voice = useVoice();
  const { updatePending, hasUnseenRelease, setReleaseModalOpen } = usePlatformUpdate();

  const [wsState, setWsState] = useState<WsConnectionState>(wsClient.getState());
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [quickMenuOpen, setQuickMenuOpen] = useState(false);
  const [showMembersDrawer, setShowMembersDrawer] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [showPinsDrawer, setShowPinsDrawer] = useState(false);
  const [pinnedMessages, setPinnedMessages] = useState<ChatMessage[]>([]);

  // Core Data
  const [servers, setServers] = useState<ServerSummary[]>([]);
  const [conversations, setConversations] = useState<DirectConversation[]>([]);
  const [showArchivedDms, setShowArchivedDms] = useState(false);
  const [dmSearchOpen, setDmSearchOpen] = useState(false);
  const [dmSearchQuery, setDmSearchQuery] = useState('');
  const [friendsTabRequest, setFriendsTabRequest] = useState<{
    tab: 'online' | 'all' | 'pending' | 'blocked' | 'add';
    key: number;
  } | null>(null);
  const [personalInviteCode, setPersonalInviteCode] = useState<string | null>(null);
  const [inviteBusy, setInviteBusy] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);

  // Active Server Detail
  const [activeServer, setActiveServer] = useState<ServerSummary | null>(null);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [members, setMembers] = useState<ServerMember[]>([]);
  const [bans, setBans] = useState<Array<{ userId: string; reason: string; profile: { displayName: string; username: string } | null }>>([]);
  const [myPermissions, setMyPermissions] = useState<Permission[]>([]);
  const [voiceParticipants, setVoiceParticipants] = useState<Record<string, VoiceParticipant[]>>({});
  const [serverEmojis, setServerEmojis] = useState<ServerEmoji[]>([]);
  const [onboardingState, setOnboardingState] = useState<OnboardingState | null>(null);
  const onboardingShownServersRef = useRef<Record<string, boolean>>({});
  const globalLoadSeqRef = useRef(0);
  const serverLoadSeqRef = useRef(0);

  // Pro Feature Drawers & Modals
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [forwardingMessage, setForwardingMessage] = useState<ChatMessage | null>(null);
  const [groupDmModalOpen, setGroupDmModalOpen] = useState(false);
  const [managingGroupConv, setManagingGroupConv] = useState<DirectConversation | null>(null);
  const [onboardingOpen, setOnboardingOpen] = useState(false);

  // Modals
  const [createServerOpen, setCreateServerOpen] = useState(false);
  const [createServerStep, setCreateServerStep] = useState<'overview' | 'customize' | 'join_input' | 'join_preview'>('overview');
  const [newServerName, setNewServerName] = useState('');
  const [newServerDesc, setNewServerDesc] = useState('');
  const [newServerPublic, setNewServerPublic] = useState(false);
  const [newServerTemplate, setNewServerTemplate] = useState<ServerTemplateId>('blank');
  const [createServerError, setCreateServerError] = useState('');
  const [createServerBusy, setCreateServerBusy] = useState(false);
  const [inviteJoinInput, setInviteJoinInput] = useState('');
  const [inviteLookupLoading, setInviteLookupLoading] = useState(false);
  const [inviteLookupError, setInviteLookupError] = useState('');
  const [invitePreview, setInvitePreview] = useState<InvitePreviewInfo | null>(null);
  const [inviteJoinAccepting, setInviteJoinAccepting] = useState(false);

  const [quickChannelOpen, setQuickChannelOpen] = useState(false);
  const [quickChannelName, setQuickChannelName] = useState('');
  const [quickChannelTopic, setQuickChannelTopic] = useState('');
  const [quickChannelType, setQuickChannelType] = useState<'category' | 'text' | 'voice' | 'announcement' | 'forum'>('text');
  const [quickChannelParentId, setQuickChannelParentId] = useState('');
  const [quickChannelIsStage, setQuickChannelIsStage] = useState(false);
  const [quickChannelIsPrivate, setQuickChannelIsPrivate] = useState(false);
  const [quickChannelRoleIds, setQuickChannelRoleIds] = useState<string[]>([]);
  const [quickChannelError, setQuickChannelError] = useState('');

  const [mobileNotifSheetOpen, setMobileNotifSheetOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<SettingsTabId | undefined>(undefined);
  const [settingsProfileScope, setSettingsProfileScope] = useState<'global' | 'server'>('global');
  const [settingsProfileServerId, setSettingsProfileServerId] = useState<string | undefined>(undefined);
  const [serverSettingsOpen, setServerSettingsOpen] = useState(false);
  const [serverSettingsInitialTab, setServerSettingsInitialTab] = useState<ServerSettingsTabId | undefined>(undefined);
  const [searchOpen, setSearchOpen] = useState(false);
  const [badgeCatalogOpen, setBadgeCatalogOpen] = useState(false);
  const [achievementsModalOpen, setAchievementsModalOpen] = useState(false);
  const [nitroModalOpen, setNitroModalOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [profileModalUserId, setProfileModalUserId] = useState<string | null>(null);
  const [botProfileModalOpen, setBotProfileModalOpen] = useState(false);
  const [botPanelServerId, setBotPanelServerId] = useState<string | null>(null);
  const [communityHubOpen, setCommunityHubOpen] = useState(false);
  const [communityHubInitialTab, setCommunityHubInitialTab] = useState<'leaderboard' | 'events' | 'moments'>('leaderboard');
  const [communityHubOpenCreateEvent, setCommunityHubOpenCreateEvent] = useState(false);
  const [channelContextMenu, setChannelContextMenu] = useState<{ channel: Channel; x: number; y: number } | null>(null);
  const [editingChannel, setEditingChannel] = useState<Channel | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressStartRef = useRef<{ x: number; y: number } | null>(null);
  const suppressChannelClickRef = useRef(false);
  const serverLongPressTimerRef = useRef<number | null>(null);
  const serverLongPressStartRef = useRef<{ x: number; y: number } | null>(null);
  const suppressServerClickRef = useRef(false);
  const memberLongPressTimerRef = useRef<number | null>(null);
  const memberLongPressStartRef = useRef<{ x: number; y: number } | null>(null);
  const suppressMemberClickRef = useRef(false);
  const [openMemberMenuId, setOpenMemberMenuId] = useState<string | null>(null);
  const [serverSheetTarget, setServerSheetTarget] = useState<ServerSummary | null>(null);
  const [pendingSheetAction, setPendingSheetAction] = useState<{
    serverId: string;
    action: 'settings' | 'create_channel' | 'create_category' | 'create_event' | 'nitro_boost';
  } | null>(null);
  const [collapsedCategories, setCollapsedCategories] = useState<Record<string, boolean>>({});
  const [favoritesDrawerOpen, setFavoritesDrawerOpen] = useState(false);

  // Direct 1-to-1 Call state
  const [activeDmCall, setActiveDmCall] = useState<{
    conversationId: string;
    peerName: string;
    participants: VoiceParticipant[];
    withVideo: boolean;
  } | null>(null);
  const [incomingCall, setIncomingCall] = useState<{
    conversationId: string;
    fromUserId: string;
    fromName: string;
    withVideo: boolean;
  } | null>(null);

  useEffect(() => {
    return wsClient.onStateChange(setWsState);
  }, []);

  // Global Ctrl+K / Cmd+K Command Palette shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const activeServerIdRef = useRef<string | undefined>(serverId);
  const activeChannelIdRef = useRef<string | undefined>(channelId);
  const activeConversationIdRef = useRef<string | undefined>(conversationId);
  activeServerIdRef.current = serverId;
  activeChannelIdRef.current = channelId;
  activeConversationIdRef.current = conversationId;

  const markTargetReadLocally = useCallback((kind: 'channel' | 'dm', id: string, srvId?: string) => {
    if (kind === 'channel') {
      const targetServerId = srvId || activeServerIdRef.current;
      let removedUnread = 0;
      setChannels((prev) =>
        prev.map((c) => {
          if (c.id === id && c.unreadCount) {
            removedUnread = c.unreadCount;
            return { ...c, unreadCount: 0 };
          }
          return c;
        })
      );
      if (targetServerId && removedUnread > 0) {
        setServers((prev) =>
          prev.map((s) =>
            s.id === targetServerId ? { ...s, unreadCount: Math.max(0, (s.unreadCount || 0) - removedUnread) } : s
          )
        );
      }
      if (targetServerId) {
        const link = `/channels/${targetServerId}/${id}`;
        setNotifications((prev) => prev.map((n) => (n.link === link && !n.isRead ? { ...n, isRead: true } : n)));
      }
    } else {
      setConversations((prev) =>
        prev.map((c) => (c.id === id && c.unreadCount ? { ...c, unreadCount: 0 } : c))
      );
      const link = `/channels/@me/${id}`;
      setNotifications((prev) => prev.map((n) => (n.link === link && !n.isRead ? { ...n, isRead: true } : n)));
    }
  }, []);

  const loadGlobalData = useCallback(async () => {
    const reqSeq = ++globalLoadSeqRef.current;
    try {
      const [srvRes, dmRes, notifRes] = await Promise.all([
        apiFetch<{ servers: ServerSummary[] }>('/servers'),
        apiFetch<{ conversations: DirectConversation[] }>(`/dm/conversations?archived=${showArchivedDms ? '1' : '0'}`),
        apiFetch<{ notifications: NotificationItem[] }>('/notifications'),
      ]);
      if (reqSeq !== globalLoadSeqRef.current) return;
      const isVisible = typeof document === 'undefined' || document.visibilityState === 'visible';
      const curConvId = activeConversationIdRef.current;
      const curSrvId = activeServerIdRef.current;
      const curChId = activeChannelIdRef.current;
      const activeLink = curConvId
        ? `/channels/@me/${curConvId}`
        : curSrvId && curChId
        ? `/channels/${curSrvId}/${curChId}`
        : null;

      setServers(srvRes.servers);
      setConversations(
        isVisible && curConvId
          ? dmRes.conversations.map((c) => (c.id === curConvId ? { ...c, unreadCount: 0 } : c))
          : dmRes.conversations
      );
      setNotifications(
        isVisible && activeLink
          ? notifRes.notifications.map((n) => (n.link === activeLink && !n.isRead ? { ...n, isRead: true } : n))
          : notifRes.notifications
      );
    } catch {
      // Preserve existing servers & conversations on transient failures; 401 handled by AuthContext
    }
  }, [showArchivedDms]);

  useEffect(() => {
    void loadGlobalData();
  }, [loadGlobalData]);

  useEffect(() => {
    const onWorkspaceRestored = (ev: Event) => {
      const detail = (ev as CustomEvent<WorkspaceRestoreResult>).detail;
      void loadGlobalData();
      const restored = detail?.restored;
      if (!restored) return;
      const parts: string[] = [];
      if (restored.serversCreated > 0) parts.push(`${restored.serversCreated} sunucu`);
      if ((restored.membersRestored || 0) > 0) parts.push(`${restored.membersRestored} üye`);
      if ((restored.joinedServersRestored || 0) > 0) parts.push(`${restored.joinedServersRestored} katılınan sunucu`);
      if (restored.settingsRestored || restored.profileRestored) parts.push('ayar ve profil tercihleriniz');
      if (parts.length > 0) {
        showToast(`Bulut yedeğinden ${parts.join(', ')} otomatik geri yüklendi.`, 'success');
      }
    };
    window.addEventListener('orbit:workspace-restored', onWorkspaceRestored);
    return () => window.removeEventListener('orbit:workspace-restored', onWorkspaceRestored);
  }, [loadGlobalData, showToast]);

  // Verify Stripe Nitro Checkout return query (?nitro=success&session_id=... or ?nitro=cancelled)
  useEffect(() => {
    if (!me?.userId) return;
    const params = new URLSearchParams(window.location.search);
    const nitroParam = params.get('nitro');
    const sessionId = params.get('session_id');
    if (!nitroParam) return;

    const cleanUrl = `${window.location.pathname}${window.location.hash}`;
    window.history.replaceState({}, '', cleanUrl);

    if (nitroParam === 'cancelled') {
      showToast('Orbit Nova ödeme işlemi iptal edildi.', 'info');
      return;
    }

    if (nitroParam === 'success' && sessionId) {
      apiFetch<{ ok: boolean; profile: UserProfile }>('/nitro/verify-session', {
        method: 'POST',
        body: JSON.stringify({ sessionId }),
      })
        .then((res) => {
          if (res.profile) {
            updateProfileState(res.profile);
          }
          showToast('Orbit Nova aboneliğiniz aktifleştirildi!', 'success');
        })
        .catch((err) => {
          showToast(
            err instanceof ApiError ? err.message : 'Orbit Nova ödeme doğrulaması tamamlanamadı.',
            'error'
          );
        });
    }
  }, [me?.userId, showToast, updateProfileState]);

  const loadServerDetail = useCallback(
    async (sid: string) => {
      const reqSeq = ++serverLoadSeqRef.current;
      try {
        const [res, emojiRes, onbRes] = await Promise.all([
          apiFetch<{
            server: ServerSummary;
            channels: Channel[];
            roles: Role[];
            members: ServerMember[];
            bans: typeof bans;
            myPermissions: Permission[];
            voiceParticipantsByChannel: Record<string, VoiceParticipant[]>;
          }>(`/servers/${sid}`),
          apiFetch<{ emojis: ServerEmoji[] }>(`/servers/${sid}/emojis`).catch(() => ({ emojis: [] })),
          apiFetch<{ onboarding: OnboardingState }>(`/servers/${sid}/onboarding`).catch(() => ({ onboarding: null })),
        ]);
        if (reqSeq !== serverLoadSeqRef.current || activeServerIdRef.current !== sid) {
          return;
        }
        const curChId = activeChannelIdRef.current;
        const isVisible = typeof document === 'undefined' || document.visibilityState === 'visible';
        const nextChannels =
          isVisible && curChId
            ? res.channels.map((ch) => (ch.id === curChId ? { ...ch, unreadCount: 0 } : ch))
            : res.channels;
        const recomputedUnread = nextChannels.reduce((acc, ch) => acc + (ch.unreadCount || 0), 0);

        const nextServer = { ...res.server, unreadCount: recomputedUnread };
        setActiveServer(nextServer);
        setServers((prev) =>
          prev.some((s) => s.id === sid)
            ? prev.map((s) => (s.id === sid ? { ...s, ...nextServer } : s))
            : [...prev, nextServer]
        );
        setChannels(nextChannels);
        setRoles(res.roles);
        setMembers(res.members);
        setBans(res.bans);
        setMyPermissions(res.myPermissions);
        setVoiceParticipants(res.voiceParticipantsByChannel || {});
        setServerEmojis(emojiRes.emojis);
        setOnboardingState(onbRes.onboarding);

        if (onbRes.onboarding?.enabled && !onbRes.onboarding.accepted && !onboardingShownServersRef.current[sid]) {
          onboardingShownServersRef.current[sid] = true;
          setOnboardingOpen(true);
        }

        if (!curChId) {
          const first = res.channels.find((c) => c.type !== 'category');
          if (first) {
            navigate(`/channels/${sid}/${first.id}`, { replace: true });
          }
        }
      } catch (err) {
        if (reqSeq !== serverLoadSeqRef.current) return;
        const isMissingOrForbidden = err instanceof ApiError && (err.status === 403 || err.status === 404);
        showToast(
          err instanceof ApiError
            ? err.message
            : 'Sunucu verileri geçici olarak yüklenemedi. Bağlantı sağlandığında yenilenecek.',
          'error'
        );
        if (isMissingOrForbidden) {
          navigate('/channels/@me');
        }
      }
    },
    [navigate, showToast]
  );

  useEffect(() => {
    return wsClient.onReconnect(() => {
      void loadGlobalData();
      if (viewMode === 'server' && serverId) {
        void loadServerDetail(serverId);
      }
    });
  }, [loadGlobalData, loadServerDetail, serverId, viewMode]);

  useEffect(() => {
    if (viewMode === 'server' && serverId) {
      wsClient.subscribe(`server:${serverId}`);
      void loadServerDetail(serverId);
      return () => wsClient.unsubscribe(`server:${serverId}`);
    } else {
      setActiveServer(null);
      setChannels([]);
      setMembers([]);
      setServerEmojis([]);
      setOnboardingState(null);
      setActiveThreadId(null);
    }
  }, [viewMode, serverId, loadServerDetail]);

  // Clear unread indicator & close thread drawer when switching channels or conversations
  useEffect(() => {
    setActiveThreadId(null);
    if (channelId) {
      markTargetReadLocally('channel', channelId, serverId);
    }
    if (conversationId) {
      markTargetReadLocally('dm', conversationId);
    }
  }, [channelId, conversationId, serverId, markTargetReadLocally]);

  // Listen to real-time global & server events
  useEffect(() => {
    const soundAllowed = Boolean(settings?.soundEnabled !== false && !settings?.dndMode);
    return wsClient.onEvent((ev) => {
      const p = ev.payload;
      if (ev.type === 'notification:new') {
        const item = p as unknown as NotificationItem;
        const activeLink = conversationId
          ? `/channels/@me/${conversationId}`
          : serverId && channelId
          ? `/channels/${serverId}/${channelId}`
          : null;
        const viewingTarget =
          Boolean(activeLink && item.link === activeLink) &&
          (typeof document === 'undefined' || document.visibilityState === 'visible');
        if (viewingTarget) {
          setNotifications((prev) => [{ ...item, isRead: true }, ...prev]);
          void apiFetch(`/notifications/${item.id}/read`, { method: 'POST' }).catch(() => {});
        } else {
          setNotifications((prev) => [item, ...prev]);
          showToast(`${item.title}: ${item.body}`, 'info');
          playNotificationSound(soundAllowed);
        }
      } else if (ev.type === 'dm:conversation_updated') {
        void loadGlobalData();
      } else if (ev.type === 'presence:update') {
        const uid = String(p.userId);
        const patch: Partial<UserProfile> = {
          status: p.status as UserProfile['status'],
          isOnline: Boolean(p.isOnline),
          ...(p.customStatus !== undefined ? { customStatus: String(p.customStatus || '') } : {}),
          ...(p.displayName !== undefined ? { displayName: String(p.displayName) } : {}),
          ...(p.discriminator !== undefined ? { discriminator: String(p.discriminator) } : {}),
          ...(p.avatarUrl !== undefined ? { avatarUrl: (p.avatarUrl as string | null) ?? null } : {}),
          ...(p.bannerUrl !== undefined ? { bannerUrl: (p.bannerUrl as string | null) ?? null } : {}),
          ...(p.bannerPreset !== undefined ? { bannerPreset: p.bannerPreset as BannerPresetKey } : {}),
          ...(p.bannerColor !== undefined ? { bannerColor: String(p.bannerColor) } : {}),
          ...(p.avatarFrame !== undefined ? { avatarFrame: p.avatarFrame as AvatarFrameKey } : {}),
          ...(p.profileEffect !== undefined ? { profileEffect: p.profileEffect as ProfileEffectKey } : {}),
          ...(p.nitroTier !== undefined ? { nitroTier: p.nitroTier as NitroTier } : {}),
          ...(p.activityType !== undefined ? { activityType: p.activityType as ActivityTypeKey } : {}),
          ...(p.activityText !== undefined ? { activityText: String(p.activityText || '') } : {}),
          ...(p.featuredBadge !== undefined ? { featuredBadge: (p.featuredBadge as BadgeKey | null) ?? null } : {}),
          ...(p.listening !== undefined ? { listening: (p.listening as UserProfile['listening']) ?? null } : {}),
          ...(Array.isArray(p.badges) ? { badges: p.badges as OrbitBadge[] } : {}),
        };
        setMembers((prev) =>
          prev.map((m) => (m.userId === uid ? { ...m, profile: { ...m.profile, ...patch } } : m))
        );
        setConversations((prev) =>
          prev.map((c) => ({
            ...c,
            members: c.members.map((m) => (m.userId === uid ? { ...m, ...patch } : m)),
          }))
        );
        if (me && uid === me.userId) {
          updateProfileState({ ...me, ...patch });
        }
      } else if (ev.type === 'server:updated' || ev.type === 'channel:updated' || ev.type === 'member:updated') {
        if (serverId && p.serverId === serverId) {
          void loadServerDetail(serverId);
        }
        void loadGlobalData();
      } else if (ev.type === 'server:kicked' || ev.type === 'server:deleted') {
        if (serverId && p.serverId === serverId) {
          navigate('/channels/@me');
        }
        void loadGlobalData();
      } else if (ev.type === 'message:new') {
        const msg = p.message as ChatMessage | undefined;
        const targetChId = String(p.channelId || '');
        const targetSrvId = String(p.serverId || '');
        if (msg && msg.authorId !== me?.userId && targetChId !== channelId) {
          setChannels((prev) =>
            prev.map((c) => (c.id === targetChId ? { ...c, unreadCount: (c.unreadCount || 0) + 1 } : c))
          );
          if (targetSrvId && targetSrvId !== serverId) {
            setServers((prev) =>
              prev.map((s) => (s.id === targetSrvId ? { ...s, unreadCount: (s.unreadCount || 0) + 1 } : s))
            );
          }
        }
      } else if (ev.type === 'dm:new') {
        const msg = p.message as ChatMessage | undefined;
        const targetConvId = String(p.conversationId || '');
        if (msg && msg.authorId !== me?.userId && targetConvId !== conversationId) {
          setConversations((prev) =>
            prev.map((c) =>
              c.id === targetConvId
                ? {
                    ...c,
                    unreadCount: (c.unreadCount || 0) + 1,
                    lastMessage: {
                      content: msg.content || 'Ek paylaşıldı',
                      authorName: msg.author.displayName,
                      createdAt: msg.createdAt,
                    },
                  }
                : c
            )
          );
          playNotificationSound(soundAllowed);
        }
      } else if (ev.type === 'voice:participants') {
        const chId = String(p.channelId);
        const list = p.participants as VoiceParticipant[];
        setVoiceParticipants((prev) => ({ ...prev, [chId]: list }));
        const srvId = p.serverId ? String(p.serverId) : null;
        const srvVoiceCnt = typeof p.serverVoiceCount === 'number' ? p.serverVoiceCount : null;
        if (srvId && srvVoiceCnt !== null) {
          setServers((prev) =>
            prev.map((s) => (s.id === srvId ? { ...s, activeVoiceCount: srvVoiceCnt } : s))
          );
        }
      } else if (ev.type === 'call:invite') {
        const from = p.fromProfile as ServerMember['profile'];
        playNotificationSound(soundAllowed);
        setIncomingCall({
          conversationId: String(p.conversationId),
          fromUserId: String(p.fromUserId),
          fromName: from?.displayName || 'Kullanıcı',
          withVideo: Boolean(p.withVideo),
        });
      } else if (ev.type === 'call:end' || ev.type === 'call:reject') {
        setIncomingCall(null);
        setActiveDmCall((prev) => (prev?.conversationId === p.conversationId ? null : prev));
        if (ev.type === 'call:reject') showToast('Arama reddedildi.', 'info');
      } else if (ev.type === 'economy:updated' && me) {
        if (p.orbBalance !== undefined) {
          updateProfileState({ ...me, orbBalance: Number(p.orbBalance) });
        }
      }
    });
  }, [
    serverId,
    channelId,
    conversationId,
    me,
    settings?.soundEnabled,
    settings?.dndMode,
    updateProfileState,
    loadGlobalData,
    loadServerDetail,
    navigate,
    showToast,
  ]);

  const roleById = useMemo(() => {
    const map = new Map<string, Role>();
    for (const r of roles) map.set(r.id, r);
    return map;
  }, [roles]);

  const memberRoleColorMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const m of members) {
      const assigned = m.roleIds
        .map((rid) => roleById.get(rid))
        .filter((r): r is Role => Boolean(r && !r.isDefault))
        .sort((a, b) => b.position - a.position);
      const colored = assigned.find((r) => r.color && r.color !== '#64748B');
      if (colored) {
        map[m.userId] = colored.color;
      }
    }
    return map;
  }, [members, roleById]);

  const groupedMemberSections = useMemo(() => {
    const onlineRoleGroups = new Map<
      string,
      { id: string; title: string; icon?: string; color?: string; position: number; members: ServerMember[] }
    >();
    const onlineNoRole: ServerMember[] = [];
    const offlineMembers: ServerMember[] = [];

    for (const m of members) {
      if (m.profile.status === 'offline') {
        offlineMembers.push(m);
        continue;
      }
      const hoistedRole = m.roleIds
        .map((rid) => roleById.get(rid))
        .filter((r): r is Role => Boolean(r && !r.isDefault && r.hoist))
        .sort((a, b) => b.position - a.position)[0];

      if (hoistedRole) {
        const existing = onlineRoleGroups.get(hoistedRole.id);
        if (existing) {
          existing.members.push(m);
        } else {
          onlineRoleGroups.set(hoistedRole.id, {
            id: hoistedRole.id,
            title: hoistedRole.name,
            icon: hoistedRole.icon || undefined,
            color: hoistedRole.color,
            position: hoistedRole.position,
            members: [m],
          });
        }
      } else {
        onlineNoRole.push(m);
      }
    }

    const sections = Array.from(onlineRoleGroups.values()).sort((a, b) => b.position - a.position);
    if (onlineNoRole.length > 0) {
      sections.push({ id: '__online', title: 'Çevrimiçi', position: 0, members: onlineNoRole });
    }
    if (offlineMembers.length > 0) {
      sections.push({ id: '__offline', title: 'Çevrimdışı', position: -1, members: offlineMembers });
    }
    return sections;
  }, [members, roleById]);

  const handleToggleTheme = async () => {
    if (!settings) return;
    const nextTheme = settings.theme === 'light' ? 'dark' : 'light';
    try {
      const res = await apiFetch<{ settings: UserSettings }>('/users/me/settings', {
        method: 'PATCH',
        body: JSON.stringify({ theme: nextTheme }),
      });
      updateSettingsState(res.settings);
      showToast(nextTheme === 'light' ? 'Açık tema aktif edildi.' : 'Koyu tema aktif edildi.', 'success');
    } catch {
      showToast('Tema değiştirilemedi.', 'error');
    }
  };

  const openCreateServerModal = () => {
    setCreateServerStep('overview');
    setCreateServerError('');
    setNewServerName('');
    setNewServerDesc('');
    setNewServerPublic(false);
    setNewServerTemplate('blank');
    setInviteJoinInput('');
    setInviteLookupError('');
    setInvitePreview(null);
    setCreateServerOpen(true);
  };

  const closeCreateServerModal = () => {
    setCreateServerOpen(false);
    setCreateServerStep('overview');
    setCreateServerError('');
    setInviteLookupError('');
    setInvitePreview(null);
  };

  const handleSelectCreateTemplate = (templateId: ServerTemplateId) => {
    const tpl = SERVER_TEMPLATES[templateId];
    setNewServerTemplate(templateId);
    setCreateServerError('');
    if (templateId === 'blank') {
      setNewServerName('');
      setNewServerDesc('');
    } else {
      const ownerPrefix = me?.displayName?.trim();
      setNewServerName(ownerPrefix ? `${ownerPrefix} · ${tpl.title}`.slice(0, 50) : tpl.suggestedName);
      setNewServerDesc(tpl.description);
    }
    setCreateServerStep('customize');
  };

  const handleCreateServer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (createServerBusy) return;
    if (newServerName.trim().length < 2) {
      setCreateServerError('Sunucu adı en az 2 karakter olmalıdır.');
      return;
    }
    setCreateServerError('');
    setCreateServerBusy(true);
    try {
      const res = await apiFetch<{ server: ServerSummary; defaultChannelId: string }>('/servers', {
        method: 'POST',
        body: JSON.stringify({
          name: newServerName.trim(),
          description: newServerDesc,
          isDiscoverable: newServerPublic,
          template: newServerTemplate,
        }),
      });
      closeCreateServerModal();
      setNewServerName('');
      setNewServerDesc('');
      setNewServerTemplate('blank');
      setServers((prev) => (prev.some((s) => s.id === res.server.id) ? prev : [...prev, res.server]));
      showToast(`${res.server.name} sunucusu oluşturuldu.`, 'success');
      void loadGlobalData();
      scheduleWorkspaceBackup(450);
      navigate(`/channels/${res.server.id}/${res.defaultChannelId}`);
      setMobileNavOpen(false);
    } catch (err) {
      setCreateServerError(err instanceof ApiError ? err.message : 'Sunucu oluşturulamadı.');
    } finally {
      setCreateServerBusy(false);
    }
  };

  const handleLookupInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inviteLookupLoading) return;
    const extracted = extractOrbitInviteCode(inviteJoinInput);
    if (!extracted) {
      setInviteLookupError('Lütfen geçerli bir Orbit davet bağlantısı veya davet kodu girin.');
      return;
    }
    setInviteLookupError('');
    setInviteLookupLoading(true);
    try {
      const res = await apiFetch<{ invite: InvitePreviewInfo }>(`/invites/${encodeURIComponent(extracted)}`);
      setInvitePreview(res.invite);
      setCreateServerStep('join_preview');
    } catch (err) {
      setInviteLookupError(
        err instanceof ApiError
          ? err.message
          : 'Davet bağlantısı geçersiz veya süresi dolmuş. Lütfen kontrol edip tekrar deneyin.'
      );
    } finally {
      setInviteLookupLoading(false);
    }
  };

  const handleAcceptInvitePreview = async () => {
    if (!invitePreview || inviteJoinAccepting) return;
    setInviteJoinAccepting(true);
    try {
      const res = await apiFetch<{ server: ServerSummary; defaultChannelId?: string | null }>(
        `/invites/${encodeURIComponent(invitePreview.code)}/join`,
        { method: 'POST' }
      );
      setServers((prev) => (prev.some((s) => s.id === res.server.id) ? prev : [...prev, res.server]));
      closeCreateServerModal();
      showToast(`${res.server.name} sunucusuna katıldınız.`, 'success');
      void loadGlobalData();
      scheduleWorkspaceBackup(450);
      navigate(
        res.defaultChannelId
          ? `/channels/${res.server.id}/${res.defaultChannelId}`
          : `/channels/${res.server.id}`
      );
      setMobileNavOpen(false);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Sunucuya katılınamadı.';
      showToast(msg, 'error');
      setInviteLookupError(msg);
      setCreateServerStep('join_input');
    } finally {
      setInviteJoinAccepting(false);
    }
  };

  const handleQuickCreateChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeServer) return;
    if (quickChannelName.trim().length < 2) {
      setQuickChannelError('Kanal veya kategori adı en az 2 karakter olmalıdır.');
      return;
    }
    setQuickChannelError('');
    try {
      const res = await apiFetch<{ channelId: string }>(`/servers/${activeServer.id}/channels`, {
        method: 'POST',
        body: JSON.stringify({
          name: quickChannelName.trim(),
          topic: quickChannelTopic.trim(),
          type: quickChannelType,
          parentId: quickChannelType === 'category' ? null : quickChannelParentId || null,
          isStage: quickChannelType === 'voice' ? quickChannelIsStage : false,
          isPrivate: quickChannelType === 'category' ? false : quickChannelIsPrivate,
          allowedRoleIds:
            quickChannelType === 'category' || !quickChannelIsPrivate ? [] : quickChannelRoleIds,
        }),
      });
      setQuickChannelOpen(false);
      setQuickChannelName('');
      setQuickChannelTopic('');
      setQuickChannelParentId('');
      setQuickChannelIsStage(false);
      setQuickChannelIsPrivate(false);
      setQuickChannelRoleIds([]);
      showToast(quickChannelType === 'category' ? 'Kategori oluşturuldu.' : 'Kanal oluşturuldu.', 'success');
      await loadServerDetail(activeServer.id);
      scheduleWorkspaceBackup(450);
      if (quickChannelType !== 'category') {
        navigate(`/channels/${activeServer.id}/${res.channelId}`);
        setMobileNavOpen(false);
      }
    } catch (err) {
      setQuickChannelError(err instanceof ApiError ? err.message : 'Kanal oluşturulamadı.');
    }
  };

  const handleCopyInvite = async () => {
    if (!activeServer) return;
    try {
      const res = await apiFetch<{ invite: { code: string } }>(`/servers/${activeServer.id}/invites`, {
        method: 'POST',
        body: JSON.stringify({ expiresInHours: 168 }),
      });
      const url = formatOrbitInviteUrl(res.invite.code);
      await navigator.clipboard?.writeText(url);
      showToast(`Davet bağlantısı kopyalandı: ${formatOrbitInviteDisplay(res.invite.code)}`, 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Davet bağlantısı oluşturulamadı.', 'error');
    }
  };

  const getPersonalInviteUrl = async (): Promise<string> => {
    if (personalInviteCode) {
      return `${window.location.origin}/register?ref=${personalInviteCode}`;
    }
    try {
      const statsRes = await apiFetch<{ personalInvites?: Array<{ code: string }> }>('/invites/stats');
      const existingCode = statsRes.personalInvites?.[0]?.code;
      if (existingCode) {
        setPersonalInviteCode(existingCode);
        return `${window.location.origin}/register?ref=${existingCode}`;
      }
      const createdRes = await apiFetch<{ invite: { code: string } }>('/invites/personal', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      if (createdRes.invite?.code) {
        setPersonalInviteCode(createdRes.invite.code);
        return `${window.location.origin}/register?ref=${createdRes.invite.code}`;
      }
    } catch {
      // Fallback to username referral URL
    }
    return `${window.location.origin}/register?ref=${encodeURIComponent(me?.username || 'orbit')}`;
  };

  const handleCopyPersonalInvite = async () => {
    if (inviteBusy) return;
    setInviteBusy(true);
    try {
      const url = await getPersonalInviteUrl();
      await navigator.clipboard?.writeText(url);
      showToast('Davet bağlantısı kopyalandı.', 'success');
    } catch {
      showToast('Davet bağlantısı kopyalanamadı.', 'error');
    } finally {
      setInviteBusy(false);
    }
  };

  const handleSharePersonalInvite = async () => {
    if (inviteBusy) return;
    setInviteBusy(true);
    try {
      const url = await getPersonalInviteUrl();
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        try {
          await navigator.share({
            title: 'Orbit Sohbete Katıl',
            text: 'Orbit üzerinde benimle sohbete katıl!',
            url,
          });
          return;
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') {
            return;
          }
        }
      }
      await navigator.clipboard?.writeText(url);
      showToast('Davet bağlantısı panoya kopyalandı.', 'success');
    } catch {
      showToast('Davet paylaşılamadı.', 'error');
    } finally {
      setInviteBusy(false);
    }
  };

  const activeChannel = channels.find((c) => c.id === channelId) || null;
  const activeConversation = conversations.find((c) => c.id === conversationId) || null;

  useEffect(() => {
    if (showPinsDrawer && activeChannel && (activeChannel.type === 'text' || activeChannel.type === 'announcement')) {
      apiFetch<{ messages: ChatMessage[] }>(`/channels/${activeChannel.id}/pins`)
        .then((res) => setPinnedMessages(res.messages))
        .catch(() => setPinnedMessages([]));
    }
  }, [showPinsDrawer, activeChannel]);

  const startDmCall = (withVideo: boolean) => {
    if (!activeConversation || !me) return;
    const peer = activeConversation.members.find((m) => m.userId !== me.userId);
    if (!peer) return;
    wsClient.send('call:invite', {
      conversationId: activeConversation.id,
      targetUserId: peer.userId,
      withVideo,
    });
    setActiveDmCall({
      conversationId: activeConversation.id,
      peerName: peer.displayName,
      withVideo,
      participants: [
        {
          userId: me.userId,
          channelId: activeConversation.id,
          profile: me,
          muted: false,
          deafened: false,
          serverMuted: false,
          videoEnabled: withVideo,
          screenSharing: false,
          speaking: false,
        },
        {
          userId: peer.userId,
          channelId: activeConversation.id,
          profile: peer,
          muted: false,
          deafened: false,
          serverMuted: false,
          videoEnabled: withVideo,
          screenSharing: false,
          speaking: false,
        },
      ],
    });
  };

  const unreadNotifCount = notifications.filter((n) => !n.isRead).length;

  const isOwner = Boolean(activeServer && me?.userId === activeServer.ownerId);
  const canManageChannels = Boolean(isOwner || myPermissions.includes('MANAGE_CHANNELS'));
  const canCreateInvites = Boolean(isOwner || myPermissions.includes('CREATE_INVITES'));
  const canSend =
    isOwner ||
    (activeChannel?.type === 'announcement'
      ? myPermissions.includes('SEND_ANNOUNCEMENTS') && myPermissions.includes('SEND_MESSAGES')
      : myPermissions.includes('SEND_MESSAGES'));
  const canAttachFiles = Boolean(isOwner || myPermissions.includes('ATTACH_FILES'));
  const canPin = Boolean(isOwner || myPermissions.includes('PIN_MESSAGES'));
  const canDeleteOthers = Boolean(isOwner || myPermissions.includes('DELETE_MESSAGES'));
  const canEditOthers = Boolean(isOwner || myPermissions.includes('EDIT_MESSAGES'));

  // Group channels by pinned / favorite / category while honoring per-server toggles
  const showAllChannelsPref = activeServer?.memberPrefs?.showAllChannels !== false;
  const hideMutedChannelsPref = Boolean(activeServer?.memberPrefs?.hideMutedChannels);
  const isChannelVisibleInSidebar = (c: Channel) => {
    if (c.type === 'category') return false;
    if (hideMutedChannelsPref && c.isMuted && c.id !== channelId) return false;
    if (
      !showAllChannelsPref &&
      c.id !== channelId &&
      !c.isPinned &&
      !c.isFavorite &&
      (c.unreadCount || 0) === 0 &&
      (voiceParticipants[c.id]?.length || 0) === 0
    ) {
      return false;
    }
    return true;
  };
  const showFavoritesPref = settings?.showFavoritesServer !== false;
  const categories = channels.filter((c) => c.type === 'category');
  const pinnedChannels = channels.filter((c) => Boolean(c.isPinned) && isChannelVisibleInSidebar(c));
  const favoriteChannels = showFavoritesPref
    ? channels.filter((c) => Boolean(c.isFavorite) && !c.isPinned && isChannelVisibleInSidebar(c))
    : [];
  const uncategorized = channels.filter(
    (c) => !c.parentId && !c.isPinned && !(showFavoritesPref && c.isFavorite) && isChannelVisibleInSidebar(c)
  );

  const handleToggleChannelPref = async (ch: Channel, field: 'isFavorite' | 'isPinned' | 'isMuted') => {
    const nextVal = !ch[field];
    setChannelContextMenu(null);
    setChannels((prev) => prev.map((item) => (item.id === ch.id ? { ...item, [field]: nextVal } : item)));
    try {
      await apiFetch(`/channels/${ch.id}/preferences`, {
        method: 'PATCH',
        body: JSON.stringify({ [field]: nextVal }),
      });
      if (field === 'isFavorite') {
        showToast(nextVal ? `#${ch.name} favorilere eklendi.` : `#${ch.name} favorilerden çıkarıldı.`, 'info');
      } else if (field === 'isPinned') {
        showToast(nextVal ? `#${ch.name} üste sabitlendi.` : `#${ch.name} sabitlemesi kaldırıldı.`, 'info');
      } else {
        showToast(nextVal ? `#${ch.name} susturuldu.` : `#${ch.name} bildirimleri açıldı.`, 'info');
      }
    } catch (err) {
      setChannels((prev) => prev.map((item) => (item.id === ch.id ? { ...item, [field]: !nextVal } : item)));
      showToast(err instanceof ApiError ? err.message : 'Kanal tercihi güncellenemedi.', 'error');
    }
  };

  const handleCopyChannelLink = async (ch: Channel) => {
    setChannelContextMenu(null);
    const url = `${window.location.origin}/channels/${ch.serverId}/${ch.id}`;
    try {
      await navigator.clipboard?.writeText(url);
      showToast('Kanal bağlantısı kopyalandı.', 'success');
    } catch {
      showToast('Bağlantı panoya kopyalanamadı.', 'error');
    }
  };

  const handleToggleChannelRead = async (ch: Channel) => {
    const isUnread = (ch.unreadCount || 0) > 0;
    setChannelContextMenu(null);
    try {
      if (isUnread) {
        await apiFetch(`/channels/${ch.id}/read`, { method: 'POST' });
        markTargetReadLocally('channel', ch.id, ch.serverId);
        showToast(`#${ch.name} okundu olarak işaretlendi.`, 'info');
      } else {
        const res = await apiFetch<{ unreadCount: number }>(`/channels/${ch.id}/unread`, { method: 'POST' });
        const nextUnread = res.unreadCount || 1;
        setChannels((prev) =>
          prev.map((item) => (item.id === ch.id ? { ...item, unreadCount: nextUnread } : item))
        );
        setServers((prev) =>
          prev.map((s) => (s.id === ch.serverId ? { ...s, unreadCount: (s.unreadCount || 0) + nextUnread } : s))
        );
        showToast(`#${ch.name} okunmadı olarak işaretlendi.`, 'info');
      }
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Okunma durumu güncellenemedi.', 'error');
    }
  };

  const handleDuplicateChannel = async (ch: Channel) => {
    setChannelContextMenu(null);
    try {
      const res = await apiFetch<{ channelId: string }>(`/channels/${ch.id}/duplicate`, { method: 'POST' });
      showToast(`#${ch.name} kanalı çoğaltıldı.`, 'success');
      if (activeServer) {
        await loadServerDetail(activeServer.id);
        scheduleWorkspaceBackup(450);
        navigate(`/channels/${activeServer.id}/${res.channelId}`);
      }
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Kanal çoğaltılamadı.', 'error');
    }
  };

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressStartRef.current = null;
  };

  const clearServerLongPressTimer = () => {
    if (serverLongPressTimerRef.current !== null) {
      window.clearTimeout(serverLongPressTimerRef.current);
      serverLongPressTimerRef.current = null;
    }
    serverLongPressStartRef.current = null;
  };

  useEffect(() => {
    if (!pendingSheetAction || !activeServer || activeServer.id !== pendingSheetAction.serverId) return;
    const { action } = pendingSheetAction;
    setPendingSheetAction(null);
    if (action === 'settings') {
      setServerSettingsInitialTab(undefined);
      setServerSettingsOpen(true);
    } else if (action === 'create_channel' || action === 'create_category') {
      setQuickChannelError('');
      setQuickChannelParentId('');
      setQuickChannelType(action === 'create_category' ? 'category' : 'text');
      setQuickChannelIsStage(false);
      setQuickChannelIsPrivate(false);
      setQuickChannelRoleIds([]);
      setQuickChannelOpen(true);
    } else if (action === 'create_event') {
      setCommunityHubInitialTab('events');
      setCommunityHubOpenCreateEvent(true);
      setCommunityHubOpen(true);
    } else if (action === 'nitro_boost') {
      setNitroModalOpen(true);
    }
  }, [activeServer, pendingSheetAction]);

  const triggerServerSheetAction = (
    targetSrv: ServerSummary,
    action: 'settings' | 'create_channel' | 'create_category' | 'create_event' | 'nitro_boost'
  ) => {
    if (activeServer?.id === targetSrv.id && viewMode === 'server') {
      if (action === 'settings') {
        setServerSettingsInitialTab(undefined);
        setServerSettingsOpen(true);
      } else if (action === 'create_channel' || action === 'create_category') {
        setQuickChannelError('');
        setQuickChannelParentId('');
        setQuickChannelType(action === 'create_category' ? 'category' : 'text');
        setQuickChannelIsStage(false);
        setQuickChannelIsPrivate(false);
        setQuickChannelRoleIds([]);
        setQuickChannelOpen(true);
      } else if (action === 'create_event') {
        setCommunityHubInitialTab('events');
        setCommunityHubOpenCreateEvent(true);
        setCommunityHubOpen(true);
      } else if (action === 'nitro_boost') {
        setNitroModalOpen(true);
      }
      return;
    }
    setPendingSheetAction({ serverId: targetSrv.id, action });
    navigate(`/channels/${targetSrv.id}`);
    setMobileNavOpen(false);
  };

  const renderChannelIcon = (type: Channel['type'], isStage?: boolean) => {
    if (type === 'voice') {
      return isStage ? (
        <Radio className="w-4 h-4 shrink-0 text-fuchsia-400" />
      ) : (
        <Volume2 className="w-4 h-4 shrink-0 text-emerald-500 dark:text-emerald-400" />
      );
    }
    if (type === 'announcement') return <Megaphone className="w-4 h-4 shrink-0 text-amber-500 dark:text-amber-400" />;
    if (type === 'forum') return <MessageSquareText className="w-4 h-4 shrink-0 text-sky-500 dark:text-sky-400" />;
    return <Hash className="w-4 h-4 shrink-0 text-indigo-400 dark:text-[#C084FC]" />;
  };

  const renderChannelRow = (ch: Channel) => {
    const isActive = ch.id === channelId;
    const vParticipants = voiceParticipants[ch.id] || [];
    return (
      <div key={ch.id}>
        <button
          type="button"
          onContextMenu={(e) => {
            e.preventDefault();
            clearLongPressTimer();
            setChannelContextMenu({ channel: ch, x: e.clientX, y: e.clientY });
          }}
          onTouchStart={(e) => {
            clearLongPressTimer();
            const touch = e.touches[0];
            if (!touch) return;
            longPressStartRef.current = { x: touch.clientX, y: touch.clientY };
            suppressChannelClickRef.current = false;
            longPressTimerRef.current = window.setTimeout(() => {
              suppressChannelClickRef.current = true;
              try {
                navigator.vibrate?.(12);
              } catch {
                // ignore
              }
              setChannelContextMenu({ channel: ch, x: touch.clientX, y: touch.clientY });
              longPressTimerRef.current = null;
            }, 450);
          }}
          onTouchMove={(e) => {
            const start = longPressStartRef.current;
            const touch = e.touches[0];
            if (!start || !touch) return;
            if (Math.abs(touch.clientX - start.x) > 10 || Math.abs(touch.clientY - start.y) > 10) {
              clearLongPressTimer();
            }
          }}
          onTouchEnd={() => clearLongPressTimer()}
          onTouchCancel={() => clearLongPressTimer()}
          onClick={() => {
            if (suppressChannelClickRef.current) {
              suppressChannelClickRef.current = false;
              return;
            }
            navigate(`/channels/${ch.serverId}/${ch.id}`);
            setMobileNavOpen(false);
          }}
          className={`w-full px-2.5 py-2 rounded-xl flex items-center gap-2 text-sm select-none transition-colors ${
            isActive
              ? 'bg-[#7C3AED]/20 text-[#7C3AED] dark:text-[#F8FAFC] border border-[#7C3AED]/30 font-semibold'
              : ch.isMuted
              ? 'text-slate-400/75 dark:text-[#A1A1B5]/55 hover:text-slate-900 dark:hover:text-[#F8FAFC] hover:bg-slate-200/70 dark:hover:bg-[#19192A]'
              : 'text-slate-600 dark:text-[#A1A1B5] hover:text-slate-900 dark:hover:text-[#F8FAFC] hover:bg-slate-200/70 dark:hover:bg-[#19192A]'
          }`}
        >
          {renderChannelIcon(ch.type, ch.isStage)}
          <span className="truncate flex-1 text-left">{ch.name}</span>
          {ch.isFavorite && (
            <Star className="w-3 h-3 text-amber-400 fill-amber-400 shrink-0" aria-label="Favori kanal" />
          )}
          {ch.isMuted && <BellOff className="w-3 h-3 text-slate-400 shrink-0" aria-label="Susturulmuş kanal" />}
          {ch.isLocked && <Lock className="w-3 h-3 text-[#F59E0B] shrink-0" aria-label="Kilitli kanal" />}
          {(ch.slowmodeSeconds || 0) > 0 && (
            <Clock className="w-3 h-3 text-slate-400 shrink-0" aria-label={`Yavaş mod: ${ch.slowmodeSeconds} sn`} />
          )}
          {ch.type === 'voice' && vParticipants.length > 0 && (
            <span className="text-[11px] font-mono text-[#22C55E] tabular-nums">{vParticipants.length}</span>
          )}
          {(ch.unreadCount || 0) > 0 && !isActive && !ch.isMuted && (
            <span className="px-1.5 py-0.5 rounded-full bg-[#7C3AED] text-white text-[10px] font-mono tabular-nums">
              {ch.unreadCount}
            </span>
          )}
        </button>
        {ch.type === 'voice' && vParticipants.length > 0 && (
          <div className="pl-7 pr-2 py-1 space-y-1">
            {vParticipants.map((vp) => {
              const isSpk = Boolean(voice.speakingMap[vp.userId]) || (vp.userId === me?.userId && voice.speaking && !voice.muted);
              return (
                <div key={vp.userId} className="flex items-center gap-2 text-xs text-slate-400 dark:text-[#A1A1B5] py-0.5">
                  <span className={`rounded-full ${isSpk ? 'ring-2 ring-[#22C55E]' : ''}`}>
                    <UserAvatar
                      src={vp.profile.avatarUrl}
                      name={vp.profile.displayName}
                      frame={vp.profile.avatarFrame}
                      size="xs"
                      showStatus={false}
                    />
                  </span>
                  <span className={`truncate flex-1 ${isSpk ? 'text-[#22C55E] font-medium' : ''}`}>
                    {vp.profile.displayName}
                  </span>
                  {isSpk && !(vp.muted || vp.serverMuted) && (
                    <span className="flex items-end gap-[2px] h-3 shrink-0" aria-hidden="true">
                      <span className="w-[2px] h-full rounded-full bg-[#22C55E] orbit-eq-bar" style={{ animationDelay: '0ms' }} />
                      <span className="w-[2px] h-full rounded-full bg-[#22C55E] orbit-eq-bar" style={{ animationDelay: '180ms' }} />
                      <span className="w-[2px] h-full rounded-full bg-[#22C55E] orbit-eq-bar" style={{ animationDelay: '340ms' }} />
                    </span>
                  )}
                  {vp.joinedAt && (
                    <span className="text-[10px] font-mono text-slate-500 dark:text-[#A1A1B5]/70 shrink-0 tabular-nums">
                      {formatIsoElapsed(vp.joinedAt)}
                    </span>
                  )}
                  {(vp.muted || vp.serverMuted) && <MicOff className="w-3 h-3 text-[#EF4444] shrink-0" />}
                  {vp.deafened && <VolumeX className="w-3 h-3 text-slate-500 shrink-0" />}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const totalUnreadDms = useMemo(
    () =>
      conversations.reduce(
        (acc, c) => acc + (c.id === conversationId ? 0 : c.unreadCount || 0),
        0
      ),
    [conversations, conversationId]
  );

  const dmShortcutConversations = useMemo(() => {
    return [...conversations]
      .sort((a, b) => {
        const aUnread = a.id !== conversationId && (a.unreadCount || 0) > 0 ? 1 : 0;
        const bUnread = b.id !== conversationId && (b.unreadCount || 0) > 0 ? 1 : 0;
        return bUnread - aUnread;
      })
      .slice(0, 4);
  }, [conversations, conversationId]);

  const filteredConversations = useMemo(() => {
    const q = dmSearchQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((conv) => {
      const peer = !conv.isGroup ? conv.members.find((m) => m.userId !== me?.userId) : null;
      const title = conv.isGroup ? conv.name || 'Grup Sohbeti' : peer?.displayName || '';
      const username = peer?.username || '';
      const preview = conv.lastMessage?.content || '';
      return (
        title.toLowerCase().includes(q) ||
        username.toLowerCase().includes(q) ||
        preview.toLowerCase().includes(q)
      );
    });
  }, [conversations, dmSearchQuery, me?.userId]);

  const activeServerLiveVoiceCount = useMemo(
    () => Object.values(voiceParticipants).reduce((sum, list) => sum + list.length, 0),
    [voiceParticipants]
  );

  const renderNavigationColumns = () => (
    <div className="flex flex-col h-full min-h-0 w-[min(92vw,356px)] md:w-[308px] shrink-0 bg-[#EAEDF5] dark:bg-[#0D0E17] border-r border-slate-200/90 dark:border-[#222334]">
      <div className="flex-1 flex min-h-0">
        {/* Column 1: Sol Yan Çubuk (62px) */}
        <nav
          aria-label="Mesajlar ve Sunucular"
          className="w-[62px] shrink-0 bg-[#EAEDF5] dark:bg-[#0B0C14] border-r border-slate-200/80 dark:border-[#1E2030] flex flex-col items-center py-2.5 gap-2 overflow-y-auto no-scrollbar"
        >
          {/* En üstte Mesajlar butonu */}
          <div className="relative group flex items-center justify-center w-full shrink-0">
            <span
              className={`absolute left-0 w-1 rounded-r-full transition-all duration-200 ${
                viewMode === 'home'
                  ? 'h-7 opacity-100 bg-slate-900 dark:bg-white'
                  : totalUnreadDms > 0
                  ? 'h-2.5 opacity-100 bg-slate-900 dark:bg-white'
                  : 'h-2.5 opacity-0 bg-slate-400 group-hover:opacity-60'
              }`}
            />
            <button
              type="button"
              onClick={() => {
                navigate('/channels/@me');
                setMobileNavOpen(false);
              }}
              title="Mesajlar"
              aria-label="Mesajlar"
              className={`w-11 h-11 rounded-2xl flex items-center justify-center transition-all shrink-0 orbit-press border ${
                viewMode === 'home'
                  ? 'bg-[#7C3AED] text-white border-[#A855F7]/70 shadow-md shadow-[#7C3AED]/30'
                  : 'bg-white dark:bg-[#181928] text-slate-600 dark:text-[#C4C5DA] border-slate-200 dark:border-[#27283D] hover:border-[#A855F7]/60 hover:text-[#7C3AED] dark:hover:text-white'
              }`}
            >
              <MessageSquare className="w-5 h-5" />
            </button>
            {totalUnreadDms > 0 && (
              <span className="absolute -bottom-0.5 right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-[#EF4444] text-white text-[9px] font-mono font-bold flex items-center justify-center ring-2 ring-[#EAEDF5] dark:ring-[#0B0C14] pointer-events-none tabular-nums">
                {totalUnreadDms > 99 ? '99+' : totalUnreadDms}
              </span>
            )}
            <span className="pointer-events-none hidden md:group-hover:block fixed left-[68px] px-2.5 py-1 rounded-lg bg-[#151522] border border-[#29293D] text-xs font-semibold text-[#F8FAFC] whitespace-nowrap shadow-xl z-50">
              Mesajlar
            </span>
          </div>

          {/* Altında DM kısayolları */}
          {dmShortcutConversations.length > 0 && (
            <div className="flex flex-col items-center gap-1.5 w-full shrink-0">
              {dmShortcutConversations.map((conv) => {
                const peer = !conv.isGroup ? conv.members.find((m) => m.userId !== me?.userId) : null;
                const title = conv.isGroup ? conv.name || 'Grup Sohbeti' : peer?.displayName || 'Sohbet';
                const isActiveDm = viewMode === 'home' && conv.id === conversationId;
                const unread = isActiveDm ? 0 : conv.unreadCount || 0;
                return (
                  <div key={conv.id} className="relative group flex items-center justify-center w-full">
                    <span
                      className={`absolute left-0 w-1 rounded-r-full transition-all duration-200 ${
                        isActiveDm
                          ? 'h-6 opacity-100 bg-slate-900 dark:bg-white'
                          : unread > 0
                          ? 'h-2.5 opacity-100 bg-slate-900 dark:bg-white'
                          : 'h-2 opacity-0 bg-slate-400 group-hover:opacity-60'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        navigate(`/channels/@me/${conv.id}`);
                        setMobileNavOpen(false);
                      }}
                      title={title}
                      aria-label={title}
                      className={`w-10 h-10 rounded-full flex items-center justify-center transition-all shrink-0 orbit-press ${
                        isActiveDm
                          ? 'ring-2 ring-[#A855F7] ring-offset-2 ring-offset-[#EAEDF5] dark:ring-offset-[#0B0C14]'
                          : 'hover:ring-2 hover:ring-[#A855F7]/50'
                      }`}
                    >
                      <UserAvatar
                        src={conv.isGroup ? conv.avatarUrl : peer?.avatarUrl}
                        name={title}
                        status={peer?.status}
                        frame={peer?.avatarFrame}
                        size="sm"
                        showStatus={!conv.isGroup}
                      />
                    </button>
                    {unread > 0 && (
                      <span className="absolute -bottom-0.5 right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-[#EF4444] text-white text-[9px] font-mono font-bold flex items-center justify-center ring-2 ring-[#EAEDF5] dark:ring-[#0B0C14] pointer-events-none tabular-nums">
                        {unread > 99 ? '99+' : unread}
                      </span>
                    )}
                    <span className="pointer-events-none hidden md:group-hover:block fixed left-[68px] px-2.5 py-1 rounded-lg bg-[#151522] border border-[#29293D] text-xs font-semibold text-[#F8FAFC] whitespace-nowrap shadow-xl z-50">
                      {title}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {/* İnce ayraç */}
          <div className="w-7 h-px my-0.5 bg-slate-300/90 dark:bg-[#26273B] shrink-0" />

          {/* Favoriler Sunucusu Kısayolu */}
          {showFavoritesPref && (
            <div className="relative group flex items-center justify-center w-full shrink-0">
              <span
                className={`absolute left-0 w-1 rounded-r-full transition-all duration-200 ${
                  favoritesDrawerOpen
                    ? 'h-6 opacity-100 bg-amber-400'
                    : 'h-2 opacity-0 bg-amber-400 group-hover:opacity-60'
                }`}
              />
              <button
                type="button"
                onClick={() => setFavoritesDrawerOpen((prev) => !prev)}
                title="Favoriler"
                aria-label="Favoriler"
                className={`w-11 h-11 rounded-2xl border flex items-center justify-center transition-all shrink-0 orbit-press ${
                  favoritesDrawerOpen
                    ? 'bg-amber-500/20 border-amber-400 text-amber-400 shadow-md shadow-amber-500/15'
                    : 'bg-white dark:bg-[#181928] border-slate-200 dark:border-[#27283D] text-amber-500 dark:text-amber-400 hover:border-amber-400/70 hover:rounded-[14px]'
                }`}
              >
                <Star className="w-4 h-4 fill-amber-400" />
              </button>
              <span className="pointer-events-none hidden md:group-hover:block fixed left-[68px] px-2.5 py-1 rounded-lg bg-[#151522] border border-[#29293D] text-xs font-semibold text-[#F8FAFC] whitespace-nowrap shadow-xl z-50">
                Favoriler
              </span>
            </div>
          )}

          {/* Sunucu ikonları */}
          {servers.map((srv) => {
            const isCurrent = viewMode === 'server' && srv.id === serverId;
            const unread = isCurrent ? 0 : srv.unreadCount || 0;
            const hasVoice =
              srv.id === serverId && Object.keys(voiceParticipants).length > 0
                ? activeServerLiveVoiceCount > 0
                : (srv.activeVoiceCount || 0) > 0;
            return (
              <div key={srv.id} className="relative group flex items-center justify-center w-full shrink-0">
                <span
                  className={`absolute left-0 w-1 rounded-r-full transition-all duration-200 ${
                    isCurrent
                      ? 'h-7 opacity-100 bg-slate-900 dark:bg-white'
                      : unread > 0
                      ? 'h-2.5 opacity-100 bg-slate-900 dark:bg-white'
                      : 'h-2 opacity-0 bg-slate-400 group-hover:opacity-60'
                  }`}
                />
                <button
                  type="button"
                  onContextMenu={(e) => {
                    e.preventDefault();
                    clearServerLongPressTimer();
                    setServerSheetTarget(srv);
                  }}
                  onTouchStart={(e) => {
                    clearServerLongPressTimer();
                    const touch = e.touches[0];
                    if (!touch) return;
                    serverLongPressStartRef.current = { x: touch.clientX, y: touch.clientY };
                    suppressServerClickRef.current = false;
                    serverLongPressTimerRef.current = window.setTimeout(() => {
                      suppressServerClickRef.current = true;
                      try {
                        navigator.vibrate?.(12);
                      } catch {
                        // ignore
                      }
                      setServerSheetTarget(srv);
                      serverLongPressTimerRef.current = null;
                    }, 450);
                  }}
                  onTouchMove={(e) => {
                    const start = serverLongPressStartRef.current;
                    const touch = e.touches[0];
                    if (!start || !touch) return;
                    if (Math.abs(touch.clientX - start.x) > 10 || Math.abs(touch.clientY - start.y) > 10) {
                      clearServerLongPressTimer();
                    }
                  }}
                  onTouchEnd={() => clearServerLongPressTimer()}
                  onTouchCancel={() => clearServerLongPressTimer()}
                  onClick={() => {
                    if (suppressServerClickRef.current) {
                      suppressServerClickRef.current = false;
                      return;
                    }
                    navigate(`/channels/${srv.id}`);
                    setMobileNavOpen(false);
                  }}
                  title={`${srv.name} (Yönetim menüsü için basılı tut)`}
                  aria-label={srv.name}
                  className={`w-11 h-11 font-display font-bold text-xs flex items-center justify-center overflow-hidden transition-all border orbit-press select-none ${
                    isCurrent
                      ? 'rounded-[14px] bg-[#7C3AED] text-white border-[#A855F7] shadow-md shadow-[#7C3AED]/25'
                      : 'rounded-2xl bg-white dark:bg-[#181928] text-slate-700 dark:text-[#F8FAFC] border-slate-200 dark:border-[#27283D] hover:rounded-[14px] hover:border-[#A855F7]/60'
                  }`}
                >
                  {srv.iconUrl ? (
                    <img
                      src={resolveMediaUrl(srv.iconUrl)}
                      alt={srv.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    srv.name.slice(0, 2).toUpperCase()
                  )}
                </button>
                <span className="pointer-events-none hidden md:group-hover:inline-flex items-center gap-1.5 fixed left-[68px] px-2.5 py-1 rounded-lg bg-[#151522] border border-[#29293D] text-xs font-semibold text-[#F8FAFC] whitespace-nowrap shadow-xl z-50">
                  <span>{srv.name}</span>
                </span>
                {hasVoice && (
                  <span
                    title="Sesli sohbette aktif kullanıcılar var"
                    className="absolute -top-0.5 right-1 w-[18px] h-[18px] rounded-full bg-emerald-500 text-white flex items-center justify-center ring-2 ring-[#EAEDF5] dark:ring-[#0B0C14] pointer-events-none shadow-sm"
                  >
                    <Volume2 className="w-2.5 h-2.5" />
                  </span>
                )}
                {unread > 0 && (
                  <span className="absolute -bottom-0.5 right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-[#EF4444] text-white text-[9px] font-mono font-bold flex items-center justify-center ring-2 ring-[#EAEDF5] dark:ring-[#0B0C14] pointer-events-none tabular-nums">
                    {unread > 99 ? '99+' : unread}
                  </span>
                )}
              </div>
            );
          })}

          <button
            type="button"
            onClick={openCreateServerModal}
            title="Sunucu Ekle"
            aria-label="Sunucu Ekle"
            className="w-11 h-11 rounded-2xl bg-white dark:bg-[#181928] border border-dashed border-slate-300 dark:border-[#2C2E45] hover:border-[#A855F7] hover:text-[#A855F7] flex items-center justify-center text-slate-500 dark:text-[#A1A1B5] transition-colors shrink-0 orbit-press"
          >
            <Plus className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              navigate('/discover');
              setMobileNavOpen(false);
            }}
            title="Sunucu Keşfet"
            aria-label="Sunucu Keşfet"
            className={`w-11 h-11 rounded-2xl border flex items-center justify-center transition-colors shrink-0 orbit-press ${
              viewMode === 'discover'
                ? 'bg-[#7C3AED] text-white border-[#A855F7]'
                : 'bg-white dark:bg-[#181928] border-slate-200 dark:border-[#27283D] text-slate-500 dark:text-[#A1A1B5] hover:text-[#C084FC] hover:border-[#A855F7]/50'
            }`}
          >
            <Compass className="w-4 h-4" />
          </button>

          {me?.isFounder && (
            <div className="mt-auto pt-1.5 w-full flex flex-col items-center group relative shrink-0">
              <div className="w-7 h-px bg-slate-300 dark:bg-[#26273B] mb-1.5" />
              <button
                type="button"
                onClick={() => {
                  navigate('/founder');
                  setMobileNavOpen(false);
                }}
                title="Admin & Kurucu Paneli"
                aria-label="Admin & Kurucu Paneli"
                className="w-11 h-11 rounded-2xl border border-amber-500/50 bg-amber-500/15 hover:bg-amber-500/25 text-amber-500 dark:text-amber-300 flex items-center justify-center transition-colors shrink-0 shadow-sm orbit-press"
              >
                <Crown className="w-4 h-4" />
              </button>
              <span className="pointer-events-none hidden md:group-hover:block fixed left-[68px] px-2.5 py-1 rounded-lg bg-[#151522] border border-amber-500/40 text-xs font-semibold text-amber-300 whitespace-nowrap shadow-xl z-50">
                Admin &amp; Kurucu Paneli
              </span>
            </div>
          )}
        </nav>

        {/* Column 2: Mesajlar Paneli / Kanal Listesi */}
        <aside className="flex-1 min-w-0 bg-[#F2F4F9] dark:bg-[#12131E] flex flex-col min-h-0">
        {viewMode === 'server' && activeServer ? (
          <>
            <div className="relative h-12 px-2.5 border-b border-slate-200/90 dark:border-[#222334] flex items-center justify-between gap-1">
              <button
                type="button"
                onClick={() => setServerSheetTarget(activeServer)}
                className="flex-1 min-w-0 text-left pl-1 group"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <p className="font-display font-bold text-sm truncate group-hover:text-[#C084FC] transition-colors">
                    {activeServer.name}
                  </p>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#C084FC] shrink-0 transition-colors" />
                </div>
                <p className="text-[11px] font-mono text-slate-500 dark:text-[#A1A1B5] leading-tight truncate tabular-nums">
                  {members.length} üye
                  {(activeServer.boostCount || 0) > 0 ? ` · 🛡️ Sv.${activeServer.boostLevel || 0}` : ''}
                </p>
              </button>
              {canCreateInvites && (
                <button
                  type="button"
                  onClick={() => void handleCopyInvite()}
                  title="Davet Bağlantısı Kopyala"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-[#C084FC] hover:bg-slate-200/50 dark:hover:bg-[#19192A]"
                >
                  <Link2 className="w-4 h-4" />
                </button>
              )}
              {canManageChannels && (
                <button
                  type="button"
                  onClick={() => {
                    setQuickChannelError('');
                    setQuickChannelParentId('');
                    setQuickChannelType('text');
                    setQuickChannelIsStage(false);
                    setQuickChannelIsPrivate(false);
                    setQuickChannelRoleIds([]);
                    setQuickChannelOpen(true);
                  }}
                  title="Kanal veya Kategori Oluştur"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-[#22C55E] hover:bg-slate-200/50 dark:hover:bg-[#19192A]"
                >
                  <Plus className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setServerSettingsInitialTab(undefined);
                  setServerSettingsOpen(true);
                }}
                title="Sunucu Ayarları"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-[#F8FAFC] hover:bg-slate-200/50 dark:hover:bg-[#19192A]"
              >
                <Settings className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-2.5 space-y-4">
              {pinnedChannels.length > 0 && (
                <div className="space-y-1">
                  <div className="px-1.5 py-0.5 flex items-center gap-1.5 text-[11px] font-semibold text-amber-500 dark:text-amber-400 tracking-wide">
                    <Pin className="w-3 h-3 shrink-0" />
                    <span>Sabitlenenler</span>
                  </div>
                  <div className="space-y-0.5">{pinnedChannels.map(renderChannelRow)}</div>
                </div>
              )}
              {favoriteChannels.length > 0 && showFavoritesPref && (
                <div className="space-y-1">
                  <div className="px-1.5 py-0.5 flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 tracking-wide">
                    <Star className="w-3 h-3 text-amber-400 shrink-0" />
                    <span>Favoriler</span>
                  </div>
                  <div className="space-y-0.5">{favoriteChannels.map(renderChannelRow)}</div>
                </div>
              )}
              {uncategorized.length > 0 && <div className="space-y-0.5">{uncategorized.map(renderChannelRow)}</div>}
              {categories.map((cat) => {
                const kids = channels.filter(
                  (c) => c.parentId === cat.id && !c.isPinned && !(showFavoritesPref && c.isFavorite) && isChannelVisibleInSidebar(c)
                );
                if (!showAllChannelsPref && kids.length === 0) return null;
                const collapsed = Boolean(collapsedCategories[cat.id]);
                return (
                  <div key={cat.id} className="space-y-1">
                    <div className="flex items-center justify-between gap-1 px-1.5 py-0.5 group">
                      <button
                        type="button"
                        onClick={() =>
                          setCollapsedCategories((prev) => ({ ...prev, [cat.id]: !prev[cat.id] }))
                        }
                        className="flex-1 min-w-0 flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 tracking-wide text-left"
                      >
                        {collapsed ? (
                          <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span className="truncate">{cat.name}</span>
                      </button>
                      {canManageChannels && (
                        <button
                          type="button"
                          onClick={() => {
                            setQuickChannelError('');
                            setQuickChannelParentId(cat.id);
                            setQuickChannelType('text');
                            setQuickChannelIsStage(false);
                            setQuickChannelIsPrivate(false);
                            setQuickChannelRoleIds([]);
                            setQuickChannelOpen(true);
                          }}
                          title={`${cat.name} kategorisine kanal ekle`}
                          className="p-0.5 rounded text-slate-400 hover:text-[#22C55E] opacity-75 group-hover:opacity-100 transition-opacity"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    {!collapsed && <div className="space-y-0.5">{kids.map(renderChannelRow)}</div>}
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <>
            {/* Mesajlar Başlığı */}
            <div className="h-12 px-3 border-b border-slate-200/80 dark:border-[#1E2030] flex items-center justify-between gap-2 shrink-0">
              <span className="font-display font-bold text-[15px] text-slate-900 dark:text-[#F8FAFC] truncate">
                Mesajlar
              </span>
            </div>

            {/* Arama butonu + "Arkadaş Ekle" butonu + "+" butonu */}
            <div className="px-2.5 pt-2.5 pb-1.5 flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setDmSearchOpen((prev) => {
                    const next = !prev;
                    if (!next) setDmSearchQuery('');
                    return next;
                  });
                }}
                title="Sohbetlerde Ara"
                aria-label="Sohbetlerde Ara"
                className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 transition-colors orbit-press ${
                  dmSearchOpen
                    ? 'bg-[#7C3AED] border-[#A855F7] text-white shadow-sm shadow-[#7C3AED]/25'
                    : 'bg-white dark:bg-[#1B1C2B] hover:bg-slate-100 dark:hover:bg-[#24263A] border-slate-200/90 dark:border-[#2A2C42] text-slate-600 dark:text-[#C4C5DA] hover:text-[#7C3AED] dark:hover:text-white'
                }`}
              >
                <Search className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setFriendsTabRequest({ tab: 'add', key: Date.now() });
                  navigate('/channels/@me');
                  setMobileNavOpen(false);
                }}
                className="flex-1 h-10 px-3 rounded-xl bg-white dark:bg-[#1B1C2B] hover:bg-slate-100 dark:hover:bg-[#24263A] border border-slate-200/90 dark:border-[#2A2C42] text-xs font-semibold text-slate-800 dark:text-[#F8FAFC] flex items-center justify-center gap-1.5 transition-colors orbit-press"
              >
                <UserPlus className="w-3.5 h-3.5 text-[#A855F7] shrink-0" />
                <span>Arkadaş Ekle</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setManagingGroupConv(null);
                  setGroupDmModalOpen(true);
                }}
                title="Yeni Sohbet veya Grup Başlat"
                aria-label="Yeni Sohbet veya Grup Başlat"
                className="w-10 h-10 rounded-xl bg-[#7C3AED]/15 hover:bg-[#7C3AED]/25 border border-[#7C3AED]/30 text-[#7C3AED] dark:text-[#C084FC] flex items-center justify-center shrink-0 transition-colors orbit-press"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            {/* Inline DM Search Input */}
            {dmSearchOpen && (
              <div className="px-2.5 pb-1.5 shrink-0">
                <div className="relative flex items-center">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
                  <input
                    type="text"
                    value={dmSearchQuery}
                    onChange={(e) => setDmSearchQuery(e.target.value)}
                    placeholder="Kişi veya mesaj ara..."
                    autoFocus
                    className="w-full h-9 pl-8 pr-14 rounded-xl bg-white dark:bg-[#191A2B] border border-slate-200 dark:border-[#292B42] text-xs text-slate-900 dark:text-[#F8FAFC] placeholder:text-slate-400 outline-none focus:border-[#7C3AED]"
                  />
                  {dmSearchQuery ? (
                    <button
                      type="button"
                      onClick={() => setDmSearchQuery('')}
                      aria-label="Aramayı temizle"
                      className="absolute right-2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setCommandPaletteOpen(true);
                        setMobileNavOpen(false);
                      }}
                      className="absolute right-2 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#10111B] text-[9px] font-mono text-slate-500 dark:text-[#A1A1B5]"
                    >
                      Ctrl+K
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Son konuşulan kişilerin yuvarlak avatarları yatay sırada */}
            {conversations.length > 0 && (
              <div className="px-2.5 py-2 border-b border-slate-200/70 dark:border-[#1E2030] flex items-center gap-2.5 overflow-x-auto no-scrollbar shrink-0">
                {conversations.slice(0, 10).map((conv) => {
                  const peer = !conv.isGroup ? conv.members.find((m) => m.userId !== me?.userId) : null;
                  const title = conv.isGroup ? conv.name || 'Grup' : peer?.displayName || 'Sohbet';
                  const shortName = title.split(' ')[0];
                  const active = conv.id === conversationId;
                  const unread = !active && (conv.unreadCount || 0) > 0;
                  return (
                    <button
                      key={`recent-${conv.id}`}
                      type="button"
                      onClick={() => {
                        navigate(`/channels/@me/${conv.id}`);
                        setMobileNavOpen(false);
                      }}
                      title={title}
                      className="flex flex-col items-center gap-1 min-w-[46px] shrink-0 group orbit-press"
                    >
                      <span
                        className={`rounded-full transition-all ${
                          active
                            ? 'ring-2 ring-[#A855F7] ring-offset-2 ring-offset-[#F2F4F9] dark:ring-offset-[#12131E]'
                            : unread
                            ? 'ring-2 ring-white/80 dark:ring-white/90'
                            : 'group-hover:ring-2 group-hover:ring-[#A855F7]/50'
                        }`}
                      >
                        <UserAvatar
                          src={conv.isGroup ? conv.avatarUrl : peer?.avatarUrl}
                          name={title}
                          status={peer?.status}
                          frame={peer?.avatarFrame}
                          size="sm"
                          showStatus={!conv.isGroup}
                        />
                      </span>
                      <span
                        className={`text-[10px] truncate max-w-[48px] ${
                          unread
                            ? 'text-slate-950 dark:text-white font-bold'
                            : active
                            ? 'text-[#7C3AED] dark:text-[#C084FC] font-semibold'
                            : 'text-slate-500 dark:text-[#A1A1B5]'
                        }`}
                      >
                        {shortName}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* DM Listesi Etkinlik Kartları */}
            {settings?.dmListActivityCards !== false && (() => {
              const activityCards = conversations
                .map((conv) => {
                  if (conv.isGroup) return null;
                  const peer = conv.members.find((m) => m.userId !== me?.userId);
                  if (!peer) return null;
                  const label = peer.listening?.title
                    ? `${peer.listening.title}${peer.listening.artist ? ` · ${peer.listening.artist}` : ''}`
                    : peer.activityText || '';
                  if (!label) return null;
                  return { conv, peer, label, isMusic: Boolean(peer.listening?.title) };
                })
                .filter((x): x is { conv: DirectConversation; peer: UserProfile; label: string; isMusic: boolean } => Boolean(x));

              if (activityCards.length === 0) return null;
              return (
                <div className="px-2.5 py-2 border-b border-slate-200/70 dark:border-[#1E2030] space-y-1.5 shrink-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5]">
                    Etkinlik Kartları
                  </p>
                  <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
                    {activityCards.slice(0, 6).map(({ conv, peer, label, isMusic }) => (
                      <button
                        key={`act-${conv.id}`}
                        type="button"
                        onClick={() => {
                          navigate(`/channels/@me/${conv.id}`);
                          setMobileNavOpen(false);
                        }}
                        className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#18192A] border border-slate-200/90 dark:border-[#29293D] hover:border-[#A855F7]/60 min-w-[168px] max-w-[205px] text-left shrink-0 transition-colors"
                      >
                        <UserAvatar
                          src={peer.avatarUrl}
                          name={peer.displayName}
                          status={peer.status}
                          frame={peer.avatarFrame}
                          size="xs"
                          showStatus
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-[11px] font-semibold text-slate-900 dark:text-[#F8FAFC] truncate">
                            {peer.displayName}
                          </p>
                          <p className="text-[10px] text-[#7C3AED] dark:text-[#C084FC] truncate flex items-center gap-1">
                            {isMusic ? <Headphones className="w-2.5 h-2.5 shrink-0" /> : <Gamepad2 className="w-2.5 h-2.5 shrink-0" />}
                            <span className="truncate">{label}</span>
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })()}

            {/* DM Listesi */}
            <div className="flex-1 overflow-y-auto px-2 py-2 space-y-1 min-h-0">
              {filteredConversations.length === 0 ? (
                <div className="px-3 py-8 text-center text-xs text-slate-500 dark:text-[#A1A1B5]">
                  {dmSearchQuery.trim()
                    ? 'Eşleşen sohbet bulunamadı.'
                    : showArchivedDms
                    ? 'Arşivlenmiş sohbet bulunmuyor.'
                    : 'Henüz mesajınız yok. Arkadaş ekleyip sohbet başlatın.'}
                </div>
              ) : (
                filteredConversations.map((conv) => {
                  const peer = !conv.isGroup ? conv.members.find((m) => m.userId !== me?.userId) : null;
                  const title = conv.isGroup ? conv.name || 'Grup Sohbeti' : peer?.displayName || 'Sohbet';
                  const active = conv.id === conversationId;
                  const unread = !active && (conv.unreadCount || 0) > 0;
                  const relTime = formatShortRelativeTr(conv.lastMessage?.createdAt || conv.updatedAt);
                  const previewText = conv.lastMessage
                    ? conv.isGroup
                      ? `${conv.lastMessage.authorName}: ${conv.lastMessage.content}`
                      : conv.lastMessage.content
                    : 'Sohbeti başlat...';
                  const previewMode = settings?.dmListPreviewMode || 'all';
                  const showPreviewText =
                    previewMode === 'all' || (previewMode === 'unread_only' && unread);
                  return (
                    <div
                      key={conv.id}
                      className={`group flex items-center gap-1.5 px-2 py-1.5 rounded-xl transition-colors min-h-[52px] ${
                        active
                          ? 'bg-[#7C3AED]/20 text-[#7C3AED] dark:text-[#F8FAFC] border border-[#7C3AED]/35'
                          : unread
                          ? 'bg-white/70 dark:bg-[#191A2B]/90 hover:bg-white dark:hover:bg-[#1F2136]'
                          : 'text-slate-600 dark:text-[#A1A1B5] hover:text-slate-900 dark:hover:text-[#F8FAFC] hover:bg-slate-200/70 dark:hover:bg-[#19192A]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          navigate(`/channels/@me/${conv.id}`);
                          setMobileNavOpen(false);
                        }}
                        className="flex-1 flex items-center gap-2.5 min-w-0 text-left"
                      >
                        <UserAvatar
                          src={conv.isGroup ? conv.avatarUrl : peer?.avatarUrl}
                          name={title}
                          status={peer?.status}
                          frame={peer?.avatarFrame}
                          size="sm"
                          showStatus={!conv.isGroup}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1.5">
                            <p
                              className={`text-[13px] truncate ${
                                unread
                                  ? 'text-slate-950 dark:text-white font-bold'
                                  : active
                                  ? 'text-[#7C3AED] dark:text-white font-semibold'
                                  : 'text-slate-700 dark:text-[#C8C9DC] font-medium'
                              }`}
                            >
                              {title}
                            </p>
                            {relTime && (
                              <span
                                className={`text-[10px] font-mono shrink-0 tabular-nums ${
                                  unread
                                    ? 'text-[#7C3AED] dark:text-[#D8B4FE] font-semibold'
                                    : 'text-slate-400 dark:text-[#7E8099]'
                                }`}
                              >
                                {relTime}
                              </span>
                            )}
                          </div>
                          {(showPreviewText || unread) && (
                            <div className="flex items-center justify-between gap-1.5 mt-0.5">
                              {showPreviewText ? (
                                <p
                                  className={`text-[11px] truncate ${
                                    unread
                                      ? 'text-slate-800 dark:text-[#E2E4F3] font-medium'
                                      : 'text-slate-500 dark:text-[#8E90AA]'
                                  }`}
                                >
                                  {previewText}
                                </p>
                              ) : (
                                <span className="text-[11px] text-[#7C3AED] dark:text-[#C084FC] font-medium">
                                  Yeni mesaj
                                </span>
                              )}
                              {unread && (
                                <span className="min-w-[17px] h-[17px] px-1 rounded-full bg-[#EF4444] text-white text-[9px] font-mono font-bold flex items-center justify-center shrink-0 tabular-nums">
                                  {conv.unreadCount > 99 ? '99+' : conv.unreadCount}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </button>
                      <button
                        type="button"
                        title={conv.archived ? 'Arşivden Çıkar' : 'Sohbeti Arşivle'}
                        aria-label={conv.archived ? 'Arşivden Çıkar' : 'Sohbeti Arşivle'}
                        onClick={async () => {
                          try {
                            await apiFetch(`/dm/conversations/${conv.id}`, {
                              method: 'PATCH',
                              body: JSON.stringify({ archived: !conv.archived }),
                            });
                            void loadGlobalData();
                            if (active && !conv.archived) navigate('/channels/@me');
                          } catch (err) {
                            showToast(err instanceof ApiError ? err.message : 'Sohbet güncellenemedi.', 'error');
                          }
                        }}
                        className="opacity-60 sm:opacity-0 sm:group-hover:opacity-100 p-1.5 min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-[#F8FAFC] shrink-0 transition-opacity"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })
              )}
              <div className="pt-1 flex justify-center">
                <button
                  type="button"
                  onClick={() => setShowArchivedDms(!showArchivedDms)}
                  className="px-2.5 py-1 text-[11px] font-medium text-slate-400 dark:text-[#7E8099] hover:text-[#7C3AED] dark:hover:text-[#C084FC] transition-colors"
                >
                  {showArchivedDms ? 'Aktif sohbetlere dön' : 'Arşivlenen sohbetleri göster'}
                </button>
              </div>
            </div>

            {/* En altta "Daha fazla arkadaş davet et" satırı */}
            <div className="px-2.5 py-2 border-t border-slate-200/80 dark:border-[#1E2030] bg-white/60 dark:bg-[#0F101A]/90 flex items-center justify-between gap-2 shrink-0">
              <span className="text-[11px] font-medium text-slate-600 dark:text-[#B4B5CA] truncate">
                Daha fazla arkadaş davet et
              </span>
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  disabled={inviteBusy}
                  onClick={() => void handleSharePersonalInvite()}
                  title="Davet Bağlantısını Paylaş"
                  aria-label="Davet Bağlantısını Paylaş"
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 dark:text-[#A1A1B5] hover:text-[#7C3AED] dark:hover:text-[#C084FC] hover:bg-slate-200/60 dark:hover:bg-[#1B1C2B] transition-colors disabled:opacity-50"
                >
                  <Share2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={inviteBusy}
                  onClick={() => void handleCopyPersonalInvite()}
                  title="Davet Bağlantısını Kopyala"
                  aria-label="Davet Bağlantısını Kopyala"
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 dark:text-[#A1A1B5] hover:text-[#7C3AED] dark:hover:text-[#C084FC] hover:bg-slate-200/60 dark:hover:bg-[#1B1C2B] transition-colors disabled:opacity-50"
                >
                  <Link2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </>
        )}
        </aside>
      </div>

      {/* Persistent Active Voice Connection Bar */}
        {voice.activeRoom && (
          <div className="px-2.5 py-2 border-t border-slate-200 dark:border-[#29293D] bg-[#DDE2F0] dark:bg-[#10111B] space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  if (voice.activeRoom?.mode === 'channel' && voice.activeRoom.serverId) {
                    navigate(`/channels/${voice.activeRoom.serverId}/${voice.activeRoom.roomId}`);
                    setMobileNavOpen(false);
                  }
                }}
                className="min-w-0 text-left group"
              >
                <p className="text-[11px] font-semibold text-emerald-600 dark:text-[#22C55E] flex items-center gap-1.5 tabular-nums">
                  <Signal className="w-3.5 h-3.5 shrink-0" />
                  <span>Ses Bağlandı</span>
                  <span className="font-mono text-slate-500 dark:text-[#A1A1B5]">
                    · {formatVoiceDuration(voice.elapsedSeconds)}
                  </span>
                </p>
                <p className="text-[11px] text-slate-600 dark:text-[#F8FAFC]/85 truncate group-hover:underline">
                  {voice.activeRoom.roomTitle}
                  {voice.activeRoom.serverName ? ` / ${voice.activeRoom.serverName}` : ''}
                  {voice.pingMs !== null ? ` · ${voice.pingMs} ms` : ''}
                </p>
              </button>

              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => void voice.toggleMute()}
                  title={voice.muted ? 'Mikrofonu Aç' : 'Sustur'}
                  className={`p-1.5 rounded-lg transition-colors ${
                    voice.muted
                      ? 'bg-[#EF4444]/15 text-[#EF4444]'
                      : 'text-slate-500 hover:text-slate-900 dark:text-[#A1A1B5] dark:hover:text-[#F8FAFC]'
                  }`}
                >
                  {voice.muted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => void voice.toggleDeafen()}
                  title={voice.deafened ? 'Sesi Aç' : 'Sağırlaştır'}
                  className={`p-1.5 rounded-lg transition-colors ${
                    voice.deafened
                      ? 'bg-[#EF4444]/15 text-[#EF4444]'
                      : 'text-slate-500 hover:text-slate-900 dark:text-[#A1A1B5] dark:hover:text-[#F8FAFC]'
                  }`}
                >
                  {voice.deafened ? <VolumeX className="w-3.5 h-3.5" /> : <Headphones className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => void voice.leaveRoom()}
                  title="Sesten Ayrıl"
                  className="p-1.5 rounded-lg text-[#EF4444] hover:bg-[#EF4444]/15"
                >
                  <PhoneOff className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* User Card */}
        {me && (
          <div className="p-2 border-t border-slate-200/90 dark:border-[#1E2030] bg-[#E6E9F2] dark:bg-[#0B0C14] flex items-center gap-1 relative shrink-0">
            <button
              type="button"
              onClick={() => {
                setQuickMenuOpen(!quickMenuOpen);
                setNotifOpen(false);
              }}
              className="flex items-center gap-2.5 flex-1 min-w-0 min-h-[44px] text-left rounded-xl px-1.5 py-1 hover:bg-black/5 dark:hover:bg-[#181929] transition-colors"
            >
              <UserAvatar src={me.avatarUrl} name={me.displayName} status={me.status} frame={me.avatarFrame} size="sm" />
              <div className="min-w-0">
                <p className="text-xs font-semibold truncate flex items-center gap-1.5">
                  <span className="truncate">{me.displayName}</span>
                  {me.isFounder && <Crown className="w-3 h-3 text-[#F59E0B] shrink-0" />}
                  {me.nitroTier === 'nitro' && <NitroBadge />}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5] truncate flex items-center gap-1.5">
                  <span className="truncate">{me.customStatus || getStatusLabel(me.status)}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums font-semibold text-amber-600 dark:text-amber-400 shrink-0">
                    {(me.orbBalance ?? 0).toLocaleString('tr-TR')} ORBS
                  </span>
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setNotifOpen(!notifOpen);
                setQuickMenuOpen(false);
              }}
              title="Bildirimler"
              aria-label="Bildirimler"
              className="relative w-10 h-10 rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-[#A1A1B5] dark:hover:text-[#F8FAFC] hover:bg-black/5 dark:hover:bg-[#181929] shrink-0 transition-colors"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifCount > 0 && (
                <span className="absolute top-1.5 right-1.5 min-w-[14px] h-[14px] px-0.5 rounded-full bg-[#EF4444] text-white text-[8px] font-mono font-bold flex items-center justify-center tabular-nums">
                  {unreadNotifCount > 9 ? '9+' : unreadNotifCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setQuickMenuOpen(false);
                setSettingsOpen(true);
              }}
              title="Kullanıcı Ayarları"
              aria-label="Kullanıcı Ayarları"
              className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-[#A1A1B5] dark:hover:text-[#F8FAFC] hover:bg-black/5 dark:hover:bg-[#181929] shrink-0 transition-colors"
            >
              <Settings className="w-4 h-4" />
            </button>

            {quickMenuOpen && (
              <div className="absolute bottom-full left-2 right-2 mb-2 rounded-2xl bg-white dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] shadow-2xl p-2 space-y-1.5 z-40 text-xs animate-orbit-pop max-h-[75dvh] overflow-y-auto">
                <div className="px-2.5 py-1.5 border-b border-slate-100 dark:border-[#29293D]">
                  <p className="font-semibold truncate">{me.displayName}</p>
                  <p className="text-[11px] font-mono text-slate-400 dark:text-[#A1A1B5]">
                    {me.username}
                    <span className="text-indigo-400 font-semibold">#{me.discriminator || '0000'}</span>
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-1 px-0.5">
                  {[
                    { id: 'online', label: 'Çevrimiçi', dot: 'bg-emerald-500' },
                    { id: 'idle', label: 'Boşta', dot: 'bg-amber-400' },
                    { id: 'dnd', label: 'Meşgul', dot: 'bg-rose-500' },
                    { id: 'offline', label: 'Görünmez', dot: 'bg-slate-400' },
                  ].map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={async () => {
                        try {
                          const res = await apiFetch<{ profile: typeof me }>('/users/me/profile', {
                            method: 'PATCH',
                            body: JSON.stringify({ preferredStatus: st.id }),
                          });
                          updateProfileState(res.profile);
                          setQuickMenuOpen(false);
                        } catch (err) {
                          showToast(err instanceof ApiError ? err.message : 'Durum güncellenemedi.', 'error');
                        }
                      }}
                      className={`px-2 py-1.5 rounded-lg flex items-center gap-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors orbit-press ${
                        me.preferredStatus === st.id ? 'bg-[#7C3AED]/15 text-[#7C3AED] dark:text-[#C084FC] font-semibold' : ''
                      }`}
                    >
                      <span className={`w-2 h-2 rounded-full shrink-0 ${st.dot}`} />
                      <span className="truncate">{st.label}</span>
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-1 border-t border-slate-100 dark:border-[#29293D] pt-1.5">
                  {[
                    { path: '/tasks', label: 'Görevler', icon: Target },
                    { path: '/market', label: 'Market', icon: ShoppingBag },
                    { path: '/wallet', label: 'Cüzdan', icon: Wallet },
                    { path: '/leaderboard', label: 'Sıralama', icon: Trophy },
                  ].map((hub) => {
                    const HubIcon = hub.icon;
                    return (
                      <button
                        key={hub.path}
                        type="button"
                        onClick={() => {
                          setQuickMenuOpen(false);
                          navigate(hub.path);
                          setMobileNavOpen(false);
                        }}
                        className="px-2 py-1.5 rounded-lg flex items-center gap-1.5 text-left hover:bg-[#7C3AED]/10 text-slate-700 dark:text-[#C8C9DC] hover:text-[#7C3AED] dark:hover:text-white transition-colors"
                      >
                        <HubIcon className="w-3.5 h-3.5 text-[#A855F7] shrink-0" />
                        <span className="truncate font-medium">{hub.label}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="border-t border-slate-100 dark:border-[#29293D] pt-1 space-y-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setQuickMenuOpen(false);
                      setProfileModalUserId(me.userId);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2"
                  >
                    <User className="w-3.5 h-3.5 text-slate-400" />
                    <span>Profil Kartım &amp; Düzenle</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setQuickMenuOpen(false);
                      setNitroModalOpen(true);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-fuchsia-500/10 flex items-center gap-2 text-fuchsia-400 font-semibold"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    Orbit Nova {me.nitroTier === 'nitro' ? '(Aktif)' : ''}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setQuickMenuOpen(false);
                      setAchievementsModalOpen(true);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-orange-500/10 flex items-center gap-2 text-orange-400"
                  >
                    <Flame className="w-3.5 h-3.5" />
                    Başarılar &amp; Günlük Seri
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setQuickMenuOpen(false);
                      setBadgeCatalogOpen(true);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 text-fuchsia-400"
                  >
                    <Award className="w-3.5 h-3.5" />
                    Rozet Kataloğu (İlk 100)
                  </button>
                  {me.isFounder && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuickMenuOpen(false);
                        navigate('/founder');
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-amber-500/10 flex items-center gap-2 text-amber-400 font-semibold"
                    >
                      <Crown className="w-3.5 h-3.5" />
                      Admin &amp; Kurucu Paneli
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setQuickMenuOpen(false);
                      setReleaseModalOpen(true);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-[#7C3AED]/10 flex items-center justify-between gap-2 text-[#7C3AED] dark:text-[#C084FC]"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">Yenilikler &amp; Güncellemeler</span>
                    </span>
                    {(updatePending || hasUnseenRelease) && (
                      <span className="text-[10px] font-semibold shrink-0">
                        {updatePending ? 'Güncelle' : 'Yeni'}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setQuickMenuOpen(false);
                      void handleToggleTheme();
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2"
                  >
                    {settings?.theme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
                    {settings?.theme === 'light' ? 'Koyu Temaya Geç' : 'Açık Temaya Geç'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setQuickMenuOpen(false);
                      void logout();
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg text-left text-rose-400 hover:bg-rose-500/10 flex items-center gap-2"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Çıkış Yap
                  </button>
                </div>
              </div>
            )}

            {notifOpen && (
              <div className="absolute bottom-full left-2 right-2 mb-2 rounded-2xl bg-white dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] shadow-2xl overflow-hidden z-40 animate-orbit-pop">
                <div className="px-3 py-2.5 border-b border-slate-200 dark:border-[#29293D] flex items-center justify-between text-xs">
                  <span className="font-semibold">Bildirimler ({unreadNotifCount})</span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await apiFetch('/notifications/read-all', { method: 'POST' });
                          setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
                        } catch {
                          showToast('Bildirimler güncellenemedi.', 'error');
                        }
                      }}
                      className="text-[#C084FC] hover:underline"
                    >
                      Okundu
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await apiFetch('/notifications', { method: 'DELETE' });
                          setNotifications([]);
                        } catch {
                          showToast('Bildirimler temizlenemedi.', 'error');
                        }
                      }}
                      className="text-slate-400 hover:text-[#EF4444]"
                    >
                      Temizle
                    </button>
                  </div>
                </div>
                <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-[#29293D]">
                  {notifications.length === 0 ? (
                    <p className="py-6 text-center text-xs text-slate-400 dark:text-[#A1A1B5]">Bildirim bulunmuyor.</p>
                  ) : (
                    notifications.map((n) => (
                      <div
                        key={n.id}
                        className={`flex items-start gap-2 p-3 text-xs hover:bg-slate-50 dark:hover:bg-[#222238] ${
                          !n.isRead ? 'bg-[#7C3AED]/10' : ''
                        }`}
                      >
                        <button
                          type="button"
                          onClick={async () => {
                            if (!n.isRead) {
                              try {
                                await apiFetch(`/notifications/${n.id}/read`, { method: 'POST' });
                                setNotifications((prev) =>
                                  prev.map((item) => (item.id === n.id ? { ...item, isRead: true } : item))
                                );
                              } catch {
                                // ignore read mark error while navigating
                              }
                            }
                            setNotifOpen(false);
                            if (n.link) navigate(n.link);
                          }}
                          className="flex-1 min-w-0 text-left"
                        >
                          <p className="font-semibold">{n.title}</p>
                          <p className="text-slate-500 dark:text-[#A1A1B5] mt-0.5 line-clamp-2">{n.body}</p>
                        </button>
                        <button
                          type="button"
                          title="Bildirimi sil"
                          aria-label="Bildirimi sil"
                          onClick={async (e) => {
                            e.stopPropagation();
                            try {
                              await apiFetch(`/notifications/${n.id}`, { method: 'DELETE' });
                              setNotifications((prev) => prev.filter((item) => item.id !== n.id));
                            } catch {
                              showToast('Bildirim silinemedi.', 'error');
                            }
                          }}
                          className="p-1 rounded-lg text-slate-400 hover:text-rose-500 shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        )}
    </div>
  );

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
      className="h-[100dvh] w-full flex flex-col overflow-hidden bg-[#F7F8FC] dark:bg-[#0B0B12] text-slate-900 dark:text-[#F8FAFC]"
    >
      <EmailVerificationBanner />
      <OfflineIndicator />

      {wsState === 'disconnected' && (
        <div className="bg-amber-500/15 border-b border-amber-500/30 px-4 py-1.5 text-xs text-amber-300 text-center">
          Gerçek zamanlı bağlantı yeniden kuruluyor...
        </div>
      )}

      {incomingCall && (
        <div className="bg-emerald-600/20 border-b border-emerald-500/40 px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
          <span className="font-semibold">
            {incomingCall.fromName} sizi {incomingCall.withVideo ? 'görüntülü' : 'sesli'} arıyor...
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                wsClient.send('call:accept', {
                  conversationId: incomingCall.conversationId,
                  targetUserId: incomingCall.fromUserId,
                });
                const conv = conversations.find((c) => c.id === incomingCall.conversationId);
                const peer = conv?.members.find((m) => m.userId === incomingCall.fromUserId);
                if (me && peer) {
                  setActiveDmCall({
                    conversationId: incomingCall.conversationId,
                    peerName: incomingCall.fromName,
                    withVideo: incomingCall.withVideo,
                    participants: [
                      {
                        userId: me.userId,
                        channelId: incomingCall.conversationId,
                        profile: me,
                        muted: false,
                        deafened: false,
                        serverMuted: false,
                        videoEnabled: incomingCall.withVideo,
                        screenSharing: false,
                        speaking: false,
                      },
                      {
                        userId: peer.userId,
                        channelId: incomingCall.conversationId,
                        profile: peer,
                        muted: false,
                        deafened: false,
                        serverMuted: false,
                        videoEnabled: incomingCall.withVideo,
                        screenSharing: false,
                        speaking: false,
                      },
                    ],
                  });
                }
                setIncomingCall(null);
              }}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold"
            >
              Kabul Et
            </button>
            <button
              type="button"
              onClick={() => {
                wsClient.send('call:reject', {
                  conversationId: incomingCall.conversationId,
                  targetUserId: incomingCall.fromUserId,
                });
                setIncomingCall(null);
              }}
              className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-semibold"
            >
              Reddet
            </button>
          </div>
        </div>
      )}

      <div className="flex-1 flex min-h-0 relative">
        {/* Desktop Navigation Columns */}
        <div className="hidden md:flex min-h-0">{renderNavigationColumns()}</div>

        {/* Mobile Drawer Overlay */}
        {mobileNavOpen && (
          <div className="fixed inset-0 z-50 flex md:hidden">
            <div className="flex h-full shadow-2xl animate-orbit-drawer-left">{renderNavigationColumns()}</div>
            <div className="flex-1 bg-black/60 backdrop-blur-sm" onClick={() => setMobileNavOpen(false)} />
          </div>
        )}

        {/* Column 3: Main Content Area */}
        <main className="flex-1 flex flex-col min-w-0 min-h-0 bg-white dark:bg-[#0B0B12]">
          {/* Header Bar */}
          <header className="h-12 px-2.5 sm:px-4 border-b border-slate-200/90 dark:border-[#222334] flex items-center justify-between gap-2 shrink-0 bg-white/90 dark:bg-[#0F101A]/95 backdrop-blur-md">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Menüyü aç"
                className="md:hidden w-9 h-9 rounded-xl border border-transparent hover:border-slate-200/80 dark:hover:border-[#29293D] hover:bg-slate-100 dark:hover:bg-[#19192A] flex items-center justify-center text-slate-700 dark:text-slate-200 shrink-0 transition-colors"
              >
                <Menu className="w-4.5 h-4.5" />
              </button>

              {viewMode === 'server' && activeChannel && (
                <div className="flex flex-col min-w-0 justify-center">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {renderChannelIcon(activeChannel.type, activeChannel.isStage)}
                    <h1 className="text-[15px] font-bold font-display truncate leading-tight text-slate-900 dark:text-[#F8FAFC]">
                      {activeChannel.name}
                    </h1>
                    {activeChannel.isStage && (
                      <span className="px-1.5 py-0.5 rounded bg-fuchsia-500/15 text-fuchsia-400 text-[10px] font-bold uppercase tracking-wider shrink-0">
                        Sahne
                      </span>
                    )}
                    {activeChannel.isLocked && (
                      <Lock className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" aria-label="Kanal kilitli" />
                    )}
                    {(activeChannel.slowmodeSeconds || 0) > 0 && (
                      <span className="hidden sm:inline-flex items-center gap-0.5 text-[10px] font-mono text-slate-400 dark:text-[#A1A1B5] shrink-0 tabular-nums">
                        · <Clock className="w-3 h-3" /> {activeChannel.slowmodeSeconds}sn
                      </span>
                    )}
                  </div>
                  {activeChannel.topic && (
                    <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5] truncate max-w-full sm:max-w-lg leading-tight mt-0.5">
                      {activeChannel.topic}
                    </p>
                  )}
                </div>
              )}

              {viewMode === 'home' && activeConversation && (
                <div className="flex flex-col min-w-0 justify-center">
                  <h1 className="text-[15px] font-bold font-display truncate leading-tight">
                    {activeConversation.isGroup
                      ? activeConversation.name || 'Grup Sohbeti'
                      : activeConversation.members.find((m) => m.userId !== me?.userId)?.displayName || 'Sohbet'}
                  </h1>
                  {activeConversation.isGroup && (
                    <p className="text-[11px] font-mono text-slate-400 leading-tight mt-0.5">
                      {activeConversation.members.length} üye
                    </p>
                  )}
                </div>
              )}

              {viewMode === 'home' && !activeConversation && (
                <h1 className="text-sm font-bold font-display">Arkadaşlar</h1>
              )}

              {viewMode === 'discover' && <h1 className="text-sm font-bold font-display">Toplulukları Keşfet</h1>}
              {viewMode === 'tasks' && <h1 className="text-sm font-bold font-display">Görev Merkezi &amp; Başarılar</h1>}
              {viewMode === 'wallet' && <h1 className="text-sm font-bold font-display">ORBS Cüzdanı</h1>}
              {viewMode === 'market' && <h1 className="text-sm font-bold font-display">ORBIT Market &amp; Envanter</h1>}
              {viewMode === 'leaderboard' && <h1 className="text-sm font-bold font-display">Liderlik Tablosu</h1>}
            </div>

            <div className="flex items-center gap-1 shrink-0 relative">
              {viewMode === 'home' && activeConversation && !activeConversation.isGroup && (
                <>
                  <button
                    type="button"
                    onClick={() => startDmCall(false)}
                    title="Sesli Arama"
                    className="w-9 h-9 rounded-xl border border-transparent hover:border-slate-200/80 dark:hover:border-[#29293D] hover:bg-slate-100 dark:hover:bg-[#19192A] flex items-center justify-center text-slate-500 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors orbit-press"
                  >
                    <Phone className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => startDmCall(true)}
                    title="Görüntülü Arama"
                    className="w-9 h-9 rounded-xl border border-transparent hover:border-slate-200/80 dark:hover:border-[#29293D] hover:bg-slate-100 dark:hover:bg-[#19192A] flex items-center justify-center text-slate-500 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors orbit-press"
                  >
                    <Video className="w-4 h-4" />
                  </button>
                </>
              )}

              {viewMode === 'home' && activeConversation?.isGroup && (
                <button
                  type="button"
                  onClick={() => {
                    setManagingGroupConv(activeConversation);
                    setGroupDmModalOpen(true);
                  }}
                  title="Grup Sohbetini Yönet"
                  className="w-9 h-9 rounded-xl border border-transparent hover:border-slate-200/80 dark:hover:border-[#29293D] hover:bg-slate-100 dark:hover:bg-[#19192A] flex items-center justify-center text-indigo-400 transition-colors orbit-press"
                >
                  <Users className="w-4 h-4" />
                </button>
              )}

              {(viewMode === 'home' || viewMode === 'server') && (
                <button
                  type="button"
                  onClick={() => setSearchOpen(true)}
                  title="Mesajlarda ve Kanallarda Ara"
                  aria-label="Mesajlarda ve Kanallarda Ara"
                  className="w-9 h-9 rounded-xl border border-transparent hover:border-slate-200/80 dark:hover:border-[#29293D] hover:bg-slate-100 dark:hover:bg-[#19192A] flex items-center justify-center text-slate-500 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors orbit-press"
                >
                  <Search className="w-4 h-4" />
                </button>
              )}

              {viewMode === 'server' && activeChannel && (activeChannel.type === 'text' || activeChannel.type === 'announcement') && (
                <button
                  type="button"
                  onClick={() => setShowPinsDrawer(!showPinsDrawer)}
                  title="Sabitlenmiş Mesajlar"
                  aria-label="Sabitlenmiş Mesajlar"
                  className={`w-9 h-9 rounded-xl border flex items-center justify-center transition-colors orbit-press ${
                    showPinsDrawer
                      ? 'bg-amber-500/15 border-amber-500/40 text-amber-500 dark:text-amber-400'
                      : 'border-transparent hover:border-slate-200/80 dark:hover:border-[#29293D] text-slate-500 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#19192A]'
                  }`}
                >
                  <Pin className="w-4 h-4" />
                </button>
              )}

              {viewMode === 'server' && (
                <button
                  type="button"
                  onClick={() => setShowMembersDrawer(!showMembersDrawer)}
                  title="Üye Listesi"
                  aria-label="Üye Listesi"
                  className={`h-9 px-2.5 rounded-xl border flex items-center justify-center gap-1.5 transition-colors orbit-press ${
                    showMembersDrawer
                      ? 'bg-[#7C3AED]/15 border-[#A855F7]/40 text-[#7C3AED] dark:text-[#C084FC]'
                      : 'border-transparent hover:border-slate-200/80 dark:hover:border-[#29293D] text-slate-500 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#19192A]'
                  }`}
                >
                  <Users className="w-4 h-4 shrink-0" />
                  {members.length > 0 && (
                    <span className="font-mono text-[11px] font-semibold tabular-nums">
                      {members.length}
                    </span>
                  )}
                </button>
              )}
            </div>
          </header>

          {/* Compact Hub Navigation Bar (Shown only on non-server hub pages to keep sidebar clean) */}
          {viewMode !== 'server' && !conversationId && (
            <div className="px-2.5 sm:px-4 py-1.5 border-b border-slate-200/80 dark:border-[#1E2030] bg-[#F7F8FC]/90 dark:bg-[#0D0E17] flex items-center gap-1 overflow-x-auto no-scrollbar shrink-0">
              {[
                { path: '/channels/@me', mode: 'home', label: 'Arkadaşlar', icon: Users },
                { path: '/tasks', mode: 'tasks', label: 'Görevler', icon: Target },
                { path: '/market', mode: 'market', label: 'Market', icon: ShoppingBag },
                { path: '/wallet', mode: 'wallet', label: 'Cüzdan', icon: Wallet },
                { path: '/leaderboard', mode: 'leaderboard', label: 'Sıralama', icon: Trophy },
                { path: '/discover', mode: 'discover', label: 'Keşfet', icon: Compass },
              ].map((hubItem) => {
                const HubIcon = hubItem.icon;
                const active = viewMode === hubItem.mode;
                return (
                  <button
                    key={hubItem.path}
                    type="button"
                    onClick={() => navigate(hubItem.path)}
                    className={`h-8 px-3 rounded-lg text-xs font-medium whitespace-nowrap flex items-center gap-1.5 transition-colors shrink-0 orbit-press ${
                      active
                        ? 'bg-[#7C3AED] text-white font-semibold shadow-sm'
                        : 'text-slate-600 dark:text-[#A1A1B5] hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-[#191A2B]'
                    }`}
                  >
                    <HubIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>{hubItem.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Body Content + Responsive Right Drawers */}
          <div className="flex-1 flex min-h-0 relative">
            <div className="flex-1 flex flex-col min-w-0 min-h-0">
              {activeDmCall && (
                <div className="h-[55%] border-b border-slate-800">
                  <VoiceStageView
                    mode="dm_call"
                    roomId={activeDmCall.conversationId}
                    roomTitle={`${activeDmCall.peerName} ile Görüşme`}
                    participants={activeDmCall.participants}
                    initialWithVideo={activeDmCall.withVideo}
                    onLeft={() => setActiveDmCall(null)}
                  />
                </div>
              )}

              <motion.div
                key={viewMode === 'server' ? `srv-${channelId || serverId || 'none'}` : `${viewMode}-${conversationId || 'home'}`}
                initial={{ opacity: 0.92, y: 2 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.14 }}
                className="flex-1 min-h-0"
              >
                {viewMode === 'discover' && (
                  <DiscoverServersView
                    onJoined={(sid) => {
                      void loadGlobalData();
                      navigate(`/channels/${sid}`);
                    }}
                  />
                )}

                {viewMode === 'tasks' && (
                  <div className="h-full overflow-y-auto bg-[#F7F8FC] dark:bg-[#0B0B12]">
                    <TasksView />
                  </div>
                )}

                {viewMode === 'wallet' && (
                  <div className="h-full overflow-y-auto bg-[#F7F8FC] dark:bg-[#0B0B12]">
                    <WalletView />
                  </div>
                )}

                {viewMode === 'market' && (
                  <div className="h-full overflow-y-auto bg-[#F7F8FC] dark:bg-[#0B0B12]">
                    <MarketInventoryView />
                  </div>
                )}

                {viewMode === 'leaderboard' && (
                  <div className="h-full overflow-y-auto bg-[#F7F8FC] dark:bg-[#0B0B12]">
                    <LeaderboardView
                      servers={servers}
                      onOpenProfile={(uid) => setProfileModalUserId(uid)}
                    />
                  </div>
                )}

                {viewMode === 'home' && !conversationId && (
                  <div className="h-full flex flex-col min-h-0">

                    {servers.length === 0 && (
                      <div className="mx-4 sm:mx-6 mt-3 p-4 rounded-2xl border border-[#7C3AED]/30 bg-gradient-to-r from-[#7C3AED]/12 via-[#A855F7]/5 to-transparent flex flex-wrap items-center justify-between gap-3 shrink-0">
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold font-display text-slate-900 dark:text-[#F8FAFC]">
                            Henüz bir topluluğa katılmadınız
                          </h3>
                          <p className="text-xs text-slate-600 dark:text-[#A1A1B5] mt-0.5">
                            Kendi sunucunuzu kurun veya herkese açık toplulukları keşfedip sohbete başlayın.
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setCreateServerError('');
                              setCreateServerOpen(true);
                            }}
                            className="h-9 px-3.5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold transition-colors"
                          >
                            Topluluk Oluştur
                          </button>
                          <button
                            type="button"
                            onClick={() => navigate('/discover')}
                            className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A] text-xs font-semibold hover:border-[#A855F7]/60 transition-colors"
                          >
                            Keşfet
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="flex-1 min-h-0">
                      <FriendsView
                        requestedTab={friendsTabRequest}
                        onOpenDm={(cid) => {
                          void loadGlobalData();
                          navigate(`/channels/@me/${cid}`);
                        }}
                        onOpenProfile={(uid) => setProfileModalUserId(uid)}
                      />
                    </div>
                  </div>
                )}

                {viewMode === 'home' && conversationId && (
                  <MessageTimeline
                    mode="dm"
                    targetId={conversationId}
                    channelName={activeConversation?.name || undefined}
                    canAttachFiles
                    mentionCandidates={activeConversation?.members || []}
                    onOpenProfile={(uid) => setProfileModalUserId(uid)}
                    onForwardMessage={(msg) => setForwardingMessage(msg)}
                    onMessagesRead={(id) => markTargetReadLocally('dm', id)}
                  />
                )}

                {viewMode === 'server' && activeChannel && (activeChannel.type === 'text' || activeChannel.type === 'announcement') && (
                  <MessageTimeline
                    mode="channel"
                    targetId={activeChannel.id}
                    serverId={activeChannel.serverId}
                    channelName={activeChannel.name}
                    isLocked={Boolean(activeChannel.isLocked)}
                    slowmodeSeconds={activeChannel.slowmodeSeconds || 0}
                    canManageChannels={canManageChannels}
                    canSend={Boolean(canSend)}
                    canAttachFiles={canAttachFiles}
                    canPin={canPin}
                    canDeleteOthers={canDeleteOthers}
                    canEditOthers={canEditOthers}
                    mentionCandidates={members.map((m) => m.profile)}
                    mentionableRoles={roles.filter((r) => r.mentionable && !r.isDefault)}
                    memberRoleColors={memberRoleColorMap}
                    serverEmojis={serverEmojis}
                    serverOwnerId={activeServer?.ownerId}
                    serverBadgeLabel={activeServer?.customBadgeLabel}
                    serverBadgeColor={activeServer?.customBadgeColor}
                    onChannelUpdated={() => {
                      if (activeServer) void loadServerDetail(activeServer.id);
                    }}
                    onOpenBotProfile={() => setBotProfileModalOpen(true)}
                    onOpenProfile={(uid) => setProfileModalUserId(uid)}
                    onOpenThread={(tid) => setActiveThreadId(tid)}
                    onForwardMessage={(msg) => setForwardingMessage(msg)}
                    onMessagesRead={(id) => markTargetReadLocally('channel', id, activeChannel.serverId)}
                  />
                )}

                {viewMode === 'server' && activeChannel && activeChannel.type === 'forum' && (
                  <ForumView
                    channelId={activeChannel.id}
                    channelName={activeChannel.name}
                    canSend={Boolean(canSend)}
                    canModerate={canPin}
                    onOpenProfile={(uid) => setProfileModalUserId(uid)}
                  />
                )}

                {viewMode === 'server' && activeChannel && activeChannel.type === 'voice' && (
                  <VoiceStageView
                    mode="channel"
                    roomId={activeChannel.id}
                    roomTitle={activeChannel.name}
                    serverId={activeServer?.id}
                    serverName={activeServer?.name}
                    isStage={Boolean(activeChannel.isStage)}
                    participants={voiceParticipants[activeChannel.id] || []}
                    canSpeak={Boolean(isOwner || myPermissions.includes('SPEAK_VOICE'))}
                    canScreenShare={Boolean(isOwner || myPermissions.includes('SCREEN_SHARE'))}
                    canMuteOthers={Boolean(isOwner || myPermissions.includes('MUTE_MEMBERS'))}
                    onLeft={() => {}}
                  />
                )}

                {viewMode === 'server' && !activeChannel && (
                  <div className="h-full flex items-center justify-center text-sm text-slate-400 p-6">
                    Görüntülenecek bir kanal seçin veya yeni bir kanal oluşturun.
                  </div>
                )}
              </motion.div>
            </div>

            {viewMode === 'server' && activeThreadId && (
              <ThreadDrawer
                threadId={activeThreadId}
                canPin={canPin}
                onClose={() => setActiveThreadId(null)}
                onOpenProfile={(uid) => setProfileModalUserId(uid)}
              />
            )}

            {/* Pinned Messages Drawer (Overlay on < lg, Docked on lg+) */}
            {showPinsDrawer && (
              <>
                <div
                  onClick={() => setShowPinsDrawer(false)}
                  className="fixed inset-0 z-30 bg-black/40 lg:hidden"
                />
                <aside className="fixed right-0 top-14 bottom-0 z-40 w-72 lg:static lg:z-auto border-l border-slate-200 dark:border-[#29293D] bg-[#F2F4F9] dark:bg-[#151522] p-3 overflow-y-auto shrink-0 shadow-2xl lg:shadow-none animate-orbit-drawer-right">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-[#29293D] mb-3">
                    <span className="text-xs font-bold">Sabitlenmiş Mesajlar</span>
                    <button type="button" onClick={() => setShowPinsDrawer(false)} className="text-slate-400 hover:text-white">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  {pinnedMessages.length === 0 ? (
                    <p className="text-xs text-slate-400 dark:text-[#A1A1B5] text-center py-8">Sabitlenmiş mesaj yok.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {pinnedMessages.map((pm) => (
                        <div key={pm.id} className="p-2.5 rounded-xl bg-white dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] text-xs space-y-1">
                          <p className="font-semibold">{pm.author.displayName}</p>
                          <p className="text-slate-500 dark:text-[#A1A1B5] break-words">{pm.content}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </aside>
              </>
            )}

            {/* Members Drawer (Responsive: Overlay on < lg, Docked on lg+) */}
            {viewMode === 'server' && showMembersDrawer && (
              <>
                <div
                  onClick={() => setShowMembersDrawer(false)}
                  className="fixed inset-0 z-30 bg-black/40 lg:hidden"
                />
                <aside className="fixed right-0 top-14 bottom-0 z-40 w-64 lg:static lg:z-auto lg:w-60 border-l border-slate-200 dark:border-[#29293D] bg-[#F2F4F9] dark:bg-[#151522] p-3 overflow-y-auto shrink-0 space-y-4 shadow-2xl lg:shadow-none animate-orbit-drawer-right">
                  <div className="flex items-center justify-between lg:hidden pb-2 border-b border-slate-200 dark:border-[#29293D]">
                    <span className="text-xs font-bold">Sunucu Üyeleri ({members.length})</span>
                    <button type="button" onClick={() => setShowMembersDrawer(false)} className="text-slate-400">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  {groupedMemberSections.map((section) => (
                    <div key={section.id} className="space-y-1">
                      <p
                        className="px-2 text-[11px] font-semibold tracking-wide flex items-center gap-1.5"
                        style={section.color ? { color: section.color } : undefined}
                      >
                        {section.icon && <span>{section.icon}</span>}
                        <span className={section.color ? '' : 'text-slate-500 dark:text-slate-400'}>
                          {section.title} — {section.members.length}
                        </span>
                      </p>
                      <div className="space-y-0.5">
                        {section.members.map((m) => {
                          const isOffline = m.profile.status === 'offline';
                          const nameColor = memberRoleColorMap[m.userId];
                          const topIconRole = m.roleIds
                            .map((rid) => roleById.get(rid))
                            .filter((r): r is Role => Boolean(r && !r.isDefault && r.icon))
                            .sort((a, b) => b.position - a.position)[0];
                          const menuOpen = openMemberMenuId === m.userId;
                          return (
                            <div
                              key={m.userId}
                              onContextMenu={(e) => {
                                e.preventDefault();
                                setOpenMemberMenuId(menuOpen ? null : m.userId);
                              }}
                              onTouchStart={(e) => {
                                const touch = e.touches[0];
                                if (!touch) return;
                                memberLongPressStartRef.current = { x: touch.clientX, y: touch.clientY };
                                if (memberLongPressTimerRef.current) window.clearTimeout(memberLongPressTimerRef.current);
                                memberLongPressTimerRef.current = window.setTimeout(() => {
                                  suppressMemberClickRef.current = true;
                                  setOpenMemberMenuId(m.userId);
                                }, 420);
                              }}
                              onTouchMove={(e) => {
                                if (!memberLongPressStartRef.current || !memberLongPressTimerRef.current) return;
                                const touch = e.touches[0];
                                if (!touch) return;
                                const dist = Math.hypot(
                                  touch.clientX - memberLongPressStartRef.current.x,
                                  touch.clientY - memberLongPressStartRef.current.y
                                );
                                if (dist > 8) {
                                  window.clearTimeout(memberLongPressTimerRef.current);
                                  memberLongPressTimerRef.current = null;
                                }
                              }}
                              onTouchEnd={() => {
                                if (memberLongPressTimerRef.current) {
                                  window.clearTimeout(memberLongPressTimerRef.current);
                                  memberLongPressTimerRef.current = null;
                                }
                              }}
                              onTouchCancel={() => {
                                if (memberLongPressTimerRef.current) {
                                  window.clearTimeout(memberLongPressTimerRef.current);
                                  memberLongPressTimerRef.current = null;
                                }
                              }}
                              className={`group relative flex items-center gap-1 rounded-xl hover:bg-slate-200/70 dark:hover:bg-[#19192A] transition-colors ${
                                isOffline ? 'opacity-60 hover:opacity-100' : ''
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  if (suppressMemberClickRef.current) {
                                    suppressMemberClickRef.current = false;
                                    return;
                                  }
                                  setOpenMemberMenuId(null);
                                  setProfileModalUserId(m.userId);
                                }}
                                className="flex-1 min-w-0 px-2 py-1.5 flex items-center gap-2.5 text-left"
                              >
                                <UserAvatar
                                  src={m.profile.avatarUrl}
                                  name={m.profile.displayName}
                                  status={m.profile.status}
                                  frame={m.profile.avatarFrame}
                                  size="sm"
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1">
                                    {topIconRole?.icon && (
                                      <span title={topIconRole.name} className="text-[11px] shrink-0">
                                        {topIconRole.icon}
                                      </span>
                                    )}
                                    <p
                                      className="text-xs font-medium truncate"
                                      style={nameColor ? { color: nameColor } : undefined}
                                    >
                                      {m.nickname || m.profile.displayName}
                                    </p>
                                    {m.profile.isBot && <BotBadge verified={m.profile.isVerifiedBot} />}
                                    {activeServer?.ownerId === m.userId && (
                                      <Crown className="w-3 h-3 text-amber-400 shrink-0" aria-label="Sunucu Sahibi" />
                                    )}
                                  </div>
                                  {m.profile.customStatus && (
                                    <p className="text-[10px] text-slate-400 truncate">{m.profile.customStatus}</p>
                                  )}
                                </div>
                              </button>

                              {menuOpen && (
                                <>
                                  <div
                                    className="fixed inset-0 z-30"
                                    onClick={() => setOpenMemberMenuId(null)}
                                    aria-hidden="true"
                                  />
                                  <div className="absolute right-1 top-10 z-40 w-48 rounded-xl bg-white dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] shadow-2xl p-1 text-xs space-y-0.5">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMemberMenuId(null);
                                        setProfileModalUserId(m.userId);
                                      }}
                                      className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-[#222238]"
                                    >
                                      Profili & İzinleri Gör
                                    </button>
                                    {m.userId === 'bot-orbit-official' && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setOpenMemberMenuId(null);
                                            setBotProfileModalOpen(true);
                                          }}
                                          className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-[#222238] text-[#C084FC]"
                                        >
                                          Resmî Bot Profili
                                        </button>
                                        {activeServer && (isOwner || myPermissions.includes('MANAGE_SERVER')) && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setOpenMemberMenuId(null);
                                              setBotPanelServerId(activeServer.id);
                                            }}
                                            className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-[#222238] text-[#A855F7]"
                                          >
                                            Bot Yönetim Paneli
                                          </button>
                                        )}
                                      </>
                                    )}
                                    {activeServer &&
                                      m.userId !== me?.userId &&
                                      m.userId !== activeServer.ownerId &&
                                      (isOwner ||
                                        myPermissions.includes('MUTE_MEMBERS') ||
                                        myPermissions.includes('KICK_MEMBERS') ||
                                        myPermissions.includes('BAN_MEMBERS') ||
                                        myPermissions.includes('MANAGE_MEMBERS')) && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setOpenMemberMenuId(null);
                                            setProfileModalUserId(m.userId);
                                          }}
                                          className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-[#EF4444]/10 text-[#F59E0B]"
                                        >
                                          Moderasyon & Cezalar
                                        </button>
                                      )}
                                  </div>
                                </>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </aside>
              </>
            )}
          </div>
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (only when not inside an active DM/channel room so composer stays clear) */}
      {!conversationId && !channelId && (
        <nav
          aria-label="Mobil alt gezinme"
          className="md:hidden shrink-0 bg-white/95 dark:bg-[#10111B]/95 backdrop-blur-md border-t border-slate-200 dark:border-[#29293D] px-2 pt-1 pb-safe grid grid-cols-5 gap-1 z-30"
        >
          <button
            type="button"
            onClick={() => {
              setMobileNavOpen(false);
              navigate('/channels/@me');
            }}
            className={`min-h-[48px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
              viewMode === 'home' ? 'text-[#7C3AED] dark:text-[#C084FC]' : 'text-slate-500 dark:text-[#A1A1B5]'
            }`}
          >
            <Home className="w-5 h-5" />
            <span>Ana Sayfa</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (viewMode !== 'home') navigate('/channels/@me');
              setMobileNavOpen(true);
            }}
            className="min-h-[48px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-slate-500 dark:text-[#A1A1B5] hover:text-[#C084FC] transition-colors"
          >
            <MessageSquare className="w-5 h-5" />
            <span>Mesajlar</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            className={`min-h-[48px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
              viewMode === 'server' || viewMode === 'discover'
                ? 'text-[#7C3AED] dark:text-[#C084FC]'
                : 'text-slate-500 dark:text-[#A1A1B5]'
            }`}
          >
            <Compass className="w-5 h-5" />
            <span>Sunucular</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileNotifSheetOpen(true)}
            className="relative min-h-[48px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-slate-500 dark:text-[#A1A1B5] hover:text-[#C084FC] transition-colors"
          >
            <div className="relative">
              <Bell className="w-5 h-5" />
              {unreadNotifCount > 0 && (
                <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-[#EF4444] ring-2 ring-white dark:ring-[#10111B]" />
              )}
            </div>
            <span>Bildirimler</span>
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="min-h-[48px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-slate-500 dark:text-[#A1A1B5] hover:text-[#C084FC] transition-colors"
          >
            <User className="w-5 h-5" />
            <span>Profil</span>
          </button>
        </nav>
      )}

      {/* Mobile Notifications Sheet */}
      {mobileNotifSheetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4 md:hidden"
          onClick={() => setMobileNotifSheetOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#151522] border-t sm:border border-slate-200 dark:border-[#29293D] p-5 pb-safe space-y-3 shadow-2xl max-h-[75dvh] flex flex-col"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-[#29293D] pb-3">
              <span className="font-display font-bold text-sm">Bildirimler ({unreadNotifCount})</span>
              <div className="flex items-center gap-3 text-xs">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await apiFetch('/notifications/read-all', { method: 'POST' });
                      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
                    } catch {
                      showToast('Bildirimler güncellenemedi.', 'error');
                    }
                  }}
                  className="text-[#7C3AED] dark:text-[#C084FC] font-medium"
                >
                  Tümünü Okundu Yap
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await apiFetch('/notifications', { method: 'DELETE' });
                      setNotifications([]);
                    } catch {
                      showToast('Bildirimler temizlenemedi.', 'error');
                    }
                  }}
                  className="text-slate-400 hover:text-[#EF4444]"
                >
                  Temizle
                </button>
                <button type="button" onClick={() => setMobileNotifSheetOpen(false)} className="text-slate-400">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-[#29293D]">
              {notifications.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-400 dark:text-[#A1A1B5]">
                  Henüz bildirim bulunmuyor.
                </p>
              ) : (
                notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`flex items-start gap-2 p-3 text-xs rounded-xl hover:bg-slate-50 dark:hover:bg-[#19192A] ${
                      !n.isRead ? 'bg-[#7C3AED]/10' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={async () => {
                        if (!n.isRead) {
                          try {
                            await apiFetch(`/notifications/${n.id}/read`, { method: 'POST' });
                            setNotifications((prev) =>
                              prev.map((item) => (item.id === n.id ? { ...item, isRead: true } : item))
                            );
                          } catch {
                            // ignore read mark failure
                          }
                        }
                        setMobileNotifSheetOpen(false);
                        if (n.link) navigate(n.link);
                      }}
                      className="flex-1 min-w-0 text-left"
                    >
                      <p className="font-semibold">{n.title}</p>
                      <p className="text-slate-500 dark:text-[#A1A1B5] mt-0.5">{n.body}</p>
                    </button>
                    <button
                      type="button"
                      title="Bildirimi sil"
                      aria-label="Bildirimi sil"
                      onClick={async (e) => {
                        e.stopPropagation();
                        try {
                          await apiFetch(`/notifications/${n.id}`, { method: 'DELETE' });
                          setNotifications((prev) => prev.filter((item) => item.id !== n.id));
                        } catch {
                          showToast('Bildirim silinemedi.', 'error');
                        }
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Create / Join Server Multi-Step Modal */}
      {createServerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
          onClick={closeCreateServerModal}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#151522] text-[#F8FAFC] border border-[#29293D] shadow-2xl max-h-[92dvh] overflow-y-auto animate-orbit-pop"
          >
            {createServerStep === 'overview' && (
              <div className="p-5 sm:p-6 space-y-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <h3 className="text-xl font-bold font-display text-[#F8FAFC]">Sunucunu Oluştur</h3>
                    <p className="text-xs sm:text-sm text-[#A1A1B5] leading-relaxed">
                      Sunucun, arkadaşlarınla ve topluluğunla bir arada vakit geçirebileceğin yerdir. Kendi sunucunu oluştur ve sohbete başla.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={closeCreateServerModal}
                    aria-label="Kapat"
                    className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#A1A1B5] hover:text-white hover:bg-[#1E1F32] transition-colors shrink-0"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Kendim Oluşturayım */}
                <button
                  type="button"
                  onClick={() => handleSelectCreateTemplate('blank')}
                  className="w-full min-h-[60px] p-3.5 rounded-2xl border border-[#7C3AED]/45 bg-[#7C3AED]/12 hover:bg-[#7C3AED]/20 hover:border-[#A855F7] flex items-center justify-between gap-3 text-left transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-[#7C3AED] text-white flex items-center justify-center shrink-0">
                      <Sparkles className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#F8FAFC]">Kendim Oluşturayım</p>
                      <p className="text-xs text-[#A1A1B5] truncate">Sıfırdan kendi kanallarını ve düzenini kur</p>
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 text-[#C084FC] shrink-0" />
                </button>

                {/* Şablonlar */}
                <div className="space-y-2.5">
                  <p className="text-xs font-semibold text-[#A1A1B5]">Bir şablon kullanarak başla</p>
                  <div className="space-y-2">
                    {CREATE_FLOW_TEMPLATE_IDS.map((tid) => {
                      const tpl = SERVER_TEMPLATES[tid];
                      const TplIcon =
                        tid === 'gaming'
                          ? Gamepad2
                          : tid === 'school_club'
                            ? GraduationCap
                            : tid === 'study'
                              ? BookOpen
                              : tid === 'friends'
                                ? Users
                                : tid === 'artists_creators'
                                  ? Palette
                                  : MapPin;
                      const iconTint =
                        tid === 'gaming'
                          ? 'bg-[#7C3AED]/20 text-[#C084FC]'
                          : tid === 'school_club'
                            ? 'bg-sky-500/15 text-sky-400'
                            : tid === 'study'
                              ? 'bg-emerald-500/15 text-emerald-400'
                              : tid === 'friends'
                                ? 'bg-pink-500/15 text-pink-400'
                                : tid === 'artists_creators'
                                  ? 'bg-amber-500/15 text-amber-400'
                                  : 'bg-teal-500/15 text-teal-400';

                      return (
                        <button
                          key={tid}
                          type="button"
                          onClick={() => handleSelectCreateTemplate(tid)}
                          className="w-full min-h-[56px] px-3.5 py-2.5 rounded-2xl border border-[#29293D] bg-[#19192A] hover:bg-[#202136] hover:border-[#A855F7]/60 flex items-center justify-between gap-3 text-left transition-colors"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${iconTint}`}>
                              <TplIcon className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-[#F8FAFC] truncate">{tpl.title}</p>
                              <p className="text-[11px] text-[#A1A1B5] truncate">{tpl.description}</p>
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-[#A1A1B5] shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Zaten davetin var mı? */}
                <div className="pt-3 border-t border-[#29293D] space-y-2.5 text-center">
                  <p className="text-sm font-semibold text-[#F8FAFC]">Zaten davetin var mı?</p>
                  <button
                    type="button"
                    onClick={() => {
                      setInviteLookupError('');
                      setCreateServerStep('join_input');
                    }}
                    className="w-full min-h-[44px] px-4 rounded-xl bg-[#24253B] hover:bg-[#2E304B] border border-[#323452] text-[#F8FAFC] text-sm font-semibold transition-colors"
                  >
                    Bir Sunucuya Katıl
                  </button>
                </div>
              </div>
            )}

            {createServerStep === 'customize' && (
              <form noValidate onSubmit={handleCreateServer} className="p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCreateServerError('');
                      setCreateServerStep('overview');
                    }}
                    className="min-h-[40px] px-2.5 -ml-2 rounded-xl flex items-center gap-1.5 text-xs font-semibold text-[#A1A1B5] hover:text-white hover:bg-[#1E1F32] transition-colors"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Geri</span>
                  </button>
                  <button
                    type="button"
                    onClick={closeCreateServerModal}
                    aria-label="Kapat"
                    className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#A1A1B5] hover:text-white hover:bg-[#1E1F32] transition-colors"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="space-y-1">
                  <h3 className="text-lg font-bold font-display text-[#F8FAFC]">
                    {newServerTemplate === 'blank'
                      ? 'Sunucunu Özelleştir'
                      : `${SERVER_TEMPLATES[newServerTemplate].title} Sunucusunu Kur`}
                  </h3>
                  <p className="text-xs text-[#A1A1B5]">
                    {SERVER_TEMPLATES[newServerTemplate].description}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#A1A1B5]">Sunucu Adı</label>
                  <input
                    type="text"
                    value={newServerName}
                    onChange={(e) => {
                      setNewServerName(e.target.value);
                      if (createServerError) setCreateServerError('');
                    }}
                    placeholder="ör. Orbit Topluluğu"
                    aria-invalid={Boolean(createServerError)}
                    className={`w-full h-11 px-3.5 rounded-xl bg-[#19192A] border ${
                      createServerError ? 'border-[#EF4444]' : 'border-[#29293D] focus:border-[#A855F7]'
                    } text-sm text-[#F8FAFC] outline-none`}
                  />
                  {createServerError && (
                    <p role="alert" className="text-xs text-[#EF4444]">
                      {createServerError}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#A1A1B5]">Açıklama (İsteğe Bağlı)</label>
                  <textarea
                    rows={2}
                    value={newServerDesc}
                    onChange={(e) => setNewServerDesc(e.target.value)}
                    placeholder="Bu topluluk ne hakkında?"
                    className="w-full p-3 rounded-xl bg-[#19192A] border border-[#29293D] focus:border-[#A855F7] text-sm text-[#F8FAFC] outline-none resize-none"
                  />
                </div>

                {/* Örnek Kanallar Önizlemesi */}
                <div className="rounded-xl border border-[#29293D] bg-[#10111B] p-3.5 space-y-2">
                  <p className="text-xs font-semibold text-[#C084FC]">Oluşturulacak Örnek Kanallar</p>
                  <div className="space-y-1.5 max-h-32 overflow-y-auto pr-1">
                    {SERVER_TEMPLATES[newServerTemplate].categories.map((cat) => (
                      <div key={cat.name} className="space-y-1">
                        <p className="text-[11px] font-semibold text-[#A1A1B5]">{cat.name}</p>
                        <div className="grid grid-cols-2 gap-1">
                          {cat.channels.map((ch) => (
                            <div
                              key={`${cat.name}-${ch.name}`}
                              className="flex items-center gap-1.5 text-xs text-[#E2E8F0] truncate"
                            >
                              {ch.type === 'voice' ? (
                                <Volume2 className="w-3.5 h-3.5 text-[#A855F7] shrink-0" />
                              ) : ch.type === 'announcement' ? (
                                <Megaphone className="w-3.5 h-3.5 text-[#C084FC] shrink-0" />
                              ) : (
                                <Hash className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
                              )}
                              <span className="truncate">{ch.name}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <label className="flex items-center gap-2.5 text-xs text-[#CBD5E1] cursor-pointer min-h-[36px]">
                  <input
                    type="checkbox"
                    checked={newServerPublic}
                    onChange={(e) => setNewServerPublic(e.target.checked)}
                    className="accent-[#7C3AED] w-4 h-4 rounded"
                  />
                  <span>Sunucu Keşfinde herkese açık listelensin</span>
                </label>

                <div className="flex items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setCreateServerStep('overview')}
                    className="min-h-[44px] px-4 rounded-xl border border-[#29293D] bg-[#19192A] hover:bg-[#222238] text-sm font-medium text-[#CBD5E1] transition-colors"
                  >
                    Geri
                  </button>
                  <button
                    type="submit"
                    disabled={createServerBusy}
                    className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-60 text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2"
                  >
                    {createServerBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>{createServerBusy ? 'Oluşturuluyor...' : 'Sunucuyu Oluştur'}</span>
                  </button>
                </div>
              </form>
            )}

            {createServerStep === 'join_input' && (
              <form noValidate onSubmit={handleLookupInvite} className="p-5 sm:p-6 space-y-5">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setInviteLookupError('');
                      setCreateServerStep('overview');
                    }}
                    className="min-h-[40px] px-2.5 -ml-2 rounded-xl flex items-center gap-1.5 text-xs font-semibold text-[#A1A1B5] hover:text-white hover:bg-[#1E1F32] transition-colors"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Geri</span>
                  </button>
                  <button
                    type="button"
                    onClick={closeCreateServerModal}
                    aria-label="Kapat"
                    className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#A1A1B5] hover:text-white hover:bg-[#1E1F32] transition-colors"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="space-y-1.5 text-center">
                  <h3 className="text-xl font-bold font-display text-[#F8FAFC]">Var olan bir sunucuya katıl</h3>
                  <p className="text-xs sm:text-sm text-[#A1A1B5]">
                    Var olan bir sunucuya katılmak için aşağıya bir davet bağlantısı veya kodu gir.
                  </p>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-semibold text-[#CBD5E1]">Davet Bağlantısı</label>
                  <input
                    type="text"
                    autoFocus
                    value={inviteJoinInput}
                    onChange={(e) => {
                      setInviteJoinInput(e.target.value);
                      if (inviteLookupError) setInviteLookupError('');
                    }}
                    placeholder="https://orbitchat.ai.studio/hTKzmak"
                    aria-invalid={Boolean(inviteLookupError)}
                    className={`w-full h-11 px-3.5 rounded-xl bg-[#10111B] border ${
                      inviteLookupError ? 'border-[#EF4444]' : 'border-[#29293D] focus:border-[#A855F7]'
                    } text-sm text-[#F8FAFC] outline-none`}
                  />
                  {inviteLookupError && (
                    <p role="alert" className="text-xs text-[#EF4444]">
                      {inviteLookupError}
                    </p>
                  )}
                </div>

                <div className="rounded-xl border border-[#29293D] bg-[#10111B] p-3.5 space-y-1.5">
                  <p className="text-xs font-semibold text-[#A1A1B5]">Davetler şuna benzer:</p>
                  <div className="space-y-1 text-xs font-mono text-[#C084FC]">
                    <p>hTKzmak</p>
                    <p>https://orbitchat.ai.studio/hTKzmak</p>
                    <p>orbitchat.ai.studio/hTKzmak</p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setInviteLookupError('');
                      setCreateServerStep('overview');
                    }}
                    className="min-h-[44px] px-4 rounded-xl border border-[#29293D] bg-[#19192A] hover:bg-[#222238] text-sm font-medium text-[#CBD5E1] transition-colors"
                  >
                    Geri
                  </button>
                  <button
                    type="submit"
                    disabled={inviteLookupLoading}
                    className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-60 text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2"
                  >
                    {inviteLookupLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>{inviteLookupLoading ? 'Kontrol Ediliyor...' : 'Davet Bağlantısıyla Katıl'}</span>
                  </button>
                </div>
              </form>
            )}

            {createServerStep === 'join_preview' && (
              <InvitePreviewCard
                invite={invitePreview}
                loading={inviteLookupLoading}
                error={inviteLookupError}
                accepting={inviteJoinAccepting}
                onAccept={() => void handleAcceptInvitePreview()}
                onDecline={closeCreateServerModal}
                onRetry={() => {
                  setInviteLookupError('');
                  setCreateServerStep('join_input');
                }}
              />
            )}
          </div>
        </div>
      )}

      {/* Discord-style Create Channel / Category Modal */}
      {quickChannelOpen && activeServer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
          onClick={() => {
            setQuickChannelError('');
            setQuickChannelOpen(false);
          }}
        >
          <motion.form
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.16 }}
            noValidate
            onSubmit={handleQuickCreateChannel}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl bg-white dark:bg-[#151522] border border-slate-200 dark:border-[#29293D] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold font-display">Kanal veya Kategori Oluştur</h3>
                <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">{activeServer.name}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setQuickChannelError('');
                  setQuickChannelOpen(false);
                }}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#19192A]"
              >
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5]">
                Kanal Türü
              </label>
              <div className="space-y-1.5">
                {[
                  {
                    id: 'text',
                    label: 'Metin Kanalı',
                    desc: 'Mesaj, görsel, GIF, anket ve alt başlık paylaşın.',
                    icon: Hash,
                  },
                  {
                    id: 'voice',
                    label: 'Ses / Sahne Kanalı',
                    desc: 'Sesli sohbet, ekran yayını, mini oyun ve beyaz tahta.',
                    icon: Volume2,
                  },
                  {
                    id: 'forum',
                    label: 'Forum Kanalı',
                    desc: 'Düzenli konular, sorular ve tartışma başlıkları açın.',
                    icon: MessageSquare,
                  },
                  {
                    id: 'announcement',
                    label: 'Duyuru Kanalı',
                    desc: 'Topluluğa önemli haber ve güncellemeleri duyurun.',
                    icon: Megaphone,
                  },
                  {
                    id: 'category',
                    label: 'Kategori',
                    desc: 'Kanalları gruplamak için yeni bir bölüm başlığı oluşturun.',
                    icon: FolderKanban,
                  },
                ].map((opt) => {
                  const Icon = opt.icon;
                  const active = quickChannelType === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setQuickChannelType(opt.id as typeof quickChannelType)}
                      className={`w-full p-2.5 rounded-xl border text-left flex items-center gap-3 transition-colors ${
                        active
                          ? 'border-[#A855F7] bg-[#7C3AED]/15 text-slate-900 dark:text-white'
                          : 'border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#10111B] text-slate-600 dark:text-[#A1A1B5] hover:border-[#A855F7]/40'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#C084FC]' : 'text-slate-400'}`} />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold">{opt.label}</p>
                        <p className="text-[11px] opacity-80 truncate">{opt.desc}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {quickChannelType !== 'category' && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-500 dark:text-[#A1A1B5]">Kategori</label>
                <select
                  value={quickChannelParentId}
                  onChange={(e) => setQuickChannelParentId(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-slate-100 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] text-xs outline-none focus:border-[#A855F7]"
                >
                  <option value="">Kategorisiz</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-500 dark:text-[#A1A1B5]">
                {quickChannelType === 'category' ? 'Kategori Adı' : 'Kanal Adı'}
              </label>
              <input
                type="text"
                value={quickChannelName}
                onChange={(e) => {
                  setQuickChannelName(e.target.value);
                  if (quickChannelError) setQuickChannelError('');
                }}
                placeholder={quickChannelType === 'category' ? 'ör. OYUN ODALARI' : 'ör. genel-sohbet'}
                aria-invalid={Boolean(quickChannelError)}
                className={`w-full h-10 px-3 rounded-xl bg-slate-100 dark:bg-[#19192A] border outline-none ${
                  quickChannelError
                    ? 'border-[#EF4444]'
                    : 'border-slate-200 dark:border-[#29293D] focus:border-[#A855F7]'
                } text-sm`}
              />
              {quickChannelError && (
                <p role="alert" className="text-xs text-[#EF4444]">
                  {quickChannelError}
                </p>
              )}
            </div>

            {quickChannelType !== 'category' && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-500 dark:text-[#A1A1B5]">
                  Kanal Konusu (Opsiyonel)
                </label>
                <input
                  type="text"
                  value={quickChannelTopic}
                  onChange={(e) => setQuickChannelTopic(e.target.value)}
                  placeholder="Üyelerin kanal hakkında bilmesi gerekenler..."
                  className="w-full h-9 px-3 rounded-xl bg-slate-100 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] text-xs outline-none focus:border-[#A855F7]"
                />
              </div>
            )}

            {quickChannelType === 'voice' && (
              <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#10111B] cursor-pointer text-xs">
                <span className="flex items-center gap-2 font-medium text-[#C084FC]">
                  <Radio className="w-4 h-4" />
                  Sahne Modu (Konuşmacılar & El Kaldırma)
                </span>
                <input
                  type="checkbox"
                  checked={quickChannelIsStage}
                  onChange={(e) => setQuickChannelIsStage(e.target.checked)}
                />
              </label>
            )}

            {quickChannelType !== 'category' && (
              <div className="space-y-2">
                <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#10111B] cursor-pointer text-xs">
                  <span className="flex items-center gap-2 font-medium">
                    <Lock className="w-4 h-4 text-slate-400" />
                    Özel Kanal (Yalnızca seçili roller)
                  </span>
                  <input
                    type="checkbox"
                    checked={quickChannelIsPrivate}
                    onChange={(e) => setQuickChannelIsPrivate(e.target.checked)}
                  />
                </label>
                {quickChannelIsPrivate && roles.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 p-2.5 rounded-xl bg-slate-50 dark:bg-[#10111B] border border-slate-200 dark:border-[#29293D]">
                    {roles.map((r) => {
                      const checked = quickChannelRoleIds.includes(r.id);
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() =>
                            setQuickChannelRoleIds((prev) =>
                              checked ? prev.filter((id) => id !== r.id) : [...prev, r.id]
                            )
                          }
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1.5 transition-colors ${
                            checked
                              ? 'border-[#A855F7] bg-[#7C3AED]/20 text-[#C084FC]'
                              : 'border-slate-200 dark:border-[#29293D] text-slate-500 dark:text-[#A1A1B5]'
                          }`}
                        >
                          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: r.color }} />
                          {r.name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <button
              type="submit"
              className="w-full h-10 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-sm font-semibold transition-colors"
            >
              {quickChannelType === 'category' ? 'Kategoriyi Oluştur' : 'Kanalı Oluştur'}
            </button>
          </motion.form>
        </div>
      )}

      {settingsOpen && (
        <SettingsModal
          initialTab={settingsInitialTab}
          initialProfileScope={settingsProfileScope}
          initialProfileServerId={settingsProfileServerId}
          onClose={() => {
            setSettingsOpen(false);
            setSettingsInitialTab(undefined);
            setSettingsProfileScope('global');
            setSettingsProfileServerId(undefined);
          }}
          onServerProfileSaved={(sid) => {
            if (activeServer?.id === sid) void loadServerDetail(sid);
          }}
          onOpenBadges={() => setBadgeCatalogOpen(true)}
          onOpenAchievements={() => setAchievementsModalOpen(true)}
          onOpenNitro={() => setNitroModalOpen(true)}
          onOpenAdminPanel={
            me?.isFounder
              ? () => {
                  setSettingsOpen(false);
                  navigate('/founder');
                }
              : undefined
          }
        />
      )}

      {achievementsModalOpen && (
        <AchievementsModal
          onClose={() => setAchievementsModalOpen(false)}
          onOpenBadgeCatalog={() => setBadgeCatalogOpen(true)}
        />
      )}

      {nitroModalOpen && (
        <NitroModal
          activeServerId={activeServer?.id}
          activeServerName={activeServer?.name}
          onClose={() => setNitroModalOpen(false)}
          onServerUpdated={() => {
            if (activeServer?.id) {
              void loadServerDetail(activeServer.id);
            }
            void loadGlobalData();
          }}
        />
      )}

      {badgeCatalogOpen && <BadgeCatalogModal onClose={() => setBadgeCatalogOpen(false)} />}

      {commandPaletteOpen && (
        <CommandPaletteModal
          servers={servers}
          channels={channels}
          activeServer={activeServer}
          conversations={conversations}
          onClose={() => setCommandPaletteOpen(false)}
          onNavigate={(p) => navigate(p)}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenMyProfile={() => me && setProfileModalUserId(me.userId)}
          onOpenBadgeCatalog={() => setBadgeCatalogOpen(true)}
          onOpenCreateServer={() => setCreateServerOpen(true)}
          onToggleTheme={() => void handleToggleTheme()}
        />
      )}

      {serverSettingsOpen && activeServer && (
        <ServerSettingsModal
          server={activeServer}
          channels={channels}
          roles={roles}
          members={members}
          bans={bans}
          myPermissions={myPermissions}
          initialTab={serverSettingsInitialTab}
          onOpenNitroModal={() => setNitroModalOpen(true)}
          onOpenBotProfile={() => setBotProfileModalOpen(true)}
          onOpenBotPanel={() => setBotPanelServerId(activeServer.id)}
          onClose={() => {
            setServerSettingsOpen(false);
            setServerSettingsInitialTab(undefined);
          }}
          onRefresh={() => {
            void loadGlobalData();
            void loadServerDetail(activeServer.id);
          }}
          onServerDeleted={() => {
            void loadGlobalData();
            navigate('/channels/@me');
          }}
        />
      )}

      {searchOpen && (
        <SearchModal
          activeServerId={viewMode === 'server' ? serverId : undefined}
          onClose={() => setSearchOpen(false)}
          onNavigateChannel={(sid, cid) => navigate(`/channels/${sid}/${cid}`)}
          onOpenProfile={(uid) => setProfileModalUserId(uid)}
          onToggleChatFilter={
            (viewMode === 'home' && conversationId) ||
            (viewMode === 'server' && activeChannel && (activeChannel.type === 'text' || activeChannel.type === 'announcement'))
              ? () => window.dispatchEvent(new CustomEvent('orbit:toggle-filter'))
              : undefined
          }
          onSummarizeChannel={
            viewMode === 'server' && activeChannel && (activeChannel.type === 'text' || activeChannel.type === 'announcement')
              ? () => window.dispatchEvent(new CustomEvent('orbit:ai-summarize'))
              : undefined
          }
        />
      )}

      {forwardingMessage && (
        <ForwardMessageModal
          message={forwardingMessage}
          channels={channels}
          conversations={conversations}
          sourceChannelName={activeChannel?.name}
          onClose={() => setForwardingMessage(null)}
        />
      )}

      {groupDmModalOpen && (
        <GroupDmModal
          conversation={managingGroupConv}
          onClose={() => {
            setGroupDmModalOpen(false);
            setManagingGroupConv(null);
          }}
          onCreated={(cid) => {
            void loadGlobalData();
            navigate(`/channels/@me/${cid}`);
          }}
          onUpdated={() => {
            void loadGlobalData();
          }}
        />
      )}

      {onboardingOpen && activeServer && (
        <OnboardingModal
          serverName={activeServer.name}
          onboarding={
            onboardingState?.enabled
              ? onboardingState
              : {
                  serverId: activeServer.id,
                  enabled: true,
                  promptTitle: 'Topluluk Kuralları & Bilgilendirme',
                  rulesText:
                    onboardingState?.rulesText ||
                    '1. Tüm üyelere karşı saygılı ve nazik olun.\n2. Spam, flood ve izinsiz reklam paylaşmayın.\n3. Kanal konularına ve moderasyon uyarılarına uyun.\n4. Kişisel veri paylaşmayın, hesap güvenliğini koruyun.',
                  roles: onboardingState?.roles || [],
                  accepted: true,
                  myRoleIds: onboardingState?.myRoleIds || [],
                }
          }
          onClose={() => setOnboardingOpen(false)}
          onCompleted={() => void loadServerDetail(activeServer.id)}
        />
      )}

      {profileModalUserId && (() => {
        const targetMember = activeServer ? members.find((m) => m.userId === profileModalUserId) : undefined;
        const viewerMember = activeServer ? members.find((m) => m.userId === me?.userId) : undefined;
        const viewerHighestRolePosition = isOwner ? Number.MAX_SAFE_INTEGER : (viewerMember?.highestRolePosition ?? 0);
        return (
          <UserProfileModal
            userId={profileModalUserId}
            serverContext={
              activeServer && targetMember
                ? {
                    serverId: activeServer.id,
                    serverName: activeServer.name,
                    serverIconUrl: activeServer.iconUrl,
                    serverBadgeLabel: activeServer.customBadgeLabel,
                    serverBadgeColor: activeServer.customBadgeColor,
                    nickname: targetMember.nickname,
                    serverPronouns: targetMember.serverPronouns || undefined,
                    serverBio: targetMember.serverBio || undefined,
                    serverAvatarFrame: targetMember.serverAvatarFrame,
                    serverProfileEffect: targetMember.serverProfileEffect,
                    serverNameplateStyle: targetMember.serverNameplateStyle,
                    serverDisplayNameStyle: targetMember.serverDisplayNameStyle,
                    serverCardFrameStyle: targetMember.serverCardFrameStyle,
                    isOwner: activeServer.ownerId === targetMember.userId,
                    roles,
                    memberRoleIds: targetMember.roleIds,
                    joinedAt: targetMember.joinedAt,
                    viewerIsOwner: isOwner,
                    viewerPermissions: myPermissions,
                    viewerHighestRolePosition,
                    targetHighestRolePosition: targetMember.highestRolePosition,
                    mutedUntil: targetMember.mutedUntil,
                    muteScope: targetMember.muteScope,
                  }
                : undefined
            }
            onClose={() => setProfileModalUserId(null)}
            onEditProfile={(scope, sid) => {
              setProfileModalUserId(null);
              setSettingsProfileScope(scope || 'global');
              setSettingsProfileServerId(sid);
              setSettingsInitialTab('profile');
              setSettingsOpen(true);
            }}
            onOpenAppearance={() => {
              setProfileModalUserId(null);
              setSettingsInitialTab('appearance');
              setSettingsOpen(true);
            }}
            onOpenNitro={() => {
              setProfileModalUserId(null);
              setNitroModalOpen(true);
            }}
            onOpenBadges={() => setBadgeCatalogOpen(true)}
            onOpenAchievements={() => {
              setProfileModalUserId(null);
              setAchievementsModalOpen(true);
            }}
            onOpenDm={(cid) => {
              void loadGlobalData();
              navigate(`/channels/@me/${cid}`);
            }}
            onOpenBotProfile={() => {
              setProfileModalUserId(null);
              setBotProfileModalOpen(true);
            }}
            onOpenBotPanel={() => {
              setProfileModalUserId(null);
              if (activeServer) setBotPanelServerId(activeServer.id);
            }}
            onModerationApplied={() => {
              if (activeServer) void loadServerDetail(activeServer.id);
            }}
          />
        );
      })()}

      {botProfileModalOpen && (
        <OrbitBotProfileModal
          initialServerId={activeServer?.id}
          onClose={() => setBotProfileModalOpen(false)}
          onOpenBotPanel={(sid) => {
            setBotProfileModalOpen(false);
            setBotPanelServerId(sid);
          }}
          onBotChanged={() => {
            if (activeServer) void loadServerDetail(activeServer.id);
            void loadGlobalData();
          }}
        />
      )}

      {botPanelServerId && (
        <BotManagementModal
          serverId={botPanelServerId}
          serverName={
            activeServer?.id === botPanelServerId
              ? activeServer.name
              : servers.find((s) => s.id === botPanelServerId)?.name || 'Sunucu'
          }
          channels={activeServer?.id === botPanelServerId ? channels : []}
          roles={activeServer?.id === botPanelServerId ? roles : []}
          onClose={() => setBotPanelServerId(null)}
          onOpenBotProfile={() => {
            setBotPanelServerId(null);
            setBotProfileModalOpen(true);
          }}
          onUpdated={() => {
            if (activeServer) void loadServerDetail(activeServer.id);
          }}
        />
      )}

      {communityHubOpen && activeServer && (
        <CommunityHubModal
          serverId={activeServer.id}
          serverName={activeServer.name}
          canManageEvents={Boolean(isOwner || myPermissions.includes('MANAGE_SERVER') || canManageChannels)}
          initialTab={communityHubInitialTab}
          initialOpenCreateEvent={communityHubOpenCreateEvent}
          onClose={() => {
            setCommunityHubOpen(false);
            setCommunityHubInitialTab('leaderboard');
            setCommunityHubOpenCreateEvent(false);
          }}
          onOpenProfile={(uid) => setProfileModalUserId(uid)}
        />
      )}

      {serverSheetTarget && (
        <ServerMenuSheet
          server={
            activeServer && activeServer.id === serverSheetTarget.id
              ? activeServer
              : servers.find((s) => s.id === serverSheetTarget.id) || serverSheetTarget
          }
          channels={activeServer?.id === serverSheetTarget.id ? channels : []}
          permissions={activeServer?.id === serverSheetTarget.id ? myPermissions : []}
          activeChannelId={channelId}
          onClose={() => setServerSheetTarget(null)}
          onServerPatched={(updated) => {
            setServers((prev) => prev.map((s) => (s.id === updated.id ? { ...s, ...updated } : s)));
            setActiveServer((prev) => (prev && prev.id === updated.id ? { ...prev, ...updated } : prev));
          }}
          onMarkedAllRead={(sid) => {
            setServers((prev) => prev.map((s) => (s.id === sid ? { ...s, unreadCount: 0 } : s)));
            setActiveServer((prev) => (prev && prev.id === sid ? { ...prev, unreadCount: 0 } : prev));
            if (activeServer?.id === sid) {
              setChannels((prev) => prev.map((ch) => ({ ...ch, unreadCount: 0 })));
            }
            const prefix = `/channels/${sid}/`;
            setNotifications((prev) =>
              prev.map((n) => (n.link && n.link.startsWith(prefix) && !n.isRead ? { ...n, isRead: true } : n))
            );
          }}
          onNavigateChannel={(sid, cid) => {
            navigate(`/channels/${sid}/${cid}`);
            setMobileNavOpen(false);
          }}
          onOpenSettings={(srv) => triggerServerSheetAction(srv, 'settings')}
          onCreateChannel={(srv, chType) =>
            triggerServerSheetAction(srv, chType === 'category' ? 'create_category' : 'create_channel')
          }
          onCreateEvent={(srv) => triggerServerSheetAction(srv, 'create_event')}
          onEditServerProfile={(srv) => {
            setSettingsProfileScope('server');
            setSettingsProfileServerId(srv.id);
            setSettingsInitialTab('profile');
            setSettingsOpen(true);
          }}
          onOpenNitroBoost={(srv) => triggerServerSheetAction(srv, 'nitro_boost')}
          onLeaveServer={(sid) => {
            void loadGlobalData();
            if (serverId === sid) {
              navigate('/channels/@me');
            }
          }}
          onRefreshServer={(sid) => {
            void loadGlobalData();
            if (activeServer?.id === sid) {
              void loadServerDetail(sid);
            }
          }}
        />
      )}

      {/* Orbit Channel Action Sheet (Grouped Card Layout) */}
      {channelContextMenu && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:block bg-black/65 sm:bg-transparent backdrop-blur-xs sm:backdrop-blur-none"
          onClick={() => setChannelContextMenu(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={
              typeof window !== 'undefined' && window.innerWidth >= 640
                ? {
                    position: 'fixed',
                    left: Math.min(channelContextMenu.x, window.innerWidth - 310),
                    top: Math.min(channelContextMenu.y, window.innerHeight - 460),
                  }
                : undefined
            }
            className="w-full sm:w-[292px] max-h-[86dvh] overflow-y-auto rounded-t-[24px] sm:rounded-2xl bg-[#EEF1F7] dark:bg-[#0F101B] border-t sm:border border-slate-200 dark:border-[#29293D] shadow-2xl px-3.5 pt-2.5 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-3 space-y-2.5 text-[13px] animate-orbit-pop"
          >
            {/* Mobile Drag Handle */}
            <div className="w-10 h-1 rounded-full bg-slate-400/45 dark:bg-slate-600/75 mx-auto mb-1 sm:hidden" />

            {/* Channel Header */}
            <div className="px-1 py-1 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white dark:bg-[#19192B] border border-[#7C3AED]/30 overflow-hidden flex items-center justify-center shrink-0 shadow-sm">
                {activeServer?.iconUrl ? (
                  <img
                    src={resolveMediaUrl(activeServer.iconUrl)}
                    alt={activeServer.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="font-display font-bold text-xs text-[#C084FC]">
                    {(activeServer?.name || 'OR').slice(0, 2).toUpperCase()}
                  </span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  {renderChannelIcon(channelContextMenu.channel.type, channelContextMenu.channel.isStage)}
                  <span className="font-bold font-display truncate text-slate-900 dark:text-[#F8FAFC] text-sm">
                    {channelContextMenu.channel.name}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5] truncate">
                  {activeServer?.name || 'ORBIT'} ·{' '}
                  {channelContextMenu.channel.type === 'voice'
                    ? channelContextMenu.channel.isStage
                      ? 'Sahne Kanalı'
                      : 'Ses Kanalı'
                    : channelContextMenu.channel.type === 'announcement'
                    ? 'Duyuru Kanalı'
                    : channelContextMenu.channel.type === 'forum'
                    ? 'Forum Kanalı'
                    : 'Metin Kanalı'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setChannelContextMenu(null)}
                className="sm:hidden p-1.5 rounded-lg text-slate-400 hover:text-white"
                aria-label="Kapat"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Card 1: Favorite */}
            <div className="rounded-2xl bg-white dark:bg-[#171828] border border-slate-200/80 dark:border-[#262840] overflow-hidden">
              <button
                type="button"
                onClick={() => void handleToggleChannelPref(channelContextMenu.channel, 'isFavorite')}
                className="w-full px-3.5 min-h-[44px] text-left hover:bg-slate-50 dark:hover:bg-[#1F2136] flex items-center justify-between gap-3 font-medium transition-colors"
              >
                <span className="flex items-center gap-3">
                  <Star
                    className={`w-4 h-4 shrink-0 ${
                      channelContextMenu.channel.isFavorite ? 'text-amber-400 fill-amber-400' : 'text-amber-400'
                    }`}
                  />
                  <span>{channelContextMenu.channel.isFavorite ? 'Favorilerden Çıkar' : 'Favorilerine Ekle'}</span>
                </span>
                {channelContextMenu.channel.isFavorite && (
                  <span className="text-[10px] font-semibold text-amber-400">Aktif</span>
                )}
              </button>
            </div>

            {/* Card 2: Invite, Pin, Copy Link */}
            <div className="rounded-2xl bg-white dark:bg-[#171828] border border-slate-200/80 dark:border-[#262840] overflow-hidden divide-y divide-slate-100 dark:divide-[#23253A]">
              {canCreateInvites && (
                <button
                  type="button"
                  onClick={() => {
                    setChannelContextMenu(null);
                    void handleCopyInvite();
                  }}
                  className="w-full px-3.5 min-h-[44px] text-left hover:bg-slate-50 dark:hover:bg-[#1F2136] flex items-center gap-3 font-medium transition-colors"
                >
                  <UserPlus className="w-4 h-4 shrink-0 text-[#A3E635]" />
                  <span>Davet Et</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleToggleChannelPref(channelContextMenu.channel, 'isPinned')}
                className="w-full px-3.5 min-h-[44px] text-left hover:bg-slate-50 dark:hover:bg-[#1F2136] flex items-center justify-between gap-3 font-medium transition-colors"
              >
                <span className="flex items-center gap-3">
                  <Pin className="w-4 h-4 shrink-0 text-sky-400" />
                  <span>{channelContextMenu.channel.isPinned ? 'Sabitlemeyi Kaldır' : 'Kanalı Üste Sabitle'}</span>
                </span>
                {channelContextMenu.channel.isPinned && (
                  <span className="text-[10px] font-semibold text-sky-400">Sabit</span>
                )}
              </button>
              <button
                type="button"
                onClick={() => void handleCopyChannelLink(channelContextMenu.channel)}
                className="w-full px-3.5 min-h-[44px] text-left hover:bg-slate-50 dark:hover:bg-[#1F2136] flex items-center gap-3 font-medium transition-colors"
              >
                <Link2 className="w-4 h-4 shrink-0 text-emerald-400" />
                <span>Bağlantıyı Kopyala</span>
              </button>
            </div>

            {/* Card 3: Read/Unread, Mute, Notification Level */}
            <div className="rounded-2xl bg-white dark:bg-[#171828] border border-slate-200/80 dark:border-[#262840] overflow-hidden divide-y divide-slate-100 dark:divide-[#23253A]">
              <button
                type="button"
                onClick={() => void handleToggleChannelRead(channelContextMenu.channel)}
                className="w-full px-3.5 min-h-[44px] text-left hover:bg-slate-50 dark:hover:bg-[#1F2136] flex items-center gap-3 font-medium transition-colors"
              >
                {(channelContextMenu.channel.unreadCount || 0) > 0 ? (
                  <CheckCheck className="w-4 h-4 shrink-0 text-[#A3E635]" />
                ) : (
                  <Eye className="w-4 h-4 shrink-0 text-slate-400" />
                )}
                <span>
                  {(channelContextMenu.channel.unreadCount || 0) > 0
                    ? 'Okundu Olarak İşaretle'
                    : 'Okunmadı Olarak İşaretle'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => void handleToggleChannelPref(channelContextMenu.channel, 'isMuted')}
                className="w-full px-3.5 min-h-[44px] text-left hover:bg-slate-50 dark:hover:bg-[#1F2136] flex items-center justify-between gap-3 font-medium transition-colors"
              >
                <span className="flex items-center gap-3">
                  {channelContextMenu.channel.isMuted ? (
                    <Bell className="w-4 h-4 shrink-0 text-emerald-400" />
                  ) : (
                    <BellOff className="w-4 h-4 shrink-0 text-rose-400" />
                  )}
                  <span>{channelContextMenu.channel.isMuted ? 'Bildirimleri Aç' : 'Kanalı Sustur'}</span>
                </span>
                {channelContextMenu.channel.isMuted && (
                  <span className="text-[10px] font-semibold text-rose-400">Sessiz</span>
                )}
              </button>
              {activeServer && (
                <button
                  type="button"
                  onClick={async () => {
                    const order: Array<'all' | 'mentions' | 'muted'> = ['all', 'mentions', 'muted'];
                    const cur = activeServer.notificationLevel || 'all';
                    const next = order[(order.indexOf(cur) + 1) % order.length];
                    try {
                      await apiFetch(`/servers/${activeServer.id}/notifications`, {
                        method: 'PATCH',
                        body: JSON.stringify({ level: next }),
                      });
                      setActiveServer((prev) => (prev ? { ...prev, notificationLevel: next } : prev));
                      showToast(
                        next === 'all'
                          ? 'Bildirim ayarı: Tüm Mesajlar'
                          : next === 'mentions'
                          ? 'Bildirim ayarı: Yalnızca Bahsetmeler'
                          : 'Bildirim ayarı: Sunucu Sessiz',
                        'info'
                      );
                    } catch (err) {
                      showToast(err instanceof ApiError ? err.message : 'Bildirim ayarı güncellenemedi.', 'error');
                    }
                  }}
                  className="w-full px-3.5 min-h-[44px] text-left hover:bg-slate-50 dark:hover:bg-[#1F2136] flex items-center justify-between gap-3 font-medium transition-colors"
                >
                  <span className="flex items-center gap-3">
                    <Sliders className="w-4 h-4 shrink-0 text-[#C084FC]" />
                    <span>Bildirim Ayarları</span>
                  </span>
                  <span className="text-[11px] font-mono text-slate-400">
                    {activeServer.notificationLevel === 'mentions'
                      ? 'Bahsetme'
                      : activeServer.notificationLevel === 'muted'
                      ? 'Sessiz'
                      : 'Tümü'}
                  </span>
                </button>
              )}
            </div>

            {/* Card 4: Channel Management (Edit & Duplicate) */}
            {canManageChannels && (
              <div className="rounded-2xl bg-white dark:bg-[#171828] border border-slate-200/80 dark:border-[#262840] overflow-hidden divide-y divide-slate-100 dark:divide-[#23253A]">
                <button
                  type="button"
                  onClick={() => {
                    const target = channelContextMenu.channel;
                    setChannelContextMenu(null);
                    setEditingChannel(target);
                  }}
                  className="w-full px-3.5 min-h-[44px] text-left hover:bg-[#7C3AED]/10 text-[#7C3AED] dark:text-[#C084FC] flex items-center gap-3 font-semibold transition-colors"
                >
                  <Settings className="w-4 h-4 shrink-0" />
                  <span>Kanalı Düzenle</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDuplicateChannel(channelContextMenu.channel)}
                  className="w-full px-3.5 min-h-[44px] text-left hover:bg-slate-50 dark:hover:bg-[#1F2136] flex items-center gap-3 font-medium transition-colors"
                >
                  <Copy className="w-4 h-4 shrink-0 text-slate-400" />
                  <span>Kanalı Çoğalt</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Detailed Channel Edit Modal */}
      {editingChannel && activeServer && (
        <ChannelEditModal
          channel={editingChannel}
          categories={categories}
          roles={roles}
          canManageRoles={Boolean(isOwner || myPermissions.includes('MANAGE_ROLES'))}
          onClose={() => setEditingChannel(null)}
          onSaved={() => {
            void loadServerDetail(activeServer.id);
            scheduleWorkspaceBackup(450);
          }}
          onDeleted={(deletedId) => {
            if (activeServer) {
              void loadServerDetail(activeServer.id);
              scheduleWorkspaceBackup(450);
              if (channelId === deletedId) {
                const fallback = channels.find((c) => c.id !== deletedId && c.type !== 'category');
                navigate(fallback ? `/channels/${activeServer.id}/${fallback.id}` : `/channels/${activeServer.id}`);
              }
            }
          }}
        />
      )}
      {/* Favoriler Hızlı Erişim Penceresi */}
      {favoritesDrawerOpen && showFavoritesPref && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setFavoritesDrawerOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#151522] border border-slate-200 dark:border-[#29293D] p-4 shadow-2xl space-y-3 animate-orbit-pop"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-400/35 flex items-center justify-center text-amber-400">
                  <Star className="w-4 h-4 fill-amber-400" />
                </span>
                <div>
                  <h3 className="text-sm font-bold font-display">Favoriler</h3>
                  <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">
                    Favori sunucuların ve kanalların
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setFavoritesDrawerOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#19192A] text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {servers.filter((s) => s.isFavorite).length === 0 &&
            channels.filter((c) => c.isFavorite).length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-[#A1A1B5] p-4 rounded-xl bg-slate-50 dark:bg-[#10111B] border border-slate-200 dark:border-[#29293D] text-center">
                Henüz favori eklenmedi. Bir kanala veya sunucu menüsüne basılı tutup favorilere ekleyebilirsin.
              </p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {servers
                  .filter((s) => s.isFavorite)
                  .map((s) => (
                    <button
                      key={`fav-srv-${s.id}`}
                      type="button"
                      onClick={() => {
                        setFavoritesDrawerOpen(false);
                        navigate(`/channels/${s.id}`);
                        setMobileNavOpen(false);
                      }}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] hover:border-amber-400/60 flex items-center gap-2.5 text-left"
                    >
                      <Star className="w-4 h-4 text-amber-400 fill-amber-400 shrink-0" />
                      <span className="text-xs font-semibold truncate flex-1">{s.name}</span>
                      <span className="text-[10px] text-slate-400 shrink-0">Sunucu</span>
                    </button>
                  ))}
                {channels
                  .filter((c) => c.isFavorite)
                  .map((c) => (
                    <button
                      key={`fav-ch-${c.id}`}
                      type="button"
                      onClick={() => {
                        setFavoritesDrawerOpen(false);
                        navigate(`/channels/${c.serverId}/${c.id}`);
                        setMobileNavOpen(false);
                      }}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] hover:border-amber-400/60 flex items-center gap-2.5 text-left"
                    >
                      {renderChannelIcon(c.type, c.isStage)}
                      <span className="text-xs font-semibold truncate flex-1">#{c.name}</span>
                      <span className="text-[10px] text-slate-400 shrink-0">Kanal</span>
                    </button>
                  ))}
              </div>
            )}
          </div>
        </div>
      )}
    </motion.div>
  );
}
