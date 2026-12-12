import React, { useEffect, useRef, useState } from 'react';
import {
  collection,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  Accessibility,
  ArrowLeft,
  Bell,
  Bot,
  Bug,
  Check,
  ChevronRight,
  Code2,
  Copy,
  Crown,
  Download,
  Globe,
  HelpCircle,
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
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Target,
  Trash2,
  Trophy,
  UserCheck,
  UserCog,
  Wallet,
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
  Switch,
} from '../design-system';
import { db } from '../lib/firebase';
import { writeLocalBadgeProgress } from '../lib/orbitBadges';
import {
  submitBetaFeedback,
  updateOrbitProfile,
} from '../lib/orbitFirestore';
import {
  fetchPushServerConfig,
  getBrowserNotificationPermission,
  registerOrbitServiceWorker,
  type BrowserPushPermission,
} from '../lib/orbitPush';
import {
  type BetaFeedbackCategory,
  type BetaFeedbackItem,
  type JoinedServerRef,
  type OrbitAppIconId,
  type OrbitThemeMode,
  type UserConnectionItem,
} from '../lib/orbitTypes';
import {
  ORBIT_LIMITS,
  validateFeedbackInput,
} from '../lib/orbitValidation';
import { translateMediaPermissionError } from '../lib/orbitRtcSignaling';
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
import { OrbitBadgePill } from './OrbitBadges';
import { OrbitProfileEditor } from './OrbitProfileEditor';
import { OrbitThanksHall } from './OrbitThanksHall';
import { VoiceSettings } from './settings/VoiceSettings';
import { ChatSettings } from './settings/ChatSettings';
import { TypingSettings } from './settings/TypingSettings';
import { NotificationSettings } from './settings/NotificationSettings';
import { ReportBugSettings } from './settings/ReportBugSettings';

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
  | 'reportBug'
  | 'support'
  | 'credits'
  | 'whatsNew';

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

