import type { Timestamp } from 'firebase/firestore';

export type OrbitAvatarId = 'eclipse' | 'horizon' | 'acoustics' | 'monogram';

export type OrbitPresenceStatus = 'online' | 'idle' | 'dnd' | 'offline';

export type OrbitAuthProvider = 'google' | 'password';

export type OrbitBetaCohort = 'founding_beta' | 'open_beta';

export type BetaFeedbackCategory = 'bug' | 'feature' | 'ui';

export type OrbitAttachmentType = 'image' | 'gif' | 'voice';

export type OrbitThemeMode =
  | 'dark'
  | 'light'
  | 'midnight'
  | 'nordic_slate'
  | 'warm_espresso'
  | 'soft_linen';

export type OrbitMessageDensity = 'comfortable' | 'cozy' | 'compact';

export type OrbitBubbleRadius = 'sharp' | 'rounded' | 'pill';

export type OrbitChatThemeId =
  | 'default'
  | 'cosmic_nebula'
  | 'aurora_mint'
  | 'sunset_ember'
  | 'midnight_slate'
  | 'ocean_depth';

export type OrbitChatWallpaperId =
  | 'none'
  | 'starfield'
  | 'grid'
  | 'aurora_mesh'
  | 'dots'
  | 'custom';

export type OrbitFontFamilyId = 'jakarta' | 'outfit' | 'inter' | 'lora' | 'mono';

export type OrbitChatBubbleStyleId =
  | 'flat'
  | 'rounded_soft'
  | 'indigo_accent'
  | 'emerald_glass'
  | 'amber_warm'
  | 'rose_berry';

export type OrbitAppIconId =
  | 'mavimor'
  | 'aurora_limited'
  | 'rainbow'
  | 'midnight_prism'
  | 'color_wave'
  | 'twilight'
  | 'gothic';

export type OrbitServerTemplateId =
  | 'custom'
  | 'gaming'
  | 'school'
  | 'study'
  | 'friends'
  | 'creators'
  | 'community';

export type OrbitChannelType = 'text' | 'announcement' | 'voice' | 'rules' | 'forum' | 'media';

export type OrbitPermissionKey =
  | 'administrator'
  | 'manageServer'
  | 'manageRoles'
  | 'manageChannels'
  | 'manageMessages'
  | 'kickMembers'
  | 'mentionEveryone'
  | 'viewChannel'
  | 'sendMessages'
  | 'connectVoice'
  | 'attachFiles'
  | 'embedLinks'
  | 'addReactions'
  | 'createThreads'
  | 'pinMessages'
  | 'deleteMessages'
  | 'manageEmojis'
  | 'manageInvites';

export interface ChannelPermissionOverride {
  allow: OrbitPermissionKey[];
  deny: OrbitPermissionKey[];
}

