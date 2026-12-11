import React, { useEffect, useMemo, useRef, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import {
  Accessibility,
  ArrowLeft,
  Bell,
  BellOff,
  Camera,
  Check,
  ChevronRight,
  Code2,
  Copy,
  Crown,
  Dices,
  Download,
  Globe,
  HelpCircle,
  Image as ImageIcon,
  Info,
  Languages,
  Laptop,
  Layers,
  Link2,
  LogOut,
  Mail,
  MessageSquare,
  Mic,
  MoreHorizontal,
  Palette,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Tag,
  Target,
  Trash2,
  Upload,
  UserCheck,
  UserCog,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import { useOrbitSettings } from '../context/SettingsContext';
import {
  Badge,
  Button,
  Card,
  Icon,
  IconButton,
  Input,
  Modal,
  RadioGroup,
  Select,
  Slider,
  Switch,
  Tabs,
  Textarea,
} from '../design-system';
import { db } from '../lib/firebase';
import {
  checkUsernameAvailable,
  syncUserAvatarToJoinedServers,
  updateOrbitProfile,
  updateServerMemberProfile,
  updateUserEconomyOrCosmetic,
} from '../lib/orbitFirestore';
import {
  compressAvatarFileToDataUrl,
  compressBannerFileToDataUrl,
} from '../lib/orbitMediaUtils';
import {
  ORBIT_AVATAR_ASSETS,
  ORBIT_AVATAR_DECORATION_PRESETS,
  ORBIT_AVATAR_FRAME_PRESETS,
  ORBIT_BANNER_PRESETS,
  ORBIT_DISPLAY_NAME_STYLES,
  ORBIT_NAMEPLATE_PRESETS,
  ORBIT_PROFILE_EFFECT_PRESETS,
  type JoinedServerRef,
  type OrbitAppIconId,
  type OrbitAvatarId,
  type OrbitThemeMode,
  type ServerMemberItem,
  type UserConnectionItem,
} from '../lib/orbitTypes';
import {
  buildServerTagFromName,
  normalizeServerTagInput,
  normalizeUsernameInput,
  ORBIT_LIMITS,
  resolveActiveCustomStatus,
  sanitizeDisplayNameStyle,
  validateDisplayName,
  validateNickname,
  validateServerTag,
  validateUsername,
} from '../lib/orbitValidation';
import { useVoiceAudio } from '../lib/useVoiceAudio';
import {
  OrbitDevicesSettingsView,
  OrbitMyAccountView,
  OrbitPrivacySettingsView,
} from './OrbitAccountSettings';
import {
  APP_ICON_META,
  OrbitAppIconBadge,
  OrbitAvatar,
  OrbitDisplayName,
  OrbitNameplateBackdrop,
  OrbitProfileEffectOverlay,
} from './OrbitBrand';
import { OrbitThanksHall } from './OrbitThanksHall';

export type SettingsPage =
  | 'root'
  | 'account'
  | 'profile'
  | 'privacy'
  | 'devices'
  | 'security'
  | 'voice'
  | 'appearance'
  | 'accessibility'
  | 'language'
  | 'chat'
  | 'typing'
  | 'browser'
  | 'notifications'
  | 'connections'
  | 'appIcon'
  | 'advanced'
  | 'support'
  | 'credits'
  | 'whatsNew';

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

const TYPING_FORMAT_PRESETS = [
  'yazıyor...',
  'düşünüyor...',
  'yörüngede süzülüyor...',
  'bir fikir paylaşıyor...',
  'hızlıca yazıyor...',
];

const RANDOM_EMOJIS = ['🪐', '⚡', '✨', '🚀', '🎧', '💜', '🔥', '🎮', '🌙', '💫'];

function getBannerGradient(styleId?: string): string {
  return (
    ORBIT_BANNER_PRESETS.find((b) => b.id === styleId)?.grad ||
    'from-indigo-700 via-violet-700 to-slate-900'
  );
}

export function SettingsModal({
  open,
  initialPage = 'root',
  initialProfileTab = 'main',
  joinedServers = [],
  activeServerId,
  unreadNotificationCount = 0,
  onOpenShop,
  onOpenQuests,
  onClose,
}: {
  open: boolean;
  initialPage?: SettingsPage;
  initialProfileTab?: 'main' | 'server';
  joinedServers?: JoinedServerRef[];
  activeServerId?: string;
  unreadNotificationCount?: number;
  onOpenShop?: () => void;
  onOpenQuests?: () => void;
  onClose: () => void;
}) {
  const { user, profile, privateAccount, refreshAuthUser, refreshPrivateAccount, logout } =
    useAuth();
  const { settings, updateSettings, resetTypingSettings } = useOrbitSettings();
  const [page, setPage] = useState<SettingsPage>(initialPage);
  const [searchQuery, setSearchQuery] = useState('');

  // Profile editor state (Ana Profil)
  const [profileTab, setProfileTab] = useState<'main' | 'server'>(initialProfileTab);
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [displayNameStyle, setDisplayNameStyle] = useState(
    sanitizeDisplayNameStyle(profile?.displayNameStyle)
  );
  const [username, setUsername] = useState(profile?.username || '');
  const [avatarId, setAvatarId] = useState<OrbitAvatarId>(profile?.avatarId || 'eclipse');
  const [customAvatarUrl, setCustomAvatarUrl] = useState(profile?.customAvatarUrl || '');
  const [customBannerUrl, setCustomBannerUrl] = useState(profile?.customBannerUrl || '');
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [bannerUploading, setBannerUploading] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const bannerInputRef = useRef<HTMLInputElement | null>(null);
  const [bio, setBio] = useState(profile?.bio || '');
  const [pronouns, setPronouns] = useState(profile?.pronouns || '');
  const [bannerStyle, setBannerStyle] = useState(profile?.bannerStyle || 'nebula');
  const [avatarFrame, setAvatarFrame] = useState(profile?.avatarFrame || 'orbit_pulse');
  const [avatarDecoration, setAvatarDecoration] = useState(profile?.avatarDecoration || 'none');
  const [profileEffect, setProfileEffect] = useState(profile?.profileEffect || 'none');
  const [nameplateStyle, setNameplateStyle] = useState(profile?.nameplateStyle || 'none');
  const [serverTagServerId, setServerTagServerId] = useState(profile?.serverTagServerId || '');
  const [serverTagLabel, setServerTagLabel] = useState(profile?.serverTagLabel || '');
  const [tagModalOpen, setTagModalOpen] = useState(false);
  const [tagDraft, setTagDraft] = useState('');
  const [tagDraftError, setTagDraftError] = useState<string | null>(null);
  const [showBadges, setShowBadges] = useState(profile?.showBadges !== false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);

  // Per-server profile state (Sunucu başına profiller)
  const [selectedServerId, setSelectedServerId] = useState<string>(
    activeServerId || joinedServers[0]?.serverId || ''
  );
  const [serverPickerOpen, setServerPickerOpen] = useState(false);
  const [serverPickerQuery, setServerPickerQuery] = useState('');
  const [serverProfileLoading, setServerProfileLoading] = useState(false);
  const [serverNickname, setServerNickname] = useState('');
  const [serverDisplayNameStyle, setServerDisplayNameStyle] = useState('default');
  const [serverPronouns, setServerPronouns] = useState('');
  const [serverBio, setServerBio] = useState('');
  const [serverAvatarId, setServerAvatarId] = useState<OrbitAvatarId>(profile?.avatarId || 'eclipse');
  const [serverAvatarUrl, setServerAvatarUrl] = useState('');
  const [serverBannerStyle, setServerBannerStyle] = useState('');
  const [serverBannerUrl, setServerBannerUrl] = useState('');
  const [serverAvatarUploading, setServerAvatarUploading] = useState(false);
  const [serverBannerUploading, setServerBannerUploading] = useState(false);
  const serverAvatarInputRef = useRef<HTMLInputElement | null>(null);
  const serverBannerInputRef = useRef<HTMLInputElement | null>(null);
  const [serverFrame, setServerFrame] = useState('none');
  const [serverDecoration, setServerDecoration] = useState('none');
  const [serverNameplate, setServerNameplate] = useState('none');
  const [serverProfileSaving, setServerProfileSaving] = useState(false);
  const [serverProfileNotice, setServerProfileNotice] = useState<string | null>(null);

  const [micTesting, setMicTesting] = useState(false);
  const {
    micLevel: liveTestMicLevel,
    inputDevices,
    outputDevices,
    micError: testMicError,
  } = useVoiceAudio({
    active: open && page === 'voice' && micTesting,
    inputDeviceId: settings.voice.voiceInputDeviceId,
    autoSensitivity: settings.voice.autoSensitivity,
    manualSensitivity: settings.voice.manualSensitivity,
    echoCancellation: settings.voice.echoCancellation,
    noiseSuppression: settings.voice.noiseSuppression !== 'none',
    autoGainControl: settings.voice.autoGainControl,
  });

  const [newConnPlatform, setNewConnPlatform] = useState<UserConnectionItem['platform']>('spotify');
  const [newConnHandle, setNewConnHandle] = useState('');
  const [emojiSlotIdx, setEmojiSlotIdx] = useState<number | null>(null);
  const [debugNotice, setDebugNotice] = useState<string | null>(null);
  const [debugPayloadJson, setDebugPayloadJson] = useState<string | null>(null);

  const wasOpenRef = useRef(false);
  const loadedProfileUidRef = useRef<string | null>(null);

  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      loadedProfileUidRef.current = null;
      return;
    }
    if (!wasOpenRef.current) {
      wasOpenRef.current = true;
      setPage(initialPage);
      setProfileTab(initialProfileTab);
      setSearchQuery('');
      setProfileNotice(null);
      setServerProfileNotice(null);
      setDebugNotice(null);
      setSelectedServerId(activeServerId || joinedServers[0]?.serverId || '');
    }
  }, [open, initialPage, initialProfileTab, activeServerId, joinedServers]);

  useEffect(() => {
    if (!open || !profile) return;
    if (loadedProfileUidRef.current === profile.uid) return;
    loadedProfileUidRef.current = profile.uid;
    setDisplayName(profile.displayName);
    setDisplayNameStyle(sanitizeDisplayNameStyle(profile.displayNameStyle));
    setUsername(profile.username);
    setAvatarId(profile.avatarId);
    setCustomAvatarUrl(profile.customAvatarUrl || '');
    setCustomBannerUrl(profile.customBannerUrl || '');
    setBio(profile.bio || '');
    setPronouns(profile.pronouns || '');
    setBannerStyle(profile.bannerStyle || 'nebula');
    setAvatarFrame(profile.avatarFrame || 'orbit_pulse');
    setAvatarDecoration(profile.avatarDecoration || 'none');
    setProfileEffect(profile.profileEffect || 'none');
    setNameplateStyle(profile.nameplateStyle || 'none');
    setServerTagServerId(profile.serverTagServerId || '');
    setServerTagLabel(profile.serverTagLabel || '');
    setShowBadges(profile.showBadges !== false);
  }, [open, profile]);

  const profileUid = profile?.uid || '';
  const profileFallbackAvatarId = profile?.avatarId || 'eclipse';

  // Load selected server's member profile for "Sunucu başına profiller"
  useEffect(() => {
    if (!open || page !== 'profile' || profileTab !== 'server' || !selectedServerId || !profileUid) {
      return;
    }
    let active = true;
    setServerProfileLoading(true);
    setServerProfileNotice(null);
    void getDoc(doc(db, 'servers', selectedServerId, 'members', profileUid))
      .then((snap) => {
        if (!active) return;
        const m = snap.exists() ? (snap.data() as ServerMemberItem) : null;
        setServerNickname(m?.nickname || '');
        setServerDisplayNameStyle(sanitizeDisplayNameStyle(m?.displayNameStyle));
        setServerPronouns(m?.serverPronouns || '');
        setServerBio(m?.serverBio || '');
        setServerAvatarId(m?.serverAvatarId || m?.avatarId || profileFallbackAvatarId);
        setServerAvatarUrl(m?.serverAvatarUrl || '');
        setServerBannerStyle(m?.serverBannerStyle || '');
        setServerBannerUrl(m?.serverBannerUrl || '');
        setServerFrame(m?.avatarFrame || 'none');
        setServerDecoration(m?.avatarDecoration || 'none');
        setServerNameplate(m?.serverNameplate || 'none');
      })
      .catch(() => {
        if (!active) return;
        setServerNickname('');
        setServerDisplayNameStyle('default');
        setServerPronouns('');
        setServerBio('');
        setServerAvatarId(profileFallbackAvatarId);
        setServerAvatarUrl('');
        setServerBannerStyle('');
        setServerBannerUrl('');
        setServerFrame('none');
        setServerDecoration('none');
        setServerNameplate('none');
      })
      .finally(() => {
        if (active) setServerProfileLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, page, profileTab, selectedServerId, profileUid, profileFallbackAvatarId]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const selectedServerObj = useMemo(
    () => joinedServers.find((s) => s.serverId === selectedServerId) || joinedServers[0] || null,
    [joinedServers, selectedServerId]
  );

  const filteredModalServers = useMemo(() => {
    const q = serverPickerQuery.trim().toLowerCase();
    if (!q) return joinedServers;
    return joinedServers.filter((s) => s.name.toLowerCase().includes(q));
  }, [joinedServers, serverPickerQuery]);

  if (!open || !profile || !user) return null;

  const activeCustomStatus = resolveActiveCustomStatus(profile);

  const openDesignCatalog = () => {
    window.history.pushState({}, '', '/design-system');
    window.dispatchEvent(new PopStateEvent('popstate'));
    onClose();
  };

  const desktopActivePage: Exclude<SettingsPage, 'root'> =
    page === 'root' || page === 'security' ? 'account' : page;

  const pageTitles: Record<SettingsPage, string> = {
    root: 'Ayarlar',
    account: 'Hesabım',
    profile: 'Profil',
    privacy: 'Veri ve Gizlilik',
    devices: 'Cihazlar',
    security: 'Hesabım',
    voice: 'Ses ve Görüntü',
    appearance: 'Görünüm',
    accessibility: 'Erişilebilirlik',
    language: 'Dil',
    chat: 'Sohbet',
    typing: 'Yazıyor Göstergesi',
    browser: 'Web Tarayıcısı',
    notifications: 'Bildirimler',
    connections: 'Bağlı Uygulamalar',
    appIcon: 'Uygulama Simgesi',
    advanced: 'Gelişmiş',
    support: 'Destek',
    credits: 'Teşekkürler',
    whatsNew: 'Yenilikler',
  };

  const handleToggleMicTest = () => setMicTesting((v) => !v);

  const handleUploadMainAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAvatarUploading(true);
    setProfileNotice(null);
    try {
      const dataUrl = await compressAvatarFileToDataUrl(file);
      setCustomAvatarUrl(dataUrl);
      setProfileNotice('Yeni profil fotoğrafı hazırlandı. Kalıcı olması için Kaydet butonuna bas.');
    } catch (err) {
      setProfileNotice(err instanceof Error ? err.message : 'Profil fotoğrafı yüklenemedi.');
    } finally {
      setAvatarUploading(false);
    }
  };

  const handleUploadMainBanner = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBannerUploading(true);
    setProfileNotice(null);
    try {
      const dataUrl = await compressBannerFileToDataUrl(file);
      setCustomBannerUrl(dataUrl);
      setProfileNotice('Yeni profil afişi hazırlandı. Kalıcı olması için Kaydet butonuna bas.');
    } catch (err) {
      setProfileNotice(err instanceof Error ? err.message : 'Profil afişi yüklenemedi.');
    } finally {
      setBannerUploading(false);
    }
  };

  const handleUploadServerAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setServerAvatarUploading(true);
    setServerProfileNotice(null);
    try {
      const dataUrl = await compressAvatarFileToDataUrl(file);
      setServerAvatarUrl(dataUrl);
      setServerProfileNotice('Sunucuya özel avatar hazırlandı. Kaydet butonuna basarak uygula.');
    } catch (err) {
      setServerProfileNotice(err instanceof Error ? err.message : 'Sunucu avatarı yüklenemedi.');
    } finally {
      setServerAvatarUploading(false);
    }
  };

  const handleUploadServerBanner = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setServerBannerUploading(true);
    setServerProfileNotice(null);
    try {
      const dataUrl = await compressBannerFileToDataUrl(file);
      setServerBannerUrl(dataUrl);
      setServerProfileNotice('Sunucuya özel afiş hazırlandı. Kaydet butonuna basarak uygula.');
    } catch (err) {
      setServerProfileNotice(err instanceof Error ? err.message : 'Sunucu afişi yüklenemedi.');
    } finally {
      setServerBannerUploading(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileNotice(null);
    const dErr = validateDisplayName(displayName);
    if (dErr) {
      setProfileNotice(dErr);
      return;
    }
    const uErr = validateUsername(username);
    if (uErr) {
      setProfileNotice(uErr);
      return;
    }
    const cleanServerTag = normalizeServerTagInput(serverTagLabel);
    const tErr = validateServerTag(cleanServerTag);
    if (tErr) {
      setProfileNotice(tErr);
      return;
    }
    setProfileSaving(true);
    try {
      if (username !== profile.username) {
        const avail = await checkUsernameAvailable(username);
        if (!avail) {
          setProfileNotice('Bu kullanıcı adı zaten alınmış.');
          setProfileSaving(false);
          return;
        }
      }
      await updateOrbitProfile({
        uid: profile.uid,
        currentUsername: profile.username,
        nextUsername: username,
        displayName,
        displayNameStyle,
        avatarId,
        customAvatarUrl,
        customBannerUrl,
        status: profile.status,
        bio: bio.slice(0, ORBIT_LIMITS.BIO_MAX),
        pronouns: pronouns.slice(0, 32),
        bannerStyle,
        avatarFrame,
        avatarDecoration,
        profileEffect,
        nameplateStyle,
        serverTagServerId,
        serverTagLabel: cleanServerTag,
      });
      await updateUserEconomyOrCosmetic(profile.uid, { showBadges });
      await syncUserAvatarToJoinedServers(
        profile.uid,
        joinedServers.map((s) => s.serverId),
        customAvatarUrl
      );
      setProfileNotice('Profil değişikliklerin başarıyla kaydedildi.');
    } catch {
      setProfileNotice('Profil güncellenirken bir hata oluştu. Lütfen tekrar dene.');
    } finally {
      setProfileSaving(false);
    }
  };

  const handleSaveServerProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedServerObj) return;
    setServerProfileNotice(null);
    const nickErr = validateNickname(serverNickname);
    if (nickErr) {
      setServerProfileNotice(nickErr);
      return;
    }
    setServerProfileSaving(true);
    try {
      await updateServerMemberProfile({
        serverId: selectedServerObj.serverId,
        uid: profile.uid,
        nickname: serverNickname,
        displayNameStyle: serverDisplayNameStyle,
        serverBio,
        serverPronouns,
        serverAvatarId,
        serverAvatarUrl,
        serverBannerStyle,
        serverBannerUrl,
        serverNameplate,
        avatarFrame: serverFrame,
        avatarDecoration: serverDecoration,
      });
      setServerProfileNotice(`${selectedServerObj.name} sunucu profilin kaydedildi.`);
    } catch {
      setServerProfileNotice('Sunucu profili kaydedilirken bir hata oluştu.');
    } finally {
      setServerProfileSaving(false);
    }
  };

  const handleAddConnection = (platform: UserConnectionItem['platform'], handleText: string) => {
    const clean = handleText.trim();
    if (!clean) return;
    const item: UserConnectionItem = {
      id: `conn-${Date.now()}`,
      platform,
      label: platform.toUpperCase(),
      handle: clean,
      verified: true,
    };
    void updateSettings((prev) => ({
      ...prev,
      connections: [...prev.connections.slice(0, 7), item],
    }));
    void updateOrbitProfile({
      uid: profile.uid,
      currentUsername: profile.username,
      nextUsername: profile.username,
      displayName: profile.displayName,
      avatarId: profile.avatarId,
      status: profile.status,
      bio: profile.bio,
      connections: [...(profile.connections || []).slice(0, 7), item],
    });
    setNewConnHandle('');
  };

  type NavItemDef = {
    id: string;
    label: string;
    keywords: string;
    value?: string;
    icon: React.ReactNode;
    onClick: () => void;
    active?: boolean;
  };

  const desktopNavGroups: { title: string; items: NavItemDef[] }[] = [
    {
      title: 'Hesap Ayarları',
      items: [
        {
          id: 'account',
          label: 'Hesabım',
          keywords: 'hesap eposta sifre kullanici',
          icon: <Icon icon={UserCheck} size="sm" />,
          onClick: () => setPage('account'),
          active: desktopActivePage === 'account',
        },
        {
          id: 'profile',
          label: 'Profili Düzenle',
          keywords: 'profil avatar afis isim plakasi efekt rozet',
          icon: <Icon icon={UserCog} size="sm" />,
          onClick: () => setPage('profile'),
          active: desktopActivePage === 'profile',
        },
        {
          id: 'privacy',
          label: 'Veri ve Gizlilik',
          keywords: 'gizlilik veri dm arkadaslik guvenlik',
          icon: <Icon icon={ShieldCheck} size="sm" />,
          onClick: () => setPage('privacy'),
          active: desktopActivePage === 'privacy',
        },
        {
          id: 'devices',
          label: 'Cihazlar',
          keywords: 'cihaz oturum onbellek veri indir',
          icon: <Icon icon={Laptop} size="sm" />,
          onClick: () => setPage('devices'),
          active: desktopActivePage === 'devices',
        },
        {
          id: 'connections',
          label: 'Bağlı Uygulamalar',
          keywords: 'baglanti spotify steam github uygulama',
          icon: <Icon icon={Link2} size="sm" />,
          onClick: () => setPage('connections'),
          active: desktopActivePage === 'connections',
        },
      ],
    },
    ...(onOpenShop || onOpenQuests
      ? [
          {
            title: 'Orbit Merkezi',
            items: [
              ...(onOpenShop
                ? [
                    {
                      id: 'shortcut-shop',
                      label: 'Mağaza',
                      keywords: 'magaza kozmetik cerceve afis orbs',
                      icon: <Icon icon={ShoppingBag} size="sm" />,
                      onClick: () => {
                        onClose();
                        onOpenShop();
                      },
                    },
                  ]
                : []),
              ...(onOpenQuests
                ? [
                    {
                      id: 'shortcut-quests',
                      label: 'Görevler',
                      keywords: 'gorevler odul orbs',
                      icon: <Icon icon={Target} size="sm" />,
                      onClick: () => {
                        onClose();
                        onOpenQuests();
                      },
                    },
                  ]
                : []),
            ],
          },
        ]
      : []),
    {
      title: 'Uygulama Ayarları',
      items: [
        {
          id: 'voice',
          label: 'Ses ve Görüntü',
          keywords: 'ses mikrofon krisp yayin hoparlor',
          value: settings.voice.inputMode === 'voice_activity' ? 'Ses Etkinliği' : 'Bas-Konuş',
          icon: <Icon icon={Mic} size="sm" />,
          onClick: () => setPage('voice'),
          active: desktopActivePage === 'voice',
        },
        {
          id: 'appearance',
          label: 'Görünüm',
          keywords: 'tema koyu acik gece oled gorunum',
          value:
            settings.appearance.theme === 'dark'
              ? 'Koyu'
              : settings.appearance.theme === 'light'
                ? 'Açık'
                : 'Gece',
          icon: <Icon icon={Palette} size="sm" />,
          onClick: () => setPage('appearance'),
          active: desktopActivePage === 'appearance',
        },
        {
          id: 'accessibility',
          label: 'Erişilebilirlik',
          keywords: 'erisilebilirlik yazi hareket',
          icon: <Icon icon={Accessibility} size="sm" />,
          onClick: () => setPage('accessibility'),
          active: desktopActivePage === 'accessibility',
        },
        {
          id: 'language',
          label: 'Dil',
          keywords: 'dil turkce english language',
          value: settings.language === 'tr' ? 'Türkçe' : 'English',
          icon: <Icon icon={Languages} size="sm" />,
          onClick: () => setPage('language'),
          active: desktopActivePage === 'language',
        },
        {
          id: 'chat',
          label: 'Sohbet',
          keywords: 'sohbet emoji spoiler medya cift dokun',
          icon: <Icon icon={MessageSquare} size="sm" />,
          onClick: () => setPage('chat'),
          active: desktopActivePage === 'chat',
        },
        {
          id: 'typing',
          label: 'Yazıyor Göstergesi',
          keywords: 'yaziyor animasyon emoji',
          icon: <Icon icon={MoreHorizontal} size="sm" />,
          onClick: () => setPage('typing'),
          active: desktopActivePage === 'typing',
        },
        {
          id: 'browser',
          label: 'Web Tarayıcısı',
          keywords: 'tarayici baglanti onizleme',
          icon: <Icon icon={Globe} size="sm" />,
          onClick: () => setPage('browser'),
          active: desktopActivePage === 'browser',
        },
        {
          id: 'notifications',
          label: 'Bildirimler',
          keywords: 'bildirim sessiz saatler uyari',
          icon: <Icon icon={Bell} size="sm" />,
          onClick: () => setPage('notifications'),
          active: desktopActivePage === 'notifications',
        },
        {
          id: 'appIcon',
          label: 'Uygulama Simgesi',
          keywords: 'simge ikon logo',
          icon: (
            <OrbitAppIconBadge
              variant={settings.appIcon}
              sizeClass="w-4 h-4"
              roundedClass="rounded-sm"
            />
          ),
          onClick: () => setPage('appIcon'),
          active: desktopActivePage === 'appIcon',
        },
        {
          id: 'advanced',
          label: 'Gelişmiş',
          keywords: 'gelismis gelistirici modu launchpad',
          icon: <Icon icon={Code2} size="sm" />,
          onClick: () => setPage('advanced'),
          active: desktopActivePage === 'advanced',
        },
      ],
    },
    {
      title: 'Destek & Orbit Beta',
      items: [
        {
          id: 'whatsNew',
          label: 'Yenilikler',
          keywords: 'yenilikler surum notlari',
          icon: <Icon icon={Sparkles} size="sm" />,
          onClick: () => setPage('whatsNew'),
          active: desktopActivePage === 'whatsNew',
        },
        {
          id: 'support',
          label: 'Destek',
          keywords: 'destek yardim',
          icon: <Icon icon={HelpCircle} size="sm" />,
          onClick: () => setPage('support'),
          active: desktopActivePage === 'support',
        },
        {
          id: 'credits',
          label: 'Teşekkürler',
          keywords: 'tesekkurler rozet katki',
          icon: <Icon icon={Info} size="sm" />,
          onClick: () => setPage('credits'),
          active: desktopActivePage === 'credits',
        },
        {
          id: 'design-catalog',
          label: 'Tasarım Sistemi Kataloğu',
          keywords: 'tasarim sistemi token',
          icon: <Icon icon={Layers} size="sm" tone="accent" />,
          onClick: openDesignCatalog,
        },
      ],
    },
  ];

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const filteredNavGroups = desktopNavGroups
    .map((g) => ({
      ...g,
      items: normalizedSearch
        ? g.items.filter(
            (item) =>
              item.label.toLowerCase().includes(normalizedSearch) ||
              item.keywords.includes(normalizedSearch)
          )
        : g.items,
    }))
    .filter((g) => g.items.length > 0);

  const buildRedactedDiagnostics = () => {
    const payload = {
      app: 'Orbit Social Platform',
      release: 'Beta 2026',
      generatedAt: new Date().toISOString(),
      uid: profile.uid,
      username: profile.username,
      theme: settings.appearance.theme,
      language: settings.language,
      noiseSuppression: settings.voice.noiseSuppression,
      developerMode: settings.advanced.developerMode,
      joinedServerCount: joinedServers.length,
      firebaseProjectId: db.app.options.projectId || 'unconfigured',
      viewport: typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}` : 'unknown',
      userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'unknown',
    };
    return JSON.stringify(payload, null, 2);
  };

  const handleSendDebugLogs = () => {
    const json = buildRedactedDiagnostics();
    setDebugPayloadJson(json);
    void navigator.clipboard?.writeText(json);
    setDebugNotice('Sansürlenmiş hata ayıklama günlüğü hazırlandı ve panoya kopyalandı.');
    setPage('support');
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[var(--orb-z-modal)] bg-[var(--orb-backdrop)] backdrop-blur-xs flex items-center justify-center p-0 md:p-5"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.18, ease: EASE_OUT }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Orbit Ayarları"
        className="bg-[var(--orb-bg-primary)] border border-[var(--orb-border-subtle)] w-full md:max-w-4xl h-full md:h-[86vh] md:rounded-[var(--orb-radius-2xl)] flex overflow-hidden shadow-[var(--orb-shadow-4)]"
      >
        {/* Masaüstü Sol Ayarlar Menüsü */}
        <aside className="hidden md:flex w-64 bg-[var(--orb-bg-sidebar)] border-r border-[var(--orb-divider)] flex-col justify-between p-3 overflow-y-auto orbit-scroll shrink-0">
          <div className="space-y-3">
            <Input
              size="sm"
              leftIcon={Search}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Ara"
              aria-label="Ayarlarda ara"
            />

            {filteredNavGroups.length === 0 ? (
              <p className="px-2 py-4 text-xs text-[var(--orb-text-muted)] text-center">
                Eşleşen ayar bulunamadı.
              </p>
            ) : (
              filteredNavGroups.map((group) => (
                <div key={group.title} className="space-y-0.5">
                  <p className="px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[var(--orb-text-muted)]">
                    {group.title}
                  </p>
                  {group.items.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={item.onClick}
                      className={`w-full px-2.5 py-2 rounded-[var(--orb-radius-md)] flex items-center gap-2.5 text-xs font-medium transition-colors cursor-pointer ${
                        item.active
                          ? 'bg-[var(--orb-bg-active)] text-[var(--orb-text-primary)] font-semibold'
                          : 'text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] hover:bg-[var(--orb-bg-hover)]'
                      }`}
                    >
                      {item.icon}
                      <span className="truncate">{item.label}</span>
                    </button>
                  ))}
                </div>
              ))
            )}
          </div>

          <div className="pt-3 mt-3 border-t border-[var(--orb-divider)]">
            <button
              type="button"
              onClick={() => {
                onClose();
                void logout();
              }}
              className="w-full px-2.5 py-2 rounded-[var(--orb-radius-md)] flex items-center justify-between text-xs font-semibold text-[var(--orb-danger-text)] hover:bg-[var(--orb-danger-soft)] transition-colors cursor-pointer"
            >
              <span>Çıkış Yap</span>
              <Icon icon={LogOut} size="sm" tone="danger" />
            </button>
          </div>
        </aside>

        {/* Ana İçerik Alanı */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          <header className="px-4 md:px-7 py-3.5 border-b border-[var(--orb-divider)] flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="md:hidden relative">
                <IconButton
                  icon={page === 'root' ? X : ArrowLeft}
                  label={page === 'root' ? 'Kapat' : 'Geri'}
                  onClick={() => (page === 'root' ? onClose() : setPage('root'))}
                />
                {unreadNotificationCount > 0 && page === 'root' && (
                  <span className="absolute -bottom-0.5 -right-0.5 px-1 min-w-[16px] h-4 rounded-full bg-[var(--orb-danger)] text-[10px] font-bold text-[var(--orb-text-on-danger)] flex items-center justify-center tabular-nums pointer-events-none">
                    {unreadNotificationCount > 99 ? '99' : unreadNotificationCount}
                  </span>
                )}
              </div>
              <h2 className="text-base md:text-lg font-bold text-[var(--orb-text-primary)] truncate">
                <span className="md:hidden">{pageTitles[page]}</span>
                <span className="hidden md:inline">{pageTitles[desktopActivePage]}</span>
              </h2>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Ayarları kapat"
              className="hidden md:flex flex-col items-center gap-0.5 text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] cursor-pointer group"
            >
              <span className="w-8 h-8 rounded-full border-2 border-current flex items-center justify-center group-hover:bg-[var(--orb-bg-hover)] transition-colors">
                <Icon icon={X} size="sm" />
              </span>
              <span className="text-[10px] font-bold tracking-wider">ESC</span>
            </button>
          </header>

          <div className="flex-1 overflow-y-auto orbit-scroll p-4 md:p-7 space-y-5">
            <AnimatePresence mode="wait">
              <motion.div
                key={page}
                initial={{ opacity: 0, x: page === 'root' ? -6 : 8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.14, ease: EASE_OUT }}
                className="space-y-5 max-w-2xl"
              >
                {page === 'root' && (
                  <div className="md:hidden space-y-5">
                    <Input
                      size="sm"
                      leftIcon={Search}
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Ara"
                      aria-label="Ayarlarda ara"
                    />

                    {!normalizedSearch && (
                      <Card padding="md" surface="dock" className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <OrbitAvatar
                            avatarId={profile.avatarId}
                            customUrl={profile.customAvatarUrl}
                            displayName={profile.displayName}
                            size="md"
                            frame={profile.avatarFrame}
                            decoration={profile.avatarDecoration}
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-[var(--orb-text-primary)] truncate">
                              <OrbitDisplayName
                                name={profile.displayName}
                                styleId={profile.displayNameStyle}
                              />
                            </p>
                            <p className="text-xs font-mono text-[var(--orb-text-muted)] truncate">
                              @{profile.username}
                            </p>
                          </div>
                        </div>
                        <Button variant="primary" size="sm" onClick={() => setPage('profile')}>
                          Profili Düzenle
                        </Button>
                      </Card>
                    )}

                    {filteredNavGroups.length === 0 ? (
                      <Card padding="lg" surface="dock" className="text-center">
                        <p className="text-xs text-[var(--orb-text-muted)]">
                          &ldquo;{searchQuery}&rdquo; ile eşleşen bir ayar bulunamadı.
                        </p>
                      </Card>
                    ) : (
                      filteredNavGroups.map((group) => (
                        <div key={group.title} className="space-y-1.5">
                          <p className="px-1 text-xs font-semibold text-[var(--orb-text-muted)]">
                            {group.title}
                          </p>
                          <Card padding="none" surface="dock" className="divide-y divide-[var(--orb-divider)] overflow-hidden">
                            {group.items.map((row) => (
                              <button
                                key={row.id}
                                type="button"
                                onClick={row.onClick}
                                className="min-h-[44px] w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-[var(--orb-bg-hover)] cursor-pointer"
                              >
                                <span className="inline-flex items-center gap-3 text-sm font-medium text-[var(--orb-text-primary)]">
                                  {row.icon}
                                  <span>{row.label}</span>
                                </span>
                                <span className="inline-flex items-center gap-1.5 text-xs text-[var(--orb-text-muted)]">
                                  {row.value && (
                                    <span className="truncate max-w-[120px]">{row.value}</span>
                                  )}
                                  <Icon icon={ChevronRight} size="sm" tone="muted" />
                                </span>
                              </button>
                            ))}
                            {group.title === 'Destek & Orbit Beta' && !normalizedSearch && (
                              <button
                                type="button"
                                onClick={handleSendDebugLogs}
                                className="min-h-[44px] w-full px-4 py-3 flex items-center justify-between hover:bg-[var(--orb-bg-hover)] cursor-pointer text-left"
                              >
                                <span className="inline-flex items-center gap-3 text-sm font-medium text-[var(--orb-text-primary)]">
                                  <Icon icon={Info} size="sm" tone="muted" />
                                  <span>Hata ayıklama günlüklerini Orbit Destek ekibine gönder</span>
                                </span>
                              </button>
                            )}
                          </Card>
                        </div>
                      ))
                    )}

                    <Button
                      variant="danger"
                      size="lg"
                      fullWidth
                      leftIcon={LogOut}
                      onClick={() => {
                        onClose();
                        void logout();
                      }}
                    >
                      Çıkış Yap
                    </Button>
                  </div>
                )}

                {(page === 'account' || page === 'security' || page === 'root') && (
                  <div className={page === 'root' ? 'hidden md:block' : ''}>
                    <OrbitMyAccountView
                      user={user}
                      profile={profile}
                      privateAccount={privateAccount}
                      onRefreshAuthUser={refreshAuthUser}
                      onRefreshPrivateAccount={refreshPrivateAccount}
                      onGoToProfile={() => setPage('profile')}
                      onGoToPrivacy={() => setPage('privacy')}
                      onLogout={() => {
                        onClose();
                        void logout();
                      }}
                    />
                  </div>
                )}

                {page === 'privacy' && (
                  <OrbitPrivacySettingsView
                    user={user}
                    profile={profile}
                    privateAccount={privateAccount}
                  />
                )}

                {page === 'devices' && (
                  <OrbitDevicesSettingsView
                    user={user}
                    profile={profile}
                    privateAccount={privateAccount}
                    onRefreshAuthUser={refreshAuthUser}
                    onLogout={() => {
                      onClose();
                      void logout();
                    }}
                  />
                )}

                {page === 'profile' && (
                  <div className="space-y-5">
                    {joinedServers.length > 0 && (
                      <Tabs
                        variant="underline"
                        value={profileTab}
                        onChange={(v) => setProfileTab(v as 'main' | 'server')}
                        ariaLabel="Profil düzenleme sekmeleri"
                        items={[
                          { id: 'main', label: 'Ana Profil' },
                          { id: 'server', label: 'Sunucu Başına Profiller' },
                        ]}
                      />
                    )}

                    {profileTab === 'main' && (
                      <form onSubmit={handleSaveProfile} className="space-y-5">
                        {/* 1. Canlı Profil Önizleme Kartı */}
                        <Card padding="none" surface="dock" className="overflow-hidden border border-[var(--orb-border-subtle)] shadow-[var(--orb-shadow-2)]">
                          <div className={`relative h-28 bg-gradient-to-r ${getBannerGradient(bannerStyle)} overflow-hidden`}>
                            {customBannerUrl && (
                              <img
                                src={customBannerUrl}
                                alt="Profil afişi önizlemesi"
                                referrerPolicy="no-referrer"
                                className="absolute inset-0 w-full h-full object-cover"
                              />
                            )}
                            <OrbitProfileEffectOverlay effectId={profileEffect} />
                            <div
                              aria-hidden="true"
                              className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent"
                            />
                            <button
                              type="button"
                              onClick={() => bannerInputRef.current?.click()}
                              disabled={bannerUploading}
                              className="absolute top-2.5 right-2.5 px-2.5 py-1.5 rounded-[var(--orb-radius-md)] bg-black/55 hover:bg-black/75 border border-white/15 text-[11px] font-semibold text-white inline-flex items-center gap-1.5 backdrop-blur-xs cursor-pointer transition-colors"
                            >
                              <Icon icon={Camera} size="xs" />
                              <span>{bannerUploading ? 'Yükleniyor...' : 'Afişi Değiştir'}</span>
                            </button>
                          </div>
                          <div className="px-4 sm:px-5 pb-4 -mt-9 relative z-10 space-y-3">
                            <div className="flex items-end justify-between gap-3">
                              <div className="flex items-end gap-3 min-w-0">
                                <button
                                  type="button"
                                  onClick={() => avatarInputRef.current?.click()}
                                  aria-label="Profil fotoğrafı yükle"
                                  className="relative rounded-[var(--orb-radius-xl)] p-1 bg-[var(--orb-bg-primary)] shadow-[var(--orb-shadow-2)] shrink-0 group cursor-pointer"
                                >
                                  <OrbitAvatar
                                    avatarId={avatarId}
                                    customUrl={customAvatarUrl}
                                    displayName={displayName || profile.displayName}
                                    size="lg"
                                    frame={avatarFrame}
                                    decoration={avatarDecoration}
                                  />
                                  <span className="absolute inset-1 rounded-full bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition-opacity">
                                    <Icon icon={Camera} size="sm" />
                                  </span>
                                </button>
                                {activeCustomStatus && (
                                  <div className="mb-1 px-2.5 py-1 rounded-[var(--orb-radius-lg)] bg-[var(--orb-bg-elevated)] border border-[var(--orb-border-subtle)] text-xs text-[var(--orb-text-primary)] truncate max-w-[220px]">
                                    {activeCustomStatus.emoji ? `${activeCustomStatus.emoji} ` : ''}
                                    {activeCustomStatus.text}
                                  </div>
                                )}
                              </div>
                              <Badge tone="neutral" size="sm">
                                Canlı Önizleme
                              </Badge>
                            </div>

                            <div className="min-w-0 space-y-0.5">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <p className="text-base font-bold text-[var(--orb-text-primary)] truncate">
                                  <OrbitDisplayName
                                    name={displayName || profile.displayName}
                                    styleId={displayNameStyle}
                                  />
                                </p>
                                {serverTagLabel && (
                                  <Badge tone="accent" size="sm" className="font-mono tracking-wider uppercase">
                                    {serverTagLabel}
                                  </Badge>
                                )}
                              </div>
                              <p className="text-xs font-mono text-[var(--orb-text-muted)] truncate">
                                @{username || profile.username}
                                {pronouns.trim() ? ` · ${pronouns.trim()}` : ''}
                              </p>
                              {bio.trim() && (
                                <p className="text-xs text-[var(--orb-text-secondary)] pt-1 line-clamp-2">
                                  {bio.trim()}
                                </p>
                              )}
                            </div>

                            {nameplateStyle !== 'none' && (
                              <div className="relative h-10 rounded-[var(--orb-radius-lg)] border border-[var(--orb-border-subtle)] overflow-hidden flex items-center px-3">
                                <OrbitNameplateBackdrop styleId={nameplateStyle} />
                                <span className="relative z-10 text-xs font-semibold text-white truncate">
                                  {displayName || profile.displayName} · İsim Plakası
                                </span>
                              </div>
                            )}
                          </div>
                        </Card>

                        {/* 2. Profil Fotoğrafı & Afiş (Banner) */}
                        <Card padding="md" surface="dock" className="space-y-4">
                          <div className="border-b border-[var(--orb-divider)] pb-2.5">
                            <h3 className="text-sm font-bold text-[var(--orb-text-primary)]">
                              Profil Fotoğrafı ve Afiş
                            </h3>
                            <p className="text-xs text-[var(--orb-text-muted)]">
                              Cihazından kendi profil fotoğrafını ve afiş görselini yükleyebilir ya da hazır temaları kullanabilirsin.
                            </p>
                          </div>

                          <input
                            ref={avatarInputRef}
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/gif"
                            onChange={(e) => void handleUploadMainAvatar(e)}
                            className="hidden"
                          />
                          <input
                            ref={bannerInputRef}
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/gif"
                            onChange={(e) => void handleUploadMainBanner(e)}
                            className="hidden"
                          />

                          {/* Profil Fotoğrafı */}
                          <div className="space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-[var(--orb-text-primary)]">
                                Profil Fotoğrafı
                              </span>
                              <div className="flex items-center gap-2">
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  leftIcon={Upload}
                                  loading={avatarUploading}
                                  onClick={() => avatarInputRef.current?.click()}
                                >
                                  {avatarUploading ? 'Hazırlanıyor...' : 'Fotoğraf Yükle'}
                                </Button>
                                {customAvatarUrl && (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    leftIcon={Trash2}
                                    onClick={() => setCustomAvatarUrl('')}
                                    className="text-[var(--orb-danger-text)]"
                                  >
                                    Kaldır
                                  </Button>
                                )}
                              </div>
                            </div>

                            <div className="grid grid-cols-4 gap-2">
                              {(['eclipse', 'horizon', 'acoustics', 'monogram'] as const).map((id) => {
                                const selected = !customAvatarUrl && avatarId === id;
                                return (
                                  <button
                                    key={id}
                                    type="button"
                                    onClick={() => {
                                      setCustomAvatarUrl('');
                                      setAvatarId(id);
                                    }}
                                    className={`p-2 rounded-[var(--orb-radius-lg)] border flex flex-col items-center gap-1.5 cursor-pointer transition-colors ${
                                      selected
                                        ? 'border-[var(--orb-accent)] bg-[var(--orb-accent-soft)]'
                                        : 'border-[var(--orb-border-subtle)] bg-[var(--orb-bg-primary)]/40 hover:bg-[var(--orb-bg-hover)]'
                                    }`}
                                  >
                                    <OrbitAvatar
                                      avatarId={id}
                                      displayName={displayName || profile.displayName}
                                      size="sm"
                                      frame={avatarFrame}
                                      decoration={avatarDecoration}
                                    />
                                    <span className="text-[11px] text-[var(--orb-text-muted)]">
                                      {id === 'monogram' ? 'Baş Harf' : ORBIT_AVATAR_ASSETS[id].label}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {/* Profil Afişi */}
                          <div className="space-y-2.5 pt-2 border-t border-[var(--orb-divider)]">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-[var(--orb-text-primary)]">
                                Profil Afişi (Banner)
                              </span>
                              <div className="flex items-center gap-2">
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  leftIcon={ImageIcon}
                                  loading={bannerUploading}
                                  onClick={() => bannerInputRef.current?.click()}
                                >
                                  {bannerUploading ? 'Hazırlanıyor...' : 'Özel Afiş Yükle'}
                                </Button>
                                {customBannerUrl && (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    leftIcon={Trash2}
                                    onClick={() => setCustomBannerUrl('')}
                                    className="text-[var(--orb-danger-text)]"
                                  >
                                    Kaldır
                                  </Button>
                                )}
                              </div>
                            </div>

                            <div className="grid grid-cols-5 gap-1.5">
                              {ORBIT_BANNER_PRESETS.map((b) => {
                                const selected = !customBannerUrl && bannerStyle === b.id;
                                return (
                                  <button
                                    key={b.id}
                                    type="button"
                                    onClick={() => {
                                      setCustomBannerUrl('');
                                      setBannerStyle(b.id);
                                    }}
                                    className={`rounded-[var(--orb-radius-md)] p-1 border text-center cursor-pointer transition-colors ${
                                      selected
                                        ? 'border-[var(--orb-accent)] bg-[var(--orb-accent-soft)]'
                                        : 'border-[var(--orb-border-subtle)] bg-[var(--orb-bg-primary)]/40 hover:bg-[var(--orb-bg-hover)]'
                                    }`}
                                  >
                                    <div className={`h-5 rounded bg-gradient-to-r ${b.grad}`} />
                                    <span className="text-[11px] text-[var(--orb-text-muted)] block mt-1 truncate">
                                      {b.label}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </Card>

                        {/* 3. Kimlik & Hakkında */}
                        <Card padding="md" surface="dock" className="space-y-4">
                          <div className="border-b border-[var(--orb-divider)] pb-2.5">
                            <h3 className="text-sm font-bold text-[var(--orb-text-primary)]">
                              Kimlik ve Hakkında
                            </h3>
                            <p className="text-xs text-[var(--orb-text-muted)]">
                              Görünen adın, yazı stilin, kullanıcı adın ve biyografin.
                            </p>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="relative">
                              <Input
                                label="Görünen Ad"
                                type="text"
                                maxLength={32}
                                value={displayName}
                                onChange={(e) => setDisplayName(e.target.value)}
                                className="pr-9"
                              />
                              {displayName && (
                                <button
                                  type="button"
                                  onClick={() => setDisplayName('')}
                                  aria-label="Görünen adı temizle"
                                  className="absolute right-2.5 bottom-2 p-1 text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] cursor-pointer"
                                >
                                  <Icon icon={X} size="sm" />
                                </button>
                              )}
                            </div>

                            <Input
                              label="Kullanıcı Adı"
                              type="text"
                              maxLength={24}
                              value={username}
                              onChange={(e) => setUsername(normalizeUsernameInput(e.target.value))}
                              className="font-mono"
                            />
                          </div>

                          <Input
                            label="Hitaplar / Unvan"
                            type="text"
                            maxLength={32}
                            value={pronouns}
                            onChange={(e) => setPronouns(e.target.value)}
                            placeholder="Örn. Tasarımcı, Geliştirici veya he/they"
                          />

                          <Textarea
                            label="Biyografi"
                            rows={3}
                            maxLength={ORBIT_LIMITS.BIO_MAX}
                            value={bio}
                            onChange={(e) => setBio(e.target.value)}
                            placeholder="Kendinden, ilgi alanlarından veya projelerinden kısaca bahset..."
                          />

                          {/* Görünen Ad Stilleri */}
                          <div className="space-y-1.5 pt-1">
                            <div className="flex items-center justify-between">
                              <span className="block text-xs font-semibold text-[var(--orb-text-muted)]">
                                Görünen Ad Stili
                              </span>
                              <Badge tone="accent" size="sm">
                                {ORBIT_DISPLAY_NAME_STYLES.find((s) => s.id === displayNameStyle)
                                  ?.label || 'Standart'}
                              </Badge>
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                              {ORBIT_DISPLAY_NAME_STYLES.map((st) => {
                                const selected = displayNameStyle === st.id;
                                return (
                                  <button
                                    key={st.id}
                                    type="button"
                                    onClick={() => setDisplayNameStyle(st.id)}
                                    className={`px-3 py-2 rounded-[var(--orb-radius-lg)] border text-left transition-colors cursor-pointer ${
                                      selected
                                        ? 'border-[var(--orb-accent)] bg-[var(--orb-accent-soft)]'
                                        : 'border-[var(--orb-border-subtle)] bg-[var(--orb-bg-primary)]/40 hover:bg-[var(--orb-bg-hover)]'
                                    }`}
                                  >
                                    <p className="text-xs font-bold truncate">
                                      <OrbitDisplayName
                                        name={displayName || profile.displayName}
                                        styleId={st.id}
                                      />
                                    </p>
                                    <p className="text-[11px] text-[var(--orb-text-muted)] truncate mt-0.5">
                                      {st.label}
                                    </p>
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {/* Sunucu Etiketi */}
                          <div className="space-y-1.5 pt-1">
                            <span className="block text-xs font-semibold text-[var(--orb-text-muted)]">
                              Sunucu Etiketi (En fazla 5 harf veya sayı)
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setTagDraft(normalizeServerTagInput(serverTagLabel));
                                setTagDraftError(null);
                                setTagModalOpen(true);
                              }}
                              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-[var(--orb-radius-lg)] bg-[var(--orb-bg-primary)]/40 border border-[var(--orb-border-subtle)] hover:bg-[var(--orb-bg-hover)] flex items-center justify-between gap-2 cursor-pointer"
                            >
                              <span className="inline-flex items-center gap-2 text-xs font-medium text-[var(--orb-text-primary)]">
                                <Icon icon={Tag} size="sm" tone="accent" />
                                <span>
                                  {serverTagLabel ? 'Seçili etiket:' : 'Bir sunucu etiketi belirle'}
                                </span>
                                {serverTagLabel && (
                                  <Badge tone="accent" size="sm" className="font-mono tracking-wider uppercase">
                                    {serverTagLabel}
                                  </Badge>
                                )}
                              </span>
                              <Icon icon={ChevronRight} size="sm" tone="muted" />
                            </button>
                          </div>
                        </Card>

                        {/* 4. Görünüm Kozmetikleri & Rozetler */}
                        <Card padding="md" surface="dock" className="space-y-4">
                          <div className="border-b border-[var(--orb-divider)] pb-2.5">
                            <h3 className="text-sm font-bold text-[var(--orb-text-primary)]">
                              Görünüm Kozmetikleri ve Rozetler
                            </h3>
                            <p className="text-xs text-[var(--orb-text-muted)]">
                              Çerçeve, dekorasyon, afiş efekti ve isim plakası özelleştirmeleri.
                            </p>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="space-y-1.5">
                              <span className="block text-xs font-semibold text-[var(--orb-text-muted)]">
                                Avatar Dekorasyonu
                              </span>
                              <div className="grid grid-cols-2 gap-1.5">
                                {ORBIT_AVATAR_DECORATION_PRESETS.map((d) => (
                                  <Button
                                    key={d.id}
                                    type="button"
                                    variant={avatarDecoration === d.id ? 'primary' : 'secondary'}
                                    size="sm"
                                    onClick={() => setAvatarDecoration(d.id)}
                                  >
                                    {d.label}
                                  </Button>
                                ))}
                              </div>
                            </div>

                            <div className="space-y-1.5">
                              <span className="block text-xs font-semibold text-[var(--orb-text-muted)]">
                                Profil Efekti
                              </span>
                              <div className="grid grid-cols-2 gap-1.5">
                                {ORBIT_PROFILE_EFFECT_PRESETS.map((ef) => (
                                  <Button
                                    key={ef.id}
                                    type="button"
                                    variant={profileEffect === ef.id ? 'primary' : 'secondary'}
                                    size="sm"
                                    onClick={() => setProfileEffect(ef.id)}
                                  >
                                    {ef.label}
                                  </Button>
                                ))}
                              </div>
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <span className="block text-xs font-semibold text-[var(--orb-text-muted)]">
                              Profil Çerçeveleri
                            </span>
                            <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                              {ORBIT_AVATAR_FRAME_PRESETS.map((f) => (
                                <Button
                                  key={f.id}
                                  type="button"
                                  variant={avatarFrame === f.id ? 'primary' : 'secondary'}
                                  size="sm"
                                  onClick={() => setAvatarFrame(f.id)}
                                >
                                  {f.label}
                                </Button>
                              ))}
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <span className="block text-xs font-semibold text-[var(--orb-text-muted)]">
                              İsim Plakası
                            </span>
                            <div className="grid grid-cols-2 gap-2">
                              {ORBIT_NAMEPLATE_PRESETS.map((np) => {
                                const selected = nameplateStyle === np.id;
                                return (
                                  <button
                                    key={np.id}
                                    type="button"
                                    onClick={() => setNameplateStyle(np.id)}
                                    className={`relative h-12 rounded-[var(--orb-radius-lg)] border overflow-hidden px-3 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors ${
                                      selected
                                        ? 'border-[var(--orb-accent)] ring-1 ring-[var(--orb-focus-ring)]'
                                        : 'border-[var(--orb-border-subtle)] bg-[var(--orb-bg-primary)]/40 hover:bg-[var(--orb-bg-hover)]'
                                    }`}
                                  >
                                    {np.id !== 'none' && <OrbitNameplateBackdrop styleId={np.id} />}
                                    <span
                                      className={`relative z-10 text-xs font-semibold truncate ${
                                        np.id === 'none'
                                          ? 'text-[var(--orb-text-primary)]'
                                          : 'text-white'
                                      }`}
                                    >
                                      {np.label}
                                    </span>
                                    {selected && (
                                      <Icon
                                        icon={Check}
                                        size="sm"
                                        tone={np.id === 'none' ? 'accent' : 'onAccent'}
                                        className="relative z-10 shrink-0"
                                      />
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          <div className="pt-2 border-t border-[var(--orb-divider)] divide-y divide-[var(--orb-divider)]">
                            <Switch
                              label="Rozetleri Göster"
                              description="Profil kartında Beta ve NOVA rozetlerini görünür kıl."
                              checked={showBadges}
                              onChange={setShowBadges}
                            />
                            <div className="pt-3 flex items-center justify-between gap-3">
                              <div className="min-w-0">
                                <p className="text-sm font-medium text-[var(--orb-text-primary)]">
                                  İstek Listesi Öğeleri
                                </p>
                                <p className="text-xs text-[var(--orb-text-muted)]">
                                  Profilinin İstek Listesi sekmesinde{' '}
                                  {profile.wishlistIds?.length || 0} kozmetik öğe bulunuyor.
                                </p>
                              </div>
                              {(profile.wishlistIds?.length || 0) > 0 && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={() =>
                                    void updateUserEconomyOrCosmetic(profile.uid, { wishlistIds: [] })
                                  }
                                  className="text-[var(--orb-danger-text)]"
                                >
                                  Listeyi Temizle
                                </Button>
                              )}
                            </div>
                          </div>
                        </Card>

                        {profileNotice && (
                          <div
                            role="status"
                            className="rounded-[var(--orb-radius-lg)] border border-[var(--orb-border-subtle)] bg-[var(--orb-accent-soft)] px-3.5 py-2.5 text-xs font-medium text-[var(--orb-accent-text)]"
                          >
                            {profileNotice}
                          </div>
                        )}

                        <Button type="submit" variant="primary" size="lg" fullWidth loading={profileSaving}>
                          {profileSaving ? 'Kaydediliyor...' : 'Profil Değişikliklerini Kaydet'}
                        </Button>
                      </form>
                    )}

                    {/* Sunucu başına profiller */}
                    {profileTab === 'server' && selectedServerObj && (
                      <form onSubmit={handleSaveServerProfile} className="space-y-5">
                        <button
                          type="button"
                          onClick={() => {
                            setServerPickerQuery('');
                            setServerPickerOpen(true);
                          }}
                          className="w-full px-3.5 py-2.5 rounded-[var(--orb-radius-lg)] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] hover:bg-[var(--orb-bg-hover)] flex items-center justify-between gap-3 cursor-pointer"
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            {selectedServerObj.iconUrl ? (
                              <img
                                src={selectedServerObj.iconUrl}
                                alt={selectedServerObj.name}
                                referrerPolicy="no-referrer"
                                className="w-7 h-7 rounded-[var(--orb-radius-md)] object-cover border border-[var(--orb-border-subtle)] shrink-0"
                              />
                            ) : (
                              <span
                                className={`w-7 h-7 rounded-[var(--orb-radius-md)] bg-gradient-to-br ${selectedServerObj.iconColor} flex items-center justify-center text-[11px] font-bold text-white shrink-0`}
                              >
                                {selectedServerObj.initials}
                              </span>
                            )}
                            <span className="text-sm font-semibold text-[var(--orb-text-primary)] truncate">
                              {selectedServerObj.name}
                            </span>
                          </span>
                          <span className="inline-flex items-center gap-1.5 text-xs text-[var(--orb-text-muted)]">
                            <span>Sunucu Değiştir</span>
                            <Icon icon={ChevronRight} size="sm" tone="muted" />
                          </span>
                        </button>

                        {/* Sunucu Profili Canlı Önizleme */}
                        <Card padding="none" surface="dock" className="overflow-hidden border border-[var(--orb-border-subtle)]">
                          <div
                            className={`relative h-24 bg-gradient-to-r ${getBannerGradient(
                              serverBannerStyle || bannerStyle
                            )} overflow-hidden`}
                          >
                            {(serverBannerUrl || customBannerUrl) && (
                              <img
                                src={serverBannerUrl || customBannerUrl}
                                alt={`${selectedServerObj.name} sunucu profil afişi`}
                                referrerPolicy="no-referrer"
                                className="absolute inset-0 w-full h-full object-cover"
                              />
                            )}
                            <OrbitProfileEffectOverlay effectId={profileEffect} />
                            <div
                              aria-hidden="true"
                              className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent"
                            />
                          </div>
                          <div className="px-4 pb-4 -mt-8 relative z-10 space-y-2">
                            <div className="flex items-end gap-3 min-w-0">
                              <div className="rounded-[var(--orb-radius-xl)] p-1 bg-[var(--orb-bg-primary)] shadow-[var(--orb-shadow-2)] shrink-0">
                                <OrbitAvatar
                                  avatarId={serverAvatarId}
                                  customUrl={serverAvatarUrl || customAvatarUrl}
                                  displayName={serverNickname.trim() || profile.displayName}
                                  size="lg"
                                  frame={serverFrame !== 'none' ? serverFrame : avatarFrame}
                                  decoration={
                                    serverDecoration !== 'none'
                                      ? serverDecoration
                                      : avatarDecoration
                                  }
                                />
                              </div>
                              <div className="pb-0.5 min-w-0">
                                <p className="text-sm font-bold text-[var(--orb-text-primary)] truncate">
                                  <OrbitDisplayName
                                    name={serverNickname.trim() || profile.displayName}
                                    styleId={
                                      serverDisplayNameStyle !== 'default'
                                        ? serverDisplayNameStyle
                                        : displayNameStyle
                                    }
                                  />
                                </p>
                                <p className="text-xs font-mono text-[var(--orb-text-muted)] truncate">
                                  @{profile.username}
                                  {(serverPronouns.trim() || pronouns.trim())
                                    ? ` · ${serverPronouns.trim() || pronouns.trim()}`
                                    : ''}
                                </p>
                              </div>
                            </div>
                          </div>
                        </Card>

                        {serverProfileLoading ? (
                          <Card padding="md" surface="dock" className="text-center">
                            <p className="text-xs text-[var(--orb-text-muted)]">
                              Sunucu profili yükleniyor...
                            </p>
                          </Card>
                        ) : (
                          <>
                            <input
                              ref={serverAvatarInputRef}
                              type="file"
                              accept="image/png,image/jpeg,image/webp,image/gif"
                              onChange={(e) => void handleUploadServerAvatar(e)}
                              className="hidden"
                            />
                            <input
                              ref={serverBannerInputRef}
                              type="file"
                              accept="image/png,image/jpeg,image/webp,image/gif"
                              onChange={(e) => void handleUploadServerBanner(e)}
                              className="hidden"
                            />

                            {/* Sunucu Fotoğraf & Afişi */}
                            <Card padding="md" surface="dock" className="space-y-4">
                              <div className="border-b border-[var(--orb-divider)] pb-2">
                                <h3 className="text-sm font-bold text-[var(--orb-text-primary)]">
                                  Sunucuya Özel Fotoğraf ve Afiş
                                </h3>
                                <p className="text-xs text-[var(--orb-text-muted)]">
                                  Yalnızca {selectedServerObj.name} sunucusunda görünecek özel görseller yükle.
                                </p>
                              </div>

                              <div className="space-y-2">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="text-xs font-semibold text-[var(--orb-text-primary)]">
                                    Sunucu Avatarı
                                  </span>
                                  <div className="flex items-center gap-2">
                                    <Button
                                      type="button"
                                      variant="secondary"
                                      size="sm"
                                      leftIcon={Upload}
                                      loading={serverAvatarUploading}
                                      onClick={() => serverAvatarInputRef.current?.click()}
                                    >
                                      {serverAvatarUploading ? 'Yükleniyor...' : 'Fotoğraf Yükle'}
                                    </Button>
                                    {serverAvatarUrl && (
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        leftIcon={Trash2}
                                        onClick={() => setServerAvatarUrl('')}
                                        className="text-[var(--orb-danger-text)]"
                                      >
                                        Kaldır
                                      </Button>
                                    )}
                                  </div>
                                </div>

                                <div className="grid grid-cols-4 gap-2">
                                  {(['eclipse', 'horizon', 'acoustics', 'monogram'] as const).map(
                                    (id) => (
                                      <button
                                        key={id}
                                        type="button"
                                        onClick={() => {
                                          setServerAvatarUrl('');
                                          setServerAvatarId(id);
                                        }}
                                        className={`p-2 rounded-[var(--orb-radius-lg)] border flex flex-col items-center gap-1.5 cursor-pointer ${
                                          !serverAvatarUrl && serverAvatarId === id
                                            ? 'border-[var(--orb-accent)] bg-[var(--orb-accent-soft)]'
                                            : 'border-[var(--orb-border-subtle)] bg-[var(--orb-bg-primary)]/40 hover:bg-[var(--orb-bg-hover)]'
                                        }`}
                                      >
                                        <OrbitAvatar
                                          avatarId={id}
                                          displayName={serverNickname.trim() || profile.displayName}
                                          size="sm"
                                        />
                                        <span className="text-[11px] text-[var(--orb-text-muted)]">
                                          {id === 'monogram'
                                            ? 'Baş Harf'
                                            : ORBIT_AVATAR_ASSETS[id].label}
                                        </span>
                                      </button>
                                    )
                                  )}
                                </div>
                              </div>

                              <div className="space-y-2 pt-2 border-t border-[var(--orb-divider)]">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="text-xs font-semibold text-[var(--orb-text-primary)]">
                                    Sunucu Profil Afişi
                                  </span>
                                  <div className="flex items-center gap-2">
                                    <Button
                                      type="button"
                                      variant="secondary"
                                      size="sm"
                                      leftIcon={ImageIcon}
                                      loading={serverBannerUploading}
                                      onClick={() => serverBannerInputRef.current?.click()}
                                    >
                                      {serverBannerUploading ? 'Yükleniyor...' : 'Afiş Yükle'}
                                    </Button>
                                    {serverBannerUrl && (
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        leftIcon={Trash2}
                                        onClick={() => setServerBannerUrl('')}
                                        className="text-[var(--orb-danger-text)]"
                                      >
                                        Kaldır
                                      </Button>
                                    )}
                                  </div>
                                </div>

                                <div className="grid grid-cols-5 gap-1.5">
                                  {ORBIT_BANNER_PRESETS.map((b) => (
                                    <button
                                      key={b.id}
                                      type="button"
                                      onClick={() => {
                                        setServerBannerUrl('');
                                        setServerBannerStyle(
                                          serverBannerStyle === b.id ? '' : b.id
                                        );
                                      }}
                                      className={`rounded-[var(--orb-radius-md)] p-1 border text-center cursor-pointer ${
                                        !serverBannerUrl && serverBannerStyle === b.id
                                          ? 'border-[var(--orb-accent)] bg-[var(--orb-accent-soft)]'
                                          : 'border-[var(--orb-border-subtle)] bg-[var(--orb-bg-primary)]/40'
                                      }`}
                                    >
                                      <div className={`h-5 rounded bg-gradient-to-r ${b.grad}`} />
                                      <span className="text-[11px] text-[var(--orb-text-muted)] block mt-1 truncate">
                                        {b.label}
                                      </span>
                                    </button>
                                  ))}
                                </div>
                              </div>
                            </Card>

                            {/* Sunucu Kimlik Bilgileri */}
                            <Card padding="md" surface="dock" className="space-y-4">
                              <Input
                                label="Sunucu Takma Adı"
                                type="text"
                                maxLength={32}
                                value={serverNickname}
                                onChange={(e) => setServerNickname(e.target.value)}
                                placeholder={profile.displayName}
                              />

                              <div className="space-y-1.5">
                                <span className="block text-xs font-semibold text-[var(--orb-text-muted)]">
                                  Sunucu İçi Görünen Ad Stili
                                </span>
                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                                  {ORBIT_DISPLAY_NAME_STYLES.map((st) => {
                                    const selected = serverDisplayNameStyle === st.id;
                                    return (
                                      <button
                                        key={st.id}
                                        type="button"
                                        onClick={() => setServerDisplayNameStyle(st.id)}
                                        className={`px-3 py-2 rounded-[var(--orb-radius-lg)] border text-left transition-colors cursor-pointer ${
                                          selected
                                            ? 'border-[var(--orb-accent)] bg-[var(--orb-accent-soft)]'
                                            : 'border-[var(--orb-border-subtle)] bg-[var(--orb-bg-primary)]/40 hover:bg-[var(--orb-bg-hover)]'
                                        }`}
                                      >
                                        <p className="text-xs font-bold truncate">
                                          <OrbitDisplayName
                                            name={serverNickname.trim() || profile.displayName}
                                            styleId={st.id}
                                          />
                                        </p>
                                        <p className="text-[11px] text-[var(--orb-text-muted)] truncate mt-0.5">
                                          {st.id === 'default' ? 'Varsayılan' : st.label}
                                        </p>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>

                              <Input
                                label="Hitaplar"
                                type="text"
                                maxLength={32}
                                value={serverPronouns}
                                onChange={(e) => setServerPronouns(e.target.value)}
                                placeholder={pronouns || 'he/they'}
                                hint="Boş bırakıldığında ana profilindeki hitaplar kullanılır."
                              />

                              <Textarea
                                label="Sunucuya Özel Hakkımda"
                                rows={2}
                                maxLength={160}
                                value={serverBio}
                                onChange={(e) => setServerBio(e.target.value)}
                                placeholder="Bu sunucudaki üyelerin göreceği kısa tanıtım..."
                              />
                            </Card>

                            {/* Sunucu Kozmetikleri */}
                            <Card padding="md" surface="dock" className="space-y-4">
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div className="space-y-1.5">
                                  <span className="block text-xs font-semibold text-[var(--orb-text-muted)]">
                                    Avatar Dekorasyonu
                                  </span>
                                  <div className="grid grid-cols-2 gap-1.5">
                                    {ORBIT_AVATAR_DECORATION_PRESETS.map((d) => (
                                      <Button
                                        key={d.id}
                                        type="button"
                                        variant={serverDecoration === d.id ? 'primary' : 'secondary'}
                                        size="sm"
                                        onClick={() => setServerDecoration(d.id)}
                                      >
                                        {d.id === 'none' ? 'Varsayılan' : d.label}
                                      </Button>
                                    ))}
                                  </div>
                                </div>

                                <div className="space-y-1.5">
                                  <span className="block text-xs font-semibold text-[var(--orb-text-muted)]">
                                    Profil Çerçeveleri
                                  </span>
                                  <div className="grid grid-cols-2 gap-1.5">
                                    {ORBIT_AVATAR_FRAME_PRESETS.slice(0, 4).map((f) => (
                                      <Button
                                        key={f.id}
                                        type="button"
                                        variant={serverFrame === f.id ? 'primary' : 'secondary'}
                                        size="sm"
                                        onClick={() => setServerFrame(f.id)}
                                      >
                                        {f.id === 'none' ? 'Varsayılan' : f.label}
                                      </Button>
                                    ))}
                                  </div>
                                </div>
                              </div>

                              <div className="space-y-1.5">
                                <span className="block text-xs font-semibold text-[var(--orb-text-muted)]">
                                  İsim Plakası
                                </span>
                                <div className="grid grid-cols-2 gap-2">
                                  {ORBIT_NAMEPLATE_PRESETS.map((np) => {
                                    const selected = serverNameplate === np.id;
                                    return (
                                      <button
                                        key={np.id}
                                        type="button"
                                        onClick={() => setServerNameplate(np.id)}
                                        className={`relative h-11 rounded-[var(--orb-radius-lg)] border overflow-hidden px-3 flex items-center justify-between gap-2 text-left cursor-pointer ${
                                          selected
                                            ? 'border-[var(--orb-accent)] ring-1 ring-[var(--orb-focus-ring)]'
                                            : 'border-[var(--orb-border-subtle)] bg-[var(--orb-bg-primary)]/40'
                                        }`}
                                      >
                                        {np.id !== 'none' && (
                                          <OrbitNameplateBackdrop styleId={np.id} />
                                        )}
                                        <span
                                          className={`relative z-10 text-xs font-semibold truncate ${
                                            np.id === 'none'
                                              ? 'text-[var(--orb-text-primary)]'
                                              : 'text-white'
                                          }`}
                                        >
                                          {np.id === 'none' ? 'Varsayılan' : np.label}
                                        </span>
                                        {selected && (
                                          <Icon
                                            icon={Check}
                                            size="sm"
                                            tone={np.id === 'none' ? 'accent' : 'onAccent'}
                                            className="relative z-10 shrink-0"
                                          />
                                        )}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            </Card>

                            {serverProfileNotice && (
                              <div
                                role="status"
                                className="rounded-[var(--orb-radius-lg)] border border-[var(--orb-border-subtle)] bg-[var(--orb-accent-soft)] px-3.5 py-2.5 text-xs font-medium text-[var(--orb-accent-text)]"
                              >
                                {serverProfileNotice}
                              </div>
                            )}

                            <Button
                              type="submit"
                              variant="primary"
                              size="lg"
                              fullWidth
                              loading={serverProfileSaving}
                            >
                              {serverProfileSaving
                                ? 'Kaydediliyor...'
                                : 'Sunucu Profilini Kaydet'}
                            </Button>
                          </>
                        )}
                      </form>
                    )}
                  </div>
                )}

                {page === 'voice' && (
                  <div className="space-y-5">
                    <div className="space-y-1.5">
                      <p className="px-1 text-xs font-semibold text-[var(--orb-text-muted)]">Giriş</p>
                      <Card padding="none" surface="dock" className="divide-y divide-[var(--orb-divider)] overflow-hidden">
                        <button
                          type="button"
                          onClick={() =>
                            void updateSettings((p) => ({
                              ...p,
                              voice: {
                                ...p.voice,
                                inputMode:
                                  p.voice.inputMode === 'voice_activity'
                                    ? 'push_to_talk'
                                    : 'voice_activity',
                              },
                            }))
                          }
                          className="min-h-[44px] w-full px-4 py-3 flex items-center justify-between text-sm hover:bg-[var(--orb-bg-hover)] cursor-pointer"
                        >
                          <span className="font-medium text-[var(--orb-text-primary)]">Giriş Modu</span>
                          <span className="text-xs text-[var(--orb-text-muted)]">
                            {settings.voice.inputMode === 'voice_activity'
                              ? 'Ses Etkinliği'
                              : 'Bas-Konuş'}
                          </span>
                        </button>
                        <Switch
                          label="Otomatik Hassasiyet"
                          checked={settings.voice.autoSensitivity}
                          onChange={(v) =>
                            void updateSettings((p) => ({
                              ...p,
                              voice: { ...p.voice, autoSensitivity: v },
                            }))
                          }
                        />
                        <div className="p-4 space-y-3">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <Select
                              label="Giriş Cihazı (Mikrofon)"
                              size="sm"
                              aria-label="Giriş cihazı seç"
                              value={settings.voice.voiceInputDeviceId || ''}
                              onChange={(e) =>
                                void updateSettings((p) => ({
                                  ...p,
                                  voice: { ...p.voice, voiceInputDeviceId: e.target.value },
                                }))
                              }
                              options={[
                                { value: '', label: 'Varsayılan Mikrofon' },
                                ...inputDevices.map((d) => ({
                                  value: d.deviceId,
                                  label: d.label,
                                })),
                              ]}
                            />
                            <Select
                              label="Çıkış Cihazı (Hoparlör)"
                              size="sm"
                              aria-label="Çıkış cihazı seç"
                              value={settings.voice.voiceOutputDeviceId || ''}
                              onChange={(e) =>
                                void updateSettings((p) => ({
                                  ...p,
                                  voice: { ...p.voice, voiceOutputDeviceId: e.target.value },
                                }))
                              }
                              options={[
                                { value: '', label: 'Varsayılan Çıkış' },
                                ...outputDevices.map((d) => ({
                                  value: d.deviceId,
                                  label: d.label,
                                })),
                              ]}
                            />
                          </div>

                          <div className="flex items-center justify-between pt-1">
                            <span className="text-sm font-medium text-[var(--orb-text-primary)]">
                              Giriş duyarlılığı
                            </span>
                            <Button variant="ghost" size="sm" onClick={handleToggleMicTest}>
                              {micTesting ? 'Testi Durdur' : 'Mikrofonu Test Et'}
                            </Button>
                          </div>
                          <div className="h-2.5 rounded-full bg-[var(--orb-bg-input)] overflow-hidden">
                            <div
                              className="h-full bg-[var(--orb-success)] transition-all duration-100"
                              style={{
                                width: `${micTesting ? liveTestMicLevel : settings.voice.manualSensitivity}%`,
                              }}
                            />
                          </div>
                          {testMicError ? (
                            <p className="text-xs text-[var(--orb-danger-text)]">{testMicError}</p>
                          ) : (
                            <p className="text-xs text-[var(--orb-text-muted)]">
                              Mikrofon duyarlılığını test etmek için konuş. Ölçer dolduğunda Orbit
                              güzel sesini iletiyor demektir.
                            </p>
                          )}
                        </div>
                      </Card>
                    </div>

                    <div className="space-y-1.5">
                      <p className="px-1 text-xs font-semibold text-[var(--orb-text-muted)]">
                        Çıkış &amp; Ses Paneli
                      </p>
                      <Card padding="md" surface="dock" className="space-y-4">
                        <Slider
                          label="Ses seviyesi"
                          value={settings.voice.outputVolume}
                          valueSuffix="%"
                          onChange={(val) =>
                            void updateSettings((p) => ({
                              ...p,
                              voice: { ...p.voice, outputVolume: val },
                            }))
                          }
                        />
                        <div className="pt-2 border-t border-[var(--orb-divider)]">
                          <Slider
                            label="Ses Paneli Ses Seviyesi"
                            value={settings.voice.soundboardVolume}
                            valueSuffix="%"
                            onChange={(val) =>
                              void updateSettings((p) => ({
                                ...p,
                                voice: { ...p.voice, soundboardVolume: val },
                              }))
                            }
                          />
                        </div>
                      </Card>
                    </div>

                    <RadioGroup
                      label="Gürültü Azaltma"
                      value={settings.voice.noiseSuppression}
                      onChange={(v) =>
                        void updateSettings((p) => ({
                          ...p,
                          voice: {
                            ...p.voice,
                            noiseSuppression: v as typeof p.voice.noiseSuppression,
                          },
                        }))
                      }
                      options={[
                        { value: 'krisp', label: 'Krisp' },
                        { value: 'standard', label: 'Standart' },
                        { value: 'none', label: 'Yok' },
                      ]}
                    />

                    <div className="space-y-1.5">
                      <p className="px-1 text-xs font-semibold text-[var(--orb-text-muted)]">
                        Ses İşleme &amp; Yayın
                      </p>
                      <Card padding="none" surface="dock" className="divide-y divide-[var(--orb-divider)] overflow-hidden">
                        <Switch
                          label="Yankı Engelleme"
                          checked={settings.voice.echoCancellation}
                          onChange={(v) =>
                            void updateSettings((p) => ({
                              ...p,
                              voice: { ...p.voice, echoCancellation: v },
                            }))
                          }
                        />
                        <Switch
                          label="Yayın Kısma"
                          description="İnsanlar konuşurken yayın sesini otomatik olarak azalt."
                          checked={settings.voice.streamDucking}
                          onChange={(v) =>
                            void updateSettings((p) => ({
                              ...p,
                              voice: { ...p.voice, streamDucking: v },
                            }))
                          }
                        />
                        <Switch
                          label="Otomatik Kazanç Kontrolü"
                          description="Mikrofon ses seviyesini temiz ve tutarlı tutacak şekilde otomatik olarak ayarla."
                          checked={settings.voice.autoGainControl}
                          onChange={(v) =>
                            void updateSettings((p) => ({
                              ...p,
                              voice: { ...p.voice, autoGainControl: v },
                            }))
                          }
                        />
                        <Switch
                          label="Gelişmiş Ses Etkinliği"
                          description="Otomatik giriş duyarlılığı sesini tespit edemiyorsa bunu kapatmak işe yarayabilir."
                          checked={settings.voice.advancedVoiceActivity}
                          onChange={(v) =>
                            void updateSettings((p) => ({
                              ...p,
                              voice: { ...p.voice, advancedVoiceActivity: v },
                            }))
                          }
                        />
                        <Switch
                          label="Yayın Ön İzlemelerini Gizle"
                          description="Kullanıcılar katılmadan önce yayının ön izlemesini göremez."
                          checked={settings.voice.hideStreamPreviews}
                          onChange={(v) =>
                            void updateSettings((p) => ({
                              ...p,
                              voice: { ...p.voice, hideStreamPreviews: v },
                            }))
                          }
                        />
                      </Card>
                    </div>
                  </div>
                )}

                {page === 'appearance' && (
                  <div className="space-y-5">
                    <div className="space-y-2">
                      <p className="px-1 text-xs font-semibold text-[var(--orb-text-muted)]">Tema</p>
                      <Card padding="none" surface="dock" className="divide-y divide-[var(--orb-divider)] overflow-hidden">
                        <Switch
                          label="Cihaz Temasıyla Aynı"
                          description="Cihazının açık veya koyu moduna uyum sağla."
                          checked={settings.appearance.sameAsDevice}
                          onChange={(v) =>
                            void updateSettings((p) => ({
                              ...p,
                              appearance: { ...p.appearance, sameAsDevice: v },
                            }))
                          }
                        />
                      </Card>
                      <RadioGroup
                        value={settings.appearance.sameAsDevice ? '' : settings.appearance.theme}
                        onChange={(nextTheme) =>
                          void updateSettings((p) => ({
                            ...p,
                            appearance: {
                              ...p.appearance,
                              sameAsDevice: false,
                              theme: nextTheme as OrbitThemeMode,
                            },
                          }))
                        }
                        options={[
                          { value: 'dark', label: 'Koyu' },
                          { value: 'midnight', label: 'Gece (OLED)' },
                          { value: 'light', label: 'Açık' },
                        ]}
                      />
                      <Card padding="none" surface="dock" className="overflow-hidden">
                        <Switch
                          label="Oturumlar arasında senkronize et."
                          description="Bunu açmak seçtiğin temayı masaüstü ve tarayıcı dahil tüm istemcilerde geçerli kılar."
                          checked={settings.appearance.syncAcrossSessions}
                          onChange={(v) =>
                            void updateSettings((p) => ({
                              ...p,
                              appearance: { ...p.appearance, syncAcrossSessions: v },
                            }))
                          }
                        />
                      </Card>
                    </div>

                    <RadioGroup
                      label="DM Listesi Mesaj Ön İzlemeleri"
                      value={settings.appearance.dmPreviewMode}
                      onChange={(v) =>
                        void updateSettings((p) => ({
                          ...p,
                          appearance: {
                            ...p.appearance,
                            dmPreviewMode: v as typeof p.appearance.dmPreviewMode,
                          },
                        }))
                      }
                      options={[
                        { value: 'all', label: 'Bütün Mesajlar' },
                        { value: 'unread', label: "Yalnızca Okunmamış DM'ler" },
                        { value: 'none', label: 'Yok' },
                      ]}
                    />

                    <Card padding="none" surface="dock" className="divide-y divide-[var(--orb-divider)] overflow-hidden">
                      <Switch
                        label="Otomatik tamamlama sonuçlarında oyunları göster"
                        checked={settings.appearance.showGamesInAutocomplete}
                        onChange={(v) =>
                          void updateSettings((p) => ({
                            ...p,
                            appearance: { ...p.appearance, showGamesInAutocomplete: v },
                          }))
                        }
                      />
                      <Switch
                        label="Favoriler sunucusunu göster"
                        checked={settings.appearance.showFavoritesServer}
                        onChange={(v) =>
                          void updateSettings((p) => ({
                            ...p,
                            appearance: { ...p.appearance, showFavoritesServer: v },
                          }))
                        }
                      />
                      <Switch
                        label="DM Listesi Etkinlik Kartları"
                        checked={settings.appearance.showDmActivityCards}
                        onChange={(v) =>
                          void updateSettings((p) => ({
                            ...p,
                            appearance: { ...p.appearance, showDmActivityCards: v },
                          }))
                        }
                      />
                    </Card>
                  </div>
                )}

                {page === 'chat' && (
                  <div className="space-y-5">
                    <Card padding="none" surface="dock" className="divide-y divide-[var(--orb-divider)] overflow-hidden">
                      <Switch
                        label="Sohbette bağlantı olarak paylaşıldığında görselleri göster"
                        checked={settings.chat.showLinkedMedia}
                        onChange={(v) =>
                          void updateSettings((p) => ({
                            ...p,
                            chat: { ...p.chat, showLinkedMedia: v },
                          }))
                        }
                      />
                      <Switch
                        label="Doğrudan Orbit'e yüklendiğinde görselleri göster"
                        checked={settings.chat.showUploadedMedia}
                        onChange={(v) =>
                          void updateSettings((p) => ({
                            ...p,
                            chat: { ...p.chat, showUploadedMedia: v },
                          }))
                        }
                      />
                      <Switch
                        label="Görsel açıklamaları ile"
                        description="Ekran okuyucular için görselleri tanımlamak amacıyla kullanılır."
                        checked={settings.chat.showImageDescriptions}
                        onChange={(v) =>
                          void updateSettings((p) => ({
                            ...p,
                            chat: { ...p.chat, showImageDescriptions: v },
                          }))
                        }
                      />
                      <Switch
                        label="Cihaza kaydet"
                        checked={settings.chat.saveCameraToDevice}
                        onChange={(v) =>
                          void updateSettings((p) => ({
                            ...p,
                            chat: { ...p.chat, saveCameraToDevice: v },
                          }))
                        }
                      />
                    </Card>

                    <RadioGroup
                      label="Video Yüklemeleri"
                      value={settings.chat.videoUploadQuality}
                      onChange={(v) =>
                        void updateSettings((p) => ({
                          ...p,
                          chat: { ...p.chat, videoUploadQuality: v as typeof p.chat.videoUploadQuality },
                        }))
                      }
                      options={[
                        { value: 'best', label: 'En İyi Kalite' },
                        { value: 'standard', label: 'Standart (önerilen)' },
                        { value: 'saver', label: 'Veri Tasarrufu' },
                      ]}
                    />

                    <Card padding="none" surface="dock" className="divide-y divide-[var(--orb-divider)] overflow-hidden">
                      <Switch
                        label="Veri Tasarrufu Modu"
                        checked={settings.chat.dataSaverMode}
                        onChange={(v) =>
                          void updateSettings((p) => ({
                            ...p,
                            chat: { ...p.chat, dataSaverMode: v },
                          }))
                        }
                      />
                      <Switch
                        label="Eklemeleri ve bağlantı ön izlemelerini göster"
                        checked={settings.chat.showEmbeds}
                        onChange={(v) =>
                          void updateSettings((p) => ({
                            ...p,
                            chat: { ...p.chat, showEmbeds: v },
                          }))
                        }
                      />
                      <Switch
                        label="Emoji tepkilerini göster"
                        checked={settings.chat.showEmojiReactions}
                        onChange={(v) =>
                          void updateSettings((p) => ({
                            ...p,
                            chat: { ...p.chat, showEmojiReactions: v },
                          }))
                        }
                      />
                      <Switch
                        label="Mesajındaki ifadeleri otomatik olarak emojiye dönüştür."
                        description="Örneğin :) yazdığında Orbit bunu 🙂 olarak değiştirir."
                        checked={settings.chat.autoConvertEmoticons}
                        onChange={(v) =>
                          void updateSettings((p) => ({
                            ...p,
                            chat: { ...p.chat, autoConvertEmoticons: v },
                          }))
                        }
                      />
                      <Switch
                        label="Yazarken emoji önerilerini göster"
                        checked={settings.chat.showEmojiSuggestions}
                        onChange={(v) =>
                          void updateSettings((p) => ({
                            ...p,
                            chat: { ...p.chat, showEmojiSuggestions: v },
                          }))
                        }
                      />
                    </Card>

                    <RadioGroup
                      label="Spoiler içeriği göster"
                      value={settings.chat.spoilerMode}
                      onChange={(v) =>
                        void updateSettings((p) => ({
                          ...p,
                          chat: { ...p.chat, spoilerMode: v as typeof p.chat.spoilerMode },
                        }))
                      }
                      options={[
                        { value: 'click', label: 'Tıklayınca' },
                        { value: 'always', label: 'Her zaman' },
                        { value: 'moderated', label: 'Moderasyon yaptığım sunucularda' },
                      ]}
                    />

                    <Card padding="none" surface="dock" className="divide-y divide-[var(--orb-divider)] overflow-hidden">
                      <Switch
                        label="Otomatik tamamlamada çıkartmalar"
                        checked={settings.chat.stickersInAutocomplete}
                        onChange={(v) =>
                          void updateSettings((p) => ({
                            ...p,
                            chat: { ...p.chat, stickersInAutocomplete: v },
                          }))
                        }
                      />
                      <Switch
                        label="Mesajlara tepki vermek için çift dokun"
                        checked={settings.chat.doubleTapToReact}
                        onChange={(v) =>
                          void updateSettings((p) => ({
                            ...p,
                            chat: { ...p.chat, doubleTapToReact: v },
                          }))
                        }
                      />
                      <div className="px-4 py-3 flex items-center justify-between">
                        <span className="text-sm font-medium text-[var(--orb-text-primary)]">
                          Çift dokun tepki emojisi
                        </span>
                        <div className="flex gap-1.5">
                          {['❤️', '🔥', '😂', '🪐'].map((em) => (
                            <Button
                              key={em}
                              variant={settings.chat.doubleTapEmoji === em ? 'primary' : 'secondary'}
                              size="sm"
                              onClick={() =>
                                void updateSettings((p) => ({
                                  ...p,
                                  chat: { ...p.chat, doubleTapEmoji: em },
                                }))
                              }
                            >
                              {em}
                            </Button>
                          ))}
                        </div>
                      </div>
                    </Card>
                  </div>
                )}

                {page === 'typing' && (
                  <div className="space-y-5">
                    <Card padding="lg" surface="dock" className="flex items-center justify-center gap-2.5">
                      <span
                        className={`inline-flex items-center gap-1 text-base ${
                          settings.typing.animation === 'pulse'
                            ? 'animate-pulse'
                            : settings.typing.animation === 'bounce'
                              ? 'animate-bounce'
                              : ''
                        }`}
                      >
                        {settings.typing.emojis.map((em, idx) => (
                          <motion.span
                            key={`${idx}-${settings.typing.animation}`}
                            animate={
                              settings.typing.animation === 'orbit'
                                ? {
                                    y: [0, -4, 0],
                                    rotate: [0, 10, -10, 0],
                                  }
                                : undefined
                            }
                            transition={
                              settings.typing.animation === 'orbit'
                                ? {
                                    duration: 1.4,
                                    repeat: Infinity,
                                    delay: idx * 0.16,
                                    ease: 'easeInOut',
                                  }
                                : undefined
                            }
                          >
                            {em}
                          </motion.span>
                        ))}
                      </span>
                      <span className="text-sm text-[var(--orb-text-muted)]">
                        <strong className="text-[var(--orb-text-primary)]">
                          {profile.displayName}
                        </strong>{' '}
                        {settings.typing.formatText}
                      </span>
                    </Card>

                    <div className="space-y-2">
                      <p className="px-1 text-xs font-semibold text-[var(--orb-text-muted)]">
                        Emojiler
                      </p>
                      <div className="grid grid-cols-3 gap-2.5">
                        {settings.typing.emojis.map((em, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setEmojiSlotIdx(emojiSlotIdx === idx ? null : idx)}
                            className={`h-14 rounded-[var(--orb-radius-xl)] bg-[var(--orb-bg-dock)] border text-2xl flex items-center justify-center cursor-pointer transition-colors ${
                              emojiSlotIdx === idx
                                ? 'border-[var(--orb-accent)] ring-1 ring-[var(--orb-focus-ring)]'
                                : 'border-[var(--orb-border-subtle)] hover:bg-[var(--orb-bg-hover)]'
                            }`}
                          >
                            {em}
                          </button>
                        ))}
                      </div>
                      {emojiSlotIdx !== null && (
                        <Card padding="sm" surface="dock" className="flex flex-wrap gap-1.5">
                          {RANDOM_EMOJIS.map((em) => (
                            <button
                              key={em}
                              type="button"
                              onClick={() => {
                                const next: [string, string, string] = [...settings.typing.emojis];
                                next[emojiSlotIdx] = em;
                                void updateSettings((p) => ({
                                  ...p,
                                  typing: { ...p.typing, emojis: next },
                                }));
                                setEmojiSlotIdx(null);
                              }}
                              className="w-10 h-10 rounded-[var(--orb-radius-md)] hover:bg-[var(--orb-bg-hover)] text-lg cursor-pointer"
                            >
                              {em}
                            </button>
                          ))}
                        </Card>
                      )}
                    </div>

                    <Card padding="md" surface="dock" className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-medium text-[var(--orb-text-primary)]">
                        Animasyon
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {(
                          [
                            { id: 'none', label: 'Yok' },
                            { id: 'pulse', label: 'Nabız' },
                            { id: 'orbit', label: 'Yörünge' },
                            { id: 'bounce', label: 'Zıplama' },
                          ] as const
                        ).map((a) => (
                          <Button
                            key={a.id}
                            variant={settings.typing.animation === a.id ? 'primary' : 'secondary'}
                            size="sm"
                            onClick={() =>
                              void updateSettings((p) => ({
                                ...p,
                                typing: { ...p.typing, animation: a.id },
                              }))
                            }
                          >
                            {a.label}
                          </Button>
                        ))}
                      </div>
                    </Card>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between px-1">
                        <p className="text-xs font-semibold text-[var(--orb-text-muted)]">
                          Biçimlendirme
                        </p>
                        <Badge tone="accent" size="sm">
                          5 YENİ
                        </Badge>
                      </div>
                      <RadioGroup
                        value={settings.typing.formatText}
                        onChange={(txt) =>
                          void updateSettings((p) => ({
                            ...p,
                            typing: { ...p.typing, formatText: txt },
                          }))
                        }
                        options={TYPING_FORMAT_PRESETS.map((txt) => ({ value: txt, label: txt }))}
                      />
                    </div>

                    <div className="space-y-2">
                      <Button
                        variant="secondary"
                        size="lg"
                        fullWidth
                        leftIcon={Dices}
                        onClick={() => {
                          const pick = () =>
                            RANDOM_EMOJIS[Math.floor(Math.random() * RANDOM_EMOJIS.length)];
                          const randTxt =
                            TYPING_FORMAT_PRESETS[
                              Math.floor(Math.random() * TYPING_FORMAT_PRESETS.length)
                            ];
                          const animChoices = ['pulse', 'orbit', 'bounce'] as const;
                          const randAnim = animChoices[Math.floor(Math.random() * animChoices.length)];
                          void updateSettings((p) => ({
                            ...p,
                            typing: {
                              emojis: [pick(), pick(), pick()],
                              animation: randAnim,
                              formatText: randTxt,
                            },
                          }));
                        }}
                      >
                        Beni Şaşırt
                      </Button>
                      <Button
                        variant="ghost"
                        size="lg"
                        fullWidth
                        leftIcon={RotateCcw}
                        onClick={() => void resetTypingSettings()}
                      >
                        Sıfırla
                      </Button>
                    </div>
                  </div>
                )}

                {page === 'notifications' && (
                  <div className="space-y-5">
                    <Card padding="lg" surface="dock" className="text-center space-y-3">
                      <div className="w-11 h-11 rounded-full bg-[var(--orb-bg-input)] flex items-center justify-center mx-auto">
                        <Icon
                          icon={settings.notifications.pushEnabled ? Bell : BellOff}
                          size="lg"
                          tone={settings.notifications.pushEnabled ? 'accent' : 'muted'}
                        />
                      </div>
                      <div className="space-y-1">
                        <p className="text-base font-bold text-[var(--orb-text-primary)]">
                          {settings.notifications.pushEnabled
                            ? 'Anlık bildirimler etkin'
                            : 'Bildirimler kapalı'}
                        </p>
                        <p className="text-xs text-[var(--orb-text-muted)]">
                          Anlık Orbit uyarılarını yönetmek için tercihini değiştir.
                        </p>
                      </div>
                      <Button
                        variant="primary"
                        size="md"
                        fullWidth
                        onClick={() =>
                          void updateSettings((p) => ({
                            ...p,
                            notifications: {
                              ...p.notifications,
                              pushEnabled: !p.notifications.pushEnabled,
                            },
                          }))
                        }
                      >
                        {settings.notifications.pushEnabled
                          ? 'Anlık bildirimleri kapat'
                          : 'Anlık bildirimleri aç'}
                      </Button>
                    </Card>

                    <Card padding="none" surface="dock" className="divide-y divide-[var(--orb-divider)] overflow-hidden">
                      <Switch
                        label="Orbit içinde bildirimler al."
                        checked={settings.notifications.inAppNotifications}
                        onChange={(v) =>
                          void updateSettings((p) => ({
                            ...p,
                            notifications: { ...p.notifications, inAppNotifications: v },
                          }))
                        }
                      />
                      <Switch
                        label="Orbit dışında bildirimler al."
                        checked={settings.notifications.systemNotifications}
                        onChange={(v) =>
                          void updateSettings((p) => ({
                            ...p,
                            notifications: { ...p.notifications, systemNotifications: v },
                          }))
                        }
                      />
                      <Switch
                        label="Telefon uygulaması ile çağrıları entegre et."
                        checked={settings.notifications.integratePhoneCalls}
                        onChange={(v) =>
                          void updateSettings((p) => ({
                            ...p,
                            notifications: { ...p.notifications, integratePhoneCalls: v },
                          }))
                        }
                      />
                    </Card>

                    <RadioGroup
                      label="Tepki Bildirimleri"
                      value={settings.notifications.reactionNotifications}
                      onChange={(v) =>
                        void updateSettings((p) => ({
                          ...p,
                          notifications: {
                            ...p.notifications,
                            reactionNotifications: v as typeof p.notifications.reactionNotifications,
                          },
                        }))
                      }
                      options={[
                        { value: 'all', label: 'Tüm Mesajlar' },
                        { value: 'dm', label: 'Sadece Direkt Mesajlar' },
                        { value: 'never', label: 'Asla' },
                      ]}
                    />

                    <Card padding="none" surface="dock" className="divide-y divide-[var(--orb-divider)] overflow-hidden">
                      <Switch
                        label="Arkadaşların yayın yaptığında bildirimler al"
                        checked={settings.notifications.friendStreamAlerts}
                        onChange={(v) =>
                          void updateSettings((p) => ({
                            ...p,
                            notifications: { ...p.notifications, friendStreamAlerts: v },
                          }))
                        }
                      />
                      <Switch
                        label="Arkadaşlık Yıl Dönümü"
                        checked={settings.notifications.friendAnniversaryAlerts}
                        onChange={(v) =>
                          void updateSettings((p) => ({
                            ...p,
                            notifications: { ...p.notifications, friendAnniversaryAlerts: v },
                          }))
                        }
                      />
                      <Switch
                        label="Ses Etkinliği Bildirimleri"
                        checked={settings.notifications.voiceActivityAlerts}
                        onChange={(v) =>
                          void updateSettings((p) => ({
                            ...p,
                            notifications: { ...p.notifications, voiceActivityAlerts: v },
                          }))
                        }
                      />
                      <Switch
                        label="Çevrim İçi Arkadaşlar"
                        checked={settings.notifications.friendsOnlineAlerts}
                        onChange={(v) =>
                          void updateSettings((p) => ({
                            ...p,
                            notifications: { ...p.notifications, friendsOnlineAlerts: v },
                          }))
                        }
                      />
                      <Switch
                        label="Durum Bildirimleri"
                        checked={settings.notifications.statusUpdates}
                        onChange={(v) =>
                          void updateSettings((p) => ({
                            ...p,
                            notifications: { ...p.notifications, statusUpdates: v },
                          }))
                        }
                      />
                      <Switch
                        label="Arkadaş Oyun Etkinliği"
                        checked={settings.notifications.friendGameActivity}
                        onChange={(v) =>
                          void updateSettings((p) => ({
                            ...p,
                            notifications: { ...p.notifications, friendGameActivity: v },
                          }))
                        }
                      />
                      <Switch
                        label="Profil Güncellemeleri"
                        checked={settings.notifications.profileUpdates}
                        onChange={(v) =>
                          void updateSettings((p) => ({
                            ...p,
                            notifications: { ...p.notifications, profileUpdates: v },
                          }))
                        }
                      />
                    </Card>

                    <div className="space-y-2">
                      <p className="px-1 text-xs font-semibold text-[var(--orb-text-muted)]">
                        Sessiz Saatler Zamanlaması
                      </p>
                      <Card padding="none" surface="dock" className="divide-y divide-[var(--orb-divider)] overflow-hidden">
                        <Switch
                          label="Sessiz Saatleri Etkinleştir"
                          description="Belirlenen saat aralığında yeni bildirim uyarılarını ve sesleri susturur."
                          checked={Boolean(settings.notifications.quietHoursEnabled)}
                          onChange={(v) =>
                            void updateSettings((p) => ({
                              ...p,
                              notifications: {
                                ...p.notifications,
                                quietHoursEnabled: v,
                                quietHoursStart: p.notifications.quietHoursStart || '23:00',
                                quietHoursEnd: p.notifications.quietHoursEnd || '08:00',
                              },
                            }))
                          }
                        />
                        {settings.notifications.quietHoursEnabled && (
                          <div className="p-4 grid grid-cols-2 gap-3">
                            <Input
                              label="Başlangıç Saati"
                              type="time"
                              size="sm"
                              value={settings.notifications.quietHoursStart || '23:00'}
                              onChange={(e) =>
                                void updateSettings((p) => ({
                                  ...p,
                                  notifications: {
                                    ...p.notifications,
                                    quietHoursStart: e.target.value,
                                  },
                                }))
                              }
                            />
                            <Input
                              label="Bitiş Saati"
                              type="time"
                              size="sm"
                              value={settings.notifications.quietHoursEnd || '08:00'}
                              onChange={(e) =>
                                void updateSettings((p) => ({
                                  ...p,
                                  notifications: {
                                    ...p.notifications,
                                    quietHoursEnd: e.target.value,
                                  },
                                }))
                              }
                            />
                          </div>
                        )}
                      </Card>
                    </div>
                  </div>
                )}

                {page === 'connections' && (
                  <div className="space-y-5">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between px-1">
                        <p className="text-sm font-bold text-[var(--orb-text-primary)]">
                          Bağlantılar
                        </p>
                        <span className="text-xs text-[var(--orb-accent-text)]">Ekle</span>
                      </div>
                      <p className="text-xs text-[var(--orb-text-muted)] px-1">
                        Diğer platform hesaplarını bağlayarak Orbit profil kartında doğrulanmış
                        bağlantılar sergileyebilirsin.
                      </p>
                      <div className="grid grid-cols-5 gap-2">
                        {(
                          [
                            { id: 'playstation', label: 'PSN' },
                            { id: 'xbox', label: 'Xbox' },
                            { id: 'spotify', label: 'Spotify' },
                            { id: 'steam', label: 'Steam' },
                            { id: 'github', label: 'GitHub' },
                          ] as const
                        ).map((p) => (
                          <Button
                            key={p.id}
                            variant={newConnPlatform === p.id ? 'primary' : 'secondary'}
                            size="sm"
                            onClick={() => setNewConnPlatform(p.id)}
                          >
                            {p.label}
                          </Button>
                        ))}
                      </div>

                      <div className="flex gap-2 pt-1">
                        <Input
                          type="text"
                          size="sm"
                          value={newConnHandle}
                          onChange={(e) => setNewConnHandle(e.target.value)}
                          placeholder={`${newConnPlatform} kullanıcı adı veya linki`}
                        />
                        <Button
                          variant="primary"
                          size="sm"
                          leftIcon={Plus}
                          onClick={() => handleAddConnection(newConnPlatform, newConnHandle)}
                        >
                          Ekle
                        </Button>
                      </div>

                      {settings.connections.length > 0 && (
                        <Card padding="none" surface="dock" className="divide-y divide-[var(--orb-divider)] mt-2 overflow-hidden">
                          {settings.connections.map((c) => (
                            <div key={c.id} className="px-4 py-3 flex items-center justify-between">
                              <div>
                                <p className="text-xs font-semibold text-[var(--orb-text-primary)]">
                                  {c.handle}
                                </p>
                                <p className="text-[11px] text-[var(--orb-text-muted)] uppercase">
                                  {c.platform}
                                </p>
                              </div>
                              <IconButton
                                icon={Trash2}
                                label="Bağlantıyı kaldır"
                                tone="danger"
                                size="sm"
                                onClick={() =>
                                  void updateSettings((p) => ({
                                    ...p,
                                    connections: p.connections.filter((x) => x.id !== c.id),
                                  }))
                                }
                              />
                            </div>
                          ))}
                        </Card>
                      )}
                    </div>

                    <div className="space-y-2">
                      <p className="text-sm font-bold text-[var(--orb-text-primary)] px-1">
                        Yetkili Uygulamalar
                      </p>
                      <p className="text-xs text-[var(--orb-text-muted)] px-1">
                        Bunlara Orbit hesabına erişim izni verdiğin entegrasyonlar dâhildir.
                        İstediğin zaman erişimi iptal edebilirsin.
                      </p>
                      {settings.authorizedApps.length === 0 ? (
                        <Card padding="md" surface="dock" className="text-center">
                          <p className="text-xs text-[var(--orb-text-muted)]">
                            Henüz yetkili uygulama bulunmuyor.
                          </p>
                        </Card>
                      ) : (
                        <Card padding="none" surface="dock" className="divide-y divide-[var(--orb-divider)] overflow-hidden">
                          {settings.authorizedApps.map((app) => (
                            <div
                              key={app.id}
                              className="px-4 py-3.5 flex items-center justify-between gap-3"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <div
                                  className={`w-10 h-10 rounded-[var(--orb-radius-lg)] bg-gradient-to-br ${app.badgeColor} shrink-0`}
                                />
                                <div className="min-w-0">
                                  <p className="text-sm font-semibold text-[var(--orb-text-primary)] truncate">
                                    {app.name}
                                  </p>
                                  <p className="text-xs text-[var(--orb-text-muted)] truncate">
                                    {app.subtitle}
                                  </p>
                                </div>
                              </div>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() =>
                                  void updateSettings((p) => ({
                                    ...p,
                                    authorizedApps: p.authorizedApps.filter((a) => a.id !== app.id),
                                  }))
                                }
                                className="text-[var(--orb-danger-text)]"
                              >
                                İptal Et
                              </Button>
                            </div>
                          ))}
                        </Card>
                      )}
                    </div>
                  </div>
                )}

                {page === 'appIcon' && (
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 px-1">
                        <span className="text-xs font-medium text-[var(--orb-text-muted)]">
                          Sınırlı Süreli
                        </span>
                        <Badge tone="accent" size="sm">
                          BETA ÖZEL
                        </Badge>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void updateSettings((p) => ({ ...p, appIcon: 'aurora_limited' }))
                        }
                        className={`w-full bg-[var(--orb-bg-dock)] border rounded-[var(--orb-radius-xl)] p-4 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                          settings.appIcon === 'aurora_limited'
                            ? 'border-[var(--orb-accent)] ring-1 ring-[var(--orb-focus-ring)]'
                            : 'border-[var(--orb-border-subtle)] hover:bg-[var(--orb-bg-hover)]'
                        }`}
                      >
                        <div className="flex items-center gap-3.5">
                          <OrbitAppIconBadge
                            variant="aurora_limited"
                            sizeClass="w-12 h-12"
                            roundedClass="rounded-[var(--orb-radius-xl)]"
                          />
                          <div className="text-left">
                            <p className="text-sm font-bold text-[var(--orb-text-primary)]">
                              Aurora Nova Teması
                            </p>
                            <p className="text-xs text-[var(--orb-text-muted)]">
                              Kurucu Beta &amp; Nova özel simgesi
                            </p>
                          </div>
                        </div>
                        {settings.appIcon === 'aurora_limited' && (
                          <Icon icon={Check} size="lg" tone="accent" />
                        )}
                      </button>
                    </div>

                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-[var(--orb-text-muted)] px-1">
                        Resmi
                      </p>
                      <Card padding="none" surface="dock" className="divide-y divide-[var(--orb-divider)] overflow-hidden">
                        {(
                          [
                            'mavimor',
                            'rainbow',
                            'midnight_prism',
                            'color_wave',
                            'twilight',
                            'gothic',
                          ] as OrbitAppIconId[]
                        ).map((id) => {
                          const selected = settings.appIcon === id;
                          return (
                            <button
                              key={id}
                              type="button"
                              onClick={() => void updateSettings((p) => ({ ...p, appIcon: id }))}
                              className="w-full px-4 py-3 flex items-center justify-between hover:bg-[var(--orb-bg-hover)] cursor-pointer"
                            >
                              <div className="flex items-center gap-3.5">
                                <OrbitAppIconBadge
                                  variant={id}
                                  sizeClass="w-11 h-11"
                                  roundedClass="rounded-[var(--orb-radius-xl)]"
                                />
                                <span className="text-sm font-medium text-[var(--orb-text-primary)]">
                                  {APP_ICON_META[id].label}
                                </span>
                              </div>
                              <div
                                className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                                  selected
                                    ? 'border-[var(--orb-accent)] bg-[var(--orb-accent)]'
                                    : 'border-[var(--orb-border-strong)]'
                                }`}
                              >
                                {selected && (
                                  <div className="w-2 h-2 rounded-full bg-[var(--orb-text-on-accent)]" />
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </Card>
                    </div>
                  </div>
                )}

                {page === 'advanced' && (
                  <div className="space-y-5">
                    <div className="space-y-2">
                      <p className="px-1 text-xs font-semibold text-[var(--orb-text-muted)]">Genel</p>
                      <Card padding="none" surface="dock" className="overflow-hidden">
                        <Switch
                          label="Geliştirici modu"
                          checked={settings.advanced.developerMode}
                          onChange={(v) =>
                            void updateSettings((p) => ({
                              ...p,
                              advanced: { ...p.advanced, developerMode: v },
                            }))
                          }
                        />
                      </Card>
                      <p className="text-xs text-[var(--orb-text-muted)] px-1">
                        Geliştirici Modu, Orbit API kullanarak uygulamalar yazan kişiler için
                        içerik menüsü kimlik kopyalama öğelerini ortaya çıkarır.
                      </p>
                    </div>

                    <RadioGroup
                      label="LaunchPad"
                      value={settings.advanced.launchPadMode}
                      onChange={(v) =>
                        void updateSettings((p) => ({
                          ...p,
                          advanced: {
                            ...p.advanced,
                            launchPadMode: v as typeof p.advanced.launchPadMode,
                          },
                        }))
                      }
                      options={[
                        {
                          value: 'fullscreen',
                          label: 'Tam Ekran El Hareketi',
                          description:
                            "Orbit genelinde sağdan sola kaydırarak LaunchPad'i etkinleştir.",
                        },
                        {
                          value: 'right_edge',
                          label: 'Sağ Kenar El Hareketi',
                          description: 'Sağ kenardan kaydırarak hızlı gezinme çekmecesini aç.',
                        },
                        {
                          value: 'pull_tab',
                          label: 'Çekilebilir Sekme',
                          description: 'Ekranın sağında kalıcı bir çekilebilir sekme kullan.',
                        },
                        {
                          value: 'disabled',
                          label: 'Devre Dışı',
                          description: "LaunchPad'in kullanılmasını devre dışı bırak.",
                        },
                      ]}
                    />

                    <Card padding="md" surface="dock" className="flex items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <p className="text-sm font-semibold text-[var(--orb-text-primary)]">
                          Tasarım Sistemi Kataloğu
                        </p>
                        <p className="text-xs text-[var(--orb-text-muted)]">
                          Tüm renk token&apos;ları, bileşen varyantları ve WCAG kontrast matrisini
                          incele.
                        </p>
                      </div>
                      <Button variant="secondary" size="sm" leftIcon={Layers} onClick={openDesignCatalog}>
                        Kataloğu Aç
                      </Button>
                    </Card>
                  </div>
                )}

                {page === 'accessibility' && (
                  <Card padding="none" surface="dock" className="divide-y divide-[var(--orb-divider)] overflow-hidden">
                    <Switch
                      label="Azaltılmış Hareketi Etkinleştir"
                      description="Geçiş animasyonlarını sadeleştirir."
                      checked={settings.accessibility.reducedMotion}
                      onChange={(v) =>
                        void updateSettings((p) => ({
                          ...p,
                          accessibility: { ...p.accessibility, reducedMotion: v },
                        }))
                      }
                    />
                    <Switch
                      label="Büyük Yazı Tipi Ölçeği"
                      description="Arayüz metin boyutunu okunabilirlik için artırır."
                      checked={settings.accessibility.largeFontScale}
                      onChange={(v) =>
                        void updateSettings((p) => ({
                          ...p,
                          accessibility: { ...p.accessibility, largeFontScale: v },
                        }))
                      }
                    />
                  </Card>
                )}

                {page === 'language' && (
                  <RadioGroup
                    value={settings.language}
                    onChange={(v) =>
                      void updateSettings((p) => ({ ...p, language: v as 'tr' | 'en' }))
                    }
                    options={[
                      { value: 'tr', label: 'Türkçe (Türkiye)' },
                      { value: 'en', label: 'English (Beta Preview)' },
                    ]}
                  />
                )}

                {page === 'browser' && (
                  <Card padding="none" surface="dock" className="divide-y divide-[var(--orb-divider)] overflow-hidden">
                    <Switch
                      label="Bağlantıları uygulama içinde önizle"
                      checked={settings.browser.openLinksInApp}
                      onChange={(v) =>
                        void updateSettings((p) => ({
                          ...p,
                          browser: { ...p.browser, openLinksInApp: v },
                        }))
                      }
                    />
                    <Switch
                      label="Bağlantı önizlemelerini önceden hazırla"
                      checked={settings.browser.preheatPreviews}
                      onChange={(v) =>
                        void updateSettings((p) => ({
                          ...p,
                          browser: { ...p.browser, preheatPreviews: v },
                        }))
                      }
                    />
                  </Card>
                )}

                {page === 'credits' && <OrbitThanksHall profile={profile} />}

                {(page === 'support' || page === 'whatsNew') && (
                  <div className="space-y-4">
                    <Card padding="lg" surface="dock" className="space-y-3">
                      <div className="inline-flex items-center gap-2 text-[var(--orb-accent-text)] text-xs font-semibold">
                        <Icon icon={page === 'whatsNew' ? Sparkles : Crown} size="sm" tone="accent" />
                        <span>Orbit Beta</span>
                      </div>
                      <h3 className="text-base font-bold text-[var(--orb-text-primary)]">
                        {page === 'support' ? 'Orbit Destek Merkezi' : 'Orbit Beta Yenilikleri'}
                      </h3>
                      {debugNotice && page === 'support' && (
                        <div className="rounded-[var(--orb-radius-md)] border border-[var(--orb-border-subtle)] bg-[var(--orb-success-soft)] p-3 text-xs text-[var(--orb-success-text)]">
                          {debugNotice}
                        </div>
                      )}
                      <p className="text-xs text-[var(--orb-text-muted)] leading-relaxed whitespace-pre-line">
                        {page === 'support'
                          ? 'Herhangi bir sorunla karşılaşırsan Beta Merkezi veya Teşekkürler duvarı üzerinden doğrudan bildirim oluşturabilir, ayrıca doğrudan destek ekibimize ulaşabilirsin. Tüm hata ayıklama paketleri gizlilik için e-posta ve oturum anahtarlarından arındırılarak hazırlanır.'
                          : '• Gelişmiş Profil Özelleştirme (Görünen Ad Stilleri, Avatar Dekorasyonu, Profil Efekti, İsim Plakası, Sunucu Etiketi, Sunucu Başına Profil).\n• Zaman ayarlı Özel Durum ve canlı profil kartı.\n• Özel tarih/saat destekli hatırlatıcılar, alt başlıklar ve kanal bildirim profilleri.\n• Sunucu Takviyesi (ORBS), özel emoji yönetimi ve gelişmiş izin geçersiz kılma matrisi.'}
                      </p>

                      {page === 'support' && (
                        <div className="pt-2 flex flex-wrap gap-2">
                          <Button
                            variant="primary"
                            size="sm"
                            leftIcon={Mail}
                            onClick={() => {
                              window.location.href = `mailto:orbitdestek@gmail.com?subject=${encodeURIComponent(
                                `Orbit Destek Talebi (@${profile.username})`
                              )}`;
                            }}
                          >
                            orbitdestek@gmail.com
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            leftIcon={Copy}
                            onClick={() => {
                              void navigator.clipboard?.writeText('orbitdestek@gmail.com');
                              setDebugNotice('Destek e-posta adresi (orbitdestek@gmail.com) kopyalandı.');
                            }}
                          >
                            E-postayı Kopyala
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={handleSendDebugLogs}
                          >
                            Tanılama Paketi Hazırla
                          </Button>
                        </div>
                      )}
                    </Card>

                    {page === 'support' && (debugPayloadJson || true) && (
                      <Card padding="md" surface="dock" className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-[var(--orb-text-primary)]">
                            Sansürlenmiş Tanılama Günlüğü (JSON)
                          </p>
                          <div className="flex items-center gap-1.5">
                            <Button
                              variant="ghost"
                              size="sm"
                              leftIcon={Copy}
                              onClick={() => {
                                const json = debugPayloadJson || buildRedactedDiagnostics();
                                setDebugPayloadJson(json);
                                void navigator.clipboard?.writeText(json);
                                setDebugNotice('Tanılama JSON verisi panoya kopyalandı.');
                              }}
                            >
                              Kopyala
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              leftIcon={Download}
                              onClick={() => {
                                const json = debugPayloadJson || buildRedactedDiagnostics();
                                setDebugPayloadJson(json);
                                const blob = new Blob([json], { type: 'application/json' });
                                const url = URL.createObjectURL(blob);
                                const a = document.createElement('a');
                                a.href = url;
                                a.download = `orbit-diagnostics-${profile.username}.json`;
                                a.click();
                                URL.revokeObjectURL(url);
                                setDebugNotice('Tanılama JSON dosyası indirildi.');
                              }}
                            >
                              İndir
                            </Button>
                          </div>
                        </div>
                        <pre className="p-3 rounded-[var(--orb-radius-md)] bg-[var(--orb-bg-primary)] border border-[var(--orb-border-subtle)] text-[11px] font-mono text-[var(--orb-text-muted)] overflow-x-auto max-h-44">
                          {debugPayloadJson || buildRedactedDiagnostics()}
                        </pre>
                      </Card>
                    )}
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </motion.div>

      {/* Sunucu Seç Modalı (Sunucu başına profiller - IMG_1822) */}
      <Modal
        open={serverPickerOpen}
        onClose={() => setServerPickerOpen(false)}
        title="Bir sunucu seç"
        size="sm"
      >
        <div className="space-y-3">
          <Input
            size="sm"
            leftIcon={Search}
            value={serverPickerQuery}
            onChange={(e) => setServerPickerQuery(e.target.value)}
            placeholder="Sunucu ara..."
            aria-label="Sunucu ara"
          />
          <Card padding="none" surface="dock" className="divide-y divide-[var(--orb-divider)] max-h-72 overflow-y-auto orbit-scroll">
            {filteredModalServers.map((srv) => {
              const selected = srv.serverId === selectedServerObj?.serverId;
              return (
                <button
                  key={srv.serverId}
                  type="button"
                  onClick={() => {
                    setSelectedServerId(srv.serverId);
                    setServerPickerOpen(false);
                  }}
                  className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-[var(--orb-bg-hover)] cursor-pointer text-left"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    {srv.iconUrl ? (
                      <img
                        src={srv.iconUrl}
                        alt={srv.name}
                        referrerPolicy="no-referrer"
                        className="w-8 h-8 rounded-[var(--orb-radius-md)] object-cover border border-[var(--orb-border-subtle)] shrink-0"
                      />
                    ) : (
                      <span
                        className={`w-8 h-8 rounded-[var(--orb-radius-md)] bg-gradient-to-br ${srv.iconColor} flex items-center justify-center text-xs font-bold text-white shrink-0`}
                      >
                        {srv.initials}
                      </span>
                    )}
                    <span className="text-sm font-medium text-[var(--orb-text-primary)] truncate">
                      {srv.name}
                    </span>
                  </span>
                  {selected && <Icon icon={Check} size="sm" tone="accent" className="shrink-0" />}
                </button>
              );
            })}
          </Card>
        </div>
      </Modal>

      {/* Sunucu Etiketi Seç Modalı */}
      <Modal
        open={tagModalOpen}
        onClose={() => setTagModalOpen(false)}
        title="Sunucu Etiketi Ayarla"
        description="Profil kartında adının yanında görünecek en fazla 5 harf/sayıdan oluşan etiketi yaz veya bir sunucudan seç."
        size="sm"
        footer={
          <div className="w-full flex items-center justify-between gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setServerTagServerId('');
                setServerTagLabel('');
                setTagDraft('');
                setTagDraftError(null);
                setTagModalOpen(false);
              }}
            >
              Etiketi Kaldır
            </Button>
            <div className="flex items-center gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={() => setTagModalOpen(false)}>
                İptal
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => {
                  const clean = normalizeServerTagInput(tagDraft);
                  const err = validateServerTag(clean);
                  if (err) {
                    setTagDraftError(err);
                    return;
                  }
                  setServerTagLabel(clean);
                  setTagModalOpen(false);
                }}
              >
                Uygula
              </Button>
            </div>
          </div>
        }
      >
        <div className="space-y-3.5">
          <Input
            id="profile-server-tag-input"
            label="Etiket Kodu (Maks. 5 Harf / Sayı)"
            type="text"
            maxLength={ORBIT_LIMITS.SERVER_TAG_MAX}
            value={tagDraft}
            onChange={(e) => {
              setTagDraftError(null);
              setTagDraft(normalizeServerTagInput(e.target.value));
            }}
            placeholder="ORBIT veya DEV26"
            hint="2–5 karakter; harf (A-Z) ve sayı (0-9) kullanabilirsin."
            error={tagDraftError || undefined}
            className="font-mono uppercase tracking-wider"
          />

          {joinedServers.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-[var(--orb-text-muted)]">
                Sunucudan Hızlı Doldur
              </p>
              <Card
                padding="none"
                surface="dock"
                className="divide-y divide-[var(--orb-divider)] max-h-60 overflow-y-auto orbit-scroll"
              >
                {joinedServers.map((srv) => {
                  const suggestedTag = buildServerTagFromName(srv.name, srv.initials);
                  const selected = serverTagServerId === srv.serverId && tagDraft === suggestedTag;
                  return (
                    <button
                      key={srv.serverId}
                      type="button"
                      onClick={() => {
                        setServerTagServerId(srv.serverId);
                        setTagDraft(suggestedTag);
                        setTagDraftError(null);
                      }}
                      className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-[var(--orb-bg-hover)] cursor-pointer text-left"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        {srv.iconUrl ? (
                          <img
                            src={srv.iconUrl}
                            alt={srv.name}
                            referrerPolicy="no-referrer"
                            className="w-7 h-7 rounded-[var(--orb-radius-md)] object-cover border border-[var(--orb-border-subtle)] shrink-0"
                          />
                        ) : (
                          <span
                            className={`w-7 h-7 rounded-[var(--orb-radius-md)] bg-gradient-to-br ${srv.iconColor} flex items-center justify-center text-[11px] font-bold text-white shrink-0`}
                          >
                            {srv.initials}
                          </span>
                        )}
                        <span className="text-sm font-medium text-[var(--orb-text-primary)] truncate">
                          {srv.name}
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-2 shrink-0">
                        <Badge tone="accent" size="sm" className="font-mono tracking-wider uppercase">
                          {suggestedTag}
                        </Badge>
                        {selected && <Icon icon={Check} size="sm" tone="accent" />}
                      </span>
                    </button>
                  );
                })}
              </Card>
            </div>
          )}
        </div>
      </Modal>
    </motion.div>
  );
}
