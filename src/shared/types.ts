import type {
  ActivityTypeKey,
  AvatarFrameKey,
  BadgeCategoryKey,
  BadgeKey,
  BadgeRarityKey,
  BannerPresetKey,
  BubbleStyleKey,
  CardFrameStyleKey,
  ChatThemeKey,
  CustomBadgeSvgKey,
  DisplayNameStyleKey,
  NameplateStyleKey,
  OrbitBadge,
  ProfileEffectKey,
  ServerCategoryKey,
  ServerOfficialBadgeKey,
} from './badges.ts';
import type { Permission } from './permissions.ts';

export type PresenceStatus = 'online' | 'idle' | 'dnd' | 'offline';
export type ThemePreference = 'dark' | 'light' | 'system';
export type ChannelType = 'category' | 'text' | 'voice' | 'announcement' | 'forum';
export type FriendshipStatus = 'pending' | 'accepted' | 'declined';
export type NitroTier = 'none' | 'nitro';

export interface ListeningActivity {
  provider: 'youtube' | 'spotify' | 'audio';
  title: string;
  artist: string;
  coverUrl: string | null;
  sourceUrl: string;
  durationSec: number;
  positionSec: number;
  isPlaying: boolean;
  startedAt: string;
  roomId?: string;
  roomTitle?: string;
}

export interface StreakInfo {
  currentStreak: number;
  longestStreak: number;
  lastActiveDate: string | null;
  hasFlameBadge: boolean;
}

export interface AchievementItem {
  key: string;
  title: string;
  description: string;
  category: 'streak' | 'social' | 'community' | 'nitro';
  rarity?: BadgeRarityKey;
  target: number;
  progress: number;
  xpReward: number;
  rewardOrbs?: number;
  color: string;
  unlockedAt: string | null;
}

export type TaskCategoryKey =
  | 'daily'
  | 'weekly'
  | 'monthly'
  | 'event'
  | 'starter'
  | 'social'
  | 'community'
  | 'achievement'
  | 'challenge'
  | 'secret';

export type TaskDifficultyKey = 'easy' | 'medium' | 'hard' | 'epic';

export type TaskActionKey =
  | 'message'
  | 'reaction'
  | 'voice'
  | 'friend'
  | 'event_rsvp'
  | 'login'
  | 'profile_complete'
  | 'first_post'
  | 'join_server'
  | 'invite'
  | 'market_purchase'
  | 'achievement_milestone'
  | 'level_milestone';

export interface QuestItem {
  id: string;
  title: string;
  description: string;
  questType: TaskCategoryKey;
  targetAction: TaskActionKey;
  targetCount: number;
  progress: number;
  difficulty: TaskDifficultyKey;
  rewardXp: number;
  rewardOrbs: number;
  rewardBadgeKey: string | null;
  rewardCosmeticKey: string | null;
  isSecret: boolean;
  isActive: boolean;
  requiresStart: boolean;
  expiresAt: string | null;
  periodKey: string;
  startedAt: string | null;
  completedAt: string | null;
  claimedAt: string | null;
}

export interface CustomBadgeDef {
  key: string;
  label: string;
  description: string;
  color: string;
  rarity: BadgeRarityKey;
  category: BadgeCategoryKey;
  svgKey: CustomBadgeSvgKey;
  simplicity: string;
  isAssignable: boolean;
  createdBy: string | null;
  createdAt: string;
}

export interface ServerEventItem {
  id: string;
  serverId: string;
  serverName?: string;
  title: string;
  description: string;
  startsAt: string;
  endsAt: string | null;
  location: string;
  rewardBadgeKey: string | null;
  status: 'upcoming' | 'completed' | 'cancelled';
  createdBy: string;
  createdByName: string;
  creatorName?: string;
  rsvpCount: number;
  myRsvp: boolean;
  createdAt: string;
}

export interface OrbitMomentItem {
  id: string;
  serverId: string;
  serverName?: string;
  authorId: string;
  title: string;
  content: string;
  badgeKey: string | null;
  visibility: 'public' | 'members';
  author: UserProfile;
  createdAt: string;
}

export interface ProfileVisitItem {
  id: string;
  visitorUserId?: string;
  visitedAt: string;
  visitor: UserProfile;
}

export type LeaderboardCategoryKey =
  | 'xp'
  | 'level'
  | 'orbs'
  | 'tasks'
  | 'active'
  | 'weekly'
  | 'monthly';

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  displayName: string;
  username: string;
  discriminator: string;
  avatarUrl: string | null;
  avatarFrame: AvatarFrameKey;
  xp: number;
  level: number;
  currentStreak: number;
  badgeCount: number;
  orbBalance?: number;
  lifetimeOrbs?: number;
  completedTasks?: number;
  activityScore?: number;
  equippedTitle?: string | null;
}

