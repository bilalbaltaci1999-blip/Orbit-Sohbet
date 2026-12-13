import React, { useEffect, useMemo, useRef, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import {
  AlertCircle,
  Camera,
  Check,
  CheckCircle2,
  ChevronRight,
  Image as ImageIcon,
  Palette,
  RotateCcw,
  Search,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  Icon,
  Input,
  Modal,
  Switch,
  Textarea,
} from '../design-system';
import { useOrbitSettings } from '../context/SettingsContext';
import { db } from '../lib/firebase';
import { resolveUserOrbitBadges } from '../lib/orbitBadges';
import {
  checkUsernameAvailable,
  syncUserAvatarToJoinedServers,
  translateOrbitFirestoreError,
  updateOrbitProfile,
  updateServerMemberProfile,
  updateUserEconomyOrCosmetic,
} from '../lib/orbitFirestore';
import {
  compressAvatarFileToDataUrl,
  compressBannerFileToDataUrl,
  detectAnimatedImageFile,
  isAnimatedImageDataUrl,
  readFileAsDataUrl,
} from '../lib/orbitMediaUtils';
import { ImageCropModal } from './modals/ImageCropModal';
import {
  ORBIT_AVATAR_ASSETS,
  ORBIT_AVATAR_DECORATION_PRESETS,
  ORBIT_AVATAR_FRAME_PRESETS,
  ORBIT_BANNER_PRESETS,
  ORBIT_DISPLAY_NAME_STYLES,
  ORBIT_NAMEPLATE_PRESETS,
  ORBIT_PROFILE_EFFECT_PRESETS,
  ORBIT_STATUS_META,
  type JoinedServerRef,
  type OrbitAvatarId,
  type ServerMemberItem,
  type UserPublicProfile,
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
import {
  OrbitAvatar,
  OrbitDisplayName,
  OrbitNameplateBackdrop,
  OrbitProfileEffectOverlay,
} from './OrbitBrand';
import { OrbitBadgeStrip } from './OrbitBadges';

type ProfileEditorSection = 'identity' | 'visuals' | 'style';

interface NoticeState {
  type: 'success' | 'error' | 'info';
  text: string;
}

interface ServerSnapshot {
  nickname: string;
  displayNameStyle: string;
  serverPronouns: string;
  serverBio: string;
  serverAvatarId: OrbitAvatarId;
  serverAvatarUrl: string;
  serverBannerStyle: string;
  serverBannerUrl: string;
  avatarFrame: string;
  avatarDecoration: string;
  serverNameplate: string;
}

function getBannerGradient(styleId?: string): string {
  return (
    ORBIT_BANNER_PRESETS.find((b) => b.id === styleId)?.grad ||
    'from-indigo-600 via-violet-700 to-purple-900'
  );
}

export function OrbitProfileEditor({
  open,
  profile,
  initialTab = 'main',
  joinedServers = [],
  activeServerId,
}: {
  open: boolean;
  profile: UserPublicProfile;
  initialTab?: 'main' | 'server';
  joinedServers?: JoinedServerRef[];
  activeServerId?: string;
}) {
  const [profileTab, setProfileTab] = useState<'main' | 'server'>(
    joinedServers.length > 0 ? initialTab : 'main'
  );
  const [sectionTab, setSectionTab] = useState<ProfileEditorSection>('identity');

  // Main profile state
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [displayNameStyle, setDisplayNameStyle] = useState(
    sanitizeDisplayNameStyle(profile.displayNameStyle)
  );
  const [username, setUsername] = useState(profile.username);
  const [avatarId, setAvatarId] = useState<OrbitAvatarId>(profile.avatarId || 'eclipse');
  const [customAvatarUrl, setCustomAvatarUrl] = useState(profile.customAvatarUrl || '');
  const [customBannerUrl, setCustomBannerUrl] = useState(profile.customBannerUrl || '');
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [bannerUploading, setBannerUploading] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const bannerInputRef = useRef<HTMLInputElement | null>(null);
  const [bio, setBio] = useState(profile.bio || '');
  const [pronouns, setPronouns] = useState(profile.pronouns || '');
  const [bannerStyle, setBannerStyle] = useState(profile.bannerStyle || 'nebula');
  const [avatarFrame, setAvatarFrame] = useState(profile.avatarFrame || 'orbit_pulse');
  const [avatarDecoration, setAvatarDecoration] = useState(profile.avatarDecoration || 'none');
  const [profileEffect, setProfileEffect] = useState(profile.profileEffect || 'none');
  const [nameplateStyle, setNameplateStyle] = useState(profile.nameplateStyle || 'none');
  const [serverTagServerId, setServerTagServerId] = useState(profile.serverTagServerId || '');
  const [serverTagLabel, setServerTagLabel] = useState(profile.serverTagLabel || '');
  const [tagModalOpen, setTagModalOpen] = useState(false);
  const [tagDraft, setTagDraft] = useState('');
  const [tagDraftError, setTagDraftError] = useState<string | null>(null);
  const [showBadges, setShowBadges] = useState(profile.showBadges !== false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileNotice, setProfileNotice] = useState<NoticeState | null>(null);

  // Per-server profile state
  const [selectedServerId, setSelectedServerId] = useState<string>(
    activeServerId || joinedServers[0]?.serverId || ''
  );
  const [serverPickerOpen, setServerPickerOpen] = useState(false);
  const [serverPickerQuery, setServerPickerQuery] = useState('');
  const [serverProfileLoading, setServerProfileLoading] = useState(false);
  const [loadedServerSnap, setLoadedServerSnap] = useState<ServerSnapshot | null>(null);
  const [serverNickname, setServerNickname] = useState('');
  const [serverDisplayNameStyle, setServerDisplayNameStyle] = useState('default');
  const [serverPronouns, setServerPronouns] = useState('');
  const [serverBio, setServerBio] = useState('');
  const [serverAvatarId, setServerAvatarId] = useState<OrbitAvatarId>(
    profile.avatarId || 'eclipse'
  );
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
  const { settings } = useOrbitSettings();
  const [serverProfileSaving, setServerProfileSaving] = useState(false);
  const [serverProfileNotice, setServerProfileNotice] = useState<NoticeState | null>(null);
  const [cropModalState, setCropModalState] = useState<{
    mode: 'avatar' | 'banner';
    target: 'main' | 'server';
    sourceDataUrl: string;
  } | null>(null);

  const loadedUidRef = useRef<string | null>(null);
  const earnedPreviewBadges = useMemo(
    () =>
      resolveUserOrbitBadges({
        profile,
        settings,
        joinedServers,
      }),
    [profile, settings, joinedServers]
  );

  const applyMainFromProfile = (p: UserPublicProfile) => {
    setDisplayName(p.displayName);
    setDisplayNameStyle(sanitizeDisplayNameStyle(p.displayNameStyle));
    setUsername(p.username);
    setAvatarId(p.avatarId || 'eclipse');
    setCustomAvatarUrl(p.customAvatarUrl || '');
    setCustomBannerUrl(p.customBannerUrl || '');
    setBio(p.bio || '');
    setPronouns(p.pronouns || '');
    setBannerStyle(p.bannerStyle || 'nebula');
    setAvatarFrame(p.avatarFrame || 'orbit_pulse');
    setAvatarDecoration(p.avatarDecoration || 'none');
    setProfileEffect(p.profileEffect || 'none');
    setNameplateStyle(p.nameplateStyle || 'none');
    setServerTagServerId(p.serverTagServerId || '');
    setServerTagLabel(p.serverTagLabel || '');
    setShowBadges(p.showBadges !== false);
  };

  useEffect(() => {
    if (!open) {
      loadedUidRef.current = null;
      return;
    }
    if (loadedUidRef.current === profile.uid) return;
    loadedUidRef.current = profile.uid;
    setProfileTab(joinedServers.length > 0 ? initialTab : 'main');
    setSelectedServerId(activeServerId || joinedServers[0]?.serverId || '');
    setProfileNotice(null);
    setServerProfileNotice(null);
    applyMainFromProfile(profile);
  }, [open, profile, initialTab, activeServerId, joinedServers]);

  const applyServerSnapshot = (snap: ServerSnapshot) => {
    setServerNickname(snap.nickname);
    setServerDisplayNameStyle(snap.displayNameStyle);
    setServerPronouns(snap.serverPronouns);
    setServerBio(snap.serverBio);
    setServerAvatarId(snap.serverAvatarId);
    setServerAvatarUrl(snap.serverAvatarUrl);
    setServerBannerStyle(snap.serverBannerStyle);
    setServerBannerUrl(snap.serverBannerUrl);
    setServerFrame(snap.avatarFrame);
    setServerDecoration(snap.avatarDecoration);
    setServerNameplate(snap.serverNameplate);
  };

  useEffect(() => {
    if (!open || profileTab !== 'server' || !selectedServerId || !profile.uid) {
      return;
    }
    let active = true;
    setServerProfileLoading(true);
    setServerProfileNotice(null);
    void getDoc(doc(db, 'servers', selectedServerId, 'members', profile.uid))
      .then((snap) => {
        if (!active) return;
        const m = snap.exists() ? (snap.data() as ServerMemberItem) : null;
        const nextSnap: ServerSnapshot = {
          nickname: m?.nickname || '',
          displayNameStyle: sanitizeDisplayNameStyle(m?.displayNameStyle),
          serverPronouns: m?.serverPronouns || '',
          serverBio: m?.serverBio || '',
          serverAvatarId: m?.serverAvatarId || m?.avatarId || profile.avatarId || 'eclipse',
          serverAvatarUrl: m?.serverAvatarUrl || '',
          serverBannerStyle: m?.serverBannerStyle || '',
          serverBannerUrl: m?.serverBannerUrl || '',
          avatarFrame: m?.avatarFrame || 'none',
          avatarDecoration: m?.avatarDecoration || 'none',
          serverNameplate: m?.serverNameplate || 'none',
        };
        setLoadedServerSnap(nextSnap);
        applyServerSnapshot(nextSnap);
      })
      .catch(() => {
        if (!active) return;
        const fallbackSnap: ServerSnapshot = {
          nickname: '',
          displayNameStyle: 'default',
          serverPronouns: '',
          serverBio: '',
          serverAvatarId: profile.avatarId || 'eclipse',
          serverAvatarUrl: '',
          serverBannerStyle: '',
          serverBannerUrl: '',
          avatarFrame: 'none',
          avatarDecoration: 'none',
          serverNameplate: 'none',
        };
        setLoadedServerSnap(fallbackSnap);
        applyServerSnapshot(fallbackSnap);
      })
      .finally(() => {
        if (active) setServerProfileLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, profileTab, selectedServerId, profile.uid, profile.avatarId]);

  const selectedServerObj = useMemo(
    () => joinedServers.find((s) => s.serverId === selectedServerId) || joinedServers[0] || null,
    [joinedServers, selectedServerId]
  );

  const filteredModalServers = useMemo(() => {
    const q = serverPickerQuery.trim().toLowerCase();
    if (!q) return joinedServers;
    return joinedServers.filter((s) => s.name.toLowerCase().includes(q));
  }, [joinedServers, serverPickerQuery]);

  const isMainDirty = useMemo(() => {
    return (
      displayName !== profile.displayName ||
      displayNameStyle !== sanitizeDisplayNameStyle(profile.displayNameStyle) ||
      username !== profile.username ||
      avatarId !== (profile.avatarId || 'eclipse') ||
      customAvatarUrl !== (profile.customAvatarUrl || '') ||
      customBannerUrl !== (profile.customBannerUrl || '') ||
      bio !== (profile.bio || '') ||
      pronouns !== (profile.pronouns || '') ||
      bannerStyle !== (profile.bannerStyle || 'nebula') ||
      avatarFrame !== (profile.avatarFrame || 'orbit_pulse') ||
      avatarDecoration !== (profile.avatarDecoration || 'none') ||
      profileEffect !== (profile.profileEffect || 'none') ||
      nameplateStyle !== (profile.nameplateStyle || 'none') ||
      serverTagServerId !== (profile.serverTagServerId || '') ||
      serverTagLabel !== (profile.serverTagLabel || '') ||
      showBadges !== (profile.showBadges !== false)
    );
  }, [
    displayName,
    displayNameStyle,
    username,
    avatarId,
    customAvatarUrl,
    customBannerUrl,
    bio,
    pronouns,
    bannerStyle,
    avatarFrame,
    avatarDecoration,
    profileEffect,
    nameplateStyle,
    serverTagServerId,
    serverTagLabel,
    showBadges,
    profile,
  ]);

  const isServerDirty = useMemo(() => {
    if (!loadedServerSnap) return false;
    return (
      serverNickname !== loadedServerSnap.nickname ||
      serverDisplayNameStyle !== loadedServerSnap.displayNameStyle ||
      serverPronouns !== loadedServerSnap.serverPronouns ||
      serverBio !== loadedServerSnap.serverBio ||
      serverAvatarId !== loadedServerSnap.serverAvatarId ||
      serverAvatarUrl !== loadedServerSnap.serverAvatarUrl ||
      serverBannerStyle !== loadedServerSnap.serverBannerStyle ||
      serverBannerUrl !== loadedServerSnap.serverBannerUrl ||
      serverFrame !== loadedServerSnap.avatarFrame ||
      serverDecoration !== loadedServerSnap.avatarDecoration ||
      serverNameplate !== loadedServerSnap.serverNameplate
    );
  }, [
    loadedServerSnap,
    serverNickname,
    serverDisplayNameStyle,
    serverPronouns,
    serverBio,
    serverAvatarId,
    serverAvatarUrl,
    serverBannerStyle,
    serverBannerUrl,
    serverFrame,
    serverDecoration,
    serverNameplate,
  ]);

  const hasServerOverrides = Boolean(
    serverNickname.trim() ||
      serverDisplayNameStyle !== 'default' ||
      serverPronouns.trim() ||
      serverBio.trim() ||
      serverAvatarUrl ||
      serverBannerStyle ||
      serverBannerUrl ||
      serverFrame !== 'none' ||
      serverDecoration !== 'none' ||
      serverNameplate !== 'none'
  );

  const activeCustomStatus = resolveActiveCustomStatus(profile);
  const statusMeta = ORBIT_STATUS_META[profile.status];

  const handleUploadMainAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAvatarUploading(true);
    setProfileNotice(null);
    try {
      const animated = await detectAnimatedImageFile(file);
      if (animated) {
        const dataUrl = await compressAvatarFileToDataUrl(file);
        setCustomAvatarUrl(dataUrl);
        setProfileNotice({
          type: 'info',
          text: 'Hareketli profil fotoğrafı kareleri korunarak hazırlandı. Kalıcı olması için Kaydet butonuna bas.',
        });
      } else {
        const rawDataUrl = await readFileAsDataUrl(file);
        setCropModalState({
          mode: 'avatar',
          target: 'main',
          sourceDataUrl: rawDataUrl,
        });
      }
    } catch (err) {
      setProfileNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Profil fotoğrafı yüklenemedi.',
      });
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
      const animated = await detectAnimatedImageFile(file);
      if (animated) {
        const dataUrl = await compressBannerFileToDataUrl(file);
        setCustomBannerUrl(dataUrl);
        setProfileNotice({
          type: 'info',
          text: 'Hareketli profil afişi hazırlandı. Kalıcı olması için Kaydet butonuna bas.',
        });
      } else {
        const rawDataUrl = await readFileAsDataUrl(file);
        setCropModalState({
          mode: 'banner',
          target: 'main',
          sourceDataUrl: rawDataUrl,
        });
      }
    } catch (err) {
      setProfileNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Profil afişi yüklenemedi.',
      });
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
      const animated = await detectAnimatedImageFile(file);
      if (animated) {
        const dataUrl = await compressAvatarFileToDataUrl(file);
        setServerAvatarUrl(dataUrl);
        setServerProfileNotice({
          type: 'info',
          text: 'Hareketli sunucu avatarı kareleri korunarak hazırlandı. Uygulamak için Kaydet butonuna bas.',
        });
      } else {
        const rawDataUrl = await readFileAsDataUrl(file);
        setCropModalState({
          mode: 'avatar',
          target: 'server',
          sourceDataUrl: rawDataUrl,
        });
      }
    } catch (err) {
      setServerProfileNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Sunucu avatarı yüklenemedi.',
      });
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
      const animated = await detectAnimatedImageFile(file);
      if (animated) {
        const dataUrl = await compressBannerFileToDataUrl(file);
        setServerBannerUrl(dataUrl);
        setServerProfileNotice({
          type: 'info',
          text: 'Hareketli sunucu afişi hazırlandı. Uygulamak için Kaydet butonuna bas.',
        });
      } else {
        const rawDataUrl = await readFileAsDataUrl(file);
        setCropModalState({
          mode: 'banner',
          target: 'server',
          sourceDataUrl: rawDataUrl,
        });
      }
    } catch (err) {
      setServerProfileNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Sunucu afişi yüklenemedi.',
      });
    } finally {
      setServerBannerUploading(false);
    }
  };

  const saveMainProfile = async () => {
    setProfileNotice(null);
    const dErr = validateDisplayName(displayName);
    if (dErr) {
      setProfileNotice({ type: 'error', text: dErr });
      setSectionTab('identity');
      return;
    }
    const uErr = validateUsername(username);
    if (uErr) {
      setProfileNotice({ type: 'error', text: uErr });
      setSectionTab('identity');
      return;
    }
    const cleanServerTag = normalizeServerTagInput(serverTagLabel);
    const tErr = validateServerTag(cleanServerTag);
    if (tErr) {
      setProfileNotice({ type: 'error', text: tErr });
      setSectionTab('identity');
      return;
    }

    setProfileSaving(true);
    try {
      if (username !== profile.username) {
        const avail = await checkUsernameAvailable(username);
        if (!avail) {
          setProfileNotice({ type: 'error', text: 'Bu kullanıcı adı zaten alınmış.' });
          setSectionTab('identity');
          setProfileSaving(false);
          return;
        }
      }
      const cleanDisplayName = displayName.trim().slice(0, 32);
      const cleanBio = bio.trim().slice(0, ORBIT_LIMITS.BIO_MAX);
      const cleanPronouns = pronouns.trim().slice(0, 32);
      const initialShowBadges = profile.showBadges !== false;
      await updateOrbitProfile({
        uid: profile.uid,
        currentUsername: profile.username,
        nextUsername: username,
        displayName: cleanDisplayName,
        displayNameStyle,
        avatarId,
        customAvatarUrl,
        customBannerUrl,
        status: profile.status,
        bio: cleanBio,
        pronouns: cleanPronouns,
        bannerStyle,
        avatarFrame,
        avatarDecoration,
        profileEffect,
        nameplateStyle,
        serverTagServerId,
        serverTagLabel: cleanServerTag,
        ...(showBadges !== initialShowBadges ? { showBadges } : {}),
      });
      await syncUserAvatarToJoinedServers(
        profile.uid,
        joinedServers.map((s) => s.serverId),
        customAvatarUrl
      );
      setDisplayName(cleanDisplayName);
      setBio(cleanBio);
      setPronouns(cleanPronouns);
      setServerTagLabel(cleanServerTag);
      setProfileNotice({
        type: 'success',
        text: 'Profil değişikliklerin kaydedildi ve tüm alanlara uygulandı.',
      });
    } catch (err) {
      console.error('Main profile save error:', err);
      setProfileNotice({
        type: 'error',
        text: translateOrbitFirestoreError(
          err,
          'Profil güncellenirken bir hata oluştu. Lütfen tekrar dene.'
        ),
      });
    } finally {
      setProfileSaving(false);
    }
  };

  const saveServerProfile = async () => {
    if (!selectedServerObj) return;
    setServerProfileNotice(null);
    const nickErr = validateNickname(serverNickname);
    if (nickErr) {
      setServerProfileNotice({ type: 'error', text: nickErr });
      setSectionTab('identity');
      return;
    }
    setServerProfileSaving(true);
    try {
      const cleanNickname = serverNickname.trim().slice(0, 32);
      const cleanServerBio = serverBio.trim().slice(0, 160);
      const cleanServerPronouns = serverPronouns.trim().slice(0, 32);
      await updateServerMemberProfile({
        serverId: selectedServerObj.serverId,
        uid: profile.uid,
        nickname: cleanNickname,
        displayNameStyle: serverDisplayNameStyle,
        serverBio: cleanServerBio,
        serverPronouns: cleanServerPronouns,
        serverAvatarId,
        serverAvatarUrl,
        serverBannerStyle,
        serverBannerUrl,
        serverNameplate,
        avatarFrame: serverFrame,
        avatarDecoration: serverDecoration,
      });
      setServerNickname(cleanNickname);
      setServerBio(cleanServerBio);
      setServerPronouns(cleanServerPronouns);
      setLoadedServerSnap({
        nickname: cleanNickname,
        displayNameStyle: serverDisplayNameStyle,
        serverPronouns: cleanServerPronouns,
        serverBio: cleanServerBio,
        serverAvatarId,
        serverAvatarUrl,
        serverBannerStyle,
        serverBannerUrl,
        avatarFrame: serverFrame,
        avatarDecoration: serverDecoration,
        serverNameplate,
      });
      setServerProfileNotice({
        type: 'success',
        text: `${selectedServerObj.name} sunucu profilin kaydedildi.`,
      });
    } catch (err) {
      console.error('Server profile save error:', err);
      setServerProfileNotice({
        type: 'error',
        text: translateOrbitFirestoreError(
          err,
          'Sunucu profili kaydedilirken bir hata oluştu.'
        ),
      });
    } finally {
      setServerProfileSaving(false);
    }
  };

  const renderNotice = (notice: NoticeState | null) => {
    if (!notice) return null;
    const toneClass =
      notice.type === 'error'
        ? 'bg-[var(--orb-danger-soft)] text-[var(--orb-danger-text)] border-[var(--orb-danger)]/30'
        : notice.type === 'success'
          ? 'bg-[var(--orb-success-soft)] text-[var(--orb-success-text)] border-[var(--orb-success)]/30'
          : 'bg-[var(--orb-accent-soft)] text-[var(--orb-accent-text)] border-[var(--orb-border-subtle)]';
    return (
      <div
        role="status"
        className={`rounded-[var(--orb-radius-lg)] border px-3.5 py-2.5 text-xs font-medium flex items-center gap-2 ${toneClass}`}
      >
        <Icon
          icon={notice.type === 'error' ? AlertCircle : CheckCircle2}
          size="sm"
          className="shrink-0"
        />
        <span>{notice.text}</span>
      </div>
    );
  };

  const sectionTabs: { id: ProfileEditorSection; label: string; icon: typeof User }[] = [
    { id: 'identity', label: 'Kimlik', icon: User },
    { id: 'visuals', label: 'Görseller', icon: ImageIcon },
    { id: 'style', label: profileTab === 'main' ? 'Stil & Rozet' : 'Stil', icon: Sparkles },
  ];

  // Shared preview card values based on active tab
  const isServerScope = profileTab === 'server' && Boolean(selectedServerObj);
  const previewBannerGrad = getBannerGradient(
    isServerScope ? serverBannerStyle || bannerStyle : bannerStyle
  );
  const previewBannerUrl = isServerScope ? serverBannerUrl || customBannerUrl : customBannerUrl;
  const previewAvatarId = isServerScope ? serverAvatarId : avatarId;
  const previewAvatarUrl = isServerScope ? serverAvatarUrl || customAvatarUrl : customAvatarUrl;
  const previewDisplayName = isServerScope
    ? serverNickname.trim() || profile.displayName
    : displayName || profile.displayName;
  const previewDisplayStyle = isServerScope
    ? serverDisplayNameStyle !== 'default'
      ? serverDisplayNameStyle
      : displayNameStyle
    : displayNameStyle;
  const previewFrame = isServerScope
    ? serverFrame !== 'none'
      ? serverFrame
      : avatarFrame
    : avatarFrame;
  const previewDecoration = isServerScope
    ? serverDecoration !== 'none'
      ? serverDecoration
      : avatarDecoration
    : avatarDecoration;
  const previewPronouns = isServerScope
    ? serverPronouns.trim() || pronouns.trim()
    : pronouns.trim();
  const previewBio = isServerScope ? serverBio.trim() || bio.trim() : bio.trim();
  const previewNameplate = isServerScope
    ? serverNameplate !== 'none'
      ? serverNameplate
      : nameplateStyle
    : nameplateStyle;

  const currentDirty = isServerScope ? isServerDirty : isMainDirty;
  const currentSaving = isServerScope ? serverProfileSaving : profileSaving;

  const handleTriggerBannerUpload = () => {
    if (isServerScope) serverBannerInputRef.current?.click();
    else bannerInputRef.current?.click();
  };

  const handleTriggerAvatarUpload = () => {
    if (isServerScope) serverAvatarInputRef.current?.click();
    else avatarInputRef.current?.click();
  };

  const handleResetEdits = () => {
    if (isServerScope) {
      if (loadedServerSnap) applyServerSnapshot(loadedServerSnap);
      setServerProfileNotice(null);
    } else {
      applyMainFromProfile(profile);
      setProfileNotice(null);
    }
  };

  const handlePrimarySave = () => {
    if (isServerScope) void saveServerProfile();
    else void saveMainProfile();
  };

  return (
    <div className="space-y-4">
      {/* Hidden file inputs */}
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

      {/* Top Scope Switcher (Ana Profil vs Sunucu Başına) */}
      {joinedServers.length > 0 && (
        <div
          role="tablist"
          aria-label="Profil kapsamı"
          className="grid grid-cols-2 gap-1 p-1 rounded-[var(--orb-radius-xl)] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={profileTab === 'main'}
            onClick={() => setProfileTab('main')}
            className={`min-h-[44px] px-3 rounded-[var(--orb-radius-lg)] text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              profileTab === 'main'
                ? 'bg-[var(--orb-bg-elevated)] text-[var(--orb-text-primary)] shadow-[var(--orb-shadow-1)]'
                : 'text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)]'
            }`}
          >
            Ana Profil
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={profileTab === 'server'}
            onClick={() => setProfileTab('server')}
            className={`min-h-[44px] px-3 rounded-[var(--orb-radius-lg)] text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              profileTab === 'server'
                ? 'bg-[var(--orb-bg-elevated)] text-[var(--orb-text-primary)] shadow-[var(--orb-shadow-1)]'
                : 'text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)]'
            }`}
          >
            Sunucu Başına
          </button>
        </div>
      )}

      {/* Server Selector Bar when editing per-server profile */}
      {isServerScope && selectedServerObj && (
        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setServerPickerQuery('');
              setServerPickerOpen(true);
            }}
            className="flex-1 min-h-[48px] px-3.5 py-2 rounded-[var(--orb-radius-xl)] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] hover:bg-[var(--orb-bg-hover)] flex items-center justify-between gap-3 cursor-pointer transition-colors"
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
              <span className="text-left min-w-0">
                <span className="block text-[11px] text-[var(--orb-text-muted)] leading-none mb-0.5">
                  Düzenlenen Sunucu
                </span>
                <span className="block text-sm font-semibold text-[var(--orb-text-primary)] truncate">
                  {selectedServerObj.name}
                </span>
              </span>
            </span>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--orb-accent-text)] shrink-0">
              <span>Değiştir</span>
              <Icon icon={ChevronRight} size="sm" />
            </span>
          </button>

          {hasServerOverrides && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              leftIcon={RotateCcw}
              className="min-h-[44px] sm:min-h-[48px] shrink-0"
              onClick={() => {
                setServerNickname('');
                setServerDisplayNameStyle('default');
                setServerPronouns('');
                setServerBio('');
                setServerAvatarId(profile.avatarId || 'eclipse');
                setServerAvatarUrl('');
                setServerBannerStyle('');
                setServerBannerUrl('');
                setServerFrame('none');
                setServerDecoration('none');
                setServerNameplate('none');
                setServerProfileNotice({
                  type: 'info',
                  text: 'Sunucu özelleştirmeleri sıfırlandı. Uygulamak için Kaydet butonuna bas.',
                });
              }}
            >
              Varsayılana Dön
            </Button>
          )}
        </div>
      )}

      {/* Responsive Split: Left Sticky Preview (lg+) / Top Compact Preview (<lg), Right Sectioned Editor */}
      <div className="space-y-4 lg:grid lg:grid-cols-[290px_minmax(0,1fr)] lg:gap-5 lg:items-start lg:space-y-0">
        {/* LIVE PREVIEW COLUMN */}
        <div className="space-y-3 lg:sticky lg:top-0">
          <Card
            padding="none"
            surface="dock"
            className="overflow-hidden border border-[var(--orb-border-subtle)] shadow-[var(--orb-shadow-2)]"
          >
            <div className={`relative h-24 bg-gradient-to-r ${previewBannerGrad} overflow-hidden`}>
              {previewBannerUrl && (
                <img
                  src={previewBannerUrl}
                  alt="Profil afişi önizlemesi"
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover"
                />
              )}
              <OrbitProfileEffectOverlay effectId={profileEffect} />
              <div className="absolute top-2 right-2 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleTriggerBannerUpload}
                  disabled={bannerUploading || serverBannerUploading}
                  className="min-h-[36px] px-2.5 py-1 rounded-[var(--orb-radius-md)] bg-black/60 hover:bg-black/80 border border-white/15 text-[11px] font-semibold text-white inline-flex items-center gap-1.5 backdrop-blur-xs cursor-pointer transition-colors"
                >
                  <Icon icon={Camera} size="xs" />
                  <span>
                    {bannerUploading || serverBannerUploading ? 'Yükleniyor...' : 'Afiş'}
                  </span>
                </button>
                {(isServerScope ? serverBannerUrl : customBannerUrl) && (
                  <button
                    type="button"
                    aria-label="Özel afişi kaldır"
                    onClick={() =>
                      isServerScope ? setServerBannerUrl('') : setCustomBannerUrl('')
                    }
                    className="w-9 h-9 rounded-[var(--orb-radius-md)] bg-black/60 hover:bg-black/80 border border-white/15 text-white flex items-center justify-center backdrop-blur-xs cursor-pointer transition-colors"
                  >
                    <Icon icon={Trash2} size="xs" />
                  </button>
                )}
              </div>
            </div>

            <div className="px-4 pb-4 -mt-9 relative z-10 space-y-2.5">
              <div className="flex items-end justify-between gap-2">
                <button
                  type="button"
                  onClick={handleTriggerAvatarUpload}
                  disabled={avatarUploading || serverAvatarUploading}
                  aria-label="Profil fotoğrafını değiştir"
                  className="relative rounded-full p-1 bg-[var(--orb-bg-dock)] shadow-[var(--orb-shadow-2)] shrink-0 group cursor-pointer"
                >
                  <OrbitAvatar
                    avatarId={previewAvatarId}
                    customUrl={previewAvatarUrl}
                    displayName={previewDisplayName}
                    size="lg"
                    frame={previewFrame}
                    decoration={previewDecoration}
                  />
                  {/* Live presence indicator */}
                  <span
                    title={statusMeta.label}
                    className={`absolute bottom-1 right-1 w-3.5 h-3.5 rounded-full border-2 border-[var(--orb-bg-dock)] ${statusMeta.dotClass}`}
                  />
                  {/* Always-visible touch edit badge */}
                  <span
                    aria-hidden="true"
                    className="absolute bottom-1 left-0.5 w-6 h-6 rounded-full bg-[var(--orb-bg-elevated)] border border-[var(--orb-border-subtle)] text-[var(--orb-text-primary)] flex items-center justify-center shadow-[var(--orb-shadow-1)] group-hover:scale-105 transition-transform"
                  >
                    <Icon icon={Camera} size="xs" className="w-3 h-3" />
                  </span>
                </button>

                {!isServerScope && activeCustomStatus && (
                  <div className="mb-1 px-2.5 py-1 rounded-[var(--orb-radius-lg)] bg-[var(--orb-bg-elevated)] border border-[var(--orb-border-subtle)] text-xs text-[var(--orb-text-primary)] truncate max-w-[180px]">
                    {activeCustomStatus.emoji ? `${activeCustomStatus.emoji} ` : ''}
                    {activeCustomStatus.text}
                  </div>
                )}
              </div>

              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <p className="text-base font-bold text-[var(--orb-text-primary)] truncate">
                    <OrbitDisplayName name={previewDisplayName} styleId={previewDisplayStyle} />
                  </p>
                  {isAnimatedImageDataUrl(previewAvatarUrl) && (
                    <Badge tone="accent" size="sm">
                      Hareketli
                    </Badge>
                  )}
                  {!isServerScope && serverTagLabel && (
                    <button
                      type="button"
                      onClick={() => {
                        setTagDraft(normalizeServerTagInput(serverTagLabel));
                        setTagDraftError(null);
                        setTagModalOpen(true);
                      }}
                      title="Sunucu etiketini düzenle"
                      className="cursor-pointer"
                    >
                      <Badge tone="accent" size="sm" className="font-mono uppercase">
                        {serverTagLabel}
                      </Badge>
                    </button>
                  )}
                </div>

                <p className="text-xs text-[var(--orb-text-muted)] truncate">
                  <span className="font-mono">
                    @{isServerScope ? profile.username : username || profile.username}
                  </span>
                  {previewPronouns ? ` · ${previewPronouns}` : ''}
                  {` · ${statusMeta.label}`}
                </p>

                {!isServerScope && showBadges && earnedPreviewBadges.length > 0 && (
                  <div className="pt-1">
                    <OrbitBadgeStrip
                      badgeIds={earnedPreviewBadges}
                      maxVisible={7}
                      size="xs"
                    />
                  </div>
                )}

                {previewBio && (
                  <p className="text-xs text-[var(--orb-text-secondary)] pt-1 line-clamp-3 leading-relaxed">
                    {previewBio}
                  </p>
                )}
              </div>

              {previewNameplate && previewNameplate !== 'none' && (
                <div className="relative h-9 rounded-[var(--orb-radius-lg)] border border-[var(--orb-border-subtle)] overflow-hidden flex items-center px-3">
                  <OrbitNameplateBackdrop styleId={previewNameplate} />
                  <span className="relative z-10 text-xs font-semibold text-white truncate">
                    {previewDisplayName}
                  </span>
                </div>
              )}
            </div>
          </Card>

          {/* Desktop Quick Save & Reset Controls under Preview */}
          <div className="hidden lg:flex flex-col gap-2">
            <Button
              type="button"
              variant="primary"
              size="md"
              fullWidth
              loading={currentSaving}
              disabled={!currentDirty && !currentSaving}
              onClick={handlePrimarySave}
            >
              {currentSaving
                ? 'Kaydediliyor...'
                : currentDirty
                  ? isServerScope
                    ? 'Sunucu Profilini Kaydet'
                    : 'Değişiklikleri Kaydet'
                  : 'Tüm Değişiklikler Güncel'}
            </Button>
            {currentDirty && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                fullWidth
                leftIcon={RotateCcw}
                onClick={handleResetEdits}
              >
                Değişiklikleri Geri Al
              </Button>
            )}
          </div>
        </div>

        {/* EDITOR COLUMN */}
        <div className="space-y-4 min-w-0">
          {/* 3-Part Segmented Section Tabs */}
          <div
            role="tablist"
            aria-label="Profil düzenleme bölümleri"
            className="grid grid-cols-3 gap-1 p-1 rounded-[var(--orb-radius-xl)] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)]"
          >
            {sectionTabs.map((tab) => {
              const active = sectionTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSectionTab(tab.id)}
                  className={`min-h-[44px] px-2 rounded-[var(--orb-radius-lg)] text-xs font-semibold whitespace-nowrap flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--orb-bg-elevated)] text-[var(--orb-text-primary)] shadow-[var(--orb-shadow-1)]'
                      : 'text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)]'
                  }`}
                >
                  <Icon icon={tab.icon} size="xs" className="shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {renderNotice(isServerScope ? serverProfileNotice : profileNotice)}

          {/* SERVER LOADING STATE */}
          {isServerScope && serverProfileLoading ? (
            <Card padding="lg" surface="dock" className="text-center space-y-2">
              <div className="w-6 h-6 mx-auto rounded-full border-2 border-[var(--orb-accent)] border-t-transparent animate-spin" />
              <p className="text-xs text-[var(--orb-text-muted)]">Sunucu profilin yükleniyor...</p>
            </Card>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handlePrimarySave();
              }}
              className="space-y-4"
            >
              {/* SECTION 1: KİMLİK */}
              {sectionTab === 'identity' && (
                <Card padding="md" surface="dock" className="space-y-4">
                  {isServerScope ? (
                    <>
                      <div className="relative">
                        <Input
                          label="Sunucu Takma Adı"
                          type="text"
                          maxLength={32}
                          value={serverNickname}
                          onChange={(e) => setServerNickname(e.target.value)}
                          placeholder={profile.displayName}
                          className="pr-10"
                        />
                        {serverNickname && (
                          <button
                            type="button"
                            onClick={() => setServerNickname('')}
                            aria-label="Takma adı temizle"
                            className="absolute right-2 bottom-1.5 w-8 h-8 flex items-center justify-center text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] cursor-pointer"
                          >
                            <Icon icon={X} size="sm" />
                          </button>
                        )}
                      </div>

                      <Input
                        label="Sunucu İçi Hitaplar"
                        type="text"
                        maxLength={32}
                        value={serverPronouns}
                        onChange={(e) => setServerPronouns(e.target.value)}
                        placeholder={pronouns || 'Örn. Kaptan, Moderatör'}
                        hint="Boş bırakırsan ana profilindeki hitaplar görünür."
                      />

                      <div className="space-y-1">
                        <Textarea
                          label="Sunucuya Özel Hakkımda"
                          rows={3}
                          maxLength={160}
                          value={serverBio}
                          onChange={(e) => setServerBio(e.target.value)}
                          placeholder="Yalnızca bu sunucuda görünecek kısa bir tanıtım yaz..."
                        />
                        <p className="text-[11px] text-[var(--orb-text-muted)] text-right tabular-nums">
                          {serverBio.length}/160
                        </p>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="relative">
                          <Input
                            label="Görünen Ad"
                            type="text"
                            maxLength={32}
                            value={displayName}
                            onChange={(e) => setDisplayName(e.target.value)}
                            className="pr-10"
                          />
                          {displayName && (
                            <button
                              type="button"
                              onClick={() => setDisplayName('')}
                              aria-label="Görünen adı temizle"
                              className="absolute right-2 bottom-1.5 w-8 h-8 flex items-center justify-center text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] cursor-pointer"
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

                      <div className="space-y-1">
                        <Textarea
                          label="Biyografi"
                          rows={3}
                          maxLength={ORBIT_LIMITS.BIO_MAX}
                          value={bio}
                          onChange={(e) => setBio(e.target.value)}
                          placeholder="Kendinden, ilgi alanlarından veya projelerinden kısaca bahset..."
                        />
                        <p className="text-[11px] text-[var(--orb-text-muted)] text-right tabular-nums">
                          {bio.length}/{ORBIT_LIMITS.BIO_MAX}
                        </p>
                      </div>

                      <div className="pt-2 border-t border-[var(--orb-divider)] space-y-1.5">
                        <span className="block text-xs font-semibold text-[var(--orb-text-muted)]">
                          Sunucu Etiketi
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setTagDraft(normalizeServerTagInput(serverTagLabel));
                            setTagDraftError(null);
                            setTagModalOpen(true);
                          }}
                          className="w-full min-h-[52px] px-3.5 py-2.5 rounded-[var(--orb-radius-lg)] bg-[var(--orb-bg-primary)]/40 border border-[var(--orb-border-subtle)] hover:bg-[var(--orb-bg-hover)] flex items-center justify-between gap-2 cursor-pointer transition-colors"
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <Icon icon={Tag} size="sm" tone="accent" className="shrink-0" />
                            <span className="text-left min-w-0">
                              <span className="block text-xs font-semibold text-[var(--orb-text-primary)] truncate">
                                {serverTagLabel ? 'Etiketi Düzenle' : 'Sunucu Etiketi Ekle'}
                              </span>
                              <span className="block text-[11px] text-[var(--orb-text-muted)] truncate">
                                En fazla 5 harf veya sayıdan oluşur
                              </span>
                            </span>
                          </span>
                          <span className="inline-flex items-center gap-2 shrink-0">
                            {serverTagLabel && (
                              <Badge tone="accent" size="sm" className="font-mono tracking-wider uppercase">
                                {serverTagLabel}
                              </Badge>
                            )}
                            <Icon icon={ChevronRight} size="sm" tone="muted" />
                          </span>
                        </button>
                      </div>
                    </>
                  )}
                </Card>
              )}

              {/* SECTION 2: GÖRSELLER */}
              {sectionTab === 'visuals' && (
                <Card padding="md" surface="dock" className="space-y-5">
                  {/* Avatar Controls */}
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-bold text-[var(--orb-text-primary)]">
                            {isServerScope ? 'Sunucu Avatarı' : 'Profil Fotoğrafı'}
                          </p>
                          {isAnimatedImageDataUrl(
                            isServerScope ? serverAvatarUrl : customAvatarUrl
                          ) && (
                            <Badge tone="accent" size="sm">
                              Hareketli
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-[var(--orb-text-muted)]">
                          PNG/JPG yükleyip kırpabilir, hareketli GIF/WebP yükleyebilir veya hazır avatar seçebilirsin.
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          leftIcon={Upload}
                          loading={isServerScope ? serverAvatarUploading : avatarUploading}
                          onClick={handleTriggerAvatarUpload}
                          className="min-h-[44px]"
                        >
                          {isServerScope
                            ? serverAvatarUploading
                              ? 'Hazırlanıyor...'
                              : 'Fotoğraf Yükle'
                            : avatarUploading
                              ? 'Hazırlanıyor...'
                              : 'Fotoğraf Yükle'}
                        </Button>
                        {(isServerScope ? serverAvatarUrl : customAvatarUrl) && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            leftIcon={Trash2}
                            onClick={() =>
                              isServerScope ? setServerAvatarUrl('') : setCustomAvatarUrl('')
                            }
                            className="min-h-[44px] text-[var(--orb-danger-text)]"
                          >
                            Kaldır
                          </Button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {(['eclipse', 'horizon', 'acoustics', 'monogram'] as const).map((id) => {
                        const selected = isServerScope
                          ? !serverAvatarUrl && serverAvatarId === id
                          : !customAvatarUrl && avatarId === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => {
                              if (isServerScope) {
                                setServerAvatarUrl('');
                                setServerAvatarId(id);
                              } else {
                                setCustomAvatarUrl('');
                                setAvatarId(id);
                              }
                            }}
                            className={`relative min-h-[76px] p-2.5 rounded-[var(--orb-radius-lg)] border flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                              selected
                                ? 'border-[var(--orb-accent)] bg-[var(--orb-accent-soft)]'
                                : 'border-[var(--orb-border-subtle)] bg-[var(--orb-bg-primary)]/40 hover:bg-[var(--orb-bg-hover)]'
                            }`}
                          >
                            <OrbitAvatar
                              avatarId={id}
                              displayName={previewDisplayName}
                              size="sm"
                              frame={previewFrame}
                              decoration={previewDecoration}
                            />
                            <span className="text-[11px] font-medium text-[var(--orb-text-primary)]">
                              {id === 'monogram' ? 'Baş Harf' : ORBIT_AVATAR_ASSETS[id].label}
                            </span>
                            {selected && (
                              <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-[var(--orb-accent)] text-white flex items-center justify-center">
                                <Icon icon={Check} size="xs" className="w-2.5 h-2.5" />
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Banner Controls */}
                  <div className="pt-4 border-t border-[var(--orb-divider)] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-[var(--orb-text-primary)]">
                          {isServerScope ? 'Sunucu Profil Afişi' : 'Profil Afişi'}
                        </p>
                        <p className="text-xs text-[var(--orb-text-muted)]">
                          {isServerScope
                            ? 'Seçili temaya tekrar dokunarak ana profil afişine dönebilirsin.'
                            : 'Özel bir görsel yükle veya hazır renk geçişlerinden birini seç.'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          leftIcon={ImageIcon}
                          loading={isServerScope ? serverBannerUploading : bannerUploading}
                          onClick={handleTriggerBannerUpload}
                          className="min-h-[44px]"
                        >
                          {isServerScope
                            ? serverBannerUploading
                              ? 'Hazırlanıyor...'
                              : 'Afiş Yükle'
                            : bannerUploading
                              ? 'Hazırlanıyor...'
                              : 'Özel Afiş Yükle'}
                        </Button>
                        {(isServerScope ? serverBannerUrl : customBannerUrl) && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            leftIcon={Trash2}
                            onClick={() =>
                              isServerScope ? setServerBannerUrl('') : setCustomBannerUrl('')
                            }
                            className="min-h-[44px] text-[var(--orb-danger-text)]"
                          >
                            Kaldır
                          </Button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                      {ORBIT_BANNER_PRESETS.map((b) => {
                        const selected = isServerScope
                          ? !serverBannerUrl && serverBannerStyle === b.id
                          : !customBannerUrl && bannerStyle === b.id;
                        return (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => {
                              if (isServerScope) {
                                setServerBannerUrl('');
                                setServerBannerStyle(serverBannerStyle === b.id ? '' : b.id);
                              } else {
                                setCustomBannerUrl('');
                                setBannerStyle(b.id);
                              }
                            }}
                            className={`relative min-h-[58px] rounded-[var(--orb-radius-lg)] p-1.5 border text-center cursor-pointer transition-colors ${
                              selected
                                ? 'border-[var(--orb-accent)] bg-[var(--orb-accent-soft)]'
                                : 'border-[var(--orb-border-subtle)] bg-[var(--orb-bg-primary)]/40 hover:bg-[var(--orb-bg-hover)]'
                            }`}
                          >
                            <div className={`h-6 rounded-[var(--orb-radius-sm)] bg-gradient-to-r ${b.grad}`} />
                            <span className="text-[11px] font-medium text-[var(--orb-text-primary)] block mt-1 truncate">
                              {b.label}
                            </span>
                            {selected && (
                              <span className="absolute top-2 right-2 w-4 h-4 rounded-full bg-black/65 text-white flex items-center justify-center">
                                <Icon icon={Check} size="xs" className="w-2.5 h-2.5" />
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </Card>
              )}

              {/* SECTION 3: STİL & ROZET */}
              {sectionTab === 'style' && (
                <Card padding="md" surface="dock" className="space-y-5">
                  {/* Display Name Style */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[var(--orb-text-primary)]">
                        Görünen Ad Stili
                      </span>
                      <span className="text-[11px] text-[var(--orb-text-muted)]">
                        {ORBIT_DISPLAY_NAME_STYLES.find(
                          (s) =>
                            s.id === (isServerScope ? serverDisplayNameStyle : displayNameStyle)
                        )?.label || 'Standart'}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {ORBIT_DISPLAY_NAME_STYLES.map((st) => {
                        const activeId = isServerScope ? serverDisplayNameStyle : displayNameStyle;
                        const selected = activeId === st.id;
                        return (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() =>
                              isServerScope
                                ? setServerDisplayNameStyle(st.id)
                                : setDisplayNameStyle(st.id)
                            }
                            className={`min-h-[56px] px-3 py-2 rounded-[var(--orb-radius-lg)] border text-left transition-colors cursor-pointer ${
                              selected
                                ? 'border-[var(--orb-accent)] bg-[var(--orb-accent-soft)]'
                                : 'border-[var(--orb-border-subtle)] bg-[var(--orb-bg-primary)]/40 hover:bg-[var(--orb-bg-hover)]'
                            }`}
                          >
                            <p className="text-xs font-bold truncate">
                              <OrbitDisplayName name={previewDisplayName} styleId={st.id} />
                            </p>
                            <p className="text-[11px] text-[var(--orb-text-muted)] truncate mt-0.5">
                              {isServerScope && st.id === 'default' ? 'Varsayılan' : st.label}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Avatar Frames with mini live preview */}
                  <div className="pt-4 border-t border-[var(--orb-divider)] space-y-2">
                    <span className="block text-xs font-bold text-[var(--orb-text-primary)]">
                      Profil Çerçevesi
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {ORBIT_AVATAR_FRAME_PRESETS.map((f) => {
                        const activeFrame = isServerScope ? serverFrame : avatarFrame;
                        const selected = activeFrame === f.id;
                        return (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() =>
                              isServerScope ? setServerFrame(f.id) : setAvatarFrame(f.id)
                            }
                            className={`min-h-[50px] px-2.5 py-2 rounded-[var(--orb-radius-lg)] border flex items-center gap-2 text-left cursor-pointer transition-colors ${
                              selected
                                ? 'border-[var(--orb-accent)] bg-[var(--orb-accent-soft)]'
                                : 'border-[var(--orb-border-subtle)] bg-[var(--orb-bg-primary)]/40 hover:bg-[var(--orb-bg-hover)]'
                            }`}
                          >
                            <OrbitAvatar
                              avatarId={previewAvatarId}
                              customUrl={previewAvatarUrl}
                              displayName={previewDisplayName}
                              size="xs"
                              frame={f.id}
                            />
                            <span className="text-xs font-medium text-[var(--orb-text-primary)] truncate flex-1">
                              {isServerScope && f.id === 'none' ? 'Varsayılan' : f.label}
                            </span>
                            {selected && (
                              <Icon icon={Check} size="xs" tone="accent" className="shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Avatar Decoration & Profile Effect */}
                  <div className="pt-4 border-t border-[var(--orb-divider)] grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <span className="flex items-center gap-1.5 text-xs font-bold text-[var(--orb-text-primary)]">
                        <Icon icon={Palette} size="xs" tone="muted" />
                        <span>Avatar Dekorasyonu</span>
                      </span>
                      <div className="grid grid-cols-2 gap-1.5">
                        {ORBIT_AVATAR_DECORATION_PRESETS.map((d) => {
                          const activeDec = isServerScope ? serverDecoration : avatarDecoration;
                          const selected = activeDec === d.id;
                          return (
                            <button
                              key={d.id}
                              type="button"
                              onClick={() =>
                                isServerScope
                                  ? setServerDecoration(d.id)
                                  : setAvatarDecoration(d.id)
                              }
                              className={`min-h-[44px] px-2.5 py-1.5 rounded-[var(--orb-radius-md)] border text-xs font-semibold flex items-center justify-between gap-1.5 cursor-pointer transition-colors ${
                                selected
                                  ? 'border-[var(--orb-accent)] bg-[var(--orb-accent-soft)] text-[var(--orb-text-primary)]'
                                  : 'border-[var(--orb-border-subtle)] bg-[var(--orb-bg-primary)]/40 text-[var(--orb-text-muted)] hover:bg-[var(--orb-bg-hover)] hover:text-[var(--orb-text-primary)]'
                              }`}
                            >
                              <span className="truncate">
                                {isServerScope && d.id === 'none' ? 'Varsayılan' : d.label}
                              </span>
                              {selected && <Icon icon={Check} size="xs" tone="accent" className="shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {!isServerScope && (
                      <div className="space-y-2">
                        <span className="flex items-center gap-1.5 text-xs font-bold text-[var(--orb-text-primary)]">
                          <Icon icon={Sparkles} size="xs" tone="muted" />
                          <span>Profil Efekti</span>
                        </span>
                        <div className="grid grid-cols-2 gap-1.5">
                          {ORBIT_PROFILE_EFFECT_PRESETS.map((ef) => {
                            const selected = profileEffect === ef.id;
                            return (
                              <button
                                key={ef.id}
                                type="button"
                                onClick={() => setProfileEffect(ef.id)}
                                className={`min-h-[44px] px-2.5 py-1.5 rounded-[var(--orb-radius-md)] border text-xs font-semibold flex items-center justify-between gap-1.5 cursor-pointer transition-colors ${
                                  selected
                                    ? 'border-[var(--orb-accent)] bg-[var(--orb-accent-soft)] text-[var(--orb-text-primary)]'
                                    : 'border-[var(--orb-border-subtle)] bg-[var(--orb-bg-primary)]/40 text-[var(--orb-text-muted)] hover:bg-[var(--orb-bg-hover)] hover:text-[var(--orb-text-primary)]'
                                }`}
                              >
                                <span className="truncate">{ef.label}</span>
                                {selected && <Icon icon={Check} size="xs" tone="accent" className="shrink-0" />}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Nameplate */}
                  <div className="pt-4 border-t border-[var(--orb-divider)] space-y-2">
                    <span className="block text-xs font-bold text-[var(--orb-text-primary)]">
                      İsim Plakası
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {ORBIT_NAMEPLATE_PRESETS.map((np) => {
                        const activeNp = isServerScope ? serverNameplate : nameplateStyle;
                        const selected = activeNp === np.id;
                        return (
                          <button
                            key={np.id}
                            type="button"
                            onClick={() =>
                              isServerScope ? setServerNameplate(np.id) : setNameplateStyle(np.id)
                            }
                            className={`relative min-h-[48px] rounded-[var(--orb-radius-lg)] border overflow-hidden px-3 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors ${
                              selected
                                ? 'border-[var(--orb-accent)] ring-1 ring-[var(--orb-focus-ring)]'
                                : 'border-[var(--orb-border-subtle)] bg-[var(--orb-bg-primary)]/40 hover:bg-[var(--orb-bg-hover)]'
                            }`}
                          >
                            {np.id !== 'none' && <OrbitNameplateBackdrop styleId={np.id} />}
                            <span
                              className={`relative z-10 text-xs font-semibold truncate ${
                                np.id === 'none' ? 'text-[var(--orb-text-primary)]' : 'text-white'
                              }`}
                            >
                              {isServerScope && np.id === 'none' ? 'Varsayılan' : np.label}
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

                  {/* Badges & Wishlist (Ana Profil only) */}
                  {!isServerScope && (
                    <div className="pt-3 border-t border-[var(--orb-divider)] divide-y divide-[var(--orb-divider)]">
                      <Switch
                        label="Rozetleri Göster"
                        description="Profil kartında tüm animasyonlu Orbit rozetlerini görünür kıl."
                        checked={showBadges}
                        onChange={setShowBadges}
                      />
                      <div className="pt-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[var(--orb-text-primary)]">
                            İstek Listesi Öğeleri
                          </p>
                          <p className="text-xs text-[var(--orb-text-muted)]">
                            İstek Listesi sekmesinde {profile.wishlistIds?.length || 0} kozmetik öğe var.
                          </p>
                        </div>
                        {(profile.wishlistIds?.length || 0) > 0 && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                              void updateUserEconomyOrCosmetic(profile.uid, { wishlistIds: [] }).catch(
                                (err) => {
                                  console.error('Wishlist clear error:', err);
                                  setProfileNotice({
                                    type: 'error',
                                    text: translateOrbitFirestoreError(
                                      err,
                                      'İstek listesi temizlenemedi.'
                                    ),
                                  });
                                }
                              )
                            }
                            className="min-h-[44px] text-[var(--orb-danger-text)] shrink-0"
                          >
                            Temizle
                          </Button>
                        )}
                      </div>
                    </div>
                  )}
                </Card>
              )}

              {/* Bottom Submit Button (Always available in flow on mobile/tablet) */}
              <div className="lg:hidden">
                {currentDirty ? (
                  <div className="sticky bottom-2 z-20 -mx-1 px-3 py-2.5 rounded-[var(--orb-radius-xl)] bg-[var(--orb-bg-elevated)]/95 backdrop-blur-md border border-[var(--orb-border-subtle)] shadow-[var(--orb-shadow-3)] flex items-center gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      size="md"
                      leftIcon={RotateCcw}
                      onClick={handleResetEdits}
                      className="min-h-[44px] shrink-0"
                    >
                      Sıfırla
                    </Button>
                    <Button
                      type="submit"
                      variant="primary"
                      size="md"
                      fullWidth
                      loading={currentSaving}
                      className="min-h-[44px]"
                    >
                      {currentSaving ? 'Kaydediliyor...' : 'Kaydet'}
                    </Button>
                  </div>
                ) : (
                  <Button
                    type="submit"
                    variant="secondary"
                    size="md"
                    fullWidth
                    disabled
                    className="min-h-[44px]"
                  >
                    Değişiklik Yok · Profil Güncel
                  </Button>
                )}
              </div>
            </form>
          )}
        </div>
      </div>

      {/* Sunucu Seç Modalı */}
      <Modal
        open={serverPickerOpen}
        onClose={() => setServerPickerOpen(false)}
        title="Sunucu Seç"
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
          <Card
            padding="none"
            surface="dock"
            className="divide-y divide-[var(--orb-divider)] max-h-72 overflow-y-auto orbit-scroll"
          >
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
                  className="min-h-[52px] w-full px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-[var(--orb-bg-hover)] cursor-pointer text-left"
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

      {/* Sunucu Etiketi Ayarla Modalı */}
      <Modal
        open={tagModalOpen}
        onClose={() => setTagModalOpen(false)}
        title="Sunucu Etiketi Ayarla"
        description="Profil kartında adının yanında görünecek en fazla 5 harf veya sayıdan oluşan etiketi yaz veya bir sunucudan seç."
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
            className="font-mono uppercase"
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
                      className="min-h-[48px] w-full px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-[var(--orb-bg-hover)] cursor-pointer text-left"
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
                        <Badge tone="accent" size="sm" className="font-mono uppercase">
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

      <ImageCropModal
        open={Boolean(cropModalState)}
        mode={cropModalState?.mode || 'avatar'}
        sourceDataUrl={cropModalState?.sourceDataUrl || ''}
        onClose={() => setCropModalState(null)}
        onConfirm={(croppedUrl: string) => {
          if (!cropModalState) return;
          if (cropModalState.target === 'server') {
            if (cropModalState.mode === 'avatar') {
              setServerAvatarUrl(croppedUrl);
              setServerProfileNotice({
                type: 'info',
                text: 'Sunucuya özel avatar kırpıldı. Uygulamak için Kaydet butonuna bas.',
              });
            } else {
              setServerBannerUrl(croppedUrl);
              setServerProfileNotice({
                type: 'info',
                text: 'Sunucuya özel afiş kırpıldı. Uygulamak için Kaydet butonuna bas.',
              });
            }
          } else {
            if (cropModalState.mode === 'avatar') {
              setCustomAvatarUrl(croppedUrl);
              setProfileNotice({
                type: 'info',
                text: 'Profil fotoğrafı kırpıldı ve hazırlandı. Kalıcı olması için Kaydet butonuna bas.',
              });
            } else {
              setCustomBannerUrl(croppedUrl);
              setProfileNotice({
                type: 'info',
                text: 'Profil afişi kırpıldı ve hazırlandı. Kalıcı olması için Kaydet butonuna bas.',
              });
            }
          }
        }}
      />
    </div>
  );
}
