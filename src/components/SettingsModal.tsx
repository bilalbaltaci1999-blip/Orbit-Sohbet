import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  AppWindow,
  AlertTriangle,
  ArrowLeft,
  Award,
  Bell,
  BookOpen,
  Bot,
  CalendarClock,
  Camera,
  Check,
  ChevronRight,
  Clock,
  Copy,
  CreditCard,
  Crown,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Fingerprint,
  Flame,
  Gamepad2,
  Gift,
  Globe,
  Hand,
  Heart,
  Image as ImageIcon,
  Info,
  Key,
  KeyRound,
  Keyboard,
  Laptop,
  LifeBuoy,
  Lock,
  LogOut,
  Mail,
  MessageSquare,
  Mic,
  Monitor,
  Moon,
  Palette,
  Paperclip,
  PauseCircle,
  Plug,
  Plus,
  RefreshCw,
  Scale,
  Send,
  Share,
  Shield,
  ShieldCheck,
  Sliders,
  Smartphone,
  SmilePlus,
  Sparkles,
  Star,
  Sticker,
  Sun,
  Trash2,
  Type,
  Upload,
  User,
  Users,
  Video,
  Volume2,
  Webhook,
  Wifi,
  X,
  Zap,
} from 'lucide-react';
import { motion } from 'motion/react';
import { apiFetch, ApiError, getStoredToken, resolveMediaUrl } from '../client/api.ts';
import { useAuth } from '../client/AuthContext.tsx';
import { useFirebase } from '../client/FirebaseContext.tsx';
import { usePlatformUpdate } from '../client/PlatformUpdateContext.tsx';
import { useToast } from '../client/ToastContext.tsx';
import { usePWAInstall } from '../client/usePWAInstall.ts';
import { scheduleWorkspaceBackup, softDeleteOwnUserProfile } from '../client/workspaceSync.ts';
import { useVoice, type PttKeyOption } from '../client/VoiceContext.tsx';
import {
  ACTIVITY_LABELS,
  AVATAR_FRAMES,
  BANNER_PRESETS,
  BUBBLE_STYLES,
  PROFILE_EFFECTS,
  type ActivityTypeKey,
  type AvatarFrameKey,
  type BadgeKey,
  type BannerPresetKey,
  type BubbleStyleKey,
  type ProfileEffectKey,
} from '../shared/badges.ts';
import {
  DISPLAY_NAME_MAX_LENGTH,
  evaluateDisplayNameRules,
  evaluateUsernameRules,
  USERNAME_MAX_LENGTH,
} from '../shared/nameRules.ts';
import type {
  BillingOverviewResponse,
  InviteStatsResponse,
  PlatformStatus,
  PresenceStatus,
  ReminderItem,
  ScheduledMessageItem,
  SupportTicket,
  SupportTicketCategory,
  UserProfile,
  UserSecurityKeyItem,
  UserSessionInfo,
  UserSettings,
} from '../shared/types.ts';
import { BadgeStrip, FeaturedBadgeIcon } from './BadgeStrip.tsx';
import { NitroBadge } from './BotBadge.tsx';
import { OrbitDocsSection, type OrbitDocTabId } from './OrbitDocsSection.tsx';
import { ProfileStudioPanel } from './ProfileStudioPanel.tsx';
import { SingleColorPickerButton } from './SingleColorPickerButton.tsx';
import { ProfileBannerSurface, UserAvatar } from './UserAvatar.tsx';

const STATUS_PILLS: Array<{ id: PresenceStatus; label: string; dot: string }> = [
  { id: 'online', label: 'Çevrimiçi', dot: 'bg-emerald-500' },
  { id: 'idle', label: 'Boşta', dot: 'bg-amber-400' },
  { id: 'dnd', label: 'Rahatsız Etme', dot: 'bg-rose-500' },
  { id: 'offline', label: 'Görünmez', dot: 'bg-slate-400' },
];

export type SettingsTabId =
  | 'account'
  | 'profile'
  | 'contentSocial'
  | 'security'
  | 'privacy'
  | 'devices'
  | 'connectedApps'
  | 'nova'
  | 'serverBoosts'
  | 'billing'
  | 'invites'
  | 'voice'
  | 'appearance'
  | 'accessibility'
  | 'language'
  | 'chat'
  | 'typingIndicator'
  | 'webBrowser'
  | 'notifications'
  | 'appIcon'
  | 'advanced'
  | 'scheduled'
  | 'install'
  | 'support'
  | OrbitDocTabId;

const SETTINGS_CATEGORIES: Array<{
  title: string;
  items: Array<{ id: SettingsTabId; label: string; icon: React.ComponentType<{ className?: string }>; iconColor: string }>;
}> = [
  {
    title: 'Hesap Ayarları',
    items: [
      { id: 'account', label: 'Hesabım', icon: User, iconColor: 'text-[#A855F7]' },
      { id: 'profile', label: 'Profil Stüdyosu', icon: Sparkles, iconColor: 'text-fuchsia-500' },
      { id: 'contentSocial', label: 'İçerik & Sosyal', icon: Users, iconColor: 'text-pink-500' },
      { id: 'privacy', label: 'Veri & Gizlilik', icon: Shield, iconColor: 'text-emerald-500' },
      { id: 'devices', label: 'Cihazlar', icon: Laptop, iconColor: 'text-cyan-500' },
      { id: 'connectedApps', label: 'Bağlı Uygulamalar', icon: Plug, iconColor: 'text-violet-500' },
    ],
  },
  {
    title: 'Faturalandırma & Ücretli Özellikler',
    items: [
      { id: 'nova', label: 'Orbit Nova', icon: Crown, iconColor: 'text-[#A855F7]' },
      { id: 'serverBoosts', label: 'Sunucu Takviyesi', icon: ShieldCheck, iconColor: 'text-pink-500' },
      { id: 'billing', label: 'Abonelikler & Fatura', icon: CreditCard, iconColor: 'text-emerald-500' },
      { id: 'invites', label: 'Hediye & Davet Ödülleri', icon: Gift, iconColor: 'text-amber-500' },
    ],
  },
  {
    title: 'Uygulama Ayarları',
    items: [
      { id: 'voice', label: 'Ses ve Görüntü', icon: Mic, iconColor: 'text-emerald-500' },
      { id: 'appearance', label: 'Görünüm', icon: Palette, iconColor: 'text-fuchsia-500' },
      { id: 'accessibility', label: 'Erişilebilirlik', icon: Eye, iconColor: 'text-sky-500' },
      { id: 'language', label: 'Dil', icon: Globe, iconColor: 'text-indigo-400' },
      { id: 'chat', label: 'Sohbet', icon: MessageSquare, iconColor: 'text-[#A855F7]' },
      { id: 'typingIndicator', label: 'Yazıyor Göstergesi', icon: Type, iconColor: 'text-cyan-400' },
      { id: 'webBrowser', label: 'Web Tarayıcısı', icon: ExternalLink, iconColor: 'text-sky-400' },
      { id: 'notifications', label: 'Bildirimler', icon: Bell, iconColor: 'text-amber-500' },
      { id: 'appIcon', label: 'Uygulama Simgesi', icon: AppWindow, iconColor: 'text-violet-400' },
      { id: 'advanced', label: 'Gelişmiş', icon: Sliders, iconColor: 'text-rose-400' },
    ],
  },
  {
    title: 'Bilgi, Destek & Politikalar',
    items: [
      { id: 'scheduled', label: 'Zamanlanmış & Hatırlatıcılar', icon: CalendarClock, iconColor: 'text-violet-500' },
      { id: 'install', label: 'Uygulamayı Kur (PWA)', icon: Download, iconColor: 'text-cyan-500' },
      { id: 'support', label: 'Yardım & Destek', icon: LifeBuoy, iconColor: 'text-cyan-500' },
      { id: 'changelog', label: 'Yenilikler (Sürüm Notları)', icon: Sparkles, iconColor: 'text-fuchsia-500' },
      { id: 'about', label: 'ORBIT Tanıtım & Hakkında', icon: Info, iconColor: 'text-[#A855F7]' },
      { id: 'guide', label: 'Kullanım Kılavuzu', icon: BookOpen, iconColor: 'text-emerald-500' },
      { id: 'terms', label: 'Hizmet Şartları & Kurallar', icon: Scale, iconColor: 'text-amber-500' },
      { id: 'policies', label: 'Gizlilik & Çerez Politikası', icon: FileText, iconColor: 'text-cyan-500' },
    ],
  },
];