export interface LeaderboardResponse {
  category: LeaderboardCategoryKey;
  serverId: string | null;
  entries: LeaderboardEntry[];
  myRank: LeaderboardEntry | null;
}

export interface UserWallet {
  userId: string;
  orbBalance: number;
  lifetimeEarned: number;
  lifetimeSpent: number;
  updatedAt: string;
}

export interface OrbTransaction {
  id: string;
  userId: string;
  amount: number;
  balanceAfter: number;
  txType:
    | 'task_reward'
    | 'achievement_reward'
    | 'level_reward'
    | 'daily_login'
    | 'market_purchase'
    | 'admin_grant'
    | 'admin_revoke'
    | 'event_reward'
    | 'refund'
    | 'server_boost';
  referenceId: string | null;
  description: string;
  isFlagged: boolean;
  createdAt: string;
}

export type MarketCategoryKey =
  | 'avatar_frame'
  | 'profile_effect'
  | 'nameplate'
  | 'display_name_style'
  | 'card_frame'
  | 'badge'
  | 'title'
  | 'emoji_pack'
  | 'chat_effect'
  | 'chat_theme'
  | 'profile_bg'
  | 'animation'
  | 'server_theme'
  | 'limited_event';

export interface MarketProduct {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: MarketCategoryKey;
  rarity: BadgeRarityKey;
  priceOrbs: number;
  discountPercent: number;
  effectivePriceOrbs: number;
  equipSlot: string;
  equipValue: string;
  previewColor: string;
  isFeatured: boolean;
  isNew: boolean;
  isLimited: boolean;
  isConsumable: boolean;
  stockTotal: number | null;
  stockRemaining: number | null;
  availableUntil: string | null;
  isActive: boolean;
  owned?: boolean;
  equipped?: boolean;
  createdAt: string;
}

export interface UserInventoryItem {
  id: string;
  userId: string;
  productId: string;
  isEquipped: boolean;
  acquiredVia: 'market' | 'task' | 'event' | 'admin';
  acquiredAt: string;
  product: MarketProduct;
}

export interface FounderEconomyOverview {
  totalCirculatingOrbs: number;
  totalLifetimeMinted: number;
  totalLifetimeSpent: number;
  totalPurchases: number;
  flaggedTransactionsCount: number;
  recentTransactions: Array<OrbTransaction & { displayName?: string; username?: string }>;
  flaggedTransactions: Array<OrbTransaction & { displayName?: string; username?: string }>;
}

export type BotPermissionKey =
  | 'SEND_MESSAGES'
  | 'DELETE_MESSAGES'
  | 'MUTE_MEMBERS'
  | 'KICK_MEMBERS'
  | 'BAN_MEMBERS'
  | 'MANAGE_CHANNELS'
  | 'MANAGE_MEMBERS';

export interface ServerBotConfig {
  serverId: string;
  botId: string;
  enabled: boolean;
  welcomeEnabled: boolean;
  welcomeChannelId: string | null;
  welcomeMessage: string;
  leaveEnabled: boolean;
  leaveChannelId: string | null;
  leaveMessage: string;
  aiEnabled: boolean;
  prefix: string;
  allowedChannelIds: string[];
  botPermissions: BotPermissionKey[];
  commandPermissions: Record<string, string[]>;
  disabledCommands: string[];
  autoRoleId: string | null;
  modLogChannelId: string | null;
  automodEnabled: boolean;
  spamProtection: boolean;
  linkFilterEnabled: boolean;
  inviteFilterEnabled: boolean;
  blockedWords: string;
  warnThreshold: number;
  warnAction: 'none' | 'timeout' | 'kick' | 'ban';
  notifyOnMod: boolean;
  notifyOnJoinLeave: boolean;
  botProfile: UserProfile | null;
}

export interface BotActivityLog {
  id: string;
  serverId: string;
  botId: string;
  actorId: string | null;
  actorName: string | null;
  eventType: string;
  channelId: string | null;
  commandName: string | null;
  details: string;
  status: 'success' | 'failure';
  createdAt: string;
}

export interface BotCommandMeta {
  name: string;
  aliases: string[];
  usage: string;
  description: string;
  category: 'general' | 'moderation' | 'utility' | 'music';
  requiredPermission: Permission | null;
  requiredBotPermission: BotPermissionKey | null;
}

export interface BotPublicProfile {
  botId: string;
  profile: UserProfile;
  verified: boolean;
  joinedServerCount: number;
  statusText: string;
  commands: BotCommandMeta[];
  manageableServers: Array<{
    serverId: string;
    name: string;
    iconUrl: string | null;
    memberCount: number;
    installed: boolean;
    enabled: boolean;
    channels: Array<{ id: string; name: string; type: ChannelType }>;
  }>;
}