export function SettingsModal({
  open,
  initialPage = 'root',
  initialProfileTab = 'main',
  joinedServers = [],
  activeServerId,
  unreadNotificationCount = 0,
  onOpenShop,
  onOpenQuests,
  onOpenWallet,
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
  onOpenWallet?: () => void;
  onClose: () => void;
}) {
  const { user, profile, privateAccount, refreshAuthUser, refreshPrivateAccount, logout } =
    useAuth();
  const { settings, updateSettings, resetTypingSettings } = useOrbitSettings();
  const [page, setPage] = useState<SettingsPage>(initialPage);
  const [searchQuery, setSearchQuery] = useState('');

  const [micTesting, setMicTesting] = useState(false);
  const [cameraTesting, setCameraTesting] = useState(false);
  const [cameraTestStream, setCameraTestStream] = useState<MediaStream | null>(null);
  const [cameraTestError, setCameraTestError] = useState<string | null>(null);
  const cameraTestVideoRef = useRef<HTMLVideoElement | null>(null);
  const {
    micLevel: liveTestMicLevel,
    inputDevices,
    outputDevices,
    videoDevices,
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

  // Sorun Bildir & Fikir Paylaş state
  const [reportCategory, setReportCategory] = useState<BetaFeedbackCategory>('bug');
  const [reportArea, setReportArea] = useState<string>('Genel Orbit');
  const [reportTitle, setReportTitle] = useState('');
  const [reportDetails, setReportDetails] = useState('');
  const [reportIncludeDiag, setReportIncludeDiag] = useState(true);
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportNotice, setReportNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [myFeedbackList, setMyFeedbackList] = useState<BetaFeedbackItem[]>([]);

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
      setReportNotice(null);
    }
  }, [open, initialPage]);

  useEffect(() => {
    if (!open || page !== 'reportBug' || !profile?.uid) return;
    const q = query(
      collection(db, 'betaFeedback'),
      where('uid', '==', profile.uid)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const items = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<BetaFeedbackItem, 'id'>) }))
          .sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
        setMyFeedbackList(items);
      },
      () => undefined
    );
    return () => unsub();
  }, [open, page, profile?.uid]);

  useEffect(() => {
    if (!open || page !== 'notifications') return;
    setBrowserPerm(getBrowserNotificationPermission());
    void registerOrbitServiceWorker().then((reg) => setSwReady(Boolean(reg)));
    void fetchPushServerConfig().then((cfg) =>
      setVapidConfigured(cfg ? cfg.vapidKeyConfigured : false)
    );
  }, [open, page]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || page !== 'voice' || !cameraTesting) {
      setCameraTestStream((prev) => {
        if (prev) prev.getTracks().forEach((t) => t.stop());
        return null;
      });
      setCameraTestError(null);
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraTestError('Tarayıcın kamera önizlemesini desteklemiyor.');
      return;
    }
    let cancelled = false;
    let activeStream: MediaStream | null = null;
    const devId = settings.voice.voiceVideoDeviceId;
    void navigator.mediaDevices
      .getUserMedia({
        video: devId
          ? { deviceId: { ideal: devId }, width: { ideal: 1280 }, height: { ideal: 720 } }
          : { facingMode: { ideal: 'user' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        activeStream = stream;
        setCameraTestError(null);
        setCameraTestStream(stream);
      })
      .catch((err) => {
        if (cancelled) return;
        setCameraTestError(translateMediaPermissionError(err, true));
        setCameraTesting(false);
      });
    return () => {
      cancelled = true;
      if (activeStream) activeStream.getTracks().forEach((t) => t.stop());
    };
  }, [open, page, cameraTesting, settings.voice.voiceVideoDeviceId]);

  useEffect(() => {
    const el = cameraTestVideoRef.current;
    if (el) {
      el.srcObject = cameraTestStream;
      if (cameraTestStream) void el.play().catch(() => undefined);
    }
  }, [cameraTestStream]);

  if (!open || !profile || !user) return null;

  const openDesignCatalog = () => {
    window.history.pushState({}, '', '/design-system');
    window.dispatchEvent(new PopStateEvent('popstate'));
    onClose();
  };

  const desktopActivePage: Exclude<SettingsPage, 'root'> =
    page === 'root' || page === 'security' ? 'account' : page;

  const pageTitles: Record<SettingsPage, string> = {
    root: 'Orbit Ayarları',
    account: 'Hesabım',
    profile: 'Profili Düzenle',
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
    reportBug: 'Sorun Bildir ve Fikir Paylaş',
    support: 'Orbit Destek Merkezi',
    credits: 'Teşekkürler Sicili',
    whatsNew: 'Yenilikler',
  };

  const handleToggleMicTest = () => setMicTesting((v) => !v);
  const handleToggleCameraTest = () => setCameraTesting((v) => !v);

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
    ...(onOpenShop || onOpenQuests || onOpenWallet
      ? [
          {
            title: 'Orbit Merkezi',
            items: [
              ...(onOpenWallet
                ? [
                    {
                      id: 'shortcut-wallet',
                      label: 'Orbit NOVA & Cüzdan',
                      keywords: 'orbit nova cuzdan orbs uyelik takviye',
                      value: profile.isNova ? 'NOVA Aktif' : 'ORBS',
                      icon: <Icon icon={Wallet} size="sm" tone="warning" />,
                      onClick: () => {
                        onClose();
                        onOpenWallet();
                      },
                    },
                  ]
                : []),
              ...(onOpenShop
                ? [
                    {
                      id: 'shortcut-shop',
                      label: 'Görünüm Mağazası',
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
                      keywords: 'gorevler odul orbs rozet',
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
          id: 'reportBug',
          label: 'Sorun Bildir ve Fikir Paylaş',
          keywords: 'sorun bildir hata oneri fikir bug',
          icon: <Icon icon={Bug} size="sm" tone="accent" />,
          onClick: () => setPage('reportBug'),
          active: desktopActivePage === 'reportBug',
        },
        {
          id: 'credits',
          label: 'Teşekkürler',
          keywords: 'tesekkurler sicil rozet katki hata avcisi',
          icon: <Icon icon={Trophy} size="sm" tone="warning" />,
          onClick: () => setPage('credits'),
          active: desktopActivePage === 'credits',
        },
        {
          id: 'support',
          label: 'Orbit Destek',
          keywords: 'destek yardim tanilama',
          icon: <Icon icon={HelpCircle} size="sm" />,
          onClick: () => setPage('support'),
          active: desktopActivePage === 'support',
        },
        {
          id: 'whatsNew',
          label: 'Yenilikler',
          keywords: 'yenilikler surum notlari',
          icon: <Icon icon={Sparkles} size="sm" />,
          onClick: () => setPage('whatsNew'),
          active: desktopActivePage === 'whatsNew',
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

  const handleSubmitReportBug = async (e: React.FormEvent) => {
    e.preventDefault();
    setReportNotice(null);
    const decoratedTitle =
      reportArea && reportArea !== 'Genel Orbit' && !reportTitle.includes(reportArea)
        ? `[${reportArea}] ${reportTitle.trim()}`
        : reportTitle.trim();
    const err = validateFeedbackInput(decoratedTitle, reportDetails);
    if (err) {
      setReportNotice({ type: 'error', text: err });
      return;
    }
    const diagSuffix = reportIncludeDiag
      ? ` (Ortam: ${settings.appearance.theme} / ${typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}` : 'web'})`
      : '';
    const finalDetails = `${reportDetails.trim()}${diagSuffix}`.slice(
      0,
      ORBIT_LIMITS.FEEDBACK_DETAILS_MAX
    );

    setReportSubmitting(true);
    try {
      await submitBetaFeedback({
        uid: profile.uid,
        username: profile.username,
        displayName: profile.displayName,
        avatarId: profile.avatarId,
        betaCohort: profile.betaCohort || 'open_beta',
        category: reportCategory,
        title: decoratedTitle.slice(0, ORBIT_LIMITS.FEEDBACK_TITLE_MAX),
        details: finalDetails,
      });
      setReportTitle('');
      setReportDetails('');
      setReportNotice({
        type: 'success',
        text: "Bildirimin resmen kaydedildi! Adın Teşekkürler siciline işlendi ve Hata Avcısı rozetin aktif edildi.",
      });
    } catch {
      setReportNotice({
        type: 'error',
        text: 'Bildirim gönderilirken bir hata oluştu. Lütfen tekrar dene.',
      });
    } finally {
      setReportSubmitting(false);
    }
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
              className="w-full px-2.5 py-2 rounded-[var(--orb-radius-md)] flex items-center gap-2.5 text-xs font-semibold text-[var(--orb-danger-text)] hover:bg-[var(--orb-danger-soft)] transition-colors cursor-pointer"
            >
              <Icon icon={LogOut} size="sm" tone="danger" />
              <span>Çıkış Yap</span>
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
                      joinedServers={joinedServers}
                      onRefreshAuthUser={refreshAuthUser}
                      onRefreshPrivateAccount={refreshPrivateAccount}
                      onGoToProfile={() => setPage('profile')}
                      onGoToPrivacy={() => setPage('privacy')}
                      onOpenReportBug={() => setPage('reportBug')}
                      onOpenQuests={
                        onOpenQuests
                          ? () => {
                              onClose();
                              onOpenQuests();
                            }
                          : undefined
                      }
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
                   <VoiceSettings
                     updateSettings={updateSettings}
                     settings={settings}
                     inputDevices={inputDevices}
                     outputDevices={outputDevices}
                     handleToggleMicTest={handleToggleMicTest}
                     micTesting={micTesting}
                     liveTestMicLevel={liveTestMicLevel}
                     testMicError={testMicError}
                     videoDevices={videoDevices}
                     handleToggleCameraTest={handleToggleCameraTest}
                     cameraTesting={cameraTesting}
                     cameraTestError={cameraTestError}
                     cameraTestStream={cameraTestStream}
                     cameraTestVideoRef={cameraTestVideoRef}
                   />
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
                   <ChatSettings
                     settings={settings}
                     updateSettings={updateSettings}
                   />
                 )}

                {page === 'typing' && (
                   <TypingSettings
                     settings={settings}
                     profile={profile}
                     setEmojiSlotIdx={setEmojiSlotIdx}
                     emojiSlotIdx={emojiSlotIdx}
                     updateSettings={updateSettings}
                     resetTypingSettings={resetTypingSettings}
                   />
                 )}

                {page === 'notifications' && (
                   <NotificationSettings
                     settings={settings}
                     browserPerm={browserPerm}
                     swReady={swReady}
                     vapidConfigured={vapidConfigured}
                     pushDiagnosticMsg={pushDiagnosticMsg}
                     pushSyncBusy={pushSyncBusy}
                     setPushSyncBusy={setPushSyncBusy}
                     setPushDiagnosticMsg={setPushDiagnosticMsg}
                     setBrowserPerm={setBrowserPerm}
                     setSwReady={setSwReady}
                     updateSettings={updateSettings}
                     profile={profile}
                     dndBusy={dndBusy}
                     setDndBusy={setDndBusy}
                     joinedServers={joinedServers}
                   />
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

                    {/* Doğrulanmış Bot Geliştiricisi Doğrulaması */}
                    <Card padding="md" surface="dock" className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <Icon icon={Bot} size="sm" tone="info" />
                            <p className="text-sm font-semibold text-[var(--orb-text-primary)]">
                              Orbit Bot Geliştiricisi Doğrulaması
                            </p>
                          </div>
                          <p className="text-xs text-[var(--orb-text-muted)] leading-relaxed">
                            Orbit Bot komutları ve topluluk otomasyonları geliştiriyorsan
                            geliştirici doğrulamanı aktif ederek profilinde animasyonlu
                            Doğrulanmış Bot Geliştiricisi rozetini sergileyebilirsin.
                          </p>
                        </div>
                        <OrbitBadgePill badgeId="verified_bot_dev" compact />
                      </div>

                      <div className="border-t border-[var(--orb-divider)] pt-2">
                        <Switch
                          label="Doğrulanmış Bot Geliştiricisi Durumu"
                          description="Geliştirici kimliğini profil kartında görünür kılar."
                          checked={Boolean(settings.advanced.verifiedBotDev)}
                          onChange={(checked) => {
                            writeLocalBadgeProgress(profile.uid, { verifiedBotDev: checked });
                            void updateSettings((p) => ({
                              ...p,
                              advanced: {
                                ...p.advanced,
                                developerMode: checked ? true : p.advanced.developerMode,
                                verifiedBotDev: checked,
                              },
                            }));
                          }}
                        />
                      </div>
                    </Card>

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
                    <Switch
                      label="Yüksek Kontrastlı Metin ve Kenarlıklar"
                      description="Metin okunabilirliğini ve panel kenarlık belirginliğini artırır."
                      checked={settings.accessibility.highContrastText}
                      onChange={(v) =>
                        void updateSettings((p) => ({
                          ...p,
                          accessibility: { ...p.accessibility, highContrastText: v },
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

                {page === 'reportBug' && (
                   <ReportBugSettings
                     setPage={setPage}
                     reportNotice={reportNotice}
                     handleSubmitReportBug={handleSubmitReportBug}
                     reportCategory={reportCategory}
                     setReportCategory={setReportCategory}
                     reportArea={reportArea}
                     setReportArea={setReportArea}
                     reportTitle={reportTitle}
                     setReportTitle={setReportTitle}
                     reportDetails={reportDetails}
                     setReportDetails={setReportDetails}
                     reportIncludeDiag={reportIncludeDiag}
                     setReportIncludeDiag={setReportIncludeDiag}
                     reportSubmitting={reportSubmitting}
                     myFeedbackList={myFeedbackList}
                   />
                 )}

                {page === 'credits' && (
                  <OrbitThanksHall
                    profile={profile}
                    onOpenReportTab={() => setPage('reportBug')}
                  />
                )}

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
                          ? 'Herhangi bir teknik sorun, arayüz önerisi veya özellik talebi için Sorun Bildir ve Fikir Paylaş sayfasını kullanabilir ya da doğrudan Orbit Destek ekibine ulaşabilirsin. Tüm tanılama paketleri gizlilik için e-posta ve oturum anahtarlarından arındırılır.'
                          : '• Gerçek WebRTC Ekran Paylaşımı & Ayrı İzin: Ses odalarında ve 1:1 aramalarda 720p/1080p/Kaynak çözünürlük, 15/30/60 FPS, sistem/sekme sesi aktarımı, tam ekran izleme ve özel "Ekran Paylaşımı" rol/kanal izni.\n• Gelişmiş Sohbet & İmleç Düzeni: Emoji ve @bahsetme eklemeleri artık sona atmak yerine doğrudan imleç konumuna (veya metin başlangıcına) eklenir; alt konu (thread) emoji seçicisi ve tutarlı tepki sıralaması aktif.\n• LaunchPad (Ctrl/Cmd+K) & Akıllı Ayarlar: Sunucu, kanal ve DM\'ler arası hızlı geçiş, güvenli uygulama içi bağlantı önizlemesi, veri tasarrufu modu ve gelişmiş ayar kararlılığı.\n• Orbit Onaylı Resmi Sunucu & Animasyonlu Rozetler: Orbit Özel Bot (/yardim, /kurallar, /durum, /anket), Resmî Teşekkürler Sicili ve 8+ animasyonlu rozet.'}
                      </p>

                      {page === 'support' && (
                        <div className="pt-2 flex flex-wrap gap-2">
                          <Button
                            variant="primary"
                            size="sm"
                            leftIcon={Bug}
                            onClick={() => setPage('reportBug')}
                          >
                            Sorun / Öneri Bildir
                          </Button>
                          <Button
                            variant="secondary"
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

                    {page === 'support' && debugPayloadJson && (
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
