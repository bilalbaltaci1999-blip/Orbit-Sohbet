import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  AlignLeft,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BarChart3,
  Bot,
  Check,
  ChevronRight,
  ClipboardList,
  Clock,
  Copy,
  Download,
  Edit3,
  Eye,
  Gavel,
  Hash,
  Home,
  Info,
  Link2,
  Lock,
  Plus,
  Puzzle,
  Rocket,
  Search,
  Send,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Smile,
  Sparkles,
  Sticker,
  Swords,
  Tag,
  Trash2,
  TrendingUp,
  Unlock,
  Upload,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { apiFetch, ApiError, resolveMediaUrl } from '../client/api.ts';
import { useAuth } from '../client/AuthContext.tsx';
import { useToast } from '../client/ToastContext.tsx';
import { markChannelDeleted, markServerDeleted, scheduleWorkspaceBackup } from '../client/workspaceSync.ts';
import {
  ALL_PERMISSIONS,
  DEFAULT_ADMIN_PERMISSIONS,
  DEFAULT_MEMBER_PERMISSIONS,
  DEFAULT_MODERATOR_PERMISSIONS,
  PERMISSION_LABELS,
  type Permission,
} from '../shared/permissions.ts';
import {
  SERVER_OFFICIAL_BADGE_CATALOG,
  type ServerOfficialBadgeKey,
} from '../shared/badges.ts';
import { formatOrbitInviteDisplay, formatOrbitInviteUrl } from '../shared/invites.ts';
import { SERVER_TEMPLATES, type ServerTemplateId } from '../shared/templates.ts';
import type {
  AutoModConfig,
  Channel,
  ChannelOverridePermission,
  ChannelPermissionOverride,
  Invitation,
  MemberWarning,
  ModerationLog,
  OnboardingState,
  Role,
  ServerAnalytics,
  ServerBoostDetails,
  ServerBotConfig,
  ServerEmoji,
  ServerMember,
  ServerSticker,
  ServerSummary,
  ServerWebhook,
} from '../shared/types.ts';
import { BotBadge, ServerOfficialBadgeChip } from './BotBadge.tsx';
import { SingleColorPickerButton } from './SingleColorPickerButton.tsx';
import { UserAvatar } from './UserAvatar.tsx';

export type ServerSettingsTabId =
  | 'overview'
  | 'channels'
  | 'integrations'
  | 'tag'
  | 'templates'
  | 'emojis'
  | 'stickers'
  | 'members'
  | 'roles'
  | 'invites'
  | 'moderation'
  | 'automod'
  | 'logs'
  | 'bans'
  | 'security'
  | 'community'
  | 'insights'
  // Legacy aliases kept for backwards compatibility
  | 'general'
  | 'analytics'
  | 'rockets'
  | 'overrides'
  | 'onboarding'
  | 'webhooks';

type CanonicalTabId =
  | 'overview'
  | 'channels'
  | 'integrations'
  | 'tag'
  | 'templates'
  | 'emojis'
  | 'stickers'
  | 'members'
  | 'roles'
  | 'invites'
  | 'moderation'
  | 'automod'
  | 'logs'
  | 'bans'
  | 'security'
  | 'community'
  | 'insights';

function normalizeTabId(tab?: ServerSettingsTabId): CanonicalTabId | null {
  if (!tab) return null;
  if (tab === 'general') return 'overview';
  if (tab === 'overrides') return 'channels';
  if (tab === 'webhooks') return 'integrations';
  if (tab === 'onboarding') return 'community';
  if (tab === 'analytics' || tab === 'rockets') return 'insights';
  return tab;
}

interface Props {
  server: ServerSummary;
  channels: Channel[];
  roles: Role[];
  members: ServerMember[];
  bans: Array<{ userId: string; reason: string; createdAt?: string; profile: { displayName: string; username: string } | null }>;
  myPermissions: Permission[];
  initialTab?: ServerSettingsTabId;
  onOpenNitroModal?: () => void;
  onOpenBotProfile?: () => void;
  onOpenBotPanel?: () => void;
  onClose: () => void;
  onRefresh: () => void;
  onServerDeleted: () => void;
}

const OVERRIDE_PERM_META: Array<{ key: ChannelOverridePermission; label: string }> = [
  { key: 'VIEW_CHANNEL', label: 'Kanalı Görüntüle' },
  { key: 'SEND_MESSAGES', label: 'Mesaj Gönder' },
  { key: 'ATTACH_FILES', label: 'Dosya & Ses Ekle' },
  { key: 'PIN_MESSAGES', label: 'Mesaj Sabitle' },
  { key: 'DELETE_MESSAGES', label: 'Mesajları Yönet' },
  { key: 'CREATE_INVITES', label: 'Davet Oluştur' },
  { key: 'CONNECT_VOICE', label: 'Ses Odasına Bağlan' },
  { key: 'SPEAK_VOICE', label: 'Seslide Konuş' },
];

const SERVER_CATEGORY_OPTIONS = [
  { key: 'general', label: 'Genel' },
  { key: 'community', label: 'Topluluk' },
  { key: 'gaming', label: 'Oyun & Espor' },
  { key: 'tech', label: 'Yazılım & Teknoloji' },
  { key: 'creative', label: 'Tasarım & Sanat' },
  { key: 'study', label: 'Eğitim & Çalışma' },
  { key: 'music', label: 'Müzik & Sahne' },
];

const SERVER_THEME_OPTIONS = [
  { key: 'cosmic', label: 'Kozmik Mor', swatch: '#7C3AED' },
  { key: 'aurora', label: 'Kutup Işığı', swatch: '#06B6D4' },
  { key: 'ember', label: 'Kızıl Kor', swatch: '#F97316' },
  { key: 'cyber', label: 'Siber Neon', swatch: '#EC4899' },
  { key: 'emerald', label: 'Zümrüt Yörünge', swatch: '#10B981' },
  { key: 'obsidian', label: 'Obsidyen Siyah', swatch: '#64748B' },
];

const TAG_ICON_OPTIONS = [
  { key: 'sparkles', symbol: '✨', label: 'Parıltı' },
  { key: 'orbit', symbol: '🪐', label: 'Yörünge' },
  { key: 'shield', symbol: '🛡️', label: 'Kalkan' },
  { key: 'rocket', symbol: '🚀', label: 'Roket' },
  { key: 'crown', symbol: '👑', label: 'Taç' },
  { key: 'gem', symbol: '💎', label: 'Kristal' },
  { key: 'flame', symbol: '🔥', label: 'Alev' },
  { key: 'bolt', symbol: '⚡', label: 'Yıldırım' },
  { key: 'star', symbol: '⭐', label: 'Yıldız' },
];