export interface MemberWarning {
  id: string;
  serverId: string;
  userId: string;
  moderatorId: string;
  moderatorName: string;
  reason: string;
  revokedAt: string | null;
  revokedBy: string | null;
  createdAt: string;
}

export interface VoiceMusicTrack {
  id: string;
  roomId: string;
  serverId: string | null;
  requestedBy: string;
  requestedByName: string;
  title: string;
  artist?: string;
  coverUrl?: string | null;
  sourceUrl: string;
  provider?: 'youtube' | 'spotify' | 'audio';
  mediaKind?: 'video' | 'playlist' | 'track' | 'album' | 'episode' | 'show' | 'audio';
  externalId?: string;
  status: 'playing' | 'queued' | 'played';
  requestStatus?: 'pending' | 'approved' | 'rejected';
  durationSec?: number;
  createdAt: string;
}

export interface VoiceMusicState {
  roomId: string;
  currentTrackId: string | null;
  isPlaying: boolean;
  positionSec: number;
  updatedAt: string;
  repeatMode: 'off' | 'one' | 'all';
  shuffle: boolean;
  requireApproval: boolean;
  historyIds: string[];
}

export type VoiceMusicPlaybackState = VoiceMusicState;

export interface NitroOverview {
  isNitro: boolean;
  nitroTier: NitroTier;
  nitroExpiresAt: string | null;
  maxUploadMb: number;
  boostedServerIds: string[];
  stripeConfigured: boolean;
  priceConfigured: boolean;
  monthlyPriceLabel: string;
  yearlyPriceLabel: string;
  hasActiveStripeSubscription: boolean;
  trialAvailable?: boolean;
  hasUsedTrial?: boolean;
  trialEnabled?: boolean;
  trialDays?: number;
  trialActive?: boolean;
  trialExpiresAt?: string | null;
  checkoutNote?: string;
}

export interface BillingOverviewResponse {
  status: NitroOverview;
  trialClaim: {
    claimedAt: string;
    expiresAt: string;
    cancelledAt: string | null;
  } | null;
  joinedServers: Array<{
    id: string;
    name: string;
    iconUrl: string | null;
    boostCount: number;
    myBoosted: boolean;
  }>;
  paymentEvents: Array<{
    id: string;
    provider: string;
    eventType: string;
    amountKurus: number;
    currency: string;
    status: string;
    metadata: Record<string, unknown>;
    createdAt: string;
  }>;
}

export interface UserProfile {
  userId: string;
  email?: string;
  emailVerified?: boolean;
  twoFactorEnabled?: boolean;
  isGoogleLinked?: boolean;
  hasPassword?: boolean;
  isBlockedByMe?: boolean;
  hasBlockedMe?: boolean;
  username: string;
  discriminator: string;
  displayName: string;
  avatarUrl: string | null;
  bannerUrl?: string | null;
  bannerColor: string;
  bannerPreset?: BannerPresetKey;
  avatarFrame: AvatarFrameKey;
  profileEffect?: ProfileEffectKey;
  displayNameStyle?: DisplayNameStyleKey;
  nameplateStyle?: NameplateStyleKey;
  cardFrameStyle?: CardFrameStyleKey;
  featuredServerId?: string | null;
  featuredServerBadge?: {
    serverId: string;
    serverName: string;
    label: string;
    color: string;
    iconUrl: string | null;
  } | null;
  pronouns: string;
  websiteUrl: string;
  activityType: ActivityTypeKey;
  activityText: string;
  listening?: ListeningActivity | null;
  featuredBadge: string | null;
  showcaseBadges?: string[];
  showcaseAchievements?: string[];
  profileThemeColor?: string;
  unlockedCosmetics?: string[];
  bio: string;
  status: PresenceStatus;
  preferredStatus: PresenceStatus;
  customStatus: string;
  lastSeenAt: string;
  createdAt?: string;
  isOnline: boolean;
  isFounder?: boolean;
  isBot?: boolean;
  isVerifiedBot?: boolean;
  nitroTier?: NitroTier;
  nitroExpiresAt?: string | null;
  xp?: number;
  level?: number;
  orbBalance?: number;
  equippedTitle?: string;
  equippedChatEffect?: string;
  equippedProfileBg?: string;
  equippedAnimation?: string;
  equippedServerTheme?: string;
  streak?: StreakInfo;
  clientUpdatedAtMs?: number;
  badges: OrbitBadge[];
}

export interface BadgeStatEntry {
  key: BadgeKey | string;
  count: number;
  percentage: number;
  cap?: number;
}

export interface BadgeStatsResponse {
  totalUsers: number;
  orbitMemberCap: number;
  orbitMemberCount: number;
  orbitMemberRemaining: number;
  badges: Record<string, BadgeStatEntry>;
}