function formatSessionDate(iso: string): string {
  const normalized = iso.endsWith('Z') || /[+-]\d{2}:?\d{2}$/.test(iso) ? iso : `${iso.replace(' ', 'T')}Z`;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('tr-TR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

function summarizeUserAgent(ua: string): string {
  if (!ua) return 'Bilinmeyen İstemci';
  const browser = ua.includes('Edg/')
    ? 'Edge'
    : ua.includes('Chrome/')
    ? 'Chrome'
    : ua.includes('Firefox/')
    ? 'Firefox'
    : ua.includes('Safari/')
    ? 'Safari'
    : 'İstemci';
  const os =
    ua.includes('iPhone') || ua.includes('iPad')
      ? 'iOS'
      : ua.includes('Android')
      ? 'Android'
      : ua.includes('Windows')
      ? 'Windows'
      : ua.includes('Mac OS')
      ? 'macOS'
      : ua.includes('Linux')
      ? 'Linux'
      : 'Cihaz';
  return `${browser} · ${os}`;
}

export function SettingsModal({
  onClose,
  initialTab,
  initialProfileScope,
  initialProfileServerId,
  onOpenBadges,
  onOpenAchievements,
  onOpenNitro,
  onOpenAdminPanel,
  onServerProfileSaved,
}: {
  onClose: () => void;
  initialTab?: SettingsTabId;
  initialProfileScope?: 'global' | 'server';
  initialProfileServerId?: string;
  onOpenBadges?: () => void;
  onOpenAchievements?: () => void;
  onOpenNitro?: () => void;
  onOpenAdminPanel?: () => void;
  onServerProfileSaved?: (serverId: string) => void;
}) {
  const { profile, settings, updateProfileState, updateSettingsState, refreshMe, logout } = useAuth();
  const { syncWorkspaceNow } = useFirebase();
  const { showToast } = useToast();
  const voice = useVoice();
  const pwa = usePWAInstall();
  const {
    currentVersion,
    serverVersion,
    updatePending,
    checking: checkingUpdate,
    updating: applyingUpdate,
    checkForUpdates,
    applyUpdate,
    setReleaseModalOpen,
  } = usePlatformUpdate();

  const [tab, setTab] = useState<SettingsTabId>(initialTab || 'account');
  const [accountSubTab, setAccountSubTab] = useState<'basic' | 'appearance' | 'status' | 'danger'>('basic');
  const [editingAccountField, setEditingAccountField] = useState<
    | 'username'
    | 'displayName'
    | 'email'
    | 'password'
    | 'twoFactor'
    | 'securityKeys'
    | 'backupCodes'
    | 'accountStatus'
    | 'disableAccount'
    | 'deleteAccount'
    | null
  >(null);
  const [usernameCheck, setUsernameCheck] = useState<{
    state: 'idle' | 'checking' | 'available' | 'unavailable' | 'same';
    reason?: string;
  }>({ state: 'idle' });
  // Mobile Discord-like vertical category list -> detail drilldown
  const [mobileMenuOpen, setMobileMenuOpen] = useState(!initialTab);

  useEffect(() => {
    if (initialTab) {
      setTab(initialTab);
      setMobileMenuOpen(false);
    }
  }, [initialTab]);

  const avatarInputRef = useRef<HTMLInputElement>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);

  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [username, setUsername] = useState(profile?.username || '');
  const [bio, setBio] = useState(profile?.bio || '');
  const [bannerColor, setBannerColor] = useState(profile?.bannerColor || '#7C3AED');
  const [bannerPreset, setBannerPreset] = useState<BannerPresetKey>(profile?.bannerPreset || 'none');
  const [bannerUploading, setBannerUploading] = useState(false);
  const [preferredStatus, setPreferredStatus] = useState<PresenceStatus>(profile?.preferredStatus || 'online');
  const [customStatus, setCustomStatus] = useState(profile?.customStatus || '');
  const [avatarFrame, setAvatarFrame] = useState<AvatarFrameKey>(profile?.avatarFrame || 'none');
  const [profileEffect, setProfileEffect] = useState<ProfileEffectKey>(profile?.profileEffect || 'none');
  const [pronouns, setPronouns] = useState(profile?.pronouns || '');
  const [websiteUrl, setWebsiteUrl] = useState(profile?.websiteUrl || '');
  const [activityType, setActivityType] = useState<ActivityTypeKey>(profile?.activityType || '');
  const [activityText, setActivityText] = useState(profile?.activityText || '');
  const [featuredBadge, setFeaturedBadge] = useState<string>(profile?.featuredBadge || '');
  const [saving, setSaving] = useState(false);
  const [copiedTag, setCopiedTag] = useState(false);

  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);

  const [disablePassword, setDisablePassword] = useState('');
  const [disableConfirmText, setDisableConfirmText] = useState('');
  const [disableOpen, setDisableOpen] = useState(false);
  const [disablingAccount, setDisablingAccount] = useState(false);
  const [disablePassError, setDisablePassError] = useState('');

  const [showFullEmail, setShowFullEmail] = useState(false);
  const [resendingVerify, setResendingVerify] = useState(false);
  const [sendingResetLink, setSendingResetLink] = useState(false);
  const [inlineResetInfo, setInlineResetInfo] = useState<{
    emailSent: boolean;
    resetToken: string | null;
    resetLink: string | null;
  } | null>(null);
  const [loggingOutAll, setLoggingOutAll] = useState(false);

  // Voice & WebRTC readiness + Mic test
  const [turnConfigured, setTurnConfigured] = useState<boolean | null>(null);
  const [micTesting, setMicTesting] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const micTestCleanupRef = useRef<(() => void) | null>(null);

  // Security & Sessions
  const [sessions, setSessions] = useState<UserSessionInfo[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentAccountPass, setShowCurrentAccountPass] = useState(false);
  const [showNewAccountPass, setShowNewAccountPass] = useState(false);
  const [revokeOthersOnPass, setRevokeOthersOnPass] = useState(true);
  const [changingPassword, setChangingPassword] = useState(false);

  // 2FA, Email Change & Data Export state
  const [twoFactorSetup, setTwoFactorSetup] = useState<{ secret: string; otpauthUri: string } | null>(null);
  const [twoFactorCodeInput, setTwoFactorCodeInput] = useState('');
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null);
  const [twoFactorDisablePass, setTwoFactorDisablePass] = useState('');
  const [twoFactorDisableCode, setTwoFactorDisableCode] = useState('');
  const [twoFactorBusy, setTwoFactorBusy] = useState(false);
  const [twoFactorQr, setTwoFactorQr] = useState('');
  const [backupRemaining, setBackupRemaining] = useState<number | null>(null);
  const [showRegenForm, setShowRegenForm] = useState(false);
  const [regenPass, setRegenPass] = useState('');
  const [regenCode, setRegenCode] = useState('');
  const [regenBusy, setRegenBusy] = useState(false);
  const [regenError, setRegenError] = useState('');
  const [viewBackupPass, setViewBackupPass] = useState('');
  const [viewBackupTotpCode, setViewBackupTotpCode] = useState('');
  const [showViewBackupPass, setShowViewBackupPass] = useState(false);
  const [viewBackupBusy, setViewBackupBusy] = useState(false);
  const [viewBackupError, setViewBackupError] = useState('');
  const [viewBackupLegacyNotice, setViewBackupLegacyNotice] = useState(false);
  const [showBackupViewGateInSecurity, setShowBackupViewGateInSecurity] = useState(false);

  const [newEmailInput, setNewEmailInput] = useState('');
  const [emailChangePass, setEmailChangePass] = useState('');
  const [emailChangeConfirmToken, setEmailChangeConfirmToken] = useState('');
  const [emailChangeStep, setEmailChangeStep] = useState<'idle' | 'confirm'>('idle');
  const [emailChangeBusy, setEmailChangeBusy] = useState(false);
  const [emailAccountStep, setEmailAccountStep] = useState<
    'gate-idle' | 'gate-code' | 'new-email' | 'new-email-confirm'
  >('gate-idle');
  const [emailGateCode, setEmailGateCode] = useState('');
  const [emailGateError, setEmailGateError] = useState('');
  const [emailGateBusy, setEmailGateBusy] = useState(false);
  const [emailGateDevCode, setEmailGateDevCode] = useState<string | null>(null);
  const [emailChangeDevCode, setEmailChangeDevCode] = useState<string | null>(null);
  const [emailResendCooldown, setEmailResendCooldown] = useState(0);
  const [emailCodeExpiresAt, setEmailCodeExpiresAt] = useState<number | null>(null);
  const [emailNowMs, setEmailNowMs] = useState(() => Date.now());
  const [securityKeys, setSecurityKeys] = useState<UserSecurityKeyItem[]>([]);
  const [securityKeysLoading, setSecurityKeysLoading] = useState(false);
  const [securityKeyTypeInput, setSecurityKeyTypeInput] = useState<'passkey' | 'hardware_key'>('passkey');
  const [securityKeyNameInput, setSecurityKeyNameInput] = useState('');
  const [securityKeyBusy, setSecurityKeyBusy] = useState(false);
  const [securityKeyError, setSecurityKeyError] = useState('');
  const [accountStatus, setAccountStatus] = useState<{
    standing: 'good' | 'warning' | 'restricted';
    standingLabel: string;
    standingDescription: string;
    emailVerified: boolean;
    twoFactorEnabled: boolean;
    isDisabled: boolean;
    securityKeysCount: number;
    activeWarningCount: number;
    activeTimeoutCount: number;
    activeBanCount: number;
    recentWarnings: Array<{ id: string; reason: string; serverName: string; createdAt: string }>;
    createdAt: string;
  } | null>(null);
  const [accountStatusLoading, setAccountStatusLoading] = useState(false);
  const [exportingData, setExportingData] = useState(false);

  // Blocked users
  const [blockedUsers, setBlockedUsers] = useState<UserProfile[]>([]);

  // Connected Apps (Bağlı Uygulamalar)
  const [connectedAppsData, setConnectedAppsData] = useState<{
    googleAuth: { connected: boolean; email: string; hasPassword: boolean };
    authorizedApps: Array<{
      id: string;
      appKey: string;
      appName: string;
      appType: 'orbit_integration' | 'oauth_app' | 'api_client';
      description: string;
      scopes: string[];
      lastUsedAt: string | null;
      authorizedAt: string;
    }>;
    webhooks: Array<{
      id: string;
      name: string;
      serverId: string;
      serverName: string;
      channelId: string;
      channelName: string;
      createdAt: string;
    }>;
    serverBots: Array<{
      serverId: string;
      serverName: string;
      botId: string;
      botName: string;
      botUsername: string;
      isVerified: boolean;
      prefix: string;
      createdAt: string;
    }>;
  } | null>(null);
  const [connectedAppsLoading, setConnectedAppsLoading] = useState(false);
  const [authorizingAppKey, setAuthorizingAppKey] = useState<string | null>(null);
  const [showCustomAppForm, setShowCustomAppForm] = useState(false);
  const [customAppName, setCustomAppName] = useState('');
  const [customAppDesc, setCustomAppDesc] = useState('');
  const [customAppError, setCustomAppError] = useState('');

  // Scheduled Messages & Reminders
  const [scheduledList, setScheduledList] = useState<ScheduledMessageItem[]>([]);
  const [remindersList, setRemindersList] = useState<ReminderItem[]>([]);
  const [newRemNote, setNewRemNote] = useState('');
  const [newRemMinutes, setNewRemMinutes] = useState('15');

  // Form validation states
  const [profileErrors, setProfileErrors] = useState<{ displayName?: string; username?: string }>({});
  const [deletePassError, setDeletePassError] = useState('');
  const [twoFaEnableError, setTwoFaEnableError] = useState('');
  const [twoFaDisableErrors, setTwoFaDisableErrors] = useState<{ password?: string; code?: string }>({});
  const [emailReqErrors, setEmailReqErrors] = useState<{ email?: string; password?: string }>({});
  const [emailConfirmError, setEmailConfirmError] = useState('');
  const [passwordErrors, setPasswordErrors] = useState<{ current?: string; next?: string; confirm?: string }>({});
  const [reminderError, setReminderError] = useState('');

  const [pushSupported, setPushSupported] = useState(false);
  const [pushVapidConfigured, setPushVapidConfigured] = useState(false);

  // Sync snapshot backup
  const [syncingSnapshot, setSyncingSnapshot] = useState(false);

  // Personal Invites & Rewards
  const [inviteStats, setInviteStats] = useState<InviteStatsResponse | null>(null);
  const [inviteLoading, setInviteLoading] = useState(false);
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [claimingCampaignId, setClaimingCampaignId] = useState<string | null>(null);

  // Billing & Paid Features (Orbit Nova, Server Boosts, Billing Ledger)
  const [billingOverview, setBillingOverview] = useState<BillingOverviewResponse | null>(null);
  const [billingLoading, setBillingLoading] = useState(false);
  const [billingBusy, setBillingBusy] = useState(false);
  const [selectedNovaPlan, setSelectedNovaPlan] = useState<'monthly' | 'yearly'>('yearly');
  const [billingNotice, setBillingNotice] = useState<string | null>(null);
  const [boostingServerId, setBoostingServerId] = useState<string | null>(null);

  // Support & Help Center
  const [platformStatus, setPlatformStatus] = useState<PlatformStatus | null>(null);
  const [supportSearch, setSupportSearch] = useState('');
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [ticketsLoading, setTicketsLoading] = useState(false);
  const [selectedTicket, setSelectedTicket] = useState<SupportTicket | null>(null);
  const [ticketCategory, setTicketCategory] = useState<SupportTicketCategory>('bug');
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketDescription, setTicketDescription] = useState('');
  const [ticketFile, setTicketFile] = useState<File | null>(null);
  const [submittingTicket, setSubmittingTicket] = useState(false);
  const [ticketReplyBody, setTicketReplyBody] = useState('');
  const [sendingTicketReply, setSendingTicketReply] = useState(false);
  const ticketFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!profile) return;
    setDisplayName(profile.displayName || '');
    setUsername(profile.username || '');
    setBio(profile.bio || '');
    setBannerColor(profile.bannerColor || '#7C3AED');
    setBannerPreset(profile.bannerPreset || 'none');
    setPreferredStatus(profile.preferredStatus || 'online');
    setCustomStatus(profile.customStatus || '');
    setAvatarFrame(profile.avatarFrame || 'none');
    setProfileEffect(profile.profileEffect || 'none');
    setPronouns(profile.pronouns || '');
    setWebsiteUrl(profile.websiteUrl || '');
    setActivityType(profile.activityType || '');
    setActivityText(profile.activityText || '');
    setFeaturedBadge(profile.featuredBadge || '');
  }, [profile]);

  useEffect(() => {
    setPushSupported('Notification' in window && 'serviceWorker' in navigator);
    apiFetch<{ configured: boolean }>('/push/config')
      .then((res) => setPushVapidConfigured(res.configured))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (tab !== 'account') {
      setEditingAccountField(null);
    }
    if (tab === 'account' || tab === 'security') {
      setSecurityKeysLoading(true);
      apiFetch<{ keys: UserSecurityKeyItem[] }>('/auth/security-keys')
        .then((res) => setSecurityKeys(Array.isArray(res?.keys) ? res.keys : []))
        .catch(() => {})
        .finally(() => setSecurityKeysLoading(false));
    }
    if (tab === 'account') {
      setAccountStatusLoading(true);
      apiFetch<{
        standing: 'good' | 'warning' | 'restricted';
        standingLabel: string;
        standingDescription: string;
        emailVerified: boolean;
        twoFactorEnabled: boolean;
        isDisabled: boolean;
        securityKeysCount: number;
        activeWarningCount: number;
        activeTimeoutCount: number;
        activeBanCount: number;
        recentWarnings: Array<{ id: string; reason: string; serverName: string; createdAt: string }>;
        createdAt: string;
      }>('/users/me/account-status')
        .then((res) => {
          if (res?.standing) setAccountStatus(res);
        })
        .catch(() => {})
        .finally(() => setAccountStatusLoading(false));
    }
    if (tab === 'voice') {
      apiFetch<{ turnConfigured: boolean }>('/webrtc/config')
        .then((res) => setTurnConfigured(res.turnConfigured))
        .catch(() => setTurnConfigured(false));
    } else {
      micTestCleanupRef.current?.();
      micTestCleanupRef.current = null;
      setMicTesting(false);
      setMicLevel(0);
    }

    if (tab === 'security' || tab === 'devices') {
      setSessionsLoading(true);
      apiFetch<{ sessions: UserSessionInfo[] }>('/auth/sessions')
        .then((res) => setSessions((res?.sessions || []).filter((s): s is UserSessionInfo => Boolean(s && s.id))))
        .catch(() => {})
        .finally(() => setSessionsLoading(false));
    }

    if (tab === 'security' && profile?.twoFactorEnabled) {
      apiFetch<{ enabled: boolean; remaining: number }>('/auth/2fa/backup-codes/status')
        .then((res) => setBackupRemaining(typeof res?.remaining === 'number' ? res.remaining : null))
        .catch(() => setBackupRemaining(null));
    }

    if (tab === 'contentSocial') {
      apiFetch<{ blocked: Array<UserProfile | { userId: string; user?: UserProfile }> }>('/blocks')
        .then((res) => {
          const list = (res?.blocked || [])
            .map((entry) => (entry && 'user' in entry && entry.user ? entry.user : (entry as UserProfile)))
            .filter((u): u is UserProfile => Boolean(u && u.userId));
          setBlockedUsers(list);
        })
        .catch(() => {});
    }

    if (tab === 'scheduled') {
      Promise.all([
        apiFetch<{ scheduled: ScheduledMessageItem[] }>('/scheduled-messages'),
        apiFetch<{ reminders: ReminderItem[] }>('/reminders'),
      ])
        .then(([sRes, rRes]) => {
          setScheduledList(
            (sRes?.scheduled || []).filter((item): item is ScheduledMessageItem => Boolean(item && item.id))
          );
          setRemindersList((rRes?.reminders || []).filter((rem): rem is ReminderItem => Boolean(rem && rem.id)));
        })
        .catch(() => {});
    }

    if (tab === 'invites') {
      setInviteLoading(true);
      apiFetch<InviteStatsResponse>('/invites/stats')
        .then((res) => setInviteStats(res))
        .catch(() => {})
        .finally(() => setInviteLoading(false));
    }

    if (tab === 'connectedApps') {
      setConnectedAppsLoading(true);
      apiFetch<NonNullable<typeof connectedAppsData>>('/users/me/connected-apps')
        .then((res) => setConnectedAppsData(res))
        .catch(() => {})
        .finally(() => setConnectedAppsLoading(false));
    }

    if (tab === 'nova' || tab === 'serverBoosts' || tab === 'billing') {
      setBillingLoading(true);
      apiFetch<BillingOverviewResponse>('/nitro/billing-overview')
        .then((res) => setBillingOverview(res))
        .catch(() => {})
        .finally(() => setBillingLoading(false));
    }

    if (tab === 'support') {
      setTicketsLoading(true);
      Promise.all([
        apiFetch<{ tickets: SupportTicket[] }>('/support/tickets'),
        apiFetch<PlatformStatus>('/platform/status').catch(() => null),
      ])
        .then(([tRes, statusRes]) => {
          setTickets((tRes?.tickets || []).filter((t): t is SupportTicket => Boolean(t && t.id)));
          if (statusRes) setPlatformStatus(statusRes);
        })
        .catch(() => {})
        .finally(() => setTicketsLoading(false));
    }
  }, [tab]);

  useEffect(() => {
    return () => {
      micTestCleanupRef.current?.();
      micTestCleanupRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (tab !== 'account' || editingAccountField !== 'username' || !profile) {
      setUsernameCheck({ state: 'idle' });
      return;
    }
    const rules = evaluateUsernameRules(username, { allowExistingNormalized: profile.username });
    if (rules.normalized === profile.username) {
      setUsernameCheck({ state: 'same' });
      return;
    }
    if (!rules.valid) {
      setUsernameCheck({ state: 'idle', reason: rules.error || undefined });
      return;
    }

    let cancelled = false;
    setUsernameCheck({ state: 'checking' });
    const timer = window.setTimeout(async () => {
      try {
        const res = await apiFetch<{ available: boolean; isCurrent?: boolean; reason?: string }>(
          `/users/check-username?username=${encodeURIComponent(rules.normalized)}`
        );
        if (cancelled) return;
        if (res.available) {
          setUsernameCheck({ state: 'available' });
        } else {
          setUsernameCheck({
            state: 'unavailable',
            reason: res.reason || 'Bu kullanıcı adı başka bir kullanıcı tarafından kullanılıyor.',
          });
        }
      } catch {
        if (!cancelled) setUsernameCheck({ state: 'idle' });
      }
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [tab, editingAccountField, username, profile]);

  useEffect(() => {
    if (editingAccountField !== 'email') return;
    if (emailResendCooldown <= 0 && !emailCodeExpiresAt) return;
    const interval = window.setInterval(() => {
      setEmailNowMs(Date.now());
      setEmailResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [editingAccountField, emailResendCooldown, emailCodeExpiresAt]);

  if (!profile || !settings) return null;

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: { displayName?: string; username?: string } = {};
    const dRules = evaluateDisplayNameRules(displayName);
    const uRules = evaluateUsernameRules(username, { allowExistingNormalized: profile.username });

    if (!dRules.valid) {
      errs.displayName = dRules.error || 'Geçersiz görünen ad.';
    }
    if (!uRules.valid) {
      errs.username = uRules.error || 'Geçersiz kullanıcı adı.';
    } else if (editingAccountField === 'username' && usernameCheck.state === 'unavailable') {
      errs.username = usernameCheck.reason || 'Bu kullanıcı adı kullanılamıyor.';
    }

    setProfileErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSaving(true);
    try {
      const res = await apiFetch<{ profile: UserProfile }>('/users/me/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          displayName: dRules.normalized,
          username: uRules.normalized,
          bio,
          bannerColor,
          bannerPreset,
          preferredStatus,
          customStatus,
          avatarFrame,
          profileEffect,
          pronouns,
          websiteUrl,
          activityType,
          activityText,
          featuredBadge: featuredBadge || null,
        }),
      });
      updateProfileState(res.profile);
      setEditingAccountField(null);
      showToast('Profiliniz güncellendi.', 'success');
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Profil güncellenemedi.';
      if (editingAccountField === 'username') {
        setProfileErrors((prev) => ({ ...prev, username: msg }));
      } else if (editingAccountField === 'displayName') {
        setProfileErrors((prev) => ({ ...prev, displayName: msg }));
      }
      showToast(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const uploadAvatar = async (file: File | undefined) => {
    if (!file) return;
    const fd = new FormData();
    fd.append('avatar', file);
    try {
      const res = await apiFetch<{ profile: UserProfile }>('/users/me/avatar', { method: 'POST', body: fd });
      updateProfileState(res.profile);
      showToast('Profil fotoğrafı güncellendi.', 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Fotoğraf yüklenemedi.', 'error');
    } finally {
      if (avatarInputRef.current) avatarInputRef.current.value = '';
    }
  };

  const removeAvatar = async () => {
    try {
      const res = await apiFetch<{ profile: UserProfile }>('/users/me/avatar', { method: 'DELETE' });
      updateProfileState(res.profile);
      showToast('Profil fotoğrafı kaldırıldı.', 'info');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Fotoğraf kaldırılamadı.', 'error');
    }
  };

  const uploadBanner = async (file: File | undefined) => {
    if (!file) return;
    setBannerUploading(true);
    const fd = new FormData();
    fd.append('banner', file);
    try {
      const res = await apiFetch<{ profile: UserProfile }>('/users/me/banner', { method: 'POST', body: fd });
      updateProfileState(res.profile);
      showToast('Profil banner görseli güncellendi.', 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Banner yüklenemedi.', 'error');
    } finally {
      setBannerUploading(false);
      if (bannerInputRef.current) bannerInputRef.current.value = '';
    }
  };

  const removeBanner = async () => {
    setBannerUploading(true);
    try {
      const res = await apiFetch<{ profile: UserProfile }>('/users/me/banner', { method: 'DELETE' });
      updateProfileState(res.profile);
      showToast('Profil banner görseli kaldırıldı.', 'info');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Banner kaldırılamadı.', 'error');
    } finally {
      setBannerUploading(false);
    }
  };

  const patchSettings = async (patch: Partial<UserSettings>) => {
    try {
      const res = await apiFetch<{ settings: UserSettings }>('/users/me/settings', {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      updateSettingsState(res.settings);
      scheduleWorkspaceBackup(350);
      showToast('Ayar kaydedildi.', 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Ayar güncellenemedi.', 'error');
    }
  };

  const handleEnablePush = async () => {
    if (!pushSupported) {
      showToast('Bu tarayıcı Web Push bildirimlerini desteklemiyor.', 'error');
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') {
      showToast('Tarayıcı bildirim izni verilmedi.', 'error');
      return;
    }
    if (!pushVapidConfigured) {
      showToast('Tarayıcı izni alındı; arka plan Web Push için sunucuda VAPID anahtarları gereklidir.', 'info');
      return;
    }
    await patchSettings({ pushNotifications: !settings.pushNotifications });
  };

  const handleDisableAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    const isPasswordless = profile.hasPassword === false;
    if (isPasswordless) {
      if (disableConfirmText.trim().toUpperCase() !== 'DEVRE DISI BIRAK') {
        setDisablePassError('Onaylamak için büyük harflerle DEVRE DISI BIRAK yazmalısınız.');
        return;
      }
    } else if (!disablePassword.trim()) {
      setDisablePassError('Hesabı devre dışı bırakmak için mevcut şifrenizi girmelisiniz.');
      return;
    }
    setDisablePassError('');
    setDisablingAccount(true);
    try {
      await apiFetch('/users/me/disable', {
        method: 'POST',
        body: JSON.stringify(
          isPasswordless
            ? { confirmText: disableConfirmText.trim().toUpperCase() }
            : { password: disablePassword }
        ),
      });
      showToast('Hesabınız devre dışı bırakıldı. Tekrar giriş yaptığınızda yeniden aktifleştirilir.', 'info');
      await logout();
      onClose();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Hesap devre dışı bırakılamadı.';
      setDisablePassError(msg);
      showToast(msg, 'error');
    } finally {
      setDisablingAccount(false);
    }
  };

  const handleSendAccountPasswordReset = async () => {
    if (!profile.email) return;
    setSendingResetLink(true);
    try {
      const res = await apiFetch<{
        emailSent: boolean;
        resetToken: string | null;
        resetLink: string | null;
      }>('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: profile.email }),
      });
      setInlineResetInfo({
        emailSent: Boolean(res.emailSent),
        resetToken: res.resetToken || null,
        resetLink: res.resetLink || null,
      });
      showToast(
        res.emailSent
          ? 'Şifre sıfırlama bağlantısı e-posta adresinize gönderildi.'
          : 'Şifre sıfırlama bağlantısı ve kodu hazırlandı.',
        res.emailSent ? 'success' : 'info'
      );
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Sıfırlama bağlantısı oluşturulamadı.', 'error');
    } finally {
      setSendingResetLink(false);
    }
  };

  const handleResendEmailVerification = async () => {
    setResendingVerify(true);
    try {
      const res = await apiFetch<{ emailSent?: boolean; verificationToken?: string | null }>(
        '/auth/resend-verification',
        { method: 'POST' }
      );
      await refreshMe();
      showToast(
        res.emailSent
          ? 'Doğrulama bağlantısı e-posta adresinize gönderildi.'
          : 'Yeni doğrulama kodu oluşturuldu (üst çubuktan doğrulayabilirsiniz).',
        'success'
      );
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Doğrulama kodu gönderilemedi.', 'error');
    } finally {
      setResendingVerify(false);
    }
  };

  const handleLogoutAllDevices = async () => {
    setLoggingOutAll(true);
    try {
      await apiFetch('/auth/sessions', { method: 'DELETE' });
    } catch {
      // Ignore if session already expired
    } finally {
      await logout();
      setLoggingOutAll(false);
      onClose();
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    const isPasswordless = profile.hasPassword === false;
    if (isPasswordless) {
      if (deleteConfirmText.trim().toUpperCase() !== 'HESABI SIL') {
        setDeletePassError('Onaylamak için büyük harflerle HESABI SIL yazmalısınız.');
        return;
      }
    } else if (!deletePassword.trim()) {
      setDeletePassError('Hesabı silmek için mevcut şifrenizi girmelisiniz.');
      return;
    }
    setDeletePassError('');
    setDeletingAccount(true);
    try {
      await apiFetch('/users/me', {
        method: 'DELETE',
        body: JSON.stringify(
          isPasswordless ? { confirmText: deleteConfirmText.trim().toUpperCase() } : { password: deletePassword }
        ),
      });
      await softDeleteOwnUserProfile().catch(() => {});
      showToast('Hesabınız silindi ve arşivlendi.', 'info');
      await logout();
      onClose();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Hesap silinemedi.';
      setDeletePassError(msg);
      showToast(msg, 'error');
    } finally {
      setDeletingAccount(false);
    }
  };

  const handleToggleMicTest = async () => {
    if (micTesting) {
      micTestCleanupRef.current?.();
      micTestCleanupRef.current = null;
      setMicTesting(false);
      setMicLevel(0);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: voice.selectedAudioDevice
          ? { deviceId: { exact: voice.selectedAudioDevice }, noiseSuppression: voice.noiseSuppression }
          : { noiseSuppression: voice.noiseSuppression },
      });
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      let rafId = 0;
      const tick = () => {
        analyser.getByteFrequencyData(data);
        const avg = data.reduce((a, b) => a + b, 0) / Math.max(1, data.length);
        setMicLevel(Math.min(100, Math.round((avg / 90) * 100)));
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
      micTestCleanupRef.current = () => {
        cancelAnimationFrame(rafId);
        stream.getTracks().forEach((t) => t.stop());
        void ctx.close().catch(() => {});
      };
      setMicTesting(true);
    } catch {
      showToast('Mikrofon testi için tarayıcı izni veya çalışan bir cihaz gerekiyor.', 'error');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const isSettingFirstPassword = profile.hasPassword === false;
    const isAccountSimplePasswordForm = tab === 'account' && editingAccountField === 'password';
    const errs: { current?: string; next?: string; confirm?: string } = {};
    if (!isSettingFirstPassword && !currentPassword) {
      errs.current = 'Mevcut şifreniz boş bırakılamaz.';
    }
    if (!newPassword) {
      errs.next = 'Yeni şifre alanı boş bırakılamaz.';
    } else if (newPassword.length < 8) {
      errs.next = 'Yeni şifre en az 8 karakter olmalıdır.';
    }
    if (!isAccountSimplePasswordForm) {
      if (!confirmPassword) {
        errs.confirm = 'Yeni şifre tekrarı boş bırakılamaz.';
      } else if (newPassword && newPassword !== confirmPassword) {
        errs.confirm = 'Yeni şifre ve tekrarı eşleşmiyor.';
      }
    }
    setPasswordErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setChangingPassword(true);
    try {
      await apiFetch('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword: isSettingFirstPassword ? '' : currentPassword,
          newPassword,
          revokeOthers: revokeOthersOnPass,
        }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordErrors({});
      if (editingAccountField === 'password') {
        setEditingAccountField(null);
      }
      await refreshMe();
      showToast(isSettingFirstPassword ? 'Hesap şifreniz oluşturuldu.' : 'Şifreniz başarıyla güncellendi.', 'success');
      const res = await apiFetch<{ sessions: UserSessionInfo[] }>('/auth/sessions');
      setSessions(res.sessions);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Şifre değiştirilemedi.';
      if (err instanceof ApiError && err.status === 403) {
        setPasswordErrors({ current: 'Parola eşleşmiyor.' });
      } else if (err instanceof ApiError && err.status === 400) {
        setPasswordErrors({ next: msg });
      }
      showToast(err instanceof ApiError && err.status === 403 ? 'Parola eşleşmiyor.' : msg, 'error');
    } finally {
      setChangingPassword(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    if (!twoFactorSetup?.otpauthUri) {
      setTwoFactorQr('');
      return;
    }
    QRCode.toDataURL(twoFactorSetup.otpauthUri, { margin: 1, width: 192, errorCorrectionLevel: 'M' })
      .then((url) => {
        if (!cancelled) setTwoFactorQr(url);
      })
      .catch(() => {
        if (!cancelled) setTwoFactorQr('');
      });
    return () => {
      cancelled = true;
    };
  }, [twoFactorSetup?.otpauthUri]);

  const handleRegenerateBackupCodes = async (e: React.FormEvent) => {
    e.preventDefault();
    if (profile.hasPassword !== false && !regenPass) {
      setRegenError('Mevcut şifreniz gerekli.');
      return;
    }
    if (!regenCode.trim()) {
      setRegenError('Doğrulayıcı uygulamadaki 6 haneli kodu girin.');
      return;
    }
    setRegenError('');
    setRegenBusy(true);
    try {
      const res = await apiFetch<{ backupCodes: string[]; remaining: number }>('/auth/2fa/backup-codes/regenerate', {
        method: 'POST',
        body: JSON.stringify({ password: regenPass, code: regenCode.trim() }),
      });
      setBackupCodes(res.backupCodes);
      setBackupRemaining(res.remaining);
      setRegenPass('');
      setRegenCode('');
      setShowRegenForm(false);
      showToast('Yeni yedek kurtarma kodları oluşturuldu. Eski kodlar artık geçersiz.', 'success');
    } catch (err) {
      setRegenError(err instanceof ApiError ? err.message : 'Yedek kodlar yenilenemedi.');
    } finally {
      setRegenBusy(false);
    }
  };

  const handleViewBackupCodes = async (e: React.FormEvent) => {
    e.preventDefault();
    if (profile.hasPassword !== false && !viewBackupPass) {
      setViewBackupError('Yedek kodları görüntülemek için hesap şifrenizi girin.');
      return;
    }
    if (profile.hasPassword === false && !viewBackupTotpCode.trim()) {
      setViewBackupError('Doğrulayıcı uygulamadaki 6 haneli kodu girin.');
      return;
    }
    setViewBackupError('');
    setViewBackupBusy(true);
    try {
      const res = await apiFetch<{
        backupCodes: string[];
        remaining: number;
        legacyUnrecoverable?: boolean;
      }>('/auth/2fa/backup-codes/view', {
        method: 'POST',
        body: JSON.stringify({
          password: viewBackupPass,
          code: viewBackupTotpCode.trim(),
        }),
      });
      setBackupRemaining(typeof res.remaining === 'number' ? res.remaining : res.backupCodes.length);
      if (res.legacyUnrecoverable && res.backupCodes.length === 0) {
        setBackupCodes(null);
        setViewBackupLegacyNotice(true);
        showToast('Eski yedek kodlar şifreli kasada saklanmadığı için görüntülenemedi; yeni kod oluşturabilirsiniz.', 'info');
      } else {
        setBackupCodes(res.backupCodes);
        setViewBackupLegacyNotice(false);
        setViewBackupPass('');
        setViewBackupTotpCode('');
        setShowViewBackupPass(false);
        setShowBackupViewGateInSecurity(false);
        showToast('Yedek kurtarma kodları doğrulandı.', 'success');
      }
    } catch (err) {
      setViewBackupError(err instanceof ApiError ? err.message : 'Yedek kodlar doğrulanamadı.');
    } finally {
      setViewBackupBusy(false);
    }
  };

  const handleDownloadBackupCodes = () => {
    if (!backupCodes || backupCodes.length === 0) return;
    const text = `Orbit - Yedek Kurtarma Kodları\nHer kod yalnızca bir kez kullanılabilir.\n\n${backupCodes.join('\n')}\n`;
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'orbit-yedek-kodlari.txt';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleStart2FASetup = async () => {
    setTwoFactorBusy(true);
    try {
      const res = await apiFetch<{ secret: string; otpauthUri?: string; otpAuthUri?: string }>('/auth/2fa/setup', {
        method: 'POST',
      });
      setTwoFactorSetup({
        secret: res.secret,
        otpauthUri: res.otpauthUri || res.otpAuthUri || '',
      });
      setTwoFactorCodeInput('');
      setTwoFaEnableError('');
      setBackupCodes(null);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : '2FA başlatılamadı.', 'error');
    } finally {
      setTwoFactorBusy(false);
    }
  };

  const handleEnable2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!twoFactorCodeInput.trim()) {
      setTwoFaEnableError('Lütfen doğrulayıcı uygulamanızdaki kodu girin.');
      return;
    }
    setTwoFaEnableError('');
    setTwoFactorBusy(true);
    try {
      const res = await apiFetch<{ backupCodes: string[] }>('/auth/2fa/enable', {
        method: 'POST',
        body: JSON.stringify({ code: twoFactorCodeInput.trim() }),
      });
      setBackupCodes(res.backupCodes);
      setTwoFactorSetup(null);
      await refreshMe();
      showToast('İki adımlı doğrulama (2FA) etkinleştirildi!', 'success');
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Doğrulama kodu geçersiz.';
      setTwoFaEnableError(msg);
      showToast(msg, 'error');
    } finally {
      setTwoFactorBusy(false);
    }
  };

  const handleDisable2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: { password?: string; code?: string } = {};
    if (!twoFactorDisablePass) errs.password = 'Mevcut şifreniz boş bırakılamaz.';
    if (!twoFactorDisableCode.trim()) errs.code = '6 haneli kod veya yedek kod gereklidir.';
    setTwoFaDisableErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setTwoFactorBusy(true);
    try {
      await apiFetch('/auth/2fa/disable', {
        method: 'POST',
        body: JSON.stringify({
          password: twoFactorDisablePass,
          code: twoFactorDisableCode.trim(),
        }),
      });
      setTwoFactorDisablePass('');
      setTwoFactorDisableCode('');
      setBackupCodes(null);
      await refreshMe();
      showToast('İki adımlı doğrulama kapatıldı.', 'info');
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : '2FA kapatılamadı.';
      setTwoFaDisableErrors({ code: msg });
      showToast(msg, 'error');
    } finally {
      setTwoFactorBusy(false);
    }
  };

  const toBase64Url = (buf: ArrayBuffer | Uint8Array): string => {
    const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 1) {
      bin += String.fromCharCode(bytes[i]);
    }
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };

  const fromBase64Url = (str: string): ArrayBuffer => {
    const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
    const bin = atob(padded);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes.buffer;
  };

  const handleRegisterSecurityKey = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = securityKeyNameInput.trim();
    if (trimmedName.length < 2 || trimmedName.length > 48) {
      setSecurityKeyError('Anahtar adı 2 ile 48 karakter arasında olmalıdır.');
      return;
    }
    setSecurityKeyError('');
    setSecurityKeyBusy(true);
    try {
      const challengeRes = await apiFetch<{
        challenge: string;
        rpId: string;
        rpName: string;
        user: { id: string; name: string; displayName: string };
        excludeCredentialIds: string[];
      }>('/auth/security-keys/challenge', { method: 'POST' });

      let credentialId = '';
      let publicKey = '';
      let transports: string[] = [];

      const canAttemptWebAuthn =
        typeof window !== 'undefined' &&
        typeof window.PublicKeyCredential !== 'undefined' &&
        Boolean(navigator.credentials?.create);

      if (canAttemptWebAuthn) {
        try {
          const cred = (await navigator.credentials.create({
            publicKey: {
              challenge: fromBase64Url(challengeRes.challenge),
              rp: { id: challengeRes.rpId, name: challengeRes.rpName },
              user: {
                id: fromBase64Url(challengeRes.user.id),
                name: challengeRes.user.name,
                displayName: challengeRes.user.displayName,
              },
              pubKeyCredParams: [
                { type: 'public-key', alg: -7 },
                { type: 'public-key', alg: -257 },
              ],
              authenticatorSelection: {
                authenticatorAttachment: securityKeyTypeInput === 'passkey' ? 'platform' : 'cross-platform',
                userVerification: 'preferred',
                residentKey: securityKeyTypeInput === 'passkey' ? 'preferred' : 'discouraged',
              },
              excludeCredentials: (challengeRes.excludeCredentialIds || []).map((id) => ({
                type: 'public-key' as const,
                id: fromBase64Url(id),
              })),
              timeout: 45_000,
              attestation: 'none',
            },
          })) as PublicKeyCredential | null;

          if (cred) {
            credentialId = toBase64Url(cred.rawId);
            const resp = cred.response as AuthenticatorAttestationResponse & {
              getPublicKey?: () => ArrayBuffer | null;
              getTransports?: () => string[];
            };
            const spki = typeof resp.getPublicKey === 'function' ? resp.getPublicKey() : null;
            publicKey = spki
              ? toBase64Url(spki)
              : toBase64Url(resp.attestationObject);
            transports =
              typeof resp.getTransports === 'function'
                ? resp.getTransports()
                : [securityKeyTypeInput === 'passkey' ? 'internal' : 'usb'];
          }
        } catch (webAuthnErr) {
          const errName = webAuthnErr instanceof DOMException ? webAuthnErr.name : '';
          if (errName === 'InvalidStateError') {
            throw new Error('Bu cihaz veya anahtar zaten kayıtlı.');
          }
          if (errName !== 'NotAllowedError' && errName !== 'SecurityError' && errName !== 'NotSupportedError') {
            throw webAuthnErr;
          }
          // Fall back to WebCrypto device-bound keypair when iframe Permissions-Policy blocks WebAuthn
        }
      }

      if (!credentialId || !publicKey) {
        if (!window.crypto?.subtle) {
          throw new Error('Bu tarayıcıda güvenlik anahtarı oluşturma desteklenmiyor.');
        }
        const keyPair = await window.crypto.subtle.generateKey(
          { name: 'ECDSA', namedCurve: 'P-256' },
          true,
          ['sign', 'verify']
        );
        const exported = await window.crypto.subtle.exportKey('spki', keyPair.publicKey);
        const randomId = new Uint8Array(24);
        window.crypto.getRandomValues(randomId);
        credentialId = toBase64Url(randomId);
        publicKey = toBase64Url(exported);
        transports = [securityKeyTypeInput === 'passkey' ? 'internal' : 'usb'];
      }

      const created = await apiFetch<{ key: UserSecurityKeyItem }>('/auth/security-keys', {
        method: 'POST',
        body: JSON.stringify({
          name: trimmedName,
          keyType: securityKeyTypeInput,
          credentialId,
          publicKey,
          transports,
          challenge: challengeRes.challenge,
        }),
      });

      setSecurityKeys((prev) => [created.key, ...prev]);
      setSecurityKeyNameInput('');
      showToast(
        securityKeyTypeInput === 'passkey'
          ? 'Geçiş anahtarı (Passkey) eklendi.'
          : 'Güvenlik anahtarı eklendi.',
        'success'
      );
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
          ? err.message
          : 'Anahtar eklenemedi.';
      setSecurityKeyError(msg);
      showToast(msg, 'error');
    } finally {
      setSecurityKeyBusy(false);
    }
  };

  const handleDeleteSecurityKey = async (keyId: string) => {
    try {
      await apiFetch(`/auth/security-keys/${encodeURIComponent(keyId)}`, { method: 'DELETE' });
      setSecurityKeys((prev) => prev.filter((k) => k.id !== keyId));
      showToast('Güvenlik anahtarı kaldırıldı.', 'info');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Anahtar silinemedi.', 'error');
    }
  };

  const handleRequestEmailChange = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: { email?: string; password?: string } = {};
    const trimmedEmail = newEmailInput.trim();
    if (!trimmedEmail) {
      errs.email = 'Yeni e-posta adresi boş bırakılamaz.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      errs.email = 'Geçerli bir e-posta adresi girin.';
    }
    if (!emailChangePass) errs.password = 'Mevcut şifreniz boş bırakılamaz.';
    setEmailReqErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setEmailChangeBusy(true);
    try {
      const res = await apiFetch<{ verificationCode?: string | null; confirmationCode?: string | null; smtpConfigured: boolean }>(
        '/auth/change-email/request',
        {
          method: 'POST',
          body: JSON.stringify({ newEmail: trimmedEmail, password: emailChangePass }),
        }
      );
      setEmailChangeStep('confirm');
      const code = res.verificationCode || res.confirmationCode;
      if (code) setEmailChangeConfirmToken(code);
      showToast(
        res.smtpConfigured
          ? 'Onay kodu yeni e-posta adresinize gönderildi.'
          : 'SMTP olmadığı için onay kodu oluşturuldu.',
        'info'
      );
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'E-posta değişikliği başlatılamadı.';
      if (err instanceof ApiError && err.status === 403) {
        setEmailReqErrors({ password: msg });
      } else {
        setEmailReqErrors({ email: msg });
      }
      showToast(msg, 'error');
    } finally {
      setEmailChangeBusy(false);
    }
  };

  const resetAccountEmailFlow = () => {
    setEmailAccountStep('gate-idle');
    setEmailGateCode('');
    setEmailGateError('');
    setEmailGateDevCode(null);
    setEmailChangeDevCode(null);
    setEmailResendCooldown(0);
    setEmailCodeExpiresAt(null);
    setNewEmailInput('');
    setEmailChangePass('');
    setEmailChangeConfirmToken('');
    setEmailChangeStep('idle');
    setEmailReqErrors({});
    setEmailConfirmError('');
  };

  const handleSendCurrentEmailCode = async () => {
    setEmailGateError('');
    setEmailGateBusy(true);
    try {
      const res = await apiFetch<{
        email: string;
        expiresAt?: string;
        verificationCode?: string | null;
        smtpConfigured: boolean;
      }>('/auth/change-email/verify-current/request', {
        method: 'POST',
      });
      setEmailAccountStep('gate-code');
      setEmailGateCode('');
      setEmailGateDevCode(res.verificationCode || null);
      setEmailResendCooldown(60);
      setEmailNowMs(Date.now());
      setEmailCodeExpiresAt(res.expiresAt ? new Date(res.expiresAt).getTime() : Date.now() + 15 * 60_000);
      showToast(
        res.smtpConfigured
          ? `Doğrulama kodu ${res.email} adresine gönderildi.`
          : 'Doğrulama kodu oluşturuldu.',
        'info'
      );
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Doğrulama kodu gönderilemedi.';
      setEmailGateError(msg);
      showToast(msg, 'error');
    } finally {
      setEmailGateBusy(false);
    }
  };

  const handleVerifyCurrentEmailCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = emailGateCode.trim();
    if (!trimmed) {
      setEmailGateError('Doğrulama kodu alanı boş bırakılamaz.');
      return;
    }
    setEmailGateError('');
    setEmailGateBusy(true);
    try {
      await apiFetch<{ ok: boolean }>('/auth/change-email/verify-current/confirm', {
        method: 'POST',
        body: JSON.stringify({ code: trimmed }),
      });
      setEmailAccountStep('new-email');
      setEmailGateCode('');
      setEmailGateDevCode(null);
      setEmailResendCooldown(0);
      setEmailCodeExpiresAt(null);
      setNewEmailInput('');
      setEmailReqErrors({});
      showToast('Mevcut e-posta adresiniz doğrulandı. Şimdi yeni e-posta adresinizi girebilirsiniz.', 'success');
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Doğrulama kodu doğrulanamadı.';
      setEmailGateError(msg);
      showToast(msg, 'error');
    } finally {
      setEmailGateBusy(false);
    }
  };

  const handleRequestNewEmailFromAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: { email?: string } = {};
    const trimmedEmail = newEmailInput.trim();
    if (!trimmedEmail) {
      errs.email = 'Yeni e-posta adresi boş bırakılamaz.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      errs.email = 'Geçerli bir e-posta adresi girin.';
    } else if (profile?.email && trimmedEmail.toLowerCase() === profile.email.toLowerCase()) {
      errs.email = 'Yeni e-posta adresi mevcut adresinizle aynı olamaz.';
    }
    setEmailReqErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setEmailChangeBusy(true);
    try {
      const res = await apiFetch<{
        expiresAt?: string;
        verificationCode?: string | null;
        confirmationCode?: string | null;
        smtpConfigured: boolean;
      }>('/auth/change-email/request', {
        method: 'POST',
        body: JSON.stringify({ newEmail: trimmedEmail }),
      });
      setEmailAccountStep('new-email-confirm');
      setEmailChangeConfirmToken('');
      setEmailConfirmError('');
      setEmailChangeDevCode(res.verificationCode || res.confirmationCode || null);
      setEmailResendCooldown(60);
      setEmailNowMs(Date.now());
      setEmailCodeExpiresAt(res.expiresAt ? new Date(res.expiresAt).getTime() : Date.now() + 15 * 60_000);
      showToast(
        res.smtpConfigured
          ? `Onay kodu ${trimmedEmail} adresine gönderildi.`
          : 'Yeni e-posta onay kodu oluşturuldu.',
        'info'
      );
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'E-posta değişikliği başlatılamadı.';
      setEmailReqErrors({ email: msg });
      showToast(msg, 'error');
    } finally {
      setEmailChangeBusy(false);
    }
  };

  const handleConfirmEmailChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailChangeConfirmToken.trim()) {
      setEmailConfirmError('Onay kodu alanı boş bırakılamaz.');
      return;
    }
    setEmailConfirmError('');
    setEmailChangeBusy(true);
    try {
      const res = await apiFetch<{ email?: string; profile?: UserProfile }>('/auth/change-email/confirm', {
        method: 'POST',
        body: JSON.stringify({ code: emailChangeConfirmToken.trim() }),
      });
      const updatedEmail = res.email || res.profile?.email || newEmailInput.trim();
      resetAccountEmailFlow();
      if (editingAccountField === 'email') {
        setEditingAccountField(null);
      }
      await refreshMe();
      showToast(`E-posta adresiniz ${updatedEmail} olarak güncellendi.`, 'success');
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'E-posta doğrulanamadı.';
      setEmailConfirmError(msg);
      showToast(msg, 'error');
    } finally {
      setEmailChangeBusy(false);
    }
  };

  const handleExportAccountData = async () => {
    setExportingData(true);
    try {
      const token = getStoredToken();
      const resp = await fetch('/api/users/me/export', {
        credentials: 'include',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!resp.ok) throw new Error('Veri indirilemedi.');
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `orbit-hesap-verileri-${profile.username}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('Hesap verileriniz JSON olarak indirildi.', 'success');
    } catch {
      showToast('Veri dışa aktarılamadı.', 'error');
    } finally {
      setExportingData(false);
    }
  };

  const handleAddReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRemNote.trim()) {
      setReminderError('Hatırlatma notu boş bırakılamaz.');
      return;
    }
    setReminderError('');
    const mins = Math.max(1, Math.min(43200, Number(newRemMinutes) || 15));
    try {
      const res = await apiFetch<{ reminder: ReminderItem }>('/reminders', {
        method: 'POST',
        body: JSON.stringify({
          note: newRemNote.trim(),
          remindAt: new Date(Date.now() + mins * 60_000).toISOString(),
        }),
      });
      if (!res?.reminder?.id) {
        throw new Error('Hatırlatıcı sunucudan alınamadı.');
      }
      setRemindersList((prev) => [
        ...prev.filter((r): r is ReminderItem => Boolean(r && r.id)),
        res.reminder,
      ]);
      setNewRemNote('');
      showToast(`${mins} dakika sonrası için hatırlatıcı eklendi.`, 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Hatırlatıcı eklenemedi.', 'error');
    }
  };

  const handleSyncSnapshot = async () => {
    setSyncingSnapshot(true);
    try {
      const restored = await syncWorkspaceNow({ forceRecovery: true });
      await refreshMe();
      window.dispatchEvent(new CustomEvent('orbit:workspace-restored', { detail: restored }));
      const r = restored?.restored;
      const summaryParts: string[] = [];
      if (r?.serversCreated) summaryParts.push(`${r.serversCreated} sunucu`);
      if (r?.membersRestored) summaryParts.push(`${r.membersRestored} üye`);
      if (r?.joinedServersRestored) summaryParts.push(`${r.joinedServersRestored} sunucu üyeliği`);
      if (r?.channelsCreated) summaryParts.push(`${r.channelsCreated} kanal`);
      if (r?.rolesCreated) summaryParts.push(`${r.rolesCreated} rol`);
      if (r?.settingsRestored || r?.profileRestored) summaryParts.push('profil ve ayarlar');

      if (restored?.cloudStatus === 'error') {
        showToast(restored.cloudError || 'Bulut senkronizasyonu tamamlanamadı. Mevcut verileriniz korundu.', 'error');
        return;
      }

      if (summaryParts.length > 0) {
        showToast(`Veriler geri yüklendi: ${summaryParts.join(', ')} kurtarıldı.`, 'success');
      } else {
        showToast('Tüm sunucular, üyeler, profil ve tercihleriniz doğrulandı ve senkronize edildi.', 'success');
      }
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Senkronizasyon tamamlanamadı.', 'error');
    } finally {
      setSyncingSnapshot(false);
    }
  };

  const reloadInviteStats = async () => {
    setInviteLoading(true);
    try {
      const res = await apiFetch<InviteStatsResponse>('/invites/stats');
      setInviteStats(res);
    } catch {
      // ignore
    } finally {
      setInviteLoading(false);
    }
  };

  const handleCreatePersonalInvite = async () => {
    setCreatingInvite(true);
    try {
      await apiFetch('/invites/personal', { method: 'POST', body: JSON.stringify({}) });
      await reloadInviteStats();
      showToast('Yeni kişisel davet bağlantısı oluşturuldu.', 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Davet bağlantısı oluşturulamadı.', 'error');
    } finally {
      setCreatingInvite(false);
    }
  };

  const handleClaimInviteReward = async (campaignId: string) => {
    setClaimingCampaignId(campaignId);
    try {
      const res = await apiFetch<{ ok: boolean; rewardType: string; trialDays: number }>(
        `/invites/campaigns/${campaignId}/claim`,
        { method: 'POST' }
      );
      await Promise.all([refreshMe(), reloadInviteStats()]);
      showToast(
        res.rewardType === 'nova_trial'
          ? `${res.trialDays} günlük Orbit Nova ödülünüz hesabınıza tanımlandı!`
          : 'Davet kampanya ödülünüz hesabınıza tanımlandı!',
        'success'
      );
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Ödül alınamadı.', 'error');
    } finally {
      setClaimingCampaignId(null);
    }
  };

  const loadTicketDetail = async (ticketId: string) => {
    try {
      const res = await apiFetch<{ ticket: SupportTicket }>(`/support/tickets/${ticketId}`);
      if (res?.ticket?.id) {
        setSelectedTicket(res.ticket);
      }
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Destek talebi detayı yüklenemedi.', 'error');
    }
  };

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (ticketSubject.trim().length < 3 || ticketDescription.trim().length < 10) {
      showToast('Konu en az 3, açıklama en az 10 karakter olmalıdır.', 'error');
      return;
    }
    setSubmittingTicket(true);
    try {
      const fd = new FormData();
      fd.append('category', ticketCategory);
      fd.append('subject', ticketSubject.trim());
      fd.append('description', ticketDescription.trim());
      fd.append('appVersion', platformStatus?.appVersion || '2.5.0');
      fd.append('deviceInfo', navigator.userAgent.slice(0, 180));
      if (ticketFile) {
        fd.append('attachment', ticketFile);
      }
      const res = await apiFetch<{ ticket: SupportTicket }>('/support/tickets', {
        method: 'POST',
        body: fd,
      });
      const createdTicket = res?.ticket;
      if (!createdTicket || !createdTicket.id) {
        throw new Error('Destek talebi yanıtı geçersiz.');
      }
      setTickets((prev) => [
        createdTicket,
        ...prev.filter((t): t is SupportTicket => Boolean(t && t.id && t.id !== createdTicket.id)),
      ]);
      setSelectedTicket(createdTicket);
      setTicketSubject('');
      setTicketDescription('');
      setTicketFile(null);
      if (ticketFileInputRef.current) ticketFileInputRef.current.value = '';
      showToast(`Destek talebiniz oluşturuldu (${createdTicket.ticketCode}).`, 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Destek talebi gönderilemedi.', 'error');
    } finally {
      setSubmittingTicket(false);
    }
  };

  const handleSendTicketReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !ticketReplyBody.trim()) return;
    setSendingTicketReply(true);
    try {
      const res = await apiFetch<{ reply: NonNullable<SupportTicket['replies']>[number]; status: SupportTicket['status'] }>(
        `/support/tickets/${selectedTicket.id}/reply`,
        {
          method: 'POST',
          body: JSON.stringify({ body: ticketReplyBody.trim() }),
        }
      );
      setSelectedTicket((prev) =>
        prev
          ? {
              ...prev,
              status: res.status || prev.status,
              replies: [
                ...(prev.replies || []).filter((r) => Boolean(r && r.id)),
                ...(res?.reply?.id ? [res.reply] : []),
              ],
            }
          : prev
      );
      setTickets((prev) =>
        prev
          .filter((t): t is SupportTicket => Boolean(t && t.id))
          .map((t) => (t.id === selectedTicket.id ? { ...t, status: res.status || t.status } : t))
      );
      setTicketReplyBody('');
      showToast('Yanıtınız destek kaydına eklendi.', 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Yanıt gönderilemedi.', 'error');
    } finally {
      setSendingTicketReply(false);
    }
  };

  const handleCloseTicket = async (ticketId: string) => {
    try {
      await apiFetch(`/support/tickets/${ticketId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'closed' }),
      });
      setTickets((prev) =>
        prev
          .filter((t): t is SupportTicket => Boolean(t && t.id))
          .map((t) => (t.id === ticketId ? { ...t, status: 'closed' } : t))
      );
      setSelectedTicket((prev) => (prev && prev.id === ticketId ? { ...prev, status: 'closed' } : prev));
      showToast('Destek talebi kapatıldı.', 'info');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Talep kapatılamadı.', 'error');
    }
  };

  const fullTag = `${username || profile.username}#${profile.discriminator || '0000'}`;
  const maskedEmail = (() => {
    const raw = profile.email || '';
    const at = raw.indexOf('@');
    if (at <= 1) return raw;
    const local = raw.slice(0, at);
    return `${local.slice(0, 2)}${'*'.repeat(Math.min(6, Math.max(2, local.length - 2)))}${raw.slice(at)}`;
  })();
  const activeTabLabel =
    SETTINGS_CATEGORIES.flatMap((c) => c.items).find((i) => i.id === tab)?.label ||
    (tab === 'security' ? 'Güvenlik & Oturum' : 'Kullanıcı Ayarları');

  const reloadBillingOverview = async () => {
    try {
      const res = await apiFetch<BillingOverviewResponse>('/nitro/billing-overview');
      setBillingOverview(res);
    } catch {
      // ignore
    }
  };

  const selectCategoryTab = (id: SettingsTabId) => {
    setTab(id);
    setMobileMenuOpen(false);
  };

  const getMenuCurrentValue = (id: SettingsTabId): string | null => {
    switch (id) {
      case 'voice':
        return voice.pttEnabled ? 'Bas-Konuş' : 'Ses Algılama';
      case 'appearance':
        return settings.theme === 'light' ? 'Açık' : settings.theme === 'system' ? 'Sistem' : 'Koyu';
      case 'accessibility':
        return settings.reducedMotion ? 'Azaltılmış' : 'Normal';
      case 'language':
        return 'Türkçe';
      case 'chat':
        return settings.dataSaverMode ? 'Veri Tasarrufu' : 'Standart';
      case 'typingIndicator':
        return 'Açık';
      case 'webBrowser':
        return 'Uygulama İçi';
      case 'notifications':
        return settings.dndMode ? 'Rahatsız Etme' : settings.inAppNotifications ? 'Açık' : 'Kapalı';
      case 'appIcon':
        return 'Varsayılan';
      case 'advanced':
        return 'Standart';
      default:
        return null;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0B12]/80 backdrop-blur-md p-2 sm:p-6"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl h-[92dvh] sm:h-[88dvh] rounded-2xl bg-white dark:bg-[#151522] border border-slate-200 dark:border-[#29293D] shadow-2xl flex flex-col md:flex-row overflow-hidden animate-orbit-pop"
      >
        {/* Orbit Dikey Kategorili Menü (Mobilde tam ekran liste, masaüstünde sol ray) */}
        <aside
          className={`${
            mobileMenuOpen ? 'flex flex-1 md:flex-none' : 'hidden md:flex'
          } md:w-72 md:border-r border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#10111B] flex-col shrink-0 min-h-0`}
        >
          <div className="px-4 py-3.5 border-b border-slate-200 dark:border-[#29293D] flex items-center justify-between md:hidden">
            <h3 className="text-base font-bold font-display">Ayarlar</h3>
            <button type="button" onClick={onClose} className="p-2 rounded-lg hover:bg-slate-200 dark:hover:bg-[#222238] min-h-[40px] min-w-[40px] flex items-center justify-center">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-5">
            {SETTINGS_CATEGORIES.map((cat) => (
              <div key={cat.title} className="space-y-1">
                <p className="px-2.5 pb-1 text-[11px] font-semibold tracking-wide text-slate-500 dark:text-[#A1A1B5]">
                  {cat.title}
                </p>
                <div className="space-y-0.5 rounded-2xl bg-white/70 dark:bg-[#151522]/70 md:bg-transparent md:dark:bg-transparent p-1 md:p-0 border border-slate-200/70 dark:border-[#29293D]/60 md:border-0">
                  {cat.items.map((item) => {
                    const Icon = item.icon;
                    const active = tab === item.id;
                    const currentVal = getMenuCurrentValue(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => selectCategoryTab(item.id)}
                        className={`w-full px-3 py-2.5 md:py-2 rounded-xl text-xs font-medium flex items-center justify-between gap-2 transition-colors min-h-[44px] md:min-h-[38px] ${
                          active
                            ? 'md:bg-[#7C3AED] md:text-white bg-[#7C3AED]/15 text-[#7C3AED] dark:text-[#C084FC]'
                            : 'text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-[#222238]'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Icon className={`w-4 h-4 shrink-0 ${active ? 'md:text-white ' + item.iconColor : item.iconColor}`} />
                          <span className="truncate">{item.label}</span>
                        </span>
                        <span className="flex items-center gap-1.5 shrink-0 max-w-[110px]">
                          {currentVal && (
                            <span
                              className={`text-[11px] font-normal truncate ${
                                active ? 'md:text-white/85 text-[#A855F7]' : 'text-slate-400 dark:text-[#8E8EA6]'
                              }`}
                            >
                              {currentVal}
                            </span>
                          )}
                          <ChevronRight className="w-4 h-4 opacity-50 md:hidden shrink-0" />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            {( (profile.isFounder && onOpenAdminPanel) || onOpenAchievements || onOpenBadges ) && (
              <div className="space-y-1 pt-2 border-t border-slate-200 dark:border-[#29293D]">
                <p className="px-2.5 pb-1 text-[11px] font-semibold tracking-wide text-slate-500 dark:text-[#A1A1B5]">
                  Topluluk &amp; Ödüller
                </p>
                {profile.isFounder && onOpenAdminPanel && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAdminPanel();
                    }}
                    className="w-full px-3 py-2.5 md:py-2 rounded-xl text-xs font-bold flex items-center justify-between gap-2 text-amber-600 dark:text-amber-300 bg-amber-500/10 border border-amber-500/30 hover:bg-amber-500/20 min-h-[44px] md:min-h-[36px]"
                  >
                    <span className="flex items-center gap-2.5">
                      <Crown className="w-4 h-4 shrink-0 text-amber-400" />
                      Admin & Kurucu Paneli
                    </span>
                    <ChevronRight className="w-4 h-4 opacity-50 md:hidden shrink-0" />
                  </button>
                )}
                {onOpenAchievements && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAchievements();
                    }}
                    className="w-full px-3 py-2.5 md:py-2 rounded-xl text-xs font-medium flex items-center justify-between gap-2 text-amber-600 dark:text-amber-300 hover:bg-amber-500/10 min-h-[44px] md:min-h-[36px]"
                  >
                    <span className="flex items-center gap-2.5">
                      <Flame className="w-4 h-4 shrink-0 text-orange-400" />
                      Başarılar & Seri
                    </span>
                    <ChevronRight className="w-4 h-4 opacity-50 md:hidden shrink-0" />
                  </button>
                )}
                {onOpenBadges && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenBadges();
                    }}
                    className="w-full px-3 py-2.5 md:py-2 rounded-xl text-xs font-medium flex items-center justify-between gap-2 text-[#A855F7] dark:text-[#C084FC] hover:bg-[#A855F7]/10 min-h-[44px] md:min-h-[36px]"
                  >
                    <span className="flex items-center gap-2.5">
                      <Award className="w-4 h-4 shrink-0" />
                      Rozet Kataloğu
                    </span>
                    <ChevronRight className="w-4 h-4 opacity-50 md:hidden shrink-0" />
                  </button>
                )}
              </div>
            )}

            <div className="pt-2 border-t border-slate-200 dark:border-[#29293D]">
              <button
                type="button"
                onClick={() => {
                  void logout();
                  onClose();
                }}
                className="w-full px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center md:justify-start gap-2.5 bg-[#EF4444]/10 border border-[#EF4444]/25 text-[#EF4444] hover:bg-[#EF4444]/20 min-h-[44px] transition-colors"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                Çıkış Yap
              </button>
            </div>
          </div>
        </aside>

        {/* Detail Content Area */}
        <div className={`${mobileMenuOpen ? 'hidden md:flex' : 'flex'} flex-1 flex-col min-h-0 min-w-0`}>
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-[#29293D] flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="md:hidden px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-[#19192A] text-xs font-semibold inline-flex items-center gap-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Menü
              </button>
              <h3 className="text-base font-bold font-display truncate">
                {tab === 'account' ? 'Hesap Bilgileri' : activeTabLabel}
              </h3>
            </div>
            <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#222238] shrink-0">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 sm:p-5">
            <motion.div
              key={tab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-6"
            >
            {tab === 'account' && (
              <div className="max-w-lg space-y-5">
                {editingAccountField === null ? (
                  <>
                    <div className="space-y-2.5">
                      <p className="px-1 text-xs font-medium text-slate-500 dark:text-[#A1A1B5]">Hesap Bilgileri</p>
                      <div className="rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#19192A]/90 divide-y divide-slate-200/80 dark:divide-[#29293D] overflow-hidden">
                        <button
                          type="button"
                          onClick={() => {
                            setUsername(profile.username || '');
                            setProfileErrors({});
                            setEditingAccountField('username');
                          }}
                          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-100/80 dark:hover:bg-[#222238]/70 transition-colors"
                        >
                          <span className="text-sm font-medium text-slate-900 dark:text-[#F8FAFC]">Kullanıcı Adı</span>
                          <span className="flex items-center gap-2 min-w-0">
                            <span className="text-sm text-slate-500 dark:text-[#A1A1B5] truncate">
                              {profile.username}
                            </span>
                            <ChevronRight className="w-4 h-4 text-slate-400 dark:text-[#A1A1B5] shrink-0" />
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setDisplayName(profile.displayName || '');
                            setProfileErrors({});
                            setEditingAccountField('displayName');
                          }}
                          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-100/80 dark:hover:bg-[#222238]/70 transition-colors"
                        >
                          <span className="text-sm font-medium text-slate-900 dark:text-[#F8FAFC]">Görünen Ad</span>
                          <span className="flex items-center gap-2 min-w-0">
                            <span className="text-sm text-slate-500 dark:text-[#A1A1B5] truncate">
                              {profile.displayName}
                            </span>
                            <ChevronRight className="w-4 h-4 text-slate-400 dark:text-[#A1A1B5] shrink-0" />
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            resetAccountEmailFlow();
                            setEditingAccountField('email');
                          }}
                          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-100/80 dark:hover:bg-[#222238]/70 transition-colors"
                        >
                          <span className="text-sm font-medium text-slate-900 dark:text-[#F8FAFC]">E-posta</span>
                          <span className="flex items-center gap-2 min-w-0">
                            <span className="text-sm text-slate-500 dark:text-[#A1A1B5] truncate">
                              {profile.email || 'Ekle'}
                            </span>
                            <ChevronRight className="w-4 h-4 text-slate-400 dark:text-[#A1A1B5] shrink-0" />
                          </span>
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      <p className="px-1 text-xs font-medium text-slate-500 dark:text-[#A1A1B5]">Hesap Güvenliği</p>
                      <div className="rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#19192A]/90 divide-y divide-slate-200/80 dark:divide-[#29293D] overflow-hidden">
                        <button
                          type="button"
                          onClick={() => {
                            setCurrentPassword('');
                            setNewPassword('');
                            setConfirmPassword('');
                            setShowCurrentAccountPass(false);
                            setShowNewAccountPass(false);
                            setPasswordErrors({});
                            setEditingAccountField('password');
                          }}
                          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-100/80 dark:hover:bg-[#222238]/70 transition-colors"
                        >
                          <span className="text-sm font-medium text-slate-900 dark:text-[#F8FAFC]">Şifre</span>
                          <span className="flex items-center gap-2 min-w-0">
                            <span className="text-sm text-slate-500 dark:text-[#A1A1B5] truncate">
                              {profile.hasPassword === false ? 'Oluştur' : '••••••••'}
                            </span>
                            <ChevronRight className="w-4 h-4 text-slate-400 dark:text-[#A1A1B5] shrink-0" />
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setSecurityKeyError('');
                            setSecurityKeyNameInput('');
                            setEditingAccountField('securityKeys');
                          }}
                          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-100/80 dark:hover:bg-[#222238]/70 transition-colors"
                        >
                          <span className="text-sm font-medium text-slate-900 dark:text-[#F8FAFC]">
                            Güvenlik Anahtarları & Geçiş Anahtarları
                          </span>
                          <span className="flex items-center gap-2 min-w-0">
                            <span className="text-sm text-slate-500 dark:text-[#A1A1B5] truncate">
                              {securityKeys.length > 0 ? `${securityKeys.length} Kayıtlı` : 'Geçiş Anahtarları'}
                            </span>
                            <ChevronRight className="w-4 h-4 text-slate-400 dark:text-[#A1A1B5] shrink-0" />
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setTwoFactorSetup(null);
                            setTwoFactorCodeInput('');
                            setTwoFaEnableError('');
                            setTwoFactorDisablePass('');
                            setTwoFactorDisableCode('');
                            setTwoFaDisableErrors({});
                            setEditingAccountField('twoFactor');
                          }}
                          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-100/80 dark:hover:bg-[#222238]/70 transition-colors"
                        >
                          <span className="text-sm font-medium text-slate-900 dark:text-[#F8FAFC]">
                            Doğrulayıcı Uygulamayı Etkinleştir
                          </span>
                          <span className="flex items-center gap-2 min-w-0">
                            <span
                              className={`text-sm truncate ${
                                profile.twoFactorEnabled
                                  ? 'text-[#22C55E] font-medium'
                                  : 'text-slate-500 dark:text-[#A1A1B5]'
                              }`}
                            >
                              {profile.twoFactorEnabled ? 'Etkin' : 'Kapalı'}
                            </span>
                            <ChevronRight className="w-4 h-4 text-slate-400 dark:text-[#A1A1B5] shrink-0" />
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setBackupCodes(null);
                            setViewBackupPass('');
                            setViewBackupTotpCode('');
                            setShowViewBackupPass(false);
                            setViewBackupError('');
                            setViewBackupLegacyNotice(false);
                            setShowRegenForm(false);
                            setRegenPass('');
                            setRegenCode('');
                            setRegenError('');
                            if (profile.twoFactorEnabled) {
                              apiFetch<{ enabled: boolean; remaining: number }>('/auth/2fa/backup-codes/status')
                                .then((res) =>
                                  setBackupRemaining(typeof res?.remaining === 'number' ? res.remaining : null)
                                )
                                .catch(() => {});
                            }
                            setEditingAccountField('backupCodes');
                          }}
                          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-100/80 dark:hover:bg-[#222238]/70 transition-colors"
                        >
                          <span className="text-sm font-medium text-slate-900 dark:text-[#F8FAFC]">
                            Yedek Kodları Görüntüleme
                          </span>
                          <span className="flex items-center gap-2 min-w-0">
                            <span className="text-sm text-slate-500 dark:text-[#A1A1B5] truncate">
                              {profile.twoFactorEnabled ? 'Şifre ile Görüntüle' : '2FA Gerekli'}
                            </span>
                            <ChevronRight className="w-4 h-4 text-slate-400 dark:text-[#A1A1B5] shrink-0" />
                          </span>
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      <p className="px-1 text-xs font-medium text-slate-500 dark:text-[#A1A1B5]">Hesap Durumu</p>
                      <div className="rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#19192A]/90 overflow-hidden">
                        <button
                          type="button"
                          onClick={() => setEditingAccountField('accountStatus')}
                          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-100/80 dark:hover:bg-[#222238]/70 transition-colors"
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                                accountStatus?.standing === 'restricted'
                                  ? 'bg-[#EF4444]'
                                  : accountStatus?.standing === 'warning'
                                  ? 'bg-[#F59E0B]'
                                  : 'bg-[#22C55E]'
                              }`}
                            />
                            <span className="text-sm font-medium text-slate-900 dark:text-[#F8FAFC] truncate">
                              Hesap Durumu
                            </span>
                          </span>
                          <span className="flex items-center gap-2 min-w-0">
                            <span
                              className={`text-sm font-medium truncate ${
                                accountStatus?.standing === 'restricted'
                                  ? 'text-[#EF4444]'
                                  : accountStatus?.standing === 'warning'
                                  ? 'text-[#F59E0B]'
                                  : 'text-[#22C55E]'
                              }`}
                            >
                              {accountStatusLoading && !accountStatus
                                ? 'Kontrol ediliyor...'
                                : accountStatus?.standingLabel || 'İyi Durumda'}
                            </span>
                            <ChevronRight className="w-4 h-4 text-slate-400 dark:text-[#A1A1B5] shrink-0" />
                          </span>
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      <p className="px-1 text-xs font-medium text-slate-500 dark:text-[#A1A1B5]">Hesap Yönetimi</p>
                      <div className="rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#19192A]/90 divide-y divide-slate-200/80 dark:divide-[#29293D] overflow-hidden">
                        <button
                          type="button"
                          onClick={() => {
                            setDisablePassword('');
                            setDisableConfirmText('');
                            setDisablePassError('');
                            setEditingAccountField('disableAccount');
                          }}
                          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-100/80 dark:hover:bg-[#222238]/70 transition-colors"
                        >
                          <span className="text-sm font-medium text-amber-600 dark:text-amber-400">
                            Hesabı Devre Dışı Bırak
                          </span>
                          <span className="flex items-center gap-2 min-w-0">
                            <span className="text-xs text-slate-500 dark:text-[#A1A1B5] truncate">Geçici</span>
                            <ChevronRight className="w-4 h-4 text-slate-400 dark:text-[#A1A1B5] shrink-0" />
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setDeletePassword('');
                            setDeleteConfirmText('');
                            setDeletePassError('');
                            setEditingAccountField('deleteAccount');
                          }}
                          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#EF4444]/10 transition-colors"
                        >
                          <span className="text-sm font-semibold text-[#EF4444]">Hesabı Sil</span>
                          <span className="flex items-center gap-2 min-w-0">
                            <span className="text-xs text-[#EF4444]/80 truncate">Kalıcı</span>
                            <ChevronRight className="w-4 h-4 text-[#EF4444]/70 shrink-0" />
                          </span>
                        </button>
                      </div>
                    </div>
                  </>
                ) : editingAccountField === 'securityKeys' ? (
                  <div className="space-y-4">
                    <button
                      type="button"
                      onClick={() => {
                        setSecurityKeyError('');
                        setSecurityKeyNameInput('');
                        setEditingAccountField(null);
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-[#A1A1B5] hover:text-slate-900 dark:hover:text-white"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Hesap Güvenliği
                    </button>

                    <div className="rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#19192A]/90 p-4 space-y-4">
                      <div className="space-y-1">
                        <h4 className="text-base font-bold text-slate-900 dark:text-[#F8FAFC]">
                          Güvenlik ve Geçiş Anahtarları
                        </h4>
                        <p className="text-xs text-slate-500 dark:text-[#A1A1B5] leading-relaxed">
                          Hesabına parola girmeden veya ek doğrulama ile giriş yapmak için geçiş anahtarı (Passkey) ya da donanım güvenlik anahtarı ekle.
                        </p>
                      </div>

                      <form noValidate onSubmit={handleRegisterSecurityKey} className="space-y-3">
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setSecurityKeyTypeInput('passkey')}
                            className={`h-10 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                              securityKeyTypeInput === 'passkey'
                                ? 'border-[#A855F7] bg-[#7C3AED]/15 text-[#7C3AED] dark:text-[#C084FC]'
                                : 'border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#10111B] text-slate-600 dark:text-[#A1A1B5]'
                            }`}
                          >
                            <Fingerprint className="w-3.5 h-3.5 shrink-0" />
                            Geçiş Anahtarı
                          </button>
                          <button
                            type="button"
                            onClick={() => setSecurityKeyTypeInput('hardware_key')}
                            className={`h-10 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                              securityKeyTypeInput === 'hardware_key'
                                ? 'border-[#A855F7] bg-[#7C3AED]/15 text-[#7C3AED] dark:text-[#C084FC]'
                                : 'border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#10111B] text-slate-600 dark:text-[#A1A1B5]'
                            }`}
                          >
                            <Key className="w-3.5 h-3.5 shrink-0" />
                            Güvenlik Anahtarı
                          </button>
                        </div>

                        <div className="space-y-1.5">
                          <label
                            htmlFor="orbit-account-security-key-name"
                            className="block text-xs font-semibold text-slate-600 dark:text-[#A1A1B5]"
                          >
                            Anahtar Adı
                          </label>
                          <input
                            id="orbit-account-security-key-name"
                            type="text"
                            autoFocus
                            maxLength={48}
                            value={securityKeyNameInput}
                            onChange={(e) => {
                              setSecurityKeyNameInput(e.target.value);
                              if (securityKeyError) setSecurityKeyError('');
                            }}
                            aria-invalid={Boolean(securityKeyError)}
                            placeholder={
                              securityKeyTypeInput === 'passkey'
                                ? 'Örn: Touch ID, Face ID veya Cihazım'
                                : 'Örn: YubiKey 5C NFC'
                            }
                            className={`w-full h-10 px-3 rounded-xl bg-white dark:bg-[#10111B] border text-sm focus:outline-none focus:ring-2 focus:ring-[#A855F7]/50 ${
                              securityKeyError ? 'border-[#EF4444]' : 'border-slate-200 dark:border-[#29293D]'
                            }`}
                          />
                          {securityKeyError && (
                            <p role="alert" className="text-[11px] font-medium text-[#EF4444]">
                              {securityKeyError}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center justify-center pt-0.5">
                          <button
                            type="submit"
                            disabled={securityKeyBusy}
                            className="h-10 px-6 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            {securityKeyBusy
                              ? 'Kaydediliyor...'
                              : securityKeyTypeInput === 'passkey'
                              ? 'Geçiş Anahtarı Ekle'
                              : 'Güvenlik Anahtarı Ekle'}
                          </button>
                        </div>
                      </form>

                      <div className="pt-3 border-t border-slate-200/80 dark:border-[#29293D] space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-600 dark:text-[#A1A1B5]">Kayıtlı Anahtarlar</span>
                          <span className="text-[11px] text-slate-400 dark:text-[#A1A1B5]">
                            {securityKeys.length}/10
                          </span>
                        </div>

                        {securityKeysLoading ? (
                          <p className="text-xs text-slate-500 dark:text-[#A1A1B5] py-2">Yükleniyor...</p>
                        ) : securityKeys.length === 0 ? (
                          <p className="text-xs text-slate-500 dark:text-[#A1A1B5] py-2">
                            Henüz kayıtlı güvenlik veya geçiş anahtarı eklenmemiş.
                          </p>
                        ) : (
                          <div className="divide-y divide-slate-200/80 dark:divide-[#29293D] rounded-xl border border-slate-200/80 dark:border-[#29293D] bg-white dark:bg-[#10111B] overflow-hidden">
                            {securityKeys.map((item) => (
                              <div key={item.id} className="px-3 py-2.5 flex items-center justify-between gap-2.5">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span className="w-8 h-8 rounded-lg bg-[#7C3AED]/15 text-[#A855F7] flex items-center justify-center shrink-0">
                                    {item.keyType === 'passkey' ? (
                                      <Fingerprint className="w-4 h-4" />
                                    ) : (
                                      <Key className="w-4 h-4" />
                                    )}
                                  </span>
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <span className="text-xs font-semibold text-slate-900 dark:text-[#F8FAFC] truncate">
                                        {item.name}
                                      </span>
                                      <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#19192A] text-[10px] font-medium text-slate-500 dark:text-[#A1A1B5] shrink-0">
                                        {item.keyType === 'passkey' ? 'Geçiş Anahtarı' : 'Güvenlik Anahtarı'}
                                      </span>
                                    </div>
                                    <p className="text-[11px] font-mono text-slate-400 dark:text-[#A1A1B5] truncate">
                                      {item.credentialIdPreview} · {formatSessionDate(item.createdAt)}
                                    </p>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteSecurityKey(item.id)}
                                  aria-label={`${item.name} anahtarını kaldır`}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-[#EF4444] hover:bg-[#EF4444]/10 transition-colors shrink-0"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ) : editingAccountField === 'password' ? (
                  <div className="space-y-4">
                    <button
                      type="button"
                      onClick={() => {
                        setCurrentPassword('');
                        setNewPassword('');
                        setConfirmPassword('');
                        setShowCurrentAccountPass(false);
                        setShowNewAccountPass(false);
                        setPasswordErrors({});
                        setEditingAccountField(null);
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-[#A1A1B5] hover:text-slate-900 dark:hover:text-white"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Hesap Güvenliği
                    </button>

                    <form
                      noValidate
                      onSubmit={handleChangePassword}
                      className="rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#19192A]/90 p-4 space-y-4"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <h4 className="text-base font-bold text-slate-900 dark:text-[#F8FAFC]">
                            {profile.hasPassword === false ? 'Hesap şifreni oluştur' : 'Şifreni güncelle'}
                          </h4>
                          <button
                            type="button"
                            disabled={sendingResetLink}
                            onClick={() => void handleSendAccountPasswordReset()}
                            className="text-[11px] font-semibold text-[#A855F7] hover:underline inline-flex items-center gap-1"
                          >
                            <RefreshCw className={`w-3 h-3 ${sendingResetLink ? 'animate-spin' : ''}`} />
                            Şifremi unuttum
                          </button>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
                          {profile.hasPassword === false
                            ? 'Lütfen yeni şifreni gir.'
                            : 'Lütfen mevcut şifreni ve yeni şifreni gir.'}
                        </p>
                      </div>

                      {profile.hasPassword !== false && (
                        <div className="space-y-1.5">
                          <label
                            htmlFor="orbit-account-current-pass"
                            className="block text-xs font-semibold text-slate-600 dark:text-[#A1A1B5]"
                          >
                            Mevcut Şifren
                          </label>
                          <div className="relative">
                            <input
                              id="orbit-account-current-pass"
                              type={showCurrentAccountPass ? 'text' : 'password'}
                              autoFocus
                              value={currentPassword}
                              onChange={(e) => {
                                setCurrentPassword(e.target.value);
                                if (passwordErrors.current) setPasswordErrors((p) => ({ ...p, current: undefined }));
                              }}
                              aria-invalid={Boolean(passwordErrors.current)}
                              placeholder="Mevcut şifren"
                              className={`w-full h-10 pl-3 pr-10 rounded-xl bg-white dark:bg-[#10111B] border text-sm focus:outline-none focus:ring-2 focus:ring-[#A855F7]/50 ${
                                passwordErrors.current ? 'border-[#EF4444]' : 'border-slate-200 dark:border-[#29293D]'
                              }`}
                            />
                            <button
                              type="button"
                              onClick={() => setShowCurrentAccountPass((prev) => !prev)}
                              aria-label={showCurrentAccountPass ? 'Şifreyi gizle' : 'Şifreyi göster'}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                            >
                              {showCurrentAccountPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          </div>
                          {passwordErrors.current && (
                            <p role="alert" className="text-[11px] font-medium text-[#EF4444]">
                              {passwordErrors.current}
                            </p>
                          )}
                        </div>
                      )}

                      <div className="space-y-1.5">
                        <label
                          htmlFor="orbit-account-new-pass"
                          className="block text-xs font-semibold text-slate-600 dark:text-[#A1A1B5]"
                        >
                          Yeni Şifren
                        </label>
                        <div className="relative">
                          <input
                            id="orbit-account-new-pass"
                            type={showNewAccountPass ? 'text' : 'password'}
                            autoFocus={profile.hasPassword === false}
                            value={newPassword}
                            onChange={(e) => {
                              setNewPassword(e.target.value);
                              if (passwordErrors.next) setPasswordErrors((p) => ({ ...p, next: undefined }));
                            }}
                            aria-invalid={Boolean(passwordErrors.next)}
                            placeholder="Yeni şifren"
                            className={`w-full h-10 pl-3 pr-10 rounded-xl bg-white dark:bg-[#10111B] border text-sm focus:outline-none focus:ring-2 focus:ring-[#A855F7]/50 ${
                              passwordErrors.next ? 'border-[#EF4444]' : 'border-slate-200 dark:border-[#29293D]'
                            }`}
                          />
                          <button
                            type="button"
                            onClick={() => setShowNewAccountPass((prev) => !prev)}
                            aria-label={showNewAccountPass ? 'Şifreyi gizle' : 'Şifreyi göster'}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                          >
                            {showNewAccountPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                        {passwordErrors.next ? (
                          <p role="alert" className="text-[11px] font-medium text-[#EF4444]">
                            {passwordErrors.next}
                          </p>
                        ) : (
                          <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">En az 8 karakter olmalıdır.</p>
                        )}
                      </div>

                      <div className="flex items-center justify-center pt-1">
                        <button
                          type="submit"
                          disabled={changingPassword}
                          className="h-10 px-8 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-xs font-semibold transition-colors"
                        >
                          {changingPassword ? 'Değiştiriliyor...' : 'Şifreyi Değiştir'}
                        </button>
                      </div>
                    </form>
                  </div>
                ) : editingAccountField === 'twoFactor' ? (
                  <div className="space-y-4">
                    <button
                      type="button"
                      onClick={() => {
                        setTwoFactorSetup(null);
                        setTwoFactorCodeInput('');
                        setTwoFaEnableError('');
                        setTwoFactorDisablePass('');
                        setTwoFactorDisableCode('');
                        setTwoFaDisableErrors({});
                        setEditingAccountField(null);
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-[#A1A1B5] hover:text-slate-900 dark:hover:text-white"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Hesap Güvenliği
                    </button>

                    <div className="rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#19192A]/90 p-4 space-y-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <ShieldCheck
                            className={`w-4 h-4 ${profile.twoFactorEnabled ? 'text-[#22C55E]' : 'text-[#A855F7]'}`}
                          />
                          <span className="text-xs font-semibold text-slate-900 dark:text-[#F8FAFC]">
                            İki Aşamalı Doğrulama (2FA)
                          </span>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                            profile.twoFactorEnabled
                              ? 'bg-[#22C55E]/15 text-[#22C55E]'
                              : 'bg-slate-200 dark:bg-[#10111B] text-slate-500 dark:text-[#A1A1B5]'
                          }`}
                        >
                          {profile.twoFactorEnabled ? 'Açık' : 'Kapalı'}
                        </span>
                      </div>

                      <p className="text-xs text-slate-500 dark:text-[#A1A1B5] leading-relaxed">
                        {profile.twoFactorEnabled
                          ? 'Hesabınız doğrulayıcı uygulama (TOTP) ile korunuyor.'
                          : 'Google Authenticator veya Authy ile girişlerinize ek koruma katmanı ekleyin.'}
                      </p>

                      {!profile.twoFactorEnabled && !twoFactorSetup && (
                        <div className="flex items-center justify-end gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => setEditingAccountField(null)}
                            className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-[#29293D] text-xs font-semibold text-slate-600 dark:text-[#A1A1B5] hover:bg-slate-100 dark:hover:bg-[#222238]"
                          >
                            İptal
                          </button>
                          <button
                            type="button"
                            disabled={twoFactorBusy}
                            onClick={() => void handleStart2FASetup()}
                            className="h-9 px-4 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                            2FA Kurulumunu Başlat
                          </button>
                        </div>
                      )}

                      {twoFactorSetup && (
                        <form
                          noValidate
                          onSubmit={handleEnable2FA}
                          className="space-y-3 pt-2 border-t border-slate-200 dark:border-[#29293D]"
                        >
                          <div className="p-3 rounded-xl bg-white dark:bg-[#10111B] border border-slate-200 dark:border-[#29293D] space-y-2 text-xs">
                            <p className="text-slate-500 dark:text-[#A1A1B5]">
                              QR kodu doğrulayıcı uygulamanızla tarayın veya gizli anahtarı elle ekleyin:
                            </p>
                            {twoFactorQr && (
                          <div className="flex justify-center py-1">
                            <img src={twoFactorQr} alt="2FA QR kodu" width={176} height={176} className="rounded-xl bg-white p-2" />
                          </div>
                        )}

                            <div className="flex items-center justify-between gap-2 bg-slate-100 dark:bg-[#19192A] px-2.5 py-1.5 rounded-lg">
                              <code className="font-mono text-[#C084FC] select-all break-all">{twoFactorSetup.secret}</code>
                              <button
                                type="button"
                                onClick={() => {
                                  void navigator.clipboard?.writeText(twoFactorSetup.secret);
                                  showToast('2FA gizli anahtarı kopyalandı.', 'success');
                                }}
                                className="p-1 text-slate-400 hover:text-white shrink-0"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <label
                              htmlFor="orbit-account-2fa-enable"
                              className="block text-xs font-semibold text-slate-600 dark:text-[#A1A1B5]"
                            >
                              Doğrulama Kodu
                            </label>
                            <input
                              id="orbit-account-2fa-enable"
                              type="text"
                              autoFocus
                              maxLength={8}
                              value={twoFactorCodeInput}
                              onChange={(e) => {
                                setTwoFactorCodeInput(e.target.value);
                                if (twoFaEnableError) setTwoFaEnableError('');
                              }}
                              placeholder="6 haneli doğrulama kodu"
                              className={`w-full h-10 px-3 rounded-xl bg-white dark:bg-[#10111B] border text-sm font-mono tracking-widest focus:outline-none focus:ring-2 focus:ring-[#A855F7]/50 ${
                                twoFaEnableError ? 'border-[#EF4444]' : 'border-slate-200 dark:border-[#29293D]'
                              }`}
                            />
                            {twoFaEnableError && (
                              <p role="alert" className="text-[11px] font-medium text-[#EF4444]">
                                {twoFaEnableError}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setTwoFactorSetup(null)}
                              className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-[#29293D] text-xs font-semibold text-slate-600 dark:text-[#A1A1B5]"
                            >
                              İptal
                            </button>
                            <button
                              type="submit"
                              disabled={twoFactorBusy}
                              className="h-9 px-5 rounded-xl bg-[#22C55E] hover:bg-emerald-600 disabled:opacity-50 text-white text-xs font-semibold"
                            >
                              Onayla
                            </button>
                          </div>
                        </form>
                      )}

                      {backupCodes && backupCodes.length > 0 && (
                        <div className="p-3 rounded-xl bg-[#F59E0B]/10 border border-[#F59E0B]/30 space-y-2 text-xs">
                          <p className="font-bold text-[#F59E0B]">Tek Kullanımlık Yedek Kurtarma Kodları:</p>
                          <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px]">
                            {backupCodes.map((c) => (
                              <span key={c} className="px-2 py-1 rounded bg-black/20 text-center select-all">
                                {c}
                              </span>
                            ))}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              void navigator.clipboard?.writeText(backupCodes.join('\n'));
                              showToast('Kurtarma kodları kopyalandı.', 'success');
                            }}
                            className="text-[11px] text-[#F59E0B] hover:underline inline-flex items-center gap-1"
                          >
                            <Copy className="w-3 h-3" /> Tüm Kodları Kopyala
                          </button>
                        </div>
                      )}

                      {profile.twoFactorEnabled && (
                        <form
                          noValidate
                          onSubmit={handleDisable2FA}
                          className="pt-3 border-t border-slate-200 dark:border-[#29293D] space-y-3"
                        >
                          <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">
                            2FA&apos;yı kapatmak için şifrenizi ve güncel doğrulama kodunu girin:
                          </p>
                          <div className="space-y-2">
                            <div className="space-y-1">
                              <input
                                type="password"
                                value={twoFactorDisablePass}
                                onChange={(e) => {
                                  setTwoFactorDisablePass(e.target.value);
                                  if (twoFaDisableErrors.password) {
                                    setTwoFaDisableErrors((p) => ({ ...p, password: undefined }));
                                  }
                                }}
                                placeholder="Mevcut şifreniz"
                                className={`w-full h-10 px-3 rounded-xl bg-white dark:bg-[#10111B] border text-sm ${
                                  twoFaDisableErrors.password ? 'border-[#EF4444]' : 'border-slate-200 dark:border-[#29293D]'
                                }`}
                              />
                              {twoFaDisableErrors.password && (
                                <p role="alert" className="text-[11px] font-medium text-[#EF4444]">
                                  {twoFaDisableErrors.password}
                                </p>
                              )}
                            </div>
                            <div className="space-y-1">
                              <input
                                type="text"
                                value={twoFactorDisableCode}
                                onChange={(e) => {
                                  setTwoFactorDisableCode(e.target.value);
                                  if (twoFaDisableErrors.code) setTwoFaDisableErrors((p) => ({ ...p, code: undefined }));
                                }}
                                placeholder="6 haneli kod veya yedek kod"
                                className={`w-full h-10 px-3 rounded-xl bg-white dark:bg-[#10111B] border text-sm font-mono ${
                                  twoFaDisableErrors.code ? 'border-[#EF4444]' : 'border-slate-200 dark:border-[#29293D]'
                                }`}
                              />
                              {twoFaDisableErrors.code && (
                                <p role="alert" className="text-[11px] font-medium text-[#EF4444]">
                                  {twoFaDisableErrors.code}
                                </p>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <button
                              type="button"
                              onClick={() => {
                                setBackupCodes(null);
                                setViewBackupPass('');
                                setViewBackupTotpCode('');
                                setShowViewBackupPass(false);
                                setViewBackupError('');
                                setViewBackupLegacyNotice(false);
                                setEditingAccountField('backupCodes');
                              }}
                              className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-[#29293D] text-xs font-semibold text-slate-700 dark:text-[#F8FAFC] hover:bg-slate-100 dark:hover:bg-[#222238] inline-flex items-center gap-1.5"
                            >
                              <KeyRound className="w-3.5 h-3.5 text-[#A855F7]" />
                              Yedek Kodları Görüntüle
                            </button>
                            <button
                              type="submit"
                              disabled={twoFactorBusy}
                              className="h-9 px-4 rounded-xl border border-[#EF4444]/40 text-[#EF4444] hover:bg-[#EF4444]/10 text-xs font-semibold"
                            >
                              2FA Kapat
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  </div>
                ) : editingAccountField === 'backupCodes' ? (
                  <div className="space-y-4">
                    <button
                      type="button"
                      onClick={() => {
                        setBackupCodes(null);
                        setViewBackupPass('');
                        setViewBackupTotpCode('');
                        setShowViewBackupPass(false);
                        setViewBackupError('');
                        setViewBackupLegacyNotice(false);
                        setShowRegenForm(false);
                        setEditingAccountField(null);
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-[#A1A1B5] hover:text-slate-900 dark:hover:text-white"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Hesap Güvenliği
                    </button>

                    <div className="rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#19192A]/90 p-4 space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <div className="space-y-0.5">
                          <h4 className="text-base font-bold text-slate-900 dark:text-[#F8FAFC]">
                            Yedek Kodları Görüntüleme
                          </h4>
                          <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
                            Doğrulayıcı uygulamana erişemediğinde tek kullanımlık yedek kurtarma kodlarınla giriş yapabilirsin.
                          </p>
                        </div>
                        {profile.twoFactorEnabled && backupRemaining !== null && (
                          <span className="px-2.5 py-1 rounded-lg bg-[#7C3AED]/15 text-[#C084FC] text-[11px] font-mono font-semibold shrink-0">
                            {backupRemaining} kod
                          </span>
                        )}
                      </div>

                      {!profile.twoFactorEnabled ? (
                        <div className="rounded-xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#10111B] p-4 space-y-3">
                          <p className="text-xs text-slate-600 dark:text-[#A1A1B5] leading-relaxed">
                            Yedek kurtarma kodlarını görüntülemek için önce{' '}
                            <span className="font-semibold text-slate-900 dark:text-white">
                              Doğrulayıcı Uygulamayı Etkinleştir
                            </span>{' '}
                            bölümünden iki adımlı doğrulamayı açmalısın.
                          </p>
                          <button
                            type="button"
                            onClick={() => setEditingAccountField('twoFactor')}
                            className="h-9 px-4 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                          >
                            <ShieldCheck className="w-3.5 h-3.5" />
                            Doğrulayıcı Uygulamayı Etkinleştir
                          </button>
                        </div>
                      ) : backupCodes && backupCodes.length > 0 ? (
                        <div className="space-y-3">
                          <div className="p-3.5 rounded-xl bg-[#F59E0B]/10 border border-[#F59E0B]/30 space-y-2.5 text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <p className="font-bold text-[#F59E0B]">Tek Kullanımlık Yedek Kurtarma Kodların</p>
                              <button
                                type="button"
                                onClick={() => setBackupCodes(null)}
                                className="text-[11px] text-slate-500 dark:text-[#A1A1B5] hover:text-slate-900 dark:hover:text-white"
                              >
                                Gizle
                              </button>
                            </div>
                            <div className="grid grid-cols-2 gap-2 font-mono text-xs">
                              {backupCodes.map((c) => (
                                <span
                                  key={c}
                                  className="px-2.5 py-1.5 rounded-lg bg-white/80 dark:bg-[#10111B] border border-[#F59E0B]/20 text-center font-semibold select-all text-slate-900 dark:text-[#F8FAFC]"
                                >
                                  {c}
                                </span>
                              ))}
                            </div>
                            <div className="flex items-center gap-4 pt-1 flex-wrap">
                              <button
                                type="button"
                                onClick={() => {
                                  void navigator.clipboard?.writeText(backupCodes.join('\n'));
                                  showToast('Kurtarma kodları kopyalandı.', 'success');
                                }}
                                className="text-[11px] font-semibold text-[#F59E0B] hover:underline inline-flex items-center gap-1"
                              >
                                <Copy className="w-3 h-3" /> Tüm Kodları Kopyala
                              </button>
                              <button
                                type="button"
                                onClick={handleDownloadBackupCodes}
                                className="text-[11px] font-semibold text-[#F59E0B] hover:underline inline-flex items-center gap-1"
                              >
                                <Download className="w-3 h-3" /> .txt olarak indir
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <form noValidate onSubmit={handleViewBackupCodes} className="space-y-3">
                          {viewBackupLegacyNotice && (
                            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-600 dark:text-amber-300 space-y-1">
                              <p className="font-semibold">Mevcut yedek kodlar eski biçimde saklandığı için doğrudan gösterilemiyor.</p>
                              <p className="text-[11px] opacity-90">
                                Aşağıdan yeni yedek kod seti oluşturarak görüntülenebilir yeni kodlar alabilirsin.
                              </p>
                            </div>
                          )}

                          {profile.hasPassword !== false ? (
                            <div className="space-y-1.5">
                              <label
                                htmlFor="orbit-account-view-backup-pass"
                                className="block text-xs font-semibold text-slate-600 dark:text-[#A1A1B5]"
                              >
                                Hesap Şifren
                              </label>
                              <div className="relative">
                                <input
                                  id="orbit-account-view-backup-pass"
                                  type={showViewBackupPass ? 'text' : 'password'}
                                  autoFocus
                                  value={viewBackupPass}
                                  onChange={(e) => {
                                    setViewBackupPass(e.target.value);
                                    if (viewBackupError) setViewBackupError('');
                                  }}
                                  aria-invalid={Boolean(viewBackupError)}
                                  placeholder="Hesap şifreni gir"
                                  className={`w-full h-10 pl-3 pr-10 rounded-xl bg-white dark:bg-[#10111B] border text-sm focus:outline-none focus:ring-2 focus:ring-[#A855F7]/50 ${
                                    viewBackupError ? 'border-[#EF4444]' : 'border-slate-200 dark:border-[#29293D]'
                                  }`}
                                />
                                <button
                                  type="button"
                                  onClick={() => setShowViewBackupPass((prev) => !prev)}
                                  aria-label={showViewBackupPass ? 'Şifreyi gizle' : 'Şifreyi göster'}
                                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                                >
                                  {showViewBackupPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-1.5">
                              <label
                                htmlFor="orbit-account-view-backup-totp"
                                className="block text-xs font-semibold text-slate-600 dark:text-[#A1A1B5]"
                              >
                                Doğrulama Kodu
                              </label>
                              <input
                                id="orbit-account-view-backup-totp"
                                type="text"
                                inputMode="numeric"
                                autoFocus
                                maxLength={8}
                                value={viewBackupTotpCode}
                                onChange={(e) => {
                                  setViewBackupTotpCode(e.target.value);
                                  if (viewBackupError) setViewBackupError('');
                                }}
                                placeholder="6 haneli doğrulama kodu"
                                className={`w-full h-10 px-3 rounded-xl bg-white dark:bg-[#10111B] border text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#A855F7]/50 ${
                                  viewBackupError ? 'border-[#EF4444]' : 'border-slate-200 dark:border-[#29293D]'
                                }`}
                              />
                            </div>
                          )}

                          {viewBackupError && (
                            <p role="alert" className="text-[11px] font-medium text-[#EF4444]">
                              {viewBackupError}
                            </p>
                          )}

                          <div className="flex items-center justify-center pt-1">
                            <button
                              type="submit"
                              disabled={viewBackupBusy}
                              className="h-10 px-6 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              {viewBackupBusy ? 'Doğrulanıyor...' : 'Yedek Kodları Görüntüle'}
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  </div>
                ) : editingAccountField === 'accountStatus' ? (
                  <div className="space-y-4">
                    <button
                      type="button"
                      onClick={() => setEditingAccountField(null)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-[#A1A1B5] hover:text-slate-900 dark:hover:text-white"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Hesap Bilgileri
                    </button>

                    <div className="rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#19192A]/90 p-4 space-y-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <div
                            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                              accountStatus?.standing === 'restricted'
                                ? 'bg-[#EF4444]/15 text-[#EF4444]'
                                : accountStatus?.standing === 'warning'
                                ? 'bg-[#F59E0B]/15 text-[#F59E0B]'
                                : 'bg-[#22C55E]/15 text-[#22C55E]'
                            }`}
                          >
                            {accountStatus?.standing === 'restricted' || accountStatus?.standing === 'warning' ? (
                              <AlertTriangle className="w-5 h-5" />
                            ) : (
                              <ShieldCheck className="w-5 h-5" />
                            )}
                          </div>
                          <div className="space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h4 className="text-base font-bold text-slate-900 dark:text-[#F8FAFC]">
                                Hesap Durumu
                              </h4>
                              <span
                                className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                                  accountStatus?.standing === 'restricted'
                                    ? 'bg-[#EF4444]/15 text-[#EF4444]'
                                    : accountStatus?.standing === 'warning'
                                    ? 'bg-[#F59E0B]/15 text-[#F59E0B]'
                                    : 'bg-[#22C55E]/15 text-[#22C55E]'
                                }`}
                              >
                                {accountStatus?.standingLabel || 'İyi Durumda'}
                              </span>
                            </div>
                            <p className="text-xs text-slate-500 dark:text-[#A1A1B5] leading-relaxed">
                              {accountStatus?.standingDescription ||
                                "Orbit'in Hizmet Koşullarına ve Topluluk Kurallarına uyduğun için teşekkür ederiz. Kuralları ihlal edip etmediğini buradan görebilirsin."}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="rounded-xl border border-slate-200/80 dark:border-[#29293D] bg-white dark:bg-[#10111B] divide-y divide-slate-200/70 dark:divide-[#29293D] overflow-hidden text-xs">
                        <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                          <span className="text-slate-600 dark:text-[#A1A1B5]">E-posta Doğrulaması</span>
                          <span
                            className={`font-semibold inline-flex items-center gap-1 ${
                              profile.emailVerified ? 'text-[#22C55E]' : 'text-[#F59E0B]'
                            }`}
                          >
                            {profile.emailVerified ? (
                              <>
                                <Check className="w-3.5 h-3.5" /> Doğrulandı
                              </>
                            ) : (
                              'Doğrulanmadı'
                            )}
                          </span>
                        </div>
                        <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                          <span className="text-slate-600 dark:text-[#A1A1B5]">İki Aşamalı Doğrulama (2FA)</span>
                          <button
                            type="button"
                            onClick={() => setEditingAccountField('twoFactor')}
                            className={`font-semibold hover:underline ${
                              profile.twoFactorEnabled ? 'text-[#22C55E]' : 'text-[#A855F7]'
                            }`}
                          >
                            {profile.twoFactorEnabled ? 'Etkin' : 'Etkinleştir'}
                          </button>
                        </div>
                        <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                          <span className="text-slate-600 dark:text-[#A1A1B5]">Güvenlik & Geçiş Anahtarları</span>
                          <button
                            type="button"
                            onClick={() => setEditingAccountField('securityKeys')}
                            className="font-semibold text-slate-900 dark:text-[#F8FAFC] hover:underline"
                          >
                            {securityKeys.length > 0 ? `${securityKeys.length} Kayıtlı` : 'Ekle'}
                          </button>
                        </div>
                        <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                          <span className="text-slate-600 dark:text-[#A1A1B5]">Aktif Sunucu Uyarıları</span>
                          <span
                            className={`font-mono font-semibold ${
                              (accountStatus?.activeWarningCount || 0) > 0
                                ? 'text-[#F59E0B]'
                                : 'text-[#22C55E]'
                            }`}
                          >
                            {accountStatus?.activeWarningCount ?? 0}
                          </span>
                        </div>
                        <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                          <span className="text-slate-600 dark:text-[#A1A1B5]">Aktif Susturmalar</span>
                          <span
                            className={`font-mono font-semibold ${
                              (accountStatus?.activeTimeoutCount || 0) > 0
                                ? 'text-[#EF4444]'
                                : 'text-[#22C55E]'
                            }`}
                          >
                            {accountStatus?.activeTimeoutCount ?? 0}
                          </span>
                        </div>
                      </div>

                      {accountStatus && accountStatus.recentWarnings.length > 0 && (
                        <div className="space-y-2">
                          <p className="text-xs font-semibold text-slate-700 dark:text-[#F8FAFC]">
                            Aktif Uyarı Kayıtları
                          </p>
                          <div className="space-y-1.5">
                            {accountStatus.recentWarnings.map((w) => (
                              <div
                                key={w.id}
                                className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs flex items-start justify-between gap-2"
                              >
                                <div className="min-w-0">
                                  <p className="font-semibold text-slate-900 dark:text-[#F8FAFC] truncate">
                                    {w.serverName}
                                  </p>
                                  <p className="text-[11px] text-slate-600 dark:text-[#A1A1B5]">{w.reason}</p>
                                </div>
                                <span className="text-[10px] font-mono text-slate-400 shrink-0">
                                  {formatSessionDate(w.createdAt)}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ) : editingAccountField === 'disableAccount' ? (
                  <div className="space-y-4">
                    <button
                      type="button"
                      onClick={() => {
                        setDisablePassword('');
                        setDisableConfirmText('');
                        setDisablePassError('');
                        setEditingAccountField(null);
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-[#A1A1B5] hover:text-slate-900 dark:hover:text-white"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Hesap Yönetimi
                    </button>

                    <form
                      noValidate
                      onSubmit={handleDisableAccount}
                      className="rounded-2xl border border-amber-500/35 bg-amber-500/5 dark:bg-[#19192A]/90 p-4 space-y-4"
                    >
                      <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center shrink-0">
                          <PauseCircle className="w-5 h-5" />
                        </div>
                        <div className="space-y-1">
                          <h4 className="text-base font-bold text-slate-900 dark:text-[#F8FAFC]">
                            Hesabı Devre Dışı Bırak
                          </h4>
                          <p className="text-xs text-slate-500 dark:text-[#A1A1B5] leading-relaxed">
                            Hesabın geçici olarak dondurulur ve oturumların kapatılır. Sunucuların ve mesajların silinmez; tekrar giriş yaptığında hesabın otomatik olarak yeniden açılır.
                          </p>
                        </div>
                      </div>

                      {profile.hasPassword === false ? (
                        <div className="space-y-1.5">
                          <label
                            htmlFor="orbit-account-disable-confirm"
                            className="block text-xs font-semibold text-slate-600 dark:text-[#A1A1B5]"
                          >
                            Onaylamak için <span className="font-mono text-amber-500">DEVRE DISI BIRAK</span> yaz
                          </label>
                          <input
                            id="orbit-account-disable-confirm"
                            type="text"
                            autoFocus
                            value={disableConfirmText}
                            onChange={(e) => {
                              setDisableConfirmText(e.target.value);
                              if (disablePassError) setDisablePassError('');
                            }}
                            placeholder="DEVRE DISI BIRAK"
                            className={`w-full h-10 px-3 rounded-xl bg-white dark:bg-[#10111B] border text-sm font-mono focus:outline-none focus:ring-2 focus:ring-amber-500/50 ${
                              disablePassError ? 'border-[#EF4444]' : 'border-slate-200 dark:border-[#29293D]'
                            }`}
                          />
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          <label
                            htmlFor="orbit-account-disable-pass"
                            className="block text-xs font-semibold text-slate-600 dark:text-[#A1A1B5]"
                          >
                            Hesap Şifren
                          </label>
                          <input
                            id="orbit-account-disable-pass"
                            type="password"
                            autoFocus
                            value={disablePassword}
                            onChange={(e) => {
                              setDisablePassword(e.target.value);
                              if (disablePassError) setDisablePassError('');
                            }}
                            placeholder="Mevcut şifreni gir"
                            className={`w-full h-10 px-3 rounded-xl bg-white dark:bg-[#10111B] border text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/50 ${
                              disablePassError ? 'border-[#EF4444]' : 'border-slate-200 dark:border-[#29293D]'
                            }`}
                          />
                        </div>
                      )}

                      {disablePassError && (
                        <p role="alert" className="text-[11px] font-medium text-[#EF4444]">
                          {disablePassError}
                        </p>
                      )}

                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setEditingAccountField(null)}
                          className="h-10 px-4 rounded-xl border border-slate-200 dark:border-[#29293D] text-xs font-semibold text-slate-600 dark:text-[#A1A1B5]"
                        >
                          Vazgeç
                        </button>
                        <button
                          type="submit"
                          disabled={disablingAccount}
                          className="h-10 px-5 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-white text-xs font-semibold transition-colors"
                        >
                          {disablingAccount ? 'Devre Dışı Bırakılıyor...' : 'Hesabı Devre Dışı Bırak'}
                        </button>
                      </div>
                    </form>
                  </div>
                ) : editingAccountField === 'deleteAccount' ? (
                  <div className="space-y-4">
                    <button
                      type="button"
                      onClick={() => {
                        setDeletePassword('');
                        setDeleteConfirmText('');
                        setDeletePassError('');
                        setEditingAccountField(null);
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-[#A1A1B5] hover:text-slate-900 dark:hover:text-white"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Hesap Yönetimi
                    </button>

                    <form
                      noValidate
                      onSubmit={handleDeleteAccount}
                      className="rounded-2xl border border-[#EF4444]/40 bg-[#EF4444]/5 dark:bg-[#19192A]/90 p-4 space-y-4"
                    >
                      <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-xl bg-[#EF4444]/15 text-[#EF4444] flex items-center justify-center shrink-0">
                          <Trash2 className="w-5 h-5" />
                        </div>
                        <div className="space-y-1">
                          <h4 className="text-base font-bold text-[#EF4444]">Hesabı Kalıcı Olarak Sil</h4>
                          <p className="text-xs text-slate-500 dark:text-[#A1A1B5] leading-relaxed">
                            Bu işlem geri alınamaz. Profilin, doğrudan mesajların ve hesabına bağlı veriler kalıcı olarak silinir.
                          </p>
                        </div>
                      </div>

                      {profile.hasPassword === false ? (
                        <div className="space-y-1.5">
                          <label
                            htmlFor="orbit-account-delete-confirm"
                            className="block text-xs font-semibold text-slate-600 dark:text-[#A1A1B5]"
                          >
                            Onaylamak için <span className="font-mono text-[#EF4444]">HESABI SIL</span> yaz
                          </label>
                          <input
                            id="orbit-account-delete-confirm"
                            type="text"
                            autoFocus
                            value={deleteConfirmText}
                            onChange={(e) => {
                              setDeleteConfirmText(e.target.value);
                              if (deletePassError) setDeletePassError('');
                            }}
                            placeholder="HESABI SIL"
                            className={`w-full h-10 px-3 rounded-xl bg-white dark:bg-[#10111B] border text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#EF4444]/50 ${
                              deletePassError ? 'border-[#EF4444]' : 'border-slate-200 dark:border-[#29293D]'
                            }`}
                          />
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          <label
                            htmlFor="orbit-account-delete-pass"
                            className="block text-xs font-semibold text-slate-600 dark:text-[#A1A1B5]"
                          >
                            Hesap Şifren
                          </label>
                          <input
                            id="orbit-account-delete-pass"
                            type="password"
                            autoFocus
                            value={deletePassword}
                            onChange={(e) => {
                              setDeletePassword(e.target.value);
                              if (deletePassError) setDeletePassError('');
                            }}
                            placeholder="Mevcut şifreni gir"
                            className={`w-full h-10 px-3 rounded-xl bg-white dark:bg-[#10111B] border text-sm focus:outline-none focus:ring-2 focus:ring-[#EF4444]/50 ${
                              deletePassError ? 'border-[#EF4444]' : 'border-slate-200 dark:border-[#29293D]'
                            }`}
                          />
                        </div>
                      )}

                      {deletePassError && (
                        <p role="alert" className="text-[11px] font-medium text-[#EF4444]">
                          {deletePassError}
                        </p>
                      )}

                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setEditingAccountField(null)}
                          className="h-10 px-4 rounded-xl border border-slate-200 dark:border-[#29293D] text-xs font-semibold text-slate-600 dark:text-[#A1A1B5]"
                        >
                          Vazgeç
                        </button>
                        <button
                          type="submit"
                          disabled={deletingAccount}
                          className="h-10 px-5 rounded-xl bg-[#EF4444] hover:bg-red-600 disabled:opacity-50 text-white text-xs font-semibold transition-colors"
                        >
                          {deletingAccount ? 'Siliniyor...' : 'Hesabı Sil'}
                        </button>
                      </div>
                    </form>
                  </div>
                ) : editingAccountField === 'email' ? (() => {
                  const remainingSec = emailCodeExpiresAt
                    ? Math.max(0, Math.floor((emailCodeExpiresAt - emailNowMs) / 1000))
                    : 0;
                  const remMin = String(Math.floor(remainingSec / 60)).padStart(2, '0');
                  const remSecStr = String(remainingSec % 60).padStart(2, '0');
                  const stepIndex =
                    emailAccountStep === 'gate-idle' || emailAccountStep === 'gate-code'
                      ? 1
                      : emailAccountStep === 'new-email'
                      ? 2
                      : 3;
                  return (
                    <div className="space-y-4">
                      <button
                        type="button"
                        onClick={() => {
                          resetAccountEmailFlow();
                          setEditingAccountField(null);
                        }}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-[#A1A1B5] hover:text-slate-900 dark:hover:text-white"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        Hesap Bilgileri
                      </button>

                      <div className="rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#19192A]/90 p-4 space-y-4">
                        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200/80 dark:border-[#29293D]">
                          <div className="flex items-center gap-2">
                            <span className="w-7 h-7 rounded-lg bg-[#7C3AED]/15 text-[#A855F7] flex items-center justify-center shrink-0">
                              <Mail className="w-4 h-4" />
                            </span>
                            <div>
                              <p className="text-xs font-semibold text-slate-900 dark:text-[#F8FAFC]">E-posta Değiştir</p>
                              <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">
                                Adım {stepIndex}/3 ·{' '}
                                {stepIndex === 1
                                  ? 'Mevcut E-posta Doğrulaması'
                                  : stepIndex === 2
                                  ? 'Yeni E-posta Girişi'
                                  : 'Yeni E-posta Onayı'}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1">
                            {[1, 2, 3].map((n) => (
                              <span
                                key={n}
                                className={`h-1.5 rounded-full transition-all ${
                                  n === stepIndex
                                    ? 'w-5 bg-[#A855F7]'
                                    : n < stepIndex
                                    ? 'w-2.5 bg-[#22C55E]'
                                    : 'w-2.5 bg-slate-200 dark:bg-[#29293D]'
                                }`}
                              />
                            ))}
                          </div>
                        </div>

                        {emailAccountStep === 'gate-idle' && (
                          <div className="space-y-3.5">
                            <div className="rounded-xl border border-slate-200/80 dark:border-[#29293D] bg-white/80 dark:bg-[#10111B]/80 p-3 space-y-2">
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="text-slate-500 dark:text-[#A1A1B5]">Kayıtlı E-posta</span>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                    profile.emailVerified
                                      ? 'bg-[#22C55E]/15 text-[#22C55E]'
                                      : 'bg-amber-500/15 text-amber-500'
                                  }`}
                                >
                                  {profile.emailVerified ? 'Doğrulanmış' : 'Doğrulanmamış'}
                                </span>
                              </div>
                              <p className="text-sm font-mono font-medium text-slate-900 dark:text-[#F8FAFC] break-all">
                                {profile.email || 'Eklenmemiş'}
                              </p>
                            </div>

                            <div className="flex items-start gap-2.5 rounded-xl bg-[#7C3AED]/10 border border-[#7C3AED]/20 p-3 text-xs text-slate-600 dark:text-slate-300">
                              <ShieldCheck className="w-4 h-4 text-[#A855F7] shrink-0 mt-0.5" />
                              <p className="leading-relaxed">
                                Güvenliğiniz için e-posta adresinizi değiştirmeden önce mevcut e-posta adresinize tek kullanımlık doğrulama kodu göndermemiz gerekir.
                              </p>
                            </div>

                            {emailGateError && (
                              <p role="alert" className="text-[11px] font-medium text-[#EF4444]">
                                {emailGateError}
                              </p>
                            )}

                            <div className="flex items-center justify-end gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => {
                                  resetAccountEmailFlow();
                                  setEditingAccountField(null);
                                }}
                                className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-[#29293D] text-xs font-semibold text-slate-600 dark:text-[#A1A1B5] hover:bg-slate-100 dark:hover:bg-[#222238]"
                              >
                                İptal
                              </button>
                              <button
                                type="button"
                                disabled={emailGateBusy || !profile.email}
                                onClick={handleSendCurrentEmailCode}
                                className="h-9 px-4 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                              >
                                {emailGateBusy ? (
                                  <>
                                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                    Gönderiliyor...
                                  </>
                                ) : (
                                  <>
                                    <Send className="w-3.5 h-3.5" />
                                    Doğrulama Kodu Gönder
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        )}

                        {emailAccountStep === 'gate-code' && (
                          <form noValidate onSubmit={handleVerifyCurrentEmailCode} className="space-y-3.5">
                            <div className="rounded-xl border border-slate-200/80 dark:border-[#29293D] bg-white/80 dark:bg-[#10111B]/80 p-3 space-y-2">
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="text-slate-500 dark:text-[#A1A1B5]">Gönderilen Adres</span>
                                <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[#C084FC]">
                                  <Clock className="w-3 h-3" />
                                  {remainingSec > 0 ? `${remMin}:${remSecStr}` : 'Süresi doldu'}
                                </span>
                              </div>
                              <p className="text-xs font-mono font-semibold text-slate-900 dark:text-[#F8FAFC] break-all">
                                {profile.email}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">
                                Gelen kutunuzu ve gereksiz (spam) klasörünü kontrol edin. Kod 15 dakika geçerlidir.
                              </p>
                            </div>

                            {emailGateDevCode && (
                              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 flex items-center justify-between gap-2">
                                <div className="text-[11px] text-amber-700 dark:text-amber-300">
                                  <span className="font-semibold">Test Modu (SMTP kapalı):</span>{' '}
                                  <span className="font-mono font-bold tracking-wider">{emailGateDevCode}</span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEmailGateCode(emailGateDevCode);
                                    setEmailGateError('');
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-[11px] font-semibold text-amber-800 dark:text-amber-200 shrink-0"
                                >
                                  Kodu Doldur
                                </button>
                              </div>
                            )}

                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <label
                                  htmlFor="orbit-account-email-gate-code"
                                  className="block text-xs font-semibold text-slate-600 dark:text-[#A1A1B5]"
                                >
                                  Doğrulama Kodu
                                </label>
                                <button
                                  type="button"
                                  disabled={emailGateBusy || emailResendCooldown > 0}
                                  onClick={handleSendCurrentEmailCode}
                                  className="text-[11px] font-semibold text-[#A855F7] hover:text-[#C084FC] disabled:opacity-50"
                                >
                                  {emailResendCooldown > 0
                                    ? `Tekrar gönder (${emailResendCooldown}s)`
                                    : 'Kodu Tekrar Gönder'}
                                </button>
                              </div>
                              <input
                                id="orbit-account-email-gate-code"
                                type="text"
                                autoFocus
                                maxLength={12}
                                value={emailGateCode}
                                onChange={(e) => {
                                  setEmailGateCode(e.target.value.toUpperCase());
                                  if (emailGateError) setEmailGateError('');
                                }}
                                aria-invalid={Boolean(emailGateError)}
                                placeholder="6 haneli doğrulama kodu (örn: A1B2C3)"
                                className={`w-full h-10 px-3 rounded-xl bg-white dark:bg-[#10111B] border text-sm font-mono uppercase tracking-widest focus:outline-none focus:ring-2 focus:ring-[#A855F7]/50 ${
                                  emailGateError ? 'border-[#EF4444]' : 'border-slate-200 dark:border-[#29293D]'
                                }`}
                              />
                              {emailGateError && (
                                <p role="alert" className="text-[11px] font-medium text-[#EF4444]">
                                  {emailGateError}
                                </p>
                              )}
                            </div>

                            <div className="flex items-center justify-end gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEmailAccountStep('gate-idle');
                                  setEmailGateError('');
                                }}
                                className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-[#29293D] text-xs font-semibold text-slate-600 dark:text-[#A1A1B5] hover:bg-slate-100 dark:hover:bg-[#222238]"
                              >
                                Geri
                              </button>
                              <button
                                type="submit"
                                disabled={emailGateBusy || !emailGateCode.trim()}
                                className="h-9 px-5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-xs font-semibold transition-colors"
                              >
                                {emailGateBusy ? 'Doğrulanıyor...' : 'Doğrula ve Devam Et'}
                              </button>
                            </div>
                          </form>
                        )}

                        {emailAccountStep === 'new-email' && (
                          <form noValidate onSubmit={handleRequestNewEmailFromAccount} className="space-y-3.5">
                            <div className="flex items-center gap-2 rounded-xl border border-[#22C55E]/30 bg-[#22C55E]/10 px-3 py-2 text-xs font-medium text-[#22C55E]">
                              <Check className="w-4 h-4 shrink-0" />
                              <span>Mevcut e-posta adresiniz doğrulandı.</span>
                            </div>

                            <div className="space-y-1.5">
                              <label
                                htmlFor="orbit-account-email-new"
                                className="block text-xs font-semibold text-slate-600 dark:text-[#A1A1B5]"
                              >
                                Yeni E-posta Adresi
                              </label>
                              <input
                                id="orbit-account-email-new"
                                type="email"
                                autoFocus
                                value={newEmailInput}
                                onChange={(e) => {
                                  setNewEmailInput(e.target.value);
                                  if (emailReqErrors.email) setEmailReqErrors((p) => ({ ...p, email: undefined }));
                                }}
                                aria-invalid={Boolean(emailReqErrors.email)}
                                placeholder="yeni@eposta.com"
                                className={`w-full h-10 px-3 rounded-xl bg-white dark:bg-[#10111B] border text-sm focus:outline-none focus:ring-2 focus:ring-[#A855F7]/50 ${
                                  emailReqErrors.email ? 'border-[#EF4444]' : 'border-slate-200 dark:border-[#29293D]'
                                }`}
                              />
                              {emailReqErrors.email ? (
                                <p role="alert" className="text-[11px] font-medium text-[#EF4444]">
                                  {emailReqErrors.email}
                                </p>
                              ) : (
                                <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">
                                  Yeni e-posta adresinize de bir onay kodu gönderilecektir.
                                </p>
                              )}
                            </div>

                            <div className="flex items-center justify-end gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => {
                                  resetAccountEmailFlow();
                                  setEditingAccountField(null);
                                }}
                                className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-[#29293D] text-xs font-semibold text-slate-600 dark:text-[#A1A1B5] hover:bg-slate-100 dark:hover:bg-[#222238]"
                              >
                                İptal
                              </button>
                              <button
                                type="submit"
                                disabled={emailChangeBusy || !newEmailInput.trim()}
                                className="h-9 px-4 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                              >
                                {emailChangeBusy ? 'Gönderiliyor...' : 'Onay Kodu Gönder'}
                              </button>
                            </div>
                          </form>
                        )}

                        {emailAccountStep === 'new-email-confirm' && (
                          <form noValidate onSubmit={handleConfirmEmailChange} className="space-y-3.5">
                            <div className="rounded-xl border border-slate-200/80 dark:border-[#29293D] bg-white/80 dark:bg-[#10111B]/80 p-3 space-y-1.5">
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="text-slate-500 dark:text-[#A1A1B5]">Yeni E-posta</span>
                                <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[#C084FC]">
                                  <Clock className="w-3 h-3" />
                                  {remainingSec > 0 ? `${remMin}:${remSecStr}` : 'Süresi doldu'}
                                </span>
                              </div>
                              <p className="text-xs font-mono font-semibold text-slate-900 dark:text-[#F8FAFC] break-all">
                                {newEmailInput.trim()}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">
                                Değişikliği tamamlamak için yeni adresinize gönderilen onay kodunu girin.
                              </p>
                            </div>

                            {emailChangeDevCode && (
                              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 flex items-center justify-between gap-2">
                                <div className="text-[11px] text-amber-700 dark:text-amber-300">
                                  <span className="font-semibold">Test Modu (SMTP kapalı):</span>{' '}
                                  <span className="font-mono font-bold tracking-wider">{emailChangeDevCode}</span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEmailChangeConfirmToken(emailChangeDevCode);
                                    setEmailConfirmError('');
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-[11px] font-semibold text-amber-800 dark:text-amber-200 shrink-0"
                                >
                                  Kodu Doldur
                                </button>
                              </div>
                            )}

                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <label
                                  htmlFor="orbit-account-email-confirm-code"
                                  className="block text-xs font-semibold text-slate-600 dark:text-[#A1A1B5]"
                                >
                                  Yeni E-posta Onay Kodu
                                </label>
                                <button
                                  type="button"
                                  disabled={emailChangeBusy || emailResendCooldown > 0}
                                  onClick={(e) => handleRequestNewEmailFromAccount(e as unknown as React.FormEvent)}
                                  className="text-[11px] font-semibold text-[#A855F7] hover:text-[#C084FC] disabled:opacity-50"
                                >
                                  {emailResendCooldown > 0
                                    ? `Tekrar gönder (${emailResendCooldown}s)`
                                    : 'Kodu Tekrar Gönder'}
                                </button>
                              </div>
                              <input
                                id="orbit-account-email-confirm-code"
                                type="text"
                                autoFocus
                                maxLength={12}
                                value={emailChangeConfirmToken}
                                onChange={(e) => {
                                  setEmailChangeConfirmToken(e.target.value.toUpperCase());
                                  if (emailConfirmError) setEmailConfirmError('');
                                }}
                                aria-invalid={Boolean(emailConfirmError)}
                                placeholder="Onay kodunu girin"
                                className={`w-full h-10 px-3 rounded-xl bg-white dark:bg-[#10111B] border text-sm font-mono uppercase tracking-widest focus:outline-none focus:ring-2 focus:ring-[#A855F7]/50 ${
                                  emailConfirmError ? 'border-[#EF4444]' : 'border-slate-200 dark:border-[#29293D]'
                                }`}
                              />
                              {emailConfirmError && (
                                <p role="alert" className="text-[11px] font-medium text-[#EF4444]">
                                  {emailConfirmError}
                                </p>
                              )}
                            </div>

                            <div className="flex items-center justify-end gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEmailAccountStep('new-email');
                                  setEmailConfirmError('');
                                }}
                                className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-[#29293D] text-xs font-semibold text-slate-600 dark:text-[#A1A1B5] hover:bg-slate-100 dark:hover:bg-[#222238]"
                              >
                                Geri
                              </button>
                              <button
                                type="submit"
                                disabled={emailChangeBusy || !emailChangeConfirmToken.trim()}
                                className="h-9 px-5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-xs font-semibold transition-colors"
                              >
                                {emailChangeBusy ? 'Güncelleniyor...' : 'E-postayı Güncelle'}
                              </button>
                            </div>
                          </form>
                        )}
                      </div>
                    </div>
                  );
                })() : (
                  <form noValidate onSubmit={saveProfile} className="space-y-4">
                    <button
                      type="button"
                      onClick={() => {
                        setUsername(profile.username || '');
                        setDisplayName(profile.displayName || '');
                        setProfileErrors({});
                        setEditingAccountField(null);
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-[#A1A1B5] hover:text-slate-900 dark:hover:text-white"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Hesap Bilgileri
                    </button>

                    <div className="rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#19192A]/90 p-4 space-y-3.5">
                      {editingAccountField === 'username' ? (() => {
                        const uRules = evaluateUsernameRules(username, { allowExistingNormalized: profile.username });
                        const isUnchanged = uRules.normalized === profile.username;
                        const canSaveUsername =
                          uRules.valid &&
                          !isUnchanged &&
                          usernameCheck.state !== 'checking' &&
                          usernameCheck.state !== 'unavailable';
                        return (
                          <>
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <label
                                  htmlFor="orbit-account-username"
                                  className="block text-xs font-semibold text-slate-600 dark:text-[#A1A1B5]"
                                >
                                  Kullanıcı Adı
                                </label>
                                <span className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-[#A1A1B5]">
                                  {uRules.normalized.length}/{USERNAME_MAX_LENGTH}
                                </span>
                              </div>
                              <input
                                id="orbit-account-username"
                                type="text"
                                autoFocus
                                maxLength={USERNAME_MAX_LENGTH}
                                value={username}
                                onChange={(e) => {
                                  setUsername(e.target.value);
                                  if (profileErrors.username) {
                                    setProfileErrors((prev) => ({ ...prev, username: undefined }));
                                  }
                                }}
                                aria-invalid={Boolean(profileErrors.username || usernameCheck.state === 'unavailable')}
                                placeholder="kullanici_adi"
                                className={`w-full h-10 px-3 rounded-xl bg-white dark:bg-[#10111B] border text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#A855F7]/50 ${
                                  profileErrors.username || usernameCheck.state === 'unavailable'
                                    ? 'border-[#EF4444]'
                                    : usernameCheck.state === 'available'
                                    ? 'border-[#22C55E]'
                                    : 'border-slate-200 dark:border-[#29293D]'
                                }`}
                              />
                              {profileErrors.username ? (
                                <p role="alert" className="text-[11px] font-medium text-[#EF4444]">
                                  {profileErrors.username}
                                </p>
                              ) : (
                                <div className="flex items-center gap-1.5 text-[11px] min-h-[16px]">
                                  {!uRules.valid && uRules.normalized.length > 0 && uRules.error ? (
                                    <>
                                      <AlertTriangle className="w-3.5 h-3.5 text-[#EF4444] shrink-0" />
                                      <span className="text-[#EF4444]">{uRules.error}</span>
                                    </>
                                  ) : usernameCheck.state === 'checking' ? (
                                    <>
                                      <RefreshCw className="w-3 h-3 animate-spin text-[#C084FC] shrink-0" />
                                      <span className="text-slate-500 dark:text-[#A1A1B5]">Kontrol ediliyor...</span>
                                    </>
                                  ) : usernameCheck.state === 'available' ? (
                                    <>
                                      <Check className="w-3.5 h-3.5 text-[#22C55E] shrink-0" />
                                      <span className="font-medium text-[#22C55E]">Bu kullanıcı adı kullanılabilir. Harika!</span>
                                    </>
                                  ) : usernameCheck.state === 'unavailable' ? (
                                    <>
                                      <AlertTriangle className="w-3.5 h-3.5 text-[#EF4444] shrink-0" />
                                      <span className="font-medium text-[#EF4444]">
                                        {usernameCheck.reason || 'Bu kullanıcı adı alınmış.'}
                                      </span>
                                    </>
                                  ) : (
                                    <span className="text-slate-500 dark:text-[#A1A1B5]">
                                      Lütfen yalnızca sayı, harf, alt çizgi _ veya . kullan.
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>

                            <div className="flex items-center justify-end gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setUsername(profile.username || '');
                                  setDisplayName(profile.displayName || '');
                                  setProfileErrors({});
                                  setEditingAccountField(null);
                                }}
                                className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-[#29293D] text-xs font-semibold text-slate-600 dark:text-[#A1A1B5] hover:bg-slate-100 dark:hover:bg-[#222238]"
                              >
                                İptal
                              </button>
                              <button
                                type="submit"
                                disabled={saving || !canSaveUsername}
                                className="h-9 px-5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-xs font-semibold transition-colors"
                              >
                                {saving ? 'Kaydediliyor...' : 'Kaydet'}
                              </button>
                            </div>
                          </>
                        );
                      })() : (() => {
                        const dRules = evaluateDisplayNameRules(displayName);
                        const isUnchanged = dRules.normalized === profile.displayName;
                        const canSaveDisplayName = dRules.valid && !isUnchanged;
                        return (
                          <>
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <label
                                  htmlFor="orbit-account-displayname"
                                  className="block text-xs font-semibold text-slate-600 dark:text-[#A1A1B5]"
                                >
                                  Görünen Ad
                                </label>
                                <span className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-[#A1A1B5]">
                                  {dRules.normalized.length}/{DISPLAY_NAME_MAX_LENGTH}
                                </span>
                              </div>
                              <input
                                id="orbit-account-displayname"
                                type="text"
                                autoFocus
                                maxLength={DISPLAY_NAME_MAX_LENGTH}
                                value={displayName}
                                onChange={(e) => {
                                  setDisplayName(e.target.value);
                                  if (profileErrors.displayName) {
                                    setProfileErrors((prev) => ({ ...prev, displayName: undefined }));
                                  }
                                }}
                                aria-invalid={Boolean(profileErrors.displayName)}
                                placeholder="Görünen adınız"
                                className={`w-full h-10 px-3 rounded-xl bg-white dark:bg-[#10111B] border text-sm focus:outline-none focus:ring-2 focus:ring-[#A855F7]/50 ${
                                  profileErrors.displayName ? 'border-[#EF4444]' : 'border-slate-200 dark:border-[#29293D]'
                                }`}
                              />
                              {profileErrors.displayName ? (
                                <p role="alert" className="text-[11px] font-medium text-[#EF4444]">
                                  {profileErrors.displayName}
                                </p>
                              ) : !dRules.valid && dRules.normalized.length > 0 && dRules.error ? (
                                <p className="text-[11px] font-medium text-[#EF4444]">{dRules.error}</p>
                              ) : (
                                <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">
                                  2–40 karakter arası görünen ad.
                                </p>
                              )}
                            </div>

                            <div className="flex items-center justify-end gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setUsername(profile.username || '');
                                  setDisplayName(profile.displayName || '');
                                  setProfileErrors({});
                                  setEditingAccountField(null);
                                }}
                                className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-[#29293D] text-xs font-semibold text-slate-600 dark:text-[#A1A1B5] hover:bg-slate-100 dark:hover:bg-[#222238]"
                              >
                                İptal
                              </button>
                              <button
                                type="submit"
                                disabled={saving || !canSaveDisplayName}
                                className="h-9 px-5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-xs font-semibold transition-colors"
                              >
                                {saving ? 'Kaydediliyor...' : 'Kaydet'}
                              </button>
                            </div>
                          </>
                        );
                      })()}
                    </div>
                  </form>
                )}
              </div>
            )}

            {tab === 'profile' && (
              <ProfileStudioPanel
                initialScope={initialProfileScope || 'global'}
                initialServerId={initialProfileServerId}
                onOpenNitro={
                  onOpenNitro
                    ? () => {
                        onClose();
                        onOpenNitro();
                      }
                    : undefined
                }
                onOpenBadges={
                  onOpenBadges
                    ? () => {
                        onClose();
                        onOpenBadges();
                      }
                    : undefined
                }
                onServerProfileSaved={onServerProfileSaved}
              />
            )}

            {tab === 'appearance' && (() => {
              const renderSwitch = (
                label: string,
                description: string | null,
                checked: boolean,
                onToggle: (next: boolean) => void
              ) => (
                <button
                  type="button"
                  role="switch"
                  aria-checked={checked}
                  onClick={() => onToggle(!checked)}
                  className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-100/70 dark:hover:bg-[#222238]/60 transition-colors min-h-[52px]"
                >
                  <div className="min-w-0 pr-2">
                    <p className="text-sm font-medium text-slate-900 dark:text-[#F8FAFC]">{label}</p>
                    {description && (
                      <p className="text-xs text-slate-500 dark:text-[#A1A1B5] mt-0.5 leading-snug">{description}</p>
                    )}
                  </div>
                  <span
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                      checked ? 'bg-[#7C3AED]' : 'bg-slate-300 dark:bg-[#2E2E45]'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                        checked ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </span>
                </button>
              );

              const previewMode = settings.dmListPreviewMode || 'all';

              return (
                <div className="space-y-6 max-w-xl">
                  {/* Tema & Cihaz Senkronizasyonu */}
                  <div className="space-y-2.5">
                    <p className="px-1 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5]">
                      Tema &amp; Eşitleme
                    </p>
                    <div className="rounded-2xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]/70 divide-y divide-slate-200/80 dark:divide-[#29293D] overflow-hidden">
                      {renderSwitch(
                        'Cihaz Temasıyla Aynı',
                        'İşletim sisteminin açık veya koyu görünümüne otomatik uyum sağlar.',
                        settings.theme === 'system',
                        (next) => void patchSettings({ theme: next ? 'system' : 'dark' })
                      )}
                      {renderSwitch(
                        'Oturumlar arasında senkronize et',
                        'Görünüm tercihlerini tüm cihaz ve tarayıcı oturumlarında güncel tut.',
                        settings.syncAppearanceAcrossSessions !== false,
                        (next) => void patchSettings({ syncAppearanceAcrossSessions: next })
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-2.5 pt-1">
                      {[
                        {
                          id: 'dark',
                          label: 'Koyu',
                          icon: Moon,
                          swatch: 'bg-[#0F101B] border-[#2C2D46]',
                          barTop: 'bg-[#7C3AED]',
                          barSub: 'bg-slate-600/60',
                        },
                        {
                          id: 'light',
                          label: 'Açık',
                          icon: Sun,
                          swatch: 'bg-[#F8FAFC] border-slate-200',
                          barTop: 'bg-[#7C3AED]',
                          barSub: 'bg-slate-300',
                        },
                        {
                          id: 'system',
                          label: 'Sistem',
                          icon: Monitor,
                          swatch: 'bg-gradient-to-br from-[#0F101B] via-[#1C1E33] to-[#F8FAFC] border-cyan-500/40',
                          barTop: 'bg-cyan-500',
                          barSub: 'bg-slate-400/60',
                        },
                      ].map((opt) => {
                        const ThemeIcon = opt.icon;
                        const selected = settings.theme === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => void patchSettings({ theme: opt.id as UserSettings['theme'] })}
                            className={`p-2.5 rounded-2xl border text-left transition-all ${
                              selected
                                ? 'border-[#A855F7] bg-[#7C3AED]/10 text-[#7C3AED] dark:text-[#C084FC] ring-2 ring-[#A855F7]/20'
                                : 'border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]/50 hover:bg-slate-50 dark:hover:bg-[#19192A]'
                            }`}
                          >
                            <div className={`h-10 rounded-xl border p-2 mb-2 flex flex-col justify-between ${opt.swatch}`}>
                              <div className={`w-6 h-1.5 rounded-full ${opt.barTop}`} />
                              <div className={`w-10 h-1.5 rounded-full ${opt.barSub}`} />
                            </div>
                            <span className="text-xs font-semibold inline-flex items-center gap-1.5">
                              <ThemeIcon className="w-3.5 h-3.5" />
                              {opt.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* DM Listesi Mesaj Ön İzlemeleri */}
                  <div className="space-y-2.5">
                    <p className="px-1 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5]">
                      DM Listesi Mesaj Ön İzlemeleri
                    </p>
                    <div className="rounded-2xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]/70 divide-y divide-slate-200/80 dark:divide-[#29293D] overflow-hidden">
                      {(
                        [
                          {
                            id: 'all',
                            label: 'Bütün Mesajlar',
                            desc: 'DM listesinde tüm sohbetlerin son mesaj özetini göster.',
                          },
                          {
                            id: 'unread_only',
                            label: "Yalnızca Okunmamış DM'ler",
                            desc: 'Sadece okunmamış mesajı olan sohbetlerde ön izleme göster.',
                          },
                          {
                            id: 'none',
                            label: 'Yok',
                            desc: 'DM listesinde mesaj ön izlemelerini gizle.',
                          },
                        ] as const
                      ).map((opt) => {
                        const selected = previewMode === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => void patchSettings({ dmListPreviewMode: opt.id })}
                            className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-100/70 dark:hover:bg-[#222238]/60 transition-colors min-h-[52px]"
                          >
                            <div className="min-w-0 pr-2">
                              <p className="text-sm font-medium text-slate-900 dark:text-[#F8FAFC]">{opt.label}</p>
                              <p className="text-xs text-slate-500 dark:text-[#A1A1B5] mt-0.5 leading-snug">{opt.desc}</p>
                            </div>
                            <span
                              className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                                selected ? 'border-[#A855F7] bg-[#7C3AED]' : 'border-slate-300 dark:border-[#3D3D5C]'
                              }`}
                            >
                              {selected && <span className="w-2 h-2 rounded-full bg-white" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Liste, Otomatik Tamamlama & Etkinlikler */}
                  <div className="space-y-2.5">
                    <p className="px-1 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5]">
                      Görünüm Seçenekleri
                    </p>
                    <div className="rounded-2xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]/70 divide-y divide-slate-200/80 dark:divide-[#29293D] overflow-hidden">
                      {renderSwitch(
                        'Otomatik tamamlama sonuçlarında oyunları göster',
                        'Sohbette / yazdığında mini oyun komutlarını öneri listesinde göster.',
                        settings.showGamesInAutocomplete !== false,
                        (next) => void patchSettings({ showGamesInAutocomplete: next })
                      )}
                      {renderSwitch(
                        'Favoriler sunucusunu göster',
                        'Sol yan çubukta ve kanal listesinde Favoriler kısayollarını göster.',
                        settings.showFavoritesServer !== false,
                        (next) => void patchSettings({ showFavoritesServer: next })
                      )}
                      {renderSwitch(
                        'DM Listesi Etkinlik Kartları',
                        'Mesajlar panelinde arkadaşlarının canlı dinleme ve etkinlik kartlarını göster.',
                        settings.dmListActivityCards !== false,
                        (next) => void patchSettings({ dmListActivityCards: next })
                      )}
                    </div>
                  </div>

                  {/* Yazı Boyutu & Mesaj Yoğunluğu */}
                  <div className="space-y-4 pt-2 border-t border-slate-200 dark:border-[#29293D]">
                    <div className="space-y-2">
                      <label className="text-xs font-semibold text-slate-500 dark:text-[#A1A1B5]">Yazı Boyutu</label>
                      <div className="grid grid-cols-3 gap-2">
                        {[
                          { id: 'sm', label: 'Küçük' },
                          { id: 'md', label: 'Normal' },
                          { id: 'lg', label: 'Büyük' },
                        ].map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => void patchSettings({ fontSize: opt.id as UserSettings['fontSize'] })}
                            className={`h-10 rounded-xl border text-xs font-semibold ${
                              settings.fontSize === opt.id
                                ? 'border-[#A855F7] bg-[#7C3AED]/15 text-[#7C3AED] dark:text-[#C084FC]'
                                : 'border-slate-200 dark:border-[#29293D]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="text-xs font-semibold text-slate-500 dark:text-[#A1A1B5]">Mesaj Yoğunluğu</label>
                      <div className="grid grid-cols-2 gap-2">
                        {[
                          { id: 'cozy', label: 'Rahat (Varsayılan)' },
                          { id: 'compact', label: 'Sıkışık' },
                        ].map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => void patchSettings({ messageDensity: opt.id as UserSettings['messageDensity'] })}
                            className={`h-10 rounded-xl border text-xs font-semibold ${
                              settings.messageDensity === opt.id
                                ? 'border-[#A855F7] bg-[#7C3AED]/15 text-[#7C3AED] dark:text-[#C084FC]'
                                : 'border-slate-200 dark:border-[#29293D]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Sohbet Baloncuğu & Hareketli Nova Stilleri */}
                    <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-[#29293D]">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-xs font-semibold text-slate-500 dark:text-[#A1A1B5] flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-[#F0ABFC]" />
                          Sohbet Baloncuğu Stili
                        </label>
                        {profile.nitroTier !== 'nitro' && onOpenNitro && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenNitro();
                            }}
                            className="text-[11px] font-semibold text-[#C084FC] hover:underline"
                          >
                            Nova Balonları Aç →
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {BUBBLE_STYLES.map((bs) => {
                          const locked = Boolean(bs.nitroOnly && profile.nitroTier !== 'nitro');
                          const active = (settings.bubbleStyle || 'modern') === bs.key;
                          return (
                            <button
                              key={bs.key}
                              type="button"
                              onClick={() => {
                                if (locked) {
                                  showToast('Bu hareketli sohbet baloncuğu Orbit Nova üyelerine özeldir.', 'info');
                                  onOpenNitro?.();
                                  return;
                                }
                                void patchSettings({ bubbleStyle: bs.key as BubbleStyleKey });
                              }}
                              className={`p-3 rounded-xl border text-left transition-all ${
                                active
                                  ? 'border-[#A855F7] bg-[#7C3AED]/15 ring-1 ring-[#A855F7]/30'
                                  : 'border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]/70 hover:border-[#A855F7]/40'
                              } ${locked ? 'opacity-70' : ''}`}
                            >
                              <div className="flex items-center justify-between gap-1.5">
                                <span className="text-xs font-semibold truncate">{bs.label}</span>
                                {bs.nitroOnly && (
                                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-fuchsia-500/15 text-[#F0ABFC] shrink-0">
                                    NOVA
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5] mt-0.5 leading-snug">
                                {bs.description}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}

            {tab === 'chat' && (() => {
              const renderChatSwitch = (
                label: string,
                description: string | null,
                checked: boolean,
                onToggle: (next: boolean) => void
              ) => (
                <button
                  type="button"
                  role="switch"
                  aria-checked={checked}
                  onClick={() => onToggle(!checked)}
                  className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-100/70 dark:hover:bg-[#222238]/60 transition-colors min-h-[52px]"
                >
                  <div className="min-w-0 pr-2">
                    <p className="text-sm font-medium text-slate-900 dark:text-[#F8FAFC]">{label}</p>
                    {description && (
                      <p className="text-xs text-slate-500 dark:text-[#A1A1B5] mt-0.5 leading-snug">{description}</p>
                    )}
                  </div>
                  <span
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                      checked ? 'bg-[#7C3AED]' : 'bg-slate-300 dark:bg-[#2E2E45]'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                        checked ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </span>
                </button>
              );

              const videoQuality = settings.videoUploadQuality || 'standard';
              const spoilerMode = settings.spoilerDisplayMode || 'on_click';
              const currentDoubleTapEmoji = settings.doubleTapEmoji || '❤️';
              const doubleTapEmojiChoices = ['❤️', '👍', '🔥', '😂', '😮', '🎉', '💜', '🚀'];

              return (
                <div className="space-y-6 max-w-xl">
                  {/* Görselleri, görüntüleri ve videoları göster */}
                  <div className="space-y-2.5">
                    <p className="px-1 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5] flex items-center gap-1.5">
                      <ImageIcon className="w-3.5 h-3.5 text-[#A855F7]" />
                      Görselleri, görüntüleri ve videoları göster
                    </p>
                    <div className="rounded-2xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]/70 divide-y divide-slate-200/80 dark:divide-[#29293D] overflow-hidden">
                      {renderChatSwitch(
                        'Bağlantı olarak paylaşıldığında',
                        'Sohbete yapıştırılan GIF ve görsel bağlantılarının önizlemesini göster.',
                        settings.showEmbedImages !== false,
                        (next) => void patchSettings({ showEmbedImages: next })
                      )}
                      {renderChatSwitch(
                        'Doğrudan yüklendiğinde',
                        'Orbit’e doğrudan yüklenen görsel ve video dosyalarını sohbette aç.',
                        settings.showUploadedMedia !== false,
                        (next) => void patchSettings({ showUploadedMedia: next })
                      )}
                      {renderChatSwitch(
                        'Görsel açıklamaları ile',
                        'Görsellerin altında dosya ve alternatif metin açıklamasını görüntüle.',
                        settings.showMediaAltText !== false,
                        (next) => void patchSettings({ showMediaAltText: next })
                      )}
                    </div>
                  </div>

                  {/* Kamera Yüklemeleri */}
                  <div className="space-y-2.5">
                    <p className="px-1 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5] flex items-center gap-1.5">
                      <Camera className="w-3.5 h-3.5 text-cyan-400" />
                      Kamera Yüklemeleri
                    </p>
                    <div className="rounded-2xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]/70 overflow-hidden">
                      {renderChatSwitch(
                        'Cihaza kaydet',
                        'Kamera ile çekip yüklediğin fotoğraf ve videoların bir kopyasını cihazına indir.',
                        Boolean(settings.saveCameraUploadsToDevice),
                        (next) => void patchSettings({ saveCameraUploadsToDevice: next })
                      )}
                    </div>
                  </div>

                  {/* Video Yüklemeleri */}
                  <div className="space-y-2.5">
                    <p className="px-1 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5] flex items-center gap-1.5">
                      <Video className="w-3.5 h-3.5 text-fuchsia-400" />
                      Video Yüklemeleri
                    </p>
                    <div className="rounded-2xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]/70 divide-y divide-slate-200/80 dark:divide-[#29293D] overflow-hidden">
                      {(
                        [
                          {
                            id: 'best',
                            label: 'En İyi Kalite',
                            desc: 'Daha yüksek çözünürlük ve netlik ile yükle (daha fazla veri kullanır).',
                          },
                          {
                            id: 'standard',
                            label: 'Standart (önerilen)',
                            desc: 'Hız ve görsel kalite arasında dengeli sıkıştırma uygular.',
                          },
                          {
                            id: 'data_saver',
                            label: 'Veri Tasarrufu',
                            desc: 'Mobil veriden tasarruf etmek için daha küçük dosya boyutuyla yükler.',
                          },
                        ] as const
                      ).map((opt) => {
                        const selected = videoQuality === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => void patchSettings({ videoUploadQuality: opt.id })}
                            className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-100/70 dark:hover:bg-[#222238]/60 transition-colors min-h-[52px]"
                          >
                            <div className="min-w-0 pr-2">
                              <p className="text-sm font-medium text-slate-900 dark:text-[#F8FAFC]">{opt.label}</p>
                              <p className="text-xs text-slate-500 dark:text-[#A1A1B5] mt-0.5 leading-snug">{opt.desc}</p>
                            </div>
                            <span
                              className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                                selected ? 'border-[#A855F7] bg-[#7C3AED]' : 'border-slate-300 dark:border-[#3D3D5C]'
                              }`}
                            >
                              {selected && <span className="w-2 h-2 rounded-full bg-white" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* NOVA ile yüksek kalite yükleme bilgi kutusu */}
                    <div className="p-4 rounded-2xl border border-[#A855F7]/35 bg-gradient-to-br from-[#7C3AED]/15 via-[#19192A] to-[#A855F7]/10 flex items-start justify-between gap-3 flex-wrap">
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <div className="w-9 h-9 rounded-xl bg-[#7C3AED]/25 border border-[#A855F7]/40 flex items-center justify-center text-[#F0ABFC] shrink-0">
                          <Crown className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#F8FAFC] flex items-center gap-1.5">
                            NOVA ile yüksek kalite yükleme
                            {profile.nitroTier === 'nitro' && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#22C55E]/20 text-[#4ADE80]">Aktif</span>
                            )}
                          </p>
                          <p className="text-[11px] text-[#C4C4D8] mt-0.5 leading-relaxed">
                            {profile.nitroTier === 'nitro'
                              ? 'NOVA üyeliğin sayesinde HD video ve büyük dosya yükleme avantajların aktif.'
                              : 'NOVA ile sohbetlerde daha büyük video ve yüksek kaliteli medya dosyaları paylaşabilirsin.'}
                          </p>
                        </div>
                      </div>
                      {profile.nitroTier !== 'nitro' && onOpenNitro && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenNitro();
                          }}
                          className="h-9 px-3.5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold shrink-0 transition-colors"
                        >
                          NOVA&apos;yı Keşfet
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Veri Tasarrufu & Bağlantı Önizlemeleri */}
                  <div className="space-y-2.5">
                    <p className="px-1 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5] flex items-center gap-1.5">
                      <Wifi className="w-3.5 h-3.5 text-emerald-400" />
                      Veri Kullanımı &amp; Eklemeler
                    </p>
                    <div className="rounded-2xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]/70 divide-y divide-slate-200/80 dark:divide-[#29293D] overflow-hidden">
                      {renderChatSwitch(
                        'Veri Tasarrufu Modu',
                        'Resim ve videoları daha düşük çözünürlükle veya dokunulduğunda yükleyerek veri kullanımını azaltır.',
                        Boolean(settings.dataSaverMode),
                        (next) => void patchSettings({ dataSaverMode: next })
                      )}
                      {renderChatSwitch(
                        'Eklemeleri ve bağlantı önizlemelerini göster',
                        'Paylaşılan web bağlantıları için site başlığı, açıklama ve görsel önizlemesini oluştur.',
                        settings.linkPreviewsEnabled !== false,
                        (next) => void patchSettings({ linkPreviewsEnabled: next })
                      )}
                    </div>
                  </div>

                  {/* Emoji */}
                  <div className="space-y-2.5">
                    <p className="px-1 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5] flex items-center gap-1.5">
                      <SmilePlus className="w-3.5 h-3.5 text-amber-400" />
                      Emoji
                    </p>
                    <div className="rounded-2xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]/70 divide-y divide-slate-200/80 dark:divide-[#29293D] overflow-hidden">
                      {renderChatSwitch(
                        'Tepkileri göster',
                        'Mesajların altındaki emoji tepkilerini görüntüle.',
                        settings.showReactions !== false,
                        (next) => void patchSettings({ showReactions: next })
                      )}
                      {renderChatSwitch(
                        'İfadeleri otomatik emojiye dönüştür (:) gibi)',
                        'Yazarken :) , :D , <3 gibi metin ifadelerini otomatik emojiye çevir.',
                        settings.convertEmoticons !== false,
                        (next) => void patchSettings({ convertEmoticons: next })
                      )}
                      {renderChatSwitch(
                        'Yazarken emoji önerileri',
                        'Sohbette : yazdığında eşleşen emojileri hızlı seçmen için öner.',
                        settings.emojiAutocomplete !== false,
                        (next) => void patchSettings({ emojiAutocomplete: next })
                      )}
                    </div>
                  </div>

                  {/* Spoiler içeriği göster */}
                  <div className="space-y-2.5">
                    <p className="px-1 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5] flex items-center gap-1.5">
                      <EyeOff className="w-3.5 h-3.5 text-rose-400" />
                      Spoiler içeriği göster
                    </p>
                    <div className="rounded-2xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]/70 divide-y divide-slate-200/80 dark:divide-[#29293D] overflow-hidden">
                      {(
                        [
                          {
                            id: 'on_click',
                            label: 'Tıklayınca',
                            desc: '||Spoiler|| içerikleri varsayılan olarak gizli kalır ve dokununca açılır.',
                          },
                          {
                            id: 'always',
                            label: 'Her zaman',
                            desc: 'Tüm spoiler içeriklerini gizlemeden doğrudan göster.',
                          },
                          {
                            id: 'moderated',
                            label: 'Moderasyon yaptığım sunucularda',
                            desc: 'Yönetici veya moderatör olduğun sunucularda spoiler içeriklerini otomatik göster.',
                          },
                        ] as const
                      ).map((opt) => {
                        const selected = spoilerMode === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => void patchSettings({ spoilerDisplayMode: opt.id })}
                            className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-100/70 dark:hover:bg-[#222238]/60 transition-colors min-h-[52px]"
                          >
                            <div className="min-w-0 pr-2">
                              <p className="text-sm font-medium text-slate-900 dark:text-[#F8FAFC]">{opt.label}</p>
                              <p className="text-xs text-slate-500 dark:text-[#A1A1B5] mt-0.5 leading-snug">{opt.desc}</p>
                            </div>
                            <span
                              className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                                selected ? 'border-[#A855F7] bg-[#7C3AED]' : 'border-slate-300 dark:border-[#3D3D5C]'
                              }`}
                            >
                              {selected && <span className="w-2 h-2 rounded-full bg-white" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Çıkartmalar */}
                  <div className="space-y-2.5">
                    <p className="px-1 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5] flex items-center gap-1.5">
                      <Sticker className="w-3.5 h-3.5 text-violet-400" />
                      Çıkartmalar
                    </p>
                    <div className="rounded-2xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]/70 overflow-hidden">
                      {renderChatSwitch(
                        'Otomatik tamamlamada çıkartmalar',
                        'Mesaj yazarken anahtar kelimelere uygun Orbit çıkartmalarını öner.',
                        settings.stickersInAutocomplete !== false,
                        (next) => void patchSettings({ stickersInAutocomplete: next })
                      )}
                    </div>
                  </div>

                  {/* İşaretler */}
                  <div className="space-y-2.5">
                    <p className="px-1 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5] flex items-center gap-1.5">
                      <Hand className="w-3.5 h-3.5 text-pink-400" />
                      İşaretler
                    </p>
                    <div className="rounded-2xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]/70 divide-y divide-slate-200/80 dark:divide-[#29293D] overflow-hidden">
                      {renderChatSwitch(
                        'Sağdan sola kaydır',
                        'Sohbette bir mesajı sağdan sola kaydırarak hızlıca yanıtla.',
                        settings.swipeRightToReply !== false,
                        (next) => void patchSettings({ swipeRightToReply: next })
                      )}
                      {renderChatSwitch(
                        'Mesajlara tepki vermek için çift dokun',
                        'Mesaj baloncuğuna çift dokunduğunda seçili emojiyle anında tepki bırak.',
                        settings.doubleTapToReact !== false,
                        (next) => void patchSettings({ doubleTapToReact: next })
                      )}
                      <div className="px-4 py-3.5 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <p className="text-sm font-medium text-slate-900 dark:text-[#F8FAFC]">
                              Çift dokunma emojisi seçimi
                            </p>
                            <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
                              Çift dokunuşta otomatik eklenecek tepki emojisini seç.
                            </p>
                          </div>
                          <span className="w-9 h-9 rounded-xl bg-[#7C3AED]/15 border border-[#A855F7]/40 flex items-center justify-center text-lg shrink-0">
                            {currentDoubleTapEmoji}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {doubleTapEmojiChoices.map((emoji) => {
                            const selected = currentDoubleTapEmoji === emoji;
                            return (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => void patchSettings({ doubleTapEmoji: emoji })}
                                className={`w-10 h-10 rounded-xl border text-lg flex items-center justify-center transition-all ${
                                  selected
                                    ? 'border-[#A855F7] bg-[#7C3AED]/20 scale-105 ring-2 ring-[#A855F7]/25'
                                    : 'border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#10111B] hover:border-[#A855F7]/40'
                                }`}
                              >
                                {emoji}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Oturumlar arası senkronizasyon */}
                  <div className="space-y-2.5">
                    <p className="px-1 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5]">
                      Senkronizasyon
                    </p>
                    <div className="rounded-2xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]/70 overflow-hidden">
                      {renderChatSwitch(
                        'Oturumlar arasında senkronize et',
                        'Sohbet medya, emoji ve hareket tercihlerini tüm oturumlarda senkronize tut.',
                        settings.syncChatAcrossSessions !== false,
                        (next) => void patchSettings({ syncChatAcrossSessions: next })
                      )}
                    </div>
                  </div>
                </div>
              );
            })()}

            {tab === 'voice' && (
              <div className="space-y-5 max-w-lg">
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-slate-500 dark:text-[#A1A1B5] flex items-center gap-1.5">
                    <Mic className="w-3.5 h-3.5 text-[#A855F7]" /> Giriş Cihazı (Mikrofon)
                  </label>
                  <select
                    value={voice.selectedAudioDevice}
                    onChange={(e) => void voice.changeAudioDevice(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-slate-100 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] text-sm"
                  >
                    {voice.audioInputs.length === 0 ? (
                      <option value="">Varsayılan Mikrofon</option>
                    ) : (
                      voice.audioInputs.map((d) => (
                        <option key={d.deviceId} value={d.deviceId}>
                          {d.label || `Mikrofon (${d.deviceId.slice(0, 6)})`}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-semibold text-slate-500 dark:text-[#A1A1B5] flex items-center gap-1.5">
                    <Volume2 className="w-3.5 h-3.5 text-[#22C55E]" /> Çıkış Cihazı (Hoparlör / Kulaklık)
                  </label>
                  <select
                    value={voice.selectedAudioOutput}
                    onChange={(e) => voice.changeAudioOutput(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-slate-100 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] text-sm"
                  >
                    {voice.audioOutputs.length === 0 ? (
                      <option value="">Sistem Varsayılan Çıkışı</option>
                    ) : (
                      voice.audioOutputs.map((d) => (
                        <option key={d.deviceId} value={d.deviceId}>
                          {d.label || `Hoparlör (${d.deviceId.slice(0, 6)})`}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <label className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 dark:border-[#29293D] cursor-pointer">
                  <div>
                    <p className="text-sm font-medium">Gürültü Engelleme & Yankı İptali</p>
                    <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
                      Arka plan klavye ve ortam gürültüsünü filtreler.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={voice.noiseSuppression}
                    onChange={() => void voice.toggleNoiseSuppression()}
                  />
                </label>

                <div className="p-4 rounded-xl border border-slate-200 dark:border-[#29293D] space-y-3">
                  <label className="flex items-center justify-between cursor-pointer">
                    <div>
                      <p className="text-sm font-medium flex items-center gap-1.5">
                        <Keyboard className="w-4 h-4 text-[#A855F7]" />
                        Bas-Konuş (Push-to-Talk) Modu
                      </p>
                      <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
                        Aktif olduğunda yalnızca seçili tuşa basılı tuttuğunuzda sesiniz iletilir.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={voice.pttEnabled}
                      onChange={(e) => voice.setPttEnabled(e.target.checked)}
                    />
                  </label>
                  {voice.pttEnabled && (
                    <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-[#29293D]">
                      <span className="text-xs text-slate-500 dark:text-[#A1A1B5]">Bas-Konuş Tuşu</span>
                      <select
                        value={voice.pttKey}
                        onChange={(e) => voice.setPttKey(e.target.value as PttKeyOption)}
                        className="h-9 px-3 rounded-lg bg-slate-100 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] text-xs font-mono"
                      >
                        <option value="Space">Space (Boşluk)</option>
                        <option value="KeyV">V Tuşu</option>
                        <option value="AltLeft">Sol Alt Tuşu</option>
                      </select>
                    </div>
                  )}
                </div>

                <div className="p-4 rounded-xl border border-slate-200 dark:border-[#29293D] bg-slate-50/70 dark:bg-[#10111B] space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold">Mikrofon Giriş Testi</p>
                      <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
                        Sesinizin karşıya ulaşıp ulaşmadığını canlı ölçümle doğrulayın.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleToggleMicTest()}
                      className={`h-9 px-3.5 rounded-xl text-xs font-semibold shrink-0 ${
                        micTesting ? 'bg-[#EF4444] text-white' : 'bg-[#7C3AED] hover:bg-[#6D28D9] text-white'
                      }`}
                    >
                      {micTesting ? 'Testi Durdur' : 'Mikrofonu Test Et'}
                    </button>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-200 dark:bg-[#0B0B12] overflow-hidden">
                    <div className="h-full bg-[#22C55E] transition-all duration-75" style={{ width: `${micLevel}%` }} />
                  </div>
                </div>

                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-[#29293D] text-xs space-y-1">
                  <p className="font-semibold text-slate-700 dark:text-[#F8FAFC]">Ekran Paylaşımı & Canlı Yayın Kalitesi</p>
                  <p className="text-slate-500 dark:text-[#A1A1B5]">
                    Sesli kanallarda Yayın Yap butonunun yanındaki ayar simgesinden <strong className="text-slate-700 dark:text-slate-200">720p 30 FPS</strong> veya Orbit Nova ile <strong className="text-[#F0ABFC]">1080p 60 FPS</strong> yayın kalitesi ve sekme/sistem sesi aktarımını seçebilirsiniz.
                  </p>
                </div>

                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-[#29293D] text-xs space-y-1">
                  <p className="font-semibold text-slate-700 dark:text-[#F8FAFC]">WebRTC Ağ / TURN Durumu</p>
                  <p className="text-slate-500 dark:text-[#A1A1B5]">
                    {turnConfigured === null
                      ? 'Kontrol ediliyor...'
                      : turnConfigured
                      ? 'STUN ve özel TURN aktarıcısı yapılandırılmış (kısıtlı NAT ağlarında tam geçiş aktif).'
                      : 'Genel STUN etkin; sıkı kurumsal/mobil NAT arkasındaki görüşmeler için sunucuda TURN_URL tanımlanabilir.'}
                  </p>
                </div>
              </div>
            )}

            {tab === 'security' && (
              <div className="space-y-6 max-w-xl">
                {/* 2FA (İki Adımlı Doğrulama) */}
                <div className="p-4 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50/70 dark:bg-[#10111B] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className={`w-4 h-4 ${profile.twoFactorEnabled ? 'text-[#22C55E]' : 'text-[#A855F7]'}`} />
                      <div>
                        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#F8FAFC]">
                          İki Adımlı Doğrulama (2FA / Authenticator)
                        </h4>
                        <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">
                          {profile.twoFactorEnabled
                            ? 'Hesabınız TOTP 6 haneli doğrulama ile korunuyor.'
                            : 'Google Authenticator, 1Password veya Authy ile ek giriş güvenliği ekleyin.'}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                        profile.twoFactorEnabled
                          ? 'bg-[#22C55E]/15 text-[#22C55E]'
                          : 'bg-slate-200 dark:bg-[#19192A] text-slate-500 dark:text-[#A1A1B5]'
                      }`}
                    >
                      {profile.twoFactorEnabled ? 'Aktif' : 'Kapalı'}
                    </span>
                  </div>

                  {!profile.twoFactorEnabled && !twoFactorSetup && (
                    <button
                      type="button"
                      disabled={twoFactorBusy}
                      onClick={() => void handleStart2FASetup()}
                      className="h-9 px-4 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      2FA Kurulumunu Başlat
                    </button>
                  )}

                  {twoFactorSetup && (
                    <form noValidate onSubmit={handleEnable2FA} className="space-y-3 pt-2 border-t border-slate-200 dark:border-[#29293D]">
                      <div className="p-3 rounded-xl bg-white dark:bg-[#151522] border border-slate-200 dark:border-[#29293D] space-y-2 text-xs">
                        <p className="text-slate-500 dark:text-[#A1A1B5]">
                          1. Google Authenticator, Authy veya 1Password ile QR kodu tarayın:
                        </p>
                        {twoFactorQr && (
                          <div className="flex justify-center py-1">
                            <img src={twoFactorQr} alt="2FA QR kodu" width={176} height={176} className="rounded-xl bg-white p-2" />
                          </div>
                        )}
                        <p className="text-slate-500 dark:text-[#A1A1B5]">
                          QR kodu tarayamıyorsanız gizli anahtarı manuel ekleyin:
                        </p>
                        <div className="flex items-center justify-between gap-2 bg-slate-100 dark:bg-[#19192A] px-2.5 py-1.5 rounded-lg">
                          <code className="font-mono text-[#C084FC] select-all break-all">{twoFactorSetup.secret}</code>
                          <button
                            type="button"
                            onClick={() => {
                              void navigator.clipboard?.writeText(twoFactorSetup.secret);
                              showToast('2FA gizli anahtarı kopyalandı.', 'success');
                            }}
                            className="p-1 text-slate-400 hover:text-white shrink-0"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard?.writeText(twoFactorSetup.otpauthUri);
                            showToast('otpauth:// bağlantısı kopyalandı.', 'info');
                          }}
                          className="text-[11px] text-[#C084FC] hover:underline"
                        >
                          otpauth:// bağlantısını kopyala
                        </button>
                      </div>
                      <div className="space-y-1.5">
                        <div className="flex gap-2">
                          <input
                            type="text"
                            maxLength={8}
                            value={twoFactorCodeInput}
                            onChange={(e) => {
                              setTwoFactorCodeInput(e.target.value);
                              if (twoFaEnableError) setTwoFaEnableError('');
                            }}
                            placeholder="6 haneli doğrulama kodu"
                            className={`flex-1 h-9 px-3 rounded-xl bg-white dark:bg-[#19192A] border text-sm font-mono tracking-widest ${
                              twoFaEnableError ? 'border-[#EF4444]' : 'border-slate-200 dark:border-[#29293D]'
                            }`}
                          />
                          <button
                            type="submit"
                            disabled={twoFactorBusy}
                            className="h-9 px-4 rounded-xl bg-[#22C55E] hover:bg-emerald-600 text-white text-xs font-semibold"
                          >
                            Onayla
                          </button>
                          <button
                            type="button"
                            onClick={() => setTwoFactorSetup(null)}
                            className="h-9 px-3 rounded-xl border border-slate-200 dark:border-[#29293D] text-xs"
                          >
                            İptal
                          </button>
                        </div>
                        {twoFaEnableError && (
                          <p role="alert" className="text-[11px] font-medium text-[#EF4444]">
                            {twoFaEnableError}
                          </p>
                        )}
                      </div>
                    </form>
                  )}

                  {backupCodes && backupCodes.length > 0 && (
                    <div className="p-3 rounded-xl bg-[#F59E0B]/10 border border-[#F59E0B]/30 space-y-2 text-xs">
                      <p className="font-bold text-[#F59E0B]">Tek Kullanımlık Yedek Kurtarma Kodlarınız:</p>
                      <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">
                        Telefonunuza erişemezseniz giriş yapmak için bunları güvenli bir yerde saklayın.
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 font-mono text-[11px]">
                        {backupCodes.map((c) => (
                          <span key={c} className="px-2 py-1 rounded bg-black/30 text-center select-all">
                            {c}
                          </span>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(backupCodes.join('\n'));
                          showToast('Kurtarma kodları kopyalandı.', 'success');
                        }}
                        className="text-[11px] text-[#F59E0B] hover:underline inline-flex items-center gap-1"
                      >
                        <Copy className="w-3 h-3" /> Tüm Kodları Kopyala
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadBackupCodes}
                        className="ml-3 text-[11px] text-[#F59E0B] hover:underline inline-flex items-center gap-1"
                      >
                        <Download className="w-3 h-3" /> .txt olarak indir
                      </button>
                      <p className="text-[11px] text-[#F59E0B]/80">Bu kodlar bir daha gösterilmeyecek.</p>
                    </div>
                  )}

                  {profile.twoFactorEnabled && (
                    <div className="pt-2 border-t border-slate-200 dark:border-[#29293D] space-y-2">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div>
                          <p className="text-xs font-semibold">Yedek Kurtarma Kodları</p>
                          <p
                            className={`text-[11px] ${
                              backupRemaining !== null && backupRemaining <= 2
                                ? 'text-[#F59E0B]'
                                : 'text-slate-500 dark:text-[#A1A1B5]'
                            }`}
                          >
                            {backupRemaining === null
                              ? 'Telefonunuza erişemezseniz giriş için kullanılır.'
                              : backupRemaining === 0
                              ? 'Hiç kodunuz kalmadı. Yeni kodlar oluşturun.'
                              : `${backupRemaining} kullanılmamış kod kaldı.${backupRemaining <= 2 ? ' Yenilemeniz önerilir.' : ''}`}
                          </p>
                        </div>
                        {!showRegenForm && (
                          <div className="flex items-center gap-2 flex-wrap">
                            <button
                              type="button"
                              onClick={() => {
                                setViewBackupError('');
                                setViewBackupPass('');
                                setViewBackupTotpCode('');
                                setShowBackupViewGateInSecurity((prev) => !prev);
                              }}
                              className="h-8 px-3 rounded-xl border border-slate-200 dark:border-[#29293D] hover:bg-slate-200/60 dark:hover:bg-[#222238] text-xs font-semibold inline-flex items-center gap-1.5"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Yedek Kodları Görüntüle
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRegenError('');
                                setShowBackupViewGateInSecurity(false);
                                setShowRegenForm(true);
                              }}
                              className="h-8 px-3 rounded-xl border border-slate-200 dark:border-[#29293D] hover:bg-slate-200/60 dark:hover:bg-[#222238] text-xs font-semibold inline-flex items-center gap-1.5"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                              Yeni Kodlar Oluştur
                            </button>
                          </div>
                        )}
                      </div>
                      {showBackupViewGateInSecurity && !showRegenForm && (
                        <form noValidate onSubmit={handleViewBackupCodes} className="space-y-2 pt-1">
                          <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">
                            Yedek kodlarınızı görüntülemek için hesap şifrenizi girin.
                          </p>
                          <div className="flex gap-2 flex-wrap">
                            {profile.hasPassword !== false ? (
                              <input
                                type="password"
                                value={viewBackupPass}
                                onChange={(e) => {
                                  setViewBackupPass(e.target.value);
                                  if (viewBackupError) setViewBackupError('');
                                }}
                                placeholder="Hesap şifreniz"
                                className="flex-1 min-w-[180px] h-9 px-3 rounded-xl bg-white dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] text-xs"
                              />
                            ) : (
                              <input
                                type="text"
                                inputMode="numeric"
                                value={viewBackupTotpCode}
                                onChange={(e) => {
                                  setViewBackupTotpCode(e.target.value);
                                  if (viewBackupError) setViewBackupError('');
                                }}
                                placeholder="6 haneli doğrulama kodu"
                                className="flex-1 min-w-[180px] h-9 px-3 rounded-xl bg-white dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] text-xs font-mono"
                              />
                            )}
                            <button
                              type="submit"
                              disabled={viewBackupBusy}
                              className="h-9 px-4 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-xs font-semibold"
                            >
                              {viewBackupBusy ? 'Doğrulanıyor...' : 'Görüntüle'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setShowBackupViewGateInSecurity(false);
                                setViewBackupPass('');
                                setViewBackupTotpCode('');
                                setViewBackupError('');
                              }}
                              className="h-9 px-3 rounded-xl border border-slate-200 dark:border-[#29293D] text-xs"
                            >
                              İptal
                            </button>
                          </div>
                          {viewBackupError && (
                            <p role="alert" className="text-[11px] font-medium text-[#EF4444]">
                              {viewBackupError}
                            </p>
                          )}
                        </form>
                      )}
                      {showRegenForm && (
                        <form noValidate onSubmit={handleRegenerateBackupCodes} className="space-y-2">
                          <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">
                            Yeni kodlar oluşturulunca eski kodların tümü geçersiz olur.
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {profile.hasPassword !== false && (
                              <input
                                type="password"
                                value={regenPass}
                                onChange={(e) => {
                                  setRegenPass(e.target.value);
                                  if (regenError) setRegenError('');
                                }}
                                placeholder="Mevcut şifreniz"
                                className="w-full h-9 px-3 rounded-xl bg-white dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] text-xs"
                              />
                            )}
                            <input
                              type="text"
                              inputMode="numeric"
                              autoComplete="one-time-code"
                              value={regenCode}
                              onChange={(e) => {
                                setRegenCode(e.target.value);
                                if (regenError) setRegenError('');
                              }}
                              placeholder="6 haneli doğrulama kodu"
                              className="w-full h-9 px-3 rounded-xl bg-white dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] text-xs font-mono"
                            />
                          </div>
                          {regenError && (
                            <p role="alert" className="text-[11px] font-medium text-[#EF4444]">
                              {regenError}
                            </p>
                          )}
                          <div className="flex gap-2">
                            <button
                              type="submit"
                              disabled={regenBusy}
                              className="h-9 px-4 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-xs font-semibold"
                            >
                              {regenBusy ? 'Oluşturuluyor...' : 'Kodları Yenile'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setShowRegenForm(false);
                                setRegenPass('');
                                setRegenCode('');
                                setRegenError('');
                              }}
                              className="h-9 px-3 rounded-xl border border-slate-200 dark:border-[#29293D] text-xs"
                            >
                              İptal
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  )}

                  {profile.twoFactorEnabled && (
                    <form noValidate onSubmit={handleDisable2FA} className="pt-2 border-t border-slate-200 dark:border-[#29293D] space-y-2">
                      <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">2FA&apos;yı kapatmak için şifreniz ve güncel 2FA kodunu girin:</p>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-start">
                        <div className="space-y-1">
                          <input
                            type="password"
                            value={twoFactorDisablePass}
                            onChange={(e) => {
                              setTwoFactorDisablePass(e.target.value);
                              if (twoFaDisableErrors.password) setTwoFaDisableErrors((p) => ({ ...p, password: undefined }));
                            }}
                            placeholder="Mevcut şifreniz"
                            className={`w-full h-9 px-3 rounded-xl bg-white dark:bg-[#19192A] border text-xs ${
                              twoFaDisableErrors.password ? 'border-[#EF4444]' : 'border-slate-200 dark:border-[#29293D]'
                            }`}
                          />
                          {twoFaDisableErrors.password && (
                            <p role="alert" className="text-[11px] font-medium text-[#EF4444]">
                              {twoFaDisableErrors.password}
                            </p>
                          )}
                        </div>
                        <div className="space-y-1">
                          <input
                            type="text"
                            value={twoFactorDisableCode}
                            onChange={(e) => {
                              setTwoFactorDisableCode(e.target.value);
                              if (twoFaDisableErrors.code) setTwoFaDisableErrors((p) => ({ ...p, code: undefined }));
                            }}
                            placeholder="6 haneli kod / yedek kod"
                            className={`w-full h-9 px-3 rounded-xl bg-white dark:bg-[#19192A] border text-xs font-mono ${
                              twoFaDisableErrors.code ? 'border-[#EF4444]' : 'border-slate-200 dark:border-[#29293D]'
                            }`}
                          />
                          {twoFaDisableErrors.code && (
                            <p role="alert" className="text-[11px] font-medium text-[#EF4444]">
                              {twoFaDisableErrors.code}
                            </p>
                          )}
                        </div>
                        <button
                          type="submit"
                          disabled={twoFactorBusy}
                          className="h-9 px-3 rounded-xl border border-[#EF4444]/40 text-[#EF4444] hover:bg-[#EF4444]/10 text-xs font-semibold"
                        >
                          2FA Kapat
                        </button>
                      </div>
                    </form>
                  )}
                </div>

                {/* Geçiş Anahtarları & Güvenlik Anahtarları */}
                <div className="p-4 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50/70 dark:bg-[#10111B] space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <Fingerprint className={`w-4 h-4 ${securityKeys.length > 0 ? 'text-[#22C55E]' : 'text-[#A855F7]'}`} />
                      <div>
                        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#F8FAFC]">
                          Geçiş &amp; Güvenlik Anahtarları
                        </h4>
                        <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">
                          Parmak izi, yüz tanıma veya donanım anahtarıyla şifresiz ve güvenli giriş.
                        </p>
                      </div>
                    </div>
                  </div>

                  <form noValidate onSubmit={handleRegisterSecurityKey} className="space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      {(['passkey', 'hardware_key'] as const).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setSecurityKeyTypeInput(t)}
                          className={`h-9 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${
                            securityKeyTypeInput === t
                              ? 'border-[#7C3AED] bg-[#7C3AED]/15 text-[#A855F7]'
                              : 'border-slate-200 dark:border-[#29293D] text-slate-500 dark:text-[#A1A1B5]'
                          }`}
                        >
                          {t === 'passkey' ? <Fingerprint className="w-3.5 h-3.5" /> : <Key className="w-3.5 h-3.5" />}
                          {t === 'passkey' ? 'Geçiş Anahtarı' : 'Donanım Anahtarı'}
                        </button>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={securityKeyNameInput}
                        maxLength={48}
                        onChange={(e) => {
                          setSecurityKeyNameInput(e.target.value);
                          if (securityKeyError) setSecurityKeyError('');
                        }}
                        placeholder={securityKeyTypeInput === 'passkey' ? 'Örn. iPhone Face ID' : 'Örn. YubiKey 5'}
                        aria-invalid={Boolean(securityKeyError)}
                        className={`flex-1 min-w-0 h-9 px-3 rounded-xl bg-white dark:bg-[#19192A] border text-xs ${
                          securityKeyError ? 'border-[#EF4444]' : 'border-slate-200 dark:border-[#29293D]'
                        }`}
                      />
                      <button
                        type="submit"
                        disabled={securityKeyBusy || securityKeys.length >= 10}
                        className="h-9 px-4 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-xs font-semibold shrink-0"
                      >
                        {securityKeyBusy ? 'Kaydediliyor...' : 'Ekle'}
                      </button>
                    </div>
                    {securityKeyError && (
                      <p role="alert" className="text-[11px] font-medium text-[#EF4444]">
                        {securityKeyError}
                      </p>
                    )}
                    <p className="text-[11px] text-slate-400 dark:text-[#A1A1B5]">{securityKeys.length}/10 anahtar kayıtlı</p>
                  </form>

                  {securityKeysLoading ? (
                    <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">Yükleniyor...</p>
                  ) : securityKeys.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">Henüz kayıtlı anahtar yok.</p>
                  ) : (
                    <div className="divide-y divide-slate-200/80 dark:divide-[#29293D] rounded-xl border border-slate-200/80 dark:border-[#29293D] bg-white dark:bg-[#19192A]/50">
                      {securityKeys.map((item) => (
                        <div key={item.id} className="px-3 py-2.5 flex items-center justify-between gap-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-8 h-8 rounded-lg bg-[#7C3AED]/15 text-[#A855F7] flex items-center justify-center shrink-0">
                              {item.keyType === 'passkey' ? <Fingerprint className="w-4 h-4" /> : <Key className="w-4 h-4" />}
                            </span>
                            <div className="min-w-0">
                              <p className="text-xs font-semibold truncate">{item.name}</p>
                              <p className="text-[11px] font-mono text-slate-400 dark:text-[#A1A1B5] truncate">
                                {item.keyType === 'passkey' ? 'Geçiş Anahtarı' : 'Güvenlik Anahtarı'} · {formatSessionDate(item.createdAt)}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleDeleteSecurityKey(item.id)}
                            aria-label={`${item.name} anahtarını kaldır`}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-[#EF4444] hover:bg-[#EF4444]/10 transition-colors shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* E-posta Değiştir */}
                <div className="p-4 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50/70 dark:bg-[#10111B] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5] flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-[#A855F7]" />
                      E-posta Adresini Değiştir
                    </h4>
                    <span className="text-[11px] font-mono text-slate-500 dark:text-[#A1A1B5] truncate max-w-[200px]">{profile.email}</span>
                  </div>
                  {emailChangeStep === 'idle' ? (
                    <form noValidate onSubmit={handleRequestEmailChange} className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-start">
                      <div className="space-y-1">
                        <input
                          type="email"
                          value={newEmailInput}
                          onChange={(e) => {
                            setNewEmailInput(e.target.value);
                            if (emailReqErrors.email) setEmailReqErrors((p) => ({ ...p, email: undefined }));
                          }}
                          placeholder="Yeni e-posta adresi"
                          className={`w-full h-9 px-3 rounded-xl bg-white dark:bg-[#19192A] border text-xs ${
                            emailReqErrors.email ? 'border-[#EF4444]' : 'border-slate-200 dark:border-[#29293D]'
                          }`}
                        />
                        {emailReqErrors.email && (
                          <p role="alert" className="text-[11px] font-medium text-[#EF4444]">
                            {emailReqErrors.email}
                          </p>
                        )}
                      </div>
                      <div className="space-y-1">
                        <input
                          type="password"
                          value={emailChangePass}
                          onChange={(e) => {
                            setEmailChangePass(e.target.value);
                            if (emailReqErrors.password) setEmailReqErrors((p) => ({ ...p, password: undefined }));
                          }}
                          placeholder="Mevcut şifreniz"
                          className={`w-full h-9 px-3 rounded-xl bg-white dark:bg-[#19192A] border text-xs ${
                            emailReqErrors.password ? 'border-[#EF4444]' : 'border-slate-200 dark:border-[#29293D]'
                          }`}
                        />
                        {emailReqErrors.password && (
                          <p role="alert" className="text-[11px] font-medium text-[#EF4444]">
                            {emailReqErrors.password}
                          </p>
                        )}
                      </div>
                      <button
                        type="submit"
                        disabled={emailChangeBusy}
                        className="h-9 px-3 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold"
                      >
                        Doğrulama Kodu Gönder
                      </button>
                    </form>
                  ) : (
                    <form noValidate onSubmit={handleConfirmEmailChange} className="space-y-1.5">
                      <div className="flex flex-wrap gap-2">
                        <input
                          type="text"
                          value={emailChangeConfirmToken}
                          onChange={(e) => {
                            setEmailChangeConfirmToken(e.target.value);
                            if (emailConfirmError) setEmailConfirmError('');
                          }}
                          placeholder="Onay kodunu girin"
                          className={`flex-1 min-w-[160px] h-9 px-3 rounded-xl bg-white dark:bg-[#19192A] border text-xs font-mono ${
                            emailConfirmError ? 'border-[#EF4444]' : 'border-slate-200 dark:border-[#29293D]'
                          }`}
                        />
                        <button
                          type="submit"
                          disabled={emailChangeBusy}
                          className="h-9 px-4 rounded-xl bg-[#22C55E] hover:bg-emerald-600 text-white text-xs font-semibold"
                        >
                          E-postayı Güncelle
                        </button>
                        <button
                          type="button"
                          onClick={() => setEmailChangeStep('idle')}
                          className="h-9 px-3 rounded-xl border border-slate-200 dark:border-[#29293D] text-xs"
                        >
                          İptal
                        </button>
                      </div>
                      {emailConfirmError && (
                        <p role="alert" className="text-[11px] font-medium text-[#EF4444]">
                          {emailConfirmError}
                        </p>
                      )}
                    </form>
                  )}
                </div>

                <form
                  noValidate
                  onSubmit={handleChangePassword}
                  className="p-4 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50/70 dark:bg-[#10111B] space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5]">
                        {profile.hasPassword === false ? 'Hesap Şifresi Oluştur (Google Hesabı)' : 'Şifre Değiştir'}
                      </h4>
                      {profile.hasPassword === false && (
                        <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5] mt-0.5">
                          Google ile kayıt olduğunuz için henüz şifreniz yok. Buradan belirleyerek e-posta değişikliği ve klasik girişte kullanabilirsiniz.
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={sendingResetLink}
                      onClick={() => void handleSendAccountPasswordReset()}
                      className="text-[11px] font-semibold text-cyan-600 dark:text-cyan-300 hover:underline inline-flex items-center gap-1"
                    >
                      <RefreshCw className={`w-3 h-3 ${sendingResetLink ? 'animate-spin' : ''}`} />
                      E-posta ile şifre sıfırla
                    </button>
                  </div>
                  <div className="space-y-2">
                    {profile.hasPassword !== false && (
                      <div className="space-y-1">
                        <input
                          type="password"
                          value={currentPassword}
                          onChange={(e) => {
                            setCurrentPassword(e.target.value);
                            if (passwordErrors.current) setPasswordErrors((p) => ({ ...p, current: undefined }));
                          }}
                          placeholder="Mevcut şifreniz"
                          className={`w-full h-9 px-3 rounded-xl bg-white dark:bg-[#19192A] border text-sm ${
                            passwordErrors.current ? 'border-[#EF4444]' : 'border-slate-200 dark:border-[#29293D]'
                          }`}
                        />
                        {passwordErrors.current && (
                          <p role="alert" className="text-[11px] font-medium text-[#EF4444]">
                            {passwordErrors.current}
                          </p>
                        )}
                      </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <input
                          type="password"
                          value={newPassword}
                          onChange={(e) => {
                            setNewPassword(e.target.value);
                            if (passwordErrors.next) setPasswordErrors((p) => ({ ...p, next: undefined }));
                          }}
                          placeholder="Yeni şifre (en az 8 karakter)"
                          className={`w-full h-9 px-3 rounded-xl bg-white dark:bg-[#19192A] border text-sm ${
                            passwordErrors.next ? 'border-[#EF4444]' : 'border-slate-200 dark:border-[#29293D]'
                          }`}
                        />
                        {passwordErrors.next && (
                          <p role="alert" className="text-[11px] font-medium text-[#EF4444]">
                            {passwordErrors.next}
                          </p>
                        )}
                      </div>
                      <div className="space-y-1">
                        <input
                          type="password"
                          value={confirmPassword}
                          onChange={(e) => {
                            setConfirmPassword(e.target.value);
                            if (passwordErrors.confirm) setPasswordErrors((p) => ({ ...p, confirm: undefined }));
                          }}
                          placeholder="Yeni şifre (tekrar)"
                          className={`w-full h-9 px-3 rounded-xl bg-white dark:bg-[#19192A] border text-sm ${
                            passwordErrors.confirm ? 'border-[#EF4444]' : 'border-slate-200 dark:border-[#29293D]'
                          }`}
                        />
                        {passwordErrors.confirm && (
                          <p role="alert" className="text-[11px] font-medium text-[#EF4444]">
                            {passwordErrors.confirm}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                    <label className="flex items-center gap-2 text-xs text-slate-500 dark:text-[#A1A1B5] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={revokeOthersOnPass}
                        onChange={(e) => setRevokeOthersOnPass(e.target.checked)}
                      />
                      Diğer açık oturumları kapat
                    </label>
                    <button
                      type="submit"
                      disabled={changingPassword}
                      className="h-9 px-4 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold disabled:opacity-50"
                    >
                      {changingPassword ? 'Güncelleniyor...' : 'Şifreyi Güncelle'}
                    </button>
                  </div>
                  {inlineResetInfo && (
                    <div className="p-3 rounded-xl border border-cyan-500/35 bg-cyan-500/10 text-xs space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-cyan-700 dark:text-cyan-200">
                          {inlineResetInfo.emailSent
                            ? 'Şifre sıfırlama bağlantısı e-posta adresinize gönderildi.'
                            : 'Şifre sıfırlama bağlantısı ve kodu hazır:'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setInlineResetInfo(null)}
                          className="text-slate-400 hover:text-white"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      {inlineResetInfo.resetLink && (
                        <a
                          href={inlineResetInfo.resetLink}
                          className="inline-flex items-center gap-1.5 font-mono text-[11px] text-cyan-600 dark:text-cyan-300 hover:underline break-all"
                        >
                          <ExternalLink className="w-3 h-3 shrink-0" />
                          {inlineResetInfo.resetLink}
                        </a>
                      )}
                      {inlineResetInfo.resetToken && (
                        <p className="font-mono text-[11px] text-slate-600 dark:text-sky-100/80 select-all">
                          Sıfırlama Kodu: {inlineResetInfo.resetToken}
                        </p>
                      )}
                    </div>
                  )}
                </form>

                {/* Veri Dışa Aktarma & Senkronizasyon */}
                <div className="p-4 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50/70 dark:bg-[#10111B] space-y-3">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5]">
                        Oturum &amp; Tercih Senkronizasyonu
                      </h4>
                      <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5] mt-0.5">
                        Safari, mobil PWA ve masaüstü cihazlar arasında oturum ve kullanıcı ayarlarını anlık doğrula.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={syncingSnapshot}
                      onClick={() => void handleSyncSnapshot()}
                      className="h-9 px-4 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${syncingSnapshot ? 'animate-spin' : ''}`} />
                      {syncingSnapshot ? 'Geri Yükleniyor...' : 'Verileri Geri Yükle ve Senkronize Et'}
                    </button>
                  </div>

                  <div className="pt-3 border-t border-slate-200 dark:border-[#29293D] flex items-center justify-between gap-3 flex-wrap">
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5]">
                        Verilerimi İndir (JSON)
                      </h4>
                      <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5] mt-0.5">
                        Profilinizi, rozetlerinizi, seri istatistiklerinizi ve son mesajlarınızı yedekleyin.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={exportingData}
                      onClick={() => void handleExportAccountData()}
                      className="h-9 px-4 rounded-xl border border-slate-200 dark:border-[#29293D] hover:bg-slate-200/60 dark:hover:bg-[#222238] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      {exportingData ? 'Hazırlanıyor...' : 'Verileri İndir'}
                    </button>
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-semibold">Aktif Oturumlar ({sessions.length})</h4>
                      <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
                        Hesabınıza bağlı geçerli cihaz ve tarayıcı oturumları.
                      </p>
                    </div>
                    {sessions.filter((s) => !s.isCurrent).length > 0 && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await apiFetch('/auth/sessions', { method: 'DELETE' });
                            setSessions((prev) => prev.filter((s) => s.isCurrent));
                            showToast('Diğer tüm oturumlar kapatıldı.', 'success');
                          } catch (err) {
                            showToast(err instanceof ApiError ? err.message : 'Oturumlar kapatılamadı.', 'error');
                          }
                        }}
                        className="h-8 px-3 rounded-xl border border-[#EF4444]/40 text-[#EF4444] hover:bg-[#EF4444]/10 text-xs font-semibold"
                      >
                        Diğerlerini Kapat
                      </button>
                    )}
                  </div>

                  {sessionsLoading ? (
                    <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">Oturumlar yükleniyor...</p>
                  ) : (
                    <div className="space-y-2">
                      {(sessions || []).filter((s): s is UserSessionInfo => Boolean(s && s.id)).map((s) => (
                        <div
                          key={s.id}
                          className="p-3 rounded-xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]/50 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <Laptop className="w-4 h-4 text-[#A855F7] shrink-0" />
                            <div className="min-w-0">
                              <p className="text-xs font-semibold flex items-center gap-2">
                                <span className="truncate">{summarizeUserAgent(s.userAgent)}</span>
                                {s.isCurrent && (
                                  <span className="text-[10px] font-mono text-[#22C55E]">
                                    · Bu Cihaz
                                  </span>
                                )}
                              </p>
                              <p className="text-[11px] font-mono text-slate-500 dark:text-[#A1A1B5] tabular-nums">
                                Açılış: {formatSessionDate(s.createdAt)}
                              </p>
                            </div>
                          </div>
                          {!s.isCurrent && (
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await apiFetch(`/auth/sessions/${s.id}`, { method: 'DELETE' });
                                  setSessions((prev) => prev.filter((x) => x.id !== s.id));
                                  showToast('Oturum sonlandırıldı.', 'info');
                                } catch (err) {
                                  showToast(err instanceof ApiError ? err.message : 'Oturum sonlandırılamadı.', 'error');
                                }
                              }}
                              className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-[#29293D] text-xs text-[#EF4444] hover:bg-[#EF4444]/10 shrink-0"
                            >
                              Sonlandır
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {tab === 'devices' && (() => {
              const validSessions = (sessions || []).filter((s): s is UserSessionInfo => Boolean(s && s.id));
              const currentSession = validSessions.find((s) => s.isCurrent) || null;
              const otherSessions = validSessions.filter((s) => !s.isCurrent);
              const isMobileAgent = (ua: string) => /iPhone|iPad|Android|Mobile/i.test(ua || '');
              return (
                <div className="space-y-6 max-w-2xl">
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">
                        Bağlı Cihazlar ({validSessions.length})
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-[#A1A1B5] mt-0.5">
                        ORBIT hesabına şu anda giriş yapmış tüm tarayıcı ve cihaz oturumlarını buradan yönetebilirsin.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={sessionsLoading}
                      onClick={() => {
                        setSessionsLoading(true);
                        apiFetch<{ sessions: UserSessionInfo[] }>('/auth/sessions')
                          .then((res) => setSessions((res?.sessions || []).filter((s): s is UserSessionInfo => Boolean(s && s.id))))
                          .catch(() => showToast('Cihaz listesi yenilenemedi.', 'error'))
                          .finally(() => setSessionsLoading(false));
                      }}
                      className="h-8 px-3 rounded-xl border border-slate-200 dark:border-[#29293D] hover:bg-slate-100 dark:hover:bg-[#222238] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${sessionsLoading ? 'animate-spin' : ''}`} />
                      Yenile
                    </button>
                  </div>

                  {sessionsLoading && validSessions.length === 0 ? (
                    <div className="p-6 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#10111B] text-center text-xs text-slate-500 dark:text-[#A1A1B5]">
                      Cihaz oturumları yükleniyor...
                    </div>
                  ) : (
                    <>
                      <div className="space-y-2.5">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5]">
                          Mevcut Cihaz
                        </p>
                        {currentSession ? (
                          <div className="p-3.5 rounded-2xl border border-[#22C55E]/35 bg-[#22C55E]/5 dark:bg-[#22C55E]/10 flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-10 h-10 rounded-xl bg-[#22C55E]/15 text-[#22C55E] flex items-center justify-center shrink-0">
                                {isMobileAgent(currentSession.userAgent) ? (
                                  <Smartphone className="w-5 h-5" />
                                ) : (
                                  <Laptop className="w-5 h-5" />
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-slate-900 dark:text-[#F8FAFC] flex items-center gap-2 flex-wrap">
                                  <span className="truncate">{summarizeUserAgent(currentSession.userAgent)}</span>
                                  <span className="px-2 py-0.5 rounded-md bg-[#22C55E]/15 text-[#22C55E] text-[10px] font-bold">
                                    Bu Cihaz
                                  </span>
                                </p>
                                <p className="text-[11px] font-mono text-slate-500 dark:text-[#A1A1B5] tabular-nums mt-0.5">
                                  Açılış: {formatSessionDate(currentSession.createdAt)} · Geçerlilik:{' '}
                                  {formatSessionDate(currentSession.expiresAt)}
                                </p>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
                            Mevcut cihaz oturumu bilgisi bulunamadı.
                          </p>
                        )}
                      </div>

                      <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-[#29293D]">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5]">
                            Diğer Cihazlar ({otherSessions.length})
                          </p>
                          {otherSessions.length > 0 && (
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await apiFetch('/auth/sessions', { method: 'DELETE' });
                                  setSessions((prev) => prev.filter((s) => s.isCurrent));
                                  showToast('Diğer tüm cihaz oturumları sonlandırıldı.', 'success');
                                } catch (err) {
                                  showToast(
                                    err instanceof ApiError ? err.message : 'Cihaz oturumları kapatılamadı.',
                                    'error'
                                  );
                                }
                              }}
                              className="h-8 px-3 rounded-xl border border-[#EF4444]/40 text-[#EF4444] hover:bg-[#EF4444]/10 text-xs font-semibold inline-flex items-center gap-1.5"
                            >
                              <LogOut className="w-3.5 h-3.5" />
                              Bilinen Tüm Cihazlardan Çıkış Yap
                            </button>
                          )}
                        </div>

                        {otherSessions.length === 0 ? (
                          <div className="p-4 rounded-xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#10111B] text-xs text-slate-500 dark:text-[#A1A1B5]">
                            Şu anda başka bir cihazda aktif oturum bulunmuyor.
                          </div>
                        ) : (
                          <div className="space-y-2">
                            {otherSessions.map((s) => (
                              <div
                                key={s.id}
                                className="p-3.5 rounded-xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]/60 flex items-center justify-between gap-3"
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-[#222238] text-[#A855F7] flex items-center justify-center shrink-0">
                                    {isMobileAgent(s.userAgent) ? (
                                      <Smartphone className="w-4 h-4" />
                                    ) : (
                                      <Laptop className="w-4 h-4" />
                                    )}
                                  </div>
                                  <div className="min-w-0">
                                    <p className="text-xs font-semibold text-slate-900 dark:text-[#F8FAFC] truncate">
                                      {summarizeUserAgent(s.userAgent)}
                                    </p>
                                    <p className="text-[11px] font-mono text-slate-500 dark:text-[#A1A1B5] tabular-nums mt-0.5">
                                      Açılış: {formatSessionDate(s.createdAt)} · Geçerlilik:{' '}
                                      {formatSessionDate(s.expiresAt)}
                                    </p>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await apiFetch(`/auth/sessions/${s.id}`, { method: 'DELETE' });
                                      setSessions((prev) => prev.filter((x) => x.id !== s.id));
                                      showToast('Cihaz oturumu sonlandırıldı.', 'info');
                                    } catch (err) {
                                      showToast(
                                        err instanceof ApiError ? err.message : 'Cihaz oturumu sonlandırılamadı.',
                                        'error'
                                      );
                                    }
                                  }}
                                  className="h-8 px-3 rounded-lg border border-slate-200 dark:border-[#29293D] text-xs font-semibold text-[#EF4444] hover:bg-[#EF4444]/10 shrink-0 transition-colors"
                                >
                                  Çıkış Yap
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              );
            })()}

            {tab === 'connectedApps' && (() => {
              const refreshConnectedApps = async () => {
                setConnectedAppsLoading(true);
                try {
                  const res = await apiFetch<NonNullable<typeof connectedAppsData>>('/users/me/connected-apps');
                  setConnectedAppsData(res);
                } catch {
                  showToast('Bağlı uygulamalar yüklenemedi.', 'error');
                } finally {
                  setConnectedAppsLoading(false);
                }
              };

              const ORBIT_INTEGRATION_CATALOG = [
                {
                  appKey: 'orbit-pwa-sync',
                  appName: 'ORBIT Mobil & Masaüstü PWA',
                  appType: 'orbit_integration' as const,
                  description: 'Çevrimdışı önbellek, anlık push bildirimleri ve hızlı oturum devamlılığı sağlar.',
                  scopes: ['Kimlik & Profil Okuma', 'Push Bildirim Teslimi', 'Oturum Senkronizasyonu'],
                },
                {
                  appKey: 'orbit-music-bridge',
                  appName: 'ORBIT Ses & Müzik Eşitleyici',
                  appType: 'orbit_integration' as const,
                  description: 'Ses kanallarında çalan parçaları ve müzik kuyruğu durumunu profil kartınla eşitler.',
                  scopes: ['Ses Kanalı Durumu', 'Etkinlik Kartı Güncelleme'],
                },
                {
                  appKey: 'orbit-automation-cli',
                  appName: 'ORBIT Otomasyon & Webhook İstemcisi',
                  appType: 'api_client' as const,
                  description: 'Kişisel hatırlatıcılar ve sunucu webhook entegrasyonları için API erişimi sağlar.',
                  scopes: ['Hatırlatıcı & Zamanlama', 'Webhook Tetikleme'],
                },
              ];

              const authorizedList = connectedAppsData?.authorizedApps || [];
              const authorizedKeys = new Set(authorizedList.map((a) => a.appKey));
              const availableCatalog = ORBIT_INTEGRATION_CATALOG.filter((item) => !authorizedKeys.has(item.appKey));

              const handleAuthorizeCatalogApp = async (item: (typeof ORBIT_INTEGRATION_CATALOG)[number]) => {
                setAuthorizingAppKey(item.appKey);
                try {
                  const res = await apiFetch<{ app: NonNullable<typeof connectedAppsData>['authorizedApps'][number] }>(
                    '/users/me/connected-apps',
                    {
                      method: 'POST',
                      body: JSON.stringify(item),
                    }
                  );
                  setConnectedAppsData((prev) =>
                    prev
                      ? {
                          ...prev,
                          authorizedApps: [res.app, ...prev.authorizedApps.filter((a) => a.id !== res.app.id)],
                        }
                      : prev
                  );
                  scheduleWorkspaceBackup(350);
                  showToast(`${item.appName} yetkilendirildi.`, 'success');
                } catch (err) {
                  showToast(err instanceof ApiError ? err.message : 'Uygulama yetkilendirilemedi.', 'error');
                } finally {
                  setAuthorizingAppKey(null);
                }
              };

              const handleAuthorizeCustomApp = async (e: React.FormEvent) => {
                e.preventDefault();
                const name = customAppName.trim();
                if (name.length < 2) {
                  setCustomAppError('Uygulama adı en az 2 karakter olmalıdır.');
                  return;
                }
                setCustomAppError('');
                setAuthorizingAppKey('custom');
                try {
                  const slug =
                    name
                      .toLowerCase()
                      .replace(/[^a-z0-9]+/g, '-')
                      .replace(/^-|-$/g, '') || 'custom-app';
                  const res = await apiFetch<{ app: NonNullable<typeof connectedAppsData>['authorizedApps'][number] }>(
                    '/users/me/connected-apps',
                    {
                      method: 'POST',
                      body: JSON.stringify({
                        appKey: `custom-${slug}-${Date.now().toString(36)}`,
                        appName: name,
                        appType: 'oauth_app',
                        description:
                          customAppDesc.trim() || 'Kullanıcı tarafından yetkilendirilen harici OAuth/API uygulaması.',
                        scopes: ['Temel Profil Okuma', 'Kullanıcı Adı & Avatar'],
                      }),
                    }
                  );
                  setConnectedAppsData((prev) =>
                    prev ? { ...prev, authorizedApps: [res.app, ...prev.authorizedApps] } : prev
                  );
                  scheduleWorkspaceBackup(350);
                  setCustomAppName('');
                  setCustomAppDesc('');
                  setShowCustomAppForm(false);
                  showToast(`${res.app.appName} yetkilendirildi.`, 'success');
                } catch (err) {
                  setCustomAppError(err instanceof ApiError ? err.message : 'Uygulama eklenemedi.');
                } finally {
                  setAuthorizingAppKey(null);
                }
              };

              return (
                <div className="space-y-6 max-w-2xl">
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">
                        Bağlı Uygulamalar &amp; Yetkiler
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-[#A1A1B5] mt-0.5">
                        ORBIT hesabına erişim yetkisi verdiğin uygulamaları, OAuth kimlik bağlantılarını ve webhook/bot
                        yetkilerini yönet.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={connectedAppsLoading}
                      onClick={() => void refreshConnectedApps()}
                      className="h-8 px-3 rounded-xl border border-slate-200 dark:border-[#29293D] hover:bg-slate-100 dark:hover:bg-[#222238] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${connectedAppsLoading ? 'animate-spin' : ''}`} />
                      Yenile
                    </button>
                  </div>

                  {connectedAppsLoading && !connectedAppsData ? (
                    <div className="p-6 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#10111B] text-center text-xs text-slate-500 dark:text-[#A1A1B5]">
                      Bağlı uygulamalar yükleniyor...
                    </div>
                  ) : (
                    <>
                      {/* Kimlik Sağlayıcısı (Google OAuth) */}
                      <div className="space-y-2.5">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5]">
                          Kimlik &amp; Giriş Sağlayıcıları
                        </p>
                        <div className="p-4 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]/70 flex items-start justify-between gap-3 flex-wrap">
                          <div className="flex items-start gap-3 min-w-0">
                            <div className="w-10 h-10 rounded-xl bg-[#7C3AED]/12 text-[#A855F7] flex items-center justify-center shrink-0">
                              <Globe className="w-5 h-5" />
                            </div>
                            <div className="min-w-0 space-y-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <p className="text-sm font-semibold text-slate-900 dark:text-[#F8FAFC]">Google Hesabı</p>
                                <span
                                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                    connectedAppsData?.googleAuth.connected
                                      ? 'bg-[#22C55E]/15 text-[#22C55E]'
                                      : 'bg-slate-100 dark:bg-[#222238] text-slate-500 dark:text-[#A1A1B5]'
                                  }`}
                                >
                                  {connectedAppsData?.googleAuth.connected ? 'Bağlı' : 'Bağlı Değil'}
                                </span>
                              </div>
                              <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
                                {connectedAppsData?.googleAuth.connected
                                  ? `${connectedAppsData.googleAuth.email} ile tek tıkla Google oturum açma aktif.`
                                  : 'Hesabın şu anda yalnızca e-posta ve şifre kimlik doğrulaması kullanıyor.'}
                              </p>
                              {connectedAppsData?.googleAuth.connected && (
                                <div className="flex flex-wrap gap-1.5 pt-1">
                                  {['Kimlik Doğrulama', 'E-posta Adresi', 'Temel Profil'].map((scope) => (
                                    <span
                                      key={scope}
                                      className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-[#10111B] border border-slate-200 dark:border-[#29293D] text-[10px] text-slate-600 dark:text-[#A1A1B5]"
                                    >
                                      {scope}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>

                          {connectedAppsData?.googleAuth.connected && (
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await apiFetch('/users/me/connected-apps/google', { method: 'DELETE' });
                                  setConnectedAppsData((prev) =>
                                    prev ? { ...prev, googleAuth: { ...prev.googleAuth, connected: false } } : prev
                                  );
                                  scheduleWorkspaceBackup(350);
                                  showToast('Google hesap bağlantısı kaldırıldı.', 'info');
                                } catch (err) {
                                  showToast(
                                    err instanceof ApiError ? err.message : 'Google bağlantısı kaldırılamadı.',
                                    'error'
                                  );
                                }
                              }}
                              className="h-8 px-3 rounded-lg border border-[#EF4444]/40 text-[#EF4444] hover:bg-[#EF4444]/10 text-xs font-semibold shrink-0 transition-colors"
                            >
                              Bağlantıyı Kaldır
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Yetkili Uygulamalar */}
                      <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-[#29293D]">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5]">
                            Yetkilendirilmiş Uygulamalar ({authorizedList.length})
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setCustomAppError('');
                              setShowCustomAppForm((v) => !v);
                            }}
                            className="h-8 px-3 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Uygulama Yetkilendir
                          </button>
                        </div>

                        {showCustomAppForm && (
                          <form
                            noValidate
                            onSubmit={handleAuthorizeCustomApp}
                            className="p-4 rounded-2xl border border-[#A855F7]/40 bg-slate-50 dark:bg-[#10111B] space-y-3"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-xs font-bold text-slate-900 dark:text-[#F8FAFC]">
                                Harici Uygulama / İstemci Yetkilendir
                              </p>
                              <button
                                type="button"
                                onClick={() => setShowCustomAppForm(false)}
                                className="text-xs text-slate-500 hover:text-slate-900 dark:text-[#A1A1B5] dark:hover:text-white"
                              >
                                İptal
                              </button>
                            </div>
                            <div className="space-y-2">
                              <input
                                type="text"
                                value={customAppName}
                                onChange={(e) => {
                                  setCustomAppName(e.target.value);
                                  if (customAppError) setCustomAppError('');
                                }}
                                placeholder="Uygulama adı (ör. Stream Deck ORBIT)"
                                className="w-full h-9 px-3 rounded-xl bg-white dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] text-xs outline-none focus:border-[#A855F7]"
                              />
                              <input
                                type="text"
                                value={customAppDesc}
                                onChange={(e) => setCustomAppDesc(e.target.value)}
                                placeholder="Kısa açıklama veya kullanım amacı (isteğe bağlı)"
                                className="w-full h-9 px-3 rounded-xl bg-white dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] text-xs outline-none focus:border-[#A855F7]"
                              />
                              {customAppError && (
                                <p role="alert" className="text-xs text-[#EF4444]">
                                  {customAppError}
                                </p>
                              )}
                            </div>
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <span className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">
                                Verilen izinler: Temel Profil Okuma · Kullanıcı Adı &amp; Avatar
                              </span>
                              <button
                                type="submit"
                                disabled={authorizingAppKey === 'custom'}
                                className="h-8 px-3.5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-xs font-semibold"
                              >
                                {authorizingAppKey === 'custom' ? 'Kaydediliyor...' : 'Yetki Ver'}
                              </button>
                            </div>
                          </form>
                        )}

                        {authorizedList.length === 0 ? (
                          <div className="p-4 rounded-xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#10111B] text-xs text-slate-500 dark:text-[#A1A1B5]">
                            Şu anda hesabına özel yetki verilmiş bir harici uygulama bulunmuyor.
                          </div>
                        ) : (
                          <div className="space-y-2.5">
                            {authorizedList.map((app) => (
                              <div
                                key={app.id}
                                className="p-4 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]/70 flex items-start justify-between gap-3 flex-wrap"
                              >
                                <div className="flex items-start gap-3 min-w-0 flex-1">
                                  <div className="w-10 h-10 rounded-xl bg-[#7C3AED]/15 text-[#A855F7] flex items-center justify-center shrink-0">
                                    <Plug className="w-5 h-5" />
                                  </div>
                                  <div className="min-w-0 space-y-1">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <p className="text-sm font-semibold text-slate-900 dark:text-[#F8FAFC] truncate">
                                        {app.appName}
                                      </p>
                                      <span className="px-2 py-0.5 rounded-md bg-[#7C3AED]/12 text-[#C084FC] text-[10px] font-semibold">
                                        {app.appType === 'orbit_integration'
                                          ? 'ORBIT Entegrasyonu'
                                          : app.appType === 'api_client'
                                          ? 'API İstemcisi'
                                          : 'OAuth Uygulaması'}
                                      </span>
                                    </div>
                                    {app.description && (
                                      <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">{app.description}</p>
                                    )}
                                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                                      {app.scopes.map((scope) => (
                                        <span
                                          key={scope}
                                          className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-[#10111B] border border-slate-200 dark:border-[#29293D] text-[10px] text-slate-600 dark:text-[#A1A1B5]"
                                        >
                                          {scope}
                                        </span>
                                      ))}
                                    </div>
                                    <p className="text-[11px] font-mono text-slate-500 dark:text-[#A1A1B5] tabular-nums pt-0.5">
                                      Yetki tarihi: {formatSessionDate(app.authorizedAt)}
                                    </p>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await apiFetch(`/users/me/connected-apps/${app.id}`, { method: 'DELETE' });
                                      setConnectedAppsData((prev) =>
                                        prev
                                          ? {
                                              ...prev,
                                              authorizedApps: prev.authorizedApps.filter((x) => x.id !== app.id),
                                            }
                                          : prev
                                      );
                                      scheduleWorkspaceBackup(350);
                                      showToast(`${app.appName} yetkisi kaldırıldı.`, 'info');
                                    } catch (err) {
                                      showToast(
                                        err instanceof ApiError ? err.message : 'Uygulama yetkisi kaldırılamadı.',
                                        'error'
                                      );
                                    }
                                  }}
                                  className="h-8 px-3 rounded-lg border border-[#EF4444]/40 text-[#EF4444] hover:bg-[#EF4444]/10 text-xs font-semibold shrink-0 transition-colors"
                                >
                                  Yetkiyi Kaldır
                                </button>
                              </div>
                            ))}
                          </div>
                        )}

                        {availableCatalog.length > 0 && (
                          <div className="space-y-2 pt-1">
                            <p className="text-[11px] font-semibold text-slate-500 dark:text-[#A1A1B5]">
                              Önerilen ORBIT Ekosistem Entegrasyonları
                            </p>
                            <div className="grid grid-cols-1 gap-2">
                              {availableCatalog.map((item) => (
                                <div
                                  key={item.appKey}
                                  className="p-3 rounded-xl border border-slate-200 dark:border-[#29293D] bg-slate-50/70 dark:bg-[#10111B] flex items-center justify-between gap-3 flex-wrap"
                                >
                                  <div className="min-w-0 flex-1">
                                    <p className="text-xs font-semibold text-slate-900 dark:text-[#F8FAFC]">
                                      {item.appName}
                                    </p>
                                    <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5] mt-0.5">
                                      {item.description}
                                    </p>
                                  </div>
                                  <button
                                    type="button"
                                    disabled={authorizingAppKey === item.appKey}
                                    onClick={() => void handleAuthorizeCatalogApp(item)}
                                    className="h-8 px-3 rounded-lg border border-[#A855F7]/40 text-[#7C3AED] dark:text-[#C084FC] hover:bg-[#7C3AED]/10 text-xs font-semibold shrink-0 transition-colors"
                                  >
                                    {authorizingAppKey === item.appKey ? 'Bağlanıyor...' : 'Bağla'}
                                  </button>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Sunucularındaki Bot & Webhook Entegrasyonları */}
                      <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-[#29293D]">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5]">
                          Sunucularındaki Bot &amp; Webhook Yetkileri
                        </p>

                        {(connectedAppsData?.serverBots.length || 0) === 0 &&
                        (connectedAppsData?.webhooks.length || 0) === 0 ? (
                          <div className="p-4 rounded-xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#10111B] text-xs text-slate-500 dark:text-[#A1A1B5]">
                            Sahibi olduğun sunucularda aktif bot veya senin oluşturduğun bir webhook bulunmuyor.
                          </div>
                        ) : (
                          <div className="space-y-2">
                            {(connectedAppsData?.serverBots || []).map((b) => (
                              <div
                                key={`${b.serverId}-${b.botId}`}
                                className="p-3 rounded-xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]/60 flex items-center justify-between gap-3"
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <div className="w-9 h-9 rounded-xl bg-indigo-500/15 text-indigo-400 flex items-center justify-center shrink-0">
                                    <Bot className="w-4 h-4" />
                                  </div>
                                  <div className="min-w-0">
                                    <p className="text-xs font-semibold text-slate-900 dark:text-[#F8FAFC] flex items-center gap-1.5 flex-wrap">
                                      <span>{b.botName}</span>
                                      {b.isVerified && (
                                        <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-400 text-[10px] font-bold">
                                          Onaylı Bot
                                        </span>
                                      )}
                                    </p>
                                    <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5] truncate">
                                      Sunucu: {b.serverName} · Ön ek: <span className="font-mono">{b.prefix}</span>
                                    </p>
                                  </div>
                                </div>
                                <span className="text-[10px] font-semibold text-[#22C55E] shrink-0">Aktif</span>
                              </div>
                            ))}

                            {(connectedAppsData?.webhooks || []).map((w) => (
                              <div
                                key={w.id}
                                className="p-3 rounded-xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]/60 flex items-center justify-between gap-3"
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <div className="w-9 h-9 rounded-xl bg-cyan-500/15 text-cyan-400 flex items-center justify-center shrink-0">
                                    <Webhook className="w-4 h-4" />
                                  </div>
                                  <div className="min-w-0">
                                    <p className="text-xs font-semibold text-slate-900 dark:text-[#F8FAFC] truncate">
                                      {w.name}
                                    </p>
                                    <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5] truncate">
                                      {w.serverName} · #{w.channelName}
                                    </p>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await apiFetch(`/users/me/connected-apps/webhooks/${w.id}`, { method: 'DELETE' });
                                      setConnectedAppsData((prev) =>
                                        prev
                                          ? { ...prev, webhooks: prev.webhooks.filter((x) => x.id !== w.id) }
                                          : prev
                                      );
                                      showToast('Webhook yetkisi iptal edildi.', 'info');
                                    } catch (err) {
                                      showToast(
                                        err instanceof ApiError ? err.message : 'Webhook kaldırılamadı.',
                                        'error'
                                      );
                                    }
                                  }}
                                  className="h-8 px-3 rounded-lg border border-slate-200 dark:border-[#29293D] text-xs font-semibold text-[#EF4444] hover:bg-[#EF4444]/10 shrink-0 transition-colors"
                                >
                                  İptal Et
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              );
            })()}

            {tab === 'nova' && (() => {
              const status = billingOverview?.status;
              const isNovaActive = Boolean(status?.isNitro || profile.nitroTier === 'nitro');
              return (
                <div className="space-y-5 max-w-2xl">
                  <div className="rounded-2xl border border-[#A855F7]/35 bg-gradient-to-br from-[#7C3AED]/14 via-fuchsia-500/8 to-transparent p-5 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-11 h-11 rounded-2xl bg-[#7C3AED]/20 border border-[#A855F7]/30 flex items-center justify-center shrink-0">
                          <Crown className="w-5 h-5 text-[#C084FC]" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h4 className="text-base font-bold font-display text-slate-900 dark:text-[#F8FAFC]">
                              Orbit Nova Üyeliği
                            </h4>
                            {isNovaActive && <NitroBadge />}
                          </div>
                          <p className="text-xs text-slate-600 dark:text-[#A1A1B5] mt-0.5">
                            {isNovaActive
                              ? status?.trialActive
                                ? 'Ücretsiz Orbit Nova deneme üyeliğiniz aktif.'
                                : 'Orbit Nova ayrıcalıklarınız hesabınızda aktif.'
                              : '50 MB yükleme, özel çerçeveler, canlı efektler ve 1080p 60 FPS yayın avantajları.'}
                          </p>
                        </div>
                      </div>
                      {onOpenNitro && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenNitro();
                          }}
                          className="h-9 px-3.5 rounded-xl border border-[#A855F7]/40 bg-white/80 dark:bg-[#151522] hover:bg-[#7C3AED]/15 text-xs font-semibold text-[#7C3AED] dark:text-[#C084FC] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          Önizleme Stüdyosu
                        </button>
                      )}
                    </div>

                    {billingLoading && !billingOverview ? (
                      <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">Abonelik durumu yükleniyor...</p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div className="p-3 rounded-xl border border-slate-200/80 dark:border-[#29293D] bg-white/80 dark:bg-[#10111B]/80">
                          <p className="text-[11px] font-medium text-slate-500 dark:text-[#A1A1B5]">Mevcut Plan</p>
                          <p className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC] mt-0.5">
                            {isNovaActive ? 'Orbit Nova' : 'Standart (Ücretsiz)'}
                          </p>
                        </div>
                        <div className="p-3 rounded-xl border border-slate-200/80 dark:border-[#29293D] bg-white/80 dark:bg-[#10111B]/80">
                          <p className="text-[11px] font-medium text-slate-500 dark:text-[#A1A1B5]">Dosya Yükleme Limiti</p>
                          <p className="text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-[#F8FAFC] mt-0.5">
                            {status?.maxUploadMb || (isNovaActive ? 50 : 10)} MB
                          </p>
                        </div>
                        <div className="p-3 rounded-xl border border-slate-200/80 dark:border-[#29293D] bg-white/80 dark:bg-[#10111B]/80">
                          <p className="text-[11px] font-medium text-slate-500 dark:text-[#A1A1B5]">Yenileme / Bitiş</p>
                          <p className="text-sm font-bold tabular-nums text-slate-900 dark:text-[#F8FAFC] mt-0.5">
                            {status?.nitroExpiresAt
                              ? formatSessionDate(status.nitroExpiresAt)
                              : profile.isFounder
                              ? 'Süresiz (Kurucu)'
                              : 'Yok'}
                          </p>
                        </div>
                      </div>
                    )}

                    {billingNotice && (
                      <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs text-amber-700 dark:text-amber-300">
                        {billingNotice}
                      </div>
                    )}

                    {!isNovaActive && status?.trialAvailable && (
                      <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 flex flex-wrap items-center justify-between gap-3">
                        <div className="space-y-0.5">
                          <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                            {status.trialDays || 30} Günlük Ücretsiz Orbit Nova Denemesi Hazır
                          </p>
                          <p className="text-[11px] text-slate-600 dark:text-[#A1A1B5]">
                            Kişi başına bir kez tanımlanır; kart bilgisi gerekmeden tüm Nova özelliklerini hemen açar.
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={billingBusy}
                          onClick={async () => {
                            setBillingBusy(true);
                            setBillingNotice(null);
                            try {
                              const res = await apiFetch<{ trialDays: number; profile: UserProfile }>('/nitro/trial', {
                                method: 'POST',
                              });
                              if (res.profile) updateProfileState(res.profile);
                              await reloadBillingOverview();
                              showToast(`${res.trialDays} günlük Orbit Nova denemeniz başlatıldı!`, 'success');
                            } catch (err) {
                              const msg = err instanceof ApiError ? err.message : 'Deneme başlatılamadı.';
                              setBillingNotice(msg);
                              showToast(msg, 'error');
                            } finally {
                              setBillingBusy(false);
                            }
                          }}
                          className="h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
                        >
                          {billingBusy ? 'Başlatılıyor...' : 'Ücretsiz Denemeyi Başlat'}
                        </button>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {[
                        {
                          id: 'monthly' as const,
                          title: 'Aylık Plan',
                          price: status?.monthlyPriceLabel || '₺99,90 / ay',
                          note: 'İstediğin zaman iptal et',
                        },
                        {
                          id: 'yearly' as const,
                          title: 'Yıllık Plan',
                          price: status?.yearlyPriceLabel || '₺999,90 / yıl',
                          note: '2 ay avantajlı yıllık faturalandırma',
                        },
                      ].map((plan) => {
                        const selected = selectedNovaPlan === plan.id;
                        return (
                          <button
                            key={plan.id}
                            type="button"
                            onClick={() => setSelectedNovaPlan(plan.id)}
                            className={`p-3.5 rounded-xl border text-left transition-colors ${
                              selected
                                ? 'border-[#A855F7] bg-[#7C3AED]/15 text-slate-900 dark:text-[#F8FAFC]'
                                : 'border-slate-200 dark:border-[#29293D] bg-white/70 dark:bg-[#10111B]/70 text-slate-600 dark:text-[#A1A1B5] hover:border-slate-300 dark:hover:border-[#3A3A55]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold">{plan.title}</span>
                              <span className="text-sm font-bold font-mono tabular-nums text-[#7C3AED] dark:text-[#C084FC]">
                                {plan.price}
                              </span>
                            </div>
                            <p className="text-[11px] opacity-80 mt-1">{plan.note}</p>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={billingBusy}
                          onClick={async () => {
                            setBillingBusy(true);
                            setBillingNotice(null);
                            try {
                              const res = await apiFetch<{ url: string }>('/nitro/checkout', {
                                method: 'POST',
                                body: JSON.stringify({ plan: selectedNovaPlan }),
                              });
                              if (res.url) {
                                window.location.href = res.url;
                                return;
                              }
                            } catch (err) {
                              const msg = err instanceof ApiError ? err.message : 'Ödeme oturumu başlatılamadı.';
                              setBillingNotice(msg);
                              showToast(msg, 'error');
                            } finally {
                              setBillingBusy(false);
                            }
                          }}
                          className="h-9 px-4 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          {isNovaActive ? 'Ücretli Plana Geç / Uzat' : 'Orbit Nova Satın Al'}
                        </button>
                        {isNovaActive && !profile.isFounder && (
                          <button
                            type="button"
                            disabled={billingBusy}
                            onClick={async () => {
                              setBillingBusy(true);
                              try {
                                const res = await apiFetch<{ profile: UserProfile }>('/nitro/cancel', { method: 'POST' });
                                if (res.profile) updateProfileState(res.profile);
                                await reloadBillingOverview();
                                showToast('Orbit Nova aboneliği sonlandırıldı.', 'info');
                              } catch (err) {
                                showToast(err instanceof ApiError ? err.message : 'Abonelik iptal edilemedi.', 'error');
                              } finally {
                                setBillingBusy(false);
                              }
                            }}
                            className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-[#29293D] hover:bg-[#EF4444]/10 text-xs font-semibold text-[#EF4444] whitespace-nowrap transition-colors"
                          >
                            Aboneliği İptal Et
                          </button>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => selectCategoryTab('serverBoosts')}
                        className="text-xs font-semibold text-[#7C3AED] dark:text-[#C084FC] hover:underline whitespace-nowrap"
                      >
                        Sunucu Takviyelerini Yönet →
                      </button>
                    </div>
                  </div>

                  {/* Nova Ayrıcalıkları Özeti */}
                  <div className="space-y-2.5">
                    <h4 className="text-xs font-semibold text-slate-600 dark:text-[#C4C4D8]">
                      Orbit Nova ile Açılan Özellikler
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {[
                        {
                          title: '50 MB Dosya & Medya Yükleme',
                          desc: 'Standart 10 MB sınırı yerine yüksek boyutlu video ve arşiv paylaşımı.',
                        },
                        {
                          title: '1080p 60 FPS HD Ekran Yayını',
                          desc: 'Ses odalarında yüksek kare hızlı yayın ve sistem sesi aktarımı.',
                        },
                        {
                          title: 'Hareketli Çerçeve, Efekt & Baloncuk',
                          desc: 'Nova Tekilliği çerçeveleri, Yıldız Yağmuru efektleri ve özel sohbet baloncukları.',
                        },
                        {
                          title: 'Tüm Sunucu Emojileri & Yörünge Koruyucusu',
                          desc: 'Katıldığın tüm sunuculardaki özel emojileri kullan ve sevdiğin sunuculara takviye ver.',
                        },
                      ].map((perk) => (
                        <div
                          key={perk.title}
                          className="p-3.5 rounded-xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]/70 space-y-1"
                        >
                          <p className="text-xs font-semibold text-slate-900 dark:text-[#F8FAFC] flex items-center gap-1.5">
                            <Zap className="w-3.5 h-3.5 text-[#A855F7] shrink-0" />
                            <span>{perk.title}</span>
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5] leading-relaxed">{perk.desc}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })()}

            {tab === 'serverBoosts' && (() => {
              const status = billingOverview?.status;
              const isNovaActive = Boolean(status?.isNitro || profile.nitroTier === 'nitro');
              const joinedServers = billingOverview?.joinedServers || [];
              const boostedCount = joinedServers.filter((s) => s.myBoosted).length;
              return (
                <div className="space-y-5 max-w-2xl">
                  <div className="p-4 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#10111B] flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <h4 className="text-sm font-bold font-display flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-pink-500" />
                        Yörünge Koruyucusu (Sunucu Takviyesi)
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
                        Orbit Nova üyeliğinle sunuculara takviye vererek özel rol ve seviye avantajlarını açabilirsin.
                      </p>
                    </div>
                    <span className="text-xs font-mono font-semibold text-[#C084FC] tabular-nums shrink-0">
                      Aktif Takviyem: {boostedCount}
                    </span>
                  </div>

                  {!isNovaActive && (
                    <div className="p-4 rounded-xl border border-[#A855F7]/30 bg-[#7C3AED]/10 flex flex-wrap items-center justify-between gap-3">
                      <p className="text-xs text-slate-700 dark:text-[#F8FAFC]">
                        Sunuculara Yörünge Koruyucusu desteği vermek için aktif bir Orbit Nova üyeliği gereklidir.
                      </p>
                      <button
                        type="button"
                        onClick={() => selectCategoryTab('nova')}
                        className="h-8 px-3.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
                      >
                        Orbit Nova&apos;ya Bak
                      </button>
                    </div>
                  )}

                  {billingLoading && !billingOverview ? (
                    <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">Sunucular yükleniyor...</p>
                  ) : joinedServers.length === 0 ? (
                    <div className="p-5 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#10111B] text-center text-xs text-slate-500 dark:text-[#A1A1B5]">
                      Henüz üyesi olduğun bir sunucu bulunmuyor.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {joinedServers.map((srv) => (
                        <div
                          key={srv.id}
                          className="p-3.5 rounded-xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]/70 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            {srv.iconUrl ? (
                              <img
                                src={resolveMediaUrl(srv.iconUrl) || srv.iconUrl}
                                alt={srv.name}
                                className="w-10 h-10 rounded-xl object-cover shrink-0"
                              />
                            ) : (
                              <div className="w-10 h-10 rounded-xl bg-[#7C3AED]/20 text-[#C084FC] font-bold flex items-center justify-center shrink-0">
                                {srv.name[0]?.toUpperCase() || 'S'}
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-slate-900 dark:text-[#F8FAFC] truncate">
                                {srv.name}
                              </p>
                              <p className="text-xs font-mono text-slate-500 dark:text-[#A1A1B5] tabular-nums">
                                {srv.boostCount} Yörünge Koruyucusu
                                {srv.myBoosted ? ' · Senin Takviyen Aktif' : ''}
                              </p>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={boostingServerId === srv.id || (!srv.myBoosted && !isNovaActive)}
                            onClick={async () => {
                              setBoostingServerId(srv.id);
                              try {
                                await apiFetch(`/nitro/boost/${srv.id}`, {
                                  method: srv.myBoosted ? 'DELETE' : 'POST',
                                });
                                await reloadBillingOverview();
                                showToast(
                                  srv.myBoosted
                                    ? `${srv.name} için takviyen geri çekildi.`
                                    : `${srv.name} sunucusuna Yörünge Koruyucusu takviyesi verildi!`,
                                  srv.myBoosted ? 'info' : 'success'
                                );
                              } catch (err) {
                                showToast(
                                  err instanceof ApiError ? err.message : 'Takviye işlemi başarısız.',
                                  'error'
                                );
                              } finally {
                                setBoostingServerId(null);
                              }
                            }}
                            className={`h-9 px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors disabled:opacity-50 ${
                              srv.myBoosted
                                ? 'border border-slate-200 dark:border-[#29293D] text-rose-500 hover:bg-rose-500/10'
                                : 'bg-[#7C3AED] hover:bg-[#6D28D9] text-white'
                            }`}
                          >
                            {boostingServerId === srv.id
                              ? 'İşleniyor...'
                              : srv.myBoosted
                              ? 'Takviyeyi Geri Çek'
                              : 'Takviye Ver'}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}

            {tab === 'billing' && (() => {
              const status = billingOverview?.status;
              const events = billingOverview?.paymentEvents || [];
              const trialClaim = billingOverview?.trialClaim;
              const eventTypeLabel = (type: string) => {
                if (type === 'trial_started') return 'Ücretsiz Orbit Nova Denemesi';
                if (type === 'subscription_activated') return 'Orbit Nova Abonelik Ödemesi';
                if (type === 'subscription_cancelled') return 'Abonelik İptali';
                return type;
              };
              const formatCurrency = (kurus: number, currency: string) => {
                if (!kurus) return 'Ücretsiz';
                const amt = (kurus / 100).toFixed(2).replace('.', ',');
                return currency.toLowerCase() === 'try' ? `₺${amt}` : `${amt} ${currency.toUpperCase()}`;
              };
              return (
                <div className="space-y-5 max-w-2xl">
                  <div className="rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#10111B] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-bold font-display flex items-center gap-2">
                          <CreditCard className="w-4 h-4 text-emerald-500" />
                          Aktif Abonelik &amp; Faturalandırma Özeti
                        </h4>
                        <p className="text-xs text-slate-500 dark:text-[#A1A1B5] mt-0.5">
                          Stripe ödeme oturumların, deneme dönemi kayıtların ve abonelik geçmişin burada listelenir.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => selectCategoryTab('nova')}
                        className="h-8 px-3 rounded-lg border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A] text-xs font-semibold hover:bg-slate-100 dark:hover:bg-[#222238] whitespace-nowrap shrink-0 transition-colors"
                      >
                        Planı Yönet
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                      <div className="p-3 rounded-xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]/70">
                        <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">Abonelik Durumu</p>
                        <p className="font-semibold text-slate-900 dark:text-[#F8FAFC] mt-0.5">
                          {status?.isNitro
                            ? status.hasActiveStripeSubscription
                              ? 'Aktif (Stripe)'
                              : status.trialActive
                              ? 'Deneme Aktif'
                              : 'Aktif Üyelik'
                            : 'Aktif Plan Yok'}
                        </p>
                      </div>
                      <div className="p-3 rounded-xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]/70">
                        <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">Ödeme Altyapısı</p>
                        <p className="font-semibold text-slate-900 dark:text-[#F8FAFC] mt-0.5">
                          {status?.priceConfigured
                            ? 'Stripe Checkout Hazır'
                            : status?.stripeConfigured
                            ? 'Fiyat ID Bekleniyor'
                            : 'Yönetici Yapılandırması Bekleniyor'}
                        </p>
                      </div>
                      <div className="p-3 rounded-xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]/70">
                        <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">Ücretsiz Deneme Hakkı</p>
                        <p className="font-semibold text-slate-900 dark:text-[#F8FAFC] mt-0.5">
                          {trialClaim
                            ? trialClaim.cancelledAt
                              ? 'Kullanıldı (İptal Edildi)'
                              : 'Kullanıldı'
                            : status?.trialEnabled
                            ? 'Kullanılabilir'
                            : 'Kapalı'}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <h4 className="text-xs font-semibold text-slate-600 dark:text-[#C4C4D8]">
                      İşlem &amp; Ödeme Geçmişi ({events.length})
                    </h4>
                    {billingLoading && !billingOverview ? (
                      <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">İşlem geçmişi yükleniyor...</p>
                    ) : events.length === 0 ? (
                      <div className="p-5 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#10111B] text-center text-xs text-slate-500 dark:text-[#A1A1B5]">
                        Henüz kayıtlı bir fatura, ödeme veya deneme hareketi bulunmuyor.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {events.map((ev) => (
                          <div
                            key={ev.id}
                            className="p-3.5 rounded-xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]/70 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-slate-900 dark:text-[#F8FAFC] truncate">
                                {eventTypeLabel(ev.eventType)}
                              </p>
                              <p className="text-[11px] font-mono text-slate-500 dark:text-[#A1A1B5] tabular-nums mt-0.5">
                                {formatSessionDate(ev.createdAt)} · {ev.provider}
                              </p>
                            </div>
                            <div className="text-right shrink-0">
                              <p className="text-xs font-bold font-mono tabular-nums text-slate-900 dark:text-[#F8FAFC]">
                                {formatCurrency(ev.amountKurus, ev.currency)}
                              </p>
                              <p
                                className={`text-[11px] font-semibold ${
                                  ev.status === 'paid' || ev.status === 'active'
                                    ? 'text-emerald-500'
                                    : ev.status === 'cancelled'
                                    ? 'text-rose-400'
                                    : 'text-slate-400'
                                }`}
                              >
                                {ev.status === 'paid'
                                  ? 'Ödendi'
                                  : ev.status === 'active'
                                  ? 'Aktif'
                                  : ev.status === 'cancelled'
                                  ? 'İptal'
                                  : ev.status}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}

            {tab === 'notifications' && (
              <div className="space-y-3 max-w-lg">
                <label className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]/70 cursor-pointer">
                  <div>
                    <p className="text-sm font-medium">Uygulama İçi Bildirimler</p>
                    <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
                      Bahsetmeler, yanıtlar ve özel mesajlar için bildirim kutusu.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.inAppNotifications}
                    onChange={(e) => void patchSettings({ inAppNotifications: e.target.checked })}
                  />
                </label>

                <label className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]/70 cursor-pointer">
                  <div>
                    <p className="text-sm font-medium">Bildirim Sesleri</p>
                    <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">Yeni bildirimlerde sesli uyarı çal.</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.soundEnabled}
                    onChange={(e) => void patchSettings({ soundEnabled: e.target.checked })}
                  />
                </label>

                <label className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]/70 cursor-pointer">
                  <div>
                    <p className="text-sm font-medium">Rahatsız Etmeyin Modu</p>
                    <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">Tüm bildirimleri geçici olarak susturur.</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.dndMode}
                    onChange={(e) => void patchSettings({ dndMode: e.target.checked })}
                  />
                </label>

                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]/70 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium">Tarayıcı Push Bildirimleri</p>
                    <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
                      {!pushSupported
                        ? 'Tarayıcınız Web Push desteklemiyor.'
                        : !pushVapidConfigured
                        ? 'VAPID anahtarları yapılandırılmadı (uygulama içi bildirimler aktiftir).'
                        : 'Arka plan bildirimleri etkinleştirilebilir.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleEnablePush()}
                    className="h-9 px-3 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold shrink-0 transition-colors"
                  >
                    İzin İste
                  </button>
                </div>
              </div>
            )}

            {tab === 'contentSocial' && (
              <div className="space-y-6 max-w-xl">
                {/* Sosyal İzinler & İletişim */}
                <div className="space-y-3">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5]">
                      Sosyal İzinler &amp; İletişim
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-[#A1A1B5] mt-0.5">
                      Sunucu üyeleriyle ve tanımadığın kullanıcılarla nasıl iletişim kuracağını yönet.
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]/70 space-y-2.5">
                    <div>
                      <p className="text-sm font-medium">Kimler Özel Mesaj Gönderebilir?</p>
                      <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
                        Sana doğrudan mesaj başlatabilecek kişi kapsamını seç.
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {[
                        {
                          id: 'everyone' as const,
                          title: 'Herkes',
                          desc: 'Tüm ORBIT üyeleri',
                        },
                        {
                          id: 'server_members' as const,
                          title: 'Sunucu Üyeleri',
                          desc: 'Ortak sunucudaki kişiler',
                        },
                        {
                          id: 'friends' as const,
                          title: 'Sadece Arkadaşlar',
                          desc: 'Yalnızca arkadaş listen',
                        },
                      ].map((opt) => {
                        const selected = settings.dmPermission === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => void patchSettings({ dmPermission: opt.id })}
                            className={`p-2.5 rounded-xl border text-left transition-colors ${
                              selected
                                ? 'border-[#A855F7] bg-[#7C3AED]/12 text-slate-900 dark:text-[#F8FAFC]'
                                : 'border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#10111B] text-slate-600 dark:text-[#A1A1B5] hover:border-slate-300 dark:hover:border-[#3A3A55]'
                            }`}
                          >
                            <p className="text-xs font-semibold">{opt.title}</p>
                            <p className="text-[11px] opacity-80 mt-0.5">{opt.desc}</p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]/70 cursor-pointer">
                    <div>
                      <p className="text-sm font-medium">Arkadaşlık İsteklerine İzin Ver</p>
                      <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
                        Diğer kullanıcıların kullanıcı adın üzerinden arkadaşlık isteği göndermesine izin verir.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.friendRequestsAllowed}
                      onChange={(e) => void patchSettings({ friendRequestsAllowed: e.target.checked })}
                    />
                  </label>

                  <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]/70 cursor-pointer">
                    <div>
                      <p className="text-sm font-medium">Mesaj İstekleri Koruması</p>
                      <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
                        Arkadaş listen dışındaki kişilerden gelen ilk mesajları ayrı bir onay filtresinden geçirir.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.messageRequestsEnabled !== false}
                      onChange={(e) => void patchSettings({ messageRequestsEnabled: e.target.checked })}
                    />
                  </label>
                </div>

                {/* Hassas Medya & İçerik Filtreleri */}
                <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-[#29293D]">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5]">
                      Medya &amp; İçerik Filtreleri
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-[#A1A1B5] mt-0.5">
                      Sohbetlerdeki görsellerin, bağlantı kartlarının ve hareketli medyanın nasıl görüneceğini belirle.
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]/70 space-y-2.5">
                    <div>
                      <p className="text-sm font-medium">Hassas Medya &amp; Görsel Filtresi</p>
                      <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
                        Paylaşılan görsel ve eklerin sohbet akışındaki görünüm politikası.
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {[
                        {
                          id: 'blur' as const,
                          title: 'Bulanıklaştır',
                          desc: 'Açmadan önce bulanık tut',
                        },
                        {
                          id: 'show' as const,
                          title: 'Doğrudan Göster',
                          desc: 'Filtresiz hemen göster',
                        },
                        {
                          id: 'block' as const,
                          title: 'Yabancılardan Gizle',
                          desc: 'Arkadaş dışı medyayı gizle',
                        },
                      ].map((opt) => {
                        const selected = (settings.sensitiveMediaFilter || 'blur') === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => void patchSettings({ sensitiveMediaFilter: opt.id })}
                            className={`p-2.5 rounded-xl border text-left transition-colors ${
                              selected
                                ? 'border-[#A855F7] bg-[#7C3AED]/12 text-slate-900 dark:text-[#F8FAFC]'
                                : 'border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#10111B] text-slate-600 dark:text-[#A1A1B5] hover:border-slate-300 dark:hover:border-[#3A3A55]'
                            }`}
                          >
                            <p className="text-xs font-semibold">{opt.title}</p>
                            <p className="text-[11px] opacity-80 mt-0.5">{opt.desc}</p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]/70 cursor-pointer">
                    <div>
                      <p className="text-sm font-medium">Bağlantı Önizlemeleri &amp; Gömülü Kartlar</p>
                      <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
                        Sohbette paylaşılan web bağlantılarının başlık ve görsel önizlemelerini gösterir.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.linkPreviewsEnabled !== false}
                      onChange={(e) => void patchSettings({ linkPreviewsEnabled: e.target.checked })}
                    />
                  </label>

                  <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]/70 cursor-pointer">
                    <div>
                      <p className="text-sm font-medium">GIF ve Animasyonları Otomatik Oynat</p>
                      <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
                        Sohbet akışındaki GIF, çıkartma ve hareketli profil efektlerini otomatik oynatır.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.autoplayAnimations !== false}
                      onChange={(e) => void patchSettings({ autoplayAnimations: e.target.checked })}
                    />
                  </label>
                </div>

                {/* Engellenen Hesaplar */}
                <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-[#29293D]">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5]">
                      Engellenen Hesaplar ({blockedUsers.length})
                    </p>
                    <p className="text-xs text-slate-500 dark:text-[#A1A1B5] mt-0.5">
                      Engellediğin kullanıcıların mesajları gizlenir ve sana yeni mesaj gönderemezler.
                    </p>
                  </div>
                  {blockedUsers.length === 0 ? (
                    <div className="p-3.5 rounded-xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#10111B] text-xs text-slate-500 dark:text-[#A1A1B5]">
                      Engellediğin kimse bulunmuyor.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {blockedUsers.map((bu) => (
                        <div
                          key={bu.userId}
                          className="p-2.5 rounded-xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]/70 flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <UserAvatar src={bu.avatarUrl} name={bu.displayName} size="xs" showStatus={false} />
                            <div className="min-w-0">
                              <p className="text-xs font-semibold truncate">{bu.displayName}</p>
                              <p className="text-[11px] font-mono text-slate-500 dark:text-[#A1A1B5] truncate">
                                @{bu.username}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await apiFetch(`/blocks/${bu.userId}`, { method: 'DELETE' });
                                setBlockedUsers((prev) => prev.filter((u) => u.userId !== bu.userId));
                                showToast('Kullanıcının engeli kaldırıldı.', 'info');
                              } catch (err) {
                                showToast(err instanceof ApiError ? err.message : 'Engel kaldırılamadı.', 'error');
                              }
                            }}
                            className="h-8 px-3 rounded-lg border border-slate-200 dark:border-[#29293D] text-xs hover:bg-slate-100 dark:hover:bg-[#222238] shrink-0 transition-colors"
                          >
                            Engeli Kaldır
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {tab === 'privacy' && (
              <div className="space-y-6 max-w-xl">
                {/* Aktivite & Görünürlük Paylaşımı */}
                <div className="space-y-3">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5]">
                      Aktivite &amp; Görünürlük Verileri
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-[#A1A1B5] mt-0.5">
                      ORBIT üzerinde hangi canlı etkinlik ve ziyaret verilerinin paylaşılacağını kontrol et.
                    </p>
                  </div>

                  <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]/70 cursor-pointer">
                    <div>
                      <p className="text-sm font-medium">Çevrimiçi Durumumu Paylaş</p>
                      <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
                        Kapatıldığında arkadaşlarına ve sunucu üyelerine çevrimdışı görünürsün.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.showOnlineStatus}
                      onChange={(e) => void patchSettings({ showOnlineStatus: e.target.checked })}
                    />
                  </label>

                  <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]/70 cursor-pointer">
                    <div>
                      <p className="text-sm font-medium">Dinlediğim Müzik &amp; Ses Etkinliği</p>
                      <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
                        Ses kanallarında çalan Spotify / YouTube parçalarını profil kartında canlı olarak paylaşır.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.activityVisibility !== false}
                      onChange={(e) => void patchSettings({ activityVisibility: e.target.checked })}
                    />
                  </label>

                  <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]/70 cursor-pointer">
                    <div>
                      <p className="text-sm font-medium">Profil Ziyareti Görünürlüğü</p>
                      <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
                        Profil ziyaretlerini karşılıklı olarak kaydet ve profil etkileşimlerinde görünmesine izin ver.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.profileVisitVisibility !== false}
                      onChange={(e) => void patchSettings({ profileVisitVisibility: e.target.checked })}
                    />
                  </label>
                </div>

                {/* Veri Kullanımı & Kişiselleştirme */}
                <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-[#29293D]">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5]">
                      Veri Kullanımı &amp; Kişiselleştirme
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-[#A1A1B5] mt-0.5">
                      ORBIT deneyimini geliştirmek ve önerilerini özelleştirmek için kullanılan verileri yönet.
                    </p>
                  </div>

                  <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]/70 cursor-pointer">
                    <div>
                      <p className="text-sm font-medium">Tanılama &amp; Performans Verileri</p>
                      <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
                        Anonim hata raporları ve performans ölçümleriyle ORBIT kararlılığını artırmamıza yardımcı ol.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.analyticsOptIn !== false}
                      onChange={(e) => void patchSettings({ analyticsOptIn: e.target.checked })}
                    />
                  </label>

                  <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]/70 cursor-pointer">
                    <div>
                      <p className="text-sm font-medium">Kişiselleştirilmiş Deneyim &amp; Öneriler</p>
                      <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
                        Katıldığın sunuculara ve kullanım alışkanlıklarına göre tema, rozet ve topluluk önerilerini uyarla.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.personalizeExperience !== false}
                      onChange={(e) => void patchSettings({ personalizeExperience: e.target.checked })}
                    />
                  </label>
                </div>

                {/* Veri Talebi & Senkronizasyon */}
                <div className="p-4 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50/70 dark:bg-[#10111B] space-y-4">
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div className="space-y-1">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5]">
                        Tüm ORBIT Verilerimi Talep Et (JSON)
                      </h4>
                      <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5] leading-relaxed">
                        Hesap profilin, rozetlerin, seri istatistiklerin, sunucu üyeliklerin ve son mesajların tek bir
                        JSON paketi olarak hazırlanır.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={exportingData}
                      onClick={() => void handleExportAccountData()}
                      className="h-9 px-4 rounded-xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A] hover:bg-slate-100 dark:hover:bg-[#222238] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      {exportingData ? 'Hazırlanıyor...' : 'Veri Paketini İndir'}
                    </button>
                  </div>

                  <div className="pt-3 border-t border-slate-200 dark:border-[#29293D] flex items-center justify-between gap-3 flex-wrap">
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5]">
                        Cihazlar Arası Tercih Senkronizasyonu
                      </h4>
                      <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5] mt-0.5">
                        Tarayıcılar ve cihazlar arasında veri ve gizlilik tercihlerini anlık doğrula.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={syncingSnapshot}
                      onClick={() => void handleSyncSnapshot()}
                      className="h-9 px-4 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${syncingSnapshot ? 'animate-spin' : ''}`} />
                      {syncingSnapshot ? 'Geri Yükleniyor...' : 'Verileri Geri Yükle ve Senkronize Et'}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {tab === 'accessibility' && (
              <div className="space-y-3 max-w-lg">
                <label className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]/70 cursor-pointer">
                  <div>
                    <p className="text-sm font-medium">Hareketi Azalt</p>
                    <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">Geçiş animasyonlarını ve görsel hareketleri en aza indirir.</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.reducedMotion}
                    onChange={(e) => void patchSettings({ reducedMotion: e.target.checked })}
                  />
                </label>

                <label className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]/70 cursor-pointer">
                  <div>
                    <p className="text-sm font-medium">Klavye Erişim İpuçları</p>
                    <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">Odak göstergeleri ve kısayol ipuçlarını vurgular.</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.keyboardNavHints}
                    onChange={(e) => void patchSettings({ keyboardNavHints: e.target.checked })}
                  />
                </label>
              </div>
            )}

            {tab === 'scheduled' && (
              <div className="space-y-6 max-w-2xl">
                <div className="space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5]">
                    Zamanlanmış Mesajlar ({scheduledList.length})
                  </h4>
                  {scheduledList.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-[#A1A1B5] p-4 rounded-xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#10111B] text-center">
                      Henüz zamanlanmış bir mesaj yok. Mesaj yazma alanındaki saat simgesiyle mesaj zamanlayabilirsiniz.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {(scheduledList || []).filter((item): item is ScheduledMessageItem => Boolean(item && item.id)).map((item) => (
                        <div
                          key={item.id}
                          className="p-3 rounded-xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#10111B] flex items-start justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0 space-y-1">
                            <p className="font-semibold flex items-center gap-2">
                              <Clock className="w-3.5 h-3.5 text-[#A855F7] shrink-0" />
                              <span>{item.channelName ? `#${item.channelName}` : 'Özel Sohbet'}</span>
                              <span className="font-mono text-[10px] text-slate-500 dark:text-[#A1A1B5] tabular-nums">
                                · {formatSessionDate(item.sendAt)}
                              </span>
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                  item.status === 'sent'
                                    ? 'bg-[#22C55E]/15 text-[#22C55E]'
                                    : item.status === 'failed'
                                    ? 'bg-[#EF4444]/15 text-[#EF4444]'
                                    : 'bg-[#7C3AED]/15 text-[#C084FC]'
                                }`}
                              >
                                {item.status === 'sent' ? 'Gönderildi' : item.status === 'failed' ? 'Hata' : 'Bekliyor'}
                              </span>
                            </p>
                            <p className="text-slate-600 dark:text-[#F8FAFC] break-words">{item.content}</p>
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await apiFetch(`/scheduled-messages/${item.id}`, { method: 'DELETE' });
                                setScheduledList((prev) => prev.filter((x) => x.id !== item.id));
                                showToast('Zamanlanmış mesaj silindi.', 'info');
                              } catch (err) {
                                showToast(err instanceof ApiError ? err.message : 'Zamanlanmış mesaj silinemedi.', 'error');
                              }
                            }}
                            className="p-1.5 rounded-lg text-[#EF4444] hover:bg-[#EF4444]/15 shrink-0 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-[#29293D]">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5]">
                    Kişisel Hatırlatıcılar ({remindersList.length})
                  </h4>

                  <form noValidate onSubmit={handleAddReminder} className="space-y-1.5">
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="text"
                        value={newRemNote}
                        onChange={(e) => {
                          setNewRemNote(e.target.value);
                          if (reminderError) setReminderError('');
                        }}
                        placeholder="Hatırlatma notu..."
                        aria-invalid={Boolean(reminderError)}
                        className={`flex-1 min-w-[180px] h-9 px-3 rounded-xl bg-slate-100 dark:bg-[#19192A] border text-xs outline-none transition-colors ${
                          reminderError
                            ? 'border-[#EF4444] focus:border-[#EF4444]'
                            : 'border-slate-200 dark:border-[#29293D] focus:border-[#A855F7]'
                        }`}
                      />
                      <select
                        value={newRemMinutes}
                        onChange={(e) => setNewRemMinutes(e.target.value)}
                        className="h-9 px-3 rounded-xl bg-slate-100 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] text-xs outline-none"
                      >
                        <option value="5">5 dk sonra</option>
                        <option value="15">15 dk sonra</option>
                        <option value="60">1 saat sonra</option>
                        <option value="180">3 saat sonra</option>
                      </select>
                      <button
                        type="submit"
                        className="h-9 px-4 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold inline-flex items-center gap-1 transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Ekle
                      </button>
                    </div>
                    {reminderError && (
                      <p role="alert" className="text-xs text-[#EF4444]">
                        {reminderError}
                      </p>
                    )}
                  </form>

                  {remindersList.length > 0 && (
                    <div className="space-y-2">
                      {(remindersList || []).filter((rem): rem is ReminderItem => Boolean(rem && rem.id)).map((rem) => (
                        <div
                          key={rem.id}
                          className="p-3 rounded-xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]/70 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-medium truncate">{rem.note}</p>
                            <p className="text-[11px] font-mono text-slate-500 dark:text-[#A1A1B5] tabular-nums mt-0.5">
                              {formatSessionDate(rem.remindAt)} · {rem.notified ? 'Bildirildi' : 'Bekleniyor'}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await apiFetch(`/reminders/${rem.id}`, { method: 'DELETE' });
                                setRemindersList((prev) => prev.filter((x) => x.id !== rem.id));
                              } catch (err) {
                                showToast(err instanceof ApiError ? err.message : 'Hatırlatıcı silinemedi.', 'error');
                              }
                            }}
                            className="p-1.5 rounded-lg text-[#EF4444] hover:bg-[#EF4444]/15 shrink-0 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {tab === 'install' && (
              <div className="space-y-4 max-w-lg">
                <div className="p-5 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#10111B] space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-[#7C3AED]/20 border border-[#A855F7]/30 flex items-center justify-center text-[#C084FC]">
                      <Smartphone className="w-6 h-6" />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold font-display">ORBIT Mobil & Masaüstü Uygulaması</h4>
                      <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
                        Tarayıcı çubukları olmadan tam ekran, hızlı ve çevrimdışı önbellek destekli deneyim.
                      </p>
                    </div>
                  </div>

                  {pwa.isInstalled ? (
                    <div className="p-3 rounded-xl bg-[#22C55E]/15 border border-[#22C55E]/30 text-xs text-[#22C55E] font-medium flex items-center gap-2">
                      <Check className="w-4 h-4 shrink-0" />
                      ORBIT bu cihazda uygulama (PWA) modunda çalışıyor.
                    </div>
                  ) : pwa.canInstall ? (
                    <button
                      type="button"
                      onClick={() => void pwa.promptInstall()}
                      className="w-full h-10 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                    >
                      <Download className="w-4 h-4" />
                      Cihazıma Uygulama Olarak Kur
                    </button>
                  ) : pwa.isIOS ? (
                    <div className="p-3.5 rounded-xl bg-[#7C3AED]/10 border border-[#A855F7]/25 text-xs space-y-2 text-slate-600 dark:text-[#F8FAFC]">
                      <p className="font-semibold text-[#C084FC]">iPhone / iPad Kurulum Adımları:</p>
                      <ol className="list-decimal pl-4 space-y-1">
                        <li>
                          Safari&apos;de <Share className="w-3.5 h-3.5 inline text-[#A855F7]" /> <strong>Paylaş</strong>{' '}
                          butonuna basın.
                        </li>
                        <li>
                          <strong>&quot;Ana Ekrana Ekle&quot;</strong> seçeneğine dokunun ve onaylayın.
                        </li>
                      </ol>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
                      Tarayıcınızın adres çubuğundaki &quot;Yükle / Uygulama Ekle&quot; simgesinden ORBIT&apos;i
                      kurabilirsiniz.
                    </p>
                  )}
                </div>
              </div>
            )}

            {tab === 'invites' && (
              <div className="space-y-6 max-w-2xl">
                <div className="rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#10111B] p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div>
                      <h4 className="text-sm font-bold font-display flex items-center gap-2">
                        <Gift className="w-4 h-4 text-amber-400" />
                        Kişisel Davet Bağlantın &amp; Ödül Programı
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-[#A1A1B5] mt-0.5">
                        Arkadaşların kişisel bağlantınla kayıt olup hesabını tamamladığında doğrulanmış davet kazanır ve otomatik ödülleri açarsın.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={creatingInvite}
                      onClick={() => void handleCreatePersonalInvite()}
                      className="h-9 px-3.5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {creatingInvite ? 'Oluşturuluyor...' : 'Yeni Davet Kodu'}
                    </button>
                  </div>

                  {inviteLoading && !inviteStats ? (
                    <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">Davet istatistikleri yükleniyor...</p>
                  ) : inviteStats ? (
                    <>
                      <div className="grid grid-cols-3 gap-2.5">
                        <div className="p-3 rounded-xl bg-white dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D]">
                          <p className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5] font-bold">
                            Doğrulanmış
                          </p>
                          <p className="text-xl font-bold font-mono tabular-nums text-emerald-500 mt-0.5">
                            {inviteStats.verifiedReferralCount}
                          </p>
                        </div>
                        <div className="p-3 rounded-xl bg-white dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D]">
                          <p className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5] font-bold">
                            Bekleyen
                          </p>
                          <p className="text-xl font-bold font-mono tabular-nums text-amber-400 mt-0.5">
                            {inviteStats.pendingReferralCount}
                          </p>
                        </div>
                        <div className="p-3 rounded-xl bg-white dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D]">
                          <p className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5] font-bold">
                            Reddedilen
                          </p>
                          <p className="text-xl font-bold font-mono tabular-nums text-rose-400 mt-0.5">
                            {inviteStats.rejectedReferralCount}
                          </p>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <p className="text-xs font-semibold text-slate-500 dark:text-[#A1A1B5]">Aktif Davet Bağlantıların</p>
                        {(inviteStats.personalInvites || []).filter((inv) => Boolean(inv && inv.code)).map((inv) => {
                          const shareUrl = `${window.location.origin}/register?invite=${inv.code}`;
                          return (
                            <div
                              key={inv.code}
                              className="p-3 rounded-xl bg-white dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] flex items-center justify-between gap-2 flex-wrap"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-mono font-bold text-[#C084FC]">{inv.code}</p>
                                <p className="text-[11px] font-mono text-slate-500 dark:text-[#A1A1B5] truncate max-w-sm">
                                  {shareUrl}
                                </p>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="text-[11px] font-mono text-slate-500 dark:text-[#A1A1B5] tabular-nums">
                                  {inv.uses} kullanım
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    void navigator.clipboard?.writeText(shareUrl);
                                    showToast('Kişisel davet bağlantısı kopyalandı.', 'success');
                                  }}
                                  className="h-8 px-3 rounded-lg bg-[#7C3AED]/15 hover:bg-[#7C3AED]/25 text-[#C084FC] text-xs font-semibold inline-flex items-center gap-1"
                                >
                                  <Copy className="w-3 h-3" />
                                  Kopyala
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  ) : null}
                </div>

                {inviteStats && (
                  <div className="space-y-3">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5]">
                      Davet Kampanyaları &amp; Otomatik Ödüller
                    </h4>
                    <div className="space-y-2.5">
                      {(inviteStats.campaigns || []).filter((camp) => Boolean(camp && camp.id)).map((camp) => {
                        const progress = Math.min(100, Math.round((inviteStats.verifiedReferralCount / Math.max(1, camp.requiredInvites)) * 100));
                        return (
                          <div
                            key={camp.id}
                            className="p-4 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]/70 space-y-2.5"
                          >
                            <div className="flex items-start justify-between gap-3 flex-wrap">
                              <div className="space-y-0.5 min-w-0">
                                <p className="text-sm font-bold">{camp.name}</p>
                                <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">{camp.description}</p>
                              </div>
                              {camp.claimed ? (
                                <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-500 text-xs font-semibold inline-flex items-center gap-1 shrink-0">
                                  <Check className="w-3.5 h-3.5" />
                                  Ödül Alındı
                                </span>
                              ) : camp.eligible ? (
                                <button
                                  type="button"
                                  disabled={claimingCampaignId === camp.id}
                                  onClick={() => void handleClaimInviteReward(camp.id)}
                                  className="h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shrink-0"
                                >
                                  {claimingCampaignId === camp.id ? 'Tanımlanıyor...' : 'Ödülü Al'}
                                </button>
                              ) : (
                                <span className="text-xs font-mono text-slate-500 dark:text-[#A1A1B5] tabular-nums shrink-0">
                                  {inviteStats.verifiedReferralCount} / {camp.requiredInvites} davet
                                </span>
                              )}
                            </div>
                            <div className="h-2 rounded-full bg-slate-200 dark:bg-[#10111B] overflow-hidden">
                              <div
                                className="h-full bg-[#7C3AED] transition-all"
                                style={{ width: `${progress}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {(inviteStats.recentReferrals || []).length > 0 && (
                      <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-[#29293D]">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5]">
                          Son Davet Kayıtları
                        </h4>
                        <div className="space-y-1.5">
                          {(inviteStats.recentReferrals || []).filter((ref) => Boolean(ref && ref.id)).map((ref) => (
                            <div
                              key={ref.id}
                              className="p-2.5 rounded-xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#10111B] flex items-center justify-between gap-2 text-xs"
                            >
                              <span className="font-medium truncate">
                                {ref.invitedDisplayName} (@{ref.invitedUsername})
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                                  ref.status === 'verified'
                                    ? 'bg-emerald-500/15 text-emerald-500'
                                    : ref.status === 'rejected'
                                    ? 'bg-rose-500/15 text-rose-400'
                                    : 'bg-amber-500/15 text-amber-400'
                                }`}
                              >
                                {ref.status === 'verified'
                                  ? 'Doğrulandı'
                                  : ref.status === 'rejected'
                                  ? 'Kural İhlali'
                                  : 'Beklemede'}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {tab === 'support' && (
              <div className="space-y-6 max-w-3xl">
                {/* System & Version Info */}
                <div className="rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#10111B] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <p className="text-sm font-bold font-display flex items-center gap-2">
                        <LifeBuoy className="w-4 h-4 text-cyan-400" />
                        ORBIT Yardım &amp; Güncelleme Merkezi
                      </p>
                      <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
                        Yüklü: <strong className="font-mono tabular-nums">v{currentVersion}</strong> · Sunucu:{' '}
                        <strong className="font-mono tabular-nums">v{serverVersion}</strong> · Bağlantı:{' '}
                        <strong>{pwa.isOffline ? 'Çevrimdışı' : 'Çevrimiçi'}</strong>
                        {pwa.isInstalled ? ' · PWA Modu' : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => selectCategoryTab('guide')}
                        className="h-8 px-3 rounded-lg border border-slate-200 dark:border-[#29293D] hover:bg-slate-200/60 dark:hover:bg-[#19192A]"
                      >
                        Kullanım Kılavuzu
                      </button>
                      <button
                        type="button"
                        onClick={() => selectCategoryTab('terms')}
                        className="h-8 px-3 rounded-lg border border-slate-200 dark:border-[#29293D] hover:bg-slate-200/60 dark:hover:bg-[#19192A]"
                      >
                        Kurallar &amp; Şartlar
                      </button>
                      <button
                        type="button"
                        onClick={() => selectCategoryTab('policies')}
                        className="h-8 px-3 rounded-lg border border-slate-200 dark:border-[#29293D] hover:bg-slate-200/60 dark:hover:bg-[#19192A]"
                      >
                        Gizlilik
                      </button>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-200 dark:border-[#29293D] flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-slate-600 dark:text-[#CBD5E1]">
                      {updatePending
                        ? `Yeni güncelleme hazır (v${serverVersion}).`
                        : 'Sürüm notlarını inceleyebilir veya güncellemeleri denetleyebilirsiniz.'}
                    </span>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <button
                        type="button"
                        disabled={checkingUpdate || applyingUpdate}
                        onClick={async () => {
                          const res = await checkForUpdates();
                          if (res.hasUpdate) {
                            showToast(`Yeni güncelleme hazır: v${res.serverVersion}`, 'success');
                          } else {
                            showToast(`ORBIT en güncel sürümde (v${res.serverVersion}).`, 'info');
                          }
                        }}
                        className="h-8 px-3 rounded-lg border border-slate-200 dark:border-[#29293D] hover:bg-slate-200/60 dark:hover:bg-[#19192A] inline-flex items-center gap-1.5 font-semibold disabled:opacity-60"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} />
                        Güncellemeleri Denetle
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          setReleaseModalOpen(true);
                        }}
                        className="h-8 px-3 rounded-lg border border-slate-200 dark:border-[#29293D] hover:bg-slate-200/60 dark:hover:bg-[#19192A] inline-flex items-center gap-1.5 font-semibold"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-[#7C3AED] dark:text-[#C084FC]" />
                        Yenilikler &amp; Değişiklikler
                      </button>
                      <button
                        type="button"
                        disabled={applyingUpdate}
                        onClick={() => void applyUpdate()}
                        className="h-8 px-3.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
                      >
                        <Zap className="w-3.5 h-3.5" />
                        {applyingUpdate
                          ? 'Güncelleniyor...'
                          : updatePending
                          ? 'Şimdi Güncelle'
                          : 'Güncellemeyi Uygula'}
                      </button>
                    </div>
                  </div>
                </div>

                {/* FAQ Quick Search */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5]">
                      Sıkça Sorulan Sorular &amp; Güvenlik Rehberi
                    </h4>
                    <input
                      type="search"
                      value={supportSearch}
                      onChange={(e) => setSupportSearch(e.target.value)}
                      placeholder="Yardım konularında ara..."
                      className="h-8 px-3 rounded-lg bg-slate-100 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] text-xs w-full sm:w-56"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {[
                      {
                        q: 'iPhone / Safari’de sesli yayın veya mikrofon açılmıyor?',
                        a: 'Ekran paylaşımı için HTTPS bağlantısı gerekir. iOS Safari ekran yakalamayı desteklemiyorsa Ses Kanalı Yayın menüsündeki Kamera Yayını veya Görsel Sunum Yayını seçeneklerini kullanabilirsiniz.',
                      },
                      {
                        q: 'Ana Ekrana Ekle (PWA) sonrası oturumum kapanıyor mu?',
                        a: 'ORBIT artık oturum belirtecini güvenli yerel depolamada kalıcı tutar ve uyku modundan dönüşte WebSocket ile mesajları otomatik eşitler.',
                      },
                      {
                        q: 'Hesap güvenliği ve iki adımlı doğrulama (2FA)',
                        a: 'Güvenlik & Oturum sekmesinden 2FA etkinleştirebilir, aktif cihazları görüntüleyip diğer oturumları tek tıkla kapatabilirsiniz.',
                      },
                      {
                        q: 'Orbit Nova ilk ay ücretsiz deneme nasıl çalışır?',
                        a: 'Kart bilgisi gerekmeden hesap/e-posta başına bir kez 30 günlük deneme başlatabilirsiniz; süre dolduğunda otomatik tahsilat yapılmaz.',
                      },
                    ]
                      .filter(
                        (item) =>
                          !supportSearch.trim() ||
                          item.q.toLowerCase().includes(supportSearch.toLowerCase()) ||
                          item.a.toLowerCase().includes(supportSearch.toLowerCase())
                      )
                      .map((item) => (
                        <div
                          key={item.q}
                          className="p-3 rounded-xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]/70 space-y-1"
                        >
                          <p className="text-xs font-bold text-slate-800 dark:text-[#F8FAFC]">{item.q}</p>
                          <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5] leading-relaxed">{item.a}</p>
                        </div>
                      ))}
                  </div>
                </div>

                {/* New Support Ticket Form */}
                <form
                  onSubmit={handleSubmitTicket}
                  className="rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#10111B] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5]">
                      Yeni Destek Talebi / Hata Bildirimi Gönder
                    </h4>
                  </div>

                  <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-700 dark:text-amber-300 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      Güvenliğiniz için destek mesajlarına veya ekran görüntülerine kesinlikle <strong>şifre, oturum anahtarı (token) veya kart bilgisi</strong> eklemeyin.
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <select
                      value={ticketCategory}
                      onChange={(e) => setTicketCategory(e.target.value as SupportTicketCategory)}
                      className="h-9 px-3 rounded-xl bg-white dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] text-xs"
                    >
                      <option value="bug">Hata / Bug Bildirimi</option>
                      <option value="account">Hesap &amp; Giriş Sorunu</option>
                      <option value="payment">Orbit Nova &amp; Ödeme</option>
                      <option value="abuse">Güvenlik / Kötüye Kullanım</option>
                      <option value="feature">Özellik Önerisi</option>
                      <option value="other">Diğer</option>
                    </select>
                    <input
                      type="text"
                      value={ticketSubject}
                      onChange={(e) => setTicketSubject(e.target.value)}
                      placeholder="Kısa konu başlığı (ör. Sesli yayında görüntü donuyor)"
                      className="sm:col-span-2 h-9 px-3 rounded-xl bg-white dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] text-xs"
                    />
                  </div>

                  <textarea
                    rows={3}
                    value={ticketDescription}
                    onChange={(e) => setTicketDescription(e.target.value)}
                    placeholder="Yaşadığınız sorunu adım adım açıklayın..."
                    className="w-full p-3 rounded-xl bg-white dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] text-xs"
                  />

                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <label className="h-9 px-3 rounded-xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A] hover:border-[#A855F7]/50 text-xs inline-flex items-center gap-2 cursor-pointer">
                      <Paperclip className="w-3.5 h-3.5 text-[#A855F7]" />
                      <span className="truncate max-w-[180px]">
                        {ticketFile ? ticketFile.name : 'Ekran Görüntüsü Ekle (İsteğe bağlı)'}
                      </span>
                      <input
                        ref={ticketFileInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => setTicketFile(e.target.files?.[0] || null)}
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={submittingTicket}
                      className="h-9 px-5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {submittingTicket ? 'Gönderiliyor...' : 'Talebi Gönder'}
                    </button>
                  </div>
                </form>

                {/* User's Tickets & Thread */}
                <div className="space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5]">
                    Destek Taleplerim ({(tickets || []).filter((t): t is SupportTicket => Boolean(t && t.id)).length})
                  </h4>
                  {ticketsLoading ? (
                    <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">Destek talepleri yükleniyor...</p>
                  ) : (tickets || []).filter((t): t is SupportTicket => Boolean(t && t.id)).length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-[#A1A1B5] p-4 rounded-xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#10111B] text-center">
                      Henüz açılmış bir destek talebiniz yok.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {(tickets || [])
                        .filter((t): t is SupportTicket => Boolean(t && t.id))
                        .map((t) => {
                          const isSelected = selectedTicket?.id === t.id;
                          return (
                            <div
                              key={t.id}
                              className="rounded-xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]/70 overflow-hidden"
                            >
                              <button
                                type="button"
                                onClick={() => (isSelected ? setSelectedTicket(null) : void loadTicketDetail(t.id))}
                                className="w-full p-3 text-left flex items-center justify-between gap-2 hover:bg-slate-50 dark:hover:bg-[#1F2136]"
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="font-mono text-[11px] font-bold text-[#C084FC]">{t.ticketCode}</span>
                                    <span className="text-xs font-semibold truncate">{t.subject}</span>
                                  </div>
                                  <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5] mt-0.5">
                                    {formatSessionDate(t.updatedAt)} · Kategori: {t.category}
                                  </p>
                                </div>
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-semibold shrink-0 ${
                                    t.status === 'resolved'
                                      ? 'bg-emerald-500/15 text-emerald-500'
                                      : t.status === 'in_review'
                                      ? 'bg-cyan-500/15 text-cyan-400'
                                      : t.status === 'closed'
                                      ? 'bg-slate-500/15 text-slate-400'
                                      : 'bg-amber-500/15 text-amber-400'
                                  }`}
                                >
                                  {t.status === 'open'
                                    ? 'Açık'
                                    : t.status === 'in_review'
                                    ? 'İnceleniyor'
                                    : t.status === 'resolved'
                                    ? 'Çözüldü'
                                    : 'Kapalı'}
                                </span>
                              </button>

                              {isSelected && selectedTicket && (
                                <div className="p-3.5 border-t border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#10111B] space-y-3 text-xs">
                                  <p className="whitespace-pre-wrap text-slate-700 dark:text-[#F8FAFC] leading-relaxed">
                                    {selectedTicket.description}
                                  </p>
                                  {selectedTicket.attachmentUrl && (
                                    <img
                                      src={resolveMediaUrl(selectedTicket.attachmentUrl)}
                                      alt="Destek eki"
                                      className="max-h-48 rounded-lg border border-slate-200 dark:border-[#29293D] object-contain"
                                    />
                                  )}
                                  {(selectedTicket.replies || []).filter((rep) => Boolean(rep && rep.id)).length > 0 && (
                                    <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-[#29293D]">
                                      {(selectedTicket.replies || [])
                                        .filter((rep) => Boolean(rep && rep.id))
                                        .map((rep) => (
                                      <div
                                        key={rep.id}
                                        className={`p-2.5 rounded-xl border ${
                                          rep.isStaff
                                            ? 'border-[#7C3AED]/40 bg-[#7C3AED]/10'
                                            : 'border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#19192A]'
                                        }`}
                                      >
                                        <div className="flex items-center justify-between gap-2 text-[11px] mb-1">
                                          <span className="font-bold">
                                            {rep.authorName}
                                            {rep.isStaff ? ' · ORBIT Destek' : ''}
                                          </span>
                                          <span className="font-mono text-slate-400">
                                            {formatSessionDate(rep.createdAt)}
                                          </span>
                                        </div>
                                        <p className="whitespace-pre-wrap">{rep.body}</p>
                                      </div>
                                    ))}
                                  </div>
                                )}

                                {selectedTicket.status !== 'closed' && (
                                  <form onSubmit={handleSendTicketReply} className="flex flex-wrap gap-2 pt-1">
                                    <input
                                      type="text"
                                      value={ticketReplyBody}
                                      onChange={(e) => setTicketReplyBody(e.target.value)}
                                      placeholder="Talebe ek bilgi veya yanıt yazın..."
                                      className="flex-1 min-w-[180px] h-9 px-3 rounded-xl bg-white dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] text-xs"
                                    />
                                    <button
                                      type="submit"
                                      disabled={sendingTicketReply}
                                      className="h-9 px-3.5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold"
                                    >
                                      Yanıtla
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void handleCloseTicket(selectedTicket.id)}
                                      className="h-9 px-3 rounded-xl border border-slate-200 dark:border-[#29293D] text-xs hover:bg-slate-200/60 dark:hover:bg-[#19192A]"
                                    >
                                      Talebi Kapat
                                    </button>
                                  </form>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {(tab === 'language' ||
              tab === 'typingIndicator' ||
              tab === 'webBrowser' ||
              tab === 'appIcon' ||
              tab === 'advanced') && (() => {
              const infoMap: Record<
                'language' | 'typingIndicator' | 'webBrowser' | 'appIcon' | 'advanced',
                { title: string; current: string; desc: string; icon: React.ComponentType<{ className?: string }> }
              > = {
                language: {
                  title: 'Dil Tercihleri',
                  current: 'Türkçe (TR)',
                  desc: 'Çoklu dil seçimi ve bölgesel tarih/saat biçimi ayarları yakında burada yer alacak.',
                  icon: Globe,
                },
                typingIndicator: {
                  title: 'Yazıyor Göstergesi',
                  current: 'Açık',
                  desc: 'Sohbetlerde yazıyor bilgisini gönderme ve görme tercihleri yakında özelleştirilebilecek.',
                  icon: Type,
                },
                webBrowser: {
                  title: 'Web Tarayıcısı',
                  current: 'Uygulama İçi Tarayıcı',
                  desc: 'Harici bağlantıların uygulama içi pencerede mi yoksa sistem tarayıcısında mı açılacağı yakında ayarlanabilecek.',
                  icon: ExternalLink,
                },
                appIcon: {
                  title: 'Uygulama Simgesi',
                  current: 'Varsayılan Orbit Moru',
                  desc: 'NOVA ve klasik Orbit ana ekran simgesi temaları yakında seçilebilecek.',
                  icon: AppWindow,
                },
                advanced: {
                  title: 'Gelişmiş Ayarlar',
                  current: 'Standart Mod',
                  desc: 'Geliştirici modu, donanım hızlandırma ve önbellek yönetimi araçları yakında burada olacak.',
                  icon: Sliders,
                },
              };
              const item = infoMap[tab];
              const StubIcon = item.icon;
              return (
                <div className="max-w-lg">
                  <div className="p-6 rounded-2xl border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#10111B] text-center space-y-3">
                    <div className="w-12 h-12 mx-auto rounded-2xl bg-[#7C3AED]/15 border border-[#A855F7]/30 flex items-center justify-center text-[#C084FC]">
                      <StubIcon className="w-6 h-6" />
                    </div>
                    <div className="space-y-1">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-[#7C3AED]/20 text-[#C084FC]">
                        Yakında
                      </span>
                      <h4 className="text-base font-bold font-display text-slate-900 dark:text-[#F8FAFC] pt-1">
                        {item.title}
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-[#A1A1B5] leading-relaxed max-w-sm mx-auto">
                        {item.desc}
                      </p>
                    </div>
                    <div className="pt-2">
                      <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] text-xs">
                        <span className="text-slate-500 dark:text-[#A1A1B5]">Mevcut Değer:</span>
                        <span className="font-semibold text-slate-900 dark:text-[#F8FAFC]">{item.current}</span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}

            {(tab === 'changelog' || tab === 'about' || tab === 'guide' || tab === 'terms' || tab === 'policies') && (
              <OrbitDocsSection
                tab={tab}
                onNavigateTab={(target) => selectCategoryTab(target)}
                onOpenNitro={onOpenNitro}
                onOpenBadges={onOpenBadges}
                onOpenAchievements={onOpenAchievements}
                onExportData={() => void handleExportAccountData()}
                exportingData={exportingData}
                onCloseModal={onClose}
              />
            )}
            </motion.div>
          </div>
        </div>
      </div>
    </div>
  );
}
