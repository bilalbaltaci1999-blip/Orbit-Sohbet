import React, { useEffect, useMemo, useState } from 'react';
import {
  deleteUser,
  EmailAuthProvider,
  linkWithPopup,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  updatePassword,
  type User,
} from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import {
  AlertCircle,
  ArrowLeft,
  AtSign,
  Award,
  Calendar,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Laptop,
  Lock,
  LogOut,
  Mail,
  Pencil,
  RefreshCw,
  RotateCcw,
  Send,
  Shield,
  ShieldCheck,
  Trash2,
  User as UserIcon,
  UserCheck,
  UserX,
} from 'lucide-react';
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
  Switch,
} from '../design-system';
import { auth, db, googleProvider } from '../lib/firebase';
import {
  resolveUserOrbitBadges,
  type OrbitBadgeId,
} from '../lib/orbitBadges';
import {
  fetchSmtpStatus,
  sendSmtpTestEmail,
  sendVerificationCodeEmail,
  verifyEmailCode,
  type SmtpStatusResponse,
} from '../lib/orbitSmtp';
import { validateSixDigitVerificationCode } from '../lib/orbitSmtpTemplates';
import {
  checkUsernameAvailable,
  deleteOrbitAccountData,
  updateOrbitProfile,
  updatePrivateBirthDate,
  updateUserEconomyOrCosmetic,
} from '../lib/orbitFirestore';
import {
  ORBIT_STATUS_META,
  type BugContributorItem,
  type JoinedServerRef,
  type OrbitPrivacySettings,
  type UserPrivateAccount,
  type UserPublicProfile,
} from '../lib/orbitTypes';
import {
  evaluatePasswordStrength,
  maskBirthDate,
  maskEmail,
  normalizeUsernameInput,
  translateFirebaseAuthError,
  TURKISH_MONTHS,
  validateBirthDate,
  validateDisplayName,
  validateUsername,
} from '../lib/orbitValidation';
import { OrbitAvatar, OrbitDisplayName } from './OrbitBrand';
import { OrbitBadgeStrip } from './OrbitBadges';
import { OrbitBetaBadgeModal } from './modals/OrbitBetaBadgeModal';

const BANNER_CLASS_MAP: Record<string, string> = {
  nebula: 'from-indigo-700 via-violet-700 to-slate-900',
  azure: 'from-sky-500 via-blue-700 to-slate-900',
  aurora: 'from-emerald-600 via-teal-700 to-indigo-950',
  gold: 'from-amber-500 via-orange-600 to-slate-900',
  carbon: 'from-zinc-700 via-slate-800 to-zinc-950',
};

function detectBrowserLabel(): string {
  if (typeof navigator === 'undefined') return 'Web Tarayıcısı';
  const ua = navigator.userAgent;
  if (ua.includes('Edg/')) return 'Microsoft Edge';
  if (ua.includes('Chrome/') && !ua.includes('Edg/')) return 'Google Chrome';
  if (ua.includes('Safari/') && !ua.includes('Chrome/')) return 'Apple Safari';
  if (ua.includes('Firefox/')) return 'Mozilla Firefox';
  return 'Web Tarayıcısı';
}

function buildAccountExportPayload(
  user: User,
  profile: UserPublicProfile,
  privateAccount: UserPrivateAccount | null,
  settings: ReturnType<typeof useOrbitSettings>['settings']
) {
  return {
    exportedAt: new Date().toISOString(),
    profile: {
      uid: profile.uid,
      username: profile.username,
      displayName: profile.displayName,
      bio: profile.bio,
      pronouns: profile.pronouns,
      status: profile.status,
      customStatus: profile.customStatus,
      customStatusEmoji: profile.customStatusEmoji,
      boardNote: profile.boardNote,
      betaCohort: profile.betaCohort,
      orbsBalance: profile.orbsBalance,
      isNova: profile.isNova,
      bannerStyle: profile.bannerStyle,
      avatarFrame: profile.avatarFrame,
      avatarDecoration: profile.avatarDecoration,
      profileEffect: profile.profileEffect,
      nameplateStyle: profile.nameplateStyle,
      serverTagLabel: profile.serverTagLabel,
    },
    account: {
      email: privateAccount?.email || user.email,
      emailVerified: user.emailVerified,
      authProvider: privateAccount?.authProvider || 'password',
      birthDate: privateAccount?.birthDate || null,
      lastSignInTime: user.metadata.lastSignInTime || null,
      creationTime: user.metadata.creationTime || null,
    },
    settings,
  };
}

