import React, { useEffect, useRef, useState } from 'react';
import {
  Accessibility,
  ArrowLeft,
  Bell,
  BellOff,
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
  Layout,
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
  SlidersHorizontal,
  Sparkles,
  Target,
  Trash2,
  Type,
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
  RadioGroup,
  Select,
  Slider,
  Switch,
} from '../design-system';
import { db } from '../lib/firebase';
import {
  updateOrbitProfile,
  updateOrbitStatus,
  upsertUserPushToken,
} from '../lib/orbitFirestore';
import { playOrbitNotificationSound } from '../lib/orbitNotifications';
import { playOrbitVoiceCue } from '../lib/orbitVoiceSounds';
import {
  detectPushPlatform,
  fetchPushServerConfig,
  getBrowserNotificationPermission,
  obtainFcmDeviceToken,
  registerOrbitServiceWorker,
  requestBrowserNotificationPermission,
  showOrbitSystemNotification,
  type BrowserPushPermission,
} from '../lib/orbitPush';
import {
  ORBIT_APP_THEMES,
  ORBIT_APPEARANCE_PRESETS,
  ORBIT_BUBBLE_RADII,
  ORBIT_CHAT_BUBBLE_STYLES,
  ORBIT_CHAT_THEMES,
  ORBIT_CHAT_WALLPAPERS,
  ORBIT_FONT_FAMILIES,
  ORBIT_MESSAGE_DENSITIES,
  type JoinedServerRef,
  type OrbitAppIconId,
  type OrbitBubbleRadius,
  type OrbitChatBubbleStyleId,
  type OrbitChatThemeId,
  type OrbitChatWallpaperId,
  type OrbitFontFamilyId,
  type OrbitMessageDensity,
  type OrbitThemeMode,
  type UserConnectionItem,
} from '../lib/orbitTypes';
import { fetchSystemCapabilities, type OrbitSystemCapabilities } from '../lib/orbitApi';
import { compressWallpaperFileToDataUrl } from '../lib/orbitMediaUtils';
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
} from './OrbitBrand';
import { OrbitProfileEditor } from './OrbitProfileEditor';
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
  const [browserPerm, setBrowserPerm] = useState<BrowserPushPermission>(() =>
    getBrowserNotificationPermission()
  );
  const [swReady, setSwReady] = useState<boolean>(false);
  const [vapidConfigured, setVapidConfigured] = useState<boolean | null>(null);
  const [pushSyncBusy, setPushSyncBusy] = useState(false);
  const [pushDiagnosticMsg, setPushDiagnosticMsg] = useState<string | null>(null);
  const [dndBusy, setDndBusy] = useState(false);
  const [wallpaperUploading, setWallpaperUploading] = useState(false);
  const [wallpaperError, setWallpaperError] = useState<string | null>(null);
  const wallpaperInputRef = useRef<HTMLInputElement | null>(null);
  const [appearanceSectionTab, setAppearanceSectionTab] = useState<
    'all' | 'themes' | 'wallpaper' | 'typography' | 'layout'
  >('all');
  const [systemCapabilities, setSystemCapabilities] = useState<OrbitSystemCapabilities | null>(null);
  const [capabilitiesLoading, setCapabilitiesLoading] = useState(false);

  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      return;
    }
    if (!wasOpenRef.current) {
      wasOpenRef.current = true;
      setPage(initialPage);
      setSearchQuery('');
      setDebugNotice(null);
    }
  }, [open, initialPage]);

  useEffect(() => {
    if (!open) return;
    if (page === 'notifications') {
      setBrowserPerm(getBrowserNotificationPermission());
      void registerOrbitServiceWorker().then((reg) => setSwReady(Boolean(reg)));
      void fetchPushServerConfig().then((cfg) =>
        setVapidConfigured(cfg ? cfg.vapidKeyConfigured : false)
      );
    }
    if (page === 'advanced') {
      setCapabilitiesLoading(true);
      void fetchSystemCapabilities()
        .then((caps) => setSystemCapabilities(caps))
        .finally(() => setCapabilitiesLoading(false));
    }
  }, [open, page]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || !profile || !user) return null;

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
          keywords: 'tema koyu acik gece oled nordic espresso keten duvar kagidi yazi balon gorunum',
          value: settings.appearance.sameAsDevice
            ? 'Otomatik'
            : ORBIT_APP_THEMES.find((t) => t.id === settings.appearance.theme)?.label ??
              'Koyu Grafit',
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
        className={`bg-[var(--orb-bg-primary)] border border-[var(--orb-border-subtle)] w-full ${
          page === 'profile' ? 'md:max-w-5xl' : 'md:max-w-4xl'
        } h-full md:h-[86vh] md:rounded-[var(--orb-radius-2xl)] flex overflow-hidden shadow-[var(--orb-shadow-4)]`}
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
                className={page === 'profile' ? 'space-y-5 max-w-3xl' : 'space-y-5 max-w-2xl'}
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
                  <OrbitProfileEditor
                    open={open && page === 'profile'}
                    profile={profile}
                    initialTab={initialProfileTab}
                    joinedServers={joinedServers}
                    activeServerId={activeServerId}
                  />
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
                        <div className="divide-y-0">
                          <Switch
                            label="Sesli Oda Giriş / Çıkış Sesleri"
                            description="Bir sesli odaya veya aramaya katıldığında, ayrıldığında ya da mikrofonunu kapattığında kısa akustik bildirim sesleri çal."
                            checked={settings.voice.voiceJoinLeaveSounds !== false}
                            onChange={(v) =>
                              void updateSettings((p) => ({
                                ...p,
                                voice: { ...p.voice, voiceJoinLeaveSounds: v },
                              }))
                            }
                          />
                          {settings.voice.voiceJoinLeaveSounds !== false && (
                            <div className="px-4 pb-3.5 pt-0.5 flex flex-wrap items-center gap-2">
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() =>
                                  playOrbitVoiceCue('join', {
                                    enabled: true,
                                    outputVolume: settings.voice.outputVolume,
                                  })
                                }
                              >
                                Giriş Sesi Dene
                              </Button>
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() =>
                                  playOrbitVoiceCue('leave', {
                                    enabled: true,
                                    outputVolume: settings.voice.outputVolume,
                                  })
                                }
                              >
                                Çıkış Sesi Dene
                              </Button>
                            </div>
                          )}
                        </div>
                      </Card>
                    </div>
                  </div>
                )}

                {page === 'appearance' && (() => {
                  const activeAppTheme =
                    ORBIT_APP_THEMES.find((t) => t.id === settings.appearance.theme) ||
                    ORBIT_APP_THEMES[0];
                  const activeChatTheme =
                    ORBIT_CHAT_THEMES.find(
                      (t) => t.id === (settings.appearance.chatTheme || 'default')
                    ) || ORBIT_CHAT_THEMES[0];
                  const activeFont =
                    ORBIT_FONT_FAMILIES.find(
                      (f) => f.id === (settings.appearance.fontFamily || 'jakarta')
                    ) || ORBIT_FONT_FAMILIES[0];
                  const activeBubbleStyle = settings.appearance.chatBubbleStyle || 'flat';
                  const activeDensity = settings.appearance.messageDensity || 'cozy';
                  const activeRadius = settings.appearance.bubbleRadius || 'rounded';
                  const hasWallpaper = Boolean(
                    settings.appearance.chatWallpaperCustomUrl ||
                      (settings.appearance.chatWallpaper &&
                        settings.appearance.chatWallpaper !== 'none')
                  );
                  const wallpaperBlurPx = Math.max(
                    0,
                    Math.min(16, settings.appearance.chatWallpaperBlur ?? 0)
                  );
                  const isBubbleMode = activeBubbleStyle !== 'flat';

                  const showSection = (
                    target: 'themes' | 'wallpaper' | 'typography' | 'layout'
                  ) => appearanceSectionTab === 'all' || appearanceSectionTab === target;

                  const subTabs: Array<{
                    id: 'all' | 'themes' | 'wallpaper' | 'typography' | 'layout';
                    label: string;
                    icon: typeof Palette;
                  }> = [
                    { id: 'all', label: 'Tümü', icon: SlidersHorizontal },
                    { id: 'themes', label: 'Temalar', icon: Palette },
                    { id: 'wallpaper', label: 'Duvar Kâğıdı', icon: ImageIcon },
                    { id: 'typography', label: 'Yazı & Balon', icon: Type },
                    { id: 'layout', label: 'Düzen', icon: Layout },
                  ];

                  return (
                    <div className="space-y-6">
                      {/* Segmented Filter + Reset Bar */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div
                          role="tablist"
                          aria-label="Görünüm kategorileri"
                          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-[var(--orb-radius-lg)] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)]"
                        >
                          {subTabs.map((tab) => {
                            const active = appearanceSectionTab === tab.id;
                            return (
                              <button
                                key={tab.id}
                                type="button"
                                role="tab"
                                aria-selected={active}
                                onClick={() => setAppearanceSectionTab(tab.id)}
                                className={`min-h-[34px] px-2.5 py-1 rounded-[var(--orb-radius-md)] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                                  active
                                    ? 'bg-[var(--orb-bg-elevated)] text-[var(--orb-text-primary)] shadow-[var(--orb-shadow-1)]'
                                    : 'text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)]'
                                }`}
                              >
                                <Icon
                                  icon={tab.icon}
                                  size="xs"
                                  tone={active ? 'accent' : 'muted'}
                                />
                                <span>{tab.label}</span>
                              </button>
                            );
                          })}
                        </div>

                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          leftIcon={RotateCcw}
                          onClick={() =>
                            void updateSettings((p) => ({
                              ...p,
                              appearance: {
                                ...p.appearance,
                                sameAsDevice: false,
                                theme: 'dark',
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
                            }))
                          }
                        >
                          Varsayılana Sıfırla
                        </Button>
                      </div>

                      {/* Live Interactive Studio Preview */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2 px-1">
                          <p className="text-xs font-semibold text-[var(--orb-text-muted)]">
                            Canlı Stüdyo Önizlemesi
                          </p>
                          <p className="text-[11px] font-medium text-[var(--orb-text-subtle)] truncate">
                            {settings.appearance.sameAsDevice ? 'Otomatik' : activeAppTheme.label} ·{' '}
                            {activeChatTheme.label} · {activeFont.label}
                          </p>
                        </div>

                        <div
                          className="relative rounded-[var(--orb-radius-xl)] border border-[var(--orb-border-subtle)] overflow-hidden shadow-[var(--orb-shadow-2)]"
                          style={{
                            background: 'var(--orb-chat-bg)',
                            fontFamily: activeFont.previewFont,
                          }}
                        >
                          {settings.appearance.chatWallpaperCustomUrl ? (
                            <div
                              aria-hidden="true"
                              className={`absolute inset-0 bg-cover bg-center pointer-events-none transition-transform duration-300 ${
                                wallpaperBlurPx > 0 ? 'scale-105' : ''
                              }`}
                              style={{
                                backgroundImage: `url(${settings.appearance.chatWallpaperCustomUrl})`,
                                filter:
                                  wallpaperBlurPx > 0 ? `blur(${wallpaperBlurPx}px)` : undefined,
                              }}
                            />
                          ) : settings.appearance.chatWallpaper &&
                            settings.appearance.chatWallpaper !== 'none' ? (
                            <div
                              aria-hidden="true"
                              className={`absolute inset-0 pointer-events-none transition-transform duration-300 orbit-wp-${settings.appearance.chatWallpaper} ${
                                wallpaperBlurPx > 0 ? 'scale-105' : ''
                              }`}
                              style={{
                                filter:
                                  wallpaperBlurPx > 0 ? `blur(${wallpaperBlurPx}px)` : undefined,
                              }}
                            />
                          ) : null}
                          {hasWallpaper && (
                            <div
                              aria-hidden="true"
                              className="absolute inset-0 pointer-events-none"
                              style={{
                                backgroundColor: 'var(--orb-chat-wallpaper-scrim, #000000)',
                                opacity: Math.min(
                                  0.85,
                                  Math.max(0, (settings.appearance.chatWallpaperDim ?? 35) / 100)
                                ),
                              }}
                            />
                          )}

                          {/* Mini channel header */}
                          <div
                            className="relative z-10 px-3.5 py-2 border-b border-[var(--orb-divider)] flex items-center justify-between gap-2 backdrop-blur-xs"
                            style={{ background: 'var(--orb-chat-header-bg)' }}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-xs font-bold text-[var(--orb-accent-text)]">
                                #
                              </span>
                              <span className="text-xs font-semibold text-[var(--orb-text-primary)] truncate">
                                tasarım-stüdyo
                              </span>
                            </div>
                            <span className="text-[11px] text-[var(--orb-text-muted)] tabular-nums shrink-0">
                              {ORBIT_MESSAGE_DENSITIES.find((d) => d.id === activeDensity)?.label}
                            </span>
                          </div>

                          {/* Mini chat messages */}
                          <div className="relative z-10 px-3.5 py-3">
                            <div
                              className="flex items-start gap-2.5"
                              style={{ paddingBlock: 'var(--orb-msg-pad-y, 6px)' }}
                            >
                              <div className="w-7 h-7 rounded-full bg-gradient-to-br from-indigo-500 to-cyan-500 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                                E
                              </div>
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs font-bold text-[var(--orb-text-primary)]">
                                    Elif
                                  </span>
                                  <span className="text-[10px] text-[var(--orb-text-muted)] tabular-nums">
                                    14:28
                                  </span>
                                </div>
                                <div
                                  className={
                                    isBubbleMode
                                      ? 'inline-block max-w-[92%] px-3 py-1.5 border text-xs shadow-[var(--orb-shadow-1)]'
                                      : 'text-xs text-[var(--orb-text-primary)]'
                                  }
                                  style={
                                    isBubbleMode
                                      ? {
                                          borderRadius: 'var(--orb-chat-bubble-radius, 14px)',
                                          background: 'var(--orb-chat-bubble-other-bg)',
                                          color: 'var(--orb-chat-bubble-other-text)',
                                          borderColor: 'var(--orb-chat-bubble-other-border)',
                                        }
                                      : undefined
                                  }
                                >
                                  Yeni tema, duvar kâğıdı ve tipografi dengesi çok temiz görünüyor!
                                </div>
                              </div>
                            </div>

                            <div
                              className="flex items-start justify-end gap-2.5"
                              style={{ paddingBlock: 'var(--orb-msg-pad-y, 6px)' }}
                            >
                              <div
                                className={
                                  isBubbleMode
                                    ? 'max-w-[85%] px-3 py-1.5 border text-xs shadow-[var(--orb-shadow-1)]'
                                    : 'max-w-[85%] px-3 py-1.5 text-xs bg-[var(--orb-accent-soft)] text-[var(--orb-text-primary)] rounded-[var(--orb-chat-bubble-radius,14px)]'
                                }
                                style={
                                  isBubbleMode
                                    ? {
                                        borderRadius: 'var(--orb-chat-bubble-radius, 14px)',
                                        background: 'var(--orb-chat-bubble-own-bg)',
                                        color: 'var(--orb-chat-bubble-own-text)',
                                        borderColor: 'var(--orb-chat-bubble-own-border)',
                                      }
                                    : undefined
                                }
                              >
                                Okunabilirlik ve kontrast her iki ışık modunda da harika.
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* 1-Click Studio Appearance Presets */}
                      {showSection('themes') && (
                        <div className="space-y-2.5">
                          <div className="px-1">
                            <p className="text-xs font-semibold text-[var(--orb-text-muted)]">
                              Hazır Stüdyo Görünümleri
                            </p>
                            <p className="text-[11px] text-[var(--orb-text-subtle)]">
                              Tema, duvar kâğıdı, yazı tipi ve balon stilini tek dokunuşla uygula.
                            </p>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {ORBIT_APPEARANCE_PRESETS.map((preset) => {
                              const appThemeMeta =
                                ORBIT_APP_THEMES.find((t) => t.id === preset.theme) ||
                                ORBIT_APP_THEMES[0];
                              const chatThemeMeta =
                                ORBIT_CHAT_THEMES.find((t) => t.id === preset.chatTheme) ||
                                ORBIT_CHAT_THEMES[0];
                              const isPresetActive =
                                !settings.appearance.sameAsDevice &&
                                settings.appearance.theme === preset.theme &&
                                settings.appearance.chatTheme === preset.chatTheme &&
                                settings.appearance.chatWallpaper === preset.wallpaper &&
                                !settings.appearance.chatWallpaperCustomUrl &&
                                settings.appearance.fontFamily === preset.fontFamily &&
                                settings.appearance.chatBubbleStyle === preset.chatBubbleStyle;

                              return (
                                <button
                                  key={preset.id}
                                  type="button"
                                  onClick={() =>
                                    void updateSettings((p) => ({
                                      ...p,
                                      appearance: {
                                        ...p.appearance,
                                        sameAsDevice: false,
                                        theme: preset.theme,
                                        chatTheme: preset.chatTheme,
                                        chatWallpaper: preset.wallpaper,
                                        chatWallpaperCustomUrl: '',
                                        fontFamily: preset.fontFamily,
                                        chatBubbleStyle: preset.chatBubbleStyle,
                                        bubbleRadius: preset.bubbleRadius,
                                        messageDensity: preset.messageDensity,
                                      },
                                    }))
                                  }
                                  className={`p-3 rounded-[var(--orb-radius-xl)] border text-left transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                                    isPresetActive
                                      ? 'border-[var(--orb-accent)] bg-[var(--orb-accent-soft)]'
                                      : 'border-[var(--orb-border-subtle)] bg-[var(--orb-bg-dock)] hover:bg-[var(--orb-bg-hover)]'
                                  }`}
                                >
                                  <div className="flex items-center gap-3 min-w-0">
                                    <div className="w-10 h-10 rounded-[var(--orb-radius-lg)] overflow-hidden border border-[var(--orb-border-subtle)] grid grid-cols-3 shrink-0">
                                      <span style={{ backgroundColor: appThemeMeta.railHex }} />
                                      <span style={{ background: chatThemeMeta.previewBg }} />
                                      <span style={{ backgroundColor: chatThemeMeta.previewAccent }} />
                                    </div>
                                    <div className="min-w-0">
                                      <p className="text-xs font-bold text-[var(--orb-text-primary)] truncate">
                                        {preset.label}
                                      </p>
                                      <p className="text-[11px] text-[var(--orb-text-muted)] truncate mt-0.5">
                                        {preset.subtitle}
                                      </p>
                                    </div>
                                  </div>
                                  {isPresetActive && (
                                    <Icon icon={Check} size="xs" tone="accent" className="shrink-0" />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* App Shell Theme */}
                      {showSection('themes') && (
                        <div className="space-y-3">
                          <div className="px-1">
                            <p className="text-xs font-semibold text-[var(--orb-text-muted)]">
                              Uygulama Teması
                            </p>
                            <p className="text-[11px] text-[var(--orb-text-subtle)]">
                              Tüm arayüz yüzeylerini belirleyen koyu ve aydınlık paletler.
                            </p>
                          </div>

                          <Card
                            padding="none"
                            surface="dock"
                            className="overflow-hidden"
                          >
                            <Switch
                              label="Cihaz Temasıyla Aynı"
                              description="Sisteminin açık veya koyu moduna otomatik uyum sağla."
                              checked={settings.appearance.sameAsDevice}
                              onChange={(v) =>
                                void updateSettings((p) => ({
                                  ...p,
                                  appearance: { ...p.appearance, sameAsDevice: v },
                                }))
                              }
                            />
                          </Card>

                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                            {ORBIT_APP_THEMES.map((themeItem) => {
                              const selected =
                                !settings.appearance.sameAsDevice &&
                                settings.appearance.theme === themeItem.id;
                              return (
                                <button
                                  key={themeItem.id}
                                  type="button"
                                  onClick={() =>
                                    void updateSettings((p) => ({
                                      ...p,
                                      appearance: {
                                        ...p.appearance,
                                        sameAsDevice: false,
                                        theme: themeItem.id as OrbitThemeMode,
                                      },
                                    }))
                                  }
                                  className={`p-2.5 rounded-[var(--orb-radius-xl)] border text-left transition-colors cursor-pointer space-y-2 ${
                                    selected
                                      ? 'border-[var(--orb-accent)] bg-[var(--orb-accent-soft)]'
                                      : 'border-[var(--orb-border-subtle)] bg-[var(--orb-bg-dock)] hover:bg-[var(--orb-bg-hover)]'
                                  }`}
                                >
                                  {/* Miniature 3-Zone App Shell Preview */}
                                  <div
                                    className="h-12 rounded-[var(--orb-radius-md)] overflow-hidden border border-[var(--orb-border-subtle)] flex"
                                    style={{ backgroundColor: themeItem.surfaceHex }}
                                  >
                                    <div
                                      className="w-3 shrink-0 flex flex-col items-center py-1.5 gap-1"
                                      style={{ backgroundColor: themeItem.railHex }}
                                    >
                                      <span
                                        className="w-1.5 h-1.5 rounded-full"
                                        style={{ backgroundColor: themeItem.accentHex }}
                                      />
                                      <span
                                        className="w-1.5 h-1.5 rounded-full opacity-40"
                                        style={{ backgroundColor: themeItem.textHex }}
                                      />
                                    </div>
                                    <div
                                      className="w-7 shrink-0 p-1.5 space-y-1"
                                      style={{ backgroundColor: themeItem.sidebarHex }}
                                    >
                                      <span
                                        className="block h-1 rounded-full opacity-55"
                                        style={{ backgroundColor: themeItem.textHex }}
                                      />
                                      <span
                                        className="block h-1 w-3/4 rounded-full opacity-35"
                                        style={{ backgroundColor: themeItem.textHex }}
                                      />
                                    </div>
                                    <div className="flex-1 p-2 flex flex-col justify-between">
                                      <span
                                        className="block h-1.5 w-3/4 rounded-full opacity-75"
                                        style={{ backgroundColor: themeItem.textHex }}
                                      />
                                      <span
                                        className="block h-2 w-1/2 rounded-sm self-end"
                                        style={{ backgroundColor: themeItem.accentHex }}
                                      />
                                    </div>
                                  </div>

                                  <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                      <p className="text-xs font-bold text-[var(--orb-text-primary)] truncate">
                                        {themeItem.label}
                                      </p>
                                      <p className="text-[11px] text-[var(--orb-text-muted)] truncate">
                                        {themeItem.subtitle}
                                      </p>
                                    </div>
                                    {selected && (
                                      <Icon
                                        icon={Check}
                                        size="xs"
                                        tone="accent"
                                        className="shrink-0 mt-0.5"
                                      />
                                    )}
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Custom Chat Themes */}
                      {showSection('themes') && (
                        <div className="space-y-2.5">
                          <div className="px-1">
                            <p className="text-xs font-semibold text-[var(--orb-text-muted)]">
                              Özel Sohbet Atmosferi
                            </p>
                            <p className="text-[11px] text-[var(--orb-text-subtle)]">
                              Kanal ve DM sahnelerinin arka plan derinliğini özelleştir.
                            </p>
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                            {ORBIT_CHAT_THEMES.map((themeItem) => {
                              const selected =
                                (settings.appearance.chatTheme || 'default') === themeItem.id;
                              return (
                                <button
                                  key={themeItem.id}
                                  type="button"
                                  onClick={() =>
                                    void updateSettings((p) => ({
                                      ...p,
                                      appearance: {
                                        ...p.appearance,
                                        chatTheme: themeItem.id as OrbitChatThemeId,
                                      },
                                    }))
                                  }
                                  className={`p-2.5 rounded-[var(--orb-radius-xl)] border text-left transition-colors cursor-pointer space-y-2 ${
                                    selected
                                      ? 'border-[var(--orb-accent)] bg-[var(--orb-accent-soft)]'
                                      : 'border-[var(--orb-border-subtle)] bg-[var(--orb-bg-dock)] hover:bg-[var(--orb-bg-hover)]'
                                  }`}
                                >
                                  <div
                                    className="h-9 rounded-[var(--orb-radius-md)] border border-white/10 p-1.5 flex flex-col justify-between"
                                    style={{ background: themeItem.previewBg }}
                                  >
                                    <span className="h-1.5 w-3/5 rounded-full bg-white/25" />
                                    <span
                                      className="h-1.5 w-1/2 rounded-full self-end"
                                      style={{ backgroundColor: themeItem.previewAccent }}
                                    />
                                  </div>
                                  <div className="flex items-start justify-between gap-1.5">
                                    <div className="min-w-0">
                                      <p className="text-xs font-bold text-[var(--orb-text-primary)] truncate">
                                        {themeItem.label}
                                      </p>
                                      <p className="text-[11px] text-[var(--orb-text-muted)] truncate">
                                        {themeItem.subtitle}
                                      </p>
                                    </div>
                                    {selected && (
                                      <Icon
                                        icon={Check}
                                        size="xs"
                                        tone="accent"
                                        className="shrink-0 mt-0.5"
                                      />
                                    )}
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Chat Wallpapers */}
                      {showSection('wallpaper') && (
                        <div className="space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                            <div>
                              <p className="text-xs font-semibold text-[var(--orb-text-muted)]">
                                Sohbet Duvar Kâğıdı
                              </p>
                              <p className="text-[11px] text-[var(--orb-text-subtle)]">
                                Vektör desen seç veya cihazından yüksek çözünürlüklü görsel yükle.
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <input
                                ref={wallpaperInputRef}
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                className="hidden"
                                onChange={(e) => {
                                  const picked = e.target.files?.[0];
                                  e.target.value = '';
                                  if (!picked) return;
                                  setWallpaperError(null);
                                  setWallpaperUploading(true);
                                  void compressWallpaperFileToDataUrl(picked)
                                    .then((dataUrl) =>
                                      updateSettings((p) => ({
                                        ...p,
                                        appearance: {
                                          ...p.appearance,
                                          chatWallpaper: 'none',
                                          chatWallpaperCustomUrl: dataUrl,
                                        },
                                      }))
                                    )
                                    .catch((err) => {
                                      setWallpaperError(
                                        err instanceof Error
                                          ? err.message
                                          : 'Duvar kâğıdı yüklenemedi.'
                                      );
                                    })
                                    .finally(() => setWallpaperUploading(false));
                                }}
                              />
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                loading={wallpaperUploading}
                                onClick={() => wallpaperInputRef.current?.click()}
                              >
                                {wallpaperUploading ? 'Hazırlanıyor...' : 'Görsel Yükle'}
                              </Button>
                              {settings.appearance.chatWallpaperCustomUrl && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  leftIcon={Trash2}
                                  className="text-[var(--orb-danger-text)]"
                                  onClick={() =>
                                    void updateSettings((p) => ({
                                      ...p,
                                      appearance: { ...p.appearance, chatWallpaperCustomUrl: '' },
                                    }))
                                  }
                                >
                                  Kaldır
                                </Button>
                              )}
                            </div>
                          </div>

                          {wallpaperError && (
                            <div
                              role="alert"
                              className="rounded-[var(--orb-radius-md)] border border-[var(--orb-danger)] bg-[var(--orb-danger-soft)] px-3 py-2 text-xs text-[var(--orb-danger-text)]"
                            >
                              {wallpaperError}
                            </div>
                          )}

                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                            {ORBIT_CHAT_WALLPAPERS.map((wp) => {
                              const selected =
                                !settings.appearance.chatWallpaperCustomUrl &&
                                (settings.appearance.chatWallpaper || 'none') === wp.id;
                              return (
                                <button
                                  key={wp.id}
                                  type="button"
                                  onClick={() =>
                                    void updateSettings((p) => ({
                                      ...p,
                                      appearance: {
                                        ...p.appearance,
                                        chatWallpaper: wp.id as OrbitChatWallpaperId,
                                        chatWallpaperCustomUrl: '',
                                      },
                                    }))
                                  }
                                  className={`p-2 rounded-[var(--orb-radius-xl)] border text-left transition-colors cursor-pointer space-y-2 ${
                                    selected
                                      ? 'border-[var(--orb-accent)] bg-[var(--orb-accent-soft)]'
                                      : 'border-[var(--orb-border-subtle)] bg-[var(--orb-bg-dock)] hover:bg-[var(--orb-bg-hover)]'
                                  }`}
                                >
                                  <div
                                    className={`h-11 rounded-[var(--orb-radius-md)] border border-[var(--orb-border-subtle)] overflow-hidden relative ${
                                      wp.id !== 'none' ? `orbit-wp-${wp.id}` : ''
                                    }`}
                                    style={{ backgroundColor: 'var(--orb-chat-bg)' }}
                                  />
                                  <div className="flex items-start justify-between gap-1.5 px-0.5">
                                    <div className="min-w-0">
                                      <p className="text-xs font-bold text-[var(--orb-text-primary)] truncate">
                                        {wp.label}
                                      </p>
                                      <p className="text-[11px] text-[var(--orb-text-muted)] truncate">
                                        {wp.subtitle}
                                      </p>
                                    </div>
                                    {selected && (
                                      <Icon
                                        icon={Check}
                                        size="xs"
                                        tone="accent"
                                        className="shrink-0 mt-0.5"
                                      />
                                    )}
                                  </div>
                                </button>
                              );
                            })}
                          </div>

                          {hasWallpaper && (
                            <Card padding="md" surface="dock" className="space-y-4">
                              <Slider
                                label="Arka Plan Örtücülüğü (Okunabilirlik)"
                                min={0}
                                max={85}
                                value={settings.appearance.chatWallpaperDim ?? 35}
                                valueSuffix="%"
                                onChange={(v) =>
                                  void updateSettings((p) => ({
                                    ...p,
                                    appearance: { ...p.appearance, chatWallpaperDim: v },
                                  }))
                                }
                              />
                              <Slider
                                label="Arka Plan Bulanıklığı"
                                min={0}
                                max={16}
                                value={wallpaperBlurPx}
                                valueSuffix=" px"
                                onChange={(v) =>
                                  void updateSettings((p) => ({
                                    ...p,
                                    appearance: { ...p.appearance, chatWallpaperBlur: v },
                                  }))
                                }
                              />
                            </Card>
                          )}
                        </div>
                      )}

                      {/* Custom Font Families, Chat Bubbles & Corner Geometry */}
                      {showSection('typography') && (
                        <div className="space-y-5">
                          <div className="space-y-2.5">
                            <div className="px-1">
                              <p className="text-xs font-semibold text-[var(--orb-text-muted)]">
                                Yazı Tipi Ailesi
                              </p>
                              <p className="text-[11px] text-[var(--orb-text-subtle)]">
                                Mesaj okunabilirliğini ve arayüz karakterini şekillendir.
                              </p>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {ORBIT_FONT_FAMILIES.map((ff) => {
                                const selected =
                                  (settings.appearance.fontFamily || 'jakarta') === ff.id;
                                return (
                                  <button
                                    key={ff.id}
                                    type="button"
                                    onClick={() =>
                                      void updateSettings((p) => ({
                                        ...p,
                                        appearance: {
                                          ...p.appearance,
                                          fontFamily: ff.id as OrbitFontFamilyId,
                                        },
                                      }))
                                    }
                                    className={`min-h-[60px] px-3.5 py-2.5 rounded-[var(--orb-radius-xl)] border flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                                      selected
                                        ? 'border-[var(--orb-accent)] bg-[var(--orb-accent-soft)]'
                                        : 'border-[var(--orb-border-subtle)] bg-[var(--orb-bg-dock)] hover:bg-[var(--orb-bg-hover)]'
                                    }`}
                                  >
                                    <div className="min-w-0">
                                      <p
                                        className="text-sm font-bold text-[var(--orb-text-primary)] truncate"
                                        style={{ fontFamily: ff.previewFont }}
                                      >
                                        {ff.label}
                                      </p>
                                      <p
                                        className="text-[11px] text-[var(--orb-text-muted)] truncate"
                                        style={{ fontFamily: ff.previewFont }}
                                      >
                                        Aa Bb Çç 0123 · {ff.subtitle}
                                      </p>
                                    </div>
                                    {selected && (
                                      <Icon
                                        icon={Check}
                                        size="xs"
                                        tone="accent"
                                        className="shrink-0"
                                      />
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          <div className="space-y-2.5">
                            <div className="px-1">
                              <p className="text-xs font-semibold text-[var(--orb-text-muted)]">
                                Sohbet Balonu Rengi ve Stili
                              </p>
                              <p className="text-[11px] text-[var(--orb-text-subtle)]">
                                Mesaj kutularının vurgusunu ve yüzey stilini belirle.
                              </p>
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                              {ORBIT_CHAT_BUBBLE_STYLES.map((bs) => {
                                const selected = activeBubbleStyle === bs.id;
                                return (
                                  <button
                                    key={bs.id}
                                    type="button"
                                    onClick={() =>
                                      void updateSettings((p) => ({
                                        ...p,
                                        appearance: {
                                          ...p.appearance,
                                          chatBubbleStyle: bs.id as OrbitChatBubbleStyleId,
                                        },
                                      }))
                                    }
                                    className={`p-2.5 rounded-[var(--orb-radius-xl)] border text-left transition-colors cursor-pointer space-y-1.5 ${
                                      selected
                                        ? 'border-[var(--orb-accent)] bg-[var(--orb-accent-soft)]'
                                        : 'border-[var(--orb-border-subtle)] bg-[var(--orb-bg-dock)] hover:bg-[var(--orb-bg-hover)]'
                                    }`}
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <span
                                        className={`px-2.5 py-1 text-[10px] font-semibold ${bs.previewBg}`}
                                        style={{
                                          borderRadius: 'var(--orb-chat-bubble-radius, 12px)',
                                        }}
                                      >
                                        Selam!
                                      </span>
                                      {selected && <Icon icon={Check} size="xs" tone="accent" />}
                                    </div>
                                    <div className="min-w-0">
                                      <p className="text-xs font-bold text-[var(--orb-text-primary)] truncate">
                                        {bs.label}
                                      </p>
                                      <p className="text-[11px] text-[var(--orb-text-muted)] truncate">
                                        {bs.subtitle}
                                      </p>
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          <div className="space-y-2.5">
                            <p className="px-1 text-xs font-semibold text-[var(--orb-text-muted)]">
                              Balon Köşe Yuvarlaklığı
                            </p>
                            <div className="grid grid-cols-3 gap-2">
                              {ORBIT_BUBBLE_RADII.map((rad) => {
                                const selected = activeRadius === rad.id;
                                return (
                                  <button
                                    key={rad.id}
                                    type="button"
                                    onClick={() =>
                                      void updateSettings((p) => ({
                                        ...p,
                                        appearance: {
                                          ...p.appearance,
                                          bubbleRadius: rad.id as OrbitBubbleRadius,
                                        },
                                      }))
                                    }
                                    className={`p-3 rounded-[var(--orb-radius-xl)] border text-left transition-colors cursor-pointer space-y-2 ${
                                      selected
                                        ? 'border-[var(--orb-accent)] bg-[var(--orb-accent-soft)]'
                                        : 'border-[var(--orb-border-subtle)] bg-[var(--orb-bg-dock)] hover:bg-[var(--orb-bg-hover)]'
                                    }`}
                                  >
                                    <div
                                      className="h-5 w-12 bg-[var(--orb-accent)]/75 border border-[var(--orb-accent)]"
                                      style={{ borderRadius: `${rad.radiusPx}px` }}
                                    />
                                    <div className="flex items-center justify-between gap-1">
                                      <span className="text-xs font-bold text-[var(--orb-text-primary)]">
                                        {rad.label}
                                      </span>
                                      <span className="text-[11px] text-[var(--orb-text-muted)] tabular-nums">
                                        {rad.radiusPx}px
                                      </span>
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Message Density & List Preferences */}
                      {showSection('layout') && (
                        <div className="space-y-5">
                          <div className="space-y-2.5">
                            <div className="px-1">
                              <p className="text-xs font-semibold text-[var(--orb-text-muted)]">
                                Mesaj Yoğunluğu
                              </p>
                              <p className="text-[11px] text-[var(--orb-text-subtle)]">
                                Mesaj satırları arasındaki dikey boşluğu ayarla.
                              </p>
                            </div>
                            <div className="grid grid-cols-3 gap-2">
                              {ORBIT_MESSAGE_DENSITIES.map((den) => {
                                const selected = activeDensity === den.id;
                                const gapClass =
                                  den.id === 'comfortable'
                                    ? 'gap-2'
                                    : den.id === 'cozy'
                                      ? 'gap-1'
                                      : 'gap-0.5';
                                return (
                                  <button
                                    key={den.id}
                                    type="button"
                                    onClick={() =>
                                      void updateSettings((p) => ({
                                        ...p,
                                        appearance: {
                                          ...p.appearance,
                                          messageDensity: den.id as OrbitMessageDensity,
                                        },
                                      }))
                                    }
                                    className={`p-3 rounded-[var(--orb-radius-xl)] border text-left transition-colors cursor-pointer space-y-2 ${
                                      selected
                                        ? 'border-[var(--orb-accent)] bg-[var(--orb-accent-soft)]'
                                        : 'border-[var(--orb-border-subtle)] bg-[var(--orb-bg-dock)] hover:bg-[var(--orb-bg-hover)]'
                                    }`}
                                  >
                                    <div className={`flex flex-col ${gapClass} py-0.5`}>
                                      <span className="h-1.5 w-4/5 rounded-full bg-[var(--orb-text-muted)]/60" />
                                      <span className="h-1.5 w-3/5 rounded-full bg-[var(--orb-text-muted)]/40" />
                                      <span className="h-1.5 w-2/3 rounded-full bg-[var(--orb-text-muted)]/40" />
                                    </div>
                                    <div>
                                      <p className="text-xs font-bold text-[var(--orb-text-primary)]">
                                        {den.label}
                                      </p>
                                      <p className="text-[11px] text-[var(--orb-text-muted)] truncate">
                                        {den.subtitle}
                                      </p>
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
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

                          <Card
                            padding="none"
                            surface="dock"
                            className="divide-y divide-[var(--orb-divider)] overflow-hidden"
                          >
                            <Switch
                              label="Favoriler sunucusunu göster"
                              description="En üstte hızlı erişim için yıldızlı kanallar sunucusunu listele."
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
                              description="Doğrudan mesajlar kenar çubuğunda arkadaş etkinlik durumlarını göster."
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
                    </div>
                  );
                })()}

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
                    {/* Web Push & Browser Permission Status Card */}
                    <Card padding="lg" surface="dock" className="space-y-3.5">
                      <div className="flex items-start gap-3">
                        <div className="w-11 h-11 rounded-full bg-[var(--orb-bg-input)] flex items-center justify-center shrink-0">
                          <Icon
                            icon={
                              settings.notifications.allDisabled
                                ? BellOff
                                : settings.notifications.pushEnabled
                                  ? Bell
                                  : BellOff
                            }
                            size="lg"
                            tone={
                              settings.notifications.allDisabled ||
                              !settings.notifications.pushEnabled
                                ? 'muted'
                                : 'accent'
                            }
                          />
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <p className="text-base font-bold text-[var(--orb-text-primary)]">
                              {settings.notifications.allDisabled
                                ? 'Tüm bildirimler kapalı'
                                : settings.notifications.pushEnabled && browserPerm === 'granted'
                                  ? 'Anlık bildirimler etkin'
                                  : 'Tarayıcı & Push Kurulumu'}
                            </p>
                            <Badge
                              tone={
                                browserPerm === 'granted'
                                  ? 'success'
                                  : browserPerm === 'denied'
                                    ? 'danger'
                                    : 'warning'
                              }
                              size="sm"
                            >
                              {browserPerm === 'granted'
                                ? 'İzin Verildi'
                                : browserPerm === 'denied'
                                  ? 'İzin Engelli'
                                  : browserPerm === 'default'
                                    ? 'İzin Bekliyor'
                                    : 'Desteklenmiyor'}
                            </Badge>
                          </div>
                          <p className="text-xs text-[var(--orb-text-muted)] leading-relaxed">
                            Service Worker: {swReady ? 'Aktif' : 'Kayıt bekleniyor'} · VAPID:{' '}
                            {vapidConfigured === null
                              ? 'Kontrol ediliyor'
                              : vapidConfigured
                                ? 'Hazır'
                                : 'Yapılandırılmamış (uygulama/tarayıcı bildirimi aktif)'}
                          </p>
                        </div>
                      </div>

                      {pushDiagnosticMsg && (
                        <div
                          role="status"
                          className="rounded-[var(--orb-radius-md)] border border-[var(--orb-border-subtle)] bg-[var(--orb-bg-surface)] px-3 py-2 text-xs text-[var(--orb-text-primary)]"
                        >
                          {pushDiagnosticMsg}
                        </div>
                      )}

                      <div className="flex flex-wrap gap-2">
                        <Button
                          variant="primary"
                          size="md"
                          loading={pushSyncBusy}
                          onClick={() => {
                            void (async () => {
                              setPushSyncBusy(true);
                              setPushDiagnosticMsg(null);
                              try {
                                const perm = await requestBrowserNotificationPermission();
                                setBrowserPerm(perm);
                                const reg = await registerOrbitServiceWorker();
                                setSwReady(Boolean(reg));
                                if (perm === 'denied') {
                                  setPushDiagnosticMsg(
                                    'Tarayıcı bildirim izni engellenmiş. Tarayıcı adres çubuğundaki kilit simgesinden izin verin.'
                                  );
                                  return;
                                }
                                if (perm === 'granted') {
                                  await updateSettings((p) => ({
                                    ...p,
                                    notifications: {
                                      ...p.notifications,
                                      allDisabled: false,
                                      pushEnabled: true,
                                      systemNotifications: true,
                                    },
                                  }));
                                  const res = await obtainFcmDeviceToken();
                                  if (res.ok && res.token) {
                                    await upsertUserPushToken({
                                      uid: profile.uid,
                                      token: res.token,
                                      platform: detectPushPlatform(),
                                      userAgent:
                                        typeof navigator !== 'undefined' ? navigator.userAgent : '',
                                      permission: 'granted',
                                    });
                                    setPushDiagnosticMsg(
                                      'Cihaz push tokenı hesabına kaydedildi ve senkronize edildi.'
                                    );
                                  } else {
                                    setPushDiagnosticMsg(res.message);
                                  }
                                } else {
                                  setPushDiagnosticMsg(
                                    'Bildirim izni onaylanmadı. Tarayıcı isteminden "İzin Ver" seçeneğini seçin.'
                                  );
                                }
                              } finally {
                                setPushSyncBusy(false);
                              }
                            })();
                          }}
                        >
                          {browserPerm === 'granted'
                            ? 'İzni & Push Tokenı Yenile'
                            : 'Tarayıcı Bildirimlerine İzin Ver'}
                        </Button>

                        <Button
                          variant="secondary"
                          size="md"
                          onClick={() => {
                            void (async () => {
                              if (settings.notifications.soundEnabled !== false) {
                                playOrbitNotificationSound('mention');
                              }
                              const shown = await showOrbitSystemNotification({
                                title: 'Orbit Bildirim Testi',
                                body: 'Gerçek zamanlı Orbit bildirimlerin ve ses uyarısı çalışıyor.',
                                tag: `orbit-test-${Date.now()}`,
                                targetUrl: '/',
                                type: 'mention',
                              });
                              setPushDiagnosticMsg(
                                shown
                                  ? 'Test bildirimi tarayıcıya gönderildi.'
                                  : 'Bildirim sesi test edildi. Masaüstü/mobil bildirim penceresi için tarayıcı izni gereklidir.'
                              );
                            })();
                          }}
                        >
                          Test Bildirimi Gönder
                        </Button>
                      </div>
                    </Card>

                    {/* Master Controls & DND & Sound */}
                    <div className="space-y-2">
                      <p className="px-1 text-xs font-semibold text-[var(--orb-text-muted)]">
                        Genel Bildirim Kontrolleri
                      </p>
                      <Card padding="none" surface="dock" className="divide-y divide-[var(--orb-divider)] overflow-hidden">
                        <Switch
                          label="Tüm bildirimleri kapat"
                          description="Açık olduğunda yeni uyarılar, sesler ve push bildirimleri susturulur."
                          checked={Boolean(settings.notifications.allDisabled)}
                          onChange={(v) =>
                            void updateSettings((p) => ({
                              ...p,
                              notifications: {
                                ...p.notifications,
                                allDisabled: v,
                                pushEnabled: v ? false : true,
                              },
                            }))
                          }
                        />
                        <Switch
                          label="Rahatsız Etmeyin Modu"
                          description="Hesap durumunu Rahatsız Etmeyin olarak ayarlar ve açılır bildirimleri engeller."
                          checked={profile.status === 'dnd'}
                          disabled={dndBusy}
                          onChange={(v) => {
                            void (async () => {
                              setDndBusy(true);
                              try {
                                await updateOrbitStatus(
                                  profile.uid,
                                  v ? 'dnd' : 'online',
                                  {
                                    serverIds: joinedServers.map((s) => s.serverId),
                                  }
                                );
                              } finally {
                                setDndBusy(false);
                              }
                            })();
                          }}
                        />
                        <Switch
                          label="Bildirim sesi"
                          description="Yeni mesaj, bahsetme ve aramalarda kısa ses uyarısı çalar."
                          checked={settings.notifications.soundEnabled !== false}
                          onChange={(v) =>
                            void updateSettings((p) => ({
                              ...p,
                              notifications: { ...p.notifications, soundEnabled: v },
                            }))
                          }
                        />
                        <Switch
                          label="Uygulama içi bildirimler"
                          checked={settings.notifications.inAppNotifications}
                          onChange={(v) =>
                            void updateSettings((p) => ({
                              ...p,
                              notifications: { ...p.notifications, inAppNotifications: v },
                            }))
                          }
                        />
                        <Switch
                          label="Tarayıcı & arka plan push bildirimleri"
                          checked={settings.notifications.systemNotifications}
                          onChange={(v) =>
                            void updateSettings((p) => ({
                              ...p,
                              notifications: { ...p.notifications, systemNotifications: v },
                            }))
                          }
                        />
                        <Switch
                          label="Telefon uygulaması ile çağrıları entegre et"
                          checked={settings.notifications.integratePhoneCalls}
                          onChange={(v) =>
                            void updateSettings((p) => ({
                              ...p,
                              notifications: { ...p.notifications, integratePhoneCalls: v },
                            }))
                          }
                        />
                      </Card>
                    </div>

                    {/* Per-Event Notification Categories */}
                    <div className="space-y-2">
                      <p className="px-1 text-xs font-semibold text-[var(--orb-text-muted)]">
                        Olay Türüne Göre Bildirimler
                      </p>
                      <Card padding="none" surface="dock" className="divide-y divide-[var(--orb-divider)] overflow-hidden">
                        <Switch
                          label="Özel mesaj bildirimleri (DM)"
                          checked={settings.notifications.dmMessages !== false}
                          onChange={(v) =>
                            void updateSettings((p) => ({
                              ...p,
                              notifications: { ...p.notifications, dmMessages: v },
                            }))
                          }
                        />
                        <Switch
                          label="Grup & sunucu kanal mesajları"
                          checked={settings.notifications.groupMessages !== false}
                          onChange={(v) =>
                            void updateSettings((p) => ({
                              ...p,
                              notifications: { ...p.notifications, groupMessages: v },
                            }))
                          }
                        />
                        <Switch
                          label="Mesaj & alt konu yanıtları"
                          checked={settings.notifications.replyNotifications !== false}
                          onChange={(v) =>
                            void updateSettings((p) => ({
                              ...p,
                              notifications: { ...p.notifications, replyNotifications: v },
                            }))
                          }
                        />
                        <Switch
                          label="@Etiketlenme (Bahsetme) bildirimleri"
                          checked={settings.notifications.mentionNotifications !== false}
                          onChange={(v) =>
                            void updateSettings((p) => ({
                              ...p,
                              notifications: { ...p.notifications, mentionNotifications: v },
                            }))
                          }
                        />
                        <Switch
                          label="Arkadaşlık ekleme & kabul bildirimleri"
                          checked={settings.notifications.friendAlerts !== false}
                          onChange={(v) =>
                            void updateSettings((p) => ({
                              ...p,
                              notifications: { ...p.notifications, friendAlerts: v },
                            }))
                          }
                        />
                        <Switch
                          label="Sunucu duyuruları ve etkinlikler"
                          checked={settings.notifications.communityActivityAlerts}
                          onChange={(v) =>
                            void updateSettings((p) => ({
                              ...p,
                              notifications: { ...p.notifications, communityActivityAlerts: v },
                            }))
                          }
                        />
                        <Switch
                          label="Sesli ve görüntülü arama çağrıları"
                          checked={settings.notifications.voiceActivityAlerts}
                          onChange={(v) =>
                            void updateSettings((p) => ({
                              ...p,
                              notifications: { ...p.notifications, voiceActivityAlerts: v },
                            }))
                          }
                        />
                        <Switch
                          label="Yönetici ve moderatör duyuruları"
                          checked={settings.notifications.adminAlerts !== false}
                          onChange={(v) =>
                            void updateSettings((p) => ({
                              ...p,
                              notifications: { ...p.notifications, adminAlerts: v },
                            }))
                          }
                        />
                      </Card>
                    </div>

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

                    <div className="space-y-2">
                      <p className="px-1 text-xs font-semibold text-[var(--orb-text-muted)]">
                        Sosyal Etkinlik Bildirimleri
                      </p>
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
                    </div>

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

                    <Card padding="md" surface="dock" className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-[var(--orb-text-primary)]">
                          Merkezi Sunucu ve Entegrasyon Durumu
                        </p>
                        <Badge tone={systemCapabilities?.ok ? 'success' : 'warning'} size="sm">
                          {capabilitiesLoading
                            ? 'Kontrol ediliyor...'
                            : systemCapabilities?.ok
                              ? 'Bağlı'
                              : 'Yerel Mod'}
                        </Badge>
                      </div>
                      {systemCapabilities && (
                        <div className="grid grid-cols-2 gap-2 text-xs">
                          <div className="orbit-surface rounded-[var(--orb-radius-md)] p-2">
                            <p className="text-[11px] text-[var(--orb-text-muted)]">WebRTC ICE Sunucuları</p>
                            <p className="font-semibold text-[var(--orb-text-primary)]">
                              {systemCapabilities.iceServers.length} yapılandırıldı
                            </p>
                          </div>
                          <div className="orbit-surface rounded-[var(--orb-radius-md)] p-2">
                            <p className="text-[11px] text-[var(--orb-text-muted)]">Push / VAPID</p>
                            <p className="font-semibold text-[var(--orb-text-primary)]">
                              {systemCapabilities.pushVapidConfigured ? 'Aktif' : 'Tarayıcı Bildirimi'}
                            </p>
                          </div>
                          <div className="orbit-surface rounded-[var(--orb-radius-md)] p-2">
                            <p className="text-[11px] text-[var(--orb-text-muted)]">GIF Servisi</p>
                            <p className="font-semibold text-[var(--orb-text-primary)]">
                              {systemCapabilities.klipyConfigured ? 'Klipy API' : 'Yerleşik Katalog'}
                            </p>
                          </div>
                          <div className="orbit-surface rounded-[var(--orb-radius-md)] p-2">
                            <p className="text-[11px] text-[var(--orb-text-muted)]">SMTP E-posta</p>
                            <p className="font-semibold text-[var(--orb-text-primary)]">
                              {systemCapabilities.smtpConfigured ? 'Yapılandırıldı' : 'Simülasyon / Kapalı'}
                            </p>
                          </div>
                        </div>
                      )}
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
                  <div className="space-y-3">
                    <RadioGroup
                      label="Uygulama ve Belge Dili"
                      value={settings.language}
                      onChange={(v) =>
                        void updateSettings((p) => ({ ...p, language: v as 'tr' | 'en' }))
                      }
                      options={[
                        {
                          value: 'tr',
                          label: 'Türkçe (Türkiye)',
                          description: 'Tam arayüz ve tarih biçimi (lang="tr").',
                        },
                        {
                          value: 'en',
                          label: 'English',
                          description: 'Sets document language to English (lang="en") and locale sync.',
                        },
                      ]}
                    />
                  </div>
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
                          : '• Yeni Arkadaşlar Merkezi: Çevrim içi filtresi, @kullanıcı_adı ile tek tıkla arkadaş ekleme, Şimdi Aktif yan paneli ve hızlı mesaj/not yönetimi.\n• Özel Avatar ve Afiş Yükleme: Kişisel profilin ve yönettiğin sunucular için özel görsel avatar ve afiş desteği.\n• Canlı Ses Süresi Sayacı ve Anlık Durum: Ses kanallarında gerçek zamanlı süre takibi ve DM/sunucu genelinde anlık çevrimiçi senkronizasyonu.\n• Türkçe GIF ve Orbit Tilkisi Çıkartmaları: Canlı GIF arama, trend kategoriler ve yüksek performanslı çıkartma paneli.\n• Gelişmiş Profil Özelleştirme: Görünen Ad Stilleri, Avatar Dekorasyonu, Profil Efekti, İsim Plakası, Sunucu Etiketi ve Sunucu Başına Profil.\n• Zaman ayarlı Özel Durum, özel hatırlatıcılar, alt başlıklar ve gelişmiş izin geçersiz kılma matrisi.'}
                      </p>

                      {page === 'support' && (
                        <div className="pt-2 space-y-3">
                          <div className="flex flex-wrap gap-2">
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

                          <div className="pt-2 border-t border-[var(--orb-divider)] flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--orb-text-muted)]">
                            <span>Resmî Hukuk Belgeleri:</span>
                            <a
                              href="/gizlilik-politikasi"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-medium text-[var(--orb-accent-text)] hover:underline underline-offset-4"
                            >
                              Gizlilik Politikası
                            </a>
                            <a
                              href="/hizmet-sartlari"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-medium text-[var(--orb-accent-text)] hover:underline underline-offset-4"
                            >
                              Hizmet Şartları
                            </a>
                          </div>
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
    </motion.div>
  );
}