export interface UserSettings {
  userId: string;
  theme: ThemePreference;
  chatTheme?: ChatThemeKey;
  bubbleStyle?: BubbleStyleKey;
  fontSize: 'sm' | 'md' | 'lg';
  messageDensity: 'compact' | 'cozy';
  inAppNotifications: boolean;
  pushNotifications: boolean;
  soundEnabled: boolean;
  dndMode: boolean;
  showOnlineStatus: boolean;
  dmPermission: 'everyone' | 'friends' | 'server_members';
  friendRequestsAllowed: boolean;
  reducedMotion: boolean;
  autoplayAnimations?: boolean;
  keyboardNavHints: boolean;
  profileVisitVisibility?: boolean;
  activityVisibility?: boolean;
  sensitiveMediaFilter?: 'blur' | 'show' | 'block';
  linkPreviewsEnabled?: boolean;
  messageRequestsEnabled?: boolean;
  analyticsOptIn?: boolean;
  personalizeExperience?: boolean;
  pinnedFriendIds?: string[];
  syncAppearanceAcrossSessions?: boolean;
  dmListPreviewMode?: 'all' | 'unread_only' | 'none';
  showGamesInAutocomplete?: boolean;
  showFavoritesServer?: boolean;
  dmListActivityCards?: boolean;
  showEmbedImages?: boolean;
  showUploadedMedia?: boolean;
  showMediaAltText?: boolean;
  saveCameraUploadsToDevice?: boolean;
  videoUploadQuality?: 'best' | 'standard' | 'data_saver';
  dataSaverMode?: boolean;
  showReactions?: boolean;
  convertEmoticons?: boolean;
  emojiAutocomplete?: boolean;
  spoilerDisplayMode?: 'on_click' | 'always' | 'moderated';
  stickersInAutocomplete?: boolean;
  swipeRightToReply?: boolean;
  doubleTapToReact?: boolean;
  doubleTapEmoji?: string;
  syncChatAcrossSessions?: boolean;
  clientUpdatedAtMs?: number;
}

export interface Role {
  id: string;
  serverId: string;
  name: string;
  color: string;
  position: number;
  isDefault: boolean;
  isAdmin: boolean;
  hoist?: boolean;
  mentionable?: boolean;
  icon?: string;
  description?: string;
  isBoosterRole?: boolean;
  memberCount?: number;
  permissions: Permission[];
}

export interface ServerBoostDetails {
  serverId: string;
  boostCount: number;
  boostLevel: number;
  nextLevelTarget: number | null;
  myBoosted: boolean;
  boosters: Array<{
    userId: string;
    boostedAt: string;
    profile: UserProfile;
  }>;
  perks: Array<{
    level: number;
    requiredBoosts: number;
    title: string;
    description: string;
    unlocked: boolean;
  }>;
}

export interface ServerBadgeItem {
  key: string;
  label: string;
  description: string;
  color: string;
  rarity: string;
}

export interface ServerMemberPreferences {
  showAllChannels: boolean;
  hideMutedChannels: boolean;
  allowServerDms: boolean;
  allowMessageRequests: boolean;
}

export interface ServerSummary {
  id: string;
  name: string;
  description: string;
  iconUrl: string | null;
  bannerUrl?: string | null;
  accentColor?: string;
  themePreset?: string;
  category?: ServerCategoryKey | string;
  customBadgeLabel?: string;
  customBadgeColor?: string;
  customBadgeIcon?: string;
  officialBadgeKey?: ServerOfficialBadgeKey;
  ownerId: string;
  isDiscoverable: boolean;
  moderationLevel: 'low' | 'medium' | 'high';
  blockedWords: string;
  blockLinks: boolean;
  slowmodeSeconds: number;
  isFavorite: boolean;
  notificationLevel: 'all' | 'mentions' | 'muted';
  memberPrefs?: ServerMemberPreferences;
  memberCount: number;
  onlineCount?: number;
  unreadCount?: number;
  activeVoiceCount?: number;
  boostCount?: number;
  boostLevel?: number;
  myBoosted?: boolean;
  hasOfficialBot?: boolean;
  invitesPaused?: boolean;
  raidProtection?: boolean;
  requireVerifiedEmail?: boolean;
  rulesChannelId?: string | null;
  updatesChannelId?: string | null;
  serverBadges?: ServerBadgeItem[];
  createdAt: string;
}

export interface ServerMember {
  serverId: string;
  userId: string;
  nickname: string | null;
  serverPronouns?: string | null;
  serverBio?: string | null;
  serverAvatarFrame?: AvatarFrameKey | 'inherit';
  serverProfileEffect?: ProfileEffectKey | 'inherit';
  serverNameplateStyle?: NameplateStyleKey | 'inherit';
  serverDisplayNameStyle?: DisplayNameStyleKey | 'inherit';
  serverCardFrameStyle?: CardFrameStyleKey | 'inherit';
  mutedUntil: string | null;
  mutedAt?: string | null;
  muteReason?: string;
  muteScope?: 'all' | 'text' | 'voice';
  joinedAt: string;
  profile: UserProfile;
  roleIds: string[];
  highestRolePosition: number;
}