function downloadJsonFile(filename: string, payload: unknown) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function OrbitMyAccountView({
  user,
  profile,
  privateAccount,
  joinedServers = [],
  onRefreshAuthUser,
  onRefreshPrivateAccount,
  onGoToProfile,
  onGoToPrivacy,
  onOpenReportBug,
  onOpenQuests,
  onLogout,
}: {
  user: User;
  profile: UserPublicProfile;
  privateAccount: UserPrivateAccount | null;
  joinedServers?: JoinedServerRef[];
  onRefreshAuthUser: () => Promise<User | null>;
  onRefreshPrivateAccount: () => Promise<void>;
  onGoToProfile: () => void;
  onGoToPrivacy: () => void;
  onOpenReportBug?: () => void;
  onOpenQuests?: () => void;
  onLogout: () => void;
}) {
  const { settings } = useOrbitSettings();
  const [subView, setSubView] = useState<'overview' | 'verifyEmail' | 'password'>('overview');
  const [myContributor, setMyContributor] = useState<BugContributorItem | null>(null);
  const [badgeModalOpen, setBadgeModalOpen] = useState(false);
  const [selectedBadgeId, setSelectedBadgeId] = useState<OrbitBadgeId>(
    profile.betaCohort === 'founding_beta' ? 'founding_beta' : 'open_beta'
  );

  const [revealEmail, setRevealEmail] = useState(false);
  const [revealBirthDate, setRevealBirthDate] = useState(false);
  const [revealInvite, setRevealInvite] = useState(false);
  const [copiedId, setCopiedId] = useState(false);

  const [editingField, setEditingField] = useState<'displayName' | 'username' | 'birthDate' | null>(
    null
  );
  const [draftDisplayName, setDraftDisplayName] = useState(profile.displayName);
  const [draftUsername, setDraftUsername] = useState(profile.username);
  const [birthDay, setBirthDay] = useState(() =>
    (privateAccount?.birthDate || '2000-01-01').slice(8, 10)
  );
  const [birthMonth, setBirthMonth] = useState(() =>
    (privateAccount?.birthDate || '2000-01-01').slice(5, 7)
  );
  const [birthYear, setBirthYear] = useState(() =>
    (privateAccount?.birthDate || '2000-01-01').slice(0, 4)
  );
  const [fieldSaving, setFieldSaving] = useState(false);
  const [fieldNotice, setFieldNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Email verification sub-view
  const [verifySending, setVerifySending] = useState(false);
  const [verifyCodeInput, setVerifyCodeInput] = useState('');
  const [verifyCodeSending, setVerifyCodeSending] = useState(false);
  const [verifyCodeChecking, setVerifyCodeChecking] = useState(false);
  const [verifyNotice, setVerifyNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Password sub-view
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrPwd, setShowCurrPwd] = useState(false);
  const [showNewPwd, setShowNewPwd] = useState(false);
  const [showConfirmPwd, setShowConfirmPwd] = useState(false);
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordNotice, setPasswordNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [resetEmailBusy, setResetEmailBusy] = useState(false);
  const [resetEmailNotice, setResetEmailNotice] = useState<string | null>(null);

  // Google & SMTP
  const [googleLinkBusy, setGoogleLinkBusy] = useState(false);
  const [googleLinkNotice, setGoogleLinkNotice] = useState<string | null>(null);
  const [smtpStatus, setSmtpStatus] = useState<SmtpStatusResponse | null>(null);
  const [smtpTestBusy, setSmtpTestBusy] = useState(false);
  const [smtpTestNotice, setSmtpTestNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Focused account management modals (Deactivate / Delete)
  const [dangerModal, setDangerModal] = useState<'deactivate' | 'delete' | null>(null);
  const [dangerPassword, setDangerPassword] = useState('');
  const [showDangerPwd, setShowDangerPwd] = useState(false);
  const [dangerConfirmText, setDangerConfirmText] = useState('');
  const [dangerBusy, setDangerBusy] = useState(false);
  const [dangerError, setDangerError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void fetchSmtpStatus().then((status) => {
      if (active) setSmtpStatus(status);
    });
    return () => {
      active = false;
    };
  }, []);

  const email = privateAccount?.email || user.email || '';
  const hasPasswordProvider = user.providerData.some((p) => p.providerId === 'password');
  const googleProviderInfo = user.providerData.find((p) => p.providerId === 'google.com');
  const passwordStrength = evaluatePasswordStrength(newPassword);

  const currentYear = new Date().getFullYear();
  const yearOptions = useMemo(() => {
    const arr: string[] = [];
    for (let y = currentYear - 13; y >= currentYear - 100; y -= 1) {
      arr.push(String(y));
    }
    return arr;
  }, [currentYear]);

  const createdAtLabel = useMemo(() => {
    if (profile.createdAt?.toDate) {
      return profile.createdAt.toDate().toLocaleDateString('tr-TR', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
    }
    if (user.metadata.creationTime) {
      return new Date(user.metadata.creationTime).toLocaleDateString('tr-TR', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
    }
    return 'Beta 2026';
  }, [profile.createdAt, user.metadata.creationTime]);

  useEffect(() => {
    if (!profile.uid) return;
    const unsub = onSnapshot(
      doc(db, 'orbitStats', 'beta', 'contributors', profile.uid),
      (snap) => {
        setMyContributor(snap.exists() ? (snap.data() as BugContributorItem) : null);
      },
      () => undefined
    );
    return () => unsub();
  }, [profile.uid]);

  const earnedBadges = useMemo(
    () =>
      resolveUserOrbitBadges({
        profile,
        settings,
        contributor: myContributor,
        joinedServers,
      }),
    [profile, settings, myContributor, joinedServers]
  );

  const openBadgeShowcase = (badgeId?: OrbitBadgeId) => {
    setSelectedBadgeId(
      badgeId ||
        earnedBadges[0] ||
        (profile.betaCohort === 'founding_beta' ? 'founding_beta' : 'open_beta')
    );
    setBadgeModalOpen(true);
  };

  const handleCopyUid = () => {
    void navigator.clipboard?.writeText(profile.uid);
    setCopiedId(true);
    window.setTimeout(() => setCopiedId(false), 1800);
  };

  const handleSaveInlineField = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldNotice(null);

    if (editingField === 'displayName') {
      const err = validateDisplayName(draftDisplayName);
      if (err) {
        setFieldNotice({ type: 'error', text: err });
        return;
      }
      setFieldSaving(true);
      try {
        await updateOrbitProfile({
          uid: profile.uid,
          currentUsername: profile.username,
          nextUsername: profile.username,
          displayName: draftDisplayName,
          avatarId: profile.avatarId,
          status: profile.status,
          bio: profile.bio,
          customAvatarUrl: profile.customAvatarUrl,
          displayNameStyle: profile.displayNameStyle,
          avatarFrame: profile.avatarFrame,
          avatarDecoration: profile.avatarDecoration,
        });
        setEditingField(null);
        setFieldNotice({ type: 'success', text: 'Görünen adın güncellendi.' });
      } catch {
        setFieldNotice({ type: 'error', text: 'Görünen ad güncellenemedi.' });
      } finally {
        setFieldSaving(false);
      }
      return;
    }

    if (editingField === 'username') {
      const err = validateUsername(draftUsername);
      if (err) {
        setFieldNotice({ type: 'error', text: err });
        return;
      }
      setFieldSaving(true);
      try {
        if (draftUsername !== profile.username) {
          const available = await checkUsernameAvailable(draftUsername);
          if (!available) {
            setFieldNotice({
              type: 'error',
              text: 'Bu kullanıcı adı başka bir üye tarafından kullanılıyor.',
            });
            setFieldSaving(false);
            return;
          }
        }
        await updateOrbitProfile({
          uid: profile.uid,
          currentUsername: profile.username,
          nextUsername: draftUsername,
          displayName: profile.displayName,
          avatarId: profile.avatarId,
          status: profile.status,
          bio: profile.bio,
          customAvatarUrl: profile.customAvatarUrl,
          displayNameStyle: profile.displayNameStyle,
          avatarFrame: profile.avatarFrame,
          avatarDecoration: profile.avatarDecoration,
        });
        setEditingField(null);
        setFieldNotice({ type: 'success', text: 'Kullanıcı adın güncellendi.' });
      } catch {
        setFieldNotice({ type: 'error', text: 'Kullanıcı adı güncellenirken hata oluştu.' });
      } finally {
        setFieldSaving(false);
      }
      return;
    }

    if (editingField === 'birthDate') {
      const err = validateBirthDate(birthYear, birthMonth, birthDay);
      if (err) {
        setFieldNotice({ type: 'error', text: err });
        return;
      }
      const iso = `${birthYear}-${birthMonth.padStart(2, '0')}-${birthDay.padStart(2, '0')}`;
      setFieldSaving(true);
      try {
        await updatePrivateBirthDate(profile.uid, iso);
        await onRefreshPrivateAccount();
        setEditingField(null);
        setFieldNotice({ type: 'success', text: 'Doğum tarihin güncellendi.' });
      } catch {
        setFieldNotice({ type: 'error', text: 'Doğum tarihi güncellenirken bir sorun oluştu.' });
      } finally {
        setFieldSaving(false);
      }
    }
  };

  const handleSendVerification = async () => {
    if (!auth.currentUser) return;
    setVerifySending(true);
    setVerifyNotice(null);
    try {
      await sendEmailVerification(auth.currentUser);
      setVerifyNotice({
        type: 'success',
        text: `Doğrulama bağlantısı ${email} adresine gönderildi.`,
      });
    } catch (err) {
      const translated = translateFirebaseAuthError(err);
      setVerifyNotice({ type: 'error', text: translated.message });
    } finally {
      setVerifySending(false);
    }
  };

  const handleSendVerificationOtp = async () => {
    if (!auth.currentUser) return;
    setVerifyCodeSending(true);
    setVerifyNotice(null);
    try {
      const result = await sendVerificationCodeEmail(auth.currentUser);
      if (result.alreadyVerified) {
        await onRefreshAuthUser();
      }
      setVerifyNotice({
        type: result.ok ? 'success' : 'error',
        text: result.message,
      });
    } finally {
      setVerifyCodeSending(false);
    }
  };

  const handleVerifyOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth.currentUser) return;
    setVerifyNotice(null);
    const codeErr = validateSixDigitVerificationCode(verifyCodeInput);
    if (codeErr) {
      setVerifyNotice({ type: 'error', text: codeErr });
      return;
    }
    setVerifyCodeChecking(true);
    try {
      const result = await verifyEmailCode(auth.currentUser, verifyCodeInput.trim());
      if (result.ok) {
        await auth.currentUser.getIdToken(true).catch(() => undefined);
        await onRefreshAuthUser();
        setVerifyCodeInput('');
      }
      setVerifyNotice({
        type: result.ok ? 'success' : 'error',
        text: result.message,
      });
    } finally {
      setVerifyCodeChecking(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordNotice(null);
    if (!auth.currentUser || !email) return;
    if (!currentPassword) {
      setPasswordNotice({ type: 'error', text: 'Mevcut şifreni girmelisin.' });
      return;
    }
    if (newPassword.length < 8) {
      setPasswordNotice({ type: 'error', text: 'Yeni şifre en az 8 karakter olmalıdır.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordNotice({ type: 'error', text: 'Yeni şifreler birbiriyle eşleşmiyor.' });
      return;
    }
    setPasswordBusy(true);
    try {
      const cred = EmailAuthProvider.credential(email, currentPassword);
      await reauthenticateWithCredential(auth.currentUser, cred);
      await updatePassword(auth.currentUser, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordNotice({ type: 'success', text: 'Hesap şifren başarıyla güncellendi.' });
    } catch (err) {
      const translated = translateFirebaseAuthError(err);
      setPasswordNotice({ type: 'error', text: translated.message });
    } finally {
      setPasswordBusy(false);
    }
  };

  const handleSendResetEmail = async () => {
    if (!email) return;
    setResetEmailBusy(true);
    setResetEmailNotice(null);
    try {
      await sendPasswordResetEmail(auth, email);
      setResetEmailNotice(`Şifre sıfırlama bağlantısı ${email} adresine gönderildi.`);
    } catch (err) {
      const translated = translateFirebaseAuthError(err);
      setResetEmailNotice(translated.message);
    } finally {
      setResetEmailBusy(false);
    }
  };

  const handleSendSmtpTest = async () => {
    if (!auth.currentUser) return;
    setSmtpTestBusy(true);
    setSmtpTestNotice(null);
    const result = await sendSmtpTestEmail(auth.currentUser);
    setSmtpTestNotice({
      type: result.ok ? 'success' : 'error',
      text: result.message,
    });
    setSmtpTestBusy(false);
  };

  const handleLinkGoogle = async () => {
    if (!auth.currentUser) return;
    setGoogleLinkBusy(true);
    setGoogleLinkNotice(null);
    try {
      await linkWithPopup(auth.currentUser, googleProvider);
      await onRefreshAuthUser();
      setGoogleLinkNotice('Google hesabın başarıyla bağlandı.');
    } catch (err) {
      const translated = translateFirebaseAuthError(err);
      setGoogleLinkNotice(translated.message);
    } finally {
      setGoogleLinkBusy(false);
    }
  };

  const handleConfirmDangerAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth.currentUser || !dangerModal) return;
    setDangerError(null);

    if (dangerModal === 'deactivate') {
      if (hasPasswordProvider && !dangerPassword) {
        setDangerError('Onaylamak için mevcut şifreni girmelisin.');
        return;
      }
      setDangerBusy(true);
      try {
        if (hasPasswordProvider && email) {
          const cred = EmailAuthProvider.credential(email, dangerPassword);
          await reauthenticateWithCredential(auth.currentUser, cred);
        }
        await updateUserEconomyOrCosmetic(profile.uid, { isDeactivated: true });
        setDangerModal(null);
        onLogout();
      } catch (err) {
        const translated = translateFirebaseAuthError(err);
        setDangerError(translated.message || 'Hesap devre dışı bırakılırken bir hata oluştu.');
        setDangerBusy(false);
      }
      return;
    }

    if (dangerModal === 'delete') {
      if (
        dangerConfirmText.trim().toUpperCase() !== 'SİL' &&
        dangerConfirmText.trim().toUpperCase() !== 'SIL'
      ) {
        setDangerError('Kalıcı silme için kutuya SİL yazmalısın.');
        return;
      }
      if (hasPasswordProvider && !dangerPassword) {
        setDangerError('Güvenlik doğrulaması için mevcut şifreni girmelisin.');
        return;
      }
      setDangerBusy(true);
      try {
        if (hasPasswordProvider && email) {
          const cred = EmailAuthProvider.credential(email, dangerPassword);
          await reauthenticateWithCredential(auth.currentUser, cred);
        } else if (googleProviderInfo) {
          await reauthenticateWithPopup(auth.currentUser, googleProvider);
        }
        await deleteOrbitAccountData(profile.uid, profile.username);
        await deleteUser(auth.currentUser);
        setDangerModal(null);
        onLogout();
      } catch (err) {
        const translated = translateFirebaseAuthError(err);
        setDangerError(translated.message);
        setDangerBusy(false);
      }
    }
  };

  // Focused Sub-view 1: E-postanı Doğrula (IMG_1827)
  if (subView === 'verifyEmail') {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-2">
          <Button
            variant="ghost"
            size="sm"
            leftIcon={ArrowLeft}
            onClick={() => {
              setVerifyNotice(null);
              setSubView('overview');
            }}
          >
            Hesap Bilgilerine Dön
          </Button>
          <Badge tone={user.emailVerified ? 'success' : 'warning'} size="sm">
            {user.emailVerified ? 'Doğrulandı' : 'Doğrulama Bekliyor'}
          </Badge>
        </div>

        <Card padding="lg" surface="dock" className="text-center space-y-4">
          <div className="relative w-20 h-16 mx-auto flex items-center justify-center rounded-[var(--orb-radius-xl)] bg-[var(--orb-bg-surface)] border border-[var(--orb-border-subtle)]">
            <Icon icon={Mail} size="xl" tone="primary" />
            {!user.emailVerified && (
              <span className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-[var(--orb-danger)] text-[11px] font-bold text-[var(--orb-text-on-danger)] flex items-center justify-center shadow-[var(--orb-shadow-2)]">
                1
              </span>
            )}
          </div>

          <div className="space-y-2 max-w-md mx-auto">
            <h3 className="text-lg font-bold text-[var(--orb-text-primary)]">
              {user.emailVerified ? 'E-postan Doğrulandı' : 'E-postanı Doğrula'}
            </h3>
            <p className="text-xs text-[var(--orb-text-muted)] leading-relaxed">
              {user.emailVerified
                ? `Mevcut e-posta adresin (${email}) Orbit hesabın için doğrulanmış durumda.`
                : `Hesap güvenliğini tamamlamak için e-posta adresini (${email}) doğrulaman gerekiyor.`}
            </p>
            <p className="text-xs text-[var(--orb-text-muted)] leading-relaxed">
              E-posta adresine erişemiyor musun? Erişimini yeniden kazanmak için lütfen e-posta
              sağlayıcınla iletişime geç.
            </p>
          </div>

          {verifyNotice && (
            <div
              role="status"
              className={`rounded-[var(--orb-radius-lg)] border px-3.5 py-2.5 text-xs max-w-md mx-auto ${
                verifyNotice.type === 'success'
                  ? 'border-[var(--orb-success)] bg-[var(--orb-success-soft)] text-[var(--orb-success-text)]'
                  : 'border-[var(--orb-danger)] bg-[var(--orb-danger-soft)] text-[var(--orb-danger-text)]'
              }`}
            >
              {verifyNotice.text}
            </div>
          )}

          <div className="max-w-sm mx-auto space-y-3 pt-1 text-left">
            {!user.emailVerified && (
              <>
                <form onSubmit={handleVerifyOtpSubmit} className="space-y-2.5" noValidate>
                  <Input
                    id="settings-otp-code"
                    label="6 Haneli Doğrulama Kodu"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    leftIcon={KeyRound}
                    value={verifyCodeInput}
                    onChange={(e) =>
                      setVerifyCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))
                    }
                    placeholder="••••••"
                    className="font-mono text-center text-base tracking-[0.3em] font-bold"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      size="md"
                      leftIcon={Send}
                      loading={verifyCodeSending}
                      onClick={() => void handleSendVerificationOtp()}
                    >
                      {verifyCodeSending ? 'Gönderiliyor...' : '6 Haneli Kod Gönder'}
                    </Button>
                    <Button
                      type="submit"
                      variant="primary"
                      size="md"
                      loading={verifyCodeChecking}
                      disabled={verifyCodeChecking || verifyCodeInput.trim().length !== 6}
                    >
                      {verifyCodeChecking ? 'Kontrol...' : 'Kodu Doğrula'}
                    </Button>
                  </div>
                </form>

                <div className="pt-2 border-t border-[var(--orb-divider)]">
                  <Button
                    variant="ghost"
                    size="sm"
                    fullWidth
                    loading={verifySending}
                    onClick={() => void handleSendVerification()}
                  >
                    {verifySending ? 'Gönderiliyor...' : 'Firebase Doğrulama Bağlantısı Gönder'}
                  </Button>
                </div>
              </>
            )}
            <Button
              variant="secondary"
              size="md"
              fullWidth
              leftIcon={RefreshCw}
              onClick={() => {
                void onRefreshAuthUser().then(() => {
                  setVerifyNotice({
                    type: 'success',
                    text: auth.currentUser?.emailVerified
                      ? 'E-posta doğrulama durumu güncellendi: Doğrulandı.'
                      : 'Doğrulama durumu kontrol edildi.',
                  });
                });
              }}
            >
              Doğrulama Durumunu Yenile
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  // Focused Sub-view 2: Şifreni Güncelle (IMG_1828)
  if (subView === 'password') {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-2">
          <Button
            variant="ghost"
            size="sm"
            leftIcon={ArrowLeft}
            onClick={() => {
              setPasswordNotice(null);
              setResetEmailNotice(null);
              setSubView('overview');
            }}
          >
            Hesaba Dön
          </Button>
        </div>

        <Card padding="lg" surface="dock" className="space-y-5">
          <div className="text-center space-y-1">
            <h3 className="text-xl font-bold text-[var(--orb-text-primary)]">
              Şifreni güncelle
            </h3>
            <p className="text-xs text-[var(--orb-text-muted)]">
              {hasPasswordProvider
                ? 'Lütfen mevcut şifreni ve yeni şifreni gir.'
                : 'Hesabın Google üzerinden doğrulanıyor. E-posta ile şifre sıfırlama bağlantısı isteyerek şifre tanımlayabilirsin.'}
            </p>
          </div>

          {passwordNotice && (
            <div
              role="status"
              className={`rounded-[var(--orb-radius-lg)] border px-3.5 py-2.5 text-xs ${
                passwordNotice.type === 'success'
                  ? 'border-[var(--orb-success)] bg-[var(--orb-success-soft)] text-[var(--orb-success-text)]'
                  : 'border-[var(--orb-danger)] bg-[var(--orb-danger-soft)] text-[var(--orb-danger-text)]'
              }`}
            >
              {passwordNotice.text}
            </div>
          )}

          {hasPasswordProvider && (
            <form onSubmit={handleChangePassword} className="space-y-4">
              <div className="relative">
                <Input
                  label="Mevcut Şifren *"
                  type={showCurrPwd ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrPwd((v) => !v)}
                  aria-label={showCurrPwd ? 'Mevcut şifreyi gizle' : 'Mevcut şifreyi göster'}
                  className="absolute right-2.5 bottom-2 p-1 text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] cursor-pointer"
                >
                  <Icon icon={showCurrPwd ? EyeOff : Eye} size="sm" />
                </button>
              </div>

              <div className="relative">
                <Input
                  label="Yeni Şifre *"
                  type={showNewPwd ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPwd((v) => !v)}
                  aria-label={showNewPwd ? 'Yeni şifreyi gizle' : 'Yeni şifreyi göster'}
                  className="absolute right-2.5 bottom-2 p-1 text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] cursor-pointer"
                >
                  <Icon icon={showNewPwd ? EyeOff : Eye} size="sm" />
                </button>
              </div>

              {newPassword && (
                <div className="space-y-1.5">
                  <div className="grid grid-cols-4 gap-1.5">
                    {[1, 2, 3, 4].map((level) => (
                      <div
                        key={level}
                        className={`h-1.5 rounded-full ${
                          passwordStrength.score >= level
                            ? passwordStrength.barClass
                            : 'bg-[var(--orb-bg-input)]'
                        }`}
                      />
                    ))}
                  </div>
                  <p className={`text-xs ${passwordStrength.toneClass}`}>
                    {passwordStrength.label}
                  </p>
                </div>
              )}

              <div className="relative">
                <Input
                  label="Yeni Şifre (Tekrar) *"
                  type={showConfirmPwd ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPwd((v) => !v)}
                  aria-label={showConfirmPwd ? 'Şifre tekrarını gizle' : 'Şifre tekrarını göster'}
                  className="absolute right-2.5 bottom-2 p-1 text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] cursor-pointer"
                >
                  <Icon icon={showConfirmPwd ? EyeOff : Eye} size="sm" />
                </button>
              </div>

              <Button type="submit" variant="primary" size="lg" fullWidth loading={passwordBusy}>
                {passwordBusy ? 'Güncelleniyor...' : 'Şifreyi Değiştir'}
              </Button>
            </form>
          )}

          <div className="pt-2 border-t border-[var(--orb-divider)] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span className="text-xs text-[var(--orb-text-muted)]">
              Mevcut şifreni hatırlamıyorsan e-posta ile sıfırlama bağlantısı alabilirsin.
            </span>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              leftIcon={KeyRound}
              loading={resetEmailBusy}
              onClick={() => void handleSendResetEmail()}
              className="shrink-0"
            >
              {resetEmailBusy ? 'Gönderiliyor...' : 'Sıfırlama E-postası Gönder'}
            </Button>
          </div>
          {resetEmailNotice && (
            <p className="text-xs text-[var(--orb-accent-text)]">{resetEmailNotice}</p>
          )}
        </Card>
      </div>
    );
  }

  const bannerGrad = BANNER_CLASS_MAP[profile.bannerStyle || 'nebula'] || BANNER_CLASS_MAP.nebula;

  return (
    <div className="space-y-6">
      {/* Kompakt Kimlik Özeti */}
      <Card padding="none" surface="dock" className="overflow-hidden border border-[var(--orb-border-subtle)] shadow-[var(--orb-shadow-2)]">
        <div className={`relative h-24 bg-gradient-to-r ${bannerGrad} overflow-hidden`}>
          {profile.customBannerUrl && (
            <img
              src={profile.customBannerUrl}
              alt={`${profile.displayName} afişi`}
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover"
            />
          )}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/15 to-transparent"
          />
          <div className="absolute top-2.5 right-3 flex items-center gap-1.5">
            <Badge tone={user.emailVerified ? 'success' : 'warning'} size="sm">
              {user.emailVerified ? 'Doğrulanmış Hesap' : 'E-posta Onayı Bekliyor'}
            </Badge>
          </div>
        </div>
        <div className="px-4 sm:px-5 pb-4 -mt-8 relative z-10 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="flex items-end gap-3.5 min-w-0">
            <div className="relative rounded-[var(--orb-radius-xl)] p-1 bg-[var(--orb-bg-primary)] shadow-[var(--orb-shadow-2)] shrink-0">
              <OrbitAvatar
                avatarId={profile.avatarId}
                customUrl={profile.customAvatarUrl}
                displayName={profile.displayName}
                size="lg"
                frame={profile.avatarFrame}
                decoration={profile.avatarDecoration}
              />
              <span
                title={ORBIT_STATUS_META[profile.status].label}
                aria-label={`Durum: ${ORBIT_STATUS_META[profile.status].label}`}
                className={`absolute bottom-1 right-1 w-3.5 h-3.5 rounded-full border-2 border-[var(--orb-bg-primary)] ${
                  ORBIT_STATUS_META[profile.status].dotClass
                }`}
              />
            </div>
            <div className="pb-0.5 min-w-0 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="text-base font-bold text-[var(--orb-text-primary)] truncate">
                  <OrbitDisplayName
                    name={profile.displayName}
                    styleId={profile.displayNameStyle}
                  />
                </p>
                {profile.isNova && (
                  <Badge tone="accent" size="sm">
                    NOVA
                  </Badge>
                )}
              </div>
              <p className="text-xs font-mono text-[var(--orb-text-muted)] truncate">
                @{profile.username} ·{' '}
                {profile.betaCohort === 'founding_beta' ? 'Kurucu Beta' : 'Açık Beta'}
              </p>
              {earnedBadges.length > 0 && (
                <div className="pt-0.5">
                  <OrbitBadgeStrip
                    badgeIds={earnedBadges}
                    maxVisible={7}
                    size="xs"
                    onSelectBadge={(id) => openBadgeShowcase(id)}
                  />
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <Button
              variant="secondary"
              size="sm"
              leftIcon={Award}
              onClick={() => openBadgeShowcase()}
            >
              Rozetler ({earnedBadges.length})
            </Button>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={copiedId ? Check : Copy}
              onClick={handleCopyUid}
            >
              {copiedId ? 'Kopyalandı' : 'ID Kopyala'}
            </Button>
            <Button variant="primary" size="sm" leftIcon={Pencil} onClick={onGoToProfile}>
              Profili Düzenle
            </Button>
          </div>
        </div>
      </Card>

      <OrbitBetaBadgeModal
        open={badgeModalOpen}
        cohort={profile.betaCohort || 'open_beta'}
        holderName={profile.displayName}
        initialBadgeId={selectedBadgeId}
        earnedBadgeIds={earnedBadges}
        onNavigateToReport={onOpenReportBug}
        onNavigateToQuests={onOpenQuests}
        onClose={() => setBadgeModalOpen(false)}
      />

      {/* Hesap Bilgileri */}
      <div className="space-y-2">
        <div className="px-1 flex items-center justify-between gap-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--orb-text-muted)]">
              Hesap Bilgileri
            </p>
            <p className="text-[11px] text-[var(--orb-text-subtle)]">
              Kimlik bilgilerini ve iletişim adresini buradan doğrudan güncelleyebilirsin.
            </p>
          </div>
        </div>
        {fieldNotice && (
          <div
            role="status"
            className={`rounded-[var(--orb-radius-lg)] border border-[var(--orb-border-subtle)] px-3.5 py-2.5 text-xs flex items-center gap-2 ${
              fieldNotice.type === 'success'
                ? 'bg-[var(--orb-success-soft)] text-[var(--orb-success-text)]'
                : 'bg-[var(--orb-danger-soft)] text-[var(--orb-danger-text)]'
            }`}
          >
            <Icon
              icon={fieldNotice.type === 'success' ? CheckCircle2 : AlertCircle}
              size="sm"
              tone={fieldNotice.type === 'success' ? 'success' : 'danger'}
              className="shrink-0"
            />
            <span>{fieldNotice.text}</span>
          </div>
        )}

        <Card padding="none" surface="dock" className="divide-y divide-[var(--orb-divider)] overflow-hidden">
          {/* Kullanıcı Adı */}
          <div>
            <button
              type="button"
              onClick={() => {
                setFieldNotice(null);
                setDraftUsername(profile.username);
                setEditingField(editingField === 'username' ? null : 'username');
              }}
              className="min-h-[50px] w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-[var(--orb-bg-hover)] cursor-pointer transition-colors"
            >
              <div className="inline-flex items-center gap-2.5 text-left min-w-0">
                <Icon icon={AtSign} size="sm" tone="muted" className="shrink-0" />
                <div className="min-w-0">
                  <span className="text-sm font-semibold text-[var(--orb-text-primary)] block">
                    Kullanıcı Adı
                  </span>
                  <span className="text-[11px] text-[var(--orb-text-subtle)]">
                    Benzersiz @etiketin ve arkadaşlık adresin
                  </span>
                </div>
              </div>
              <span className="inline-flex items-center gap-2 text-xs font-mono text-[var(--orb-text-muted)] truncate">
                <span>@{profile.username}</span>
                <Icon icon={ChevronRight} size="sm" tone="muted" />
              </span>
            </button>
            {editingField === 'username' && (
              <form
                onSubmit={handleSaveInlineField}
                className="px-4 pb-3 pt-2 flex gap-2 bg-[var(--orb-bg-primary)]/40 border-t border-[var(--orb-divider)]"
              >
                <Input
                  type="text"
                  size="sm"
                  maxLength={24}
                  value={draftUsername}
                  onChange={(e) => setDraftUsername(normalizeUsernameInput(e.target.value))}
                  className="font-mono"
                />
                <Button type="submit" variant="primary" size="sm" loading={fieldSaving}>
                  {fieldSaving ? 'Kontrol...' : 'Kaydet'}
                </Button>
              </form>
            )}
          </div>

          {/* Görünen Ad */}
          <div>
            <button
              type="button"
              onClick={() => {
                setFieldNotice(null);
                setDraftDisplayName(profile.displayName);
                setEditingField(editingField === 'displayName' ? null : 'displayName');
              }}
              className="min-h-[50px] w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-[var(--orb-bg-hover)] cursor-pointer transition-colors"
            >
              <div className="inline-flex items-center gap-2.5 text-left min-w-0">
                <Icon icon={UserIcon} size="sm" tone="muted" className="shrink-0" />
                <div className="min-w-0">
                  <span className="text-sm font-semibold text-[var(--orb-text-primary)] block">
                    Görünen Ad
                  </span>
                  <span className="text-[11px] text-[var(--orb-text-subtle)]">
                    Sohbetlerde ve profil kartlarında öne çıkan ismin
                  </span>
                </div>
              </div>
              <span className="inline-flex items-center gap-2 text-xs text-[var(--orb-text-muted)] truncate">
                <span>{profile.displayName}</span>
                <Icon icon={ChevronRight} size="sm" tone="muted" />
              </span>
            </button>
            {editingField === 'displayName' && (
              <form
                onSubmit={handleSaveInlineField}
                className="px-4 pb-3 pt-2 flex gap-2 bg-[var(--orb-bg-primary)]/40 border-t border-[var(--orb-divider)]"
              >
                <Input
                  type="text"
                  size="sm"
                  maxLength={32}
                  value={draftDisplayName}
                  onChange={(e) => setDraftDisplayName(e.target.value)}
                />
                <Button type="submit" variant="primary" size="sm" loading={fieldSaving}>
                  {fieldSaving ? 'Kaydediliyor...' : 'Kaydet'}
                </Button>
              </form>
            )}
          </div>

          {/* E-posta */}
          <div className="px-4 py-3 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                setVerifyNotice(null);
                setSubView('verifyEmail');
              }}
              className="flex-1 min-w-0 text-left flex items-center justify-between gap-3 py-0.5 hover:opacity-85 cursor-pointer"
            >
              <span className="text-sm font-semibold text-[var(--orb-text-primary)] inline-flex items-center gap-2.5 shrink-0">
                <Icon icon={Mail} size="sm" tone="muted" className="shrink-0" />
                <span>E-posta</span>
                <Badge tone={user.emailVerified ? 'success' : 'warning'} size="sm">
                  {user.emailVerified ? 'Doğrulandı' : 'Doğrula'}
                </Badge>
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs text-[var(--orb-text-muted)] truncate">
                <span className="truncate">{revealEmail ? email : maskEmail(email)}</span>
                <Icon icon={ChevronRight} size="sm" tone="muted" className="shrink-0" />
              </span>
            </button>
            <IconButton
              icon={revealEmail ? EyeOff : Eye}
              label={revealEmail ? 'E-postayı gizle' : 'E-postayı göster'}
              size="sm"
              onClick={() => setRevealEmail((v) => !v)}
            />
          </div>

          {/* Doğum Tarihi */}
          <div>
            <div className="px-4 py-3 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  if (!privateAccount) return;
                  setFieldNotice(null);
                  if (privateAccount.birthDate) {
                    setBirthYear(privateAccount.birthDate.slice(0, 4));
                    setBirthMonth(privateAccount.birthDate.slice(5, 7));
                    setBirthDay(privateAccount.birthDate.slice(8, 10));
                  }
                  setEditingField(editingField === 'birthDate' ? null : 'birthDate');
                }}
                className="flex-1 min-w-0 text-left flex items-center justify-between gap-3 py-0.5 hover:opacity-85 cursor-pointer"
              >
                <span className="inline-flex items-center gap-2.5 text-sm font-semibold text-[var(--orb-text-primary)]">
                  <Icon icon={Calendar} size="sm" tone="muted" className="shrink-0" />
                  <span>Doğum Tarihi</span>
                </span>
                <span className="inline-flex items-center gap-1.5 text-xs font-mono text-[var(--orb-text-muted)]">
                  <span>
                    {revealBirthDate
                      ? privateAccount?.birthDate || 'Belirtilmedi'
                      : maskBirthDate(privateAccount?.birthDate || '')}
                  </span>
                  {privateAccount && <Icon icon={ChevronRight} size="sm" tone="muted" />}
                </span>
              </button>
              <IconButton
                icon={revealBirthDate ? EyeOff : Eye}
                label={revealBirthDate ? 'Doğum tarihini gizle' : 'Doğum tarihini göster'}
                size="sm"
                onClick={() => setRevealBirthDate((v) => !v)}
              />
            </div>

            {editingField === 'birthDate' && (
              <form
                onSubmit={handleSaveInlineField}
                className="px-4 pb-3 pt-2 border-t border-[var(--orb-divider)] bg-[var(--orb-bg-primary)]/40 grid grid-cols-3 sm:grid-cols-4 gap-2"
              >
                <Select
                  size="sm"
                  aria-label="Gün"
                  value={birthDay}
                  onChange={(e) => setBirthDay(e.target.value)}
                  options={Array.from({ length: 31 }, (_, i) => {
                    const d = String(i + 1).padStart(2, '0');
                    return { value: d, label: String(Number(d)) };
                  })}
                />
                <Select
                  size="sm"
                  aria-label="Ay"
                  value={birthMonth}
                  onChange={(e) => setBirthMonth(e.target.value)}
                  options={TURKISH_MONTHS}
                />
                <Select
                  size="sm"
                  aria-label="Yıl"
                  value={birthYear}
                  onChange={(e) => setBirthYear(e.target.value)}
                  options={yearOptions.map((y) => ({ value: y, label: y }))}
                />
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  loading={fieldSaving}
                  className="col-span-3 sm:col-span-1"
                >
                  {fieldSaving ? '...' : 'Kaydet'}
                </Button>
              </form>
            )}
          </div>

          {/* Kayıt & Davet Kodu */}
          <div className="px-4 py-3 flex items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <p className="text-xs font-medium text-[var(--orb-text-muted)]">Kayıt Tarihi &amp; Kimlik</p>
              <p className="text-xs text-[var(--orb-text-primary)]">
                {createdAtLabel} ·{' '}
                {privateAccount?.authProvider === 'google' ? 'Google OAuth' : 'E-posta & Şifre'}
                {privateAccount?.inviteCode ? (
                  <>
                    {' '}
                    · Davet:{' '}
                    <span className="font-mono">
                      {revealInvite ? privateAccount.inviteCode : '••••••'}
                    </span>
                  </>
                ) : null}
              </p>
            </div>
            {privateAccount?.inviteCode && (
              <Button
                variant="secondary"
                size="sm"
                leftIcon={revealInvite ? EyeOff : Eye}
                onClick={() => setRevealInvite((v) => !v)}
              >
                {revealInvite ? 'Gizle' : 'Kodu Göster'}
              </Button>
            )}
          </div>
        </Card>
      </div>

      {/* Güvenlik & Giriş Yöntemleri */}
      <div className="space-y-2">
        <div className="px-1">
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--orb-text-muted)]">
            Güvenlik ve Giriş Yöntemleri
          </p>
          <p className="text-[11px] text-[var(--orb-text-subtle)]">
            Şifre güvenliği, bağlı giriş sağlayıcıları ve doğrulama kanalları
          </p>
        </div>
        <Card padding="none" surface="dock" className="divide-y divide-[var(--orb-divider)] overflow-hidden">
          <button
            type="button"
            onClick={() => {
              setPasswordNotice(null);
              setResetEmailNotice(null);
              setSubView('password');
            }}
            className="min-h-[50px] w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-[var(--orb-bg-hover)] cursor-pointer transition-colors"
          >
            <div className="inline-flex items-center gap-2.5 text-left">
              <Icon icon={Lock} size="sm" tone="accent" />
              <div>
                <span className="text-sm font-semibold text-[var(--orb-text-primary)] block">
                  Şifre Yönetimi
                </span>
                <span className="text-[11px] text-[var(--orb-text-subtle)]">
                  {hasPasswordProvider ? 'Mevcut şifreni güvenle değiştir' : 'Hesabına şifre ekle'}
                </span>
              </div>
            </div>
            <span className="inline-flex items-center gap-2 text-xs text-[var(--orb-text-muted)]">
              <span>{hasPasswordProvider ? 'Güncelle' : 'Şifre Oluştur'}</span>
              <Icon icon={ChevronRight} size="sm" tone="muted" />
            </span>
          </button>

          <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <p className="text-sm font-semibold text-[var(--orb-text-primary)] inline-flex items-center gap-2">
                <Icon icon={UserCheck} size="sm" tone="success" />
                <span>Google Hesabı Bağlantısı</span>
              </p>
              <p className="text-xs text-[var(--orb-text-muted)] truncate">
                {googleProviderInfo
                  ? `Bağlı: ${googleProviderInfo.email || email}`
                  : 'Tek tıkla Google ile giriş yapabilmek için hesabını bağla.'}
              </p>
              {googleLinkNotice && (
                <p className="text-xs text-[var(--orb-accent-text)] pt-1">{googleLinkNotice}</p>
              )}
            </div>
            {googleProviderInfo ? (
              <Badge tone="success" size="md">
                Bağlandı
              </Badge>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                loading={googleLinkBusy}
                onClick={() => void handleLinkGoogle()}
              >
                {googleLinkBusy ? 'Bağlanıyor...' : 'Bağla'}
              </Button>
            )}
          </div>

          {smtpStatus?.configured && (
            <div className="p-4 space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-sm font-semibold text-[var(--orb-text-primary)] inline-flex items-center gap-2">
                      <Icon icon={Mail} size="sm" tone="accent" />
                      <span>SMTP E-posta Servisi</span>
                    </p>
                    <Badge tone="success" size="sm">
                      Aktif
                    </Badge>
                  </div>
                  <p className="text-xs text-[var(--orb-text-muted)]">
                    {`${smtpStatus.fromName} · Port ${smtpStatus.port || 587}${smtpStatus.secure ? ' (TLS)' : ''} üzerinden bildirim ve davet gönderimi hazır.`}
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={Send}
                  loading={smtpTestBusy}
                  disabled={smtpTestBusy}
                  onClick={() => void handleSendSmtpTest()}
                  className="shrink-0"
                >
                  {smtpTestBusy ? 'Gönderiliyor...' : 'Test Gönder'}
                </Button>
              </div>
              {smtpTestNotice && (
                <p
                  role="status"
                  className={`text-xs ${
                    smtpTestNotice.type === 'success'
                      ? 'text-[var(--orb-success-text)]'
                      : 'text-[var(--orb-danger-text)]'
                  }`}
                >
                  {smtpTestNotice.text}
                </p>
              )}
            </div>
          )}
        </Card>
      </div>

      {/* Hesap Durumu & Gizlilik */}
      <div className="space-y-2">
        <p className="px-1 text-xs font-bold uppercase tracking-wider text-[var(--orb-text-muted)]">
          Hesap Durumu ve Gizlilik
        </p>
        <Card padding="none" surface="dock" className="overflow-hidden">
          <button
            type="button"
            onClick={onGoToPrivacy}
            className="min-h-[50px] w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-[var(--orb-bg-hover)] cursor-pointer transition-colors"
          >
            <div className="inline-flex items-center gap-2.5 text-left">
              <Icon icon={ShieldCheck} size="sm" tone="success" />
              <div>
                <span className="text-sm font-semibold text-[var(--orb-text-primary)] block">
                  Hesap Durumu &amp; Veri İzinleri
                </span>
                <span className="text-[11px] text-[var(--orb-text-subtle)]">
                  DM güvenliği ve veri gizliliği tercihlerini incele
                </span>
              </div>
            </div>
            <span className="inline-flex items-center gap-2 text-xs text-[var(--orb-success-text)] font-semibold">
              <span>Gayet iyi</span>
              <Icon icon={ChevronRight} size="sm" tone="muted" />
            </span>
          </button>
        </Card>
      </div>

      {/* Hesap Yönetimi */}
      <div className="space-y-2">
        <div className="px-1">
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--orb-text-muted)]">
            Hesap Yönetimi
          </p>
          <p className="text-[11px] text-[var(--orb-text-subtle)]">
            Hesabı geçici olarak dondurma veya kalıcı olarak kaldırma işlemleri
          </p>
        </div>
        <Card padding="none" surface="dock" className="divide-y divide-[var(--orb-divider)] overflow-hidden">
          <button
            type="button"
            onClick={() => {
              setDangerError(null);
              setDangerPassword('');
              setShowDangerPwd(false);
              setDangerModal('deactivate');
            }}
            className="min-h-[48px] w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-[var(--orb-bg-hover)] cursor-pointer transition-colors"
          >
            <span className="inline-flex items-center gap-2.5 text-sm font-medium text-[var(--orb-text-primary)]">
              <Icon icon={UserX} size="sm" tone="warning" className="shrink-0" />
              <span>Hesabı Devre Dışı Bırak</span>
            </span>
            <Icon icon={ChevronRight} size="sm" tone="muted" />
          </button>

          <button
            type="button"
            onClick={() => {
              setDangerError(null);
              setDangerPassword('');
              setShowDangerPwd(false);
              setDangerConfirmText('');
              setDangerModal('delete');
            }}
            className="min-h-[48px] w-full px-4 py-3 flex items-center gap-2.5 text-left hover:bg-[var(--orb-danger-soft)] cursor-pointer transition-colors"
          >
            <Icon icon={Trash2} size="sm" tone="danger" className="shrink-0" />
            <span className="text-sm font-medium text-[var(--orb-danger-text)]">Hesabı Sil</span>
          </button>
        </Card>
      </div>

      {/* Odaklanmış Hesap Devre Dışı Bırakma / Silme Modalı (IMG_1829 & IMG_1830) */}
      <Modal
        open={Boolean(dangerModal)}
        onClose={() => {
          if (!dangerBusy) setDangerModal(null);
        }}
        size="sm"
        title={dangerModal === 'delete' ? 'HESABI SİL' : 'HESABI DEVRE DIŞI BIRAK'}
      >
        <form onSubmit={handleConfirmDangerAction} className="space-y-4">
          <p className="text-xs text-[var(--orb-text-muted)] leading-relaxed">
            {dangerModal === 'delete'
              ? 'Bu işlem geri alınamaz. Profil verilerin, ayarların ve kullanıcı adın kalıcı olarak silinir.'
              : 'Hesabını devre dışı bıraktığında oturumun kapatılır. İstediğin zaman tekrar giriş yaparak hesabını yeniden aktifleştirebilirsin.'}
          </p>

          {hasPasswordProvider && (
            <div className="relative">
              <Input
                type={showDangerPwd ? 'text' : 'password'}
                placeholder="ŞİFRE"
                aria-label="Şifre"
                value={dangerPassword}
                onChange={(e) => setDangerPassword(e.target.value)}
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShowDangerPwd((v) => !v)}
                aria-label={showDangerPwd ? 'Şifreyi gizle' : 'Şifreyi göster'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] cursor-pointer"
              >
                <Icon icon={showDangerPwd ? EyeOff : Eye} size="sm" />
              </button>
            </div>
          )}

          {dangerModal === 'delete' && (
            <Input
              label="Onay için 'SİL' yaz"
              type="text"
              value={dangerConfirmText}
              onChange={(e) => setDangerConfirmText(e.target.value)}
              placeholder="SİL"
            />
          )}

          {dangerError && (
            <p role="alert" className="text-xs text-[var(--orb-danger-text)] font-medium">
              {dangerError}
            </p>
          )}

          <div className="space-y-2 pt-1">
            <Button type="submit" variant="danger" size="lg" fullWidth loading={dangerBusy}>
              {dangerBusy ? 'İşleniyor...' : 'Tamam'}
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="lg"
              fullWidth
              disabled={dangerBusy}
              onClick={() => setDangerModal(null)}
            >
              İptal
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function OrbitDevicesSettingsView({
  user,
  profile,
  privateAccount,
  onRefreshAuthUser,
  onLogout,
}: {
  user: User;
  profile: UserPublicProfile;
  privateAccount: UserPrivateAccount | null;
  onRefreshAuthUser: () => Promise<User | null>;
  onLogout: () => void;
}) {
  const { settings, resetAllSettings } = useOrbitSettings();
  const [sessionRefreshing, setSessionRefreshing] = useState(false);
  const [cacheNotice, setCacheNotice] = useState<string | null>(null);
  const [confirmResetAll, setConfirmResetAll] = useState(false);

  const lastSignInLabel = useMemo(() => {
    if (!user.metadata.lastSignInTime) return 'Aktif oturum';
    return new Date(user.metadata.lastSignInTime).toLocaleString('tr-TR', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  }, [user.metadata.lastSignInTime]);

  const handleClearLocalCache = () => {
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const key = window.localStorage.key(i);
        if (key && key.startsWith('orbit_')) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach((k) => window.localStorage.removeItem(k));
      setCacheNotice(
        `${keysToRemove.length} yerel önbellek kaydı (taslaklar ve son emojiler) temizlendi.`
      );
    } catch {
      setCacheNotice('Yerel önbellek temizlenemedi.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <p className="px-1 text-xs font-semibold text-[var(--orb-text-muted)]">Mevcut Cihaz</p>
        <Card padding="none" surface="dock" className="divide-y divide-[var(--orb-divider)] overflow-hidden">
          <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <Icon icon={Laptop} size="lg" tone="accent" className="mt-0.5 shrink-0" />
              <div className="space-y-0.5 min-w-0">
                <p className="text-sm font-semibold text-[var(--orb-text-primary)]">
                  Bu Cihaz · {detectBrowserLabel()}
                </p>
                <p className="text-xs text-[var(--orb-text-muted)] tabular-nums">
                  Son giriş: {lastSignInLabel} ·{' '}
                  {typeof window !== 'undefined' ? window.location.hostname : 'orbit'}
                </p>
              </div>
            </div>
            <Button
              variant="secondary"
              size="sm"
              loading={sessionRefreshing}
              leftIcon={RefreshCw}
              onClick={() => {
                setSessionRefreshing(true);
                void onRefreshAuthUser().finally(() => setSessionRefreshing(false));
              }}
            >
              Oturumu Yenile
            </Button>
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="min-h-[44px] w-full px-4 py-3 flex items-center gap-2.5 text-left text-sm font-semibold text-[var(--orb-danger-text)] hover:bg-[var(--orb-danger-soft)] transition-colors cursor-pointer"
          >
            <Icon icon={LogOut} size="sm" tone="danger" className="shrink-0" />
            <span>Bu Cihazdan Çıkış Yap</span>
          </button>
        </Card>
      </div>

      <div className="space-y-2">
        <p className="px-1 text-xs font-semibold text-[var(--orb-text-muted)]">
          Önbellek &amp; Veri Yönetimi
        </p>
        <Card padding="md" surface="dock" className="space-y-3">
          <div className="flex flex-wrap gap-2.5">
            <Button
              variant="secondary"
              size="sm"
              leftIcon={Download}
              onClick={() =>
                downloadJsonFile(
                  `orbit-hesap-${profile.username}.json`,
                  buildAccountExportPayload(user, profile, privateAccount, settings)
                )
              }
            >
              Hesap Verilerini İndir (JSON)
            </Button>

            <Button
              variant="secondary"
              size="sm"
              leftIcon={Trash2}
              onClick={handleClearLocalCache}
            >
              Yerel Önbelleği Temizle
            </Button>

            <Button
              variant="secondary"
              size="sm"
              leftIcon={RotateCcw}
              onClick={() => setConfirmResetAll((v) => !v)}
            >
              Ayarları Sıfırla
            </Button>
          </div>

          {cacheNotice && (
            <p className="text-xs text-[var(--orb-success-text)]">{cacheNotice}</p>
          )}

          {confirmResetAll && (
            <div className="rounded-[var(--orb-radius-lg)] border border-[var(--orb-border-subtle)] bg-[var(--orb-warning-soft)] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <p className="text-xs text-[var(--orb-warning-text)]">
                Tüm uygulama, gizlilik ve bildirim ayarlarını varsayılanlara döndürmek istediğine
                emin misin?
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setConfirmResetAll(false)}
                >
                  Vazgeç
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    void resetAllSettings().then(() => {
                      setConfirmResetAll(false);
                      setCacheNotice('Tüm ayarlar varsayılan değerlere döndürüldü.');
                    });
                  }}
                >
                  Evet, Sıfırla
                </Button>
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

export function OrbitPrivacySettingsView({
  user,
  profile,
  privateAccount,
}: {
  user: User;
  profile: UserPublicProfile;
  privateAccount: UserPrivateAccount | null;
}) {
  const { settings, updateSettings } = useOrbitSettings();
  const privacy: OrbitPrivacySettings = settings.privacy;

  const patchPrivacy = (patch: Partial<OrbitPrivacySettings>) => {
    void updateSettings((prev) => ({
      ...prev,
      privacy: {
        ...prev.privacy,
        ...patch,
      },
    }));
  };

  return (
    <div className="space-y-6">
      <RadioGroup
        label="Doğrudan Mesaj (DM) İzinleri"
        value={privacy.dmPrivacy}
        onChange={(v) => patchPrivacy({ dmPrivacy: v as OrbitPrivacySettings['dmPrivacy'] })}
        options={[
          {
            value: 'everyone',
            label: 'Herkes',
            description: 'Ortak sunucuda olmasanız bile Orbit üyeleri sana mesaj gönderebilir.',
          },
          {
            value: 'friends_and_servers',
            label: 'Ortak Sunucu Üyeleri ve Arkadaşlar',
            description: 'Yalnızca arkadaşların ve aynı sunucuda bulunduğun üyeler DM başlatabilir.',
          },
          {
            value: 'friends_only',
            label: 'Yalnızca Arkadaşlar',
            description: 'Sadece arkadaş olarak eklediğin kişilerden doğrudan mesaj al.',
          },
        ]}
      />

      <RadioGroup
        label="Arkadaşlık İsteği Tercihleri"
        value={privacy.friendRequestPrivacy}
        onChange={(v) =>
          patchPrivacy({
            friendRequestPrivacy: v as OrbitPrivacySettings['friendRequestPrivacy'],
          })
        }
        options={[
          {
            value: 'everyone',
            label: 'Herkes İstek Gönderebilir',
            description: 'Kullanıcı adını bilen tüm Orbit üyeleri arkadaşlık isteği gönderebilir.',
          },
          {
            value: 'mutual_servers',
            label: 'Yalnızca Ortak Sunucu Üyeleri',
            description: 'Aynı toplulukta yer aldığın kişiler istek gönderebilir.',
          },
          {
            value: 'nobody',
            label: 'Yeni İstekleri Kapat',
            description: 'Gelen tüm yeni arkadaşlık isteklerini durdurur.',
          },
        ]}
      />

      <div className="space-y-2">
        <RadioGroup
          label="Güvenli Medya ve Bağlantı Filtresi"
          value={privacy.explicitMediaFilter}
          onChange={(v) =>
            patchPrivacy({
              explicitMediaFilter: v as OrbitPrivacySettings['explicitMediaFilter'],
            })
          }
          options={[
            {
              value: 'blur',
              label: 'Hassas Görselleri Bulanıklaştır',
              description: 'Spoiler veya hassas işaretli görselleri tıklamadan önce gizler.',
            },
            {
              value: 'block',
              label: 'Tanımsız Harici Medyayı Engelle',
              description: 'Doğrulanmamış harici medya önizlemelerini otomatik kapatır.',
            },
            {
              value: 'off',
              label: 'Filtreyi Kapat',
              description: 'Tüm paylaşılan medya eklerini doğrudan göster.',
            },
          ]}
        />
        <Card padding="none" surface="dock" className="overflow-hidden">
          <Switch
            label="Harici Bağlantı Güvenlik Uyarısı"
            description="Orbit dışındaki bağlantılara tıklamadan önce alan adı kontrolü uygular."
            checked={privacy.linkWarning}
            onChange={(v) => patchPrivacy({ linkWarning: v })}
          />
        </Card>
      </div>

      <div className="space-y-1.5">
        <p className="px-1 text-xs font-semibold text-[var(--orb-text-muted)]">
          Görünürlük ve Veri Kontrolleri
        </p>
        <Card padding="none" surface="dock" className="divide-y divide-[var(--orb-divider)] overflow-hidden">
          <Switch
            label="Çevrimiçi Etkinlik Durumunu Paylaş"
            description="Ses kanalları ve özel durum mesajını sunucu üyelerine görünür kılar."
            checked={privacy.showActivityStatus}
            onChange={(v) => patchPrivacy({ showActivityStatus: v })}
          />
          <Switch
            label="Yazıyor Göstergesi ve Tepki Bildirimi"
            description="Mesaj yazarken diğer üyelere canlı yazıyor bilgisini iletir."
            checked={privacy.allowReadReceipts}
            onChange={(v) => patchPrivacy({ allowReadReceipts: v })}
          />
          <Switch
            label="Kullanıcı Adı ile Keşfedilebilirlik"
            description="Üyelerin @kullanici_adi aramasıyla profiline DM başlatmasına izin ver."
            checked={privacy.discoverableByUsername}
            onChange={(v) => patchPrivacy({ discoverableByUsername: v })}
          />
          <Switch
            label="Hata Ayıklama ve Ürün Geliştirme Verisi"
            description="Orbit Beta kararlılığını iyileştirmek için anonim performans ölçümlerini paylaş."
            checked={privacy.analyticsOptIn}
            onChange={(v) => patchPrivacy({ analyticsOptIn: v })}
          />
        </Card>
      </div>

      <Card padding="md" surface="dock" className="space-y-3">
        <div className="flex items-start gap-3">
          <Icon icon={Shield} size="lg" tone="accent" className="shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="text-sm font-semibold text-[var(--orb-text-primary)]">
              Kişisel Veri İzolasyonu
            </p>
            <p className="text-xs text-[var(--orb-text-muted)] leading-relaxed">
              E-posta adresin, doğum tarihin ve gizli hesap tercihlerin yalnızca kendi hesabının
              okuyabildiği izole özel koleksiyonlarda tutulur; hiçbir sunucu veya kanal üyesi bu
              bilgileri göremez.
            </p>
          </div>
        </div>
        <Button
          variant="primary"
          size="sm"
          leftIcon={Download}
          onClick={() =>
            downloadJsonFile(
              `orbit-veri-paketi-${profile.username}.json`,
              buildAccountExportPayload(user, profile, privateAccount, settings)
            )
          }
        >
          Tüm Hesap ve Gizlilik Verilerini İndir (JSON)
        </Button>
      </Card>
    </div>
  );
}