export interface ServerRoleItem {
  id: string;
  serverId: string;
  name: string;
  color: string;
  position: number;
  permissions: OrbitPermissionKey[];
  mentionable: boolean;
  hoist: boolean;
  isDefault?: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface UserConnectionItem {
  id: string;
  platform: 'website' | 'spotify' | 'steam' | 'playstation' | 'xbox' | 'github' | 'tiktok';
  label: string;
  handle: string;
  verified: boolean;
  followersLabel?: string;
}

export interface AuthorizedAppItem {
  id: string;
  name: string;
  subtitle: string;
  badgeColor: string;
  permissions: string[];
}

export interface UserPublicProfile {
  uid: string;
  username: string;
  displayName: string;
  displayNameStyle?: string;
  avatarId: OrbitAvatarId;
  customAvatarUrl?: string;
  customBannerUrl?: string;
  status: OrbitPresenceStatus;
  bio: string;
  betaCohort?: OrbitBetaCohort;
  pronouns?: string;
  bannerStyle?: string;
  avatarFrame?: string;
  orbsBalance?: number;
  isNova?: boolean;
  customStatus?: string;
  customStatusEmoji?: string;
  customStatusExpiresAtMs?: number;
  nameplateStyle?: string;
  profileEffect?: string;
  avatarDecoration?: string;
  serverTagServerId?: string;
  serverTagLabel?: string;
  boardNote?: string;
  connections?: UserConnectionItem[];
  wishlistIds?: string[];
  showBadges?: boolean;
  isDeactivated?: boolean;
  activityTags?: string[];
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface UserPrivateAccount {
  uid: string;
  email: string;
  birthDate: string;
  authProvider: OrbitAuthProvider;
  inviteCode?: string;
  acceptedTermsAt: Timestamp;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface OrbitUserSettings {
  uid: string;
  appearance: {
    sameAsDevice: boolean;
    theme: OrbitThemeMode;
    syncAcrossSessions: boolean;
    dmPreviewMode: 'all' | 'unread' | 'none';
    showGamesInAutocomplete: boolean;
    showFavoritesServer: boolean;
    showDmActivityCards: boolean;
    chatTheme?: OrbitChatThemeId;
    chatWallpaper?: OrbitChatWallpaperId;
    chatWallpaperCustomUrl?: string;
    chatWallpaperDim?: number;
    chatWallpaperBlur?: number;
    fontFamily?: OrbitFontFamilyId;
    chatBubbleStyle?: OrbitChatBubbleStyleId;
    messageDensity?: OrbitMessageDensity;
    bubbleRadius?: OrbitBubbleRadius;
  };
  voice: {
    inputMode: 'voice_activity' | 'push_to_talk';
    autoSensitivity: boolean;
    manualSensitivity: number;
    outputVolume: number;
    soundboardVolume: number;
    noiseSuppression: 'krisp' | 'standard' | 'none';
    echoCancellation: boolean;
    streamDucking: boolean;
    autoGainControl: boolean;
    advancedVoiceActivity: boolean;
    hideStreamPreviews: boolean;
    voiceInputDeviceId?: string;
    voiceOutputDeviceId?: string;
    voiceJoinLeaveSounds?: boolean;
  };
  chat: {
    showLinkedMedia: boolean;
    showUploadedMedia: boolean;
    showImageDescriptions: boolean;
    saveCameraToDevice: boolean;
    videoUploadQuality: 'best' | 'standard' | 'saver';
    dataSaverMode: boolean;
    showEmbeds: boolean;
    showEmojiReactions: boolean;
    autoConvertEmoticons: boolean;
    showEmojiSuggestions: boolean;
    spoilerMode: 'click' | 'always' | 'moderated';
    stickersInAutocomplete: boolean;
    swipeAction: 'reply' | 'reply_pin';
    doubleTapToReact: boolean;
    doubleTapEmoji: string;
    syncChatSettings: boolean;
  };
  typing: {
    emojis: [string, string, string];
    animation: 'none' | 'pulse' | 'orbit' | 'bounce';
    formatText: string;
  };
  notifications: {
    allDisabled?: boolean;
    pushEnabled: boolean;
    inAppNotifications: boolean;
    systemNotifications: boolean;
    soundEnabled?: boolean;
    dmMessages?: boolean;
    groupMessages?: boolean;
    replyNotifications?: boolean;
    mentionNotifications?: boolean;
    friendAlerts?: boolean;
    adminAlerts?: boolean;
    integratePhoneCalls: boolean;
    reactionNotifications: 'all' | 'dm' | 'never';
    marketingEmails: boolean;
    communityActivityAlerts: boolean;
    highlightsEnabled: boolean;
    friendStreamAlerts: boolean;
    friendAnniversaryAlerts: boolean;
    voiceActivityAlerts: boolean;
    friendsOnlineAlerts: boolean;
    statusUpdates: boolean;
    friendGameActivity: boolean;
    profileUpdates: boolean;
    quietHoursEnabled?: boolean;
    quietHoursStart?: string;
    quietHoursEnd?: string;
  };
  accessibility: {
    reducedMotion: boolean;
    highContrastText: boolean;
    largeFontScale: boolean;
  };
  language: string;
  browser: {
    openLinksInApp: boolean;
    preheatPreviews: boolean;
  };
  privacy: OrbitPrivacySettings;
  appIcon: OrbitAppIconId;
  advanced: {
    developerMode: boolean;
    launchPadMode: 'fullscreen' | 'right_edge' | 'pull_tab' | 'disabled';
  };
  connections: UserConnectionItem[];
  authorizedApps: AuthorizedAppItem[];
}

export interface OrbitPrivacySettings {
  dmPrivacy: 'everyone' | 'friends_and_servers' | 'friends_only';
  friendRequestPrivacy: 'everyone' | 'mutual_servers' | 'nobody';
  showActivityStatus: boolean;
  allowReadReceipts: boolean;
  explicitMediaFilter: 'blur' | 'block' | 'off';
  linkWarning: boolean;
  discoverableByUsername: boolean;
  analyticsOptIn: boolean;
}

export interface UserPersonalNote {
  ownerUid: string;
  targetUid: string;
  note: string;
  ignored: boolean;
  blocked: boolean;
  isFriend: boolean;
  updatedAt?: Timestamp | null;
}

export interface JoinedServerRef {
  uid: string;
  serverId: string;
  name: string;
  initials: string;
  iconColor: string;
  iconUrl?: string;
  bannerStyle?: string;
  bannerUrl?: string;
  template: string;
  role: 'owner' | 'admin' | 'member';
  isVerified?: boolean;
  unreadCount?: number;
  muted?: boolean;
  showAllChannels?: boolean;
  hideMutedChannels?: boolean;
  allowDms?: boolean;
  allowMessageRequests?: boolean;
  favoriteChannelIds?: string[];
  pinnedChannelIds?: string[];
  mutedChannelIds?: string[];
  channelNotifications?: Record<string, 'all' | 'mentions' | 'muted'>;
  joinedAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface OrbitServer {
  id: string;
  name: string;
  initials: string;
  iconColor: string;
  iconUrl?: string;
  bannerStyle?: string;
  bannerUrl?: string;
  template: string;
  ownerUid: string;
  isDiscoverable: boolean;
  isVerified: boolean;
  verificationLevel?: 'none' | 'low' | 'medium' | 'high';
  defaultNotifications?: 'all' | 'mentions';
  boostLevel: number;
  memberCount: number;
  onlineCount: number;
  description: string;
  inviteCode: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ServerMemberItem {
  uid: string;
  serverId: string;
  username: string;
  displayName: string;
  displayNameStyle?: string;
  nickname?: string;
  serverBio?: string;
  serverPronouns?: string;
  serverBannerStyle?: string;
  serverBannerUrl?: string;
  serverNameplate?: string;
  serverAvatarId?: OrbitAvatarId;
  serverAvatarUrl?: string;
  customAvatarUrl?: string;
  avatarId: OrbitAvatarId;
  avatarFrame?: string;
  avatarDecoration?: string;
  status: OrbitPresenceStatus;
  role: 'owner' | 'admin' | 'member';
  roleIds?: string[];
  voiceChannelId?: string;
  voiceMuted?: boolean;
  voiceDeafened?: boolean;
  voiceJoinedAtMs?: number;
  isSpeaking?: boolean;
  joinedAt?: Timestamp | null;
}

export interface ServerCategoryItem {
  id: string;
  serverId: string;
  name: string;
  position: number;
  permissionOverrides?: Record<string, ChannelPermissionOverride>;
  createdAt?: Timestamp | null;
}

export interface ServerChannelItem {
  id: string;
  serverId: string;
  categoryId: string;
  name: string;
  topic: string;
  type: OrbitChannelType;
  position: number;
  isPrivate: boolean;
  slowmodeSeconds?: number;
  threadAutoArchiveMinutes?: number;
  permissionOverrides?: Record<string, ChannelPermissionOverride>;
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ChannelMessageItem {
  id: string;
  serverId: string;
  channelId: string;
  authorUid: string;
  authorName: string;
  authorUsername: string;
  authorAvatarId: OrbitAvatarId;
  content: string;
  attachmentType?: OrbitAttachmentType;
  attachmentUrl?: string;
  attachmentName?: string;
  attachmentDurationSec?: number;
  attachmentWaveform?: number[];
  replyTargetId?: string;
  replyPreview?: string;
  forwardedFrom?: string;
  mentions?: string[];
  pinned: boolean;
  isSpoiler: boolean;
  reactions: Record<string, number>;
  reactionUsers?: Record<string, string[]>;
  threadCount?: number;
  threadClosed?: boolean;
  threadParticipantUids?: string[];
  lastThreadAt?: Timestamp | null;
  editedAt?: Timestamp | null;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ThreadMessageItem {
  id: string;
  serverId: string;
  channelId: string;
  parentMessageId: string;
  authorUid: string;
  authorName: string;
  authorUsername: string;
  authorAvatarId: OrbitAvatarId;
  content: string;
  createdAt?: Timestamp | null;
}

export interface ServerEventItem {
  id: string;
  serverId: string;
  title: string;
  description: string;
  locationLabel: string;
  startsAtLabel: string;
  createdBy: string;
  createdAt?: Timestamp | null;
}

export interface ServerInviteItem {
  code: string;
  serverId: string;
  serverName: string;
  serverInitials: string;
  iconColor: string;
  iconUrl?: string;
  bannerStyle?: string;
  bannerUrl?: string;
  template: string;
  verified: boolean;
  onlineCount: number;
  memberCount: number;
  expiresAtMs?: number | null;
  maxUses?: number | null;
  usesCount?: number;
  createdBy: string;
  createdAt?: Timestamp | null;
}

export interface ServerEmojiItem {
  id: string;
  serverId: string;
  name: string;
  imageUrl: string;
  createdBy: string;
  createdAt?: Timestamp | null;
}

export interface SavedBookmarkItem {
  id: string;
  ownerUid: string;
  sourceType: 'channel' | 'dm' | 'group';
  serverId?: string;
  channelId?: string;
  channelName?: string;
  threadId?: string;
  groupId?: string;
  groupName?: string;
  messageId: string;
  authorName: string;
  contentPreview: string;
  createdAt?: Timestamp | null;
}

export interface MessageReminderItem {
  id: string;
  ownerUid: string;
  sourceType: 'channel' | 'dm' | 'group';
  serverId?: string;
  channelId?: string;
  channelName?: string;
  threadId?: string;
  groupId?: string;
  groupName?: string;
  messageId: string;
  authorName: string;
  contentPreview: string;
  customNote?: string;
  remindAtMs: number;
  completed: boolean;
  createdAt?: Timestamp | null;
}

export interface DmParticipantMeta {
  uid: string;
  username: string;
  displayName: string;
  avatarId: OrbitAvatarId;
  customAvatarUrl?: string;
  status: OrbitPresenceStatus;
  bannerStyle?: string;
  avatarFrame?: string;
  tag?: string;
}

export interface DmThreadItem {
  id: string;
  participantUids: string[];
  participantProfiles: Record<string, DmParticipantMeta>;
  lastMessage: string;
  lastSenderUid: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface DmMessageItem {
  id: string;
  threadId: string;
  participantUids: string[];
  authorUid: string;
  authorName: string;
  authorAvatarId: OrbitAvatarId;
  content: string;
  attachmentType?: OrbitAttachmentType;
  attachmentUrl?: string;
  attachmentName?: string;
  attachmentDurationSec?: number;
  attachmentWaveform?: number[];
  forwardedFrom?: string;
  isSpoiler: boolean;
  reactions: Record<string, number>;
  reactionUsers?: Record<string, string[]>;
  editedAt?: Timestamp | null;
  createdAt?: Timestamp | null;
}

export interface GroupChatItem {
  id: string;
  name: string;
  initials: string;
  iconColor: string;
  photoUrl?: string;
  ownerUid: string;
  memberUids: string[];
  memberProfiles: Record<string, DmParticipantMeta>;
  lastMessage: string;
  lastSenderUid: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface GroupChatMessageItem {
  id: string;
  groupId: string;
  memberUids: string[];
  authorUid: string;
  authorName: string;
  authorUsername?: string;
  authorAvatarId: OrbitAvatarId;
  authorCustomAvatarUrl?: string;
  content: string;
  attachmentType?: OrbitAttachmentType;
  attachmentUrl?: string;
  attachmentName?: string;
  attachmentDurationSec?: number;
  attachmentWaveform?: number[];
  replyTargetId?: string;
  replyPreview?: string;
  forwardedFrom?: string;
  isSpoiler: boolean;
  reactions: Record<string, number>;
  reactionUsers?: Record<string, string[]>;
  editedAt?: Timestamp | null;
  createdAt?: Timestamp | null;
}

export type RtcRoomType = 'voice_channel' | 'group_call' | 'dm_call';

export interface RtcParticipantDoc {
  uid: string;
  roomId: string;
  roomType: RtcRoomType;
  serverId?: string;
  channelId?: string;
  groupId?: string;
  dmThreadId?: string;
  displayName: string;
  avatarId: OrbitAvatarId;
  customAvatarUrl?: string;
  muted: boolean;
  deafened: boolean;
  speaking: boolean;
  screenSharing: boolean;
  joinedAtMs: number;
  updatedAt?: Timestamp | null;
}

export interface RtcSignalDoc {
  id: string;
  roomId: string;
  fromUid: string;
  toUid: string;
  type: 'offer' | 'answer' | 'ice' | 'bye';
  sdp?: string;
  candidate?: string;
  createdAt?: Timestamp | null;
}

export interface BetaFeedbackItem {
  id: string;
  uid: string;
  username: string;
  category: BetaFeedbackCategory;
  title: string;
  details: string;
  status: 'submitted' | 'reviewed';
  createdAt: Timestamp | null;
}

export type OrbitNotificationType =
  | 'dm'
  | 'group_message'
  | 'channel_message'
  | 'reply'
  | 'reaction'
  | 'friend_add'
  | 'friend_accept'
  | 'mention'
  | 'announcement'
  | 'event'
  | 'voice_call'
  | 'admin_notice';

export interface OrbitNotificationItem {
  id: string;
  recipientUid: string;
  senderUid: string;
  senderName: string;
  senderUsername?: string;
  senderAvatarId: OrbitAvatarId;
  senderCustomAvatarUrl?: string;
  type: OrbitNotificationType;
  title: string;
  body: string;
  dedupeKey: string;
  read: boolean;
  serverId?: string;
  serverName?: string;
  channelId?: string;
  channelName?: string;
  groupId?: string;
  groupName?: string;
  dmThreadId?: string;
  messageId?: string;
  emoji?: string;
  targetUrl: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type OrbitPushPlatform = 'web' | 'android_web' | 'desktop_web';

export interface OrbitPushTokenRecord {
  id: string;
  uid: string;
  token: string;
  platform: OrbitPushPlatform;
  userAgent: string;
  permission: 'granted' | 'default' | 'denied';
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type SafetyReportTargetType = 'message' | 'user' | 'server';

export type SafetyReportCategory =
  | 'spam'
  | 'harassment'
  | 'inappropriate'
  | 'raid'
  | 'other';

export interface SafetyReportItem {
  id: string;
  reporterUid: string;
  reporterUsername: string;
  targetType: SafetyReportTargetType;
  targetId: string;
  targetLabel: string;
  serverId?: string;
  channelId?: string;
  category: SafetyReportCategory;
  details: string;
  status: 'submitted';
  createdAt?: Timestamp | null;
}

export interface PendingRegistrationDraft {
  email: string;
  username?: string;
  displayName?: string;
  birthDate?: string;
  avatarId?: OrbitAvatarId;
  customAvatarUrl?: string;
  customBannerUrl?: string;
  bannerStyle?: string;
  bio?: string;
  inviteCode: string;
  betaCohort: OrbitBetaCohort;
  authProvider: OrbitAuthProvider;
  acceptedTerms?: boolean;
}

export interface BetaCohortStats {
  id: string;
  totalUsers: number;
  foundingBetaCount: number;
  openBetaCount: number;
  updatedAt?: Timestamp | null;
}

export interface BetaBadgeHolder {
  uid: string;
  username: string;
  displayName: string;
  avatarId: OrbitAvatarId;
  betaCohort: OrbitBetaCohort;
  awardedAt?: Timestamp | null;
}

export interface BugContributorItem {
  uid: string;
  username: string;
  displayName: string;
  avatarId: OrbitAvatarId;
  betaCohort: OrbitBetaCohort;
  reportCount: number;
  lastCategory: BetaFeedbackCategory;
  lastReportTitle: string;
  awardedAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export const SERVER_ICON_PRESETS = [
  { id: 'from-indigo-600 to-violet-700', label: 'Mavimor Nebula' },
  { id: 'from-violet-600 to-fuchsia-600', label: 'Kozmik Mor' },
  { id: 'from-emerald-600 to-teal-700', label: 'Zümrüt Yörünge' },
  { id: 'from-sky-500 to-blue-700', label: 'Okyanus Mavisi' },
  { id: 'from-amber-500 to-orange-600', label: 'Güneş Altını' },
  { id: 'from-rose-500 to-pink-600', label: 'Kızıl Yıldız' },
  { id: 'from-slate-700 to-zinc-900', label: 'Gece Karbon' },
] as const;

export const VALID_FOUNDING_BETA_CODES = ['ORBIT2026', 'KURUCU', 'ORBITBETA', 'YORUNGE'] as const;

export const ORBIT_AVATAR_ASSETS: Record<
  Exclude<OrbitAvatarId, 'monogram'>,
  { label: string; src: string }
> = {
  eclipse: {
    label: 'Tutulma',
    src: '/src/assets/images/orbit_avatar_eclipse_1796247502005.jpg',
  },
  horizon: {
    label: 'Ufuk',
    src: '/src/assets/images/orbit_avatar_horizon_1796247502054.jpg',
  },
  acoustics: {
    label: 'Akustik',
    src: '/src/assets/images/orbit_avatar_acoustics_1796247503482.jpg',
  },
};

export const ORBIT_STATUS_META: Record<
  OrbitPresenceStatus,
  { label: string; dotClass: string; description: string }
> = {
  online: {
    label: 'Çevrimiçi',
    dotClass: 'bg-emerald-500',
    description: 'Sesli odalara ve mesajlara açık',
  },
  idle: {
    label: 'Boşta',
    dotClass: 'bg-amber-500',
    description: 'Şu anda aktif değil',
  },
  dnd: {
    label: 'Rahatsız Etmeyin',
    dotClass: 'bg-rose-500',
    description: 'Bildirimler sessize alındı',
  },
  offline: {
    label: 'Görünmez',
    dotClass: 'bg-slate-500',
    description: 'Diğer üyelere çevrimdışı görünür',
  },
};

export function createDefaultOrbitSettings(uid: string): OrbitUserSettings {
  return {
    uid,
    appearance: {
      sameAsDevice: false,
      theme: 'dark',
      syncAcrossSessions: true,
      dmPreviewMode: 'all',
      showGamesInAutocomplete: true,
      showFavoritesServer: true,
      showDmActivityCards: true,
      chatTheme: 'default',
      chatWallpaper: 'none',
      chatWallpaperCustomUrl: '',
      chatWallpaperDim: 35,
      chatWallpaperBlur: 0,
      fontFamily: 'jakarta',
      chatBubbleStyle: 'flat',
      messageDensity: 'cozy',
      bubbleRadius: 'rounded',
    },
    voice: {
      inputMode: 'voice_activity',
      autoSensitivity: true,
      manualSensitivity: 48,
      outputVolume: 72,
      soundboardVolume: 90,
      noiseSuppression: 'krisp',
      echoCancellation: true,
      streamDucking: true,
      autoGainControl: true,
      advancedVoiceActivity: true,
      hideStreamPreviews: false,
      voiceInputDeviceId: '',
      voiceOutputDeviceId: '',
      voiceJoinLeaveSounds: true,
    },
    chat: {
      showLinkedMedia: true,
      showUploadedMedia: true,
      showImageDescriptions: false,
      saveCameraToDevice: true,
      videoUploadQuality: 'standard',
      dataSaverMode: false,
      showEmbeds: true,
      showEmojiReactions: true,
      autoConvertEmoticons: true,
      showEmojiSuggestions: true,
      spoilerMode: 'click',
      stickersInAutocomplete: false,
      swipeAction: 'reply',
      doubleTapToReact: true,
      doubleTapEmoji: '❤️',
      syncChatSettings: true,
    },
    typing: {
      emojis: ['🪐', '⚡', '✨'],
      animation: 'pulse',
      formatText: 'yazıyor...',
    },
    notifications: {
      allDisabled: false,
      pushEnabled: false,
      inAppNotifications: true,
      systemNotifications: true,
      soundEnabled: true,
      dmMessages: true,
      groupMessages: true,
      replyNotifications: true,
      mentionNotifications: true,
      friendAlerts: true,
      adminAlerts: true,
      integratePhoneCalls: true,
      reactionNotifications: 'all',
      marketingEmails: false,
      communityActivityAlerts: true,
      highlightsEnabled: true,
      friendStreamAlerts: true,
      friendAnniversaryAlerts: true,
      voiceActivityAlerts: true,
      friendsOnlineAlerts: true,
      statusUpdates: true,
      friendGameActivity: true,
      profileUpdates: true,
      quietHoursEnabled: false,
      quietHoursStart: '23:00',
      quietHoursEnd: '08:00',
    },
    accessibility: {
      reducedMotion: false,
      highContrastText: false,
      largeFontScale: false,
    },
    language: 'tr',
    browser: {
      openLinksInApp: true,
      preheatPreviews: true,
    },
    privacy: {
      dmPrivacy: 'friends_and_servers',
      friendRequestPrivacy: 'everyone',
      showActivityStatus: true,
      allowReadReceipts: true,
      explicitMediaFilter: 'blur',
      linkWarning: true,
      discoverableByUsername: true,
      analyticsOptIn: false,
    },
    appIcon: 'aurora_limited',
    advanced: {
      developerMode: false,
      launchPadMode: 'disabled',
    },
    connections: [
      {
        id: 'conn-orbit',
        platform: 'website',
        label: 'orbit.chat',
        handle: 'orbitchat.ai.studio',
        verified: true,
      },
    ],
    authorizedApps: [],
  };
}

export const ORBIT_AVATAR_DECORATION_PRESETS = [
  { id: 'none', label: 'Yok', description: 'Ek avatar halkası olmadan sade görünüm' },
  { id: 'planet_ring', label: 'Yörünge Halkası', description: 'Avatar etrafında parlayan kozmik halka' },
  { id: 'star_crown', label: 'Yıldız Işığı', description: 'Köşede parıldayan çift yıldız vurgu rozeti' },
  { id: 'cyber_halo', label: 'Nebula Halesi', description: 'Çift katmanlı neon mor-mavi aura' },
] as const;

export const ORBIT_PROFILE_EFFECT_PRESETS = [
  { id: 'none', label: 'Yok', description: 'Standart profil kartı arka planı' },
  { id: 'starfall', label: 'Yıldız Yağmuru', description: 'Profil başlığında zarif parıldayan yıldızlar' },
  { id: 'aurora_shimmer', label: 'Aurora Işıltısı', description: 'Üst afiş üzerinde yumuşak kuzey ışıkları' },
  { id: 'orbit_sparks', label: 'Kozmik Kıvılcım', description: 'Mor ve camgöbeği parçacık parlaklığı' },
] as const;

export const ORBIT_AVATAR_FRAME_PRESETS = [
  { id: 'none', label: 'Yok' },
  { id: 'orbit_pulse', label: 'Yörünge' },
  { id: 'nova_gold', label: 'Nova Altın' },
  { id: 'azure_flame', label: 'Mavi Alev' },
  { id: 'aurora_prism', label: 'Aurora' },
] as const;

export const ORBIT_NAMEPLATE_PRESETS = [
  {
    id: 'none',
    label: 'Yok',
    subtitle: 'Standart kullanıcı paneli',
  },
  {
    id: 'starlight_black',
    label: 'Siyah Yıldız Yağmuru',
    subtitle: 'Gece gökyüzü, hilal ve yıldız dokusu',
  },
  {
    id: 'aurora_mist',
    label: 'Aurora Bulutsu',
    subtitle: 'Zümrüt ve mor geçişli uzay şeridi',
  },
  {
    id: 'orbit_grid',
    label: 'Gece Yörüngesi',
    subtitle: 'Derin mor nebula parıltısı',
  },
] as const;

export const ORBIT_BANNER_PRESETS = [
  { id: 'nebula', label: 'Nebula', grad: 'from-indigo-700 via-violet-700 to-slate-900' },
  { id: 'azure', label: 'Okyanus', grad: 'from-sky-500 via-blue-700 to-slate-900' },
  { id: 'aurora', label: 'Aurora', grad: 'from-emerald-600 via-teal-700 to-indigo-950' },
  { id: 'gold', label: 'Altın', grad: 'from-amber-500 via-orange-600 to-slate-900' },
  { id: 'carbon', label: 'Karbon', grad: 'from-zinc-700 via-slate-800 to-zinc-950' },
] as const;

export type OrbitDisplayNameStyleId =
  | 'default'
  | 'aurora_gradient'
  | 'classic_serif'
  | 'cyber_mono'
  | 'solar_gold'
  | 'neon_violet';

export const ORBIT_DISPLAY_NAME_STYLES: ReadonlyArray<{
  id: OrbitDisplayNameStyleId;
  label: string;
  subtitle: string;
  className: string;
}> = [
  {
    id: 'default',
    label: 'Standart',
    subtitle: 'Klasik Orbit görünümü',
    className: '',
  },
  {
    id: 'aurora_gradient',
    label: 'Aurora Geçişi',
    subtitle: 'Camgöbeği ve mor nebula geçişi',
    className: 'orbit-name-style-aurora font-extrabold',
  },
  {
    id: 'classic_serif',
    label: 'Klasik Serif',
    subtitle: 'Zarif editoryal yazı tipi',
    className: 'orbit-name-style-serif font-serif tracking-wide font-semibold',
  },
  {
    id: 'cyber_mono',
    label: 'Siber Mono',
    subtitle: 'Teknik terminal tipografisi',
    className: 'orbit-name-style-mono font-mono tracking-tight font-semibold',
  },
  {
    id: 'solar_gold',
    label: 'Güneş Altını',
    subtitle: 'Sıcak altın & amber parıltı',
    className: 'orbit-name-style-gold font-extrabold',
  },
  {
    id: 'neon_violet',
    label: 'Neon Mor',
    subtitle: 'Canlı mor & pembe vurgu',
    className: 'orbit-name-style-violet font-extrabold',
  },
];

export const ORBIT_APP_THEMES: ReadonlyArray<{
  id: OrbitThemeMode;
  label: string;
  subtitle: string;
  railHex: string;
  sidebarHex: string;
  surfaceHex: string;
  textHex: string;
  accentHex: string;
}> = [
  {
    id: 'dark',
    label: 'Koyu Grafit',
    subtitle: 'Dengeli varsayılan Orbit koyu teması',
    railHex: '#1E1F22',
    sidebarHex: '#2B2D31',
    surfaceHex: '#313338',
    textHex: '#F2F3F5',
    accentHex: '#5865F2',
  },
  {
    id: 'midnight',
    label: 'Gece (OLED)',
    subtitle: 'Derin siyah yüksek kontrastlı gece modu',
    railHex: '#000000',
    sidebarHex: '#111216',
    surfaceHex: '#14151A',
    textHex: '#F2F3F5',
    accentHex: '#5865F2',
  },
  {
    id: 'nordic_slate',
    label: 'Nordik Arduvaz',
    subtitle: 'Serin lacivert ve buz mavisi vurgular',
    railHex: '#0D1219',
    sidebarHex: '#141B25',
    surfaceHex: '#1B2432',
    textHex: '#E2E8F0',
    accentHex: '#0284C7',
  },
  {
    id: 'warm_espresso',
    label: 'Sıcak Espresso',
    subtitle: 'Kahve ve kehribar tonlarında sıcak arayüz',
    railHex: '#13100E',
    sidebarHex: '#1B1613',
    surfaceHex: '#241E1A',
    textHex: '#F5EFEA',
    accentHex: '#B45309',
  },
  {
    id: 'light',
    label: 'Aydınlık',
    subtitle: 'Gündüz kullanımı için net açık tema',
    railHex: '#E3E5E8',
    sidebarHex: '#F2F3F5',
    surfaceHex: '#FFFFFF',
    textHex: '#0B0C0E',
    accentHex: '#4752C4',
  },
  {
    id: 'soft_linen',
    label: 'Yumuşak Keten',
    subtitle: 'Göz yormayan sıcak krem açık tema',
    railHex: '#E6E0D4',
    sidebarHex: '#EFEAE0',
    surfaceHex: '#FAF7F2',
    textHex: '#1C1917',
    accentHex: '#B45309',
  },
];

export const ORBIT_MESSAGE_DENSITIES: ReadonlyArray<{
  id: OrbitMessageDensity;
  label: string;
  subtitle: string;
}> = [
  { id: 'comfortable', label: 'Rahat', subtitle: 'Geniş nefes alan satır aralığı' },
  { id: 'cozy', label: 'Dengeli', subtitle: 'Varsayılan Orbit okuma ritmi' },
  { id: 'compact', label: 'Sıkı', subtitle: 'Ekranda daha fazla mesaj satırı' },
];

export const ORBIT_BUBBLE_RADII: ReadonlyArray<{
  id: OrbitBubbleRadius;
  label: string;
  radiusPx: number;
}> = [
  { id: 'sharp', label: 'Keskin', radiusPx: 6 },
  { id: 'rounded', label: 'Yumuşak', radiusPx: 14 },
  { id: 'pill', label: 'Yuvarlak', radiusPx: 20 },
];

export const ORBIT_APPEARANCE_PRESETS: ReadonlyArray<{
  id: string;
  label: string;
  subtitle: string;
  theme: OrbitThemeMode;
  chatTheme: OrbitChatThemeId;
  wallpaper: OrbitChatWallpaperId;
  fontFamily: OrbitFontFamilyId;
  chatBubbleStyle: OrbitChatBubbleStyleId;
  bubbleRadius: OrbitBubbleRadius;
  messageDensity: OrbitMessageDensity;
}> = [
  {
    id: 'orbit_classic',
    label: 'Klasik Orbit',
    subtitle: 'Grafit zemin, dengeli akış ve Jakarta tipografi',
    theme: 'dark',
    chatTheme: 'default',
    wallpaper: 'none',
    fontFamily: 'jakarta',
    chatBubbleStyle: 'flat',
    bubbleRadius: 'rounded',
    messageDensity: 'cozy',
  },
  {
    id: 'nebula_studio',
    label: 'Kozmik Stüdyo',
    subtitle: 'OLED gece modu, yıldız tarlası ve çivit balonlar',
    theme: 'midnight',
    chatTheme: 'cosmic_nebula',
    wallpaper: 'starfield',
    fontFamily: 'outfit',
    chatBubbleStyle: 'indigo_accent',
    bubbleRadius: 'rounded',
    messageDensity: 'cozy',
  },
  {
    id: 'nordic_focus',
    label: 'Nordik Odak',
    subtitle: 'Arduvaz zemin, teknik ızgara ve Inter okuma',
    theme: 'nordic_slate',
    chatTheme: 'ocean_depth',
    wallpaper: 'grid',
    fontFamily: 'inter',
    chatBubbleStyle: 'rounded_soft',
    bubbleRadius: 'sharp',
    messageDensity: 'compact',
  },
  {
    id: 'linen_editorial',
    label: 'Keten Editoryal',
    subtitle: 'Sıcak açık keten zemin ve Lora serif yazı tipi',
    theme: 'soft_linen',
    chatTheme: 'default',
    wallpaper: 'dots',
    fontFamily: 'lora',
    chatBubbleStyle: 'rounded_soft',
    bubbleRadius: 'rounded',
    messageDensity: 'comfortable',
  },
];

export const ORBIT_CHAT_THEMES: ReadonlyArray<{
  id: OrbitChatThemeId;
  label: string;
  subtitle: string;
  swatchClass: string;
  previewBg: string;
  previewAccent: string;
}> = [
  {
    id: 'default',
    label: 'Klasik Orbit',
    subtitle: 'Ana uygulama temasıyla birebir uyumlu yüzey',
    swatchClass: 'from-slate-700 to-slate-900',
    previewBg: 'linear-gradient(135deg, #2B2D31 0%, #1E1F22 100%)',
    previewAccent: '#5865F2',
  },
  {
    id: 'cosmic_nebula',
    label: 'Kozmik Nebula',
    subtitle: 'Mor ve çivit mavi tonlu sohbet derinliği',
    swatchClass: 'from-indigo-600 to-violet-800',
    previewBg: 'linear-gradient(135deg, #312E81 0%, #1E1B4B 100%)',
    previewAccent: '#818CF8',
  },
  {
    id: 'aurora_mint',
    label: 'Aurora Nane',
    subtitle: 'Zümrüt yeşili ve okyanus serinliği',
    swatchClass: 'from-emerald-600 to-teal-800',
    previewBg: 'linear-gradient(135deg, #065F46 0%, #0F2924 100%)',
    previewAccent: '#34D399',
  },
  {
    id: 'sunset_ember',
    label: 'Gün Batımı',
    subtitle: 'Sıcak amber, kehribar ve yakut vurgusu',
    swatchClass: 'from-amber-600 to-rose-700',
    previewBg: 'linear-gradient(135deg, #9A3412 0%, #4C1D24 100%)',
    previewAccent: '#F59E0B',
  },
  {
    id: 'midnight_slate',
    label: 'Derin Gece',
    subtitle: 'Yüksek odaklı düşük parlamalı koyu yüzey',
    swatchClass: 'from-zinc-800 to-neutral-950',
    previewBg: 'linear-gradient(135deg, #18181B 0%, #09090B 100%)',
    previewAccent: '#94A3B8',
  },
  {
    id: 'ocean_depth',
    label: 'Derin Okyanus',
    subtitle: 'Camgöbeği ve safir mavisi vurgular',
    swatchClass: 'from-sky-600 to-blue-900',
    previewBg: 'linear-gradient(135deg, #075985 0%, #0F172A 100%)',
    previewAccent: '#38BDF8',
  },
];

export const ORBIT_CHAT_WALLPAPERS: ReadonlyArray<{
  id: OrbitChatWallpaperId;
  label: string;
  subtitle: string;
}> = [
  { id: 'none', label: 'Düz Yüzey', subtitle: 'Desensiz sade sohbet alanı' },
  { id: 'starfield', label: 'Yıldız Tarlası', subtitle: 'İnce yıldız noktaları ve kozmik derinlik' },
  { id: 'grid', label: 'Teknik Izgara', subtitle: 'İnce geometrik piksel kılavuz çizgileri' },
  { id: 'aurora_mesh', label: 'Aurora Işıltısı', subtitle: 'Yumuşak renk katmanlı arka plan dokusu' },
  { id: 'dots', label: 'Nokta Dokusu', subtitle: 'Minimalist mikro nokta deseni' },
  { id: 'custom', label: 'Özel Görsel', subtitle: 'Cihazından seçtiğin duvar kâğıdı' },
];

export const ORBIT_FONT_FAMILIES: ReadonlyArray<{
  id: OrbitFontFamilyId;
  label: string;
  subtitle: string;
  previewFont: string;
}> = [
  {
    id: 'jakarta',
    label: 'Plus Jakarta Sans',
    subtitle: 'Varsayılan dengeli Orbit yazı tipi',
    previewFont: '"Plus Jakarta Sans", system-ui, sans-serif',
  },
  {
    id: 'outfit',
    label: 'Outfit Modern',
    subtitle: 'Geometrik ve enerjik başlık uyumu',
    previewFont: '"Outfit", "Plus Jakarta Sans", system-ui, sans-serif',
  },
  {
    id: 'inter',
    label: 'Inter Okuma',
    subtitle: 'Uzun sohbetler için yüksek okunabilirlik',
    previewFont: '"Inter", system-ui, sans-serif',
  },
  {
    id: 'lora',
    label: 'Lora Editoryal',
    subtitle: 'Sıcak ve klasik serif tipografi',
    previewFont: '"Lora", Georgia, serif',
  },
  {
    id: 'mono',
    label: 'JetBrains Mono',
    subtitle: 'Geliştirici dostu eşit aralıklı yazı tipi',
    previewFont: '"JetBrains Mono", ui-monospace, monospace',
  },
];

export const ORBIT_CHAT_BUBBLE_STYLES: ReadonlyArray<{
  id: OrbitChatBubbleStyleId;
  label: string;
  subtitle: string;
  previewBg: string;
}> = [
  {
    id: 'flat',
    label: 'Klasik Akış',
    subtitle: 'Balonsuz temiz mesaj satırları',
    previewBg: 'bg-slate-700/60 border border-white/10',
  },
  {
    id: 'rounded_soft',
    label: 'Yumuşak Balon',
    subtitle: 'Nötr tonlu belirgin sohbet balonları',
    previewBg: 'bg-slate-600/80 border border-white/15',
  },
  {
    id: 'indigo_accent',
    label: 'Orbit Çivit',
    subtitle: 'Kendi mesajlarında çivit mavisi baloncuk',
    previewBg: 'bg-indigo-600 text-white',
  },
  {
    id: 'emerald_glass',
    label: 'Zümrüt Cam',
    subtitle: 'Doğal zümrüt yeşili vurgulu balonlar',
    previewBg: 'bg-emerald-700 text-white',
  },
  {
    id: 'amber_warm',
    label: 'Sıcak Kehribar',
    subtitle: 'Altın kehribar tonunda yumuşak balonlar',
    previewBg: 'bg-amber-600 text-white',
  },
  {
    id: 'rose_berry',
    label: 'Kızıl Yakut',
    subtitle: 'Canlı yakut & fuşya sohbet balonları',
    previewBg: 'bg-rose-600 text-white',
  },
];

export interface OrbitServerTemplatePreset {
  color: string;
  categories: string[];
  channels: Array<{
    catIdx: number;
    name: string;
    type: OrbitChannelType;
    topic: string;
  }>;
}

export function getServerTemplatePreset(
  template: OrbitServerTemplateId
): OrbitServerTemplatePreset {
  switch (template) {
    case 'gaming':
      return {
        color: 'from-indigo-600 to-violet-600',
        categories: ['Lobi & Haberler', 'Oyun Odaları'],
        channels: [
          { catIdx: 0, name: 'genel-sohbet', type: 'text', topic: 'Takım arkadaşları bul ve sohbete katıl.' },
          { catIdx: 0, name: 'duyurular', type: 'announcement', topic: 'Turnuva ve yama notları.' },
          { catIdx: 1, name: 'Klan Sohbet', type: 'voice', topic: 'Düşük gecikmeli ekip ses kanalı.' },
          { catIdx: 1, name: 'Dereceli Oda', type: 'voice', topic: 'Rekabetçi maçlar için sesli oda.' },
        ],
      };
    case 'school':
      return {
        color: 'from-sky-600 to-blue-700',
        categories: ['Kulüp Alanı', 'Etkinlik & Ses'],
        channels: [
          { catIdx: 0, name: 'duyurular', type: 'announcement', topic: 'Kulüp toplantı takvimi ve duyurular.' },
          { catIdx: 0, name: 'kaynak-paylasimi', type: 'text', topic: 'Ders notları ve proje dokümanları.' },
          { catIdx: 1, name: 'Kulüp Toplantısı', type: 'voice', topic: 'Haftalık buluşma ses odası.' },
        ],
      };
    case 'study':
      return {
        color: 'from-emerald-600 to-teal-700',
        categories: ['Çalışma Masası', 'Sessiz Odak'],
        channels: [
          { catIdx: 0, name: 'soru-cevap', type: 'text', topic: 'Birlikte soru çöz ve özet paylaş.' },
          { catIdx: 0, name: 'pomodoro-sohbet', type: 'text', topic: 'Mola aralarında kısa sohbet.' },
          { catIdx: 1, name: 'Odak Ses Odası', type: 'voice', topic: 'Birlikte sessiz veya hafif müzikle çalış.' },
        ],
      };
    case 'friends':
      return {
        color: 'from-rose-500 to-pink-600',
        categories: ['Arkadaş Grubu', 'Ses & Medya'],
        channels: [
          { catIdx: 0, name: 'sohbet-odasi', type: 'text', topic: 'Günün özeti ve keyifli muhabbet.' },
          { catIdx: 0, name: 'anilar-medya', type: 'media', topic: 'Fotoğraf, klip ve ekran görüntüleri.' },
          { catIdx: 1, name: 'Takılma Odası', type: 'voice', topic: 'Ekip sesli sohbet alanı.' },
          { catIdx: 1, name: 'Film & Müzik', type: 'voice', topic: 'Birlikte izleme ve dinleme odası.' },
        ],
      };
    case 'creators':
      return {
        color: 'from-amber-500 to-orange-600',
        categories: ['Atölye', 'Canlı Kritik'],
        channels: [
          { catIdx: 0, name: 'eser-vitrini', type: 'text', topic: 'Tasarım, kod ve illüstrasyonlarını paylaş.' },
          { catIdx: 0, name: 'geri-bildirim', type: 'text', topic: 'Topluluktan yapıcı yorumlar al.' },
          { catIdx: 1, name: 'Stüdyo Yayını', type: 'voice', topic: 'Canlı çizim ve geliştirme sohbeti.' },
        ],
      };
    case 'community':
      return {
        color: 'from-violet-600 to-indigo-700',
        categories: ['Hoş Geldiniz', 'Topluluk Alanı', 'Ses Kanalları'],
        channels: [
          { catIdx: 0, name: 'kurallar', type: 'rules', topic: 'Topluluk kuralları ve davranış ilkeleri.' },
          { catIdx: 0, name: 'duyurular', type: 'announcement', topic: 'Topluluk güncellemeleri ve etkinlikler.' },
          { catIdx: 1, name: 'genel-sohbet', type: 'text', topic: 'Herkese açık günlük sohbet alanı.' },
          { catIdx: 1, name: 'tartismalar', type: 'forum', topic: 'Konu başlıkları ve topluluk fikirleri.' },
          { catIdx: 2, name: 'Topluluk Salonu', type: 'voice', topic: 'Açık topluluk ses odası.' },
        ],
      };
    case 'custom':
    default:
      return {
        color: 'from-blue-600 to-indigo-700',
        categories: ['Genel Alan'],
        channels: [
          { catIdx: 0, name: 'genel-sohbet', type: 'text', topic: 'Sunucu içi günlük sohbet alanı.' },
          { catIdx: 0, name: 'duyurular', type: 'announcement', topic: 'Önemli güncellemeler ve duyurular.' },
          { catIdx: 0, name: 'Sesli Sohbet', type: 'voice', topic: 'Topluluk ses odası.' },
        ],
      };
  }
}