export interface Channel {
  id: string;
  serverId: string;
  parentId: string | null;
  name: string;
  topic: string;
  type: ChannelType;
  position: number;
  isPrivate: boolean;
  isStage?: boolean;
  isLocked?: boolean;
  slowmodeSeconds?: number;
  unreadCount?: number;
  voiceParticipantCount?: number;
  isFavorite?: boolean;
  isPinned?: boolean;
  isMuted?: boolean;
  allowedRoleIds?: string[];
  createdAt: string;
}

export interface Attachment {
  id: string;
  messageId: string | null;
  dmId: string | null;
  uploaderId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
  createdAt: string;
}

export interface ReactionSummary {
  emoji: string;
  count: number;
  reactedByMe: boolean;
  userIds: string[];
}

export interface PollOption {
  id: string;
  label: string;
  votes: number;
  votedByMe: boolean;
}

export interface PollData {
  id: string;
  question: string;
  allowMultiple: boolean;
  totalVotes: number;
  options: PollOption[];
}

export interface MessageReplyPreview {
  id: string;
  authorId: string;
  authorName: string;
  content: string;
}

export interface ForwardedMessagePreview {
  originalMessageId: string;
  authorName: string;
  channelName?: string;
  content: string;
  createdAt: string;
}

export interface MessageThreadSummary {
  id: string;
  channelId: string;
  parentMessageId: string;
  title: string;
  createdBy: string;
  isLocked: boolean;
  replyCount: number;
  createdAt: string;
}

export interface MessageReadReceipt {
  userId: string;
  displayName: string;
  avatarUrl: string | null;
  readAt: string;
}

export interface ChatMessage {
  id: string;
  channelId?: string;
  conversationId?: string;
  threadId?: string | null;
  authorId: string;
  author: UserProfile;
  content: string;
  replyToId: string | null;
  replyTo: MessageReplyPreview | null;
  forwardedFrom?: ForwardedMessagePreview | null;
  threadSummary?: {
    id: string;
    title: string;
    replyCount: number;
    isLocked: boolean;
  } | null;
  clientNonce: string | null;
  isAnnouncement?: boolean;
  isPinned?: boolean;
  webhookName?: string | null;
  editedAt: string | null;
  deletedAt: string | null;
  createdAt: string;
  attachments: Attachment[];
  reactions: ReactionSummary[];
  poll?: PollData | null;
  readBy?: MessageReadReceipt[];
  readCount?: number;
  status?: 'sending' | 'sent' | 'failed';
}

export interface ServerWebhook {
  id: string;
  serverId: string;
  channelId: string;
  channelName?: string;
  name: string;
  token: string;
  createdBy: string;
  createdByName?: string;
  createdAt: string;
}

export interface DirectConversation {
  id: string;
  isGroup: boolean;
  name: string | null;
  avatarUrl: string | null;
  ownerId: string | null;
  archived: boolean;
  unreadCount: number;
  updatedAt: string;
  lastMessage: {
    content: string;
    authorName: string;
    createdAt: string;
  } | null;
  members: UserProfile[];
}

export interface FriendshipRecord {
  id: string;
  status: FriendshipStatus;
  direction: 'incoming' | 'outgoing' | 'accepted';
  friend: UserProfile;
  createdAt: string;
}

