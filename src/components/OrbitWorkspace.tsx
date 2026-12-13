import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import {
  Bell,
  BellOff,
  Bookmark,
  Bot,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  Clock,
  Command,
  Compass,
  Copy,
  Crown,
  Hash,
  HeadphoneOff,
  Headphones,
  Image as ImageIcon,
  Layers,
  Link2,
  LogOut,
  Megaphone,
  MessageSquare,
  MessagesSquare,
  Mic,
  MicOff,
  MonitorUp,
  Palette,
  PhoneOff,
  Pin,
  Plus,
  RotateCcw,
  ScrollText,
  Search,
  Settings,
  Shield,
  ShieldOff,
  Signal,
  SlidersHorizontal,
  Smile,
  Sparkles,
  Star,
  Trash2,
  User,
  UserPlus,
  Volume2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Badge,
  Button,
  Card,
  Divider,
  Icon,
  IconButton,
  Modal,
  ScrollArea,
  Tabs,
} from '../design-system';
import { useAuth } from '../context/AuthContext';
import { useOrbitSettings } from '../context/SettingsContext';
import { db } from '../lib/firebase';
import {
  clearAllUserNotifications,
  addGroupChatMembers,
  createGroupChat,
  createOrGetDmThread,
  leaveGroupChat,
  removeGroupChatMember,
  updateGroupChatInfo,
  deleteMessageReminder,
  deleteServerChannel,
  deleteUserBookmark,
  deleteUserNotification,
  duplicateServerChannel,
  ensureOrbitStarterHubs,
  fetchUserProfile,
  leaveOrbitServer,
  markAllUserNotificationsRead,
  markUserNotificationRead,
  syncSingleServerMemberIdentity,
  toggleMessageReminder,
  updateJoinedServerPrefs,
  updateOrbitStatus,
  updateUserEconomyOrCosmetic,
  updateVoiceMemberState,
  upsertUserPushToken,
} from '../lib/orbitFirestore';
import {
  ORBIT_BANNER_PRESETS,
  ORBIT_STATUS_META,
  type ChannelMessageItem,
  type DmThreadItem,
  type GroupChatItem,
  type JoinedServerRef,
  type MessageReminderItem,
  type OrbitAppIconId,
  type OrbitNotificationItem,
  type OrbitPresenceStatus,
  type OrbitServer,
  type SavedBookmarkItem,
  type ServerCategoryItem,
  type ServerChannelItem,
  type ServerEmojiItem,
  type ServerEventItem,
  type ServerInviteItem,
  type ServerMemberItem,
  type ServerRoleItem,
  type UserPersonalNote,
  type UserPublicProfile,
} from '../lib/orbitTypes';
import {
  evaluateNotificationDelivery,
  getNotificationCategoryLabel,
  parseNotificationDeepLink,
  playOrbitNotificationSound,
  type NotificationDeepLinkTarget,
} from '../lib/orbitNotifications';
import {
  detectPushPlatform,
  obtainFcmDeviceToken,
  registerOrbitServiceWorker,
  requestBrowserNotificationPermission,
  showOrbitSystemNotification,
  subscribeForegroundFcmMessages,
} from '../lib/orbitPush';
import {
  getHighestMemberRole,
  getMemberRoles,
  resolveMemberChannelPermissions,
  resolveMemberServerPermissions,
} from '../lib/orbitPermissions';
import {
  ORBIT_BOT_COMMANDS,
  ORBIT_BOT_NAME,
  ORBIT_BOT_UID,
  ORBIT_BOT_USERNAME,
} from '../lib/orbitBot';
import { applyOrbitPageMeta } from '../lib/orbitSeo';
import { checkUidDeleted } from '../lib/orbitAdminService';
import {
  DELETED_USER_DISPLAY_NAME,
  DELETED_USER_HANDLE,
  getAccessibleAdminSections,
} from '../lib/orbitAdminTypes';
import { formatOrbsBalance, resolveActiveCustomStatus } from '../lib/orbitValidation';
import { playOrbitVoiceSound } from '../lib/orbitVoiceSounds';
import { useLongPress } from '../lib/useLongPress';
import { useDirectCallRtc } from '../lib/useDirectCallRtc';
import { useVoiceAudio } from '../lib/useVoiceAudio';
import { useVoiceChannelRtc } from '../lib/useVoiceChannelRtc';
import { ChannelStage, VoiceElapsedClock } from './ChannelStage';
import { DirectCallModal } from './DirectCallModal';
import { DmInboxSidebar } from './DmInboxSidebar';
import { GroupChatStage } from './GroupChatStage';
import { NetworkStatusBanner } from './NetworkStatusBanner';
import {
  OrbitAppIconBadge,
  OrbitAvatar,
  OrbitDisplayName,
  OrbitNameplateBackdrop,
  OrbitVerifiedBadge,
} from './OrbitBrand';
import { OrbitFriendsHub, type OrbitFriendsTabId } from './OrbitFriendsHub';
import { OrbitBotAvatar, OrbitFoxMascot } from './OrbitFoxMascot';
import { OrbitNotificationCenter } from './OrbitNotificationCenter';
import { ChannelTreeSkeleton } from './OrbitSkeletons';
import {
  OrbitCelebrationOverlay,
  OrbitDndBanner,
  OrbitFirstWelcomeModal,
  OrbitNotificationPromptCard,
} from './OrbitStateViews';
import { ContextActionSheet, type ContextActionItem } from './modals/ContextActionSheet';
import { CreateJoinServerModal } from './modals/CreateJoinServerModal';
import { GroupChatModal } from './modals/GroupChatModal';
import { InviteToServersModal } from './modals/InviteToServersModal';
import type { SafetyReportTarget } from './modals/SafetyReportModal';
import {
  CategorySettingsModal,
  ChannelSettingsModal,
  ChannelsAndRolesModal,
  QuickCreateEntityModal,
  ServerBoostModal,
  ServerMenuSheet,
  ServerProfileModal,
  ServerSettingsModal,
  type ChannelSettingsSubView,
} from './modals/ServerMenuAndModals';
import { SetStatusModal, UserProfileSheet } from './modals/UserProfileSheet';
import type { SettingsPage } from './SettingsModal';

const OrbitHubViews = React.lazy(() =>
  import('./OrbitHubViews').then((m) => ({ default: m.OrbitHubViews }))
);
const SettingsModal = React.lazy(() =>
  import('./SettingsModal').then((m) => ({ default: m.SettingsModal }))
);
const RoleManagerModal = React.lazy(() =>
  import('./modals/RoleManagerModal').then((m) => ({ default: m.RoleManagerModal }))
);
const SafetyReportModal = React.lazy(() =>
  import('./modals/SafetyReportModal').then((m) => ({ default: m.SafetyReportModal }))
);
const OrbitAdminPanel = React.lazy(() =>
  import('./admin/OrbitAdminPanel').then((m) => ({ default: m.OrbitAdminPanel }))
);

type MainAreaMode = 'server' | 'dm' | 'discover' | 'quests' | 'shop' | 'wallet' | 'beta';

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

type OrbitMilestoneId = 'first_server' | 'first_friend';

function hasRecordedMilestone(uid: string, id: OrbitMilestoneId): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.localStorage.getItem(`orbit_milestones_v1_${uid}`);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as Record<string, boolean>;
    return Boolean(parsed[id]);
  } catch {
    return false;
  }
}

function recordMilestone(uid: string, id: OrbitMilestoneId): void {
  if (typeof window === 'undefined') return;
  try {
    const key = `orbit_milestones_v1_${uid}`;
    const raw = window.localStorage.getItem(key);
    const parsed = raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    parsed[id] = true;
    window.localStorage.setItem(key, JSON.stringify(parsed));
  } catch {
    // ignore storage errors
  }
}

function ServerRailButton({
  srv,
  iconUrl,
  active,
  appIcon,
  onSelect,
  onLongPress,
}: {
  srv: JoinedServerRef;
  iconUrl?: string;
  active: boolean;
  appIcon: OrbitAppIconId;
  onSelect: () => void;
  onLongPress: () => void;
}) {
  const { isPressing, consumeSuppressedClick, bind } = useLongPress({
    onLongPress: () => onLongPress(),
  });
  const effectiveIconUrl = iconUrl || srv.iconUrl;

  return (
    <motion.button
      type="button"
      {...bind}
      animate={{ scale: isPressing ? 0.9 : 1 }}
      whileTap={{ scale: 0.94 }}
      transition={{ duration: 0.14, ease: EASE_OUT }}
      onClick={() => {
        if (consumeSuppressedClick()) return;
        onSelect();
      }}
      title={`${srv.name} (Basılı tut veya sağ tıkla)`}
      aria-label={srv.name}
      className="relative group cursor-pointer select-none orbit-no-callout touch-manipulation"
    >
      <span
        className={`absolute -left-3 top-1/2 -translate-y-1/2 w-1 rounded-r-full bg-[var(--orb-text-primary)] transition-all duration-150 ${
          active ? 'h-9' : 'h-0 group-hover:h-5'
        }`}
      />
      <div
        className={`w-12 h-12 bg-gradient-to-br ${srv.iconColor} flex items-center justify-center text-sm font-bold text-white transition-all duration-150 overflow-hidden shadow-[var(--orb-shadow-1)] ${
          active
            ? 'rounded-[16px] ring-2 ring-[var(--orb-border-strong)]'
            : 'rounded-[24px] group-hover:rounded-[16px] opacity-90 group-hover:opacity-100'
        } ${isPressing ? 'ring-2 ring-[var(--orb-focus-ring)]' : ''}`}
      >
        {effectiveIconUrl ? (
          <img
            src={effectiveIconUrl}
            alt={srv.name}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        ) : srv.serverId === 'orbit-resmi' ? (
          <OrbitAppIconBadge
            variant={appIcon}
            sizeClass="w-12 h-12"
            roundedClass={
              active ? 'rounded-[16px]' : 'rounded-[24px] group-hover:rounded-[16px]'
            }
          />
        ) : (
          srv.initials
        )}
      </div>
      {(srv.isVerified || srv.serverId === 'orbit-resmi') && (
        <span className="absolute -bottom-0.5 -left-0.5 pointer-events-none">
          <OrbitVerifiedBadge
            variant={srv.serverId === 'orbit-resmi' ? 'official' : 'partner'}
            size="xs"
          />
        </span>
      )}
      {srv.muted && (
        <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-[var(--orb-bg-sidebar)] border border-[var(--orb-border-subtle)] flex items-center justify-center">
          <Icon icon={BellOff} size="xs" tone="muted" className="w-2.5 h-2.5" />
        </span>
      )}
      {(srv.unreadCount || 0) > 0 && (
        <span className="absolute -bottom-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--orb-danger)] border-2 border-[var(--orb-bg-rail)] text-[10px] font-bold text-[var(--orb-text-on-danger)] flex items-center justify-center tabular-nums">
          {srv.unreadCount}
        </span>
      )}
    </motion.button>
  );
}

function resolveChannelVoiceMeta(
  ch: ServerChannelItem,
  members: ServerMemberItem[],
  voiceConnectedChannelId: string | null,
  voiceConnectedAtMs: number | null
): { voiceMembers: ServerMemberItem[]; voiceStartedAtMs: number | null } {
  if (ch.type !== 'voice') {
    return { voiceMembers: [], voiceStartedAtMs: null };
  }
  const voiceMembers = members.filter((m) => m.voiceChannelId === ch.id);
  if (voiceConnectedChannelId === ch.id && voiceConnectedAtMs && voiceConnectedAtMs > 0) {
    return { voiceMembers, voiceStartedAtMs: voiceConnectedAtMs };
  }
  let earliestJoinedAt: number | null = null;
  for (const vm of voiceMembers) {
    if (typeof vm.voiceJoinedAtMs === 'number' && vm.voiceJoinedAtMs > 0) {
      if (earliestJoinedAt === null || vm.voiceJoinedAtMs < earliestJoinedAt) {
        earliestJoinedAt = vm.voiceJoinedAtMs;
      }
    }
  }
  return { voiceMembers, voiceStartedAtMs: earliestJoinedAt };
}

function ChannelRowButton({
  ch,
  isActive,
  isFavorite,
  isPinned,
  isMuted,
  voiceCount,
  voiceStartedAtMs,
  icon,
  onSelect,
  onLongPress,
}: {
  ch: ServerChannelItem;
  isActive: boolean;
  isFavorite?: boolean;
  isPinned?: boolean;
  isMuted?: boolean;
  voiceCount?: number;
  voiceStartedAtMs?: number | null;
  icon: React.ReactNode;
  onSelect: () => void;
  onLongPress: () => void;
}) {
  const { isPressing, consumeSuppressedClick, bind } = useLongPress({
    onLongPress: () => onLongPress(),
  });

  return (
    <motion.button
      type="button"
      {...bind}
      animate={{ scale: isPressing ? 0.97 : 1 }}
      transition={{ duration: 0.12 }}
      onClick={() => {
        if (consumeSuppressedClick()) return;
        onSelect();
      }}
      title={`${ch.name} (Yönetmek için basılı tut veya sağ tıkla)`}
      className={`relative w-full min-h-[38px] lg:min-h-[34px] py-1 px-2 rounded-[var(--orb-radius-sm)] flex items-center justify-between gap-2 text-[14px] font-medium transition-colors cursor-pointer select-none orbit-no-callout touch-manipulation ${
        isActive
          ? 'bg-[var(--orb-bg-active)] text-[var(--orb-text-primary)]'
          : isPressing
            ? 'bg-[var(--orb-accent-soft)] text-[var(--orb-text-primary)]'
            : isMuted
              ? 'text-[var(--orb-text-muted)] opacity-60 hover:opacity-100 hover:bg-[var(--orb-bg-hover)]'
              : 'text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] hover:bg-[var(--orb-bg-hover)]'
      }`}
    >
      {isActive && (
        <motion.span
          layoutId={
            isPinned
              ? 'active-pin-channel-bar'
              : isFavorite
                ? 'active-fav-channel-bar'
                : 'active-cat-channel-bar'
          }
          className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-[var(--orb-accent)]"
        />
      )}
      <span className="flex items-center gap-2 min-w-0">
        {icon}
        <span className="truncate">{ch.name}</span>
      </span>
      <span className="flex items-center gap-1.5 shrink-0">
        {isMuted && <Icon icon={BellOff} size="xs" tone="muted" className="w-3 h-3" />}
        {isPinned && <Icon icon={Pin} size="xs" tone="accent" className="w-3 h-3" />}
        {isFavorite && (
          <Icon
            icon={Star}
            size="xs"
            tone="warning"
            className="w-3 h-3 fill-current"
          />
        )}
        {voiceStartedAtMs && voiceStartedAtMs > 0 && (voiceCount || 0) > 0 && (
          <span
            title="Ses kanalında kalma süresi"
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[var(--orb-radius-sm)] bg-[var(--orb-success-soft)] text-[10px] font-semibold text-[var(--orb-success-text)] tabular-nums"
          >
            <Icon icon={Clock} size="xs" tone="success" className="w-2.5 h-2.5" />
            <VoiceElapsedClock startedAtMs={voiceStartedAtMs} />
          </span>
        )}
        {(voiceCount || 0) > 0 && (
          <span className="text-[11px] font-semibold text-[var(--orb-success-text)] tabular-nums">
            {voiceCount}
          </span>
        )}
      </span>
    </motion.button>
  );
}