export function ServerSettingsModal({
  server,
  channels,
  roles,
  members,
  bans,
  myPermissions,
  initialTab,
  onOpenNitroModal,
  onOpenBotProfile,
  onOpenBotPanel,
  onClose,
  onRefresh,
  onServerDeleted,
}: Props) {
  const { profile: me } = useAuth();
  const { showToast } = useToast();
  const isOwner = me?.userId === server.ownerId;
  const refreshAndBackup = () => {
    onRefresh();
    if (isOwner) scheduleWorkspaceBackup(500);
  };
  const canManageServer = isOwner || myPermissions.includes('MANAGE_SERVER');
  const canManageChannels = isOwner || myPermissions.includes('MANAGE_CHANNELS');
  const canManageRoles = isOwner || myPermissions.includes('MANAGE_ROLES');
  const canManageMembers = isOwner || myPermissions.includes('MANAGE_MEMBERS');
  const canMuteMembers = isOwner || myPermissions.includes('MUTE_MEMBERS') || canManageMembers;
  const canKickMembers = isOwner || myPermissions.includes('KICK_MEMBERS');
  const canBanMembers = isOwner || myPermissions.includes('BAN_MEMBERS');
  const canInvites = isOwner || myPermissions.includes('CREATE_INVITES');
  const canSeeLogs = canManageServer || canKickMembers;
  const canSeeReports = canManageServer || canKickMembers || canBanMembers;

  const myMember = members.find((m) => m.userId === me?.userId);
  const myTopRolePosition = isOwner ? Number.MAX_SAFE_INTEGER : (myMember?.highestRolePosition ?? 0);
  const canModerateMember = (m: ServerMember) =>
    m.userId !== server.ownerId &&
    m.userId !== me?.userId &&
    (isOwner || myTopRolePosition > (m.highestRolePosition ?? 0));

  const defaultTab: CanonicalTabId = canManageServer
    ? 'overview'
    : canManageChannels
    ? 'channels'
    : canManageRoles
    ? 'roles'
    : canManageMembers || canMuteMembers || canKickMembers
    ? 'members'
    : canBanMembers
    ? 'bans'
    : canInvites
    ? 'invites'
    : 'insights';

  const [tab, setTab] = useState<CanonicalTabId>(normalizeTabId(initialTab) || defaultTab);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(!initialTab);
  const [channelsSubTab, setChannelsSubTab] = useState<'list' | 'overrides'>(
    initialTab === 'overrides' ? 'overrides' : 'list'
  );
  const [insightsSubTab, setInsightsSubTab] = useState<'analytics' | 'rockets'>(
    initialTab === 'rockets' ? 'rockets' : 'analytics'
  );

  useEffect(() => {
    const normalized = normalizeTabId(initialTab);
    if (normalized) {
      setTab(normalized);
      setMobileMenuOpen(false);
      if (initialTab === 'overrides') setChannelsSubTab('overrides');
      if (initialTab === 'rockets') setInsightsSubTab('rockets');
    }
  }, [initialTab]);

  // Overview & Identity state
  const [name, setName] = useState(server.name);
  const [description, setDescription] = useState(server.description);
  const [accentColor, setAccentColor] = useState(server.accentColor || '#7C3AED');
  const [themePreset, setThemePreset] = useState(server.themePreset || 'cosmic');
  const [serverCategory, setServerCategory] = useState(server.category || 'general');
  const [customBadgeLabel, setCustomBadgeLabel] = useState(server.customBadgeLabel || '');
  const [customBadgeColor, setCustomBadgeColor] = useState(server.customBadgeColor || '#A855F7');
  const [customBadgeIcon, setCustomBadgeIcon] = useState(server.customBadgeIcon || 'sparkles');
  const [officialBadgeKey, setOfficialBadgeKey] = useState<ServerOfficialBadgeKey>(server.officialBadgeKey || 'none');
  const [overviewSaving, setOverviewSaving] = useState(false);

  // Moderation, Security & Community state
  const [isDiscoverable, setIsDiscoverable] = useState(server.isDiscoverable);
  const [moderationLevel, setModerationLevel] = useState(server.moderationLevel);
  const [blockedWords, setBlockedWords] = useState(server.blockedWords);
  const [blockLinks, setBlockLinks] = useState(server.blockLinks);
  const [slowmodeSeconds, setSlowmodeSeconds] = useState(server.slowmodeSeconds);
  const [invitesPaused, setInvitesPaused] = useState(Boolean(server.invitesPaused));
  const [raidProtection, setRaidProtection] = useState(Boolean(server.raidProtection));
  const [requireVerifiedEmail, setRequireVerifiedEmail] = useState(Boolean(server.requireVerifiedEmail));
  const [rulesChannelId, setRulesChannelId] = useState(server.rulesChannelId || '');
  const [updatesChannelId, setUpdatesChannelId] = useState(server.updatesChannelId || '');
  const [lockdownBusy, setLockdownBusy] = useState(false);

  const lastSyncedServerRef = useRef<ServerSummary>(server);

  useEffect(() => {
    const prev = lastSyncedServerRef.current;
    if (server.id !== prev.id) {
      setName(server.name);
      setDescription(server.description);
      setAccentColor(server.accentColor || '#7C3AED');
      setThemePreset(server.themePreset || 'cosmic');
      setServerCategory(server.category || 'general');
      setCustomBadgeLabel(server.customBadgeLabel || '');
      setCustomBadgeColor(server.customBadgeColor || '#A855F7');
      setCustomBadgeIcon(server.customBadgeIcon || 'sparkles');
      setOfficialBadgeKey(server.officialBadgeKey || 'none');
      setIsDiscoverable(server.isDiscoverable);
      setModerationLevel(server.moderationLevel);
      setBlockedWords(server.blockedWords);
      setBlockLinks(server.blockLinks);
      setSlowmodeSeconds(server.slowmodeSeconds);
      setInvitesPaused(Boolean(server.invitesPaused));
      setRaidProtection(Boolean(server.raidProtection));
      setRequireVerifiedEmail(Boolean(server.requireVerifiedEmail));
      setRulesChannelId(server.rulesChannelId || '');
      setUpdatesChannelId(server.updatesChannelId || '');
    } else {
      if (name === prev.name) setName(server.name);
      if (description === prev.description) setDescription(server.description);
      if (accentColor === (prev.accentColor || '#7C3AED')) setAccentColor(server.accentColor || '#7C3AED');
      if (themePreset === (prev.themePreset || 'cosmic')) setThemePreset(server.themePreset || 'cosmic');
      if (serverCategory === (prev.category || 'general')) setServerCategory(server.category || 'general');
      if (customBadgeLabel === (prev.customBadgeLabel || '')) setCustomBadgeLabel(server.customBadgeLabel || '');
      if (customBadgeColor === (prev.customBadgeColor || '#A855F7')) setCustomBadgeColor(server.customBadgeColor || '#A855F7');
      if (customBadgeIcon === (prev.customBadgeIcon || 'sparkles')) setCustomBadgeIcon(server.customBadgeIcon || 'sparkles');
      if (officialBadgeKey === (prev.officialBadgeKey || 'none')) setOfficialBadgeKey(server.officialBadgeKey || 'none');
      if (isDiscoverable === prev.isDiscoverable) setIsDiscoverable(server.isDiscoverable);
      if (moderationLevel === prev.moderationLevel) setModerationLevel(server.moderationLevel);
      if (blockedWords === prev.blockedWords) setBlockedWords(server.blockedWords);
      if (blockLinks === prev.blockLinks) setBlockLinks(server.blockLinks);
      if (slowmodeSeconds === prev.slowmodeSeconds) setSlowmodeSeconds(server.slowmodeSeconds);
      if (invitesPaused === Boolean(prev.invitesPaused)) setInvitesPaused(Boolean(server.invitesPaused));
      if (raidProtection === Boolean(prev.raidProtection)) setRaidProtection(Boolean(server.raidProtection));
      if (requireVerifiedEmail === Boolean(prev.requireVerifiedEmail)) {
        setRequireVerifiedEmail(Boolean(server.requireVerifiedEmail));
      }
      if (rulesChannelId === (prev.rulesChannelId || '')) setRulesChannelId(server.rulesChannelId || '');
      if (updatesChannelId === (prev.updatesChannelId || '')) setUpdatesChannelId(server.updatesChannelId || '');
    }
    lastSyncedServerRef.current = server;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [server]);

  // Validation errors
  const [generalNameError, setGeneralNameError] = useState<string | null>(null);
  const [newChannelError, setNewChannelError] = useState<string | null>(null);
  const [editChannelError, setEditChannelError] = useState<string | null>(null);
  const [roleNameError, setRoleNameError] = useState<string | null>(null);
  const [emojiErrors, setEmojiErrors] = useState<{ name?: string; file?: string }>({});
  const [stickerErrors, setStickerErrors] = useState<{ name?: string; file?: string }>({});
  const [webhookErrors, setWebhookErrors] = useState<{ name?: string; channel?: string }>({});

  // Channels state
  const [newChName, setNewChName] = useState('');
  const [newChTopic, setNewChTopic] = useState('');
  const [newChType, setNewChType] = useState<'category' | 'text' | 'voice' | 'announcement' | 'forum'>('text');
  const [newChParent, setNewChParent] = useState<string>('');
  const [newChPrivate, setNewChPrivate] = useState(false);
  const [newChStage, setNewChStage] = useState(false);
  const [newChRoles, setNewChRoles] = useState<string[]>([]);

  const [editingChannelId, setEditingChannelId] = useState<string | null>(null);
  const [editChName, setEditChName] = useState('');
  const [editChTopic, setEditChTopic] = useState('');
  const [editChPrivate, setEditChPrivate] = useState(false);
  const [editChStage, setEditChStage] = useState(false);
  const [editChLocked, setEditChLocked] = useState(false);
  const [editChSlowmode, setEditChSlowmode] = useState(0);

  // Channel Overrides state
  const nonCatChannels = useMemo(() => channels.filter((c) => c.type !== 'category'), [channels]);
  const [overrideChannelId, setOverrideChannelId] = useState<string>(nonCatChannels[0]?.id || '');
  const [overridesMap, setOverridesMap] = useState<Record<string, ChannelPermissionOverride>>({});

  // Templates export
  const [exportedTemplateJson, setExportedTemplateJson] = useState<string | null>(null);
  const [exportBusy, setExportBusy] = useState(false);

  // Roles state
  const [selectedRoleId, setSelectedRoleId] = useState<string>(roles[0]?.id || '');
  const selectedRole = roles.find((r) => r.id === selectedRoleId);
  const [roleName, setRoleName] = useState(selectedRole?.name || '');
  const [roleColor, setRoleColor] = useState(selectedRole?.color || '#7C3AED');
  const [rolePerms, setRolePerms] = useState<Permission[]>(selectedRole?.permissions || []);
  const [roleHoist, setRoleHoist] = useState(Boolean(selectedRole?.hoist));
  const [roleMentionable, setRoleMentionable] = useState(Boolean(selectedRole?.mentionable));
  const [roleIcon, setRoleIcon] = useState(selectedRole?.icon || '');
  const [roleDescription, setRoleDescription] = useState(selectedRole?.description || '');
  const [rolePreviewOpen, setRolePreviewOpen] = useState(false);
  const [rolePreviewLoading, setRolePreviewLoading] = useState(false);
  const [rolePreviewChannels, setRolePreviewChannels] = useState<
    Array<{ channelId: string; name: string; type: string; isPrivate: boolean; canView: boolean; canSend: boolean; canConnect: boolean }>
  >([]);

  const lastSyncedRoleRef = useRef<Role | undefined>(selectedRole);

  useEffect(() => {
    if (!selectedRole) {
      lastSyncedRoleRef.current = undefined;
      return;
    }
    const prev = lastSyncedRoleRef.current;
    if (!prev || selectedRole.id !== prev.id) {
      setRoleName(selectedRole.name);
      setRoleColor(selectedRole.color);
      setRolePerms(selectedRole.permissions);
      setRoleHoist(Boolean(selectedRole.hoist));
      setRoleMentionable(Boolean(selectedRole.mentionable));
      setRoleIcon(selectedRole.icon || '');
      setRoleDescription(selectedRole.description || '');
      setRolePreviewOpen(false);
      setRolePreviewChannels([]);
    } else {
      if (roleName === prev.name) setRoleName(selectedRole.name);
      if (roleColor === prev.color) setRoleColor(selectedRole.color);
      const permsUnchanged =
        rolePerms.length === prev.permissions.length &&
        rolePerms.every((p, idx) => p === prev.permissions[idx]);
      if (permsUnchanged) setRolePerms(selectedRole.permissions);
      if (roleHoist === Boolean(prev.hoist)) setRoleHoist(Boolean(selectedRole.hoist));
      if (roleMentionable === Boolean(prev.mentionable)) setRoleMentionable(Boolean(selectedRole.mentionable));
      if (roleIcon === (prev.icon || '')) setRoleIcon(selectedRole.icon || '');
      if (roleDescription === (prev.description || '')) setRoleDescription(selectedRole.description || '');
    }
    lastSyncedRoleRef.current = selectedRole;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedRole]);

  // Custom Server Emojis state
  const [emojis, setEmojis] = useState<ServerEmoji[]>([]);
  const [emojiName, setEmojiName] = useState('');
  const [emojiFile, setEmojiFile] = useState<File | null>(null);
  const [emojiUploading, setEmojiUploading] = useState(false);

  // Custom Server Stickers state
  const [stickers, setStickers] = useState<ServerSticker[]>([]);
  const [stickerName, setStickerName] = useState('');
  const [stickerTags, setStickerTags] = useState('✨');
  const [stickerDesc, setStickerDesc] = useState('');
  const [stickerFile, setStickerFile] = useState<File | null>(null);
  const [stickerUploading, setStickerUploading] = useState(false);

  // AutoMod & Onboarding state
  const [automod, setAutomod] = useState<AutoModConfig>({
    serverId: server.id,
    enabled: false,
    blockBadWords: true,
    badWords: '',
    blockInvites: true,
    antiSpam: true,
    maxMentions: 5,
    timeoutMinutes: 5,
    welcomeEnabled: false,
    welcomeChannelId: null,
    welcomeMessage: 'Hoş geldin {user}! {server} topluluğuna katıldın.',
  });

  const [onboarding, setOnboarding] = useState<OnboardingState>({
    serverId: server.id,
    enabled: false,
    promptTitle: 'Topluluğa Hoş Geldiniz',
    rulesText: '1. Saygılı olun ve topluluk kurallarına uyun.\n2. Spam yapmayın.',
    roles: [],
    accepted: false,
    myRoleIds: [],
  });

  // Analytics & Rockets state
  const [analytics, setAnalytics] = useState<ServerAnalytics | null>(null);
  const [boostDetails, setBoostDetails] = useState<ServerBoostDetails | null>(null);
  const [boostLoading, setBoostLoading] = useState(false);
  const [boostBusy, setBoostBusy] = useState(false);

  // Members, warnings & bans state
  const [memberSearch, setMemberSearch] = useState('');
  const [banSearch, setBanSearch] = useState('');
  const [quickBanTargetId, setQuickBanTargetId] = useState('');
  const [quickBanReason, setQuickBanReason] = useState('');
  const [quickBanBusy, setQuickBanBusy] = useState(false);
  const [editingNickUserId, setEditingNickUserId] = useState<string | null>(null);
  const [nickDraft, setNickDraft] = useState('');
  const [warningsModalMember, setWarningsModalMember] = useState<ServerMember | null>(null);
  const [memberWarnings, setMemberWarnings] = useState<MemberWarning[]>([]);
  const [warningsLoading, setWarningsLoading] = useState(false);
  const [pendingMemberAction, setPendingMemberAction] = useState<{
    type: 'timeout' | 'warn' | 'kick' | 'ban' | 'transfer';
    member: ServerMember;
    reason: string;
    minutes: number;
    scope: 'all' | 'text' | 'voice';
  } | null>(null);
  const [memberActionBusy, setMemberActionBusy] = useState(false);
  const [confirmDeleteServerOpen, setConfirmDeleteServerOpen] = useState(false);

  // Invites state
  const [invites, setInvites] = useState<Invitation[]>([]);
  const [inviteMaxUses, setInviteMaxUses] = useState<string>('');
  const [inviteExpiryHours, setInviteExpiryHours] = useState<string>('24');

  // Webhooks & Bots state
  const textChannels = useMemo(
    () => channels.filter((c) => c.type === 'text' || c.type === 'announcement'),
    [channels]
  );
  const [webhooks, setWebhooks] = useState<ServerWebhook[]>([]);
  const [webhookName, setWebhookName] = useState('');
  const [webhookChannelId, setWebhookChannelId] = useState(textChannels[0]?.id || '');
  const [testingWebhookId, setTestingWebhookId] = useState<string | null>(null);
  const [officialBot, setOfficialBot] = useState<ServerBotConfig | null>(null);
  const [botBusy, setBotBusy] = useState(false);

  // Audit Logs & Reports state
  const [logs, setLogs] = useState<ModerationLog[]>([]);
  const [logSearch, setLogSearch] = useState('');
  const [logOutcomeFilter, setLogOutcomeFilter] = useState<'all' | 'success' | 'failure'>('all');
  const [reports, setReports] = useState<
    Array<{
      id: string;
      reporter_id?: string | null;
      reporter_name: string;
      target_type: string;
      target_id?: string;
      reason: string;
      status?: 'pending' | 'reviewed' | 'resolved' | 'dismissed';
      created_at: string;
    }>
  >([]);

  useEffect(() => {
    if (!webhookChannelId && textChannels[0]?.id) {
      setWebhookChannelId(textChannels[0].id);
    }
    if (!overrideChannelId && nonCatChannels[0]?.id) {
      setOverrideChannelId(nonCatChannels[0].id);
    }
  }, [textChannels, webhookChannelId, nonCatChannels, overrideChannelId]);

  useEffect(() => {
    if (tab === 'invites' && canInvites) {
      apiFetch<{ invites: Invitation[] }>(`/servers/${server.id}/invites`)
        .then((res) => setInvites(res.invites))
        .catch(() => {});
    } else if (tab === 'integrations' && (canManageServer || canManageChannels)) {
      Promise.all([
        apiFetch<{ webhooks: ServerWebhook[] }>(`/servers/${server.id}/webhooks`),
        apiFetch<{ officialBot: ServerBotConfig | null }>(`/servers/${server.id}/bots`),
      ])
        .then(([wRes, bRes]) => {
          setWebhooks(wRes.webhooks);
          setOfficialBot(bRes.officialBot);
        })
        .catch(() => {});
    } else if ((tab === 'logs' || tab === 'moderation' || tab === 'security') && (canSeeLogs || canSeeReports)) {
      Promise.all([
        canSeeLogs ? apiFetch<{ logs: ModerationLog[] }>(`/servers/${server.id}/moderation-logs`) : Promise.resolve({ logs: [] }),
        canSeeReports ? apiFetch<{ reports: typeof reports }>(`/servers/${server.id}/reports`) : Promise.resolve({ reports: [] }),
      ])
        .then(([l, r]) => {
          setLogs(l.logs);
          setReports(r.reports);
        })
        .catch(() => {});
    } else if (tab === 'insights') {
      apiFetch<{ analytics: ServerAnalytics }>(`/servers/${server.id}/analytics`)
        .then((res) => setAnalytics(res.analytics))
        .catch(() => {});
      setBoostLoading(true);
      apiFetch<ServerBoostDetails>(`/servers/${server.id}/boosts`)
        .then((res) => setBoostDetails(res))
        .catch(() => {})
        .finally(() => setBoostLoading(false));
    } else if (tab === 'emojis') {
      apiFetch<{ emojis: ServerEmoji[] }>(`/servers/${server.id}/emojis`)
        .then((res) => setEmojis(res.emojis))
        .catch(() => {});
    } else if (tab === 'stickers') {
      apiFetch<{ stickers: ServerSticker[] }>(`/servers/${server.id}/stickers`)
        .then((res) => setStickers(res.stickers))
        .catch(() => {});
    } else if (tab === 'automod' && canManageServer) {
      apiFetch<{ automod: AutoModConfig }>(`/servers/${server.id}/automod`)
        .then((res) => setAutomod(res.automod))
        .catch(() => {});
    } else if (tab === 'community' && (canManageServer || canManageRoles)) {
      apiFetch<{ onboarding: OnboardingState }>(`/servers/${server.id}/onboarding`)
        .then((res) => setOnboarding(res.onboarding))
        .catch(() => {});
    }
  }, [tab, server.id, canInvites, canManageServer, canManageChannels, canManageRoles, canSeeLogs, canSeeReports]);

  useEffect(() => {
    if (tab === 'channels' && channelsSubTab === 'overrides' && overrideChannelId && (canManageChannels || canManageRoles)) {
      apiFetch<{ overrides: ChannelPermissionOverride[] }>(`/channels/${overrideChannelId}/overrides`)
        .then((res) => {
          const map: Record<string, ChannelPermissionOverride> = {};
          for (const ov of res.overrides) {
            map[ov.roleId] = ov;
          }
          setOverridesMap(map);
        })
        .catch(() => setOverridesMap({}));
    }
  }, [tab, channelsSubTab, overrideChannelId, canManageChannels, canManageRoles]);

  const handleSaveOverview = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setGeneralNameError('Sunucu adı boş bırakılamaz.');
      return;
    }
    if (trimmedName.length < 2) {
      setGeneralNameError('Sunucu adı en az 2 karakter olmalıdır.');
      return;
    }
    setGeneralNameError(null);
    setOverviewSaving(true);
    try {
      await apiFetch(`/servers/${server.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ name: trimmedName, description }),
      });
      await apiFetch(`/servers/${server.id}/identity`, {
        method: 'PATCH',
        body: JSON.stringify({
          accentColor,
          themePreset,
          category: serverCategory,
        }),
      });
      lastSyncedServerRef.current = {
        ...lastSyncedServerRef.current,
        name: trimmedName,
        description,
        accentColor,
        themePreset,
        category: serverCategory,
      };
      showToast('Genel görünüm ve kimlik ayarları kaydedildi.', 'success');
      refreshAndBackup();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Kaydedilemedi.', 'error');
    } finally {
      setOverviewSaving(false);
    }
  };

  const handleSaveServerTag = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const trimmedLabel = customBadgeLabel.trim();
      await apiFetch(`/servers/${server.id}/identity`, {
        method: 'PATCH',
        body: JSON.stringify({
          customBadgeLabel: trimmedLabel,
          customBadgeColor,
          customBadgeIcon,
          officialBadgeKey,
        }),
      });
      lastSyncedServerRef.current = {
        ...lastSyncedServerRef.current,
        customBadgeLabel: trimmedLabel,
        customBadgeColor,
        customBadgeIcon,
        officialBadgeKey,
      };
      showToast('Sunucu etiketi ve rozeti güncellendi.', 'success');
      refreshAndBackup();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Sunucu etiketi kaydedilemedi.', 'error');
    }
  };

  const handleSaveModerationSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const normalizedSlowmode = Math.max(0, Math.min(21600, Number(slowmodeSeconds) || 0));
      await apiFetch(`/servers/${server.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          moderationLevel,
          blockedWords,
          blockLinks,
          slowmodeSeconds: normalizedSlowmode,
        }),
      });
      lastSyncedServerRef.current = {
        ...lastSyncedServerRef.current,
        moderationLevel,
        blockedWords,
        blockLinks,
        slowmodeSeconds: normalizedSlowmode,
      };
      showToast('Moderasyon ayarları kaydedildi.', 'success');
      refreshAndBackup();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Moderasyon ayarları kaydedilemedi.', 'error');
    }
  };

  const handleSaveSecuritySettings = async (patch: {
    invitesPaused?: boolean;
    raidProtection?: boolean;
    requireVerifiedEmail?: boolean;
  }) => {
    try {
      await apiFetch(`/servers/${server.id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      if (patch.invitesPaused !== undefined) setInvitesPaused(patch.invitesPaused);
      if (patch.raidProtection !== undefined) setRaidProtection(patch.raidProtection);
      if (patch.requireVerifiedEmail !== undefined) setRequireVerifiedEmail(patch.requireVerifiedEmail);
      lastSyncedServerRef.current = {
        ...lastSyncedServerRef.current,
        ...patch,
      };
      showToast('Güvenlik politikası güncellendi.', 'success');
      refreshAndBackup();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Güvenlik ayarı kaydedilemedi.', 'error');
    }
  };

  const handleEmergencyLockdown = async (locked: boolean) => {
    setLockdownBusy(true);
    try {
      const res = await apiFetch<{ affectedChannels: number }>(`/servers/${server.id}/security/lockdown`, {
        method: 'POST',
        body: JSON.stringify({ locked }),
      });
      showToast(
        locked
          ? `Acil kilit etkinleştirildi (${res.affectedChannels} kanal kilitlendi).`
          : `Acil kilit kaldırıldı (${res.affectedChannels} kanal açıldı).`,
        'info'
      );
      refreshAndBackup();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Kanal kilidi güncellenemedi.', 'error');
    } finally {
      setLockdownBusy(false);
    }
  };

  const handleIconUpload = async (file: File | undefined) => {
    if (!file) return;
    const fd = new FormData();
    fd.append('icon', file);
    try {
      await apiFetch(`/servers/${server.id}/icon`, { method: 'POST', body: fd });
      showToast('Sunucu simgesi güncellendi.', 'success');
      refreshAndBackup();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Simge yüklenemedi.', 'error');
    }
  };

  const handleBannerUpload = async (file: File | undefined) => {
    if (!file) return;
    const fd = new FormData();
    fd.append('banner', file);
    try {
      await apiFetch(`/servers/${server.id}/banner`, { method: 'POST', body: fd });
      showToast('Sunucu afişi güncellendi.', 'success');
      refreshAndBackup();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Afiş yüklenemedi.', 'error');
    }
  };

  const handleRemoveBanner = async () => {
    try {
      await apiFetch(`/servers/${server.id}/banner`, { method: 'DELETE' });
      showToast('Sunucu afişi kaldırıldı.', 'info');
      refreshAndBackup();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Afiş kaldırılamadı.', 'error');
    }
  };

  const handleCreateChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChName.trim()) {
      setNewChannelError('Kanal veya kategori adı boş bırakılamaz.');
      return;
    }
    setNewChannelError(null);
    try {
      await apiFetch(`/servers/${server.id}/channels`, {
        method: 'POST',
        body: JSON.stringify({
          name: newChName.trim(),
          topic: newChTopic,
          type: newChType,
          parentId: newChParent || null,
          isPrivate: newChPrivate,
          isStage: newChType === 'voice' ? newChStage : false,
          allowedRoleIds: newChPrivate ? newChRoles : undefined,
        }),
      });
      setNewChName('');
      setNewChTopic('');
      setNewChPrivate(false);
      setNewChStage(false);
      setNewChRoles([]);
      setNewChannelError(null);
      showToast('Kanal oluşturuldu.', 'success');
      refreshAndBackup();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Kanal oluşturulamadı.', 'error');
    }
  };

  const handleSaveChannelEdit = async (chId: string) => {
    if (!editChName.trim()) {
      setEditChannelError('Kanal adı boş bırakılamaz.');
      return;
    }
    setEditChannelError(null);
    try {
      await apiFetch(`/channels/${chId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editChName.trim(),
          topic: editChTopic.trim(),
          isPrivate: editChPrivate,
          isStage: editChStage,
          isLocked: editChLocked,
          slowmodeSeconds: Math.max(0, Math.min(21600, Number(editChSlowmode) || 0)),
        }),
      });
      setEditingChannelId(null);
      setEditChannelError(null);
      showToast('Kanal güncellendi.', 'success');
      refreshAndBackup();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Kanal güncellenemedi.', 'error');
    }
  };

  const handleToggleChannelLock = async (ch: Channel) => {
    try {
      const nextLocked = !ch.isLocked;
      await apiFetch(`/channels/${ch.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isLocked: nextLocked }),
      });
      showToast(nextLocked ? `#${ch.name} kilitlendi.` : `#${ch.name} kilidi açıldı.`, 'info');
      refreshAndBackup();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Kanal kilidi güncellenemedi.', 'error');
    }
  };

  const handleMoveChannel = async (channelId: string, dir: -1 | 1) => {
    const idx = channels.findIndex((c) => c.id === channelId);
    if (idx === -1) return;
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= channels.length) return;
    const ordered = [...channels];
    const [moved] = ordered.splice(idx, 1);
    ordered.splice(targetIdx, 0, moved);
    try {
      await apiFetch(`/servers/${server.id}/channels/reorder`, {
        method: 'POST',
        body: JSON.stringify({ orderedIds: ordered.map((c) => c.id) }),
      });
      refreshAndBackup();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Kanal sırası değiştirilemedi.', 'error');
    }
  };

  const handleCreateRole = async () => {
    try {
      const res = await apiFetch<{ roleId: string }>(`/servers/${server.id}/roles`, {
        method: 'POST',
        body: JSON.stringify({ name: 'Yeni Rol', color: '#7C3AED' }),
      });
      setSelectedRoleId(res.roleId);
      setRoleNameError(null);
      refreshAndBackup();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Rol oluşturulamadı.', 'error');
    }
  };

  const handleSaveRole = async () => {
    if (!selectedRole) return;
    if (!roleName.trim()) {
      setRoleNameError('Rol adı boş bırakılamaz.');
      return;
    }
    setRoleNameError(null);
    try {
      await apiFetch(`/roles/${selectedRole.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: roleName.trim(),
          color: roleColor,
          permissions: rolePerms,
          hoist: roleHoist,
          mentionable: roleMentionable,
          icon: roleIcon,
          description: roleDescription.trim(),
        }),
      });
      lastSyncedRoleRef.current = {
        ...selectedRole,
        name: roleName.trim(),
        color: roleColor,
        permissions: rolePerms,
        hoist: roleHoist,
        mentionable: roleMentionable,
        icon: roleIcon,
        description: roleDescription.trim(),
      };
      showToast('Rol güncellendi.', 'success');
      refreshAndBackup();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Rol kaydedilemedi.', 'error');
    }
  };

  const handleMoveRolePosition = async (role: Role, dir: 'up' | 'down') => {
    const nonDefault = [...roles].filter((r) => !r.isDefault).sort((a, b) => b.position - a.position);
    const idx = nonDefault.findIndex((r) => r.id === role.id);
    if (idx === -1) return;
    const swapIdx = dir === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= nonDefault.length) return;
    const target = nonDefault[swapIdx];
    const posA = role.position;
    const posB = target.position === posA ? (dir === 'up' ? posA + 1 : Math.max(1, posA - 1)) : target.position;
    try {
      await apiFetch(`/roles/${role.id}`, { method: 'PATCH', body: JSON.stringify({ position: posB }) });
      await apiFetch(`/roles/${target.id}`, { method: 'PATCH', body: JSON.stringify({ position: posA }) });
      refreshAndBackup();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Rol sırası güncellenemedi.', 'error');
    }
  };

  const handleToggleRolePreview = async (roleId: string) => {
    if (rolePreviewOpen) {
      setRolePreviewOpen(false);
      return;
    }
    setRolePreviewLoading(true);
    setRolePreviewOpen(true);
    try {
      const res = await apiFetch<{ channels: typeof rolePreviewChannels }>(`/servers/${server.id}/roles/${roleId}/preview`);
      setRolePreviewChannels(res.channels || []);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Kanal önizlemesi alınamadı.', 'error');
      setRolePreviewOpen(false);
    } finally {
      setRolePreviewLoading(false);
    }
  };

  const handleToggleRocketBoost = async () => {
    if (boostBusy) return;
    const currentlyBoosted = Boolean(boostDetails?.myBoosted);
    if (!currentlyBoosted && me?.nitroTier !== 'nitro' && onOpenNitroModal) {
      onClose();
      onOpenNitroModal();
      return;
    }
    setBoostBusy(true);
    try {
      await apiFetch(`/nitro/boost/${server.id}`, { method: currentlyBoosted ? 'DELETE' : 'POST' });
      const refreshed = await apiFetch<ServerBoostDetails>(`/servers/${server.id}/boosts`);
      setBoostDetails(refreshed);
      showToast(
        currentlyBoosted
          ? 'Yörünge Koruyucusu desteğiniz geri çekildi.'
          : 'Tebrikler! Yörünge Koruyucusu rolünüz ve sunucu desteğiniz aktif edildi.',
        'success'
      );
      refreshAndBackup();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Yörünge Koruyucusu güncellenemedi.', 'error');
    } finally {
      setBoostBusy(false);
    }
  };

  const handleSetOverrideState = (roleId: string, perm: ChannelOverridePermission, state: 'allow' | 'inherit' | 'deny') => {
    setOverridesMap((prev) => {
      const existing = prev[roleId] || { channelId: overrideChannelId, roleId, allowPerms: [], denyPerms: [] };
      const allow = existing.allowPerms.filter((p) => p !== perm);
      const deny = existing.denyPerms.filter((p) => p !== perm);
      if (state === 'allow') allow.push(perm);
      if (state === 'deny') deny.push(perm);
      return {
        ...prev,
        [roleId]: { ...existing, allowPerms: allow, denyPerms: deny },
      };
    });
  };

  const handleSaveOverrides = async () => {
    if (!overrideChannelId) return;
    try {
      await apiFetch(`/channels/${overrideChannelId}/overrides`, {
        method: 'PUT',
        body: JSON.stringify({ overrides: Object.values(overridesMap) }),
      });
      showToast('Kanal izin matrisi kaydedildi.', 'success');
      refreshAndBackup();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'İzin matrisi kaydedilemedi.', 'error');
    }
  };

  const handleUploadEmoji = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: { name?: string; file?: string } = {};
    const trimmedEmoji = emojiName.trim();
    if (!trimmedEmoji) {
      errs.name = 'Emoji adı boş bırakılamaz.';
    } else if (trimmedEmoji.length < 2) {
      errs.name = 'En az 2 karakter olmalıdır.';
    }
    if (!emojiFile) {
      errs.file = 'Lütfen bir emoji görseli seçin.';
    }
    setEmojiErrors(errs);
    if (Object.keys(errs).length > 0 || !emojiFile) return;

    setEmojiUploading(true);
    try {
      const fd = new FormData();
      fd.append('name', trimmedEmoji);
      fd.append('emoji', emojiFile);
      const res = await apiFetch<{ emoji: ServerEmoji }>(`/servers/${server.id}/emojis`, {
        method: 'POST',
        body: fd,
      });
      setEmojis((prev) => [...prev, res.emoji]);
      setEmojiName('');
      setEmojiFile(null);
      setEmojiErrors({});
      showToast(`:${res.emoji.name}: emojisi eklendi.`, 'success');
      refreshAndBackup();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Emoji eklenemedi.', 'error');
    } finally {
      setEmojiUploading(false);
    }
  };

  const handleUploadSticker = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: { name?: string; file?: string } = {};
    const trimmed = stickerName.trim();
    if (!trimmed) {
      errs.name = 'Çıkartma adı boş bırakılamaz.';
    } else if (trimmed.length < 2) {
      errs.name = 'En az 2 karakter olmalıdır.';
    }
    if (!stickerFile) {
      errs.file = 'Lütfen bir çıkartma görseli seçin.';
    }
    setStickerErrors(errs);
    if (Object.keys(errs).length > 0 || !stickerFile) return;

    setStickerUploading(true);
    try {
      const fd = new FormData();
      fd.append('name', trimmed);
      fd.append('tags', stickerTags.trim() || '✨');
      fd.append('description', stickerDesc.trim());
      fd.append('sticker', stickerFile);
      const res = await apiFetch<{ sticker: ServerSticker }>(`/servers/${server.id}/stickers`, {
        method: 'POST',
        body: fd,
      });
      setStickers((prev) => [res.sticker, ...prev]);
      setStickerName('');
      setStickerDesc('');
      setStickerTags('✨');
      setStickerFile(null);
      setStickerErrors({});
      showToast(`"${res.sticker.name}" çıkartması eklendi.`, 'success');
      refreshAndBackup();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Çıkartma eklenemedi.', 'error');
    } finally {
      setStickerUploading(false);
    }
  };

  const handleSaveAutoMod = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch(`/servers/${server.id}/automod`, {
        method: 'PUT',
        body: JSON.stringify(automod),
      });
      showToast('AutoMod ve karşılama kuralları kaydedildi.', 'success');
      refreshAndBackup();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Kaydedilemedi.', 'error');
    }
  };

  const handleSaveCommunitySettings = async () => {
    try {
      await apiFetch(`/servers/${server.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          isDiscoverable,
          rulesChannelId: rulesChannelId || null,
          updatesChannelId: updatesChannelId || null,
        }),
      });
      await apiFetch(`/servers/${server.id}/onboarding`, {
        method: 'PUT',
        body: JSON.stringify({
          enabled: onboarding.enabled,
          promptTitle: onboarding.promptTitle,
          rulesText: onboarding.rulesText,
          roles: onboarding.roles,
        }),
      });
      lastSyncedServerRef.current = {
        ...lastSyncedServerRef.current,
        isDiscoverable,
        rulesChannelId: rulesChannelId || null,
        updatesChannelId: updatesChannelId || null,
      };
      showToast('Topluluk ve karşılama ayarları kaydedildi.', 'success');
      refreshAndBackup();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Kaydedilemedi.', 'error');
    }
  };

  const handleApplyTemplate = async (templateId: ServerTemplateId) => {
    try {
      const res = await apiFetch<{ templateTitle: string }>(`/servers/${server.id}/apply-template`, {
        method: 'POST',
        body: JSON.stringify({ templateId }),
      });
      showToast(`${res.templateTitle} şablonu kanalları sunucuya eklendi.`, 'success');
      refreshAndBackup();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Şablon uygulanamadı.', 'error');
    }
  };

  const handleExportTemplate = async () => {
    setExportBusy(true);
    try {
      const res = await apiFetch<{ template: Record<string, unknown> }>(`/servers/${server.id}/template-export`);
      const formatted = JSON.stringify(res.template, null, 2);
      setExportedTemplateJson(formatted);
      await navigator.clipboard?.writeText(formatted).catch(() => {});
      showToast('Sunucu şablonu oluşturuldu ve panoya kopyalandı.', 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Şablon dışa aktarılamadı.', 'error');
    } finally {
      setExportBusy(false);
    }
  };

  const handleSaveNickname = async (targetUserId: string) => {
    try {
      await apiFetch(`/servers/${server.id}/members/${targetUserId}/nickname`, {
        method: 'PATCH',
        body: JSON.stringify({ nickname: nickDraft }),
      });
      setEditingNickUserId(null);
      showToast('Sunucu takma adı güncellendi.', 'success');
      refreshAndBackup();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Takma ad güncellenemedi.', 'error');
    }
  };

  const handleOpenMemberWarnings = async (member: ServerMember) => {
    setWarningsModalMember(member);
    setWarningsLoading(true);
    try {
      const res = await apiFetch<{ warnings: MemberWarning[] }>(
        `/servers/${server.id}/members/${member.userId}/warnings`
      );
      setMemberWarnings(res.warnings || []);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Uyarı kayıtları alınamadı.', 'error');
      setWarningsModalMember(null);
    } finally {
      setWarningsLoading(false);
    }
  };

  const handleRevokeWarning = async (warningId: string) => {
    try {
      await apiFetch(`/servers/${server.id}/warnings/${warningId}`, { method: 'DELETE' });
      setMemberWarnings((prev) =>
        prev.map((w) => (w.id === warningId ? { ...w, revokedAt: new Date().toISOString() } : w))
      );
      showToast('Uyarı kaldırıldı.', 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Uyarı kaldırılamadı.', 'error');
    }
  };

  const handleQuickBan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickBanTargetId) return;
    setQuickBanBusy(true);
    try {
      await apiFetch(`/servers/${server.id}/members/${quickBanTargetId}/ban`, {
        method: 'POST',
        body: JSON.stringify({ reason: quickBanReason.trim() || 'Sunucu kural ihlali' }),
      });
      setQuickBanTargetId('');
      setQuickBanReason('');
      showToast('Üye sunucudan yasaklandı.', 'info');
      refreshAndBackup();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Yasaklama başarısız.', 'error');
    } finally {
      setQuickBanBusy(false);
    }
  };

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ invite: Invitation }>(`/servers/${server.id}/invites`, {
        method: 'POST',
        body: JSON.stringify({
          maxUses: inviteMaxUses ? Number(inviteMaxUses) : null,
          expiresInHours: inviteExpiryHours ? Number(inviteExpiryHours) : null,
        }),
      });
      setInvites((prev) => [res.invite, ...prev]);
      showToast('Davet bağlantısı oluşturuldu.', 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Davet oluşturulamadı.', 'error');
    }
  };

  const copyInviteUrl = async (code: string) => {
    const url = formatOrbitInviteUrl(code);
    await navigator.clipboard.writeText(url).catch(() => {});
    showToast(`Davet bağlantısı kopyalandı: ${formatOrbitInviteDisplay(code)}`, 'success');
  };

  const handleCreateWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: { name?: string; channel?: string } = {};
    const trimmedWh = webhookName.trim();
    if (!trimmedWh) {
      errs.name = 'Bot / webhook adı boş bırakılamaz.';
    } else if (trimmedWh.length < 2) {
      errs.name = 'En az 2 karakter olmalıdır.';
    }
    if (!webhookChannelId) {
      errs.channel = 'Lütfen hedef bir metin kanalı seçin.';
    }
    setWebhookErrors(errs);
    if (Object.keys(errs).length > 0) return;

    try {
      const res = await apiFetch<{ webhook: ServerWebhook }>(`/servers/${server.id}/webhooks`, {
        method: 'POST',
        body: JSON.stringify({ name: trimmedWh, channelId: webhookChannelId }),
      });
      setWebhooks((prev) => [res.webhook, ...prev]);
      setWebhookName('');
      setWebhookErrors({});
      showToast('Bot / Webhook entegrasyonu oluşturuldu!', 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Webhook oluşturulamadı.', 'error');
    }
  };

  const handleCopyWebhookUrl = async (wh: ServerWebhook) => {
    const url = `${window.location.origin}/api/webhooks/${wh.id}/${wh.token}`;
    await navigator.clipboard?.writeText(url).catch(() => {});
    showToast('Webhook API bağlantısı kopyalandı.', 'success');
  };

  const handleTestWebhook = async (wh: ServerWebhook) => {
    setTestingWebhookId(wh.id);
    try {
      const resp = await fetch(`/api/webhooks/${wh.id}/${wh.token}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: `**${wh.name}** bot bağlantısı doğrulandı! Otomatik bildirimler artık #${wh.channelName} kanalına düşecek.`,
        }),
      });
      if (!resp.ok) throw new Error('Webhook gönderimi başarısız.');
      showToast(`#${wh.channelName} kanalına test bot mesajı gönderildi.`, 'success');
      refreshAndBackup();
    } catch {
      showToast('Test mesajı gönderilemedi.', 'error');
    } finally {
      setTestingWebhookId(null);
    }
  };

  const categories = channels.filter((c) => c.type === 'category');
  const filteredBans = bans.filter(
    (b) =>
      (b.profile?.displayName || b.profile?.username || b.userId).toLowerCase().includes(banSearch.toLowerCase()) ||
      b.reason.toLowerCase().includes(banSearch.toLowerCase())
  );
  const filteredLogs = logs.filter((l) => {
    if (logOutcomeFilter === 'failure' && l.outcome !== 'failure') return false;
    if (logOutcomeFilter === 'success' && l.outcome === 'failure') return false;
    const q = logSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      l.actorName.toLowerCase().includes(q) ||
      l.action.toLowerCase().includes(q) ||
      (l.targetName || '').toLowerCase().includes(q) ||
      l.details.toLowerCase().includes(q)
    );
  });

  const assignableRoles = roles.filter((r) => !r.isDefault && !r.isAdmin);
  const bannableMembers = members.filter((m) => canModerateMember(m));
  const lockedChannelCount = channels.filter((c) => c.type !== 'category' && c.type !== 'voice' && c.isLocked).length;
  const totalLockableCount = channels.filter((c) => c.type !== 'category' && c.type !== 'voice').length;
  const pendingReportsCount = reports.filter((r) => !r.status || r.status === 'pending').length;

  const serverCategories: Array<{
    title: string;
    items: Array<{ id: CanonicalTabId; label: string; icon: React.ComponentType<{ className?: string }>; show: boolean }>;
  }> = [
    {
      title: 'Ayarlar',
      items: [
        { id: 'overview', label: 'Genel Görünüm', icon: Info, show: canManageServer },
        { id: 'channels', label: 'Kanallar', icon: AlignLeft, show: canManageChannels || canManageRoles },
        { id: 'integrations', label: 'Entegrasyonlar', icon: Puzzle, show: canManageServer || canManageChannels },
        { id: 'tag', label: 'Sunucu Etiketi & Rozeti', icon: Tag, show: canManageServer },
        { id: 'templates', label: 'Sunucu Şablonu', icon: Hash, show: canManageServer && canManageChannels },
      ],
    },
    {
      title: 'İfade',
      items: [
        { id: 'emojis', label: 'Emoji', icon: Smile, show: canManageServer || canManageChannels },
        { id: 'stickers', label: 'Çıkartmalar', icon: Sticker, show: canManageServer || canManageChannels },
      ],
    },
    {
      title: 'Kişiler',
      items: [
        {
          id: 'members',
          label: 'Üyeler',
          icon: Users,
          show: canManageMembers || canMuteMembers || canKickMembers || canBanMembers,
        },
        { id: 'roles', label: 'Roller', icon: UserCheck, show: canManageRoles },
        { id: 'invites', label: 'Davetler', icon: Link2, show: canInvites },
      ],
    },
    {
      title: 'Moderasyon',
      items: [
        { id: 'moderation', label: 'Moderasyon', icon: Swords, show: canManageServer },
        { id: 'automod', label: 'AutoMod', icon: Bot, show: canManageServer },
        { id: 'logs', label: 'Denetim Kaydı', icon: ClipboardList, show: canSeeLogs || canSeeReports },
        { id: 'bans', label: 'Yasaklar', icon: Gavel, show: canBanMembers || canManageServer },
        { id: 'security', label: 'Güvenlik', icon: Shield, show: canManageServer },
      ],
    },
    {
      title: 'Topluluk',
      items: [
        { id: 'community', label: 'Topluluk Ayarları', icon: Home, show: canManageServer || canManageRoles },
        { id: 'insights', label: 'Sunucu Bilgileri', icon: TrendingUp, show: true },
      ],
    },
  ];

  const activeTabLabel =
    serverCategories.flatMap((c) => c.items).find((i) => i.id === tab)?.label || 'Sunucu Ayarları';

  const selectTab = (id: CanonicalTabId) => {
    setTab(id);
    setMobileMenuOpen(false);
    setGeneralNameError(null);
    setNewChannelError(null);
    setEditChannelError(null);
    setRoleNameError(null);
    setEmojiErrors({});
    setStickerErrors({});
    setWebhookErrors({});
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4 md:p-6"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl h-[100dvh] sm:h-[90dvh] sm:rounded-2xl bg-slate-50 dark:bg-[#0F101B] border-0 sm:border border-slate-200 dark:border-[#29293D] shadow-2xl flex flex-col md:flex-row overflow-hidden animate-orbit-pop"
      >
        {/* ORBIT Categorized Grouped-Card Navigation */}
        <aside
          className={`${
            mobileMenuOpen ? 'flex flex-1 md:flex-none' : 'hidden md:flex'
          } md:w-72 md:border-r border-slate-200 dark:border-[#242538] shrink-0 bg-slate-50 dark:bg-[#0D0E18] flex-col min-h-0`}
        >
          <div className="px-4 pt-3.5 pb-3 border-b border-slate-200/80 dark:border-[#242538] flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onClose}
              aria-label="Kapat"
              className="md:hidden w-9 h-9 rounded-xl flex items-center justify-center text-slate-600 dark:text-[#F8FAFC] hover:bg-slate-200 dark:hover:bg-[#19192A] transition-colors shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="min-w-0 text-center md:text-left flex-1">
              <p className="text-sm font-bold font-display text-slate-900 dark:text-[#F8FAFC]">Sunucu Ayarları</p>
              <p className="text-xs text-slate-500 dark:text-[#A1A1B5] truncate">{server.name}</p>
            </div>
            <div className="w-9 md:hidden shrink-0" aria-hidden="true" />
          </div>

          <div className="flex-1 overflow-y-auto px-3.5 py-4 space-y-5">
            {serverCategories.map((cat) => {
              const visibleItems = cat.items.filter((i) => i.show);
              if (visibleItems.length === 0) return null;
              return (
                <div key={cat.title} className="space-y-1.5">
                  <p className="px-2 text-xs font-semibold text-slate-500 dark:text-[#A1A1B5]">{cat.title}</p>
                  <div className="rounded-2xl bg-white dark:bg-[#181928] border border-slate-200/90 dark:border-[#25263B] divide-y divide-slate-200/70 dark:divide-[#25263B] overflow-hidden">
                    {visibleItems.map((item) => {
                      const Icon = item.icon;
                      const active = tab === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => selectTab(item.id)}
                          className={`w-full px-4 py-3 md:py-2.5 text-[13px] font-medium flex items-center justify-between gap-3 transition-colors min-h-[48px] md:min-h-[42px] text-left ${
                            active
                              ? 'md:bg-[#7C3AED]/18 md:text-[#7C3AED] md:dark:text-[#E9D5FF] bg-slate-100/80 dark:bg-[#1F2033] text-slate-900 dark:text-white'
                              : 'text-slate-700 dark:text-[#E2E8F0] hover:bg-slate-100/80 dark:hover:bg-[#1F2033]'
                          }`}
                        >
                          <span className="flex items-center gap-3 min-w-0">
                            <Icon
                              className={`w-4 h-4 shrink-0 ${
                                active ? 'text-[#7C3AED] dark:text-[#C084FC]' : 'text-slate-500 dark:text-[#CBD5E1]'
                              }`}
                            />
                            <span className="truncate">{item.label}</span>
                          </span>
                          <ChevronRight className="w-4 h-4 text-slate-400 dark:text-[#6B7280] shrink-0 md:opacity-60" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {isOwner && (
              <div className="pt-1 pb-2">
                {confirmDeleteServerOpen ? (
                  <div className="p-3 rounded-2xl bg-[#EF4444]/10 border border-[#EF4444]/30 space-y-2.5 text-xs">
                    <p className="font-semibold text-[#EF4444]">Sunucu kalıcı olarak silinsin mi?</p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteServerOpen(false)}
                        className="flex-1 h-9 rounded-xl border border-slate-300 dark:border-[#29293D] font-medium"
                      >
                        Vazgeç
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await apiFetch(`/servers/${server.id}`, { method: 'DELETE' });
                            await markServerDeleted(me?.userId, server.id);
                            showToast('Sunucu silindi.', 'info');
                            onServerDeleted();
                            onClose();
                          } catch (err) {
                            showToast(err instanceof ApiError ? err.message : 'Sunucu silinemedi.', 'error');
                          }
                        }}
                        className="flex-1 h-9 rounded-xl bg-[#EF4444] text-white font-semibold"
                      >
                        Sunucuyu Sil
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-2xl bg-white dark:bg-[#181928] border border-slate-200/90 dark:border-[#25263B] overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteServerOpen(true)}
                      className="w-full px-4 py-3 text-[13px] font-semibold text-[#EF4444] hover:bg-[#EF4444]/10 flex items-center justify-between gap-3 min-h-[48px] transition-colors"
                    >
                      <span className="flex items-center gap-3">
                        <Trash2 className="w-4 h-4 shrink-0" />
                        Sunucuyu Sil
                      </span>
                      <ChevronRight className="w-4 h-4 opacity-60 shrink-0" />
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </aside>

        {/* Active Setting Screen */}
        <div className={`${mobileMenuOpen ? 'hidden md:flex' : 'flex'} flex-1 flex-col min-h-0 min-w-0 bg-white dark:bg-[#121320]`}>
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-[#242538] flex items-center justify-between gap-2 shrink-0 bg-white dark:bg-[#121320]">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="md:hidden h-9 px-2.5 rounded-xl bg-slate-100 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
                Geri
              </button>
              <h3 className="text-base font-bold font-display truncate text-slate-900 dark:text-[#F8FAFC]">
                {activeTabLabel}
              </h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Ayarları kapat"
              className="w-9 h-9 rounded-xl flex items-center justify-center hover:bg-slate-100 dark:hover:bg-[#19192A] shrink-0 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            <motion.div
              key={tab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-6"
            >
            {/* 1. GENEL GÖRÜNÜM */}
            {tab === 'overview' && (
              <form noValidate onSubmit={handleSaveOverview} className="space-y-5 max-w-2xl">
                <div className="rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#181928] overflow-hidden">
                  <div
                    className="h-24 w-full relative flex items-end justify-end p-3"
                    style={{
                      background: server.bannerUrl
                        ? `url(${resolveMediaUrl(server.bannerUrl)}) center/cover no-repeat`
                        : `linear-gradient(135deg, ${accentColor}55 0%, #151522 100%)`,
                    }}
                  >
                    <div className="flex items-center gap-2">
                      <label className="h-8 px-3 rounded-xl bg-black/65 hover:bg-black/80 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer backdrop-blur-sm transition-colors">
                        <Upload className="w-3.5 h-3.5" />
                        Afiş Yükle
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => void handleBannerUpload(e.target.files?.[0])}
                        />
                      </label>
                      {server.bannerUrl && (
                        <button
                          type="button"
                          onClick={() => void handleRemoveBanner()}
                          className="h-8 px-2.5 rounded-xl bg-black/65 hover:bg-[#EF4444] text-white text-xs font-medium backdrop-blur-sm transition-colors"
                        >
                          Afişi Kaldır
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="p-4 flex items-center justify-between gap-4 flex-wrap">
                    <div className="flex items-center gap-3.5">
                      {server.iconUrl ? (
                        <img
                          src={resolveMediaUrl(server.iconUrl)}
                          alt={server.name}
                          className="w-16 h-16 rounded-2xl object-cover border border-slate-200 dark:border-[#29293D]"
                        />
                      ) : (
                        <div className="w-16 h-16 rounded-2xl bg-[#7C3AED]/20 border border-[#A855F7]/30 text-[#C084FC] font-bold text-2xl flex items-center justify-center">
                          {server.name[0]?.toUpperCase()}
                        </div>
                      )}
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">{server.name}</p>
                          <ServerOfficialBadgeChip badgeKey={server.officialBadgeKey} />
                        </div>
                        <p className="text-xs text-slate-500 dark:text-[#A1A1B5] tabular-nums">
                          {server.memberCount} Üye · Yörünge Koruyucusu Seviye {server.boostLevel || 0}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard?.writeText(server.id).catch(() => {});
                            showToast(`Sunucu ID kopyalandı: ${server.id}`, 'success');
                          }}
                          className="mt-1 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-white dark:bg-[#121320] border border-slate-200 dark:border-[#29293D] text-[11px] font-mono text-slate-500 dark:text-[#A1A1B5] hover:border-[#A855F7]/60 hover:text-[#C084FC] transition-colors"
                        >
                          <span>Sunucu ID: {server.id}</span>
                          <Copy className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                    <label className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A] text-xs font-medium flex items-center gap-2 cursor-pointer hover:bg-slate-100 dark:hover:bg-[#222238] transition-colors">
                      <Upload className="w-3.5 h-3.5" />
                      Simge Değiştir
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => void handleIconUpload(e.target.files?.[0])}
                      />
                    </label>
                  </div>
                </div>

                <div className="space-y-4 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#181928] p-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-500 dark:text-[#A1A1B5]">Sunucu Adı</label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        if (generalNameError) setGeneralNameError(null);
                      }}
                      aria-invalid={Boolean(generalNameError)}
                      className={`w-full h-10 px-3 rounded-xl bg-white dark:bg-[#121320] border text-sm outline-none transition-colors ${
                        generalNameError
                          ? 'border-[#EF4444] focus:border-[#EF4444]'
                          : 'border-slate-200 dark:border-[#29293D] focus:border-[#A855F7]'
                      }`}
                    />
                    {generalNameError && (
                      <p role="alert" className="text-xs text-[#EF4444]">
                        {generalNameError}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-500 dark:text-[#A1A1B5]">Sunucu Açıklaması</label>
                    <textarea
                      rows={3}
                      maxLength={240}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Topluluğunuzun amacını ve atmosferini kısaca anlatın..."
                      className="w-full p-3 rounded-xl bg-white dark:bg-[#121320] border border-slate-200 dark:border-[#29293D] text-sm outline-none focus:border-[#A855F7]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-slate-500 dark:text-[#A1A1B5]">Sunucu Kategorisi</label>
                      <select
                        value={serverCategory}
                        onChange={(e) => setServerCategory(e.target.value)}
                        className="w-full h-10 px-3 rounded-xl bg-white dark:bg-[#121320] border border-slate-200 dark:border-[#29293D] text-sm outline-none"
                      >
                        {SERVER_CATEGORY_OPTIONS.map((c) => (
                          <option key={c.key} value={c.key}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-slate-500 dark:text-[#A1A1B5]">Görsel Tema Ön Ayarı</label>
                      <select
                        value={themePreset}
                        onChange={(e) => setThemePreset(e.target.value)}
                        className="w-full h-10 px-3 rounded-xl bg-white dark:bg-[#121320] border border-slate-200 dark:border-[#29293D] text-sm outline-none"
                      >
                        {SERVER_THEME_OPTIONS.map((t) => (
                          <option key={t.key} value={t.key}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-1 flex-wrap">
                    <div className="text-xs text-slate-500 dark:text-[#A1A1B5]">
                      Sunucu ana vurgu rengi
                    </div>
                    <SingleColorPickerButton
                      compact
                      align="right"
                      label="Vurgu Rengi"
                      value={accentColor}
                      onChange={setAccentColor}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <button
                    type="submit"
                    disabled={overviewSaving}
                    className="h-10 px-5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-sm font-semibold disabled:opacity-50 transition-colors"
                  >
                    {overviewSaving ? 'Kaydediliyor...' : 'Değişiklikleri Kaydet'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      selectTab('insights');
                      setInsightsSubTab('rockets');
                    }}
                    className="h-10 px-4 rounded-xl border border-[#A855F7]/35 bg-[#7C3AED]/10 text-[#C084FC] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#7C3AED]/20 transition-colors"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Yörünge Koruyucusu ({server.boostCount || 0})
                  </button>
                </div>
              </form>
            )}

            {/* 2. KANALLAR & KANAL İZİN MATRİSİ */}
            {tab === 'channels' && (
              <div className="space-y-5">
                <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-[#181928] border border-slate-200 dark:border-[#29293D]">
                  {canManageChannels && (
                    <button
                      type="button"
                      onClick={() => setChannelsSubTab('list')}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                        channelsSubTab === 'list'
                          ? 'bg-white dark:bg-[#7C3AED] text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-[#A1A1B5]'
                      }`}
                    >
                      Kanallar & Kategoriler
                    </button>
                  )}
                  {(canManageChannels || canManageRoles) && (
                    <button
                      type="button"
                      onClick={() => setChannelsSubTab('overrides')}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                        channelsSubTab === 'overrides'
                          ? 'bg-white dark:bg-[#7C3AED] text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-[#A1A1B5]'
                      }`}
                    >
                      Kanal İzin Matrisi
                    </button>
                  )}
                </div>

                {channelsSubTab === 'list' && canManageChannels && (
                  <div className="space-y-6">
                    <form
                      noValidate
                      onSubmit={handleCreateChannel}
                      className="rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#181928] p-4 space-y-3"
                    >
                      <h4 className="text-sm font-semibold">Yeni Kanal veya Kategori</h4>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div className="space-y-1">
                          <input
                            type="text"
                            value={newChName}
                            onChange={(e) => {
                              setNewChName(e.target.value);
                              if (newChannelError) setNewChannelError(null);
                            }}
                            placeholder="kanal-adi"
                            aria-invalid={Boolean(newChannelError)}
                            className={`w-full h-9 px-3 rounded-lg bg-white dark:bg-[#121320] border text-xs outline-none transition-colors ${
                              newChannelError
                                ? 'border-[#EF4444] focus:border-[#EF4444]'
                                : 'border-slate-200 dark:border-[#29293D] focus:border-[#A855F7]'
                            }`}
                          />
                          {newChannelError && (
                            <p role="alert" className="text-xs text-[#EF4444]">
                              {newChannelError}
                            </p>
                          )}
                        </div>
                        <select
                          value={newChType}
                          onChange={(e) => setNewChType(e.target.value as typeof newChType)}
                          className="h-9 px-3 rounded-lg bg-white dark:bg-[#121320] border border-slate-200 dark:border-[#29293D] text-xs outline-none"
                        >
                          <option value="text">Metin Kanalı</option>
                          <option value="voice">Ses / Sahne Kanalı</option>
                          <option value="announcement">Duyuru Kanalı</option>
                          <option value="forum">Forum Kanalı</option>
                          <option value="category">Kategori</option>
                        </select>
                        <select
                          value={newChParent}
                          onChange={(e) => setNewChParent(e.target.value)}
                          disabled={newChType === 'category'}
                          className="h-9 px-3 rounded-lg bg-white dark:bg-[#121320] border border-slate-200 dark:border-[#29293D] text-xs disabled:opacity-40 outline-none"
                        >
                          <option value="">Kategorisiz</option>
                          {categories.map((cat) => (
                            <option key={cat.id} value={cat.id}>
                              {cat.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <input
                        type="text"
                        value={newChTopic}
                        onChange={(e) => setNewChTopic(e.target.value)}
                        placeholder="Kanal konusu veya açıklaması (opsiyonel)"
                        className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#121320] border border-slate-200 dark:border-[#29293D] text-xs outline-none focus:border-[#A855F7]"
                      />
                      {newChType === 'voice' && (
                        <label className="flex items-center gap-2 text-xs font-medium cursor-pointer text-[#C084FC]">
                          <input type="checkbox" checked={newChStage} onChange={(e) => setNewChStage(e.target.checked)} />
                          Sahne Modu (Konuşmacılar ve El Kaldıran Dinleyiciler)
                        </label>
                      )}
                      {newChType !== 'category' && (
                        <div className="space-y-2">
                          <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                            <input type="checkbox" checked={newChPrivate} onChange={(e) => setNewChPrivate(e.target.checked)} />
                            Özel Kanal (yalnızca seçili roller görebilir)
                          </label>
                          {newChPrivate && (
                            <div className="flex flex-wrap gap-2">
                              {roles.map((r) => (
                                <label
                                  key={r.id}
                                  className="flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-[#121320] border border-slate-200 dark:border-[#29293D]"
                                >
                                  <input
                                    type="checkbox"
                                    checked={newChRoles.includes(r.id)}
                                    onChange={() =>
                                      setNewChRoles((prev) =>
                                        prev.includes(r.id) ? prev.filter((id) => id !== r.id) : [...prev, r.id]
                                      )
                                    }
                                  />
                                  <span>{r.name}</span>
                                </label>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                      <button
                        type="submit"
                        className="h-9 px-4 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Oluştur
                      </button>
                    </form>

                    <div className="space-y-2">
                      {channels.map((ch, idx) => {
                        const isEditing = editingChannelId === ch.id;
                        return (
                          <div
                            key={ch.id}
                            className="px-3.5 py-3 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#181928] space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="text-xs min-w-0">
                                <span className="font-semibold text-slate-900 dark:text-[#F8FAFC]">{ch.name}</span>
                                <span className="ml-2 text-slate-500 dark:text-[#A1A1B5]">
                                  {ch.type} {ch.isStage ? '· Sahne' : ''} {ch.isPrivate ? '· Özel' : ''}
                                  {ch.isLocked ? ' · Kilitli' : ''}
                                  {(ch.slowmodeSeconds || 0) > 0 ? ` · ${ch.slowmodeSeconds}sn yavaş mod` : ''}
                                </span>
                                {ch.topic && !isEditing && (
                                  <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5] truncate mt-0.5">{ch.topic}</p>
                                )}
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                {ch.type !== 'category' && ch.type !== 'voice' && (
                                  <button
                                    type="button"
                                    onClick={() => void handleToggleChannelLock(ch)}
                                    title={ch.isLocked ? 'Kanal Kilidini Aç' : 'Kanalı Kilitle'}
                                    className={`p-1.5 rounded-lg transition-colors ${
                                      ch.isLocked
                                        ? 'bg-[#F59E0B]/15 text-[#F59E0B] hover:bg-[#F59E0B]/25'
                                        : 'hover:bg-slate-200 dark:hover:bg-[#222238] text-slate-500 dark:text-[#A1A1B5]'
                                    }`}
                                  >
                                    {ch.isLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (isEditing) {
                                      setEditingChannelId(null);
                                      setEditChannelError(null);
                                    } else {
                                      setEditingChannelId(ch.id);
                                      setEditChName(ch.name);
                                      setEditChTopic(ch.topic || '');
                                      setEditChPrivate(ch.isPrivate);
                                      setEditChStage(Boolean(ch.isStage));
                                      setEditChLocked(Boolean(ch.isLocked));
                                      setEditChSlowmode(ch.slowmodeSeconds || 0);
                                      setEditChannelError(null);
                                    }
                                  }}
                                  title="Kanalı Düzenle"
                                  className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-[#222238] text-slate-500 dark:text-[#A1A1B5] hover:text-[#C084FC] transition-colors"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => void handleMoveChannel(ch.id, -1)}
                                  className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-[#222238] disabled:opacity-30 transition-colors"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === channels.length - 1}
                                  onClick={() => void handleMoveChannel(ch.id, 1)}
                                  className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-[#222238] disabled:opacity-30 transition-colors"
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await apiFetch(`/channels/${ch.id}`, { method: 'DELETE' });
                                      await markChannelDeleted(me?.userId, server.id, ch.id);
                                      showToast(`#${ch.name} kanalı silindi.`, 'info');
                                      refreshAndBackup();
                                    } catch (err) {
                                      showToast(err instanceof ApiError ? err.message : 'Kanal silinemedi.', 'error');
                                    }
                                  }}
                                  className="p-1.5 rounded-lg hover:bg-[#EF4444]/15 text-[#EF4444] transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            {isEditing && (
                              <div className="pt-2.5 border-t border-slate-200 dark:border-[#29293D] grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                                <div className="space-y-1">
                                  <input
                                    type="text"
                                    value={editChName}
                                    onChange={(e) => {
                                      setEditChName(e.target.value);
                                      if (editChannelError) setEditChannelError(null);
                                    }}
                                    placeholder="Kanal adı"
                                    aria-invalid={Boolean(editChannelError)}
                                    className={`w-full h-8 px-2.5 rounded-lg bg-white dark:bg-[#121320] border outline-none transition-colors ${
                                      editChannelError
                                        ? 'border-[#EF4444] focus:border-[#EF4444]'
                                        : 'border-slate-200 dark:border-[#29293D] focus:border-[#A855F7]'
                                    }`}
                                  />
                                  {editChannelError && (
                                    <p role="alert" className="text-[11px] text-[#EF4444]">
                                      {editChannelError}
                                    </p>
                                  )}
                                </div>
                                <input
                                  type="text"
                                  value={editChTopic}
                                  onChange={(e) => setEditChTopic(e.target.value)}
                                  placeholder="Kanal konusu"
                                  className="h-8 px-2.5 rounded-lg bg-white dark:bg-[#121320] border border-slate-200 dark:border-[#29293D] outline-none focus:border-[#A855F7]"
                                />
                                {ch.type !== 'category' && ch.type !== 'voice' && (
                                  <div className="sm:col-span-2 flex items-center gap-3 flex-wrap">
                                    <label className="flex items-center gap-1.5 cursor-pointer text-[#F59E0B]">
                                      <input
                                        type="checkbox"
                                        checked={editChLocked}
                                        onChange={(e) => setEditChLocked(e.target.checked)}
                                      />
                                      <span>Kanal Kilitli (Mesaj Gönderimi Kapalı)</span>
                                    </label>
                                    <label className="flex items-center gap-1.5">
                                      <Clock className="w-3.5 h-3.5 text-slate-500 dark:text-[#A1A1B5]" />
                                      <span className="text-slate-500 dark:text-[#A1A1B5]">Yavaş Mod (sn):</span>
                                      <input
                                        type="number"
                                        min={0}
                                        max={21600}
                                        value={editChSlowmode}
                                        onChange={(e) => setEditChSlowmode(Math.max(0, Number(e.target.value) || 0))}
                                        className="w-20 h-7 px-2 rounded-lg bg-white dark:bg-[#121320] border border-slate-200 dark:border-[#29293D] font-mono tabular-nums outline-none focus:border-[#A855F7]"
                                      />
                                    </label>
                                  </div>
                                )}
                                <div className="sm:col-span-2 flex items-center justify-between gap-3 flex-wrap">
                                  <div className="flex items-center gap-3 flex-wrap">
                                    {ch.type !== 'category' && (
                                      <label className="flex items-center gap-1.5 cursor-pointer">
                                        <input
                                          type="checkbox"
                                          checked={editChPrivate}
                                          onChange={(e) => setEditChPrivate(e.target.checked)}
                                        />
                                        <span>Özel Kanal</span>
                                      </label>
                                    )}
                                    {ch.type === 'voice' && (
                                      <label className="flex items-center gap-1.5 cursor-pointer text-[#C084FC]">
                                        <input
                                          type="checkbox"
                                          checked={editChStage}
                                          onChange={(e) => setEditChStage(e.target.checked)}
                                        />
                                        <span>Sahne Modu</span>
                                      </label>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-1.5 ml-auto">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingChannelId(null);
                                        setEditChannelError(null);
                                      }}
                                      className="h-7 px-2.5 rounded-lg border border-slate-200 dark:border-[#29293D] hover:bg-slate-100 dark:hover:bg-[#222238] transition-colors"
                                    >
                                      İptal
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void handleSaveChannelEdit(ch.id)}
                                      className="h-7 px-3 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-semibold inline-flex items-center gap-1 transition-colors"
                                    >
                                      <Check className="w-3 h-3" />
                                      Kaydet
                                    </button>
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {channelsSubTab === 'overrides' && (canManageChannels || canManageRoles) && (
                  <div className="space-y-4 max-w-3xl">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-1 flex-1 min-w-[200px]">
                        <label className="text-xs font-medium text-slate-500 dark:text-[#A1A1B5]">
                          İzinleri Düzenlenecek Kanal
                        </label>
                        <select
                          value={overrideChannelId}
                          onChange={(e) => setOverrideChannelId(e.target.value)}
                          className="w-full h-10 px-3 rounded-xl bg-slate-100 dark:bg-[#181928] border border-slate-200 dark:border-[#29293D] text-xs font-medium outline-none focus:border-[#A855F7]"
                        >
                          {nonCatChannels.map((ch) => (
                            <option key={ch.id} value={ch.id}>
                              #{ch.name} ({ch.type})
                            </option>
                          ))}
                        </select>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleSaveOverrides()}
                        className="h-10 px-4 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold self-end transition-colors"
                      >
                        Matrisi Kaydet
                      </button>
                    </div>

                    <div className="space-y-3">
                      {roles
                        .filter((r) => !r.isAdmin)
                        .map((role) => {
                          const ov = overridesMap[role.id];
                          return (
                            <div
                              key={role.id}
                              className="p-3.5 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#181928] space-y-2.5"
                            >
                              <div className="flex items-center gap-2">
                                <span className="w-3 h-3 rounded-full" style={{ backgroundColor: role.color }} />
                                <span className="text-xs font-bold">{role.name}</span>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {OVERRIDE_PERM_META.map((perm) => {
                                  const state = ov?.allowPerms.includes(perm.key)
                                    ? 'allow'
                                    : ov?.denyPerms.includes(perm.key)
                                    ? 'deny'
                                    : 'inherit';
                                  return (
                                    <div
                                      key={perm.key}
                                      className="flex items-center justify-between gap-2 p-2 rounded-xl bg-white dark:bg-[#121320] border border-slate-200 dark:border-[#29293D] text-xs"
                                    >
                                      <span>{perm.label}</span>
                                      <div className="inline-flex rounded-lg border border-slate-200 dark:border-[#29293D] overflow-hidden">
                                        {[
                                          { s: 'deny', label: '✕', activeCls: 'bg-[#EF4444] text-white' },
                                          { s: 'inherit', label: '/', activeCls: 'bg-slate-600 text-white' },
                                          { s: 'allow', label: '✓', activeCls: 'bg-[#22C55E] text-white' },
                                        ].map((opt) => (
                                          <button
                                            key={opt.s}
                                            type="button"
                                            onClick={() =>
                                              handleSetOverrideState(
                                                role.id,
                                                perm.key,
                                                opt.s as 'allow' | 'inherit' | 'deny'
                                              )
                                            }
                                            className={`px-2 py-1 text-[11px] font-bold transition-colors ${
                                              state === opt.s ? opt.activeCls : 'text-slate-400 hover:bg-[#222238]/60'
                                            }`}
                                          >
                                            {opt.label}
                                          </button>
                                        ))}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 3. ENTEGRASYONLAR (Orbit Bot + Webhooks) */}
            {tab === 'integrations' && (
              <div className="space-y-5 max-w-3xl">
                <div className="rounded-2xl border border-[#A855F7]/35 bg-[#7C3AED]/10 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-xl bg-[#7C3AED]/25 border border-[#A855F7]/40 flex items-center justify-center text-[#C084FC] shrink-0">
                        <Bot className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h4 className="text-sm font-bold">Orbit Bot</h4>
                          <BotBadge verified />
                          {officialBot && (
                            <span
                              className={`text-[11px] font-semibold ${
                                officialBot.enabled ? 'text-[#22C55E]' : 'text-slate-400'
                              }`}
                            >
                              · {officialBot.enabled ? 'Etkin' : 'Devre Dışı'}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
                          Resmî moderasyon, anket, hatırlatıcı ve müzik asistanı (<code className="font-mono text-[#C084FC]">/help</code>)
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      {onOpenBotProfile && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenBotProfile();
                          }}
                          className="h-9 px-3 rounded-xl bg-white dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] text-xs font-semibold hover:border-[#A855F7] transition-colors"
                        >
                          Bot Profili & Komutlar
                        </button>
                      )}
                      {officialBot ? (
                        <>
                          {onOpenBotPanel && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenBotPanel();
                              }}
                              className="h-9 px-3.5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                            >
                              <Sliders className="w-3.5 h-3.5" />
                              Bot Yönetim Paneli
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={botBusy}
                            onClick={async () => {
                              setBotBusy(true);
                              try {
                                const res = await apiFetch<{ officialBot: ServerBotConfig }>(
                                  `/servers/${server.id}/bots/orbit`,
                                  {
                                    method: 'PATCH',
                                    body: JSON.stringify({ enabled: !officialBot.enabled }),
                                  }
                                );
                                setOfficialBot(res.officialBot);
                                refreshAndBackup();
                                showToast(
                                  res.officialBot.enabled ? 'Orbit Bot etkinleştirildi.' : 'Orbit Bot devre dışı bırakıldı.',
                                  'info'
                                );
                              } catch (err) {
                                showToast(err instanceof ApiError ? err.message : 'Durum değiştirilemedi.', 'error');
                              } finally {
                                setBotBusy(false);
                              }
                            }}
                            className="h-9 px-3 rounded-xl border border-slate-300 dark:border-[#29293D] text-xs font-semibold hover:bg-slate-100 dark:hover:bg-[#19192A] transition-colors"
                          >
                            {officialBot.enabled ? 'Devre Dışı Bırak' : 'Etkinleştir'}
                          </button>
                          <button
                            type="button"
                            disabled={botBusy}
                            onClick={async () => {
                              setBotBusy(true);
                              try {
                                await apiFetch(`/servers/${server.id}/bots/orbit`, { method: 'DELETE' });
                                setOfficialBot(null);
                                refreshAndBackup();
                                showToast('Orbit Bot sunucudan kaldırıldı.', 'info');
                              } catch (err) {
                                showToast(err instanceof ApiError ? err.message : 'İşlem başarısız.', 'error');
                              } finally {
                                setBotBusy(false);
                              }
                            }}
                            className="h-9 px-3 rounded-xl border border-[#EF4444]/40 text-[#EF4444] hover:bg-[#EF4444]/10 text-xs font-semibold shrink-0 transition-colors"
                          >
                            Kaldır
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={botBusy}
                          onClick={async () => {
                            if (onOpenBotProfile) {
                              onClose();
                              onOpenBotProfile();
                              return;
                            }
                            setBotBusy(true);
                            try {
                              const res = await apiFetch<{ officialBot: ServerBotConfig }>(
                                `/servers/${server.id}/bots/orbit`,
                                { method: 'POST' }
                              );
                              setOfficialBot(res.officialBot);
                              refreshAndBackup();
                              showToast('Orbit Bot sunucuya eklendi!', 'success');
                            } catch (err) {
                              showToast(err instanceof ApiError ? err.message : 'Bot eklenemedi.', 'error');
                            } finally {
                              setBotBusy(false);
                            }
                          }}
                          className="h-9 px-4 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold shrink-0 transition-colors"
                        >
                          Sunucuya Ekle
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <form
                  noValidate
                  onSubmit={handleCreateWebhook}
                  className="rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#181928] p-4 space-y-3"
                >
                  <div className="flex items-center gap-2">
                    <Puzzle className="w-4 h-4 text-[#38BDF8]" />
                    <h4 className="text-sm font-semibold">Harici Webhook Entegrasyonu Oluştur</h4>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
                    Harici servislerden seçili kanala gerçek zamanlı mesaj gönderebilirsiniz. İlk webhook oluşturduğunuzda{' '}
                    <strong>Bot Geliştiricisi</strong> rozeti açılır.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs text-slate-500 dark:text-[#A1A1B5]">Webhook Adı</label>
                      <input
                        type="text"
                        maxLength={40}
                        value={webhookName}
                        onChange={(e) => {
                          setWebhookName(e.target.value);
                          if (webhookErrors.name) setWebhookErrors((prev) => ({ ...prev, name: undefined }));
                        }}
                        placeholder="ör. ORBIT Duyuru Akışı"
                        aria-invalid={Boolean(webhookErrors.name)}
                        className={`w-full h-9 px-3 rounded-lg bg-white dark:bg-[#121320] border text-xs outline-none transition-colors ${
                          webhookErrors.name
                            ? 'border-[#EF4444] focus:border-[#EF4444]'
                            : 'border-slate-200 dark:border-[#29293D] focus:border-[#A855F7]'
                        }`}
                      />
                      {webhookErrors.name && (
                        <p role="alert" className="text-xs text-[#EF4444]">
                          {webhookErrors.name}
                        </p>
                      )}
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-slate-500 dark:text-[#A1A1B5]">Hedef Kanal</label>
                      <select
                        value={webhookChannelId}
                        onChange={(e) => {
                          setWebhookChannelId(e.target.value);
                          if (webhookErrors.channel) setWebhookErrors((prev) => ({ ...prev, channel: undefined }));
                        }}
                        aria-invalid={Boolean(webhookErrors.channel)}
                        className={`w-full h-9 px-3 rounded-lg bg-white dark:bg-[#121320] border text-xs outline-none transition-colors ${
                          webhookErrors.channel
                            ? 'border-[#EF4444] focus:border-[#EF4444]'
                            : 'border-slate-200 dark:border-[#29293D] focus:border-[#A855F7]'
                        }`}
                      >
                        {textChannels.length === 0 ? (
                          <option value="">Metin kanalı bulunamadı</option>
                        ) : (
                          textChannels.map((ch) => (
                            <option key={ch.id} value={ch.id}>
                              #{ch.name}
                            </option>
                          ))
                        )}
                      </select>
                      {webhookErrors.channel && (
                        <p role="alert" className="text-xs text-[#EF4444]">
                          {webhookErrors.channel}
                        </p>
                      )}
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="h-9 px-4 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Webhook Oluştur
                  </button>
                </form>

                <div className="space-y-2.5">
                  {webhooks.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-[#A1A1B5] py-4 text-center">
                      Henüz harici webhook entegrasyonu eklenmemiş.
                    </p>
                  ) : (
                    webhooks.map((wh) => (
                      <div
                        key={wh.id}
                        className="p-3.5 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#181928] space-y-2 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-2">
                            <Bot className="w-4 h-4 text-[#38BDF8] shrink-0" />
                            <span className="font-bold text-sm">{wh.name}</span>
                            <span className="text-slate-500 dark:text-[#A1A1B5]">· #{wh.channelName}</span>
                          </div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <button
                              type="button"
                              disabled={testingWebhookId === wh.id}
                              onClick={() => void handleTestWebhook(wh)}
                              className="h-8 px-2.5 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] text-white font-medium inline-flex items-center gap-1 transition-colors"
                            >
                              <Send className="w-3 h-3" />
                              {testingWebhookId === wh.id ? 'Gönderiliyor...' : 'Test Mesajı'}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleCopyWebhookUrl(wh)}
                              className="h-8 px-2.5 rounded-lg bg-slate-200 dark:bg-[#121320] border border-slate-200 dark:border-[#29293D] inline-flex items-center gap-1 transition-colors"
                            >
                              <Copy className="w-3 h-3" />
                              URL Kopyala
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await apiFetch(`/webhooks/${wh.id}`, { method: 'DELETE' });
                                  setWebhooks((prev) => prev.filter((item) => item.id !== wh.id));
                                  showToast('Webhook silindi.', 'info');
                                } catch (err) {
                                  showToast(err instanceof ApiError ? err.message : 'Silinemedi.', 'error');
                                }
                              }}
                              className="p-1.5 rounded-lg text-[#EF4444] hover:bg-[#EF4444]/15 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* 4. SUNUCU ETİKETİ */}
            {tab === 'tag' && (
              <div className="space-y-6 max-w-2xl">
                <form onSubmit={handleSaveServerTag} className="space-y-5">
                  <div className="p-4 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#181928] space-y-4">
                    <div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">Sunucu Üye Etiketi</h4>
                      <p className="text-xs text-slate-500 dark:text-[#A1A1B5] mt-0.5">
                        Üyelerin sohbet akışında adlarının yanında görünecek sunucuya özel kısa klan/topluluk etiketi belirleyin.
                      </p>
                    </div>

                    {/* Canlı Önizleme */}
                    <div className="p-3.5 rounded-xl bg-white dark:bg-[#121320] border border-slate-200 dark:border-[#29293D] flex items-center gap-3">
                      <UserAvatar src={me?.avatarUrl || null} name={me?.displayName || 'Üye'} size="sm" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-semibold text-slate-900 dark:text-[#F8FAFC]">
                            {me?.displayName || 'Örnek Üye'}
                          </span>
                          {customBadgeLabel.trim() ? (
                            <span
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold border"
                              style={{
                                backgroundColor: `${customBadgeColor}22`,
                                borderColor: `${customBadgeColor}66`,
                                color: customBadgeColor,
                              }}
                            >
                              <span>
                                {TAG_ICON_OPTIONS.find((o) => o.key === customBadgeIcon)?.symbol || '✨'}
                              </span>
                              <span>{customBadgeLabel.trim()}</span>
                            </span>
                          ) : (
                            <span className="text-[11px] text-slate-400">Etiket metni girildiğinde burada görünür</span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-[#A1A1B5] mt-0.5">
                          Sohbette ve kanal başlıklarında canlı önizleme
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-slate-500 dark:text-[#A1A1B5]">
                          Etiket Metni (maks. 28 karakter)
                        </label>
                        <input
                          type="text"
                          maxLength={28}
                          value={customBadgeLabel}
                          onChange={(e) => setCustomBadgeLabel(e.target.value)}
                          placeholder="ör. ORBIT, KHQ, DEV"
                          className="w-full h-10 px-3 rounded-xl bg-white dark:bg-[#121320] border border-slate-200 dark:border-[#29293D] text-sm outline-none focus:border-[#A855F7]"
                        />
                      </div>
                      <div className="space-y-1.5 flex flex-col justify-end">
                        <SingleColorPickerButton
                          align="right"
                          label="Etiket Rengi"
                          value={customBadgeColor}
                          onChange={setCustomBadgeColor}
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-slate-500 dark:text-[#A1A1B5]">Etiket Simgesi</label>
                      <div className="flex flex-wrap gap-2">
                        {TAG_ICON_OPTIONS.map((opt) => (
                          <button
                            key={opt.key}
                            type="button"
                            onClick={() => setCustomBadgeIcon(opt.key)}
                            className={`h-9 px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                              customBadgeIcon === opt.key
                                ? 'border-[#A855F7] bg-[#7C3AED]/20 text-slate-900 dark:text-white'
                                : 'border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#121320] text-slate-600 dark:text-[#A1A1B5]'
                            }`}
                          >
                            <span>{opt.symbol}</span>
                            <span>{opt.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Resmî Sunucu Rozeti */}
                  <div className="p-4 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#181928] space-y-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div>
                        <h4 className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">Sunucu Özel Rozeti</h4>
                        <p className="text-xs text-slate-500 dark:text-[#A1A1B5] mt-0.5">
                          Sunucu adının hemen yanında görünen temiz, tanınabilir sunucu statüsü seçin.
                        </p>
                      </div>
                      <ServerOfficialBadgeChip badgeKey={officialBadgeKey} />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setOfficialBadgeKey('none')}
                        className={`p-3 rounded-xl border text-left transition-colors ${
                          officialBadgeKey === 'none'
                            ? 'border-[#A855F7] bg-[#7C3AED]/15'
                            : 'border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#121320]'
                        }`}
                      >
                        <p className="text-xs font-bold text-slate-900 dark:text-[#F8FAFC]">Rozet Yok</p>
                        <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5] mt-0.5">
                          Sunucu adının yanında özel rozet gösterme
                        </p>
                      </button>
                      {(Object.values(SERVER_OFFICIAL_BADGE_CATALOG))
                        .filter((meta) => me?.isFounder || !meta.founderOnly || officialBadgeKey === meta.key)
                        .map((meta) => {
                          const lockedForNonFounder = Boolean(meta.founderOnly && !me?.isFounder);
                          const selected = officialBadgeKey === meta.key;
                          return (
                            <button
                              key={meta.key}
                              type="button"
                              disabled={lockedForNonFounder}
                              onClick={() => setOfficialBadgeKey(meta.key)}
                              className={`p-3 rounded-xl border text-left transition-colors disabled:opacity-60 ${
                                selected
                                  ? 'border-[#A855F7] bg-[#7C3AED]/15'
                                  : 'border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#121320] hover:border-[#A855F7]/50'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold" style={{ color: meta.color }}>
                                  {meta.label}
                                </span>
                                <span className="text-[10px] font-mono text-slate-400">{meta.rarity}</span>
                              </div>
                              <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5] mt-0.5 leading-snug">
                                {meta.description}
                              </p>
                            </button>
                          );
                        })}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="submit"
                      className="h-10 px-5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold transition-colors"
                    >
                      Etiketi ve Rozeti Kaydet
                    </button>
                    {customBadgeLabel && (
                      <button
                        type="button"
                        onClick={async () => {
                          setCustomBadgeLabel('');
                          try {
                            await apiFetch(`/servers/${server.id}/identity`, {
                              method: 'PATCH',
                              body: JSON.stringify({ customBadgeLabel: '' }),
                            });
                            showToast('Sunucu etiketi temizlendi.', 'info');
                            refreshAndBackup();
                          } catch (err) {
                            showToast(err instanceof ApiError ? err.message : 'Temizlenemedi.', 'error');
                          }
                        }}
                        className="h-10 px-4 rounded-xl border border-slate-200 dark:border-[#29293D] text-xs font-medium hover:bg-slate-100 dark:hover:bg-[#19192A]"
                      >
                        Etiketi Kaldır
                      </button>
                    )}
                  </div>
                </form>

                {server.serverBadges && server.serverBadges.length > 0 && (
                  <div className="space-y-2.5">
                    <h4 className="text-xs font-semibold text-slate-500 dark:text-[#A1A1B5]">
                      Kazanılan Sistem Rozetleri ({server.serverBadges.length})
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {server.serverBadges.map((sb) => (
                        <div
                          key={sb.key}
                          className="p-3.5 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#181928] flex items-start gap-2.5 text-xs"
                        >
                          <span className="w-2.5 h-2.5 rounded-full mt-1 shrink-0" style={{ backgroundColor: sb.color }} />
                          <div className="min-w-0 space-y-0.5">
                            <p className="font-bold text-slate-900 dark:text-[#F8FAFC] truncate">
                              {sb.label} · <span className="font-normal text-slate-500 dark:text-[#A1A1B5]">{sb.rarity}</span>
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5] leading-snug">{sb.description}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 5. SUNUCU ŞABLONU */}
            {tab === 'templates' && (
              <div className="space-y-6 max-w-2xl">
                <div className="p-4 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#181928] space-y-3">
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div>
                      <h4 className="text-sm font-bold">Mevcut Sunucudan Şablon Oluştur</h4>
                      <p className="text-xs text-slate-500 dark:text-[#A1A1B5] mt-0.5">
                        Sunucunuzdaki kategori, kanal ve rol yapısını JSON şablonu olarak dışa aktarın ve yedekleyin.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={exportBusy}
                      onClick={() => void handleExportTemplate()}
                      className="h-9 px-3.5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      {exportBusy ? 'Hazırlanıyor...' : 'Şablonu Dışa Aktar'}
                    </button>
                  </div>
                  {exportedTemplateJson && (
                    <div className="space-y-2">
                      <textarea
                        readOnly
                        rows={6}
                        value={exportedTemplateJson}
                        className="w-full p-3 rounded-xl bg-white dark:bg-[#121320] border border-slate-200 dark:border-[#29293D] text-[11px] font-mono outline-none"
                      />
                    </div>
                  )}
                </div>

                <div className="space-y-3">
                  <div>
                    <h4 className="text-sm font-bold">Hazır Şablon Uygula</h4>
                    <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
                      Mevcut sunucunuza hazır topluluk kategorileri, sahne/forum kanalları ve başlangıç rolleri ekler (mevcut kanallar silinmez).
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {(Object.keys(SERVER_TEMPLATES) as ServerTemplateId[]).map((tid) => {
                      const tpl = SERVER_TEMPLATES[tid];
                      return (
                        <div
                          key={tid}
                          className="p-4 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#181928] flex flex-col justify-between gap-3"
                        >
                          <div className="space-y-1">
                            <h4 className="text-sm font-bold font-display">{tpl.title}</h4>
                            <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">{tpl.description}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleApplyTemplate(tid)}
                            className="h-9 px-3 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold transition-colors"
                          >
                            Bu Şablonu Ekle
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* 6. EMOJI */}
            {tab === 'emojis' && (
              <div className="space-y-5 max-w-2xl">
                <form
                  noValidate
                  onSubmit={handleUploadEmoji}
                  className="p-4 rounded-2xl border border-slate-200 dark:border-[#29293D] space-y-3 bg-slate-50 dark:bg-[#181928]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-sm font-semibold">Özel Sunucu Emojisi Yükle</h4>
                    <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-[#A1A1B5]">
                      {emojis.length} / 50 slot
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
                    Sohbette <code className="text-[#C084FC] font-mono">:emoji_adi:</code> şeklinde kullanabileceğiniz özel emojiler ekleyin.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <input
                        type="text"
                        maxLength={24}
                        value={emojiName}
                        onChange={(e) => {
                          setEmojiName(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_'));
                          if (emojiErrors.name) setEmojiErrors((prev) => ({ ...prev, name: undefined }));
                        }}
                        placeholder="emoji_adi (sadece harf/rakam/_)"
                        aria-invalid={Boolean(emojiErrors.name)}
                        className={`w-full h-9 px-3 rounded-lg bg-white dark:bg-[#121320] border text-xs font-mono outline-none transition-colors ${
                          emojiErrors.name
                            ? 'border-[#EF4444] focus:border-[#EF4444]'
                            : 'border-slate-200 dark:border-[#29293D] focus:border-[#A855F7]'
                        }`}
                      />
                      {emojiErrors.name && (
                        <p role="alert" className="text-xs text-[#EF4444]">
                          {emojiErrors.name}
                        </p>
                      )}
                    </div>
                    <div className="space-y-1">
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/gif,image/webp"
                        onChange={(e) => {
                          setEmojiFile(e.target.files?.[0] || null);
                          if (emojiErrors.file) setEmojiErrors((prev) => ({ ...prev, file: undefined }));
                        }}
                        aria-invalid={Boolean(emojiErrors.file)}
                        className={`w-full text-xs file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-[#7C3AED] hover:file:bg-[#6D28D9] file:text-white file:text-xs rounded-lg p-1 border ${
                          emojiErrors.file ? 'border-[#EF4444]' : 'border-transparent'
                        }`}
                      />
                      {emojiErrors.file && (
                        <p role="alert" className="text-xs text-[#EF4444]">
                          {emojiErrors.file}
                        </p>
                      )}
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={emojiUploading}
                    className="h-9 px-4 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    {emojiUploading ? 'Yükleniyor...' : 'Emoji Yükle'}
                  </button>
                </form>

                {emojis.length === 0 ? (
                  <div className="p-6 rounded-2xl border border-dashed border-slate-200 dark:border-[#29293D] text-center text-xs text-slate-500 dark:text-[#A1A1B5]">
                    Henüz özel emoji eklenmemiş.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {emojis.map((em) => (
                      <div
                        key={em.id}
                        className="p-2.5 rounded-xl border border-slate-200 dark:border-[#29293D] flex items-center justify-between gap-2 bg-white dark:bg-[#181928]"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <img src={resolveMediaUrl(em.url)} alt={em.name} className="w-7 h-7 object-contain shrink-0" />
                          <span className="text-xs font-mono truncate">:{em.name}:</span>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await apiFetch(`/servers/${server.id}/emojis/${em.id}`, { method: 'DELETE' });
                              setEmojis((prev) => prev.filter((x) => x.id !== em.id));
                              showToast(`:${em.name}: emojisi silindi.`, 'info');
                              refreshAndBackup();
                            } catch (err) {
                              showToast(err instanceof ApiError ? err.message : 'Emoji silinemedi.', 'error');
                            }
                          }}
                          className="p-1 text-[#EF4444] hover:bg-[#EF4444]/15 rounded-lg shrink-0 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 7. ÇIKARTMALAR */}
            {tab === 'stickers' && (
              <div className="space-y-5 max-w-2xl">
                <form
                  noValidate
                  onSubmit={handleUploadSticker}
                  className="p-4 rounded-2xl border border-slate-200 dark:border-[#29293D] space-y-3 bg-slate-50 dark:bg-[#181928]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-sm font-semibold">Sunucu Çıkartması Yükle</h4>
                    <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-[#A1A1B5]">
                      {stickers.length} çıkartma
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
                    Sunucunuza özel büyük boyutlu çıkartmalar (PNG, GIF, WEBP) ekleyin ve topluluğunuza özgü ifadeler oluşturun.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2 space-y-1">
                      <label className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">Çıkartma Adı</label>
                      <input
                        type="text"
                        maxLength={32}
                        value={stickerName}
                        onChange={(e) => {
                          setStickerName(e.target.value);
                          if (stickerErrors.name) setStickerErrors((prev) => ({ ...prev, name: undefined }));
                        }}
                        placeholder="ör. Kozmik Selam"
                        aria-invalid={Boolean(stickerErrors.name)}
                        className={`w-full h-9 px-3 rounded-lg bg-white dark:bg-[#121320] border text-xs outline-none transition-colors ${
                          stickerErrors.name
                            ? 'border-[#EF4444] focus:border-[#EF4444]'
                            : 'border-slate-200 dark:border-[#29293D] focus:border-[#A855F7]'
                        }`}
                      />
                      {stickerErrors.name && (
                        <p role="alert" className="text-xs text-[#EF4444]">
                          {stickerErrors.name}
                        </p>
                      )}
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">İlgili Emoji</label>
                      <input
                        type="text"
                        maxLength={12}
                        value={stickerTags}
                        onChange={(e) => setStickerTags(e.target.value)}
                        placeholder="✨"
                        className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#121320] border border-slate-200 dark:border-[#29293D] text-xs text-center outline-none focus:border-[#A855F7]"
                      />
                    </div>
                  </div>
                  <input
                    type="text"
                    maxLength={120}
                    value={stickerDesc}
                    onChange={(e) => setStickerDesc(e.target.value)}
                    placeholder="Kısa açıklama (opsiyonel)"
                    className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#121320] border border-slate-200 dark:border-[#29293D] text-xs outline-none focus:border-[#A855F7]"
                  />
                  <div className="space-y-1">
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/gif,image/webp"
                      onChange={(e) => {
                        setStickerFile(e.target.files?.[0] || null);
                        if (stickerErrors.file) setStickerErrors((prev) => ({ ...prev, file: undefined }));
                      }}
                      aria-invalid={Boolean(stickerErrors.file)}
                      className={`w-full text-xs file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-[#7C3AED] hover:file:bg-[#6D28D9] file:text-white file:text-xs rounded-lg p-1 border ${
                        stickerErrors.file ? 'border-[#EF4444]' : 'border-transparent'
                      }`}
                    />
                    {stickerErrors.file && (
                      <p role="alert" className="text-xs text-[#EF4444]">
                        {stickerErrors.file}
                      </p>
                    )}
                  </div>
                  <button
                    type="submit"
                    disabled={stickerUploading}
                    className="h-9 px-4 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    {stickerUploading ? 'Yükleniyor...' : 'Çıkartma Yükle'}
                  </button>
                </form>

                {stickers.length === 0 ? (
                  <div className="p-6 rounded-2xl border border-dashed border-slate-200 dark:border-[#29293D] text-center text-xs text-slate-500 dark:text-[#A1A1B5]">
                    Henüz sunucu çıkartması yüklenmemiş.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {stickers.map((st) => (
                      <div
                        key={st.id}
                        className="p-3 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#181928] flex flex-col gap-2"
                      >
                        <div className="h-24 rounded-xl bg-slate-100 dark:bg-[#121320] flex items-center justify-center p-2">
                          <img
                            src={resolveMediaUrl(st.url)}
                            alt={st.name}
                            className="max-h-20 max-w-full object-contain"
                          />
                        </div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-bold truncate">
                              {st.tags} {st.name}
                            </p>
                            {st.description && (
                              <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5] truncate">{st.description}</p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await apiFetch(`/servers/${server.id}/stickers/${st.id}`, { method: 'DELETE' });
                                setStickers((prev) => prev.filter((item) => item.id !== st.id));
                                showToast(`"${st.name}" çıkartması silindi.`, 'info');
                                refreshAndBackup();
                              } catch (err) {
                                showToast(err instanceof ApiError ? err.message : 'Silinemedi.', 'error');
                              }
                            }}
                            className="p-1 text-[#EF4444] hover:bg-[#EF4444]/15 rounded-lg shrink-0 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 8. ÜYELER */}
            {tab === 'members' && (
              <div className="space-y-4">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={memberSearch}
                    onChange={(e) => setMemberSearch(e.target.value)}
                    placeholder="Üye adı, kullanıcı adı veya #etiket ara..."
                    className="w-full h-10 pl-9 pr-3 rounded-xl bg-slate-100 dark:bg-[#181928] border border-slate-200 dark:border-[#29293D] text-xs outline-none focus:border-[#A855F7]"
                  />
                </div>

                <div className="space-y-2.5">
                  {members
                    .filter((m) => {
                      const q = memberSearch.toLowerCase();
                      return (
                        m.profile.displayName.toLowerCase().includes(q) ||
                        m.profile.username.toLowerCase().includes(q) ||
                        `#${m.profile.discriminator || ''}`.includes(q) ||
                        (m.nickname || '').toLowerCase().includes(q)
                      );
                    })
                    .map((m) => (
                      <div
                        key={m.userId}
                        className="p-3.5 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#181928] space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-2.5">
                            <UserAvatar src={m.profile.avatarUrl} name={m.profile.displayName} status={m.profile.status} size="sm" />
                            <div>
                              <p className="text-sm font-semibold">
                                {m.nickname || m.profile.displayName}
                                {m.nickname && (
                                  <span className="ml-1.5 text-[11px] font-normal text-slate-500 dark:text-[#A1A1B5]">
                                    ({m.profile.displayName})
                                  </span>
                                )}
                                {m.userId === server.ownerId && (
                                  <span className="ml-1.5 text-[11px] text-[#F59E0B]">· Sahip</span>
                                )}
                                {m.mutedUntil && (
                                  <span className="ml-1.5 text-[11px] text-[#EF4444]">· Susturuldu</span>
                                )}
                              </p>
                              <p className="text-xs font-mono text-slate-500 dark:text-[#A1A1B5]">
                                {m.profile.username}
                                <span className="text-[#C084FC]">#{m.profile.discriminator || '0000'}</span>
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 flex-wrap">
                            {(canManageMembers || m.userId === me?.userId) && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (editingNickUserId === m.userId) {
                                    setEditingNickUserId(null);
                                  } else {
                                    setEditingNickUserId(m.userId);
                                    setNickDraft(m.nickname || '');
                                  }
                                }}
                                className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-[#121320] border border-slate-200 dark:border-[#29293D] text-xs font-medium inline-flex items-center gap-1 hover:bg-slate-200 dark:hover:bg-[#222238] transition-colors"
                              >
                                <Edit3 className="w-3 h-3" />
                                Takma Ad
                              </button>
                            )}

                            {(canMuteMembers || canKickMembers || canManageServer) && (
                              <button
                                type="button"
                                onClick={() => void handleOpenMemberWarnings(m)}
                                className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-[#121320] border border-slate-200 dark:border-[#29293D] text-xs font-medium hover:border-[#A855F7] transition-colors"
                              >
                                Uyarılar
                              </button>
                            )}

                            {canModerateMember(m) && (
                              <>
                                {canMuteMembers &&
                                  (m.mutedUntil ? (
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        try {
                                          await apiFetch(`/servers/${server.id}/members/${m.userId}/timeout`, {
                                            method: 'POST',
                                            body: JSON.stringify({ minutes: 0 }),
                                          });
                                          showToast(`${m.profile.displayName} susturması kaldırıldı.`, 'success');
                                          refreshAndBackup();
                                        } catch (err) {
                                          showToast(err instanceof ApiError ? err.message : 'Susturma kaldırılamadı.', 'error');
                                        }
                                      }}
                                      className="px-2.5 py-1 rounded-lg bg-[#22C55E]/15 text-[#22C55E] text-xs font-medium hover:bg-[#22C55E]/25 transition-colors"
                                    >
                                      Susturmayı Kaldır
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setPendingMemberAction({
                                          type: 'timeout',
                                          member: m,
                                          reason: '',
                                          minutes: 10,
                                          scope: 'all',
                                        })
                                      }
                                      className="px-2.5 py-1 rounded-lg bg-[#F59E0B]/15 text-[#F59E0B] text-xs font-medium hover:bg-[#F59E0B]/25 transition-colors"
                                    >
                                      Sustur
                                    </button>
                                  ))}
                                {(canMuteMembers || canKickMembers) && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPendingMemberAction({
                                        type: 'warn',
                                        member: m,
                                        reason: '',
                                        minutes: 0,
                                        scope: 'all',
                                      })
                                    }
                                    className="px-2.5 py-1 rounded-lg bg-[#A855F7]/15 text-[#C084FC] text-xs font-medium hover:bg-[#A855F7]/25 transition-colors"
                                  >
                                    Uyar
                                  </button>
                                )}
                                {canKickMembers && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPendingMemberAction({
                                        type: 'kick',
                                        member: m,
                                        reason: '',
                                        minutes: 0,
                                        scope: 'all',
                                      })
                                    }
                                    className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-[#121320] border border-slate-200 dark:border-[#29293D] text-xs font-medium hover:bg-slate-300 dark:hover:bg-[#222238] transition-colors"
                                  >
                                    Çıkar
                                  </button>
                                )}
                                {canBanMembers && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPendingMemberAction({
                                        type: 'ban',
                                        member: m,
                                        reason: '',
                                        minutes: 0,
                                        scope: 'all',
                                      })
                                    }
                                    className="px-2.5 py-1 rounded-lg bg-[#EF4444]/15 text-[#EF4444] text-xs font-medium hover:bg-[#EF4444]/25 transition-colors"
                                  >
                                    Yasakla
                                  </button>
                                )}
                                {isOwner && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPendingMemberAction({
                                        type: 'transfer',
                                        member: m,
                                        reason: '',
                                        minutes: 0,
                                        scope: 'all',
                                      })
                                    }
                                    className="px-2.5 py-1 rounded-lg border border-[#F59E0B]/35 text-[#F59E0B] text-xs hover:bg-[#F59E0B]/10 transition-colors"
                                  >
                                    Sahipliği Devret
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </div>

                        {editingNickUserId === m.userId && (
                          <div className="flex items-center gap-2 pt-1">
                            <input
                              type="text"
                              maxLength={36}
                              value={nickDraft}
                              onChange={(e) => setNickDraft(e.target.value)}
                              placeholder="Sunucu içi takma ad (boş bırakılırsa sıfırlanır)"
                              className="flex-1 h-8 px-2.5 rounded-lg bg-slate-100 dark:bg-[#121320] border border-slate-200 dark:border-[#29293D] text-xs outline-none focus:border-[#A855F7]"
                            />
                            <button
                              type="button"
                              onClick={() => void handleSaveNickname(m.userId)}
                              className="h-8 px-3 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold transition-colors"
                            >
                              Kaydet
                            </button>
                          </div>
                        )}

                        {canManageMembers && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {roles
                              .filter((r) => !r.isDefault)
                              .map((r) => {
                                const has = m.roleIds.includes(r.id);
                                return (
                                  <button
                                    key={r.id}
                                    type="button"
                                    onClick={async () => {
                                      const next = has
                                        ? m.roleIds.filter((id) => id !== r.id)
                                        : [...m.roleIds, r.id];
                                      try {
                                        await apiFetch(`/servers/${server.id}/members/${m.userId}/roles`, {
                                          method: 'PUT',
                                          body: JSON.stringify({ roleIds: next }),
                                        });
                                        refreshAndBackup();
                                      } catch (err) {
                                        showToast(err instanceof ApiError ? err.message : 'Rol atanamadı.', 'error');
                                      }
                                    }}
                                    className={`px-2 py-0.5 rounded-lg text-[11px] font-medium border transition-colors ${
                                      has
                                        ? 'border-[#A855F7] bg-[#7C3AED]/20 text-[#C084FC]'
                                        : 'border-slate-300 dark:border-[#29293D] text-slate-500 dark:text-[#A1A1B5]'
                                    }`}
                                  >
                                    {has ? '✓ ' : '+ '}
                                    {r.name}
                                  </button>
                                );
                              })}
                          </div>
                        )}
                      </div>
                    ))}
                </div>
              </div>
            )}

            {/* 9. ROLLER */}
            {tab === 'roles' && (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                <div className="md:col-span-4 space-y-2">
                  <button
                    type="button"
                    onClick={() => void handleCreateRole()}
                    className="w-full h-9 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Yeni Rol
                  </button>
                  <div className="space-y-1">
                    {roles.map((r) => (
                      <div
                        key={r.id}
                        className={`w-full px-2.5 py-2 rounded-xl text-left text-xs font-medium flex items-center gap-2 transition-colors ${
                          selectedRoleId === r.id
                            ? 'bg-[#7C3AED]/20 border border-[#A855F7]/40 text-slate-900 dark:text-[#F8FAFC]'
                            : 'hover:bg-slate-100 dark:hover:bg-[#181928]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedRoleId(r.id);
                            setRoleNameError(null);
                          }}
                          className="flex-1 min-w-0 flex items-center gap-2 text-left"
                        >
                          <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: r.color }} />
                          {r.icon && <span className="shrink-0 text-xs">{r.icon}</span>}
                          <span className="truncate flex-1">{r.name}</span>
                          {typeof r.memberCount === 'number' && !r.isDefault && (
                            <span className="font-mono text-[10px] tabular-nums text-slate-500 dark:text-[#A1A1B5] shrink-0">
                              {r.memberCount}
                            </span>
                          )}
                        </button>
                        {!r.isDefault && (
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              title="Rolü yukarı taşı"
                              onClick={() => void handleMoveRolePosition(r, 'up')}
                              className="p-1 rounded hover:bg-slate-200 dark:hover:bg-[#222238] text-slate-400 hover:text-white"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              title="Rolü aşağı taşı"
                              onClick={() => void handleMoveRolePosition(r, 'down')}
                              className="p-1 rounded hover:bg-slate-200 dark:hover:bg-[#222238] text-slate-400 hover:text-white"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {selectedRole && (
                  <div className="md:col-span-8 space-y-4 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#181928] p-4">
                    <div className="space-y-2.5">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <input
                          type="text"
                          value={roleName}
                          disabled={selectedRole.isDefault}
                          onChange={(e) => {
                            setRoleName(e.target.value);
                            if (roleNameError) setRoleNameError(null);
                          }}
                          aria-invalid={Boolean(roleNameError)}
                          className={`flex-1 min-w-[140px] h-9 px-3 rounded-lg bg-slate-100 dark:bg-[#121320] border text-sm outline-none transition-colors disabled:opacity-60 ${
                            roleNameError
                              ? 'border-[#EF4444] focus:border-[#EF4444]'
                              : 'border-slate-200 dark:border-[#29293D] focus:border-[#A855F7]'
                          }`}
                        />
                        <SingleColorPickerButton
                          compact
                          align="right"
                          label="Rol Rengi"
                          value={roleColor}
                          onChange={setRoleColor}
                        />
                        <button
                          type="button"
                          onClick={() => void handleToggleRolePreview(selectedRole.id)}
                          className="h-9 px-3 rounded-lg border border-slate-200 dark:border-[#29293D] bg-slate-100 dark:bg-[#121320] hover:border-[#A855F7] text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5 text-[#C084FC]" />
                          Kanal Önizlemesi
                        </button>
                      </div>
                      {roleNameError && (
                        <p role="alert" className="text-xs text-[#EF4444]">
                          {roleNameError}
                        </p>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                        <div className="space-y-1">
                          <span className="text-[11px] font-medium text-slate-500 dark:text-[#A1A1B5]">Rol Simgesi</span>
                          <div className="flex items-center gap-1 flex-wrap">
                            {['', '🚀', '🛡️', '👑', '⚡', '💎', '⭐', '🎮', '🔥'].map((ic) => (
                              <button
                                key={ic || 'none'}
                                type="button"
                                onClick={() => setRoleIcon(ic)}
                                className={`h-7 px-2 rounded-lg text-xs border transition-colors ${
                                  roleIcon === ic
                                    ? 'border-[#A855F7] bg-[#7C3AED]/20 text-white'
                                    : 'border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#121320] text-slate-500'
                                }`}
                              >
                                {ic || 'Yok'}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div className="space-y-1">
                          <span className="text-[11px] font-medium text-slate-500 dark:text-[#A1A1B5]">Kısa Açıklama</span>
                          <input
                            type="text"
                            maxLength={140}
                            value={roleDescription}
                            onChange={(e) => setRoleDescription(e.target.value)}
                            placeholder="Bu rolün amacı veya sorumluluğu..."
                            className="w-full h-8 px-2.5 rounded-lg bg-slate-100 dark:bg-[#121320] border border-slate-200 dark:border-[#29293D] text-xs outline-none focus:border-[#A855F7]"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                        <label
                          className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#121320] text-xs ${
                            selectedRole.isDefault ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
                          }`}
                        >
                          <span>Üye listesinde ayrı başlıkta göster</span>
                          <input
                            type="checkbox"
                            disabled={selectedRole.isDefault}
                            checked={roleHoist}
                            onChange={(e) => setRoleHoist(e.target.checked)}
                          />
                        </label>
                        <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#121320] text-xs cursor-pointer">
                          <span>@Rol olarak etiketlenebilir yap</span>
                          <input
                            type="checkbox"
                            checked={roleMentionable}
                            onChange={(e) => setRoleMentionable(e.target.checked)}
                          />
                        </label>
                      </div>
                    </div>

                    {rolePreviewOpen && (
                      <div className="p-3 rounded-xl border border-[#A855F7]/30 bg-[#7C3AED]/10 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-[#C084FC]">
                            {selectedRole.name} · Kanal Erişim Önizlemesi
                          </span>
                          <button
                            type="button"
                            onClick={() => setRolePreviewOpen(false)}
                            className="text-[11px] text-slate-400 hover:text-white"
                          >
                            Kapat
                          </button>
                        </div>
                        {rolePreviewLoading ? (
                          <p className="text-[11px] text-[#A1A1B5]">Kanallar kontrol ediliyor...</p>
                        ) : rolePreviewChannels.length === 0 ? (
                          <p className="text-[11px] text-[#A1A1B5]">Kanal bulunamadı.</p>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto pr-1">
                            {rolePreviewChannels.map((ch) => (
                              <div
                                key={ch.channelId}
                                className="px-2.5 py-1.5 rounded-lg bg-[#121320] border border-[#29293D] flex items-center justify-between gap-2 text-[11px]"
                              >
                                <span className="truncate font-medium">
                                  #{ch.name}
                                  {ch.isPrivate && ' 🔒'}
                                </span>
                                <span className="flex items-center gap-1 shrink-0 font-mono text-[10px]">
                                  <span className={ch.canView ? 'text-emerald-400' : 'text-rose-400'}>
                                    {ch.canView ? 'Gör' : 'Gizli'}
                                  </span>
                                  {ch.type !== 'voice' && (
                                    <span className={ch.canSend ? 'text-sky-400' : 'text-slate-500'}>
                                      · {ch.canSend ? 'Yaz' : 'Salt'}
                                    </span>
                                  )}
                                  {ch.type === 'voice' && (
                                    <span className={ch.canConnect ? 'text-fuchsia-400' : 'text-slate-500'}>
                                      · {ch.canConnect ? 'Ses' : 'Kilit'}
                                    </span>
                                  )}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-[#A1A1B5] mr-1">
                        Hızlı Şablonlar:
                      </span>
                      <button
                        type="button"
                        onClick={() => setRolePerms([...DEFAULT_ADMIN_PERMISSIONS])}
                        className="px-2.5 py-1 rounded-lg bg-[#7C3AED]/15 text-[#C084FC] hover:bg-[#7C3AED]/25 text-[11px] font-medium transition-colors"
                      >
                        Yönetici (Tümü)
                      </button>
                      <button
                        type="button"
                        onClick={() => setRolePerms([...DEFAULT_MODERATOR_PERMISSIONS])}
                        className="px-2.5 py-1 rounded-lg bg-[#22C55E]/15 text-[#22C55E] hover:bg-[#22C55E]/25 text-[11px] font-medium transition-colors"
                      >
                        Moderatör
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRoleColor('#EC4899');
                          setRoleIcon('🛡️');
                          setRoleHoist(true);
                          setRoleMentionable(true);
                          setRolePerms(Array.from(new Set([...DEFAULT_MEMBER_PERMISSIONS, 'ATTACH_FILES', 'CREATE_INVITES'])));
                        }}
                        className="px-2.5 py-1 rounded-lg bg-fuchsia-500/15 text-fuchsia-300 hover:bg-fuchsia-500/25 text-[11px] font-medium transition-colors"
                      >
                        Koruyucu VIP
                      </button>
                      <button
                        type="button"
                        onClick={() => setRolePerms([...DEFAULT_MEMBER_PERMISSIONS])}
                        className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-[#121320] border border-slate-200 dark:border-[#29293D] text-slate-600 dark:text-[#A1A1B5] text-[11px] font-medium transition-colors"
                      >
                        Standart Üye
                      </button>
                    </div>

                    <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                      {ALL_PERMISSIONS.map((perm) => {
                        const checked = rolePerms.includes(perm);
                        const meta = PERMISSION_LABELS[perm];
                        return (
                          <label
                            key={perm}
                            className="flex items-start justify-between gap-3 p-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-[#222238]/60 cursor-pointer transition-colors"
                          >
                            <div>
                              <p className="text-xs font-semibold">{meta.label}</p>
                              <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">{meta.description}</p>
                            </div>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setRolePerms((prev) =>
                                  checked ? prev.filter((p) => p !== perm) : [...prev, perm]
                                )
                              }
                            />
                          </label>
                        );
                      })}
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-[#29293D]">
                      {!selectedRole.isDefault && !selectedRole.isBoosterRole && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await apiFetch(`/roles/${selectedRole.id}`, { method: 'DELETE' });
                              refreshAndBackup();
                            } catch (err) {
                              showToast(err instanceof ApiError ? err.message : 'Silinemedi.', 'error');
                            }
                          }}
                          className="text-xs text-[#EF4444] hover:underline"
                        >
                          Rolü Sil
                        </button>
                      )}
                      {selectedRole.isBoosterRole && (
                        <span className="text-[11px] text-fuchsia-400 font-medium">
                          Otomatik Yörünge Koruyucusu Rolü
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleSaveRole()}
                        className="ml-auto h-9 px-4 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold transition-colors"
                      >
                        Rolü Kaydet
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 10. DAVETLER */}
            {tab === 'invites' && (
              <div className="space-y-5 max-w-2xl">
                {invitesPaused && (
                  <div className="p-3.5 rounded-2xl border border-[#F59E0B]/40 bg-[#F59E0B]/10 flex items-center justify-between gap-3 flex-wrap text-xs">
                    <span className="text-[#F59E0B] font-medium">
                      Bu sunucuda davet bağlantıları Güvenlik ayarlarından geçici olarak duraklatıldı.
                    </span>
                    {canManageServer && (
                      <button
                        type="button"
                        onClick={() => selectTab('security')}
                        className="h-8 px-3 rounded-lg bg-[#F59E0B] text-black font-semibold shrink-0"
                      >
                        Güvenliğe Git
                      </button>
                    )}
                  </div>
                )}

                <form
                  onSubmit={handleCreateInvite}
                  className="rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#181928] p-4 space-y-3"
                >
                  <h4 className="text-sm font-semibold flex items-center gap-2">
                    <Link2 className="w-4 h-4 text-[#A855F7]" />
                    Yeni Davet Bağlantısı Oluştur
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs text-slate-500 dark:text-[#A1A1B5]">Süre (saat, boş = süresiz)</label>
                      <input
                        type="number"
                        min={1}
                        value={inviteExpiryHours}
                        onChange={(e) => setInviteExpiryHours(e.target.value)}
                        className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#121320] border border-slate-200 dark:border-[#29293D] text-xs font-mono tabular-nums outline-none focus:border-[#A855F7]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-slate-500 dark:text-[#A1A1B5]">Kullanım Limiti (boş = sınırsız)</label>
                      <input
                        type="number"
                        min={1}
                        value={inviteMaxUses}
                        onChange={(e) => setInviteMaxUses(e.target.value)}
                        placeholder="Sınırsız"
                        className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#121320] border border-slate-200 dark:border-[#29293D] text-xs font-mono tabular-nums outline-none focus:border-[#A855F7]"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="h-9 px-4 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold transition-colors"
                  >
                    Davet Oluştur
                  </button>
                </form>

                <div className="space-y-2">
                  {invites.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-[#A1A1B5] text-center py-4">
                      Aktif davet bağlantısı bulunmuyor.
                    </p>
                  ) : (
                    invites.map((inv) => (
                      <div
                        key={inv.code}
                        className="flex items-center justify-between p-3.5 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#181928] text-xs gap-2"
                      >
                        <div className="min-w-0">
                          <p className="font-mono font-semibold text-[#C084FC] truncate">
                            {formatOrbitInviteDisplay(inv.code)}
                          </p>
                          <p className="text-slate-500 dark:text-[#A1A1B5] mt-0.5 tabular-nums">
                            Kullanım: {inv.uses}
                            {inv.maxUses ? `/${inv.maxUses}` : ''} · Oluşturan: {inv.creatorName || 'Üye'}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => void copyInviteUrl(inv.code)}
                            className="h-8 px-3 rounded-lg bg-slate-100 dark:bg-[#121320] border border-slate-200 dark:border-[#29293D] hover:bg-slate-200 dark:hover:bg-[#222238] flex items-center gap-1 transition-colors"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            Kopyala
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await apiFetch(`/invites/${inv.code}`, { method: 'DELETE' });
                                setInvites((prev) => prev.filter((i) => i.code !== inv.code));
                                showToast('Davet bağlantısı silindi.', 'info');
                              } catch (err) {
                                showToast(err instanceof ApiError ? err.message : 'Davet silinemedi.', 'error');
                              }
                            }}
                            className="p-1.5 text-[#EF4444] hover:bg-[#EF4444]/15 rounded-lg transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* 11. MODERASYON */}
            {tab === 'moderation' && (
              <form onSubmit={handleSaveModerationSettings} className="space-y-5 max-w-2xl">
                {pendingReportsCount > 0 && (
                  <div className="p-3.5 rounded-2xl border border-[#F59E0B]/35 bg-[#F59E0B]/10 flex items-center justify-between gap-3 flex-wrap text-xs">
                    <div>
                      <p className="font-bold text-[#F59E0B] tabular-nums">
                        İnceleme Bekleyen {pendingReportsCount} Şikâyet Var
                      </p>
                      <p className="text-slate-600 dark:text-[#A1A1B5]">
                        Denetim Kaydı & Şikâyetler bölümünden bildirilen mesaj veya kullanıcıları inceleyebilirsiniz.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => selectTab('logs')}
                      className="h-8 px-3 rounded-lg bg-[#F59E0B] text-black font-semibold shrink-0"
                    >
                      Şikâyetleri Aç
                    </button>
                  </div>
                )}

                <div className="p-4 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#181928] space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-slate-500 dark:text-[#A1A1B5]">
                        Sunucu Moderasyon Düzeyi
                      </label>
                      <select
                        value={moderationLevel}
                        onChange={(e) => setModerationLevel(e.target.value as 'low' | 'medium' | 'high')}
                        className="w-full h-10 px-3 rounded-xl bg-white dark:bg-[#121320] border border-slate-200 dark:border-[#29293D] text-sm outline-none"
                      >
                        <option value="low">Düşük (Temel koruma)</option>
                        <option value="medium">Orta (Spam & tekrar engeli)</option>
                        <option value="high">Yüksek (Bağlantı kısıtlamalı)</option>
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-slate-500 dark:text-[#A1A1B5]">
                        Genel Yavaş Mod (saniye)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={21600}
                        value={slowmodeSeconds}
                        onChange={(e) => setSlowmodeSeconds(Number(e.target.value))}
                        className="w-full h-10 px-3 rounded-xl bg-white dark:bg-[#121320] border border-slate-200 dark:border-[#29293D] text-sm font-mono tabular-nums outline-none focus:border-[#A855F7]"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-500 dark:text-[#A1A1B5]">
                      Yasaklı Kelimeler (virgülle ayırın)
                    </label>
                    <textarea
                      rows={2}
                      value={blockedWords}
                      onChange={(e) => setBlockedWords(e.target.value)}
                      placeholder="kelime1, kelime2, reklam..."
                      className="w-full p-3 rounded-xl bg-white dark:bg-[#121320] border border-slate-200 dark:border-[#29293D] text-sm outline-none focus:border-[#A855F7]"
                    />
                  </div>

                  <label className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#121320] cursor-pointer">
                    <div>
                      <p className="text-sm font-medium">Harici Bağlantı Paylaşımını Engelle</p>
                      <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
                        Yetkisiz üyelerin kanallara URL göndermesini otomatik engeller.
                      </p>
                    </div>
                    <input type="checkbox" checked={blockLinks} onChange={(e) => setBlockLinks(e.target.checked)} />
                  </label>
                </div>

                <button
                  type="submit"
                  className="h-10 px-5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-sm font-semibold transition-colors"
                >
                  Moderasyon Ayarlarını Kaydet
                </button>
              </form>
            )}

            {/* 12. AUTOMOD */}
            {tab === 'automod' && (
              <form onSubmit={handleSaveAutoMod} className="space-y-5 max-w-2xl">
                {onOpenBotPanel && (
                  <div className="rounded-2xl border border-[#A855F7]/30 bg-[#7C3AED]/10 p-3.5 flex items-center justify-between gap-3 flex-wrap">
                    <div className="text-xs">
                      <p className="font-semibold text-[#C084FC]">Gelişmiş Orbit Bot Otomasyonu</p>
                      <p className="text-slate-600 dark:text-[#A1A1B5]">
                        Komut izinleri, uyarı eşikleri ve otomatik rol kurallarını Orbit Bot Paneli üzerinden yönetebilirsiniz.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenBotPanel();
                      }}
                      className="h-8 px-3 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors"
                    >
                      <Sliders className="w-3.5 h-3.5" />
                      Bot Panelini Aç
                    </button>
                  </div>
                )}

                <label className="flex items-center justify-between p-4 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#181928] cursor-pointer">
                  <div>
                    <p className="text-sm font-semibold">AutoMod Motorunu Etkinleştir</p>
                    <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
                      Yasaklı kelime, davet bağlantısı, aşırı etiketleme ve spam mesajlarını otomatik engeller.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={automod.enabled}
                    onChange={(e) => setAutomod({ ...automod, enabled: e.target.checked })}
                  />
                </label>

                <div className="space-y-3 p-4 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#181928]">
                  <label className="flex items-center justify-between text-xs font-medium cursor-pointer">
                    <span>Yasaklı Kelime Filtresi</span>
                    <input
                      type="checkbox"
                      checked={automod.blockBadWords}
                      onChange={(e) => setAutomod({ ...automod, blockBadWords: e.target.checked })}
                    />
                  </label>
                  <input
                    type="text"
                    value={automod.badWords}
                    onChange={(e) => setAutomod({ ...automod, badWords: e.target.value })}
                    placeholder="yasak1, yasak2, reklam..."
                    className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#121320] border border-slate-200 dark:border-[#29293D] text-xs outline-none focus:border-[#A855F7]"
                  />

                  <label className="flex items-center justify-between text-xs font-medium cursor-pointer">
                    <span>Harici Sunucu Davet Linklerini Engelle (orbitchat.ai.studio / invite)</span>
                    <input
                      type="checkbox"
                      checked={automod.blockInvites}
                      onChange={(e) => setAutomod({ ...automod, blockInvites: e.target.checked })}
                    />
                  </label>

                  <label className="flex items-center justify-between text-xs font-medium cursor-pointer">
                    <span>Anti-Spam (10 sn içinde 5+ mesaj engeli ve otomatik susturma)</span>
                    <input
                      type="checkbox"
                      checked={automod.antiSpam}
                      onChange={(e) => setAutomod({ ...automod, antiSpam: e.target.checked })}
                    />
                  </label>

                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div className="space-y-1">
                      <label className="text-xs text-slate-500 dark:text-[#A1A1B5]">Maks. @Etiket Limiti (0 = sınırsız)</label>
                      <input
                        type="number"
                        min={0}
                        max={20}
                        value={automod.maxMentions}
                        onChange={(e) => setAutomod({ ...automod, maxMentions: Number(e.target.value) })}
                        className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#121320] border border-slate-200 dark:border-[#29293D] text-xs font-mono tabular-nums outline-none focus:border-[#A855F7]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-slate-500 dark:text-[#A1A1B5]">Spam Susturma Süresi (dk)</label>
                      <input
                        type="number"
                        min={0}
                        max={1440}
                        value={automod.timeoutMinutes}
                        onChange={(e) => setAutomod({ ...automod, timeoutMinutes: Number(e.target.value) })}
                        className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#121320] border border-slate-200 dark:border-[#29293D] text-xs font-mono tabular-nums outline-none focus:border-[#A855F7]"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-3 p-4 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#181928]">
                  <label className="flex items-center justify-between text-sm font-semibold cursor-pointer">
                    <span>Otomatik Hoş Geldin Mesajı</span>
                    <input
                      type="checkbox"
                      checked={automod.welcomeEnabled}
                      onChange={(e) => setAutomod({ ...automod, welcomeEnabled: e.target.checked })}
                    />
                  </label>
                  <select
                    value={automod.welcomeChannelId || ''}
                    onChange={(e) => setAutomod({ ...automod, welcomeChannelId: e.target.value || null })}
                    className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#121320] border border-slate-200 dark:border-[#29293D] text-xs outline-none"
                  >
                    <option value="">Varsayılan ilk metin kanalı</option>
                    {textChannels.map((ch) => (
                      <option key={ch.id} value={ch.id}>
                        #{ch.name}
                      </option>
                    ))}
                  </select>
                  <textarea
                    rows={2}
                    value={automod.welcomeMessage}
                    onChange={(e) => setAutomod({ ...automod, welcomeMessage: e.target.value })}
                    placeholder="Hoş geldin {user}! {server} topluluğuna katıldın."
                    className="w-full p-2.5 rounded-lg bg-white dark:bg-[#121320] border border-slate-200 dark:border-[#29293D] text-xs outline-none focus:border-[#A855F7]"
                  />
                  <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">
                    Değişkenler: <code className="font-mono text-[#C084FC]">{'{user}'}</code>,{' '}
                    <code className="font-mono text-[#C084FC]">{'{displayName}'}</code>,{' '}
                    <code className="font-mono text-[#C084FC]">{'{server}'}</code>
                  </p>
                </div>

                <button
                  type="submit"
                  className="h-10 px-5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold transition-colors"
                >
                  AutoMod & Hoş Geldin Ayarlarını Kaydet
                </button>
              </form>
            )}

            {/* 13. DENETİM KAYDI */}
            {tab === 'logs' && (
              <div className="space-y-6 max-w-3xl">
                {canSeeLogs && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <h4 className="text-sm font-semibold tabular-nums">Denetim Kaydı ({filteredLogs.length})</h4>
                      <div className="flex items-center gap-2 flex-wrap">
                        <input
                          type="text"
                          value={logSearch}
                          onChange={(e) => setLogSearch(e.target.value)}
                          placeholder="İşlem, yetkili veya detay ara..."
                          className="h-8 px-3 rounded-lg bg-slate-100 dark:bg-[#181928] border border-slate-200 dark:border-[#29293D] text-xs outline-none focus:border-[#A855F7]"
                        />
                        <select
                          value={logOutcomeFilter}
                          onChange={(e) => setLogOutcomeFilter(e.target.value as 'all' | 'success' | 'failure')}
                          className="h-8 px-2.5 rounded-lg bg-slate-100 dark:bg-[#181928] border border-slate-200 dark:border-[#29293D] text-xs outline-none"
                        >
                          <option value="all">Tüm Sonuçlar</option>
                          <option value="success">Başarılı</option>
                          <option value="failure">Engellendi</option>
                        </select>
                      </div>
                    </div>
                    {filteredLogs.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">Kayıt bulunamadı.</p>
                    ) : (
                      <div className="space-y-2">
                        {filteredLogs.map((l) => {
                          const channelObj = l.channelId ? channels.find((c) => c.id === l.channelId) : null;
                          const isFailure = l.outcome === 'failure';
                          return (
                            <div
                              key={l.id}
                              className={`p-3 rounded-2xl border text-xs flex justify-between gap-2 ${
                                isFailure
                                  ? 'border-[#EF4444]/30 bg-[#EF4444]/5'
                                  : 'border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#181928]'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-semibold">{l.actorName}</span>
                                  <span className="text-slate-400">·</span>
                                  <span className="font-mono text-[#C084FC]">{l.action}</span>
                                  {l.targetName && <span>→ {l.targetName}</span>}
                                  {channelObj && (
                                    <span className="text-[11px] font-mono text-slate-500 dark:text-[#A1A1B5]">
                                      · #{channelObj.name}
                                    </span>
                                  )}
                                  <span
                                    className={`text-[11px] font-semibold ${
                                      isFailure ? 'text-[#EF4444]' : 'text-[#22C55E]'
                                    }`}
                                  >
                                    · {isFailure ? 'Engellendi' : 'Başarılı'}
                                  </span>
                                </div>
                                {l.details && <p className="text-slate-500 dark:text-[#A1A1B5] mt-0.5 break-words">{l.details}</p>}
                              </div>
                              <span className="font-mono text-[11px] text-slate-500 dark:text-[#A1A1B5] shrink-0 tabular-nums">
                                {new Date(l.createdAt.replace(' ', 'T') + 'Z').toLocaleString('tr-TR')}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {canSeeReports && (
                  <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-[#242538]">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <h4 className="text-sm font-semibold tabular-nums">Şikâyetler ({reports.length})</h4>
                      <span className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">
                        Bildirici kimliği yalnızca yöneticilere görünür.
                      </span>
                    </div>
                    {reports.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">Henüz şikâyet kaydı yok.</p>
                    ) : (
                      reports.map((r) => {
                        const match = /^\[([^\]]+)\]\s*(.*)$/s.exec(r.reason || '');
                        const category = match ? match[1] : null;
                        const detail = match ? match[2] : r.reason;
                        const targetLabel =
                          r.target_type === 'message'
                            ? 'Mesaj'
                            : r.target_type === 'user'
                            ? 'Kullanıcı'
                            : r.target_type;
                        const st = r.status || 'pending';
                        return (
                          <div
                            key={r.id}
                            className="p-3 rounded-2xl border border-[#F59E0B]/25 bg-[#F59E0B]/10 text-xs flex items-start justify-between gap-3 flex-wrap"
                          >
                            <div className="space-y-0.5 min-w-0 flex-1">
                              <p className="font-semibold text-slate-900 dark:text-[#F8FAFC] flex items-center gap-1.5 flex-wrap">
                                <span>{r.reporter_id === null ? 'Gizli Bildirici' : r.reporter_name}</span>
                                <span className="font-normal text-slate-500 dark:text-[#A1A1B5]">
                                  · {targetLabel}
                                  {category ? ` · ${category}` : ''}
                                </span>
                              </p>
                              {detail && <p className="text-slate-700 dark:text-[#E2E8F0] break-words">{detail}</p>}
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <select
                                value={st}
                                onChange={async (e) => {
                                  const nextStatus = e.target.value as 'pending' | 'reviewed' | 'resolved' | 'dismissed';
                                  try {
                                    await apiFetch(`/servers/${server.id}/reports/${r.id}`, {
                                      method: 'PATCH',
                                      body: JSON.stringify({ status: nextStatus }),
                                    });
                                    setReports((prev) =>
                                      prev.map((item) => (item.id === r.id ? { ...item, status: nextStatus } : item))
                                    );
                                    showToast('Şikâyet durumu güncellendi.', 'success');
                                  } catch (err) {
                                    showToast(err instanceof ApiError ? err.message : 'Durum güncellenemedi.', 'error');
                                  }
                                }}
                                className="h-7 px-2 rounded-lg bg-white dark:bg-[#121320] border border-slate-300 dark:border-[#29293D] text-[11px] font-medium outline-none"
                              >
                                <option value="pending">Beklemede</option>
                                <option value="reviewed">İncelendi</option>
                                <option value="resolved">Çözüldü</option>
                                <option value="dismissed">Reddedildi</option>
                              </select>
                              {r.created_at && (
                                <span className="font-mono text-[11px] text-slate-500 dark:text-[#A1A1B5] tabular-nums">
                                  {new Date(r.created_at.replace(' ', 'T') + 'Z').toLocaleString('tr-TR')}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            )}

            {/* 14. YASAKLAR */}
            {tab === 'bans' && (
              <div className="space-y-5 max-w-2xl">
                {canBanMembers && bannableMembers.length > 0 && (
                  <form
                    onSubmit={handleQuickBan}
                    className="p-4 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#181928] space-y-3"
                  >
                    <h4 className="text-sm font-semibold flex items-center gap-2">
                      <Gavel className="w-4 h-4 text-[#EF4444]" />
                      Üyeyi Sunucudan Yasakla
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <select
                        value={quickBanTargetId}
                        onChange={(e) => setQuickBanTargetId(e.target.value)}
                        className="h-9 px-3 rounded-lg bg-white dark:bg-[#121320] border border-slate-200 dark:border-[#29293D] text-xs outline-none"
                      >
                        <option value="">Üye seçin...</option>
                        {bannableMembers.map((m) => (
                          <option key={m.userId} value={m.userId}>
                            {m.nickname || m.profile.displayName} (@{m.profile.username})
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        maxLength={200}
                        value={quickBanReason}
                        onChange={(e) => setQuickBanReason(e.target.value)}
                        placeholder="Yasaklama nedeni (opsiyonel)"
                        className="h-9 px-3 rounded-lg bg-white dark:bg-[#121320] border border-slate-200 dark:border-[#29293D] text-xs outline-none focus:border-[#A855F7]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={!quickBanTargetId || quickBanBusy}
                      className="h-9 px-4 rounded-xl bg-[#EF4444] hover:bg-[#DC2626] text-white text-xs font-semibold disabled:opacity-40 transition-colors"
                    >
                      {quickBanBusy ? 'Yasaklanıyor...' : 'Sunucudan Yasakla'}
                    </button>
                  </form>
                )}

                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <h4 className="text-sm font-semibold tabular-nums">Yasaklı Kullanıcılar ({bans.length})</h4>
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={banSearch}
                        onChange={(e) => setBanSearch(e.target.value)}
                        placeholder="Yasaklılarda ara..."
                        className="h-8 pl-8 pr-2.5 rounded-lg bg-slate-100 dark:bg-[#181928] border border-slate-200 dark:border-[#29293D] text-xs outline-none focus:border-[#A855F7]"
                      />
                    </div>
                  </div>

                  {filteredBans.length === 0 ? (
                    <div className="p-6 rounded-2xl border border-dashed border-slate-200 dark:border-[#29293D] text-center text-xs text-slate-500 dark:text-[#A1A1B5]">
                      {bans.length === 0
                        ? 'Bu sunucuda yasaklı kullanıcı bulunmuyor.'
                        : 'Aramanızla eşleşen yasak kaydı bulunamadı.'}
                    </div>
                  ) : (
                    filteredBans.map((b) => (
                      <div
                        key={b.userId}
                        className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#EF4444]/10 border border-[#EF4444]/25 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 dark:text-[#F8FAFC] truncate">
                            {b.profile?.displayName || b.userId}
                            {b.profile?.username && (
                              <span className="ml-1.5 font-mono font-normal text-slate-500 dark:text-[#A1A1B5]">
                                @{b.profile.username}
                              </span>
                            )}
                          </p>
                          <p className="text-slate-600 dark:text-[#CBD5E1] mt-0.5 break-words">
                            Neden: {b.reason || 'Belirtilmedi'}
                          </p>
                        </div>
                        {canBanMembers && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await apiFetch(`/servers/${server.id}/bans/${b.userId}`, { method: 'DELETE' });
                                showToast(`${b.profile?.displayName || b.userId} yasağı kaldırıldı.`, 'success');
                                refreshAndBackup();
                              } catch (err) {
                                showToast(err instanceof ApiError ? err.message : 'Yasak kaldırılamadı.', 'error');
                              }
                            }}
                            className="h-8 px-3 rounded-xl bg-white dark:bg-[#121320] border border-slate-200 dark:border-[#29293D] text-slate-900 dark:text-[#F8FAFC] font-semibold hover:border-[#22C55E] transition-colors shrink-0"
                          >
                            Yasağı Kaldır
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* 15. GÜVENLİK */}
            {tab === 'security' && (
              <div className="space-y-5 max-w-2xl">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#181928]">
                    <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">Kilitli Kanallar</p>
                    <p className="text-xl font-bold font-mono tabular-nums text-[#F59E0B] mt-1">
                      {lockedChannelCount} / {totalLockableCount}
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#181928]">
                    <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">Aktif Yasaklar</p>
                    <p className="text-xl font-bold font-mono tabular-nums text-[#EF4444] mt-1">{bans.length}</p>
                  </div>
                  <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#181928]">
                    <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">Bekleyen Şikâyet</p>
                    <p className="text-xl font-bold font-mono tabular-nums text-[#C084FC] mt-1">
                      {pendingReportsCount}
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#181928] divide-y divide-slate-200 dark:divide-[#29293D] overflow-hidden">
                  <label className="p-4 flex items-center justify-between gap-3 cursor-pointer">
                    <div>
                      <p className="text-sm font-semibold">Davetleri & Yeni Katılımları Duraklat</p>
                      <p className="text-xs text-slate-500 dark:text-[#A1A1B5] mt-0.5">
                        Aktif olduğunda davet bağlantıları veya keşif üzerinden yeni üye girişleri durdurulur.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={invitesPaused}
                      onChange={(e) => {
                        const next = e.target.checked;
                        setInvitesPaused(next);
                        void handleSaveSecuritySettings({ invitesPaused: next });
                      }}
                    />
                  </label>

                  <label className="p-4 flex items-center justify-between gap-3 cursor-pointer">
                    <div>
                      <p className="text-sm font-semibold">Baskın Koruması (Raid Shield)</p>
                      <p className="text-xs text-slate-500 dark:text-[#A1A1B5] mt-0.5">
                        Toplu spam saldırılarına karşı tüm kanallarda anti-spam ve davet linki engelini zorunlu kılar.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={raidProtection}
                      onChange={(e) => {
                        const next = e.target.checked;
                        setRaidProtection(next);
                        void handleSaveSecuritySettings({ raidProtection: next });
                      }}
                    />
                  </label>

                  <label className="p-4 flex items-center justify-between gap-3 cursor-pointer">
                    <div>
                      <p className="text-sm font-semibold">Doğrulanmış E-posta Zorunluluğu</p>
                      <p className="text-xs text-slate-500 dark:text-[#A1A1B5] mt-0.5">
                        Yeni katılacak kullanıcıların hesaplarında e-posta doğrulamasını tamamlamış olmasını ister.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={requireVerifiedEmail}
                      onChange={(e) => {
                        const next = e.target.checked;
                        setRequireVerifiedEmail(next);
                        void handleSaveSecuritySettings({ requireVerifiedEmail: next });
                      }}
                    />
                  </label>
                </div>

                <div className="p-4 rounded-2xl border border-[#EF4444]/30 bg-[#EF4444]/10 space-y-3">
                  <div className="flex items-start gap-2.5">
                    <ShieldAlert className="w-5 h-5 text-[#EF4444] shrink-0 mt-0.5" />
                    <div>
                      <h4 className="text-sm font-bold text-[#EF4444]">Acil Durum Kanal Kilidi</h4>
                      <p className="text-xs text-slate-600 dark:text-[#CBD5E1] mt-0.5">
                        Baskın veya olağanüstü durumlarda tüm metin, duyuru ve forum kanallarını tek tıkla kilitleyin veya açın.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      disabled={lockdownBusy}
                      onClick={() => void handleEmergencyLockdown(true)}
                      className="h-9 px-4 rounded-xl bg-[#EF4444] hover:bg-[#DC2626] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 transition-colors"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      Tüm Kanalları Kilitle
                    </button>
                    <button
                      type="button"
                      disabled={lockdownBusy || lockedChannelCount === 0}
                      onClick={() => void handleEmergencyLockdown(false)}
                      className="h-9 px-4 rounded-xl bg-white dark:bg-[#121320] border border-slate-200 dark:border-[#29293D] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40 transition-colors"
                    >
                      <Unlock className="w-3.5 h-3.5" />
                      Tüm Kilitleri Aç
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* 16. TOPLULUK AYARLARI */}
            {tab === 'community' && (
              <div className="space-y-5 max-w-2xl">
                {canManageServer && (
                  <div className="p-4 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#181928] space-y-3">
                    <label className="flex items-center justify-between gap-3 cursor-pointer">
                      <div>
                        <p className="text-sm font-semibold">Sunucu Keşfinde Göster</p>
                        <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
                          Herkese açık keşif dizininde listelenir (en az 2 kanallı ise Keşfe Açık Topluluk rozeti açılır).
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        checked={isDiscoverable}
                        onChange={(e) => setIsDiscoverable(e.target.checked)}
                      />
                    </label>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div className="space-y-1">
                        <label className="text-xs text-slate-500 dark:text-[#A1A1B5]">Kurallar Kanalı</label>
                        <select
                          value={rulesChannelId}
                          onChange={(e) => setRulesChannelId(e.target.value)}
                          className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#121320] border border-slate-200 dark:border-[#29293D] text-xs outline-none"
                        >
                          <option value="">Seçilmedi</option>
                          {textChannels.map((ch) => (
                            <option key={ch.id} value={ch.id}>
                              #{ch.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs text-slate-500 dark:text-[#A1A1B5]">Topluluk Güncellemeleri Kanalı</label>
                        <select
                          value={updatesChannelId}
                          onChange={(e) => setUpdatesChannelId(e.target.value)}
                          className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#121320] border border-slate-200 dark:border-[#29293D] text-xs outline-none"
                        >
                          <option value="">Seçilmedi</option>
                          {textChannels.map((ch) => (
                            <option key={ch.id} value={ch.id}>
                              #{ch.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                )}

                <label className="flex items-center justify-between p-4 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#181928] cursor-pointer">
                  <div>
                    <p className="text-sm font-semibold">Yeni Üye Karşılama & Kural Onayı</p>
                    <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
                      Katılan üyelere kuralları gösterir ve kendilerinin seçebileceği roller sunar.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={onboarding.enabled}
                    onChange={(e) => setOnboarding({ ...onboarding, enabled: e.target.checked })}
                  />
                </label>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-500 dark:text-[#A1A1B5]">Karşılama Başlığı</label>
                  <input
                    type="text"
                    value={onboarding.promptTitle}
                    onChange={(e) => setOnboarding({ ...onboarding, promptTitle: e.target.value })}
                    className="w-full h-10 px-3 rounded-xl bg-slate-100 dark:bg-[#181928] border border-slate-200 dark:border-[#29293D] text-xs outline-none focus:border-[#A855F7]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-500 dark:text-[#A1A1B5]">Sunucu Kuralları Metni</label>
                  <textarea
                    rows={4}
                    value={onboarding.rulesText}
                    onChange={(e) => setOnboarding({ ...onboarding, rulesText: e.target.value })}
                    className="w-full p-3 rounded-xl bg-slate-100 dark:bg-[#181928] border border-slate-200 dark:border-[#29293D] text-xs outline-none focus:border-[#A855F7]"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-medium text-slate-500 dark:text-[#A1A1B5]">
                    Üyelerin Kendilerinin Seçebileceği Roller (Yalnızca yönetici olmayan roller)
                  </label>
                  {assignableRoles.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
                      Önce Roller bölümünden standart alt roller oluşturun.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {assignableRoles.map((r) => {
                        const existing = onboarding.roles.find((x) => x.roleId === r.id);
                        return (
                          <div
                            key={r.id}
                            className="p-3 rounded-2xl border border-slate-200 dark:border-[#29293D] space-y-2 bg-slate-50 dark:bg-[#181928]"
                          >
                            <label className="flex items-center justify-between text-xs font-semibold cursor-pointer">
                              <span className="flex items-center gap-2">
                                <span className="w-3 h-3 rounded-full" style={{ backgroundColor: r.color }} />
                                {r.name}
                              </span>
                              <input
                                type="checkbox"
                                checked={Boolean(existing)}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setOnboarding({
                                      ...onboarding,
                                      roles: [
                                        ...onboarding.roles,
                                        {
                                          serverId: server.id,
                                          roleId: r.id,
                                          emoji: '✨',
                                          label: r.name,
                                          description: '',
                                        },
                                      ],
                                    });
                                  } else {
                                    setOnboarding({
                                      ...onboarding,
                                      roles: onboarding.roles.filter((x) => x.roleId !== r.id),
                                    });
                                  }
                                }}
                              />
                            </label>
                            {existing && (
                              <div className="grid grid-cols-4 gap-2">
                                <input
                                  type="text"
                                  maxLength={4}
                                  value={existing.emoji}
                                  onChange={(e) =>
                                    setOnboarding({
                                      ...onboarding,
                                      roles: onboarding.roles.map((x) =>
                                        x.roleId === r.id ? { ...x, emoji: e.target.value } : x
                                      ),
                                    })
                                  }
                                  placeholder="Emoji"
                                  className="h-8 px-2 rounded-lg bg-white dark:bg-[#121320] border border-slate-200 dark:border-[#29293D] text-xs text-center outline-none focus:border-[#A855F7]"
                                />
                                <input
                                  type="text"
                                  value={existing.description}
                                  onChange={(e) =>
                                    setOnboarding({
                                      ...onboarding,
                                      roles: onboarding.roles.map((x) =>
                                        x.roleId === r.id ? { ...x, description: e.target.value } : x
                                      ),
                                    })
                                  }
                                  placeholder="Kısa açıklama..."
                                  className="col-span-3 h-8 px-2.5 rounded-lg bg-white dark:bg-[#121320] border border-slate-200 dark:border-[#29293D] text-xs outline-none focus:border-[#A855F7]"
                                />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => void handleSaveCommunitySettings()}
                  className="h-10 px-5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold transition-colors"
                >
                  Topluluk Ayarlarını Kaydet
                </button>
              </div>
            )}

            {/* 17. SUNUCU BİLGİLERİ (İstatistikler + Yörünge Koruyucusu) */}
            {tab === 'insights' && (
              <div className="space-y-5 max-w-3xl">
                <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-[#181928] border border-slate-200 dark:border-[#29293D]">
                  <button
                    type="button"
                    onClick={() => setInsightsSubTab('analytics')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                      insightsSubTab === 'analytics'
                        ? 'bg-white dark:bg-[#7C3AED] text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-[#A1A1B5]'
                    }`}
                  >
                    <BarChart3 className="w-3.5 h-3.5" />
                    İstatistikler & Özet
                  </button>
                  <button
                    type="button"
                    onClick={() => setInsightsSubTab('rockets')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                      insightsSubTab === 'rockets'
                        ? 'bg-white dark:bg-[#7C3AED] text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-[#A1A1B5]'
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Yörünge Koruyucusu ({boostDetails?.boostCount ?? (server.boostCount || 0)})
                  </button>
                </div>

                {insightsSubTab === 'analytics' && (
                  <div className="space-y-6">
                    {!analytics ? (
                      <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">Sunucu bilgileri hesaplanıyor...</p>
                    ) : (
                      <>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          {[
                            { label: 'Toplam Üye', value: analytics.memberCount, color: 'text-[#C084FC]' },
                            { label: 'Çevrimiçi', value: analytics.onlineCount, color: 'text-[#22C55E]' },
                            { label: 'Sesli Odalarda', value: analytics.activeVoiceCount, color: 'text-[#A855F7]' },
                            { label: 'Toplam Mesaj', value: analytics.totalMessages, color: 'text-[#38BDF8]' },
                          ].map((kpi) => (
                            <div
                              key={kpi.label}
                              className="p-3.5 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#181928]"
                            >
                              <p className="text-[11px] font-medium text-slate-500 dark:text-[#A1A1B5]">{kpi.label}</p>
                              <p className={`text-2xl font-bold font-mono tabular-nums mt-1 ${kpi.color}`}>
                                {kpi.value}
                              </p>
                            </div>
                          ))}
                        </div>

                        <div className="p-4 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#181928] space-y-3">
                          <h4 className="text-xs font-semibold text-slate-500 dark:text-[#A1A1B5]">
                            Son 7 Gün Mesaj Trafiği
                          </h4>
                          <div className="grid grid-cols-7 gap-2 items-end h-32 pt-2">
                            {(() => {
                              const maxVal = Math.max(1, ...analytics.messagesLast7Days.map((d) => d.count));
                              return analytics.messagesLast7Days.map((day) => {
                                const hPct = Math.max(6, Math.round((day.count / maxVal) * 100));
                                return (
                                  <div key={day.date} className="flex flex-col items-center justify-end h-full gap-1">
                                    <span className="text-[10px] font-mono text-slate-500 dark:text-[#A1A1B5] tabular-nums">
                                      {day.count}
                                    </span>
                                    <div className="w-full max-w-[32px] bg-[#7C3AED]/20 rounded-t-lg flex items-end h-20 overflow-hidden">
                                      <div className="w-full bg-[#A855F7] rounded-t-lg" style={{ height: `${hPct}%` }} />
                                    </div>
                                    <span className="text-[10px] font-mono text-slate-500 dark:text-[#A1A1B5]">
                                      {day.date.slice(5)}
                                    </span>
                                  </div>
                                );
                              });
                            })()}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div className="p-4 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#181928] space-y-2.5">
                            <h4 className="text-xs font-semibold text-slate-500 dark:text-[#A1A1B5]">
                              En Aktif Kanallar
                            </h4>
                            {analytics.topChannels.length === 0 ? (
                              <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">Veri yok.</p>
                            ) : (
                              analytics.topChannels.map((ch) => (
                                <div key={ch.id} className="flex items-center justify-between text-xs">
                                  <span className="font-medium truncate">#{ch.name}</span>
                                  <span className="font-mono text-[#C084FC] tabular-nums">{ch.count} mesaj</span>
                                </div>
                              ))
                            )}
                          </div>

                          <div className="p-4 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#181928] space-y-2.5">
                            <h4 className="text-xs font-semibold text-slate-500 dark:text-[#A1A1B5]">
                              En Çok Kullanılan Davetler
                            </h4>
                            {analytics.topInvites.length === 0 ? (
                              <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">Davet kaydı yok.</p>
                            ) : (
                              analytics.topInvites.map((inv) => (
                                <div key={inv.code} className="flex items-center justify-between text-xs">
                                  <span className="font-mono truncate">
                                    /{inv.code}{' '}
                                    <span className="text-slate-500 dark:text-[#A1A1B5]">({inv.creatorName})</span>
                                  </span>
                                  <span className="font-mono text-[#22C55E] tabular-nums">{inv.uses} katılım</span>
                                </div>
                              ))
                            )}
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                )}

                {insightsSubTab === 'rockets' && (
                  <div className="space-y-6">
                    {boostLoading && !boostDetails ? (
                      <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">Yörünge Koruyucusu durumu yükleniyor...</p>
                    ) : (
                      <>
                        <div className="relative overflow-hidden rounded-2xl border border-fuchsia-500/35 bg-gradient-to-br from-[#7C3AED]/20 via-[#151522] to-fuchsia-500/15 p-5 space-y-4">
                          <div className="flex items-start justify-between gap-4 flex-wrap">
                            <div className="flex items-center gap-3.5">
                              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#7C3AED] to-fuchsia-500 flex items-center justify-center text-white shadow-lg shadow-fuchsia-500/25 shrink-0">
                                <ShieldCheck className="w-6 h-6" />
                              </div>
                              <div>
                                <div className="flex items-center gap-2 flex-wrap">
                                  <h4 className="text-base font-bold font-display text-white">
                                    Yörünge Koruyucusu Seviye {boostDetails?.boostLevel ?? (server.boostLevel || 0)}
                                  </h4>
                                  <span className="text-xs font-mono font-bold text-fuchsia-300 tabular-nums">
                                    · {boostDetails?.boostCount ?? (server.boostCount || 0)} Koruyucu
                                  </span>
                                </div>
                                <p className="text-xs text-[#A1A1B5] mt-0.5">
                                  {boostDetails?.nextLevelTarget
                                    ? `Bir sonraki koruyucu seviyesine ulaşmak için ${Math.max(
                                        0,
                                        boostDetails.nextLevelTarget - boostDetails.boostCount
                                      )} Yörünge Koruyucusu desteği daha gerekiyor.`
                                    : 'Maksimum Yörünge Koruyucusu Seviye 3 kilidi açıldı!'}
                                </p>
                              </div>
                            </div>

                            <button
                              type="button"
                              disabled={boostBusy}
                              onClick={() => void handleToggleRocketBoost()}
                              className={`h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition-all shrink-0 ${
                                boostDetails?.myBoosted
                                  ? 'border border-rose-400/40 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20'
                                  : 'bg-gradient-to-r from-[#7C3AED] to-fuchsia-600 hover:from-[#6D28D9] hover:to-fuchsia-500 text-white shadow-lg shadow-fuchsia-500/20'
                              }`}
                            >
                              <ShieldCheck className="w-4 h-4" />
                              {boostBusy
                                ? 'İşleniyor...'
                                : boostDetails?.myBoosted
                                ? 'Koruyucu Desteğini Çek'
                                : me?.nitroTier === 'nitro'
                                ? 'Yörünge Koruyucusu Ol'
                                : 'Orbit Nova ile Koruyucu Ol'}
                            </button>
                          </div>

                          {(() => {
                            const cnt = boostDetails?.boostCount ?? 0;
                            const maxTarget = 10;
                            const pct = Math.min(100, Math.round((cnt / maxTarget) * 100));
                            return (
                              <div className="space-y-1.5">
                                <div className="h-2.5 rounded-full bg-[#0B0B12]/80 border border-[#29293D] overflow-hidden">
                                  <div
                                    className="h-full rounded-full bg-gradient-to-r from-[#7C3AED] via-fuchsia-500 to-amber-400 transition-all duration-500"
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                                <div className="flex justify-between text-[10px] font-mono text-[#A1A1B5] tabular-nums">
                                  <span>Seviye 0 (0)</span>
                                  <span className={cnt >= 2 ? 'text-emerald-400 font-bold' : ''}>Sv.1 (2)</span>
                                  <span className={cnt >= 5 ? 'text-emerald-400 font-bold' : ''}>Sv.2 (5)</span>
                                  <span className={cnt >= 10 ? 'text-amber-300 font-bold' : ''}>Sv.3 (10)</span>
                                </div>
                              </div>
                            );
                          })()}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          {(boostDetails?.perks || []).map((perk) => (
                            <div
                              key={perk.level}
                              className={`p-4 rounded-2xl border space-y-2 transition-colors ${
                                perk.unlocked
                                  ? 'border-emerald-500/40 bg-emerald-500/10'
                                  : 'border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#181928]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="font-bold font-mono text-[#C084FC] tabular-nums">
                                  {perk.requiredBoosts} Koruyucu
                                </span>
                                <span className={perk.unlocked ? 'text-emerald-400 font-bold' : 'text-slate-500'}>
                                  {perk.unlocked ? 'Açık' : 'Kilitli'}
                                </span>
                              </div>
                              <p className="text-xs font-bold text-slate-900 dark:text-[#F8FAFC]">{perk.title}</p>
                              <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5] leading-relaxed">
                                {perk.description}
                              </p>
                            </div>
                          ))}
                        </div>

                        <div className="space-y-2.5">
                          <h5 className="text-xs font-semibold text-slate-500 dark:text-[#A1A1B5] tabular-nums">
                            Aktif Yörünge Koruyucuları ({boostDetails?.boosters.length || 0})
                          </h5>
                          {!boostDetails || boostDetails.boosters.length === 0 ? (
                            <div className="p-5 rounded-2xl border border-dashed border-slate-200 dark:border-[#29293D] text-center space-y-1">
                              <ShieldCheck className="w-6 h-6 text-[#A855F7] mx-auto opacity-80" />
                              <p className="text-xs font-medium text-slate-700 dark:text-[#F8FAFC]">
                                Henüz bu sunucuya Yörünge Koruyucusu desteği yapılmamış.
                              </p>
                            </div>
                          ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              {boostDetails.boosters.map((b) => (
                                <div
                                  key={b.userId}
                                  className="p-3 rounded-xl border border-fuchsia-500/25 bg-fuchsia-500/5 flex items-center justify-between gap-2.5"
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <UserAvatar
                                      src={b.profile.avatarUrl}
                                      name={b.profile.displayName}
                                      status={b.profile.status}
                                      frame={b.profile.avatarFrame}
                                      size="sm"
                                    />
                                    <div className="min-w-0">
                                      <p className="text-xs font-semibold truncate">{b.profile.displayName}</p>
                                      <p className="text-[11px] font-mono text-slate-500 dark:text-[#A1A1B5] truncate">
                                        @{b.profile.username}
                                      </p>
                                    </div>
                                  </div>
                                  <span className="text-[10px] font-mono text-fuchsia-300 shrink-0 tabular-nums">
                                    {new Date(
                                      b.boostedAt.replace(' ', 'T') + (b.boostedAt.endsWith('Z') ? '' : 'Z')
                                    ).toLocaleDateString('tr-TR')}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}
            </motion.div>
          </div>
        </div>
      </div>

      {/* Member Warnings Viewer / Revoker Modal */}
      {warningsModalMember && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4"
          onClick={() => setWarningsModalMember(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#151522] border border-slate-200 dark:border-[#29293D] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-bold">Üye Uyarı Geçmişi</h4>
                <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
                  {warningsModalMember.nickname || warningsModalMember.profile.displayName} (@{warningsModalMember.profile.username})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWarningsModalMember(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#19192A]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {warningsLoading ? (
              <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">Uyarılar yükleniyor...</p>
            ) : memberWarnings.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-[#A1A1B5] py-4 text-center">
                Bu üyeye ait uyarı kaydı yok.
              </p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {memberWarnings.map((w) => (
                  <div
                    key={w.id}
                    className={`p-3 rounded-xl border text-xs flex items-start justify-between gap-2 ${
                      w.revokedAt
                        ? 'border-slate-200 dark:border-[#29293D] opacity-60'
                        : 'border-[#F59E0B]/30 bg-[#F59E0B]/10'
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-semibold break-words">{w.reason}</p>
                      <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5] tabular-nums">
                        Veren: {w.moderatorName} · {new Date(w.createdAt.replace(' ', 'T') + 'Z').toLocaleDateString('tr-TR')}
                        {w.revokedAt ? ' · Kaldırıldı' : ''}
                      </p>
                    </div>
                    {!w.revokedAt && (
                      <button
                        type="button"
                        onClick={() => void handleRevokeWarning(w.id)}
                        className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-[#29293D] text-[11px] font-medium hover:bg-white dark:hover:bg-[#19192A] shrink-0"
                      >
                        Kaldır
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Member Moderation / Ownership Confirmation Modal */}
      {pendingMemberAction && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4"
          onClick={() => !memberActionBusy && setPendingMemberAction(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#151522] border border-slate-200 dark:border-[#29293D] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                    pendingMemberAction.type === 'ban'
                      ? 'bg-[#EF4444]/15 text-[#EF4444]'
                      : 'bg-[#F59E0B]/15 text-[#F59E0B]'
                  }`}
                >
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-sm font-bold">
                    {pendingMemberAction.type === 'timeout' && 'Üyeyi Sustur (Zaman Aşımı)'}
                    {pendingMemberAction.type === 'warn' && 'Moderasyon Uyarısı Ver'}
                    {pendingMemberAction.type === 'kick' && 'Üyeyi Sunucudan Çıkar'}
                    {pendingMemberAction.type === 'ban' && 'Sunucu İçi Yasaklama Onayı'}
                    {pendingMemberAction.type === 'transfer' && 'Sunucu Sahipliğini Devret'}
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
                    Hedef: {pendingMemberAction.member.profile.displayName} ({pendingMemberAction.member.profile.username})
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={memberActionBusy}
                onClick={() => setPendingMemberAction(null)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-[#19192A]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {pendingMemberAction.type === 'ban' && (
              <p className="text-xs p-3 rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/25 text-[#EF4444]">
                Bu yasaklama yalnızca <strong>{server.name}</strong> sunucusu için geçerlidir. Kullanıcının Orbit hesabı veya diğer sunuculardaki üyelikleri etkilenmez.
              </p>
            )}

            {pendingMemberAction.type === 'transfer' && (
              <p className="text-xs p-3 rounded-xl bg-[#F59E0B]/10 border border-[#F59E0B]/25 text-[#F59E0B]">
                Sunucu sahipliğini devrettiğinizde tam sahip yetkileriniz yeni sahibe geçer. Bu işlem geri alınamaz.
              </p>
            )}

            {pendingMemberAction.type === 'timeout' && (
              <div className="space-y-3 text-xs">
                <div>
                  <label className="block text-slate-500 dark:text-[#A1A1B5] mb-1">Süre</label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[
                      { label: '5 dk', val: 5 },
                      { label: '10 dk', val: 10 },
                      { label: '1 sa', val: 60 },
                      { label: '24 sa', val: 1440 },
                    ].map((p) => (
                      <button
                        key={p.val}
                        type="button"
                        onClick={() => setPendingMemberAction({ ...pendingMemberAction, minutes: p.val })}
                        className={`h-8 rounded-lg border font-medium transition-colors ${
                          pendingMemberAction.minutes === p.val
                            ? 'border-[#A855F7] bg-[#7C3AED]/20 text-[#C084FC]'
                            : 'border-slate-200 dark:border-[#29293D]'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-slate-500 dark:text-[#A1A1B5] mb-1">Kapsam</label>
                  <select
                    value={pendingMemberAction.scope}
                    onChange={(e) =>
                      setPendingMemberAction({
                        ...pendingMemberAction,
                        scope: e.target.value as 'all' | 'text' | 'voice',
                      })
                    }
                    className="w-full h-9 px-2.5 rounded-lg bg-slate-100 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] outline-none"
                  >
                    <option value="all">Metin ve Ses Kanalları</option>
                    <option value="text">Yalnızca Metin Kanalları</option>
                    <option value="voice">Yalnızca Ses Kanalları</option>
                  </select>
                </div>
              </div>
            )}

            {pendingMemberAction.type !== 'transfer' && (
              <div className="space-y-1 text-xs">
                <label className="block text-slate-500 dark:text-[#A1A1B5]">Gerekçe (Denetim kaydına işlenir)</label>
                <input
                  type="text"
                  maxLength={240}
                  value={pendingMemberAction.reason}
                  onChange={(e) => setPendingMemberAction({ ...pendingMemberAction, reason: e.target.value })}
                  placeholder={
                    pendingMemberAction.type === 'warn'
                      ? 'Uyarı nedenini yazın (zorunlu)...'
                      : 'İşlem nedeni (opsiyonel)...'
                  }
                  className="w-full h-9 px-3 rounded-lg bg-slate-100 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] outline-none focus:border-[#A855F7]"
                />
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={memberActionBusy}
                onClick={() => setPendingMemberAction(null)}
                className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-[#29293D] text-xs font-medium"
              >
                İptal
              </button>
              <button
                type="button"
                disabled={
                  memberActionBusy ||
                  (pendingMemberAction.type === 'warn' && pendingMemberAction.reason.trim().length < 2)
                }
                onClick={async () => {
                  setMemberActionBusy(true);
                  const { type, member, reason, minutes, scope } = pendingMemberAction;
                  try {
                    if (type === 'timeout') {
                      await apiFetch(`/servers/${server.id}/members/${member.userId}/timeout`, {
                        method: 'POST',
                        body: JSON.stringify({ minutes, scope, reason: reason.trim() }),
                      });
                      showToast(`${member.profile.displayName} ${minutes} dk susturuldu.`, 'success');
                    } else if (type === 'warn') {
                      await apiFetch(`/servers/${server.id}/members/${member.userId}/warn`, {
                        method: 'POST',
                        body: JSON.stringify({ reason: reason.trim() }),
                      });
                      showToast(`${member.profile.displayName} uyarıldı.`, 'success');
                    } else if (type === 'kick') {
                      await apiFetch(`/servers/${server.id}/members/${member.userId}/kick`, {
                        method: 'POST',
                        body: JSON.stringify({ reason: reason.trim() || 'Sunucudan çıkarıldı' }),
                      });
                      showToast(`${member.profile.displayName} sunucudan çıkarıldı.`, 'info');
                    } else if (type === 'ban') {
                      await apiFetch(`/servers/${server.id}/members/${member.userId}/ban`, {
                        method: 'POST',
                        body: JSON.stringify({ reason: reason.trim() || 'Sunucu kural ihlali' }),
                      });
                      showToast(`${member.profile.displayName} sunucudan yasaklandı.`, 'info');
                    } else if (type === 'transfer') {
                      await apiFetch(`/servers/${server.id}/transfer-ownership`, {
                        method: 'POST',
                        body: JSON.stringify({ newOwnerId: member.userId }),
                      });
                      showToast('Sunucu sahipliği devredildi.', 'success');
                    }
                    setPendingMemberAction(null);
                    refreshAndBackup();
                  } catch (err) {
                    showToast(err instanceof ApiError ? err.message : 'İşlem başarısız.', 'error');
                  } finally {
                    setMemberActionBusy(false);
                  }
                }}
                className={`h-9 px-4 rounded-xl text-xs font-semibold text-white disabled:opacity-50 transition-colors ${
                  pendingMemberAction.type === 'ban'
                    ? 'bg-[#EF4444] hover:bg-[#DC2626]'
                    : 'bg-[#7C3AED] hover:bg-[#6D28D9]'
                }`}
              >
                {memberActionBusy ? 'Uygulanıyor...' : 'Onayla'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