export interface Invitation {
  code: string;
  serverId: string;
  creatorId: string;
  creatorName?: string;
  maxUses: number | null;
  uses: number;
  expiresAt: string | null;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  type:
    | 'dm'
    | 'friend_request'
    | 'server_invite'
    | 'mention'
    | 'reply'
    | 'announcement'
    | 'voice_call'
    | 'reminder'
    | 'task_completed'
    | 'orbs_earned'
    | 'achievement_unlocked'
    | 'level_up'
    | 'market_purchase'
    | 'event_started'
    | 'special_reward';
  title: string;
  body: string;
  actorId: string | null;
  link: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface ForumPost {
  id: string;
  channelId: string;
  authorId: string;
  author: UserProfile;
  title: string;
  content: string;
  tags: string[];
  isPinned: boolean;
  isLocked: boolean;
  isFollowing: boolean;
  replyCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ForumReply {
  id: string;
  postId: string;
  authorId: string;
  author: UserProfile;
  content: string;
  createdAt: string;
  editedAt: string | null;
}

export interface ModerationLog {
  id: string;
  serverId: string;
  actorId: string;
  actorName: string;
  action: string;
  targetUserId: string | null;
  targetName: string | null;
  channelId?: string | null;
  outcome?: 'success' | 'failure';
  details: string;
  createdAt: string;
}

export interface VoiceParticipant {
  userId: string;
  channelId: string;
  profile: UserProfile;
  muted: boolean;
  deafened: boolean;
  serverMuted: boolean;
  videoEnabled: boolean;
  screenSharing: boolean;
  handRaised?: boolean;
  isSpeaker?: boolean;
  speaking: boolean;
  joinedAt?: string;
}

export interface UserSessionInfo {
  id: string;
  userAgent: string;
  createdAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

export interface ScheduledMessageItem {
  id: string;
  userId: string;
  channelId: string | null;
  conversationId: string | null;
  channelName?: string;
  content: string;
  sendAt: string;
  status: 'pending' | 'sent' | 'cancelled' | 'failed';
  sentAt: string | null;
  createdAt: string;
}

export interface ReminderItem {
  id: string;
  userId: string;
  messageId: string | null;
  channelId: string | null;
  conversationId: string | null;
  note: string;
  remindAt: string;
  notified: boolean;
  createdAt: string;
}

export type ChannelOverridePermission =
  | 'VIEW_CHANNEL'
  | 'SEND_MESSAGES'
  | 'ATTACH_FILES'
  | 'PIN_MESSAGES'
  | 'DELETE_MESSAGES'
  | 'CREATE_INVITES'
  | 'CONNECT_VOICE'
  | 'SPEAK_VOICE'
  | 'SCREEN_SHARE'
  | 'SEND_ANNOUNCEMENTS';

export interface ChannelPermissionOverride {
  channelId: string;
  roleId: string;
  allowPerms: ChannelOverridePermission[];
  denyPerms: ChannelOverridePermission[];
}

export interface AutoModConfig {
  serverId: string;
  enabled: boolean;
  blockBadWords: boolean;
  badWords: string;
  blockInvites: boolean;
  antiSpam: boolean;
  maxMentions: number;
  timeoutMinutes: number;
  welcomeEnabled: boolean;
  welcomeChannelId: string | null;
  welcomeMessage: string;
}

export interface OnboardingRoleItem {
  serverId: string;
  roleId: string;
  roleName?: string;
  roleColor?: string;
  emoji: string;
  label: string;
  description: string;
}

export interface OnboardingState {
  serverId: string;
  enabled: boolean;
  promptTitle: string;
  rulesText: string;
  roles: OnboardingRoleItem[];
  accepted: boolean;
  myRoleIds: string[];
}

export interface ServerEmoji {
  id: string;
  serverId: string;
  name: string;
  url: string;
  createdBy: string;
  createdAt: string;
}

export interface ServerSticker {
  id: string;
  serverId: string;
  name: string;
  description: string;
  tags: string;
  url: string;
  createdBy: string;
  createdAt: string;
}

export interface ServerAnalytics {
  memberCount: number;
  onlineCount: number;
  activeVoiceCount: number;
  totalMessages: number;
  messagesLast7Days: Array<{ date: string; count: number }>;
  topChannels: Array<{ id: string; name: string; count: number }>;
  topInvites: Array<{ code: string; creatorName: string; uses: number }>;
}

export interface GifResult {
  id: string;
  title: string;
  previewUrl: string;
  url: string;
  category?: string;
  tags?: string[];
}

export interface WhiteboardStroke {
  id: string;
  roomId: string;
  userId: string;
  color: string;
  size: number;
  points: Array<{ x: number; y: number }>;
}

export interface PomodoroState {
  roomId: string;
  phase: 'focus' | 'break';
  durationSeconds: number;
  remainingSeconds: number;
  running: boolean;
  updatedAt: string;
}

export type VoiceGameType =
  | 'tic_tac_toe'
  | 'rps'
  | 'dice_duel'
  | 'connect_four'
  | 'memory_match'
  | 'orbit_3d';

export interface VoiceGamePlayer {
  userId: string;
  displayName: string;
}

export interface TicTacToeGameState {
  roomId: string;
  gameType: 'tic_tac_toe';
  board: Array<'X' | 'O' | null>;
  turn: 'X' | 'O';
  players: { X: VoiceGamePlayer | null; O: VoiceGamePlayer | null };
  winner: 'X' | 'O' | 'draw' | null;
  winningLine: number[] | null;
  updatedAt: string;
}

export type RpsChoice = 'rock' | 'paper' | 'scissors';

export interface RpsGameState {
  roomId: string;
  gameType: 'rps';
  round: number;
  players: [VoiceGamePlayer | null, VoiceGamePlayer | null];
  picks: Record<string, RpsChoice | null>;
  scores: Record<string, number>;
  lastResult: string | null;
  revealed: boolean;
  updatedAt: string;
}

export interface DiceDuelGameState {
  roomId: string;
  gameType: 'dice_duel';
  rolls: Array<{ userId: string; displayName: string; roll: number; bonus: string }>;
  winnerName: string | null;
  updatedAt: string;
}

export interface ConnectFourGameState {
  roomId: string;
  gameType: 'connect_four';
  board: Array<'R' | 'Y' | null>; // 6 rows x 7 columns = 42 cells
  turn: 'R' | 'Y';
  players: { R: VoiceGamePlayer | null; Y: VoiceGamePlayer | null };
  winner: 'R' | 'Y' | 'draw' | null;
  winningCells: number[] | null;
  updatedAt: string;
}

export interface MemoryCardItem {
  id: number;
  symbol: string;
  matchedBy: string | null;
}

export interface MemoryMatchGameState {
  roomId: string;
  gameType: 'memory_match';
  cards: MemoryCardItem[];
  revealedIndices: number[];
  pendingMismatch: number[];
  players: VoiceGamePlayer[];
  turnUserId: string | null;
  scores: Record<string, number>;
  winnerNames: string[] | null;
  updatedAt: string;
}

export interface Orbit3DScoreEntry {
  userId: string;
  displayName: string;
  bestScore: number;
  rings: number;
  updatedAt: string;
}

export interface Orbit3DGameState {
  roomId: string;
  gameType: 'orbit_3d';
  entries: Orbit3DScoreEntry[];
  championName: string | null;
  updatedAt: string;
}

export type VoiceGameState =
  | TicTacToeGameState
  | RpsGameState
  | DiceDuelGameState
  | ConnectFourGameState
  | MemoryMatchGameState
  | Orbit3DGameState;

export interface PlatformAnnouncement {
  id: string;
  title: string;
  body: string;
  severity: 'info' | 'warning' | 'success' | 'critical';
  isActive: boolean;
  startsAt: string | null;
  endsAt: string | null;
  createdAt: string;
}

export interface PlatformReleaseHighlight {
  category: 'feature' | 'improvement' | 'fix' | 'security' | 'nova';
  title: string;
  description: string;
}

export interface PlatformReleaseNote {
  id: string;
  version: string;
  title: string;
  summary: string;
  highlights: PlatformReleaseHighlight[];
  isActive: boolean;
  isBuiltin?: boolean;
  createdAt: string;
}

export interface PlatformStatus {
  maintenanceMode: boolean;
  maintenanceMessage: string;
  appVersion: string;
  buildTag?: string;
  minSupportedVersion: string;
  novaTrialEnabled: boolean;
  novaTrialDays: number;
  novaMonthlyPriceLabel: string;
  novaYearlyPriceLabel: string;
  novaCheckoutNote: string;
  announcements: PlatformAnnouncement[];
  latestRelease?: PlatformReleaseNote | null;
  releases?: PlatformReleaseNote[];
  updatedAt: string;
}

export type SupportTicketCategory = 'bug' | 'account' | 'payment' | 'abuse' | 'feature' | 'other';
export type SupportTicketStatus = 'open' | 'in_review' | 'resolved' | 'closed';
export type SupportTicketPriority = 'low' | 'normal' | 'high' | 'urgent';

export interface SupportTicketReply {
  id: string;
  ticketId: string;
  authorId: string;
  authorName: string;
  authorAvatarUrl: string | null;
  isStaff: boolean;
  body: string;
  createdAt: string;
}

export interface SupportTicket {
  id: string;
  ticketCode: string;
  userId: string;
  authorName?: string;
  authorUsername?: string;
  authorEmail?: string;
  category: SupportTicketCategory;
  subject: string;
  description: string;
  attachmentUrl: string | null;
  appVersion: string;
  deviceInfo: string;
  status: SupportTicketStatus;
  priority: SupportTicketPriority;
  createdAt: string;
  updatedAt: string;
  replies?: SupportTicketReply[];
}

export interface PersonalInvite {
  code: string;
  inviterId: string;
  maxUses: number | null;
  uses: number;
  expiresAt: string | null;
  createdAt: string;
}

export interface InviteCampaign {
  id: string;
  name: string;
  description: string;
  requiredInvites: number;
  rewardType: 'nova_trial' | 'badge' | 'xp';
  rewardValue: string;
  trialDays: number;
  isActive: boolean;
  claimed?: boolean;
  claimedAt?: string | null;
  eligible?: boolean;
  createdAt: string;
}

export interface InviteStatsResponse {
  personalInvites: PersonalInvite[];
  verifiedReferralCount: number;
  pendingReferralCount: number;
  rejectedReferralCount: number;
  campaigns: InviteCampaign[];
  recentReferrals: Array<{
    id: string;
    invitedDisplayName: string;
    invitedUsername: string;
    status: 'pending' | 'verified' | 'rejected';
    createdAt: string;
  }>;
}

export interface AuditLogItem {
  id: string;
  founderUserId: string;
  founderName: string;
  action: string;
  targetType: string;
  targetId: string | null;
  details: Record<string, unknown>;
  createdAt: string;
}

export interface SystemErrorLogItem {
  id: string;
  route: string;
  method: string;
  statusCode: number;
  message: string;
  userId: string | null;
  createdAt: string;
}

export interface PaymentEventItem {
  id: string;
  userId: string | null;
  userEmail?: string | null;
  displayName?: string | null;
  provider: string;
  eventType: string;
  externalId: string | null;
  amountKurus: number;
  currency: string;
  status: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface FounderOverview {
  totalUsers: number;
  activeSessions: number;
  totalServers: number;
  totalMessages: number;
  totalDirectMessages: number;
  activeVoiceSessions: number;
  activeNovaUsers: number;
  openReports: number;
  openTickets: number;
  recentErrorsCount: number;
  verifiedReferrals: number;
  settings: PlatformStatus;
  recentAuditLogs: AuditLogItem[];
  recentErrors: SystemErrorLogItem[];
}

export interface UserSecurityKeyItem {
  id: string;
  name: string;
  keyType: 'passkey' | 'hardware_key';
  credentialIdPreview: string;
  transports: string[];
  lastUsedAt: string | null;
  createdAt: string;
}

export interface WorkspaceChannelSnapshot {
  id: string;
  parentId: string | null;
  name: string;
  topic: string;
  type: ChannelType;
  position: number;
  isPrivate: boolean;
  isStage: boolean;
  isLocked: boolean;
  slowmodeSeconds: number;
}

export interface WorkspaceRoleSnapshot {
  id: string;
  name: string;
  color: string;
  position: number;
  isDefault: boolean;
  isAdmin: boolean;
  hoist: boolean;
  mentionable: boolean;
  icon: string;
  description: string;
  isBoosterRole: boolean;
  permissions: Permission[];
}

export interface WorkspaceMemberSnapshot {
  userId: string;
  emailHash?: string;
  username: string;
  discriminator: string;
  displayName: string;
  avatarUrl: string | null;
  bannerColor?: string;
  bio?: string;
  nickname: string | null;
  serverPronouns?: string;
  serverBio?: string;
  serverAvatarFrame?: string;
  serverProfileEffect?: string;
  serverNameplateStyle?: string;
  serverDisplayNameStyle?: string;
  serverCardFrameStyle?: string;
  roleIds: string[];
  isBot: boolean;
  joinedAt: string;
}

export interface WorkspaceInviteSnapshot {
  code: string;
  maxUses: number | null;
  uses: number;
  expiresAt: string | null;
  createdAt: string;
}

export interface WorkspaceJoinedServerSnapshot {
  id: string;
  name: string;
  iconUrl: string | null;
  isOwner: boolean;
  isFavorite: boolean;
  notificationLevel?: 'all' | 'mentions' | 'muted';
}

export interface WorkspaceServerSnapshot {
  id: string;
  name: string;
  description: string;
  iconUrl: string | null;
  bannerUrl: string | null;
  accentColor: string;
  themePreset: string;
  category: string;
  customBadgeLabel: string;
  customBadgeColor: string;
  customBadgeIcon: string;
  officialBadgeKey: ServerOfficialBadgeKey;
  isDiscoverable: boolean;
  moderationLevel: 'low' | 'medium' | 'high';
  blockedWords: string;
  blockLinks: boolean;
  slowmodeSeconds: number;
  isFavorite: boolean;
  notificationLevel: 'all' | 'mentions' | 'muted';
  invitesPaused: boolean;
  raidProtection: boolean;
  requireVerifiedEmail: boolean;
  rulesChannelId: string | null;
  updatesChannelId: string | null;
  channels: WorkspaceChannelSnapshot[];
  roles: WorkspaceRoleSnapshot[];
  myRoleIds: string[];
  members?: WorkspaceMemberSnapshot[];
  bannedUserIds?: string[];
  invitations?: WorkspaceInviteSnapshot[];
  createdAt: string;
  deleted?: boolean;
  clientUpdatedAtMs?: number;
}

export interface WorkspaceConnectedAppSnapshot {
  appKey: string;
  appName: string;
  appType: 'orbit_integration' | 'oauth_app' | 'api_client';
  description: string;
  scopes: string[];
}

export interface WorkspaceSnapshot {
  snapshotAt: string;
  profile: UserProfile;
  settings: UserSettings;
  ownedServers: WorkspaceServerSnapshot[];
  joinedServers: WorkspaceJoinedServerSnapshot[];
  connectedApps: WorkspaceConnectedAppSnapshot[];
}