export function OrbitWorkspace() {
  const { user, profile, logout, adminSession, systemSettings } = useAuth();
  const { settings, updateSettings } = useOrbitSettings();

  const [mainMode, setMainMode] = useState<MainAreaMode>('server');
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [showMembersDrawer, setShowMembersDrawer] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1280 : true
  );

  // Server & Channel live state
  const [joinedServers, setJoinedServers] = useState<JoinedServerRef[]>([]);
  const [activeServerId, setActiveServerId] = useState<string>('orbit-resmi');
  const [activeServer, setActiveServer] = useState<OrbitServer | null>(null);
  const [categories, setCategories] = useState<ServerCategoryItem[]>([]);
  const [channels, setChannels] = useState<ServerChannelItem[]>([]);
  const [rawMembers, setRawMembers] = useState<ServerMemberItem[]>([]);
  const [roles, setRoles] = useState<ServerRoleItem[]>([]);
  const [events, setEvents] = useState<ServerEventItem[]>([]);
  const [activeChannelId, setActiveChannelId] = useState<string>('ch-genel-sohbet');
  const [collapsedCategories, setCollapsedCategories] = useState<Record<string, boolean>>({});
  const [favoritesCollapsed, setFavoritesCollapsed] = useState(false);
  const [pinnedChannelMessages, setPinnedChannelMessages] = useState<ChannelMessageItem[]>([]);
  const [serverInvites, setServerInvites] = useState<ServerInviteItem[]>([]);
  const [serverEmojis, setServerEmojis] = useState<ServerEmojiItem[]>([]);
  const [notesMap, setNotesMap] = useState<Record<string, UserPersonalNote>>({});
  const [bookmarks, setBookmarks] = useState<SavedBookmarkItem[]>([]);
  const [reminders, setReminders] = useState<MessageReminderItem[]>([]);
  const [bookmarksDrawerOpen, setBookmarksDrawerOpen] = useState(false);
  const [bookmarksTab, setBookmarksTab] = useState<'bookmarks' | 'reminders'>('bookmarks');
  const [friendsTab, setFriendsTab] = useState<OrbitFriendsTabId>('online');
  const [friendsTabNonce, setFriendsTabNonce] = useState(0);
  const [liveProfilesByUid, setLiveProfilesByUid] = useState<Record<string, UserPublicProfile>>({});

  // Voice connection state synced across dock + stage
  const [voiceConnectedServerId, setVoiceConnectedServerId] = useState<string | null>(null);
  const [voiceConnectedChannelId, setVoiceConnectedChannelId] = useState<string | null>(null);
  const [voiceConnectedAtMs, setVoiceConnectedAtMs] = useState<number | null>(null);
  const [voiceConnectedInfo, setVoiceConnectedInfo] = useState<{
    serverId: string;
    serverName: string;
    channelId: string;
    channelName: string;
  } | null>(null);
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [voiceDeafened, setVoiceDeafened] = useState(false);

  // DM live state
  const [dmThreads, setDmThreads] = useState<DmThreadItem[]>([]);
  const [activeDmThreadId, setActiveDmThreadId] = useState<string | null>(null);
  const [groupChats, setGroupChats] = useState<GroupChatItem[]>([]);
  const [activeGroupChatId, setActiveGroupChatId] = useState<string | null>(null);
  const [groupChatModalOpen, setGroupChatModalOpen] = useState(false);
  const [groupChatModalMode, setGroupChatModalMode] = useState<'create' | 'manage'>('create');
  const [groupChatToManageId, setGroupChatToManageId] = useState<string | null>(null);

  // Modals & Popovers & Long-Press Context Sheets
  const [createJoinOpen, setCreateJoinOpen] = useState(false);
  const [createJoinInitialStep, setCreateJoinInitialStep] = useState<'select' | 'join'>('select');
  const [welcomeOpen, setWelcomeOpen] = useState(false);
  const [joinedServersLoaded, setJoinedServersLoaded] = useState(false);
  const [notesLoaded, setNotesLoaded] = useState(false);
  const [notifPromptDismissed, setNotifPromptDismissed] = useState(true);
  const [notifBusy, setNotifBusy] = useState(false);
  const [celebration, setCelebration] = useState<{ title: string; subtitle: string } | null>(null);
  const [serverMenuOpen, setServerMenuOpen] = useState(false);
  const [serverSettingsOpen, setServerSettingsOpen] = useState(false);
  const [serverProfileOpen, setServerProfileOpen] = useState(false);
  const [roleManagerOpen, setRoleManagerOpen] = useState(false);
  const [roleManagerInitialRoleId, setRoleManagerInitialRoleId] = useState<string | null>(null);
  const [roleManagerInitialTab, setRoleManagerInitialTab] = useState<'roles' | 'members'>('roles');
  const [browseChannelsOpen, setBrowseChannelsOpen] = useState(false);
  const [editingChannel, setEditingChannel] = useState<ServerChannelItem | null>(null);
  const [editingCategory, setEditingCategory] = useState<ServerCategoryItem | null>(null);
  const [channelSettingsOpen, setChannelSettingsOpen] = useState(false);
  const [channelSettingsSubView, setChannelSettingsSubView] =
    useState<ChannelSettingsSubView>('main');
  const [serverBoostOpen, setServerBoostOpen] = useState(false);
  const [quickCreateMode, setQuickCreateMode] = useState<'channel' | 'category' | 'event' | null>(null);
  const [quickCreateCatId, setQuickCreateCatId] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsInitialPage, setSettingsInitialPage] = useState<SettingsPage>('root');
  const [settingsInitialProfileTab, setSettingsInitialProfileTab] = useState<'main' | 'server'>('main');
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [adminPanelOpen, setAdminPanelOpen] = useState(false);
  const [inspectedUser, setInspectedUser] = useState<UserPublicProfile | null>(null);
  const [orbitBotModalOpen, setOrbitBotModalOpen] = useState(false);
  const [inviteToServersTarget, setInviteToServersTarget] = useState<UserPublicProfile | null>(null);
  const [inviteToServersOpen, setInviteToServersOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifications, setNotifications] = useState<OrbitNotificationItem[]>([]);
  const [launchPadOpen, setLaunchPadOpen] = useState(false);
  const [launchPadQuery, setLaunchPadQuery] = useState('');
  const [liveNotifBanner, setLiveNotifBanner] = useState<OrbitNotificationItem | null>(null);
  const [toastText, setToastText] = useState<string | null>(null);
  const [starterReady, setStarterReady] = useState(false);
  const [confirmedMemberServerId, setConfirmedMemberServerId] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncNonce, setSyncNonce] = useState(0);
  const bootstrappedUidRef = useRef<string | null>(null);
  const welcomeCheckedUidRef = useRef<string | null>(null);
  const prevFriendCountRef = useRef<number | null>(null);
  const celebrationTimerRef = useRef<number | null>(null);
  const notifBannerTimerRef = useRef<number | null>(null);
  const notifHydratedRef = useRef<boolean>(false);
  const seenNotifDedupeRef = useRef<Set<string>>(new Set());
  const syncedMemberIdentityKeysRef = useRef<Set<string>>(new Set());
  const profileRef = useRef(profile);
  profileRef.current = profile;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const activeServerIdRef = useRef(activeServerId);
  activeServerIdRef.current = activeServerId;
  const activeViewRef = useRef({
    mainMode,
    activeServerId,
    activeChannelId,
    activeDmThreadId,
  });
  activeViewRef.current = {
    mainMode,
    activeServerId,
    activeChannelId,
    activeDmThreadId,
  };
  const joinedServersRef = useRef(joinedServers);
  joinedServersRef.current = joinedServers;
  const notesMapRef = useRef(notesMap);
  notesMapRef.current = notesMap;
  const pendingEnteredServerRef = useRef<{ id: string; untilMs: number } | null>(null);
  const pendingChannelTargetRef = useRef<{
    serverId: string;
    channelId: string;
    untilMs: number;
  } | null>(null);
  const alertedReminderIdsRef = useRef<Set<string>>(new Set());

  const enterServer = (srvId: string, targetChannelId?: string) => {
    const now = Date.now();
    pendingEnteredServerRef.current = { id: srvId, untilMs: now + 8000 };
    if (targetChannelId) {
      pendingChannelTargetRef.current = {
        serverId: srvId,
        channelId: targetChannelId,
        untilMs: now + 8000,
      };
      setActiveChannelId(targetChannelId);
    }
    setActiveServerId(srvId);
    setMainMode('server');
  };

  const applyDeepLinkNavigation = (target: NotificationDeepLinkTarget | null) => {
    if (!target) return;
    if (target.groupId) {
      setActiveDmThreadId(null);
      setActiveGroupChatId(target.groupId);
      setMainMode('dm');
      setMobileDrawerOpen(false);
      return;
    }
    if (target.dmThreadId) {
      setActiveGroupChatId(null);
      setActiveDmThreadId(target.dmThreadId);
      setMainMode('dm');
      setMobileDrawerOpen(false);
      return;
    }
    if (target.friendsTab) {
      setMainMode('dm');
      setActiveGroupChatId(null);
      setActiveDmThreadId(null);
      setFriendsTab(target.friendsTab);
      setFriendsTabNonce((n) => n + 1);
      setMobileDrawerOpen(false);
      return;
    }
    if (target.serverId) {
      enterServer(target.serverId, target.channelId);
      setMobileDrawerOpen(false);
    }
  };

  const handleNavigateNotification = (item: OrbitNotificationItem) => {
    setNotificationsOpen(false);
    setLiveNotifBanner(null);
    if (!item.read && profileRef.current?.uid) {
      void markUserNotificationRead(profileRef.current.uid, item.id, true).catch(() => undefined);
    }
    const deepLink: NotificationDeepLinkTarget | null = item.groupId
      ? { groupId: item.groupId, messageId: item.messageId }
      : item.dmThreadId
        ? { dmThreadId: item.dmThreadId, messageId: item.messageId }
        : item.type === 'friend_add' || item.type === 'friend_accept'
        ? { friendsTab: item.type === 'friend_accept' ? 'online' : 'all' }
        : item.serverId
          ? { serverId: item.serverId, channelId: item.channelId, messageId: item.messageId }
          : parseNotificationDeepLink(
              item.targetUrl.includes('?') ? item.targetUrl.slice(item.targetUrl.indexOf('?')) : ''
            );
    applyDeepLinkNavigation(deepLink);
  };

  const [contextServer, setContextServer] = useState<JoinedServerRef | null>(null);
  const [contextChannel, setContextChannel] = useState<ServerChannelItem | null>(null);
  const [deleteConfirmChannel, setDeleteConfirmChannel] = useState<ServerChannelItem | null>(null);
  const [reportTarget, setReportTarget] = useState<SafetyReportTarget | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((msg: string) => {
    setToastText(msg);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => setToastText(null), 2600);
  }, []);

  const {
    inputDevices,
    outputDevices,
    refreshDevices,
  } = useVoiceAudio({
    active: false,
    inputDeviceId: settings.voice.voiceInputDeviceId,
    autoSensitivity: settings.voice.autoSensitivity,
    manualSensitivity: settings.voice.manualSensitivity,
    echoCancellation: settings.voice.echoCancellation,
    noiseSuppression: settings.voice.noiseSuppression !== 'none',
    autoGainControl: settings.voice.autoGainControl,
  });

  const handleVoiceDevicesChanged = useCallback(() => {
    void refreshDevices();
  }, [refreshDevices]);

  const connectedVoiceCanShareScreen = useMemo(() => {
    if (!voiceConnectedChannelId || !voiceConnectedServerId) return false;
    if (voiceConnectedServerId !== activeServerId) return true;
    const rawSelf = rawMembers.find((m) => m.uid === user?.uid) || null;
    if (!rawSelf) return false;
    const voiceCh = channels.find((c) => c.id === voiceConnectedChannelId) || null;
    const voiceCat = categories.find((c) => c.id === voiceCh?.categoryId) || null;
    return resolveMemberChannelPermissions(activeServer, rawSelf, roles, voiceCh, voiceCat).has(
      'shareScreen'
    );
  }, [
    activeServer,
    activeServerId,
    categories,
    channels,
    rawMembers,
    roles,
    user?.uid,
    voiceConnectedChannelId,
    voiceConnectedServerId,
  ]);

  const {
    micLevel: liveMicLevel,
    isSpeaking: liveIsSpeaking,
    micError,
    cameraStream: voiceCameraStream,
    screenStream: voiceScreenStream,
    cameraError: voiceCameraError,
    screenShareError: voiceScreenShareError,
    isPttPressed,
    setIsPttPressed,
    remotePeers: voiceRemotePeers,
    channelPeerDocs: voiceChannelPeerDocs,
    toggleCamera: handleToggleVoiceCamera,
    stopCamera: handleStopVoiceCamera,
    toggleScreenShare: handleToggleVoiceScreenShare,
    stopScreenShare: handleStopVoiceScreenShare,
  } = useVoiceChannelRtc({
    selfUid: profile?.uid || null,
    serverId: voiceConnectedServerId,
    channelId: voiceConnectedChannelId,
    muted: voiceMuted,
    deafened: voiceDeafened,
    canShareScreen: connectedVoiceCanShareScreen,
    inputMode: settings.voice.inputMode,
    autoSensitivity: settings.voice.autoSensitivity,
    manualSensitivity: settings.voice.manualSensitivity,
    echoCancellation: settings.voice.echoCancellation,
    noiseSuppression: settings.voice.noiseSuppression !== 'none',
    autoGainControl: settings.voice.autoGainControl,
    inputDeviceId: settings.voice.voiceInputDeviceId,
    outputDeviceId: settings.voice.voiceOutputDeviceId,
    videoDeviceId: settings.voice.voiceVideoDeviceId,
    outputVolume: settings.voice.outputVolume,
    screenShareResolution: settings.voice.screenShareResolution ?? '1080p',
    screenShareFps: settings.voice.screenShareFps ?? 30,
    screenShareAudio: settings.voice.screenShareAudio !== false,
    onDevicesChanged: handleVoiceDevicesChanged,
    onNotice: showToast,
  });

  const isVoiceSoundCuesEnabled =
    settings.voice.voiceCuesEnabled !== false &&
    profile?.status !== 'dnd' &&
    !settings.notifications.allDisabled &&
    settings.notifications.soundEnabled !== false;

  const directCall = useDirectCallRtc({
    currentUser: profile || null,
    preferences: {
      inputDeviceId: settings.voice.voiceInputDeviceId,
      outputDeviceId: settings.voice.voiceOutputDeviceId,
      videoDeviceId: settings.voice.voiceVideoDeviceId,
      echoCancellation: settings.voice.echoCancellation,
      noiseSuppression: settings.voice.noiseSuppression !== 'none',
      autoGainControl: settings.voice.autoGainControl,
      outputVolume: settings.voice.outputVolume,
      screenShareResolution: settings.voice.screenShareResolution ?? '1080p',
      screenShareFps: settings.voice.screenShareFps ?? 30,
      screenShareAudio: settings.voice.screenShareAudio !== false,
      muteRingtone:
        profile?.status === 'dnd' ||
        Boolean(settings.notifications.allDisabled) ||
        settings.notifications.soundEnabled === false,
      playSoundCues: settings.voice.voiceCuesEnabled !== false,
      soundVolumePct: settings.voice.soundboardVolume,
      soundTheme: settings.voice.voiceSoundTheme ?? 'orbit',
    },
    onNotice: showToast,
  });

  // Global LaunchPad Quick-Switcher (Ctrl+K / Cmd+K) when launchPadMode !== 'disabled'
  useEffect(() => {
    const mode = settings.advanced.launchPadMode;
    if (mode === 'disabled') {
      setLaunchPadOpen(false);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setLaunchPadQuery('');
        setLaunchPadOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [settings.advanced.launchPadMode]);

  const activeVoiceStorageKey = profile?.uid ? `orbit_active_voice_${profile.uid}` : null;
  const voiceRestoredUidRef = useRef<string | null>(null);
  const lastSyncedVoiceMemberRef = useRef<string>('');
  const prevVoicePeerTrackRef = useRef<{
    channelId: string | null;
    joinedAtMs: number;
    uids: Set<string>;
  }>({ channelId: null, joinedAtMs: 0, uids: new Set() });

  useEffect(() => {
    if (!voiceConnectedChannelId || !profile?.uid) {
      prevVoicePeerTrackRef.current = { channelId: null, joinedAtMs: 0, uids: new Set() };
      return;
    }
    const currentUids = new Set(
      voiceChannelPeerDocs.filter((p) => p.uid !== profile.uid).map((p) => p.uid)
    );
    const prev = prevVoicePeerTrackRef.current;
    if (prev.channelId !== voiceConnectedChannelId) {
      prevVoicePeerTrackRef.current = {
        channelId: voiceConnectedChannelId,
        joinedAtMs: Date.now(),
        uids: currentUids,
      };
      return;
    }

    const pastInitialGrace = Date.now() - prev.joinedAtMs > 1200;
    let peerJoined = false;
    let peerLeft = false;
    if (pastInitialGrace) {
      currentUids.forEach((uid) => {
        if (!prev.uids.has(uid)) peerJoined = true;
      });
      prev.uids.forEach((uid) => {
        if (!currentUids.has(uid)) peerLeft = true;
      });
    }

    prevVoicePeerTrackRef.current = {
      channelId: voiceConnectedChannelId,
      joinedAtMs: prev.joinedAtMs,
      uids: currentUids,
    };

    if (isVoiceSoundCuesEnabled && !voiceDeafened) {
      if (peerJoined) {
        playOrbitVoiceSound('peer_join', {
          volumePct: settings.voice.soundboardVolume,
          theme: settings.voice.voiceSoundTheme ?? 'orbit',
          enabled: true,
        });
      } else if (peerLeft) {
        playOrbitVoiceSound('peer_leave', {
          volumePct: settings.voice.soundboardVolume,
          theme: settings.voice.voiceSoundTheme ?? 'orbit',
          enabled: true,
        });
      }
    }
  }, [
    isVoiceSoundCuesEnabled,
    profile?.uid,
    settings.voice.soundboardVolume,
    settings.voice.voiceSoundTheme,
    voiceChannelPeerDocs,
    voiceConnectedChannelId,
    voiceDeafened,
  ]);

  useEffect(() => {
    if (!profile?.uid || !activeVoiceStorageKey) return;
    if (voiceRestoredUidRef.current === profile.uid) return;
    voiceRestoredUidRef.current = profile.uid;
    try {
      const raw = window.sessionStorage.getItem(activeVoiceStorageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as {
        serverId?: string;
        channelId?: string;
        serverName?: string;
        channelName?: string;
        startedAtMs?: number;
      };
      if (parsed.serverId && parsed.channelId && typeof parsed.startedAtMs === 'number' && parsed.startedAtMs > 0) {
        setVoiceConnectedServerId(parsed.serverId);
        setVoiceConnectedChannelId(parsed.channelId);
        setVoiceConnectedAtMs(parsed.startedAtMs);
        setVoiceConnectedInfo({
          serverId: parsed.serverId,
          serverName: parsed.serverName || 'Sunucu',
          channelId: parsed.channelId,
          channelName: parsed.channelName || 'Ses Kanalı',
        });
      }
    } catch {
      // ignore storage errors
    }
  }, [profile?.uid, activeVoiceStorageKey]);

  useEffect(() => {
    const uid = profile?.uid;
    if (!uid || !voiceConnectedServerId || !voiceConnectedChannelId) {
      lastSyncedVoiceMemberRef.current = '';
      return;
    }
    const activeSpeaking = !voiceMuted && !voiceDeafened && liveIsSpeaking;
    const syncKey = `${uid}:${voiceConnectedServerId}:${voiceConnectedChannelId}:${voiceMuted ? 1 : 0}:${voiceDeafened ? 1 : 0}:${activeSpeaking ? 1 : 0}`;
    if (lastSyncedVoiceMemberRef.current === syncKey) return;
    const t = window.setTimeout(() => {
      lastSyncedVoiceMemberRef.current = syncKey;
      void updateVoiceMemberState({
        serverId: voiceConnectedServerId,
        uid,
        voiceChannelId: voiceConnectedChannelId,
        voiceMuted,
        voiceDeafened,
        isSpeaking: activeSpeaking,
      }).catch(() => {
        lastSyncedVoiceMemberRef.current = '';
      });
    }, 140);
    return () => window.clearTimeout(t);
  }, [
    profile?.uid,
    voiceConnectedServerId,
    voiceConnectedChannelId,
    voiceMuted,
    voiceDeafened,
    liveIsSpeaking,
  ]);

  // Live due-reminder check loop (respects DND mode & allDisabled without altering user settings)
  useEffect(() => {
    const checkDueReminders = () => {
      if (reminders.length === 0) return;
      if (profileRef.current?.status === 'dnd') return;
      if (settings.notifications.allDisabled) return;
      const now = Date.now();
      for (const rem of reminders) {
        if (rem.completed || rem.remindAtMs > now) continue;
        if (alertedReminderIdsRef.current.has(rem.id)) continue;
        alertedReminderIdsRef.current.add(rem.id);
        const detail = rem.customNote || rem.contentPreview;
        showToast(`Hatırlatıcı: ${rem.authorName} — ${detail.slice(0, 64)}`);
        if (settings.notifications.soundEnabled !== false) {
          playOrbitNotificationSound('reply');
        }
        if (settings.notifications.systemNotifications) {
          void showOrbitSystemNotification({
            title: `Orbit Hatırlatıcı · ${rem.authorName}`,
            body: detail.slice(0, 140),
            tag: `rem-${rem.id}`,
            targetUrl: rem.threadId
              ? `/?dm=${rem.threadId}`
              : rem.serverId
                ? `/?server=${rem.serverId}${rem.channelId ? `&channel=${rem.channelId}` : ''}`
                : '/',
            dmThreadId: rem.threadId,
            serverId: rem.serverId,
            channelId: rem.channelId,
          });
        }
        break;
      }
    };
    checkDueReminders();
    const intervalId = window.setInterval(checkDueReminders, 15_000);
    return () => window.clearInterval(intervalId);
  }, [
    reminders,
    settings.notifications.allDisabled,
    settings.notifications.soundEnabled,
    settings.notifications.systemNotifications,
    profile?.status,
  ]);

  // Real-time Firestore Notifications Listener + Deduplicated Live Popups, Sounds & OS Alerts
  useEffect(() => {
    if (!user) {
      setNotifications([]);
      setLiveNotifBanner(null);
      notifHydratedRef.current = false;
      seenNotifDedupeRef.current.clear();
      return;
    }

    notifHydratedRef.current = false;
    seenNotifDedupeRef.current.clear();

    const q = query(
      collection(db, 'users', user.uid, 'notifications'),
      orderBy('createdAt', 'desc'),
      limit(60)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as OrbitNotificationItem);
        setNotifications(list);

        if (!notifHydratedRef.current) {
          notifHydratedRef.current = true;
          for (const item of list) {
            if (item.dedupeKey) seenNotifDedupeRef.current.add(item.dedupeKey);
          }
          return;
        }

        const changes = snap.docChanges();
        for (const ch of changes) {
          if (ch.type !== 'added') continue;
          const item = ch.doc.data() as OrbitNotificationItem;
          if (item.read) continue;
          if (item.dedupeKey && seenNotifDedupeRef.current.has(item.dedupeKey)) {
            continue;
          }
          if (item.dedupeKey) {
            seenNotifDedupeRef.current.add(item.dedupeKey);
          }

          const view = activeViewRef.current;
          const tabFocused =
            typeof document !== 'undefined' &&
            !document.hidden &&
            (typeof document.hasFocus !== 'function' || document.hasFocus());
          const isViewingSameTarget =
            tabFocused &&
            Boolean(
              (item.dmThreadId && view.mainMode === 'dm' && view.activeDmThreadId === item.dmThreadId) ||
                (!item.dmThreadId &&
                  item.channelId &&
                  view.mainMode === 'server' &&
                  view.activeChannelId === item.channelId)
            );

          const decision = evaluateNotificationDelivery({
            notification: item,
            viewerUid: user.uid,
            settings: settingsRef.current,
            userStatus: profileRef.current?.status || 'online',
            noteForSender: notesMapRef.current[item.senderUid] || null,
            joinedServer: item.serverId
              ? joinedServersRef.current.find((s) => s.serverId === item.serverId) || null
              : null,
            isViewingSameTarget,
          });

          if (decision.triggerPopup) {
            setLiveNotifBanner(item);
            if (notifBannerTimerRef.current) {
              window.clearTimeout(notifBannerTimerRef.current);
            }
            notifBannerTimerRef.current = window.setTimeout(() => {
              setLiveNotifBanner(null);
              notifBannerTimerRef.current = null;
            }, 5500);
          }

          if (decision.triggerSound) {
            playOrbitNotificationSound(item.type);
          }

          if (decision.triggerSystem && (!tabFocused || item.type === 'voice_call')) {
            void showOrbitSystemNotification({
              title: item.title,
              body: item.body,
              tag: item.dedupeKey || item.id,
              targetUrl: item.targetUrl || '/',
              notificationId: item.id,
              dmThreadId: item.dmThreadId,
              serverId: item.serverId,
              channelId: item.channelId,
              messageId: item.messageId,
              type: item.type,
            });
          }
        }
      },
      (err) => {
        console.error('notifications listener error:', err);
      }
    );

    return () => {
      unsub();
      if (notifBannerTimerRef.current) {
        window.clearTimeout(notifBannerTimerRef.current);
        notifBannerTimerRef.current = null;
      }
    };
  }, [user]);

  // Register Service Worker, Sync FCM Device Push Token & Handle Foreground/SW Navigation Events
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    let unsubForeground: (() => void) | null = null;

    void registerOrbitServiceWorker();

    if (
      settings.notifications.pushEnabled &&
      settings.notifications.systemNotifications &&
      !settings.notifications.allDisabled &&
      typeof Notification !== 'undefined' &&
      Notification.permission === 'granted'
    ) {
      void obtainFcmDeviceToken().then((res) => {
        if (cancelled || !res.ok || !res.token) return;
        return upsertUserPushToken({
          uid: user.uid,
          token: res.token,
          platform: detectPushPlatform(),
          userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
          permission: 'granted',
        }).catch(() => undefined);
      });
    }

    void subscribeForegroundFcmMessages((msg) => {
      if (cancelled) return;
      const dedupeKey = msg.data.dedupeKey;
      if (dedupeKey && seenNotifDedupeRef.current.has(dedupeKey)) return;
      if (dedupeKey) seenNotifDedupeRef.current.add(dedupeKey);
      if (settingsRef.current.notifications.allDisabled) return;
      if (profileRef.current?.status === 'dnd') return;
      if (
        settingsRef.current.notifications.systemNotifications &&
        typeof document !== 'undefined' &&
        document.hidden
      ) {
        void showOrbitSystemNotification({
          title: msg.title,
          body: msg.body,
          tag: dedupeKey || `fcm-${Date.now()}`,
          targetUrl: msg.data.targetUrl || '/',
          dmThreadId: msg.data.dmThreadId,
          serverId: msg.data.serverId,
          channelId: msg.data.channelId,
          messageId: msg.data.messageId,
          type: msg.data.type,
        });
      }
    }).then((unsub) => {
      if (cancelled) {
        unsub();
      } else {
        unsubForeground = unsub;
      }
    });

    return () => {
      cancelled = true;
      unsubForeground?.();
    };
  }, [
    user,
    settings.notifications.pushEnabled,
    settings.notifications.systemNotifications,
    settings.notifications.allDisabled,
  ]);

  // Deep-link handling from URL query params, Service Worker clicks & custom navigation events
  useEffect(() => {
    if (!user) return;
    const initialTarget = parseNotificationDeepLink(window.location.search);
    if (initialTarget) {
      applyDeepLinkNavigation(initialTarget);
      window.history.replaceState({}, '', '/');
    }

    const onSwMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; payload?: Record<string, string> } | undefined;
      if (!data || data.type !== 'ORBIT_NAVIGATE' || !data.payload) return;
      const payload = data.payload;
      if (payload.notificationId) {
        void markUserNotificationRead(user.uid, payload.notificationId, true).catch(() => undefined);
      }
      const fromUrl = payload.targetUrl?.includes('?')
        ? parseNotificationDeepLink(payload.targetUrl.slice(payload.targetUrl.indexOf('?')))
        : null;
      applyDeepLinkNavigation(
        fromUrl || {
          dmThreadId: payload.dmThreadId || undefined,
          serverId: payload.serverId || undefined,
          channelId: payload.channelId || undefined,
          messageId: payload.messageId || undefined,
        }
      );
    };

    const onOrbitNavigate = (event: Event) => {
      const detail = (event as CustomEvent<Record<string, string>>).detail;
      if (!detail) return;
      if (detail.notificationId) {
        void markUserNotificationRead(user.uid, detail.notificationId, true).catch(() => undefined);
      }
      applyDeepLinkNavigation({
        dmThreadId: detail.dmThreadId || undefined,
        serverId: detail.serverId || undefined,
        channelId: detail.channelId || undefined,
        messageId: detail.messageId || undefined,
      });
    };

    navigator.serviceWorker?.addEventListener('message', onSwMessage);
    window.addEventListener('orbit:navigate', onOrbitNavigate);
    return () => {
      navigator.serviceWorker?.removeEventListener('message', onSwMessage);
      window.removeEventListener('orbit:navigate', onOrbitNavigate);
    };
  }, [user]);

  // Bootstrap starter official Orbit server once per authenticated profile
  useEffect(() => {
    const activeProfile = profileRef.current;
    if (!activeProfile) {
      setStarterReady(false);
      bootstrappedUidRef.current = null;
      return;
    }
    if (bootstrappedUidRef.current === activeProfile.uid && syncNonce === 0) {
      setStarterReady(true);
      return;
    }
    let cancelled = false;
    setStarterReady(false);
    ensureOrbitStarterHubs(activeProfile)
      .then(() => {
        if (!cancelled) {
          bootstrappedUidRef.current = activeProfile.uid;
          setSyncError(null);
        }
      })
      .catch((err) => {
        console.error('Orbit starter hub setup failed:', err);
        if (!cancelled) {
          setSyncError('Topluluk verileri eşitlenirken bağlantı sorunu oluştu.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setStarterReady(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [profile?.uid, syncNonce]);

  // Subscribe to user's joinedServers list
  useEffect(() => {
    if (!user) {
      setJoinedServersLoaded(false);
      return;
    }
    const q = query(
      collection(db, 'users', user.uid, 'joinedServers'),
      where('uid', '==', user.uid)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as JoinedServerRef);
        setJoinedServers(list);
        setJoinedServersLoaded(true);
        const currServerId = activeServerIdRef.current;
        const pendingSrv = pendingEnteredServerRef.current;
        const hasPendingGrace = Boolean(
          pendingSrv && pendingSrv.id === currServerId && Date.now() < pendingSrv.untilMs
        );
        if (list.some((s) => s.serverId === currServerId)) {
          if (pendingSrv?.id === currServerId) {
            pendingEnteredServerRef.current = null;
          }
        } else if (list.length > 0 && !hasPendingGrace) {
          setActiveServerId(list[0].serverId);
        }
      },
      (err) => {
        console.error('joinedServers listener error:', err);
      }
    );
    return () => unsub();
  }, [user]);

  const activeMembership = useMemo(
    () => joinedServers.find((s) => s.serverId === activeServerId) || null,
    [joinedServers, activeServerId]
  );
  const hasActiveMembership = Boolean(activeMembership);

  // Verify self membership doc exists on Firestore before subscribing to member-gated subcollections
  useEffect(() => {
    if (!activeServerId || !user || !starterReady || !hasActiveMembership) {
      setConfirmedMemberServerId(null);
      return;
    }

    const unsubSelfMember = onSnapshot(
      doc(db, 'servers', activeServerId, 'members', user.uid),
      (snap) => {
        if (snap.exists()) {
          setConfirmedMemberServerId(activeServerId);
        } else {
          setConfirmedMemberServerId(null);
        }
      },
      (err) => {
        console.error('Self membership listener error:', err);
        setConfirmedMemberServerId(null);
      }
    );

    return () => unsubSelfMember();
  }, [activeServerId, user, starterReady, hasActiveMembership]);

  const hasConfirmedMembership = Boolean(
    activeServerId &&
      user &&
      starterReady &&
      activeMembership &&
      confirmedMemberServerId === activeServerId
  );

  // Subscribe to active Server metadata, categories, channels, members, events, invites, emojis
  useEffect(() => {
    if (!activeServerId || !user || !hasConfirmedMembership) {
      setActiveServer(null);
      setCategories([]);
      setChannels([]);
      setRawMembers([]);
      setRoles([]);
      setEvents([]);
      setServerInvites([]);
      setServerEmojis([]);
      return;
    }

    const unsubServer = onSnapshot(
      doc(db, 'servers', activeServerId),
      (snap) => {
        setActiveServer(snap.exists() ? (snap.data() as OrbitServer) : null);
      },
      (err) => console.error('Server doc listener error:', err)
    );

    const unsubCats = onSnapshot(
      query(collection(db, 'servers', activeServerId, 'categories'), orderBy('position', 'asc')),
      (snap) => {
        setCategories(snap.docs.map((d) => d.data() as ServerCategoryItem));
      },
      (err) => console.error('Categories listener error:', err)
    );

    const unsubChannels = onSnapshot(
      query(collection(db, 'servers', activeServerId, 'channels'), orderBy('position', 'asc')),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as ServerChannelItem);
        setChannels(list);
      },
      (err) => console.error('Channels listener error:', err)
    );

    const unsubMembers = onSnapshot(
      collection(db, 'servers', activeServerId, 'members'),
      (snap) => {
        setRawMembers(snap.docs.map((d) => d.data() as ServerMemberItem));
      },
      (err) => console.error('Members listener error:', err)
    );

    const unsubRoles = onSnapshot(
      query(collection(db, 'servers', activeServerId, 'roles'), orderBy('position', 'desc')),
      (snap) => {
        setRoles(snap.docs.map((d) => d.data() as ServerRoleItem));
      },
      (err) => console.error('Roles listener error:', err)
    );

    const unsubEvents = onSnapshot(
      collection(db, 'servers', activeServerId, 'events'),
      (snap) => {
        setEvents(snap.docs.map((d) => d.data() as ServerEventItem));
      },
      (err) => console.error('Events listener error:', err)
    );

    const unsubInvites = onSnapshot(
      collection(db, 'servers', activeServerId, 'invites'),
      (snap) => {
        setServerInvites(snap.docs.map((d) => d.data() as ServerInviteItem));
      },
      (err) => console.error('Invites listener error:', err)
    );

    const unsubEmojis = onSnapshot(
      collection(db, 'servers', activeServerId, 'emojis'),
      (snap) => {
        setServerEmojis(snap.docs.map((d) => d.data() as ServerEmojiItem));
      },
      (err) => console.error('Emojis listener error:', err)
    );

    return () => {
      unsubServer();
      unsubCats();
      unsubChannels();
      unsubMembers();
      unsubRoles();
      unsubEvents();
      unsubInvites();
      unsubEmojis();
    };
  }, [activeServerId, user, hasConfirmedMembership]);

  // Subscribe to user's personal notes, bookmarks & reminders
  useEffect(() => {
    if (!user) {
      setNotesMap({});
      setNotesLoaded(false);
      setBookmarks([]);
      setReminders([]);
      prevFriendCountRef.current = null;
      return;
    }

    const unsubNotes = onSnapshot(
      query(collection(db, 'users', user.uid, 'notes'), where('ownerUid', '==', user.uid)),
      (snap) => {
        const map: Record<string, UserPersonalNote> = {};
        snap.docs.forEach((d) => {
          const item = d.data() as UserPersonalNote;
          if (item.targetUid) map[item.targetUid] = item;
        });
        setNotesMap(map);
        setNotesLoaded(true);
      },
      (err) => console.error('notes listener error:', err)
    );

    const unsubBookmarks = onSnapshot(
      query(collection(db, 'users', user.uid, 'bookmarks'), where('ownerUid', '==', user.uid)),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as SavedBookmarkItem);
        list.sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
        setBookmarks(list);
      },
      (err) => console.error('bookmarks listener error:', err)
    );

    const unsubReminders = onSnapshot(
      query(collection(db, 'users', user.uid, 'reminders'), where('ownerUid', '==', user.uid)),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as MessageReminderItem);
        list.sort((a, b) => (a.remindAtMs || 0) - (b.remindAtMs || 0));
        setReminders(list);
      },
      (err) => console.error('reminders listener error:', err)
    );

    return () => {
      unsubNotes();
      unsubBookmarks();
      unsubReminders();
    };
  }, [user]);

  // Subscribe to DM Threads
  useEffect(() => {
    if (!user) return;
    const q = query(
      collection(db, 'dmThreads'),
      where('participantUids', 'array-contains', user.uid)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as DmThreadItem);
        list.sort((a, b) => (b.updatedAt?.toMillis() || 0) - (a.updatedAt?.toMillis() || 0));
        setDmThreads(list);
        setActiveDmThreadId((prev) =>
          prev && list.some((t) => t.id === prev) ? prev : null
        );
      },
      (err) => console.error('dmThreads listener error:', err)
    );
    return () => unsub();
  }, [user]);

  // Group conversations are private and only loaded for the signed-in member.
  useEffect(() => {
    if (!user) {
      setGroupChats([]);
      setActiveGroupChatId(null);
      return;
    }
    const groupQuery = query(
      collection(db, 'groupChats'),
      where('memberUids', 'array-contains', user.uid)
    );
    const unsubscribe = onSnapshot(groupQuery, (snapshot) => {
      const list = snapshot.docs.map((item) => ({ id: item.id, ...(item.data() as Omit<GroupChatItem, 'id'>) }));
      list.sort((a, b) => (b.updatedAt?.toMillis() || 0) - (a.updatedAt?.toMillis() || 0));
      setGroupChats(list);
      setActiveGroupChatId((current) => current && list.some((group) => group.id === current) ? current : null);
      setGroupChatToManageId((current) => current && list.some((group) => group.id === current) ? current : null);
    }, (error) => {
      console.error('groupChats listener error:', error);
      showToast('Grup sohbetleri yüklenemedi. Firebase erişim kurallarını kontrol edin.');
    });
    return () => unsubscribe();
  }, [user, showToast]);

  const friendAndPeerUidKey = useMemo(() => {
    if (!user) return '';
    const uids = new Set<string>();
    for (const m of rawMembers) {
      if (m.uid && m.uid !== user.uid) uids.add(m.uid);
    }
    for (const note of Object.values(notesMap)) {
      if (note.isFriend || note.blocked || note.ignored) {
        uids.add(note.targetUid);
      }
    }
    for (const thread of dmThreads) {
      for (const id of thread.participantUids) {
        if (id !== user.uid) uids.add(id);
      }
    }
    return Array.from(uids).slice(0, 40).sort().join(',');
  }, [user, rawMembers, notesMap, dmThreads]);

  // Real-time live profile & presence sync for active server members, friends, and DM contacts
  useEffect(() => {
    if (!user || !friendAndPeerUidKey) {
      setLiveProfilesByUid({});
      return;
    }
    const uids = friendAndPeerUidKey.split(',').filter(Boolean);
    const unsubs = uids.map((uid) =>
      onSnapshot(
        doc(db, 'users', uid),
        (snap) => {
          if (!snap.exists()) return;
          const p = snap.data() as UserPublicProfile;
          setLiveProfilesByUid((prev) => ({ ...prev, [uid]: p }));
        },
        () => {
          // ignore transient per-user read errors
        }
      )
    );
    return () => {
      unsubs.forEach((unsub) => unsub());
    };
  }, [user, friendAndPeerUidKey]);

  const members = useMemo(
    () =>
      rawMembers.map((m) => {
        const live = m.uid === profile?.uid ? profile : liveProfilesByUid[m.uid];
        if (!live) return m;
        return {
          ...m,
          displayName: live.displayName || m.displayName,
          username: live.username || m.username,
          avatarId: live.avatarId || m.avatarId,
          customAvatarUrl:
            live.customAvatarUrl !== undefined ? live.customAvatarUrl : m.customAvatarUrl,
          displayNameStyle:
            m.displayNameStyle && m.displayNameStyle !== 'default'
              ? m.displayNameStyle
              : live.displayNameStyle || m.displayNameStyle,
          avatarFrame:
            m.avatarFrame && m.avatarFrame !== 'none'
              ? m.avatarFrame
              : live.avatarFrame || m.avatarFrame,
          avatarDecoration:
            m.avatarDecoration && m.avatarDecoration !== 'none'
              ? m.avatarDecoration
              : live.avatarDecoration || m.avatarDecoration,
          status: m.uid === profile?.uid ? profile.status : live.status || m.status,
        };
      }),
    [rawMembers, profile, liveProfilesByUid]
  );

  // Heal stale member document on Firestore if current user changed profile earlier
  useEffect(() => {
    if (!activeServerId || !profile?.uid) return;
    const rawSelf = rawMembers.find((m) => m.uid === profile.uid);
    if (!rawSelf) return;
    const needsSync =
      rawSelf.displayName !== profile.displayName ||
      rawSelf.avatarId !== profile.avatarId ||
      (rawSelf.customAvatarUrl || '') !== (profile.customAvatarUrl || '');
    if (!needsSync) return;
    const syncKey = `${activeServerId}|${profile.displayName}|${profile.avatarId}|${profile.customAvatarUrl || ''}`;
    if (syncedMemberIdentityKeysRef.current.has(syncKey)) return;
    syncedMemberIdentityKeysRef.current.add(syncKey);
    void syncSingleServerMemberIdentity(activeServerId, profile.uid, {
      displayName: profile.displayName,
      avatarId: profile.avatarId,
      customAvatarUrl: profile.customAvatarUrl,
      displayNameStyle: profile.displayNameStyle,
      avatarFrame: profile.avatarFrame,
      avatarDecoration: profile.avatarDecoration,
      status: profile.status,
    });
  }, [
    activeServerId,
    rawMembers,
    profile?.uid,
    profile?.displayName,
    profile?.avatarId,
    profile?.customAvatarUrl,
    profile?.displayNameStyle,
    profile?.avatarFrame,
    profile?.avatarDecoration,
    profile?.status,
  ]);

  const triggerMilestoneCelebration = (
    milestoneId: OrbitMilestoneId,
    title: string,
    subtitle: string
  ) => {
    const uid = profileRef.current?.uid;
    if (!uid || hasRecordedMilestone(uid, milestoneId)) return;
    recordMilestone(uid, milestoneId);
    if (celebrationTimerRef.current) {
      window.clearTimeout(celebrationTimerRef.current);
    }
    setCelebration({ title, subtitle });
    celebrationTimerRef.current = window.setTimeout(() => {
      setCelebration(null);
      celebrationTimerRef.current = null;
    }, 4600);
  };

  useEffect(() => {
    return () => {
      if (celebrationTimerRef.current) {
        window.clearTimeout(celebrationTimerRef.current);
      }
    };
  }, []);

  // Load persisted notification prompt dismissal state per account
  useEffect(() => {
    if (!profile?.uid) {
      setNotifPromptDismissed(true);
      return;
    }
    try {
      const dismissed =
        window.localStorage.getItem(`orbit_notif_prompt_dismissed_${profile.uid}`) === '1';
      setNotifPromptDismissed(dismissed);
    } catch {
      setNotifPromptDismissed(false);
    }
  }, [profile?.uid]);

  // First-time welcome modal check (persisted in localStorage per UID)
  useEffect(() => {
    if (!profile?.uid || !starterReady || !joinedServersLoaded) return;
    if (welcomeCheckedUidRef.current === profile.uid) return;
    welcomeCheckedUidRef.current = profile.uid;

    const welcomeKey = `orbit_first_welcome_done_${profile.uid}`;
    try {
      if (window.localStorage.getItem(welcomeKey) === '1') return;
      const alreadyOwnsServer = joinedServers.some(
        (s) => s.role === 'owner' && s.serverId !== 'orbit-resmi'
      );
      if (alreadyOwnsServer) {
        window.localStorage.setItem(welcomeKey, '1');
        return;
      }
      setWelcomeOpen(true);
    } catch {
      // ignore storage errors
    }
  }, [profile?.uid, starterReady, joinedServersLoaded, joinedServers]);

  // Celebrate when user adds their first friend during an active session
  useEffect(() => {
    if (!notesLoaded || !profile?.uid) return;
    const friendCount = Object.values(notesMap).filter((n) => n.isFriend && !n.blocked).length;
    if (prevFriendCountRef.current === null) {
      prevFriendCountRef.current = friendCount;
      return;
    }
    if (prevFriendCountRef.current === 0 && friendCount > 0) {
      triggerMilestoneCelebration(
        'first_friend',
        'İlk arkadaşını ekledin!',
        'Artık arkadaşlarınla doğrudan mesajlaşabilir ve ortak kanallarda buluşabilirsin.'
      );
    }
    prevFriendCountRef.current = friendCount;
  }, [notesLoaded, notesMap, profile?.uid]);

  const currentMember = useMemo(
    () => members.find((m) => m.uid === user?.uid) || null,
    [members, user?.uid]
  );

  const serverPermissions = useMemo(
    () => resolveMemberServerPermissions(activeServer, currentMember, roles),
    [activeServer, currentMember, roles]
  );

  const canManageRoles =
    serverPermissions.has('administrator') || serverPermissions.has('manageRoles');
  const canManageChannels =
    serverPermissions.has('administrator') || serverPermissions.has('manageChannels');
  const canManageInvites =
    serverPermissions.has('administrator') || serverPermissions.has('manageInvites');
  const canManageEmojis =
    serverPermissions.has('administrator') || serverPermissions.has('manageEmojis');

  const viewableChannels = useMemo(() => {
    if (!currentMember) return channels;
    return channels.filter((ch) => {
      const cat = categories.find((c) => c.id === ch.categoryId) || null;
      return resolveMemberChannelPermissions(activeServer, currentMember, roles, ch, cat).has(
        'viewChannel'
      );
    });
  }, [channels, categories, activeServer, currentMember, roles]);

  const visibleChannels = useMemo(() => {
    if (!activeMembership?.hideMutedChannels) return viewableChannels;
    const mutedSet = new Set(activeMembership.mutedChannelIds || []);
    return viewableChannels.filter(
      (ch) =>
        !mutedSet.has(ch.id) &&
        activeMembership.channelNotifications?.[ch.id] !== 'muted'
    );
  }, [viewableChannels, activeMembership]);

  useEffect(() => {
    if (visibleChannels.length === 0) return;
    if (!visibleChannels.every((c) => c.serverId === activeServerId)) return;
    const pendingTarget = pendingChannelTargetRef.current;
    if (
      pendingTarget &&
      pendingTarget.serverId === activeServerId &&
      Date.now() < pendingTarget.untilMs
    ) {
      if (visibleChannels.some((c) => c.id === pendingTarget.channelId)) {
        setActiveChannelId(pendingTarget.channelId);
        pendingChannelTargetRef.current = null;
      }
      return;
    }
    if (!visibleChannels.some((c) => c.id === activeChannelId)) {
      setActiveChannelId(visibleChannels[0].id);
    }
  }, [visibleChannels, activeChannelId, activeServerId]);

  const activeChannel = useMemo(
    () => visibleChannels.find((c) => c.id === activeChannelId) || visibleChannels[0] || null,
    [visibleChannels, activeChannelId]
  );

  const activeChannelPermissions = useMemo(() => {
    const cat = categories.find((c) => c.id === activeChannel?.categoryId) || null;
    return resolveMemberChannelPermissions(activeServer, currentMember, roles, activeChannel, cat);
  }, [activeServer, currentMember, roles, activeChannel, categories]);

  const activeDmThread = useMemo(
    () => (activeDmThreadId ? dmThreads.find((t) => t.id === activeDmThreadId) || null : null),
    [dmThreads, activeDmThreadId]
  );
  const activeGroupChat = useMemo(
    () => (activeGroupChatId ? groupChats.find((group) => group.id === activeGroupChatId) || null : null),
    [groupChats, activeGroupChatId]
  );
  useEffect(() => {
    if (activeDmThreadId) setActiveGroupChatId(null);
  }, [activeDmThreadId]);
  const groupChatToManage = useMemo(
    () => (groupChatToManageId ? groupChats.find((group) => group.id === groupChatToManageId) || null : null),
    [groupChats, groupChatToManageId]
  );
  const groupChatFriends = useMemo(
    () => Object.values(notesMap)
      .filter((note) => note.isFriend && !note.blocked && !note.ignored)
      .map((note) => liveProfilesByUid[note.targetUid])
      .filter((friend): friend is UserPublicProfile => Boolean(friend && friend.uid !== profile?.uid)),
    [notesMap, liveProfilesByUid, profile?.uid]
  );

  useEffect(() => {
    let pageTitle = 'Orbit';
    if (mainMode === 'dm') {
      const otherUid = activeDmThread?.participantUids.find((uid) => uid !== user?.uid);
      const peer = otherUid ? activeDmThread?.participantProfiles?.[otherUid] : undefined;
      pageTitle = peer?.displayName
        ? `@${peer.username || peer.displayName} · Mesajlar | Orbit`
        : 'Arkadaşlar | Orbit';
    } else if (mainMode === 'discover') {
      pageTitle = 'Toplulukları Keşfet | Orbit';
    } else if (mainMode === 'quests') {
      pageTitle = 'Görevler | Orbit';
    } else if (mainMode === 'shop') {
      pageTitle = 'Orbit Mağaza | Orbit';
    } else if (mainMode === 'wallet') {
      pageTitle = 'Orbit Cüzdan | Orbit';
    } else if (mainMode === 'beta') {
      pageTitle = 'Beta Ayrıcalıkları | Orbit';
    } else if (activeChannel?.name && activeServer?.name) {
      pageTitle = `#${activeChannel.name} · ${activeServer.name} | Orbit`;
    } else if (activeServer?.name) {
      pageTitle = `${activeServer.name} | Orbit`;
    } else {
      pageTitle = 'Sohbet Alanı | Orbit';
    }

    applyOrbitPageMeta({
      title: pageTitle,
      description: 'Orbit topluluk, sesli oda ve gerçek zamanlı iletişim çalışma alanı.',
      robots: 'noindex, nofollow',
      canonicalPath: null,
    });
  }, [
    mainMode,
    user?.uid,
    activeServer?.name,
    activeChannel?.name,
    activeDmThread,
  ]);

  const favoriteChannels = useMemo(() => {
    const favIds = activeMembership?.favoriteChannelIds || [];
    return visibleChannels.filter((c) => favIds.includes(c.id));
  }, [visibleChannels, activeMembership]);

  const pinnedChannels = useMemo(() => {
    const pinIds = activeMembership?.pinnedChannelIds || [];
    return visibleChannels.filter((c) => pinIds.includes(c.id));
  }, [visibleChannels, activeMembership]);

  const connectedVoiceChannel = useMemo(
    () => visibleChannels.find((c) => c.id === voiceConnectedChannelId) || null,
    [visibleChannels, voiceConnectedChannelId]
  );

  const memberGroups = useMemo(() => {
    const hoistedRoles = [...roles]
      .filter((r) => !r.isDefault && r.hoist)
      .sort((a, b) => b.position - a.position);

    const groups: {
      id: string;
      label: string;
      color?: string;
      members: ServerMemberItem[];
    }[] = [];
    const assignedUids = new Set<string>();

    const owners = members.filter((m) => m.role === 'owner' || m.uid === activeServer?.ownerUid);
    if (owners.length > 0) {
      owners.forEach((m) => assignedUids.add(m.uid));
      groups.push({ id: 'group-owner', label: 'Sunucu Sahibi', color: '#F59E0B', members: owners });
    }

    for (const r of hoistedRoles) {
      const list = members.filter(
        (m) => !assignedUids.has(m.uid) && Boolean(m.roleIds?.includes(r.id))
      );
      if (list.length > 0) {
        list.forEach((m) => assignedUids.add(m.uid));
        groups.push({ id: `group-${r.id}`, label: r.name, color: r.color, members: list });
      }
    }

    const rest = members.filter((m) => !assignedUids.has(m.uid));
    if (rest.length > 0) {
      groups.push({ id: 'group-members', label: 'Üyeler', members: rest });
    }
    return groups;
  }, [members, roles, activeServer?.ownerUid]);

  const inspectedMember = useMemo(() => {
    if (!inspectedUser || mainMode !== 'server') return null;
    return members.find((m) => m.uid === inspectedUser.uid) || null;
  }, [inspectedUser, mainMode, members]);

  const inspectedMemberRoles = useMemo(
    () => getMemberRoles(inspectedMember || undefined, roles),
    [inspectedMember, roles]
  );

  const liveStatusByUid = useMemo(() => {
    const map: Record<string, OrbitPresenceStatus> = {};
    for (const [uid, p] of Object.entries(liveProfilesByUid)) {
      if (p.status) map[uid] = p.status;
    }
    for (const m of members) {
      if (m.status) map[m.uid] = m.status;
    }
    if (profile?.uid) {
      map[profile.uid] = profile.status;
    }
    return map;
  }, [liveProfilesByUid, members, profile?.uid, profile?.status]);

  const resolvedInspectedUser = useMemo(() => {
    if (!inspectedUser) return null;
    if (profile && inspectedUser.uid === profile.uid) return profile;
    const livePeer = liveProfilesByUid[inspectedUser.uid];
    if (livePeer) return livePeer;
    if (inspectedMember?.status && inspectedMember.status !== inspectedUser.status) {
      return { ...inspectedUser, status: inspectedMember.status };
    }
    return inspectedUser;
  }, [inspectedUser, profile, liveProfilesByUid, inspectedMember]);

  if (!profile || !user) return null;

  if (profile.isDeactivated) {
    return (
      <div className="min-h-screen w-full orbit-bg flex items-center justify-center p-4">
        <Card surface="surface" padding="lg" elevation={3} className="w-full max-w-md space-y-4 text-center">
          <div className="w-12 h-12 rounded-full bg-[var(--orb-warning-soft)] text-[var(--orb-warning-text)] mx-auto flex items-center justify-center">
            <Icon icon={ShieldOff} size="lg" tone="warning" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-bold text-[var(--orb-text-primary)]">
              Hesabın Geçici Olarak Devre Dışı
            </h1>
            <p className="text-xs text-[var(--orb-text-muted)] leading-relaxed">
              @{profile.username} hesabı şu anda devre dışı bırakılmış durumda. Verilerin güvende;
              istediğin zaman tek tıkla yeniden etkinleştirebilirsin.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2 pt-1">
            <Button
              variant="primary"
              fullWidth
              leftIcon={RotateCcw}
              onClick={() => {
                void updateUserEconomyOrCosmetic(profile.uid, { isDeactivated: false });
              }}
            >
              Hesabı Yeniden Etkinleştir
            </Button>
            <Button variant="secondary" fullWidth leftIcon={LogOut} onClick={() => void logout()}>
              Çıkış Yap
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  const totalUnread = joinedServers.reduce((acc, s) => acc + (s.unreadCount || 0), 0);
  const unreadNotificationsCount = notifications.filter((n) => !n.read).length;
  const pendingRemindersCount = reminders.filter((r) => !r.completed).length;

  const canOpenAdminPanel =
    adminSession.authorized && getAccessibleAdminSections(adminSession).length > 0;

  const handleOpenUserProfile = async (targetUid: string) => {
    if (targetUid === ORBIT_BOT_UID || targetUid === ORBIT_BOT_USERNAME) {
      setOrbitBotModalOpen(true);
      return;
    }
    if (targetUid === profile.uid) {
      setInspectedUser(profile);
      return;
    }
    const fetched = await fetchUserProfile(targetUid);
    if (fetched) {
      setInspectedUser(fetched);
      return;
    }
    const deletedRecord = await checkUidDeleted(targetUid);
    if (deletedRecord) {
      setInspectedUser({
        uid: targetUid,
        username: DELETED_USER_HANDLE,
        displayName: DELETED_USER_DISPLAY_NAME,
        avatarId: 'monogram',
        status: 'offline',
        bio: 'Bu hesap kalıcı olarak silinmiştir.',
        betaCohort: 'open_beta',
        createdAt: profile.createdAt,
        updatedAt: profile.updatedAt,
      });
      return;
    }
    showToast('Kullanıcı profili bulunamadı.');
  };

  const handleChangeStatus = async (nextStatus: OrbitPresenceStatus) => {
    try {
      await updateOrbitStatus(profile.uid, nextStatus, {
        serverIds: joinedServers.map((s) => s.serverId),
        dmThreadIds: dmThreads.map((t) => t.id),
      });
    } catch (err) {
      console.error('Status update error:', err);
      showToast('Çevrimiçi durumu güncellenirken bir hata oluştu.');
    }
  };

  const handleToggleFavoriteChannel = async (chId: string) => {
    if (!activeMembership) return;
    const current = activeMembership.favoriteChannelIds || [];
    const next = current.includes(chId)
      ? current.filter((id) => id !== chId)
      : [...current, chId];
    await updateJoinedServerPrefs(profile.uid, activeServerId, {
      favoriteChannelIds: next,
    });
  };

  const handleToggleMuteChannel = async (chId: string) => {
    if (!activeMembership) return;
    const currentMuted = activeMembership.mutedChannelIds || [];
    const currentlyMuted =
      currentMuted.includes(chId) || activeMembership.channelNotifications?.[chId] === 'muted';
    const nextMutedIds = currentlyMuted
      ? currentMuted.filter((id) => id !== chId)
      : Array.from(new Set([...currentMuted, chId]));
    const nextMap = {
      ...(activeMembership.channelNotifications || {}),
      [chId]: currentlyMuted ? ('all' as const) : ('muted' as const),
    };
    await updateJoinedServerPrefs(profile.uid, activeServerId, {
      mutedChannelIds: nextMutedIds,
      channelNotifications: nextMap,
    });
  };

  const handleJoinVoiceChannel = async (chId: string) => {
    const prevServerId = voiceConnectedServerId;
    const prevChannelId = voiceConnectedChannelId;
    const targetCh =
      visibleChannels.find((c) => c.id === chId) || channels.find((c) => c.id === chId) || null;
    const targetServerName = activeServer?.name || activeMembership?.name || 'Sunucu';
    const isSameVoiceChannel = prevChannelId === chId && prevServerId === activeServerId;
    const joinedAtMs =
      isSameVoiceChannel && voiceConnectedAtMs && voiceConnectedAtMs > 0
        ? voiceConnectedAtMs
        : Date.now();

    if (!isSameVoiceChannel && isVoiceSoundCuesEnabled && !voiceDeafened) {
      playOrbitVoiceSound('voice_join', {
        volumePct: settings.voice.soundboardVolume,
        theme: settings.voice.voiceSoundTheme ?? 'orbit',
        enabled: true,
      });
    }

    setVoiceConnectedServerId(activeServerId);
    setVoiceConnectedChannelId(chId);
    setVoiceConnectedInfo({
      serverId: activeServerId,
      serverName: targetServerName,
      channelId: chId,
      channelName: targetCh?.name || 'Ses Kanalı',
    });
    setVoiceConnectedAtMs(joinedAtMs);
    if (activeVoiceStorageKey) {
      try {
        window.sessionStorage.setItem(
          activeVoiceStorageKey,
          JSON.stringify({
            serverId: activeServerId,
            serverName: targetServerName,
            channelId: chId,
            channelName: targetCh?.name || 'Ses Kanalı',
            startedAtMs: joinedAtMs,
          })
        );
      } catch {
        // ignore storage errors
      }
    }

    if (prevServerId && prevServerId !== activeServerId) {
      void updateVoiceMemberState({
        serverId: prevServerId,
        uid: profile.uid,
        voiceChannelId: '',
        voiceMuted,
        voiceDeafened,
        voiceJoinedAtMs: 0,
        isSpeaking: false,
      }).catch(() => undefined);
    }

    try {
      await updateVoiceMemberState({
        serverId: activeServerId,
        uid: profile.uid,
        voiceChannelId: chId,
        voiceMuted,
        voiceDeafened,
        voiceJoinedAtMs: joinedAtMs,
        isSpeaking: false,
      });
    } catch (err) {
      console.error('Voice join sync error:', err);
      showToast('Ses odasına katılırken bağlantı güncellenemedi.');
    }
  };

  const handleDisconnectVoice = async () => {
    const srvId = voiceConnectedServerId || activeServerId;
    if (voiceConnectedChannelId && isVoiceSoundCuesEnabled && !voiceDeafened) {
      playOrbitVoiceSound('voice_leave', {
        volumePct: settings.voice.soundboardVolume,
        theme: settings.voice.voiceSoundTheme ?? 'orbit',
        enabled: true,
      });
    }
    setVoiceConnectedChannelId(null);
    setVoiceConnectedServerId(null);
    setVoiceConnectedInfo(null);
    setVoiceConnectedAtMs(null);
    if (activeVoiceStorageKey) {
      try {
        window.sessionStorage.removeItem(activeVoiceStorageKey);
      } catch {
        // ignore storage errors
      }
    }
    if (srvId) {
      try {
        await updateVoiceMemberState({
          serverId: srvId,
          uid: profile.uid,
          voiceChannelId: '',
          voiceMuted,
          voiceDeafened,
          voiceJoinedAtMs: 0,
          isSpeaking: false,
        });
      } catch (err) {
        console.error('Voice disconnect sync error:', err);
        showToast('Ses bağlantısı kapatılırken sunucu güncellenemedi.');
      }
    }
  };

  const handleToggleMute = async () => {
    const nextMuted = !voiceMuted;
    setVoiceMuted(nextMuted);
    if (isVoiceSoundCuesEnabled && !voiceDeafened) {
      playOrbitVoiceSound(nextMuted ? 'mute' : 'unmute', {
        volumePct: settings.voice.soundboardVolume,
        theme: settings.voice.voiceSoundTheme ?? 'orbit',
        enabled: true,
      });
    }
    if (voiceConnectedServerId && voiceConnectedChannelId) {
      try {
        await updateVoiceMemberState({
          serverId: voiceConnectedServerId,
          uid: profile.uid,
          voiceChannelId: voiceConnectedChannelId,
          voiceMuted: nextMuted,
          voiceDeafened,
          isSpeaking: false,
        });
      } catch {
        showToast('Mikrofon durumu güncellenemedi.');
      }
    }
  };

  const handleToggleDeafen = async () => {
    const nextDeafened = !voiceDeafened;
    setVoiceDeafened(nextDeafened);
    if (isVoiceSoundCuesEnabled) {
      playOrbitVoiceSound(nextDeafened ? 'deafen' : 'undeafen', {
        volumePct: settings.voice.soundboardVolume,
        theme: settings.voice.voiceSoundTheme ?? 'orbit',
        enabled: true,
      });
    }
    if (voiceConnectedServerId && voiceConnectedChannelId) {
      try {
        await updateVoiceMemberState({
          serverId: voiceConnectedServerId,
          uid: profile.uid,
          voiceChannelId: voiceConnectedChannelId,
          voiceMuted,
          voiceDeafened: nextDeafened,
          isSpeaking: false,
        });
      } catch {
        showToast('Kulaklık durumu güncellenemedi.');
      }
    }
  };

  const renderChannelIcon = (ch: ServerChannelItem, isActive: boolean) => {
    if (ch.type === 'announcement') {
      return <Icon icon={Megaphone} size="sm" tone="warning" className="shrink-0" />;
    }
    if (ch.type === 'voice') {
      return (
        <Icon
          icon={Volume2}
          size="sm"
          tone={isActive ? 'success' : 'muted'}
          className="shrink-0"
        />
      );
    }
    if (ch.type === 'rules') {
      return (
        <Icon
          icon={ScrollText}
          size="sm"
          tone={isActive ? 'primary' : 'muted'}
          className="shrink-0"
        />
      );
    }
    if (ch.type === 'forum') {
      return (
        <Icon
          icon={MessagesSquare}
          size="sm"
          tone={isActive ? 'accent' : 'muted'}
          className="shrink-0"
        />
      );
    }
    if (ch.type === 'media') {
      return (
        <Icon
          icon={ImageIcon}
          size="sm"
          tone={isActive ? 'info' : 'muted'}
          className="shrink-0"
        />
      );
    }
    return (
      <Icon
        icon={Hash}
        size="sm"
        tone={isActive ? 'primary' : 'muted'}
        className="shrink-0"
      />
    );
  };

  // Context Sheet Items for Server Icon Long Press
  const serverContextItems: ContextActionItem[] = contextServer
    ? [
        {
          id: 'open',
          label: 'Sunucuyu Aç',
          icon: <Icon icon={MessageSquare} size="sm" tone="muted" />,
          onClick: () => {
            setActiveServerId(contextServer.serverId);
            setMainMode('server');
            setMobileDrawerOpen(false);
          },
        },
        {
          id: 'mark-read',
          label: 'Okunmuş Olarak İşaretle',
          icon: <Icon icon={CheckCheck} size="sm" tone="success" />,
          onClick: () => {
            void updateJoinedServerPrefs(profile.uid, contextServer.serverId, { unreadCount: 0 });
            showToast(`${contextServer.name} okundu olarak işaretlendi.`);
          },
        },
        {
          id: 'mute',
          label: contextServer.muted ? 'Bildirimleri Aç' : 'Sunucuyu Sessize Al',
          icon: <Icon icon={contextServer.muted ? Bell : BellOff} size="sm" tone="muted" />,
          onClick: () => {
            const nextMuted = !contextServer.muted;
            void updateJoinedServerPrefs(profile.uid, contextServer.serverId, { muted: nextMuted });
            showToast(nextMuted ? 'Sunucu bildirimleri sessize alındı.' : 'Sunucu bildirimleri açıldı.');
          },
        },
        {
          id: 'customize',
          label: 'Sunucu İkonu & Ayarlarını Düzenle',
          sublabel: contextServer.role === 'owner' ? 'Ad, ikon rengi, açıklama' : 'Sunucu bilgileri',
          icon: <Icon icon={Palette} size="sm" tone="accent" />,
          tone: 'accent',
          onClick: () => {
            setActiveServerId(contextServer.serverId);
            setMainMode('server');
            setServerSettingsOpen(true);
          },
        },
        ...(activeServer?.id === contextServer.serverId && activeServer.inviteCode
          ? [
              {
                id: 'copy-invite',
                label: 'Davet Bağlantısını Kopyala',
                sublabel: activeServer.inviteCode,
                icon: <Icon icon={Link2} size="sm" tone="accent" />,
                onClick: () => {
                  void navigator.clipboard?.writeText(
                    `https://orbitsohbet.com/davet/${activeServer.inviteCode}`
                  );
                  showToast(`Davet bağlantısı kopyalandı: ${activeServer.inviteCode}`);
                },
              },
            ]
          : []),
        {
          id: 'create-channel',
          label: 'Yeni Kanal Oluştur',
          icon: <Icon icon={Plus} size="sm" tone="muted" />,
          onClick: () => {
            setActiveServerId(contextServer.serverId);
            setMainMode('server');
            setQuickCreateCatId(categories[0]?.id || '');
            setQuickCreateMode('channel');
          },
        },
        ...(contextServer.role !== 'owner'
          ? [
              {
                id: 'leave',
                label: 'Sunucudan Ayrıl',
                icon: <Icon icon={LogOut} size="sm" tone="danger" />,
                tone: 'danger' as const,
                onClick: () => {
                  void leaveOrbitServer(profile.uid, contextServer.serverId).then(() => {
                    showToast(`${contextServer.name} sunucusundan ayrıldın.`);
                  });
                },
              },
            ]
          : []),
      ]
    : [];

  // Context Sheet Items for Channel Long Press
  const channelContextItems: ContextActionItem[] = contextChannel
    ? (() => {
        const isFav = Boolean(activeMembership?.favoriteChannelIds?.includes(contextChannel.id));
        const isPinned = Boolean(activeMembership?.pinnedChannelIds?.includes(contextChannel.id));
        const isMuted = Boolean(
          activeMembership?.mutedChannelIds?.includes(contextChannel.id) ||
            activeMembership?.channelNotifications?.[contextChannel.id] === 'muted'
        );
        const currentNotifMode = activeMembership?.channelNotifications?.[contextChannel.id] || 'all';
        const notifModeLabel =
          currentNotifMode === 'all'
            ? 'Tüm Mesajlar'
            : currentNotifMode === 'mentions'
              ? 'Yalnızca Bahsetmeler'
              : 'Sessizde';

        return [
          {
            id: 'open-ch',
            label: contextChannel.type === 'voice' ? 'Sesli Odaya Katıl' : 'Kanala Geç',
            icon:
              contextChannel.type === 'voice' ? (
                <Icon icon={Volume2} size="sm" tone="success" />
              ) : (
                <Icon icon={Hash} size="sm" tone="muted" />
              ),
            onClick: () => {
              setMainMode('server');
              setActiveChannelId(contextChannel.id);
              setMobileDrawerOpen(false);
              if (contextChannel.type === 'voice') {
                void handleJoinVoiceChannel(contextChannel.id);
              }
            },
          },
          {
            id: 'pin-ch',
            label: isPinned ? 'Üste Sabitlemeyi Kaldır' : 'Kanalı Üste Sabitle',
            icon: <Icon icon={Pin} size="sm" tone={isPinned ? 'accent' : 'muted'} />,
            onClick: () => {
              if (!activeMembership) return;
              const curr = activeMembership.pinnedChannelIds || [];
              const next = curr.includes(contextChannel.id)
                ? curr.filter((id) => id !== contextChannel.id)
                : [...curr, contextChannel.id];
              void updateJoinedServerPrefs(profile.uid, activeServerId, { pinnedChannelIds: next });
              showToast(isPinned ? 'Sabitlenenlerden çıkarıldı.' : 'Kanal üste sabitlendi.');
            },
          },
          {
            id: 'fav',
            label: isFav ? 'Favorilerden Çıkar' : 'Favorilere Ekle',
            icon: (
              <Icon
                icon={Star}
                size="sm"
                tone={isFav ? 'warning' : 'muted'}
                className={isFav ? 'fill-current' : ''}
              />
            ),
            tone: 'amber' as const,
            onClick: () => {
              void handleToggleFavoriteChannel(contextChannel.id);
              showToast(isFav ? 'Favorilerden çıkarıldı.' : 'Favorilere eklendi.');
            },
          },
          {
            id: 'mute-ch',
            label: isMuted ? 'Kanal Sesini Aç' : 'Kanalı Sustur',
            icon: <Icon icon={isMuted ? Bell : BellOff} size="sm" tone="muted" />,
            onClick: () => {
              if (!activeMembership) return;
              const currMuted = activeMembership.mutedChannelIds || [];
              const nextMuted = isMuted
                ? currMuted.filter((id) => id !== contextChannel.id)
                : [...currMuted, contextChannel.id];
              const nextMap = {
                ...(activeMembership.channelNotifications || {}),
                [contextChannel.id]: isMuted ? ('all' as const) : ('muted' as const),
              };
              void updateJoinedServerPrefs(profile.uid, activeServerId, {
                mutedChannelIds: nextMuted,
                channelNotifications: nextMap,
              });
              showToast(isMuted ? 'Kanal bildirimleri açıldı.' : 'Kanal susturuldu.');
            },
          },
          {
            id: 'mark-read-ch',
            label: 'Okunmuş Olarak İşaretle',
            icon: <Icon icon={CheckCheck} size="sm" tone="success" />,
            onClick: () => {
              if (!activeMembership) return;
              void updateJoinedServerPrefs(profile.uid, activeServerId, { unreadCount: 0 });
              showToast(`#${contextChannel.name} okundu olarak işaretlendi.`);
            },
          },
          {
            id: 'invite-ch',
            label: 'Davet et',
            icon: <Icon icon={UserPlus} size="sm" tone="accent" />,
            onClick: () => {
              const code = activeServer?.inviteCode || 'ORBITRESMI';
              void navigator.clipboard?.writeText(`https://orbitsohbet.com/davet/${code}`);
              showToast(`#${contextChannel.name} davet bağlantısı kopyalandı: ${code}`);
            },
          },
          {
            id: 'notif-ch-modal',
            label: 'Bildirim Ayarları...',
            sublabel: `Şu an: ${notifModeLabel}`,
            icon: <Icon icon={Bell} size="sm" tone="accent" />,
            onClick: () => {
              setEditingChannel(contextChannel);
              setChannelSettingsSubView('notifications');
              setChannelSettingsOpen(true);
            },
          },
          ...(canManageChannels
            ? [
                {
                  id: 'edit-ch',
                  label: 'Kanalı Düzenle & İzinler',
                  sublabel: 'Ad, konu, yavaş mod ve rol izinleri',
                  icon: <Icon icon={SlidersHorizontal} size="sm" tone="accent" />,
                  tone: 'accent' as const,
                  onClick: () => {
                    setEditingChannel(contextChannel);
                    setChannelSettingsSubView('main');
                    setChannelSettingsOpen(true);
                  },
                },
                {
                  id: 'dup-ch',
                  label: 'Kanalı Çoğalt',
                  icon: <Icon icon={Copy} size="sm" tone="muted" />,
                  onClick: () => {
                    void duplicateServerChannel({
                      serverId: contextChannel.serverId,
                      sourceChannel: {
                        name: contextChannel.name,
                        topic: contextChannel.topic,
                        type: contextChannel.type,
                        categoryId: contextChannel.categoryId,
                        isPrivate: contextChannel.isPrivate,
                        slowmodeSeconds: contextChannel.slowmodeSeconds,
                        threadAutoArchiveMinutes: contextChannel.threadAutoArchiveMinutes,
                        permissionOverrides: contextChannel.permissionOverrides,
                      },
                      position: channels.length + 1,
                      createdBy: profile.uid,
                    })
                      .then((newId) => {
                        setMainMode('server');
                        setActiveChannelId(newId);
                        showToast(`#${contextChannel.name}-kopya oluşturuldu.`);
                      })
                      .catch(() => {
                        showToast('Kanal çoğaltılamadı.');
                      });
                  },
                },
              ]
            : []),
          {
            id: 'copy-ch',
            label: 'Kanal Bağlantısını Kopyala',
            icon: <Icon icon={Link2} size="sm" tone="muted" />,
            onClick: () => {
              void navigator.clipboard?.writeText(
                `https://orbitsohbet.com/sunucu/${activeServerId}/${contextChannel.id}`
              );
              showToast(`#${contextChannel.name} bağlantısı kopyalandı.`);
            },
          },
          ...(settings.advanced.developerMode
            ? [
                {
                  id: 'copy-ch-id',
                  label: 'Kanal ID Kopyala',
                  sublabel: contextChannel.id,
                  icon: <Icon icon={Copy} size="sm" tone="accent" />,
                  onClick: () => {
                    void navigator.clipboard?.writeText(contextChannel.id);
                    showToast(`Kanal ID kopyalandı: ${contextChannel.id}`);
                  },
                },
              ]
            : []),
          ...(canManageChannels
            ? [
                {
                  id: 'delete-ch',
                  label: 'Kanalı Sil',
                  icon: <Icon icon={Trash2} size="sm" tone="danger" />,
                  tone: 'danger' as const,
                  onClick: () => {
                    setDeleteConfirmChannel(contextChannel);
                  },
                },
              ]
            : []),
        ];
      })()
    : [];

  return (
    <div className="h-[100dvh] w-full orbit-bg flex overflow-hidden relative">
      {/* Toast Notification */}
      <AnimatePresence>
        {toastText && (
          <motion.div
            initial={{ opacity: 0, y: -14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.96 }}
            role="status"
            aria-live="polite"
            className="fixed top-4 left-1/2 -translate-x-1/2 z-[var(--orb-z-toast)] px-4 py-2 rounded-[var(--orb-radius-md)] bg-[var(--orb-accent)] text-[var(--orb-text-on-accent)] text-xs font-semibold shadow-[var(--orb-shadow-4)]"
          >
            {toastText}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Real-Time Clickable In-App Notification Banner */}
      <AnimatePresence>
        {liveNotifBanner && (
          <motion.div
            initial={{ opacity: 0, y: -16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.96 }}
            role="status"
            aria-live="polite"
            className="fixed top-14 right-4 z-[var(--orb-z-toast)] w-[calc(100%-2rem)] max-w-sm orbit-panel rounded-[var(--orb-radius-lg)] p-3 border border-[var(--orb-accent)]/50 shadow-[var(--orb-shadow-4)] flex items-start gap-2.5"
          >
            <button
              type="button"
              onClick={() => handleNavigateNotification(liveNotifBanner)}
              className="flex items-start gap-2.5 flex-1 min-w-0 text-left cursor-pointer"
            >
              <OrbitAvatar
                avatarId={liveNotifBanner.senderAvatarId}
                customUrl={liveNotifBanner.senderCustomAvatarUrl}
                displayName={liveNotifBanner.senderName}
                size="sm"
              />
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--orb-accent-text)]">
                  {getNotificationCategoryLabel(liveNotifBanner.type)}
                </p>
                <p className="text-xs font-bold text-[var(--orb-text-primary)] truncate">
                  {liveNotifBanner.title}
                </p>
                <p className="text-[11px] text-[var(--orb-text-muted)] line-clamp-2">
                  {liveNotifBanner.body}
                </p>
              </div>
            </button>
            <IconButton
              icon={X}
              label="Bildirimi kapat"
              size="sm"
              onClick={() => setLiveNotifBanner(null)}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mobile Left Drawer Backdrop */}
      <AnimatePresence>
        {mobileDrawerOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setMobileDrawerOpen(false)}
            className="fixed inset-0 z-[var(--orb-z-drawer)] bg-[var(--orb-backdrop)] backdrop-blur-xs lg:hidden"
          />
        )}
      </AnimatePresence>

      {/* LEFT SERVER RAIL + SECONDARY CHANNEL/DM SIDEBAR */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-[var(--orb-z-drawer)] flex transition-transform duration-200 ease-out ${
          mobileDrawerOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* FAR-LEFT SERVER RAIL */}
        <nav
          aria-label="Orbit Sunucu Çubuğu"
          className="w-[68px] sm:w-[72px] orbit-rail border-r border-[var(--orb-divider)] flex flex-col items-center py-3 gap-2 shrink-0 overflow-y-auto orbit-scroll pb-[max(0.75rem,env(safe-area-inset-bottom))]"
        >
          {/* Direkt Mesajlar */}
          <motion.button
            type="button"
            whileTap={{ scale: 0.93 }}
            onClick={() => {
              setMainMode('dm');
            }}
            title="Direkt Mesajlar"
            aria-label="Direkt Mesajlar"
            className="relative group cursor-pointer"
          >
            <span
              className={`absolute -left-3 top-1/2 -translate-y-1/2 w-1 rounded-r-full bg-[var(--orb-text-primary)] transition-all ${
                mainMode === 'dm' ? 'h-9' : 'h-0 group-hover:h-5'
              }`}
            />
            <div
              className={`w-12 h-12 flex items-center justify-center transition-all duration-150 ${
                mainMode === 'dm'
                  ? 'rounded-[16px] bg-[var(--orb-accent)] text-[var(--orb-text-on-accent)]'
                  : 'rounded-[24px] group-hover:rounded-[16px] orbit-surface group-hover:bg-[var(--orb-accent)] group-hover:text-[var(--orb-text-on-accent)]'
              }`}
            >
              <Icon icon={MessageSquare} size="lg" />
            </div>
          </motion.button>

          <Divider className="w-8 my-0.5" />

          {/* Joined Servers */}
          {joinedServers.map((srv) => {
            const active = mainMode === 'server' && activeServerId === srv.serverId;
            return (
              <ServerRailButton
                key={srv.serverId}
                srv={srv}
                iconUrl={srv.serverId === activeServer?.id ? activeServer.iconUrl : srv.iconUrl}
                active={active}
                appIcon={settings.appIcon}
                onSelect={() => {
                  enterServer(srv.serverId);
                  if (srv.unreadCount) {
                    void updateJoinedServerPrefs(profile.uid, srv.serverId, { unreadCount: 0 });
                  }
                }}
                onLongPress={() => setContextServer(srv)}
              />
            );
          })}

          {/* "+" Create or Join Server */}
          <motion.button
            type="button"
            whileTap={{ scale: 0.93 }}
            onClick={() => {
              setCreateJoinInitialStep('select');
              setCreateJoinOpen(true);
            }}
            aria-label="Sunucu Ekle veya Katıl"
            title="Sunucu Ekle veya Katıl"
            className="w-12 h-12 rounded-[24px] hover:rounded-[16px] orbit-surface hover:bg-[var(--orb-success)] hover:text-[var(--orb-text-on-success)] text-[var(--orb-success-text)] flex items-center justify-center transition-all duration-150 cursor-pointer shrink-0"
          >
            <Icon icon={Plus} size="lg" />
          </motion.button>

          {/* Compass / Discover */}
          <motion.button
            type="button"
            whileTap={{ scale: 0.93 }}
            onClick={() => {
              setMainMode('discover');
              setMobileDrawerOpen(false);
            }}
            aria-label="Keşfet"
            title="Toplulukları Keşfet"
            className={`w-12 h-12 flex items-center justify-center transition-all duration-150 cursor-pointer shrink-0 ${
              mainMode === 'discover'
                ? 'rounded-[16px] bg-[var(--orb-success)] text-[var(--orb-text-on-success)]'
                : 'rounded-[24px] hover:rounded-[16px] orbit-surface hover:bg-[var(--orb-success)] hover:text-[var(--orb-text-on-success)] text-[var(--orb-success-text)]'
            }`}
          >
            <Icon icon={Compass} size="lg" />
          </motion.button>

          <Divider className="w-8 my-0.5" />

          {/* Consolidated Orbit Hub Shortcut */}
          {(() => {
            const isHubActive =
              mainMode === 'quests' ||
              mainMode === 'shop' ||
              mainMode === 'wallet' ||
              mainMode === 'beta';
            return (
              <motion.button
                type="button"
                whileTap={{ scale: 0.93 }}
                onClick={() => {
                  if (!isHubActive) {
                    setMainMode('quests');
                  }
                  setMobileDrawerOpen(false);
                }}
                aria-label="Orbit Merkezi (Görevler, Mağaza, ORBS & Beta)"
                title="Orbit Merkezi · Görevler, Mağaza, Cüzdan & Beta"
                className={`w-12 h-12 flex items-center justify-center transition-all duration-150 cursor-pointer shrink-0 ${
                  isHubActive
                    ? 'rounded-[16px] bg-[var(--orb-accent)] text-[var(--orb-text-on-accent)] shadow-[var(--orb-shadow-2)]'
                    : 'rounded-[24px] hover:rounded-[16px] orbit-surface text-[var(--orb-text-muted)] hover:bg-[var(--orb-accent)] hover:text-[var(--orb-text-on-accent)]'
                }`}
              >
                <Icon icon={Sparkles} size="lg" />
              </motion.button>
            );
          })()}

          <div className="flex-1" />

          {canOpenAdminPanel && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.93 }}
              onClick={() => {
                setAdminPanelOpen(true);
                setMobileDrawerOpen(false);
              }}
              aria-label="Yönetim Paneli"
              title="ORBIT Yönetim Paneli"
              className={`w-12 h-12 flex items-center justify-center transition-all duration-150 cursor-pointer shrink-0 ${
                adminPanelOpen
                  ? 'rounded-[16px] bg-[var(--orb-accent)] text-[var(--orb-text-on-accent)] shadow-[var(--orb-shadow-2)]'
                  : 'rounded-[24px] hover:rounded-[16px] orbit-surface text-[var(--orb-accent-text)] hover:bg-[var(--orb-accent)] hover:text-[var(--orb-text-on-accent)]'
              }`}
            >
              <Icon icon={Shield} size="lg" />
            </motion.button>
          )}
        </nav>

        {/* SECONDARY SIDEBAR: DM Inbox OR Server Channels */}
        <div className="w-[min(calc(100vw-72px),300px)] sm:w-[276px] lg:w-[264px] orbit-sidebar border-r border-[var(--orb-divider)] flex flex-col justify-between shrink-0 min-h-0">
          {mainMode === 'dm' ? (
            <DmInboxSidebar
              profile={profile}
              threads={dmThreads}
              activeThreadId={activeDmThreadId}
              notesMap={notesMap}
              liveStatusByUid={liveStatusByUid}
              liveProfilesByUid={liveProfilesByUid}
              groupChats={groupChats}
              activeGroupChatId={activeGroupChatId}
              onSelectGroupChat={(groupId) => {
                setActiveDmThreadId(null);
                setActiveGroupChatId(groupId);
                setMainMode('dm');
                setMobileDrawerOpen(false);
              }}
              onOpenCreateGroup={() => {
                setGroupChatModalMode('create');
                setGroupChatToManageId(null);
                setGroupChatModalOpen(true);
              }}
              onOpenFriendsView={(tab = 'online') => {
                setActiveDmThreadId(null);
                setActiveGroupChatId(null);
                setFriendsTab(tab);
                setFriendsTabNonce((n) => n + 1);
                setMobileDrawerOpen(false);
              }}
              onSelectThread={(id) => {
                setActiveGroupChatId(null);
                setActiveDmThreadId(id);
                setMobileDrawerOpen(false);
              }}
              onOpenUserProfile={(uid) => void handleOpenUserProfile(uid)}
            />
          ) : (
            <div className="flex-1 flex flex-col min-h-0">
              {/* Elevated Server Header (supports custom banner image or sleek accent bar) */}
              {activeServer?.bannerUrl ? (
                <div className="relative h-24 border-b border-[var(--orb-divider)] overflow-hidden shrink-0">
                  <img
                    src={activeServer.bannerUrl}
                    alt={`${activeServer.name} afişi`}
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/20" />
                  <div className="relative z-10 h-full px-3 py-2.5 flex flex-col justify-between">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          const code = activeServer?.inviteCode || 'ORBITRESMI';
                          void navigator.clipboard?.writeText(`https://orbitsohbet.com/davet/${code}`);
                          showToast(`Davet bağlantısı kopyalandı: ${code}`);
                        }}
                        aria-label="Üye Davet Et"
                        title="Üye Davet Et"
                        className="w-7 h-7 rounded-[var(--orb-radius-md)] bg-black/45 hover:bg-black/65 text-white flex items-center justify-center backdrop-blur-xs transition-colors cursor-pointer"
                      >
                        <Icon icon={UserPlus} size="xs" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setMobileDrawerOpen(false)}
                        aria-label="Menüyü kapat"
                        className="lg:hidden w-7 h-7 rounded-[var(--orb-radius-md)] bg-black/45 hover:bg-black/65 text-white flex items-center justify-center backdrop-blur-xs transition-colors cursor-pointer"
                      >
                        <Icon icon={X} size="xs" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setServerMenuOpen(true)}
                      className="w-full px-1.5 py-1 rounded-[var(--orb-radius-md)] hover:bg-white/10 flex items-center justify-between gap-1.5 text-left transition-colors cursor-pointer"
                    >
                      <span className="text-[14px] font-bold text-white drop-shadow-sm truncate flex items-center gap-1.5 min-w-0">
                        {(activeServer.isVerified || activeServer.id === 'orbit-resmi') && (
                          <OrbitVerifiedBadge
                            variant={activeServer.id === 'orbit-resmi' ? 'official' : 'partner'}
                            size="sm"
                            showLabel={activeServer.id === 'orbit-resmi'}
                          />
                        )}
                        <span className="truncate">{activeServer.name}</span>
                        {activeMembership?.muted && (
                          <Icon icon={BellOff} size="xs" className="text-white/75 shrink-0" />
                        )}
                      </span>
                      <Icon icon={ChevronDown} size="sm" className="text-white/90 shrink-0" />
                    </button>
                  </div>
                </div>
              ) : (
                <div className="relative h-13 px-3 border-b border-[var(--orb-divider)] flex items-center justify-between gap-1 shrink-0 overflow-hidden">
                  {activeServer?.bannerStyle && (
                    <div
                      aria-hidden="true"
                      className={`absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r ${
                        ORBIT_BANNER_PRESETS.find((b) => b.id === activeServer.bannerStyle)?.grad ||
                        activeServer.iconColor
                      }`}
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => setServerMenuOpen(true)}
                    className="flex-1 min-w-0 h-9 px-1.5 rounded-[var(--orb-radius-sm)] hover:bg-[var(--orb-bg-hover)] flex items-center justify-between gap-1.5 text-left transition-colors cursor-pointer"
                  >
                    <span className="text-[14px] font-bold text-[var(--orb-text-primary)] truncate flex items-center gap-1.5 min-w-0">
                      {(activeServer?.isVerified || activeServer?.id === 'orbit-resmi') && (
                        <OrbitVerifiedBadge
                          variant={activeServer?.id === 'orbit-resmi' ? 'official' : 'partner'}
                          size="sm"
                          showLabel={activeServer?.id === 'orbit-resmi'}
                        />
                      )}
                      <span className="truncate">
                        {activeServer?.name || 'Orbit Resmi Topluluğu'}
                      </span>
                      {activeMembership?.muted && (
                        <Icon icon={BellOff} size="xs" tone="muted" className="shrink-0" />
                      )}
                    </span>
                    <Icon icon={ChevronDown} size="sm" tone="muted" className="shrink-0" />
                  </button>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <IconButton
                      icon={UserPlus}
                      label="Üye Davet Et"
                      size="sm"
                      onClick={() => {
                        const code = activeServer?.inviteCode || 'ORBITRESMI';
                        void navigator.clipboard?.writeText(`https://orbitsohbet.com/davet/${code}`);
                        showToast(`Davet bağlantısı kopyalandı: ${code}`);
                      }}
                    />
                    <IconButton
                      icon={X}
                      label="Menüyü kapat"
                      size="sm"
                      onClick={() => setMobileDrawerOpen(false)}
                      className="lg:hidden"
                    />
                  </div>
                </div>
              )}

              {/* Channel Tree */}
              <ScrollArea className="flex-1 px-2 py-3 space-y-4">
                <button
                  type="button"
                  onClick={() => setBrowseChannelsOpen(true)}
                  className="min-h-[38px] w-full px-2.5 py-1.5 rounded-[var(--orb-radius-md)] text-left flex items-center justify-between gap-2 text-xs font-semibold text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] hover:bg-[var(--orb-bg-hover)] transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <Icon icon={Layers} size="sm" tone="accent" className="shrink-0" />
                    <span className="truncate">Kanallar ve Roller</span>
                  </span>
                  <span className="text-[11px] font-medium text-[var(--orb-text-muted)] tabular-nums shrink-0">
                    {viewableChannels.length} · {roles.length}
                  </span>
                </button>

                {!starterReady && categories.length === 0 ? (
                  <ChannelTreeSkeleton />
                ) : null}

                {events.length > 0 && (
                  <div className="mx-1 orbit-surface rounded-[var(--orb-radius-md)] p-2.5 space-y-0.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--orb-accent-text)]">
                      Etkinlik · {events[0].startsAtLabel}
                    </p>
                    <p className="text-xs font-semibold text-[var(--orb-text-primary)] truncate">
                      {events[0].title}
                    </p>
                    <p className="text-[11px] text-[var(--orb-text-muted)] truncate">
                      {events[0].locationLabel}
                    </p>
                  </div>
                )}

                {pinnedChannels.length > 0 && (
                  <div className="space-y-0.5">
                    <div className="px-1.5 py-1 flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[var(--orb-text-muted)]">
                      <Icon icon={Pin} size="xs" tone="accent" className="w-3 h-3 shrink-0" />
                      <span>Sabitlenen Kanallar</span>
                    </div>
                    {pinnedChannels.map((ch) => {
                      const isActive = mainMode === 'server' && activeChannel?.id === ch.id;
                      const isMutedCh = Boolean(
                        activeMembership?.mutedChannelIds?.includes(ch.id) ||
                          activeMembership?.channelNotifications?.[ch.id] === 'muted'
                      );
                      const { voiceMembers, voiceStartedAtMs } = resolveChannelVoiceMeta(
                        ch,
                        members,
                        voiceConnectedChannelId,
                        voiceConnectedAtMs
                      );
                      return (
                        <ChannelRowButton
                          key={`pin-${ch.id}`}
                          ch={ch}
                          isActive={isActive}
                          isPinned
                          isMuted={isMutedCh}
                          voiceCount={voiceMembers.length}
                          voiceStartedAtMs={voiceStartedAtMs}
                          icon={renderChannelIcon(ch, isActive)}
                          onSelect={() => {
                            setMainMode('server');
                            setActiveChannelId(ch.id);
                            setMobileDrawerOpen(false);
                          }}
                          onLongPress={() => setContextChannel(ch)}
                        />
                      );
                    })}
                  </div>
                )}

                {settings.appearance.showFavoritesServer && favoriteChannels.length > 0 && (
                  <div className="space-y-0.5">
                    <button
                      type="button"
                      onClick={() => setFavoritesCollapsed((v) => !v)}
                      className="w-full px-1.5 py-1 flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] cursor-pointer"
                    >
                      <Icon
                        icon={favoritesCollapsed ? ChevronRight : ChevronDown}
                        size="xs"
                        className="w-3 h-3 shrink-0"
                      />
                      <Icon
                        icon={Star}
                        size="xs"
                        tone="warning"
                        className="w-3 h-3 fill-current shrink-0"
                      />
                      <span>Favoriler</span>
                    </button>
                    {!favoritesCollapsed &&
                      favoriteChannels.map((ch) => {
                        const isActive = mainMode === 'server' && activeChannel?.id === ch.id;
                        const { voiceMembers, voiceStartedAtMs } = resolveChannelVoiceMeta(
                          ch,
                          members,
                          voiceConnectedChannelId,
                          voiceConnectedAtMs
                        );
                        return (
                          <ChannelRowButton
                            key={`fav-${ch.id}`}
                            ch={ch}
                            isActive={isActive}
                            isFavorite
                            voiceCount={voiceMembers.length}
                            voiceStartedAtMs={voiceStartedAtMs}
                            icon={renderChannelIcon(ch, isActive)}
                            onSelect={() => {
                              setMainMode('server');
                              setActiveChannelId(ch.id);
                              setMobileDrawerOpen(false);
                            }}
                            onLongPress={() => setContextChannel(ch)}
                          />
                        );
                      })}
                  </div>
                )}

                {categories.map((cat) => {
                  const collapsed = collapsedCategories[cat.id];
                  const catChannels = visibleChannels.filter((c) => c.categoryId === cat.id);
                  return (
                    <div key={cat.id} className="space-y-0.5">
                      <div className="px-1.5 py-1 flex items-center justify-between gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setCollapsedCategories((prev) => ({
                              ...prev,
                              [cat.id]: !prev[cat.id],
                            }))
                          }
                          className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] truncate cursor-pointer"
                        >
                          <Icon
                            icon={collapsed ? ChevronRight : ChevronDown}
                            size="xs"
                            className="w-3 h-3 shrink-0"
                          />
                          <span className="truncate">{cat.name}</span>
                        </button>
                        {(canManageChannels || canManageRoles) && (
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setEditingCategory(cat)}
                              title="Kategori ayarları ve izinleri"
                              aria-label={`${cat.name} ayarları`}
                              className="p-0.5 text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] cursor-pointer"
                            >
                              <Icon icon={SlidersHorizontal} size="xs" />
                            </button>
                            {canManageChannels && (
                              <button
                                type="button"
                                onClick={() => {
                                  setQuickCreateCatId(cat.id);
                                  setQuickCreateMode('channel');
                                }}
                                title="Kategoriye kanal ekle"
                                aria-label="Kanal Oluştur"
                                className="p-0.5 text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] cursor-pointer"
                              >
                                <Icon icon={Plus} size="xs" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {!collapsed &&
                        catChannels.map((ch) => {
                          const isActive = mainMode === 'server' && activeChannel?.id === ch.id;
                          const isMutedCh = Boolean(
                            activeMembership?.mutedChannelIds?.includes(ch.id) ||
                              activeMembership?.channelNotifications?.[ch.id] === 'muted'
                          );
                          const { voiceMembers, voiceStartedAtMs } = resolveChannelVoiceMeta(
                            ch,
                            members,
                            voiceConnectedChannelId,
                            voiceConnectedAtMs
                          );
                          return (
                            <div key={ch.id} className="space-y-0.5">
                              <ChannelRowButton
                                ch={ch}
                                isActive={isActive}
                                isMuted={isMutedCh}
                                voiceCount={voiceMembers.length}
                                voiceStartedAtMs={voiceStartedAtMs}
                                icon={renderChannelIcon(ch, isActive)}
                                onSelect={() => {
                                  setMainMode('server');
                                  setActiveChannelId(ch.id);
                                  setMobileDrawerOpen(false);
                                }}
                                onLongPress={() => setContextChannel(ch)}
                              />
                              {voiceMembers.map((vm) => {
                                const vmStatus: OrbitPresenceStatus =
                                  vm.uid === profile.uid ? profile.status : vm.status || 'online';
                                const vmSpeaking =
                                  vm.uid === profile.uid
                                    ? !voiceMuted && !voiceDeafened && liveIsSpeaking
                                    : !vm.voiceMuted && !vm.voiceDeafened && Boolean(vm.isSpeaking);
                                const memberVoiceStartedAtMs =
                                  vm.uid === profile.uid &&
                                  voiceConnectedChannelId === ch.id &&
                                  voiceConnectedAtMs
                                    ? voiceConnectedAtMs
                                    : typeof vm.voiceJoinedAtMs === 'number' && vm.voiceJoinedAtMs > 0
                                      ? vm.voiceJoinedAtMs
                                      : null;
                                const vmSharingScreen =
                                  vm.uid === profile.uid
                                    ? Boolean(voiceScreenStream)
                                    : Boolean(
                                        voiceChannelPeerDocs.find((p) => p.uid === vm.uid)
                                          ?.screenEnabled
                                      );
                                return (
                                  <button
                                    key={vm.uid}
                                    type="button"
                                    onClick={() => void handleOpenUserProfile(vm.uid)}
                                    className="w-full pl-7 pr-2 py-1 rounded-[var(--orb-radius-sm)] hover:bg-[var(--orb-bg-hover)] flex items-center justify-between gap-2 text-xs text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] cursor-pointer"
                                  >
                                    <span className="flex items-center gap-2 min-w-0">
                                      <span
                                        className={`relative inline-flex rounded-full shrink-0 transition-shadow ${
                                          vmSpeaking ? 'ring-2 ring-[var(--orb-success)]' : ''
                                        }`}
                                      >
                                        <OrbitAvatar
                                          avatarId={vm.serverAvatarId || vm.avatarId}
                                          customUrl={
                                            vm.serverAvatarUrl ||
                                            vm.customAvatarUrl ||
                                            (vm.uid === profile.uid
                                              ? profile.customAvatarUrl
                                              : undefined)
                                          }
                                          displayName={vm.nickname || vm.displayName}
                                          size="xs"
                                        />
                                        <span
                                          title={ORBIT_STATUS_META[vmStatus].label}
                                          className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-[var(--orb-bg-sidebar)] ${
                                            ORBIT_STATUS_META[vmStatus].dotClass
                                          }`}
                                        />
                                      </span>
                                      <span
                                        className={`truncate ${
                                          vmSpeaking
                                            ? 'text-[var(--orb-success-text)] font-semibold'
                                            : ''
                                        }`}
                                      >
                                        {vm.nickname || vm.displayName}
                                      </span>
                                    </span>
                                    <span className="flex items-center gap-1.5 shrink-0">
                                      {vmSharingScreen && (
                                        <span
                                          title="Ekran Paylaşıyor"
                                          className="inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[9px] font-bold uppercase bg-[var(--orb-success-soft)] text-[var(--orb-success-text)]"
                                        >
                                          <Icon icon={MonitorUp} size="xs" className="w-2.5 h-2.5" />
                                          Ekran
                                        </span>
                                      )}
                                      {memberVoiceStartedAtMs && (
                                        <span className="text-[10px] font-semibold text-[var(--orb-success-text)] tabular-nums">
                                          <VoiceElapsedClock startedAtMs={memberVoiceStartedAtMs} />
                                        </span>
                                      )}
                                      {vm.voiceMuted && (
                                        <Icon icon={MicOff} size="xs" tone="danger" className="w-3 h-3" />
                                      )}
                                      {vm.voiceDeafened && (
                                        <Icon icon={HeadphoneOff} size="xs" tone="danger" className="w-3 h-3" />
                                      )}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          );
                        })}
                    </div>
                  );
                })}
              </ScrollArea>
            </div>
          )}

          {/* LIVE VOICE CONNECTED BAR */}
          {voiceConnectedChannelId && (connectedVoiceChannel || voiceConnectedInfo) && (() => {
            const targetSrvId =
              voiceConnectedInfo?.serverId || voiceConnectedServerId || activeServerId;
            const targetChId =
              connectedVoiceChannel?.id || voiceConnectedInfo?.channelId || voiceConnectedChannelId;
            const targetChName =
              connectedVoiceChannel?.name || voiceConnectedInfo?.channelName || 'Ses Kanalı';
            const targetSrvName = voiceConnectedInfo?.serverName;
            return (
              <div className="orbit-dock px-3 py-2 border-t border-[var(--orb-divider)] flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    enterServer(targetSrvId, targetChId);
                    setMobileDrawerOpen(false);
                  }}
                  className="min-w-0 flex-1 text-left cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <p className="text-xs font-bold text-[var(--orb-success-text)] inline-flex items-center gap-1 min-w-0">
                      <Icon icon={Signal} size="xs" tone="success" className="shrink-0" />
                      <span className="truncate">Ses Bağlantısı</span>
                    </p>
                    {voiceConnectedAtMs && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--orb-success-text)] shrink-0">
                        <Icon icon={Clock} size="xs" tone="success" className="w-3 h-3" />
                        <VoiceElapsedClock startedAtMs={voiceConnectedAtMs} />
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[var(--orb-text-muted)] truncate">
                    {targetChName}
                    {targetSrvName && targetSrvId !== activeServerId ? ` · ${targetSrvName}` : ''}
                  </p>
                </button>
                <IconButton
                  icon={PhoneOff}
                  label="Bağlantıyı Kes"
                  tone="danger"
                  size="sm"
                  onClick={() => void handleDisconnectVoice()}
                />
              </div>
            );
          })()}

          {/* BOTTOM USER DOCK */}
          <div className="orbit-dock px-2 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:pb-2 border-t border-[var(--orb-divider)] relative overflow-hidden">
            {profile.nameplateStyle && profile.nameplateStyle !== 'none' && (
              <OrbitNameplateBackdrop styleId={profile.nameplateStyle} />
            )}
            <div className="relative z-10 flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-2 min-w-0 flex-1 py-0.5 rounded-[var(--orb-radius-sm)]">
                <button
                  type="button"
                  onClick={() => setInspectedUser(profile)}
                  aria-label="Profilimi aç"
                  className="relative shrink-0 cursor-pointer rounded-full hover:opacity-90 transition-opacity"
                >
                  <OrbitAvatar
                    avatarId={profile.avatarId}
                    customUrl={profile.customAvatarUrl}
                    displayName={profile.displayName}
                    size="sm"
                    frame={profile.avatarFrame || 'orbit_pulse'}
                    decoration={profile.avatarDecoration}
                  />
                  <span
                    title={ORBIT_STATUS_META[profile.status].label}
                    className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[var(--orb-bg-dock)] ${
                      ORBIT_STATUS_META[profile.status].dotClass
                    }`}
                  />
                </button>
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => setInspectedUser(profile)}
                    className="block max-w-full text-left text-[13px] font-semibold text-[var(--orb-text-primary)] truncate leading-tight hover:underline cursor-pointer"
                  >
                    <OrbitDisplayName name={profile.displayName} styleId={profile.displayNameStyle} />
                  </button>
                  {(() => {
                    const activeStatus = resolveActiveCustomStatus(profile);
                    return (
                      <button
                        type="button"
                        onClick={() => setStatusModalOpen(true)}
                        title="Özel durumu düzenle"
                        className="inline-flex items-center gap-1 max-w-full text-[11px] text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] truncate leading-tight tabular-nums cursor-pointer"
                      >
                        {profile.status === 'dnd' && (
                          <OrbitFoxMascot pose="sleep" size="xs" className="shrink-0" />
                        )}
                        <span className="truncate">
                          {activeStatus
                            ? `${activeStatus.emoji ? `${activeStatus.emoji} ` : ''}${activeStatus.text}`
                            : ORBIT_STATUS_META[profile.status].label}
                        </span>
                        <Icon icon={ChevronDown} size="xs" tone="muted" className="w-3 h-3 shrink-0" />
                      </button>
                    );
                  })()}
                </div>
              </div>

              <div className="flex items-center gap-0.5 shrink-0">
                <IconButton
                  icon={voiceMuted ? MicOff : Mic}
                  label={voiceMuted ? 'Mikrofonu aç' : 'Mikrofonu sustur'}
                  tone={voiceMuted ? 'danger' : 'ghost'}
                  size="sm"
                  className="!w-7 !h-7 sm:!w-8 sm:!h-8"
                  onClick={() => void handleToggleMute()}
                />
                <IconButton
                  icon={voiceDeafened ? HeadphoneOff : Headphones}
                  label={voiceDeafened ? 'Kulaklığı aç' : 'Sağırlaştır'}
                  tone={voiceDeafened ? 'danger' : 'ghost'}
                  size="sm"
                  className="!w-7 !h-7 sm:!w-8 sm:!h-8"
                  onClick={() => void handleToggleDeafen()}
                />
                <div className="relative" data-orbit-notif-trigger>
                  <IconButton
                    icon={Bell}
                    label="Bildirim Merkezi ve Durum"
                    size="sm"
                    className="!w-7 !h-7 sm:!w-8 sm:!h-8"
                    active={notificationsOpen}
                    onClick={() => setNotificationsOpen((v) => !v)}
                  />
                  {unreadNotificationsCount + pendingRemindersCount > 0 && (
                    <span className="pointer-events-none absolute -top-0.5 -right-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[var(--orb-danger)] text-[9px] font-bold text-[var(--orb-text-on-danger)] flex items-center justify-center tabular-nums">
                      {unreadNotificationsCount + pendingRemindersCount > 99
                        ? '99+'
                        : unreadNotificationsCount + pendingRemindersCount}
                    </span>
                  )}
                </div>
                {canOpenAdminPanel && (
                  <IconButton
                    icon={Shield}
                    label="Yönetim Paneli"
                    tone={adminPanelOpen ? 'primary' : 'ghost'}
                    size="sm"
                    className="!w-7 !h-7 sm:!w-8 sm:!h-8"
                    onClick={() => setAdminPanelOpen(true)}
                  />
                )}
                <IconButton
                  icon={Settings}
                  label="Kullanıcı Ayarları"
                  size="sm"
                  className="!w-7 !h-7 sm:!w-8 sm:!h-8"
                  onClick={() => {
                    setSettingsInitialPage('root');
                    setSettingsOpen(true);
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* MAIN STAGE */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 relative pb-[calc(3.5rem+env(safe-area-inset-bottom))] lg:pb-0">
        <NetworkStatusBanner
          syncError={syncError}
          onRetry={() => setSyncNonce((n) => n + 1)}
          onDismissError={() => setSyncError(null)}
        />
        {systemSettings.globalAnnouncementEnabled && systemSettings.globalAnnouncementText.trim() && (
          <div
            role="status"
            className="px-3 sm:px-4 py-2 border-b border-[var(--orb-accent)]/30 bg-[var(--orb-accent-soft)] text-xs text-[var(--orb-text-primary)] flex items-center justify-between gap-2 shrink-0"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Icon icon={Megaphone} size="sm" tone="accent" className="shrink-0" />
              <span className="font-medium truncate">{systemSettings.globalAnnouncementText}</span>
            </div>
            {canOpenAdminPanel && (
              <button
                type="button"
                onClick={() => setAdminPanelOpen(true)}
                className="text-[11px] font-semibold text-[var(--orb-accent-text)] hover:underline shrink-0 cursor-pointer"
              >
                Yönetim
              </button>
            )}
          </div>
        )}
        {profile.status === 'dnd' && (
          <OrbitDndBanner
            onDisableDnd={() => void handleChangeStatus('online')}
          />
        )}
        <div className="flex-1 flex min-w-0 min-h-0 relative">
          <AnimatePresence mode="wait">
            {mainMode === 'dm' && activeGroupChat ? (
              <motion.div
                key={`stage-group-${activeGroupChat.id}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.14, ease: EASE_OUT }}
                className="flex-1 flex min-w-0 min-h-0"
              >
                <GroupChatStage
                  group={activeGroupChat}
                  profile={profile}
                  onOpenManage={() => {
                    setGroupChatModalMode('manage');
                    setGroupChatToManageId(activeGroupChat.id);
                    setGroupChatModalOpen(true);
                  }}
                  onToast={showToast}
                />
              </motion.div>
              ) : mainMode === 'dm' && !activeDmThread ? (
              <motion.div
                key="stage-friends-hub"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.14, ease: EASE_OUT }}
                className="flex-1 flex min-w-0 min-h-0"
              >
                <OrbitFriendsHub
                  profile={profile}
                  notesMap={notesMap}
                  threads={dmThreads}
                  liveStatusByUid={liveStatusByUid}
                  liveProfilesByUid={liveProfilesByUid}
                  initialTab={friendsTab}
                  tabNonce={friendsTabNonce}
                  onSelectThread={(id) => {
                    setActiveGroupChatId(null);
                    setActiveDmThreadId(id);
                    setMainMode('dm');
                    setMobileDrawerOpen(false);
                  }}
                  onOpenUserProfile={(uid) => void handleOpenUserProfile(uid)}
                  onOpenMobileMenu={() => setMobileDrawerOpen(true)}
                  onOpenBookmarksDrawer={() => {
                    setBookmarksTab('bookmarks');
                    setBookmarksDrawerOpen(true);
                  }}
                  onOpenExplore={() => setMainMode('discover')}
                  onInviteToServers={(target) => {
                    setInviteToServersTarget(target);
                    setInviteToServersOpen(true);
                  }}
                  onToast={showToast}
                />
              </motion.div>
            ) : mainMode === 'server' || mainMode === 'dm' ? (
              <motion.div
                key={`stage-${mainMode}-${activeChannelId}-${activeDmThreadId}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.14, ease: EASE_OUT }}
                className="flex-1 flex min-w-0 min-h-0"
              >
                <ChannelStage
                  profile={profile}
                  serverId={mainMode === 'server' ? activeServerId : null}
                  serverName={mainMode === 'server' ? activeServer?.name : undefined}
                  serverVerified={
                    mainMode === 'server' &&
                    Boolean(activeServer?.isVerified || activeServer?.id === 'orbit-resmi')
                  }
                  isOfficialServer={mainMode === 'server' && activeServer?.id === 'orbit-resmi'}
                  serverMeta={mainMode === 'server' ? activeServer : null}
                  channel={mainMode === 'server' ? activeChannel : null}
                  dmThread={mainMode === 'dm' ? activeDmThread : null}
                  members={members}
                  roles={roles}
                  serverEmojis={serverEmojis}
                  notesMap={notesMap}
                  bookmarkedMessageIds={bookmarks.map((b) => b.messageId)}
                  allJoinedServers={joinedServers}
                  dmThreadsList={dmThreads}
                  canSubscribeServerChannel={hasConfirmedMembership}
                  canSendMessages={
                    mainMode === 'dm' || activeChannelPermissions.has('sendMessages')
                  }
                  canManageMessages={
                    mainMode === 'server' && activeChannelPermissions.has('manageMessages')
                  }
                  canConnectVoice={
                    mainMode === 'server' && activeChannelPermissions.has('connectVoice')
                  }
                  canShareScreen={
                    mainMode === 'server' && activeChannelPermissions.has('shareScreen')
                  }
                  canMentionEveryone={
                    mainMode === 'server' &&
                    (serverPermissions.has('administrator') ||
                      serverPermissions.has('mentionEveryone'))
                  }
                  canAttachFiles={
                    mainMode === 'dm' || activeChannelPermissions.has('attachFiles')
                  }
                  canEmbedLinks={
                    mainMode === 'dm' || activeChannelPermissions.has('embedLinks')
                  }
                  canAddReactions={
                    mainMode === 'dm' || activeChannelPermissions.has('addReactions')
                  }
                  canCreateThreads={
                    mainMode === 'server' && activeChannelPermissions.has('createThreads')
                  }
                  canPinMessages={
                    mainMode === 'server' && activeChannelPermissions.has('pinMessages')
                  }
                  canDeleteOthersMessages={
                    mainMode === 'server' &&
                    (activeChannelPermissions.has('deleteMessages') ||
                      activeChannelPermissions.has('manageMessages'))
                  }
                  isFavorite={Boolean(
                    activeChannel &&
                      activeMembership?.favoriteChannelIds?.includes(activeChannel.id)
                  )}
                  onToggleFavorite={() =>
                    activeChannel && void handleToggleFavoriteChannel(activeChannel.id)
                  }
                  onOpenChannelSettings={() => {
                    setEditingChannel(activeChannel);
                    setChannelSettingsSubView('main');
                    setChannelSettingsOpen(true);
                  }}
                  onOpenUserProfile={(uid) => void handleOpenUserProfile(uid)}
                  onToggleMembersDrawer={() => setShowMembersDrawer((v) => !v)}
                  showMembersDrawer={showMembersDrawer}
                  onOpenMobileMenu={() => setMobileDrawerOpen(true)}
                  onOpenDmDirectory={() => {
                    setMainMode('dm');
                    setActiveGroupChatId(null);
                    setActiveDmThreadId(null);
                    setFriendsTab('add');
                    setFriendsTabNonce((n) => n + 1);
                    setMobileDrawerOpen(false);
                  }}
                  onOpenExplore={() => setMainMode('discover')}
                  onOpenBookmarksDrawer={() => {
                    setBookmarksTab('bookmarks');
                    setBookmarksDrawerOpen(true);
                  }}
                  onPinnedMessagesChange={setPinnedChannelMessages}
                  onToast={showToast}
                  voiceConnectedChannelId={voiceConnectedChannelId}
                  voiceConnectedAtMs={voiceConnectedAtMs}
                  voiceMuted={voiceMuted}
                  voiceDeafened={voiceDeafened}
                  liveMicLevel={liveMicLevel}
                  liveIsSpeaking={liveIsSpeaking}
                  inputDevices={inputDevices}
                  outputDevices={outputDevices}
                  micError={micError}
                  voiceCameraStream={voiceCameraStream}
                  voiceScreenStream={voiceScreenStream}
                  voiceCameraError={voiceCameraError}
                  voiceScreenShareError={voiceScreenShareError}
                  voiceRemotePeers={voiceRemotePeers}
                  isPushToTalkPressed={isPttPressed}
                  onSetPushToTalkPressed={setIsPttPressed}
                  onToggleVoiceCamera={() => void handleToggleVoiceCamera()}
                  onStopVoiceCamera={handleStopVoiceCamera}
                  onToggleVoiceScreenShare={() => void handleToggleVoiceScreenShare()}
                  onStopVoiceScreenShare={handleStopVoiceScreenShare}
                  onToggleVoiceJoin={(chId) => void handleJoinVoiceChannel(chId)}
                  onToggleVoiceMute={() => void handleToggleMute()}
                  onToggleVoiceDeafen={() => void handleToggleDeafen()}
                  onDisconnectVoice={() => void handleDisconnectVoice()}
                  onStartDirectCall={(peer, mode, threadId) => {
                    void directCall.startCall(peer, mode, threadId);
                  }}
                  onReportMessage={(msg) =>
                    setReportTarget({
                      targetType: 'message',
                      targetId: msg.id,
                      targetLabel: `${msg.authorName}: ${(msg.content || msg.attachmentName || 'Medya eki').slice(0, 64)}`,
                      serverId: mainMode === 'server' ? activeServerId : undefined,
                      channelId: mainMode === 'server' && activeChannel ? activeChannel.id : undefined,
                    })
                  }
                />
              </motion.div>
            ) : (
              <Suspense
                fallback={
                  <div className="flex-1 flex items-center justify-center p-8">
                    <div className="w-8 h-8 rounded-full border-2 border-[var(--orb-accent)] border-t-transparent animate-spin" />
                  </div>
                }
              >
                <OrbitHubViews
                  key={`hub-${mainMode}`}
                  mode={mainMode}
                  profile={profile}
                  joinedServerIds={joinedServers.map((s) => s.serverId)}
                  onEnterServer={(id) => {
                    enterServer(id);
                  }}
                  onSelectMode={(nextMode) => setMainMode(nextMode)}
                  onOpenMobileMenu={() => setMobileDrawerOpen(true)}
                  onOpenCredits={() => {
                    setSettingsInitialPage('credits');
                    setSettingsOpen(true);
                  }}
                />
              </Suspense>
            )}
          </AnimatePresence>

          {/* Responsive Right Server Member List */}
          {mainMode === 'server' && showMembersDrawer && (
            <>
              <div
                onClick={() => setShowMembersDrawer(false)}
                className="fixed inset-0 z-[var(--orb-z-drawer)] bg-[var(--orb-backdrop)] xl:hidden"
              />
              <aside className="fixed inset-y-0 right-0 z-[var(--orb-z-drawer)] w-60 xl:static xl:z-auto orbit-sidebar border-l border-[var(--orb-divider)] flex flex-col shrink-0 shadow-[var(--orb-shadow-4)] xl:shadow-none">
                <div className="h-12 px-3 border-b border-[var(--orb-divider)] flex items-center justify-between xl:hidden">
                  <span className="text-xs font-bold uppercase tracking-wider text-[var(--orb-text-muted)]">
                    Üyeler — {members.length}
                  </span>
                  <IconButton
                    icon={X}
                    label="Üye listesini kapat"
                    size="sm"
                    onClick={() => setShowMembersDrawer(false)}
                  />
                </div>

                <ScrollArea className="flex-1 p-3 space-y-5">
                  <div className="space-y-1">
                    <p className="px-2 text-[11px] font-bold uppercase tracking-wider text-indigo-300 tabular-nums">
                      Sistem &amp; Botlar — 1
                    </p>
                    <button
                      type="button"
                      onClick={() => setOrbitBotModalOpen(true)}
                      title="Orbit Özel Bot komutları ve sunucu otomasyonu"
                      className="w-full px-2 py-1.5 rounded-[var(--orb-radius-sm)] hover:bg-[var(--orb-bg-hover)] flex items-center gap-2.5 text-left cursor-pointer transition-colors"
                    >
                      <div className="relative shrink-0">
                        <OrbitBotAvatar size="sm" />
                        <span
                          title="Çevrimiçi"
                          className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-[var(--orb-bg-sidebar)] bg-[var(--orb-success)]"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px] font-semibold text-indigo-200 truncate flex items-center gap-1">
                          <span className="truncate">{ORBIT_BOT_NAME}</span>
                          <OrbitVerifiedBadge variant="official" size="xs" />
                        </p>
                        <p className="text-[11px] text-[var(--orb-text-muted)] truncate">
                          @{ORBIT_BOT_USERNAME} · /yardim
                        </p>
                      </div>
                    </button>
                  </div>

                  {memberGroups.map((grp) => (
                    <div key={grp.id} className="space-y-1">
                      <p
                        className="px-2 text-[11px] font-bold uppercase tracking-wider text-[var(--orb-text-muted)] tabular-nums"
                        style={grp.color ? { color: grp.color } : undefined}
                      >
                        {grp.label} — {grp.members.length}
                      </p>
                      {grp.members.map((m) => {
                        const highestRole = getHighestMemberRole(m, roles);
                        const isSrvOwner = m.role === 'owner' || m.uid === activeServer?.ownerUid;
                        const memberStatus: OrbitPresenceStatus =
                          m.uid === profile.uid ? profile.status : m.status || 'online';
                        return (
                          <button
                            key={m.uid}
                            type="button"
                            onClick={() => void handleOpenUserProfile(m.uid)}
                            title={`${m.nickname || m.displayName} · ${ORBIT_STATUS_META[memberStatus].label}`}
                            className={`w-full px-2 py-1.5 rounded-[var(--orb-radius-sm)] hover:bg-[var(--orb-bg-hover)] flex items-center gap-2.5 text-left cursor-pointer transition-opacity ${
                              memberStatus === 'offline' ? 'opacity-60 hover:opacity-100' : ''
                            }`}
                          >
                            <div className="relative shrink-0">
                              <OrbitAvatar
                                avatarId={m.serverAvatarId || m.avatarId}
                                customUrl={
                                  m.serverAvatarUrl ||
                                  m.customAvatarUrl ||
                                  (m.uid === profile.uid ? profile.customAvatarUrl : undefined)
                                }
                                displayName={m.nickname || m.displayName}
                                size="sm"
                                frame={m.avatarFrame}
                              />
                              <span
                                title={ORBIT_STATUS_META[memberStatus].label}
                                className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-[var(--orb-bg-sidebar)] ${
                                  ORBIT_STATUS_META[memberStatus].dotClass
                                }`}
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p
                                className="text-[13px] font-semibold text-[var(--orb-text-primary)] truncate flex items-center gap-1"
                                style={highestRole?.color ? { color: highestRole.color } : undefined}
                              >
                                <span className="truncate">
                                  <OrbitDisplayName
                                    name={m.nickname || m.displayName}
                                    styleId={
                                      (m.displayNameStyle && m.displayNameStyle !== 'default'
                                        ? m.displayNameStyle
                                        : undefined) ||
                                      (m.uid === profile.uid ? profile.displayNameStyle : undefined)
                                    }
                                  />
                                </span>
                                {isSrvOwner && (
                                  <Icon icon={Crown} size="xs" tone="warning" className="w-3 h-3 shrink-0" />
                                )}
                              </p>
                              <p className="text-[11px] text-[var(--orb-text-muted)] truncate">
                                @{m.username}
                                {highestRole
                                  ? ` · ${highestRole.name}`
                                  : ` · ${ORBIT_STATUS_META[memberStatus].label}`}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </ScrollArea>
              </aside>
            </>
          )}
        </div>
      </div>

      {/* LONG-PRESS / RIGHT-CLICK CONTEXT SHEETS */}
      <ContextActionSheet
        open={Boolean(contextServer)}
        title={contextServer?.name || 'Sunucu'}
        subtitle={contextServer?.role === 'owner' ? 'Sunucu Sahibi' : 'Sunucu Üyesi'}
        badge={
          contextServer &&
          (() => {
            const ctxIconUrl =
              contextServer.serverId === activeServer?.id
                ? activeServer.iconUrl || contextServer.iconUrl
                : contextServer.iconUrl;
            if (ctxIconUrl) {
              return (
                <div className="w-10 h-10 rounded-[var(--orb-radius-lg)] overflow-hidden border border-[var(--orb-border-subtle)] shrink-0">
                  <img
                    src={ctxIconUrl}
                    alt={contextServer.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              );
            }
            if (contextServer.serverId === 'orbit-resmi') {
              return (
                <OrbitAppIconBadge
                  variant={settings.appIcon}
                  sizeClass="w-10 h-10"
                  roundedClass="rounded-[var(--orb-radius-lg)]"
                />
              );
            }
            return (
              <div
                className={`w-10 h-10 rounded-[var(--orb-radius-lg)] bg-gradient-to-br ${contextServer.iconColor} flex items-center justify-center text-xs font-bold text-white`}
              >
                {contextServer.initials}
              </div>
            );
          })()
        }
        items={serverContextItems}
        onClose={() => setContextServer(null)}
      />

      <ContextActionSheet
        open={Boolean(contextChannel)}
        title={contextChannel ? `#${contextChannel.name}` : 'Kanal'}
        subtitle={contextChannel?.topic || 'Kanal hızlı yönetimi'}
        badge={
          contextChannel && (
            <div className="w-9 h-9 rounded-[var(--orb-radius-lg)] orbit-surface flex items-center justify-center">
              {renderChannelIcon(contextChannel, true)}
            </div>
          )
        }
        items={channelContextItems}
        onClose={() => setContextChannel(null)}
      />

      {/* Quick Channel Delete Confirmation Dialog */}
      <Modal
        open={Boolean(deleteConfirmChannel)}
        onClose={() => setDeleteConfirmChannel(null)}
        title="Kanalı Sil"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteConfirmChannel(null)}>
              Vazgeç
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                if (!deleteConfirmChannel) return;
                const target = deleteConfirmChannel;
                setDeleteConfirmChannel(null);
                void deleteServerChannel(target.serverId, target.id)
                  .then(() => {
                    showToast(`#${target.name} kanalı silindi.`);
                  })
                  .catch(() => {
                    showToast('Kanal silinirken bir sorun oluştu.');
                  });
              }}
            >
              Evet, Sil
            </Button>
          </>
        }
      >
        <p className="text-xs text-[var(--orb-text-muted)] leading-relaxed">
          <strong className="text-[var(--orb-text-primary)]">
            #{deleteConfirmChannel?.name}
          </strong>{' '}
          kanalını kalıcı olarak silmek istediğine emin misin? Bu işlem geri alınamaz.
        </p>
      </Modal>

      {/* MODALS & SHEETS */}
      <GroupChatModal
        open={groupChatModalOpen}
        mode={groupChatModalMode}
        selfProfile={profile}
        friends={groupChatFriends}
        group={groupChatToManage}
        onClose={() => {
          setGroupChatModalOpen(false);
          setGroupChatToManageId(null);
        }}
        onCreateGroup={async (input) => {
          const groupId = await createGroupChat({
            profile,
            name: input.name,
            members: input.members,
            iconColor: input.iconColor,
            photoUrl: input.photoUrl,
          });
          setActiveDmThreadId(null);
          setActiveGroupChatId(groupId);
          setMainMode('dm');
          setMobileDrawerOpen(false);
          showToast('Grup sohbeti oluşturuldu.');
        }}
        onUpdateGroupInfo={async (input) => {
          await updateGroupChatInfo(input);
          showToast('Grup bilgileri güncellendi.');
        }}
        onAddMembers={async (group, members) => {
          await addGroupChatMembers(group, members);
          showToast('Yeni üyeler gruba eklendi.');
        }}
        onRemoveMember={async (group, targetUid) => {
          await removeGroupChatMember(group, targetUid);
          showToast('Üye gruptan çıkarıldı.');
        }}
        onLeaveGroup={async (group) => {
          await leaveGroupChat(group, profile.uid);
          setGroupChatModalOpen(false);
          setGroupChatToManageId(null);
          setActiveGroupChatId(null);
          showToast('Gruptan ayrıldın.');
        }}
      />

      <CreateJoinServerModal
        open={createJoinOpen}
        profile={profile}
        initialStep={createJoinInitialStep}
        onClose={() => setCreateJoinOpen(false)}
        onServerCreated={() =>
          triggerMilestoneCelebration(
            'first_server',
            'İlk topluluğunu kurdun!',
            'Yeni sunucun yörüngeye çıktı. Şimdi kanallar ekleyip arkadaşlarını davet edebilirsin.'
          )
        }
        onServerEntered={(srvId) => {
          enterServer(srvId);
          setMobileDrawerOpen(false);
          showToast('Sunucuya başarıyla geçildi.');
        }}
      />

      <OrbitFirstWelcomeModal
        open={welcomeOpen}
        displayName={profile.displayName}
        onCreateCommunity={() => {
          try {
            window.localStorage.setItem(`orbit_first_welcome_done_${profile.uid}`, '1');
          } catch {
            // ignore storage errors
          }
          setWelcomeOpen(false);
          setCreateJoinInitialStep('select');
          setCreateJoinOpen(true);
        }}
        onJoinCommunity={() => {
          try {
            window.localStorage.setItem(`orbit_first_welcome_done_${profile.uid}`, '1');
          } catch {
            // ignore storage errors
          }
          setWelcomeOpen(false);
          setCreateJoinInitialStep('join');
          setCreateJoinOpen(true);
        }}
        onDismiss={() => {
          try {
            window.localStorage.setItem(`orbit_first_welcome_done_${profile.uid}`, '1');
          } catch {
            // ignore storage errors
          }
          setWelcomeOpen(false);
        }}
      />

      <OrbitCelebrationOverlay
        celebration={celebration}
        onClose={() => setCelebration(null)}
      />

      <AnimatePresence>
        {starterReady &&
          !welcomeOpen &&
          !celebration &&
          !notifPromptDismissed &&
          profile.status !== 'dnd' &&
          typeof window !== 'undefined' &&
          'Notification' in window &&
          Notification.permission === 'default' &&
          !settings.notifications.systemNotifications && (
            <div className="fixed bottom-20 lg:bottom-6 right-4 sm:right-6 z-[var(--orb-z-popover)] max-w-sm w-[calc(100%-2rem)]">
              <OrbitNotificationPromptCard
                busy={notifBusy}
                onAllow={async () => {
                  setNotifBusy(true);
                  try {
                    const perm = await requestBrowserNotificationPermission();
                    if (perm === 'granted') {
                      await updateSettings((prev) => ({
                        ...prev,
                        notifications: {
                          ...prev.notifications,
                          allDisabled: false,
                          pushEnabled: true,
                          systemNotifications: true,
                        },
                      }));
                      const tokenRes = await obtainFcmDeviceToken();
                      if (tokenRes.ok && tokenRes.token) {
                        await upsertUserPushToken({
                          uid: profile.uid,
                          token: tokenRes.token,
                          platform: detectPushPlatform(),
                          userAgent:
                            typeof navigator !== 'undefined' ? navigator.userAgent : '',
                          permission: 'granted',
                        }).catch(() => undefined);
                      }
                      showToast('Tarayıcı ve anlık bildirimler etkinleştirildi.');
                    }
                  } catch {
                    // ignore permission errors inside unsupported webviews
                  } finally {
                    try {
                      window.localStorage.setItem(
                        `orbit_notif_prompt_dismissed_${profile.uid}`,
                        '1'
                      );
                    } catch {
                      // ignore storage errors
                    }
                    setNotifPromptDismissed(true);
                    setNotifBusy(false);
                  }
                }}
                onDismiss={() => {
                  try {
                    window.localStorage.setItem(
                      `orbit_notif_prompt_dismissed_${profile.uid}`,
                      '1'
                    );
                  } catch {
                    // ignore storage errors
                  }
                  setNotifPromptDismissed(true);
                }}
              />
            </div>
          )}
      </AnimatePresence>

      {activeServer && activeMembership && (
        <ServerMenuSheet
          open={serverMenuOpen}
          server={activeServer}
          membership={activeMembership}
          profile={profile}
          serverEmojis={serverEmojis}
          canManageRoles={canManageRoles}
          canManageChannels={canManageChannels}
          developerMode={settings.advanced.developerMode}
          onToast={showToast}
          onClose={() => setServerMenuOpen(false)}
          onMarkAllRead={() => {
            void updateJoinedServerPrefs(profile.uid, activeServer.id, { unreadCount: 0 });
            showToast('Tüm kanallar okunmuş olarak işaretlendi.');
          }}
          onOpenBrowseChannels={() => setBrowseChannelsOpen(true)}
          onOpenServerSettings={() => setServerSettingsOpen(true)}
          onOpenRoleManager={() => setRoleManagerOpen(true)}
          onOpenCreateChannel={() => {
            setQuickCreateCatId(categories[0]?.id || '');
            setQuickCreateMode('channel');
          }}
          onOpenCreateCategory={() => setQuickCreateMode('category')}
          onOpenCreateEvent={() => setQuickCreateMode('event')}
          onOpenBoost={() => setServerBoostOpen(true)}
          onOpenServerProfileEdit={() => setServerProfileOpen(true)}
          onOpenSafetyReport={() =>
            setReportTarget({
              targetType: 'server',
              targetId: activeServer.id,
              targetLabel: activeServer.name,
              serverId: activeServer.id,
            })
          }
          onLeftServer={() => {
            const fallback = joinedServers.find((s) => s.serverId !== activeServerId);
            if (fallback) {
              setActiveServerId(fallback.serverId);
            } else {
              setMainMode('discover');
            }
          }}
        />
      )}

      <ServerSettingsModal
        open={serverSettingsOpen}
        server={activeServer}
        profile={profile}
        canManageRoles={canManageRoles}
        canManageInvites={canManageInvites}
        canManageEmojis={canManageEmojis}
        invites={serverInvites}
        emojis={serverEmojis}
        onOpenRoleManager={() => setRoleManagerOpen(true)}
        onClose={() => setServerSettingsOpen(false)}
        onLeftServer={() => {
          const fallback = joinedServers.find((s) => s.serverId !== activeServerId);
          if (fallback) {
            setActiveServerId(fallback.serverId);
          } else {
            setMainMode('discover');
          }
        }}
        onToast={showToast}
      />

      <ServerProfileModal
        open={serverProfileOpen}
        server={activeServer}
        member={currentMember}
        profile={profile}
        onClose={() => setServerProfileOpen(false)}
        onToast={showToast}
      />

      <CategorySettingsModal
        open={Boolean(editingCategory)}
        category={editingCategory}
        roles={roles}
        canManagePermissions={canManageChannels || canManageRoles}
        onClose={() => setEditingCategory(null)}
        onToast={showToast}
      />

      <Suspense fallback={null}>
        {roleManagerOpen && (
          <RoleManagerModal
            open={roleManagerOpen}
            initialRoleId={roleManagerInitialRoleId}
            initialTab={roleManagerInitialTab}
            server={activeServer}
            profile={profile}
            roles={roles}
            members={members}
            canManageRoles={canManageRoles}
            onClose={() => {
              setRoleManagerOpen(false);
              setRoleManagerInitialRoleId(null);
              setRoleManagerInitialTab('roles');
            }}
            onToast={showToast}
          />
        )}
      </Suspense>

      <ChannelsAndRolesModal
        open={browseChannelsOpen}
        server={activeServer}
        membership={activeMembership}
        profile={profile}
        channels={viewableChannels}
        categories={categories}
        roles={roles}
        members={members}
        currentMember={currentMember}
        canManageChannels={canManageChannels}
        canManageRoles={canManageRoles}
        voiceConnectedChannelId={voiceConnectedChannelId}
        onClose={() => setBrowseChannelsOpen(false)}
        onSelectChannel={(chId) => {
          setMainMode('server');
          setActiveChannelId(chId);
          setMobileDrawerOpen(false);
        }}
        onToggleFavorite={(chId) => void handleToggleFavoriteChannel(chId)}
        onToggleMuteChannel={(chId) => void handleToggleMuteChannel(chId)}
        onToggleHideMutedChannels={(hide) => {
          if (!activeMembership) return;
          void updateJoinedServerPrefs(profile.uid, activeServerId, {
            hideMutedChannels: hide,
          });
        }}
        onToggleVoiceJoin={(chId) => {
          if (voiceConnectedChannelId === chId) {
            void handleDisconnectVoice();
          } else {
            void handleJoinVoiceChannel(chId);
          }
        }}
        onOpenCreateChannel={(catId) => {
          setQuickCreateCatId(catId || categories[0]?.id || '');
          setQuickCreateMode('channel');
        }}
        onOpenCreateCategory={() => setQuickCreateMode('category')}
        onOpenCategorySettings={(cat) => setEditingCategory(cat)}
        onOpenChannelSettings={(ch, subView) => {
          setEditingChannel(ch);
          setChannelSettingsSubView(subView || 'main');
          setChannelSettingsOpen(true);
        }}
        onOpenRoleManager={(roleId, tab) => {
          setRoleManagerInitialRoleId(roleId || null);
          setRoleManagerInitialTab(tab || 'roles');
          setRoleManagerOpen(true);
        }}
      />

      <ChannelSettingsModal
        open={channelSettingsOpen}
        channel={editingChannel || activeChannel}
        categories={categories}
        pinnedMessages={pinnedChannelMessages}
        roles={roles}
        inviteCode={activeServer?.inviteCode || 'ORBITRESMI'}
        channelCount={channels.length}
        userUid={profile.uid}
        membership={activeMembership}
        initialSubView={channelSettingsSubView}
        canDelete={canManageChannels}
        canManagePermissions={canManageChannels || canManageRoles}
        onDuplicated={(newId) => {
          setMainMode('server');
          setActiveChannelId(newId);
          showToast('Kanal çoğaltıldı.');
        }}
        onDeleted={() => showToast('Kanal başarıyla silindi.')}
        onToast={showToast}
        onClose={() => {
          setChannelSettingsOpen(false);
          setEditingChannel(null);
          setChannelSettingsSubView('main');
        }}
      />

      <ServerBoostModal
        open={serverBoostOpen}
        server={activeServer}
        profile={profile}
        onClose={() => setServerBoostOpen(false)}
        onToast={showToast}
        onOpenWallet={() => {
          setMainMode('wallet');
          setMobileDrawerOpen(false);
        }}
      />

      <QuickCreateEntityModal
        mode={quickCreateMode}
        serverId={activeServerId}
        serverName={activeServer?.name}
        categories={categories}
        defaultCategoryId={quickCreateCatId}
        userUid={profile.uid}
        senderProfile={profile}
        memberUids={members.map((m) => m.uid)}
        onCreatedChannel={(chId) => {
          setMainMode('server');
          setActiveChannelId(chId);
          setMobileDrawerOpen(false);
        }}
        onClose={() => setQuickCreateMode(null)}
      />

      <UserProfileSheet
        open={Boolean(resolvedInspectedUser)}
        viewer={profile}
        targetUser={resolvedInspectedUser}
        dmThreadIds={dmThreads.map((t) => t.id)}
        mutualServersCount={joinedServers.length}
        mutualServers={joinedServers}
        memberRoles={inspectedMemberRoles}
        activeServerInviteCode={activeServer?.inviteCode}
        serverMember={inspectedMember}
        activeServerName={mainMode === 'server' ? activeServer?.name : undefined}
        activeServerInitials={mainMode === 'server' ? activeServer?.initials : undefined}
        activeServerIconColor={mainMode === 'server' ? activeServer?.iconColor : undefined}
        activeServerIconUrl={mainMode === 'server' ? activeServer?.iconUrl : undefined}
        canModerateMember={Boolean(
          mainMode === 'server' &&
            inspectedMember &&
            inspectedMember.uid !== profile.uid &&
            (activeServer?.ownerUid === profile.uid || canManageRoles)
        )}
        developerMode={settings.advanced.developerMode}
        onClose={() => setInspectedUser(null)}
        onSelectMutualServer={(srvId) => {
          enterServer(srvId);
          setInspectedUser(null);
          setMobileDrawerOpen(false);
        }}
        onStartDm={(peer) => {
          void checkUidDeleted(peer.uid).then((deleted) => {
            if (deleted || peer.displayName === DELETED_USER_DISPLAY_NAME) {
              showToast('Bu kullanıcı hesabı silindiği için mesaj başlatılamaz.');
              return;
            }
            void createOrGetDmThread(profile, peer).then((tid) => {
              setActiveDmThreadId(tid);
              setMainMode('dm');
              setMobileDrawerOpen(false);
            });
          });
        }}
        onStartCall={(peer, mode) => {
          void directCall.startCall(peer, mode);
        }}
        onOpenShop={() => {
          setMainMode('shop');
          setMobileDrawerOpen(false);
        }}
        onOpenWallet={() => {
          setMainMode('wallet');
          setMobileDrawerOpen(false);
        }}
        onReportUser={(target) =>
          setReportTarget({
            targetType: 'user',
            targetId: target.uid,
            targetLabel: `${target.displayName} (@${target.username})`,
            serverId: mainMode === 'server' ? activeServerId : undefined,
          })
        }
        onEditProfile={(tab) => {
          setSettingsInitialPage('profile');
          setSettingsInitialProfileTab(tab);
          setSettingsOpen(true);
        }}
        onOpenServerProfile={mainMode === 'server' ? () => setServerProfileOpen(true) : undefined}
        onOpenModeration={() => {
          setRoleManagerOpen(true);
        }}
        onOpenQuests={() => {
          setMainMode('quests');
          setMobileDrawerOpen(false);
        }}
        onOpenReportBug={() => {
          setSettingsInitialPage('reportBug');
          setSettingsOpen(true);
        }}
        onOpenSettings={() => {
          setSettingsInitialPage('root');
          setSettingsOpen(true);
        }}
        onOpenFriends={() => {
          setMainMode('dm');
          setActiveGroupChatId(null);
          setActiveDmThreadId(null);
          setFriendsTab('online');
          setFriendsTabNonce((n) => n + 1);
          setMobileDrawerOpen(false);
        }}
        onOpenInviteToServers={(target) => {
          setInviteToServersTarget(target);
          setInviteToServersOpen(true);
        }}
      />

      <InviteToServersModal
        open={inviteToServersOpen}
        onClose={() => {
          setInviteToServersOpen(false);
          setInviteToServersTarget(null);
        }}
        viewer={profile}
        joinedServers={joinedServers}
        targetUser={inviteToServersTarget}
        activeServer={activeServer}
        onToast={showToast}
      />

      <Modal
        open={orbitBotModalOpen}
        onClose={() => setOrbitBotModalOpen(false)}
        size="md"
        title="Orbit Özel Bot"
        footer={
          <Button variant="secondary" onClick={() => setOrbitBotModalOpen(false)}>
            Kapat
          </Button>
        }
      >
        <div className="space-y-4">
          <div className="flex items-center gap-3.5 p-3.5 rounded-[var(--orb-radius-xl)] bg-gradient-to-br from-indigo-500/15 via-violet-500/10 to-transparent border border-indigo-400/25">
            <OrbitBotAvatar size="lg" />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <p className="text-base font-bold text-[var(--orb-text-primary)]">
                  {ORBIT_BOT_NAME}
                </p>
                <OrbitVerifiedBadge variant="official" size="sm" showLabel />
              </div>
              <p className="text-xs font-mono text-[var(--orb-text-muted)]">
                @{ORBIT_BOT_USERNAME} · Resmi Topluluk &amp; Yardımcı Bot
              </p>
              <p className="text-xs text-[var(--orb-text-muted)] leading-relaxed">
                {activeServer
                  ? `"${activeServer.name}" sunucusunda canlı sohbet komutları, anketler ve hızlı bilgi kartları için aktif.`
                  : 'Sunucu metin kanallarında sohbet komutları ve hızlı yönetim araçları sağlar.'}
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--orb-text-muted)] flex items-center gap-1.5">
              <Icon icon={Bot} size="xs" tone="accent" />
              <span>Kullanılabilir Komutlar</span>
            </p>
            <div className="rounded-[var(--orb-radius-xl)] border border-[var(--orb-border-subtle)] bg-[var(--orb-bg-dock)] divide-y divide-[var(--orb-divider)] overflow-hidden">
              {ORBIT_BOT_COMMANDS.map((cmd) => (
                <div key={cmd.name} className="px-3.5 py-2.5 flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold font-mono text-indigo-300">
                        {cmd.usage}
                      </span>
                      {cmd.adminOnly && (
                        <Badge tone="warning" size="sm">
                          Yönetici
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-[var(--orb-text-muted)]">{cmd.description}</p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      void navigator.clipboard?.writeText(cmd.usage);
                      showToast(`Komut panoya kopyalandı: ${cmd.usage}`);
                    }}
                    className="shrink-0"
                  >
                    Kopyala
                  </Button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </Modal>

      <SetStatusModal
        open={statusModalOpen}
        profile={profile}
        serverIds={joinedServers.map((s) => s.serverId)}
        dmThreadIds={dmThreads.map((t) => t.id)}
        onClose={() => setStatusModalOpen(false)}
        onSaved={(msg) => showToast(msg)}
      />

      {/* Saved Bookmarks & Message Reminders Drawer */}
      <Modal
        open={bookmarksDrawerOpen}
        onClose={() => setBookmarksDrawerOpen(false)}
        size="md"
        title="Kaydedilenler & Hatırlatıcılar"
      >
        <div className="space-y-4">
          <Tabs
            value={bookmarksTab}
            onChange={(v) => setBookmarksTab(v as 'bookmarks' | 'reminders')}
            variant="segmented"
            ariaLabel="Kaydedilenler ve hatırlatıcı sekmeleri"
            items={[
              { id: 'bookmarks', label: 'Kaydedilenler', badge: bookmarks.length },
              { id: 'reminders', label: 'Hatırlatıcılar', badge: pendingRemindersCount },
            ]}
          />

          {bookmarksTab === 'bookmarks' && (
            <div className="space-y-2">
              {bookmarks.length === 0 ? (
                <Card surface="dock" padding="md" elevation={0}>
                  <p className="text-xs text-[var(--orb-text-muted)] text-center">
                    Henüz kaydedilmiş mesaj yok. Mesaj aksiyonlarından yer imi ikonuyla
                    ekleyebilirsin.
                  </p>
                </Card>
              ) : (
                bookmarks.map((bm) => (
                  <Card key={bm.id} surface="dock" padding="sm" elevation={0} className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[var(--orb-text-primary)] truncate">
                          {bm.authorName}
                          {bm.channelName ? ` · #${bm.channelName}` : ' · Direkt Mesaj'}
                        </p>
                        <p className="text-xs text-[var(--orb-text-muted)] line-clamp-2 mt-0.5">
                          {bm.contentPreview}
                        </p>
                      </div>
                      <IconButton
                        icon={Trash2}
                        label="Kaydı kaldır"
                        size="sm"
                        tone="danger"
                        onClick={() => void deleteUserBookmark(profile.uid, bm.id)}
                      />
                    </div>
                    {(bm.channelId || bm.threadId) && (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          if (bm.sourceType === 'channel' && bm.serverId && bm.channelId) {
                            enterServer(bm.serverId, bm.channelId);
                          } else if (bm.sourceType === 'dm' && bm.threadId) {
                            setActiveDmThreadId(bm.threadId);
                            setMainMode('dm');
                          }
                          setBookmarksDrawerOpen(false);
                        }}
                      >
                        Mesaj Kanalına Git
                      </Button>
                    )}
                  </Card>
                ))
              )}
            </div>
          )}

          {bookmarksTab === 'reminders' && (
            <div className="space-y-2">
              {reminders.length === 0 ? (
                <Card surface="dock" padding="md" elevation={0}>
                  <p className="text-xs text-[var(--orb-text-muted)] text-center">
                    Henüz mesaj hatırlatıcısı oluşturulmamış.
                  </p>
                </Card>
              ) : (
                reminders.map((rem) => {
                  const isDue = !rem.completed && rem.remindAtMs <= Date.now();
                  return (
                    <Card key={rem.id} surface="dock" padding="sm" elevation={0} className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`text-xs font-bold truncate ${
                                rem.completed
                                  ? 'line-through text-[var(--orb-text-muted)]'
                                  : 'text-[var(--orb-text-primary)]'
                              }`}
                            >
                              {rem.authorName}
                            </span>
                            <Badge
                              tone={rem.completed ? 'success' : isDue ? 'warning' : 'info'}
                              size="sm"
                            >
                              {rem.completed
                                ? 'Tamamlandı'
                                : isDue
                                  ? 'Zamanı Geldi'
                                  : new Date(rem.remindAtMs).toLocaleString('tr-TR', {
                                      day: 'numeric',
                                      month: 'short',
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })}
                            </Badge>
                          </div>
                          <p className="text-xs text-[var(--orb-text-muted)] line-clamp-2 mt-1">
                            {rem.contentPreview}
                          </p>
                          {rem.customNote && (
                            <p className="text-[11px] font-medium text-[var(--orb-accent-text)] mt-1">
                              Not: {rem.customNote}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <IconButton
                            icon={Check}
                            label={rem.completed ? 'Tamamlanmadı olarak işaretle' : 'Tamamla'}
                            size="sm"
                            tone="ghost"
                            active={rem.completed}
                            className={rem.completed ? 'text-[var(--orb-success-text)]' : ''}
                            onClick={() =>
                              void toggleMessageReminder(profile.uid, rem.id, !rem.completed)
                            }
                          />
                          <IconButton
                            icon={Trash2}
                            label="Hatırlatıcıyı sil"
                            size="sm"
                            tone="danger"
                            onClick={() => void deleteMessageReminder(profile.uid, rem.id)}
                          />
                        </div>
                      </div>
                    </Card>
                  );
                })
              )}
            </div>
          )}
        </div>
      </Modal>

      <Suspense fallback={null}>
        {reportTarget && (
          <SafetyReportModal
            target={reportTarget}
            reporter={profile}
            onClose={() => setReportTarget(null)}
            onSubmitted={(msg) => showToast(msg)}
          />
        )}

        {settingsOpen && (
          <SettingsModal
            open={settingsOpen}
            initialPage={settingsInitialPage}
            initialProfileTab={settingsInitialProfileTab}
            joinedServers={joinedServers}
            activeServerId={activeServerId}
            unreadNotificationCount={unreadNotificationsCount}
            onOpenShop={() => {
              setMainMode('shop');
              setMobileDrawerOpen(false);
            }}
            onOpenQuests={() => {
              setMainMode('quests');
              setMobileDrawerOpen(false);
            }}
            onOpenWallet={() => {
              setMainMode('wallet');
              setMobileDrawerOpen(false);
            }}
            onClose={() => setSettingsOpen(false)}
          />
        )}
      </Suspense>

      <DirectCallModal
        currentUid={profile.uid}
        incomingCall={directCall.incomingCall}
        activeCall={directCall.activeCall}
        phase={directCall.phase}
        localStream={directCall.localStream}
        remoteStream={directCall.remoteStream}
        isMuted={directCall.isMuted}
        isCameraEnabled={directCall.isCameraEnabled}
        isScreenSharing={directCall.isScreenSharing}
        facingMode={directCall.facingMode}
        mediaError={directCall.mediaError}
        durationSec={directCall.durationSec}
        iceState={directCall.iceState}
        hasTurnServer={directCall.hasTurnServer}
        minimized={directCall.minimized}
        outputDevices={outputDevices}
        selectedOutputDeviceId={settings.voice.voiceOutputDeviceId}
        outputVolume={settings.voice.outputVolume}
        onChangeOutputDevice={(devId) =>
          void updateSettings((prev) => ({
            ...prev,
            voice: { ...prev.voice, voiceOutputDeviceId: devId },
          }))
        }
        onSetMinimized={directCall.setMinimized}
        onClearError={directCall.clearMediaError}
        onAcceptCall={(call, mode) => void directCall.acceptCall(call, mode)}
        onRejectCall={(callId) => void directCall.rejectCall(callId)}
        onEndCall={() => void directCall.endCall()}
        onToggleMute={() => void directCall.toggleMute()}
        onToggleCamera={() => void directCall.toggleCamera()}
        onToggleScreenShare={() => void directCall.toggleScreenShare()}
        onFlipCamera={() => void directCall.flipCamera()}
        onReconnect={() => void directCall.reconnectMedia()}
      />

      {/* Orbit LaunchPad Quick Switcher (Ctrl/Cmd+K & Pull Tab) */}
      {settings.advanced.launchPadMode === 'pull_tab' && !launchPadOpen && (
        <button
          type="button"
          onClick={() => {
            setLaunchPadQuery('');
            setLaunchPadOpen(true);
          }}
          aria-label="Orbit LaunchPad Hızlı Geçiş (Ctrl+K)"
          title="Orbit LaunchPad (Ctrl+K)"
          className="hidden lg:flex fixed right-0 top-1/2 -translate-y-1/2 z-[var(--orb-z-dropdown)] items-center justify-center w-6 h-16 rounded-l-[var(--orb-radius-md)] orbit-surface border border-r-0 border-[var(--orb-border)] text-[var(--orb-text-muted)] hover:text-[var(--orb-accent-text)] hover:w-7 transition-all shadow-[var(--orb-shadow-3)] cursor-pointer"
        >
          <Icon icon={Command} size="xs" />
        </button>
      )}

      {settings.advanced.launchPadMode === 'right_edge' && !launchPadOpen && (
        <button
          type="button"
          onClick={() => {
            setLaunchPadQuery('');
            setLaunchPadOpen(true);
          }}
          aria-label="Sağ Kenar LaunchPad Aç"
          title="Orbit LaunchPad (Ctrl+K)"
          className="hidden lg:block fixed right-0 inset-y-24 w-2 z-[var(--orb-z-dropdown)] hover:w-3 hover:bg-[var(--orb-accent)]/35 transition-all cursor-pointer"
        />
      )}

      <Modal
        open={launchPadOpen}
        onClose={() => setLaunchPadOpen(false)}
        title="Orbit LaunchPad · Hızlı Geçiş"
        description="Sunuculara, kanallara, DM sohbetlerine ve eylemlere anında atla (Ctrl+K)"
        size="md"
      >
        {(() => {
          const qNorm = launchPadQuery.trim().toLowerCase();
          const quickItems: Array<{
            id: string;
            label: string;
            sub: string;
            kind: string;
            onSelect: () => void;
          }> = [
            ...joinedServers.map((srv) => ({
              id: `srv-${srv.serverId}`,
              label: srv.name,
              sub: 'Sunucu',
              kind: 'Sunucu',
              onSelect: () => enterServer(srv.serverId),
            })),
            ...visibleChannels.map((ch) => ({
              id: `ch-${ch.id}`,
              label: `#${ch.name}`,
              sub: activeServer?.name || 'Kanal',
              kind: ch.type === 'voice' ? 'Ses' : 'Kanal',
              onSelect: () => {
                setMainMode('server');
                setActiveChannelId(ch.id);
                setMobileDrawerOpen(false);
              },
            })),
            ...groupChats.map((group) => ({
              id: `group-${group.id}`,
              label: group.name,
              sub: `${group.memberUids.length} üyeli grup sohbeti`,
              kind: 'Grup',
              onSelect: () => {
                setActiveDmThreadId(null);
                setActiveGroupChatId(group.id);
                setMainMode('dm');
                setMobileDrawerOpen(false);
              },
            })),
            ...dmThreads.map((t) => {
              const otherUid = t.participantUids.find((uid) => uid !== profile.uid);
              const peer = otherUid ? t.participantProfiles?.[otherUid] : undefined;
              return {
                id: `dm-${t.id}`,
                label: peer?.displayName || 'DM Sohbeti',
                sub: peer?.username ? `@${peer.username}` : 'Direkt Mesaj',
                kind: 'DM',
                onSelect: () => {
                  setActiveDmThreadId(t.id);
                  setMainMode('dm');
                  setMobileDrawerOpen(false);
                },
              };
            }),
            {
              id: 'act-settings',
              label: 'Ayarları Aç',
              sub: 'Ses, ekran paylaşımı, görünüm ve hesap ayarları',
              kind: 'Eylem',
              onSelect: () => {
                setSettingsInitialPage('root');
                setSettingsOpen(true);
              },
            },
            {
              id: 'act-discover',
              label: 'Toplulukları Keşfet',
              sub: 'Onaylı ve herkese açık topluluklara göz at',
              kind: 'Eylem',
              onSelect: () => setMainMode('discover'),
            },
            {
              id: 'act-notifs',
              label: 'Bildirim Merkezi',
              sub: `${unreadNotificationsCount} okunmamış bildirim`,
              kind: 'Eylem',
              onSelect: () => setNotificationsOpen(true),
            },
            ...(voiceConnectedChannelId
              ? [
                  {
                    id: 'act-voice-disconnect',
                    label: 'Ses Bağlantısını Kes',
                    sub: voiceConnectedInfo?.channelName || 'Aktif ses odası',
                    kind: 'Ses',
                    onSelect: () => void handleDisconnectVoice(),
                  },
                ]
              : []),
          ].filter(
            (item) =>
              !qNorm ||
              item.label.toLowerCase().includes(qNorm) ||
              item.sub.toLowerCase().includes(qNorm)
          );

          return (
            <div className="space-y-3">
              <div className="relative">
                <Icon
                  icon={Search}
                  size="sm"
                  tone="muted"
                  className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                />
                <input
                  type="text"
                  autoFocus
                  value={launchPadQuery}
                  onChange={(e) => setLaunchPadQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && quickItems[0]) {
                      e.preventDefault();
                      quickItems[0].onSelect();
                      setLaunchPadOpen(false);
                    }
                  }}
                  placeholder="Kanal, sunucu, arkadaş veya komut ara..."
                  className="w-full h-10 pl-9 pr-3 rounded-[var(--orb-radius-md)] orbit-input text-sm text-[var(--orb-text-primary)] placeholder:text-[var(--orb-text-muted)]"
                />
              </div>
              <div className="max-h-72 overflow-y-auto space-y-1">
                {quickItems.length === 0 ? (
                  <p className="py-8 text-center text-xs text-[var(--orb-text-muted)]">
                    Eşleşen kanal, sunucu veya eylem bulunamadı.
                  </p>
                ) : (
                  quickItems.slice(0, 18).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        item.onSelect();
                        setLaunchPadOpen(false);
                      }}
                      className="w-full px-3 py-2 rounded-[var(--orb-radius-md)] hover:bg-[var(--orb-bg-hover)] flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[var(--orb-text-primary)] truncate">
                          {item.label}
                        </p>
                        <p className="text-[11px] text-[var(--orb-text-muted)] truncate">
                          {item.sub}
                        </p>
                      </div>
                      <Badge size="sm" tone="neutral">
                        {item.kind}
                      </Badge>
                    </button>
                  ))
                )}
              </div>
            </div>
          );
        })()}
      </Modal>

      <OrbitNotificationCenter
        open={notificationsOpen}
        notifications={notifications}
        currentStatus={profile.status}
        orbsBalance={profile.orbsBalance ?? 1200}
        bookmarksCount={bookmarks.length}
        pendingRemindersCount={pendingRemindersCount}
        onClose={() => setNotificationsOpen(false)}
        onNavigate={handleNavigateNotification}
        onMarkRead={(notificationId, read) => {
          void markUserNotificationRead(profile.uid, notificationId, read).catch(() =>
            showToast('Bildirim durumu güncellenemedi.')
          );
        }}
        onMarkAllRead={() => {
          const unreadIds = notifications.filter((n) => !n.read).map((n) => n.id);
          void markAllUserNotificationsRead(profile.uid, unreadIds)
            .then(() => showToast('Tüm bildirimler okundu olarak işaretlendi.'))
            .catch(() => showToast('Bildirimler güncellenemedi.'));
        }}
        onDeleteNotification={(notificationId) => {
          void deleteUserNotification(profile.uid, notificationId).catch(() =>
            showToast('Bildirim silinemedi.')
          );
        }}
        onClearAllNotifications={() => {
          const allIds = notifications.map((n) => n.id);
          void clearAllUserNotifications(profile.uid, allIds)
            .then(() => showToast('Bildirim geçmişi temizlendi.'))
            .catch(() => showToast('Bildirimler temizlenemedi.'));
        }}
        onChangeStatus={(st) => void handleChangeStatus(st)}
        onOpenStatusModal={() => setStatusModalOpen(true)}
        onOpenBookmarks={() => {
          setBookmarksTab('bookmarks');
          setBookmarksDrawerOpen(true);
        }}
        onOpenReminders={() => {
          setBookmarksTab('reminders');
          setBookmarksDrawerOpen(true);
        }}
        onOpenNotificationSettings={() => {
          setSettingsInitialPage('notifications');
          setSettingsOpen(true);
        }}
      />

      <Suspense fallback={null}>
        {canOpenAdminPanel && adminPanelOpen && (
          <OrbitAdminPanel
            session={adminSession}
            systemSettings={systemSettings}
            onClose={() => setAdminPanelOpen(false)}
          />
        )}
      </Suspense>

      {/* Ergonomic Mobile Bottom Navigation Bar (< lg) */}
      <nav
        aria-label="Mobil Gezinme"
        className="lg:hidden fixed bottom-0 inset-x-0 z-[var(--orb-z-dropdown)] min-h-[3.5rem] pb-[env(safe-area-inset-bottom)] orbit-dock border-t border-[var(--orb-divider)] flex items-center justify-around px-1"
      >
        <button
          type="button"
          onClick={() => {
            setNotificationsOpen(false);
            setMobileDrawerOpen(true);
          }}
          aria-label="Sunucular ve kanallar"
          className={`relative min-w-[54px] h-11 rounded-[var(--orb-radius-md)] flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer ${
            mobileDrawerOpen
              ? 'text-[var(--orb-accent-text)]'
              : 'text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)]'
          }`}
        >
          <Icon icon={Layers} size="sm" />
          <span>Sunucular</span>
          {totalUnread > 0 && (
            <span className="absolute top-1.5 right-3 w-2 h-2 rounded-full bg-[var(--orb-danger)]" />
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            setNotificationsOpen(false);
            setMainMode('server');
            setMobileDrawerOpen(false);
          }}
          aria-label="Sunucu sohbeti"
          className={`min-w-[54px] h-11 rounded-[var(--orb-radius-md)] flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer ${
            mainMode === 'server' && !mobileDrawerOpen && !notificationsOpen
              ? 'text-[var(--orb-accent-text)]'
              : 'text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)]'
          }`}
        >
          <Icon icon={Hash} size="sm" />
          <span>Sohbet</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setNotificationsOpen(false);
            setMainMode('dm');
            setMobileDrawerOpen(false);
          }}
          aria-label="Direkt Mesajlar"
          className={`min-w-[54px] h-11 rounded-[var(--orb-radius-md)] flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer ${
            mainMode === 'dm' && !mobileDrawerOpen && !notificationsOpen
              ? 'text-[var(--orb-accent-text)]'
              : 'text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)]'
          }`}
        >
          <Icon icon={MessageSquare} size="sm" />
          <span>DM</span>
        </button>

        <button
          type="button"
          data-orbit-notif-trigger
          onClick={() => {
            setMobileDrawerOpen(false);
            setNotificationsOpen((v) => !v);
          }}
          aria-label="Bildirim Merkezi"
          aria-expanded={notificationsOpen}
          className={`relative min-w-[54px] h-11 rounded-[var(--orb-radius-md)] flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer ${
            notificationsOpen
              ? 'text-[var(--orb-accent-text)]'
              : 'text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)]'
          }`}
        >
          <Icon icon={Bell} size="sm" />
          <span>Bildirim</span>
          {unreadNotificationsCount + pendingRemindersCount > 0 && (
            <span className="absolute top-1 right-2 min-w-[16px] h-[16px] px-1 rounded-full bg-[var(--orb-danger)] text-[9px] font-bold text-[var(--orb-text-on-danger)] flex items-center justify-center tabular-nums">
              {unreadNotificationsCount + pendingRemindersCount > 99
                ? '99+'
                : unreadNotificationsCount + pendingRemindersCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            setNotificationsOpen(false);
            setInspectedUser(profile);
          }}
          aria-label="Profilim"
          className="min-w-[54px] h-11 rounded-[var(--orb-radius-md)] flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] cursor-pointer"
        >
          <Icon icon={User} size="sm" />
          <span>Profil</span>
        </button>
      </nav>
    </div>
  );
}
