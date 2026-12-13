import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  updateProfile,
} from 'firebase/auth';
import {
  AlertCircle,
  ArrowLeft,
  ArrowUpRight,
  AtSign,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  Hash,
  Headphones,
  Lock,
  Mail,
  Megaphone,
  Mic,
  Shield,
  User,
  Volume2,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import {
  Button,
  Card,
  Checkbox,
  Divider,
  Icon,
  IconButton,
  Input,
} from '../design-system';
import { auth, googleProvider, resolvedFirebaseProjectId } from '../lib/firebase';
import { sendVerificationCodeEmail } from '../lib/orbitSmtp';
import { ORBIT_AVATAR_ASSETS } from '../lib/orbitTypes';
import {
  evaluatePasswordStrength,
  normalizeUsernameInput,
  translateFirebaseAuthError,
  validateDisplayName,
  validateEmail,
  validateUsername,
} from '../lib/orbitValidation';
import {
  applyOrbitPageMeta,
  ORBIT_HOME_DESCRIPTION,
  ORBIT_HOME_TITLE,
} from '../lib/orbitSeo';
import authBackdropImg from '../assets/images/auth_lounge_backdrop_1796933244319.jpg';
import { LegalModal } from './LegalModal';
import {
  GoogleGIcon,
  ORBIT_LOGO_SRC,
  OrbitAvatar,
  OrbitWordmark,
} from './OrbitBrand';

type AuthMode = 'login' | 'register' | 'reset';
type WorkspacePreviewTab = 'channels' | 'voice' | 'roles';

const CURRENT_YEAR = new Date().getFullYear();
const EASE_OUT = [0.16, 1, 0.3, 1] as const;

const PREVIEW_TABS: Array<{ id: WorkspacePreviewTab; label: string }> = [
  { id: 'channels', label: 'Kanallar' },
  { id: 'voice', label: 'Ses Odaları' },
  { id: 'roles', label: 'Roller ve İzinler' },
];

function ProductWorkspacePreview() {
  const [tab, setTab] = useState<WorkspacePreviewTab>('channels');

  return (
    <div className="rounded-[var(--orb-radius-xl)] border border-[var(--orb-border-subtle)] bg-[var(--orb-bg-surface)] overflow-hidden shadow-[var(--orb-shadow-2)]">
      {/* Window Header + Segmented View Switcher */}
      <div className="px-4 py-2.5 border-b border-[var(--orb-divider)] bg-[var(--orb-bg-dock)] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <img
            src={ORBIT_LOGO_SRC}
            alt="Orbit"
            referrerPolicy="no-referrer"
            className="w-5 h-5 rounded-[5px] object-cover shrink-0 border border-[var(--orb-border-subtle)]"
          />
          <span className="text-xs font-semibold text-[var(--orb-text-primary)] truncate">
            Orbit Resmi Topluluğu
          </span>
        </div>

        <div
          role="tablist"
          aria-label="Platform arayüz önizlemesi"
          className="inline-flex items-center gap-1 p-0.5 rounded-[var(--orb-radius-md)] bg-[var(--orb-bg-primary)] border border-[var(--orb-border-subtle)]"
        >
          {PREVIEW_TABS.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className={`px-2.5 py-1 rounded-[var(--orb-radius-sm)] text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--orb-bg-elevated)] text-[var(--orb-text-primary)] shadow-[var(--orb-shadow-1)]'
                    : 'text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Compact Desktop Workspace Shell */}
      <div className="grid grid-cols-12 min-h-[236px]">
        {/* Mini Server Rail + Channel Tree */}
        <div className="col-span-5 sm:col-span-4 border-r border-[var(--orb-divider)] bg-[var(--orb-bg-sidebar)] p-2.5 flex gap-2.5">
          <div className="flex flex-col items-center gap-2 pr-2 border-r border-[var(--orb-divider)] shrink-0">
            <img
              src={ORBIT_LOGO_SRC}
              alt="Orbit Topluluğu"
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-[10px] object-cover ring-1 ring-[var(--orb-border-strong)]"
            />
            <span className="w-8 h-8 rounded-[10px] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] text-[11px] font-bold text-[var(--orb-text-muted)] flex items-center justify-center">
              TS
            </span>
            <span className="w-8 h-8 rounded-[10px] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] text-[11px] font-bold text-[var(--orb-text-muted)] flex items-center justify-center">
              OY
            </span>
          </div>

          <div className="min-w-0 flex-1 space-y-2.5 text-xs">
            <div className="space-y-0.5">
              <p className="px-1 text-[11px] font-semibold text-[var(--orb-text-muted)] truncate">
                Metin Kanalları
              </p>
              <div
                className={`px-1.5 py-1 rounded-[var(--orb-radius-sm)] flex items-center gap-1.5 truncate ${
                  tab === 'channels'
                    ? 'bg-[var(--orb-bg-active)] text-[var(--orb-text-primary)] font-semibold'
                    : 'text-[var(--orb-text-muted)]'
                }`}
              >
                <Icon icon={Hash} size="xs" />
                <span className="truncate">genel-sohbet</span>
              </div>
              <div className="px-1.5 py-1 rounded-[var(--orb-radius-sm)] flex items-center gap-1.5 text-[var(--orb-text-muted)] truncate">
                <Icon icon={Megaphone} size="xs" />
                <span className="truncate">duyurular</span>
              </div>
            </div>

            <div className="space-y-0.5">
              <p className="px-1 text-[11px] font-semibold text-[var(--orb-text-muted)] truncate">
                Sesli Odalar
              </p>
              <div
                className={`px-1.5 py-1 rounded-[var(--orb-radius-sm)] flex items-center gap-1.5 truncate ${
                  tab === 'voice'
                    ? 'bg-[var(--orb-bg-active)] text-[var(--orb-text-primary)] font-semibold'
                    : 'text-[var(--orb-text-muted)]'
                }`}
              >
                <Icon icon={Volume2} size="xs" />
                <span className="truncate">Akşam Sohbeti</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Stage View */}
        <div className="col-span-7 sm:col-span-8 bg-[var(--orb-bg-elevated)] p-3.5 flex flex-col justify-between">
          {tab === 'channels' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-[var(--orb-divider)] text-xs">
                <span className="font-semibold text-[var(--orb-text-primary)] inline-flex items-center gap-1.5">
                  <Icon icon={Hash} size="xs" tone="accent" />
                  <span>genel-sohbet</span>
                </span>
                <span className="text-[11px] text-[var(--orb-text-muted)]">Alt Konular · Yavaş Mod</span>
              </div>

              <div className="space-y-3">
                <div className="flex items-start gap-2.5">
                  <img
                    src={ORBIT_AVATAR_ASSETS.horizon.src}
                    alt="Selin"
                    referrerPolicy="no-referrer"
                    className="w-7 h-7 rounded-full object-cover shrink-0 mt-0.5"
                  />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-baseline gap-2">
                      <span className="text-xs font-semibold text-[var(--orb-text-primary)]">Selin Aksoy</span>
                      <span className="text-[11px] font-mono text-[var(--orb-text-subtle)] tabular-nums">14:22</span>
                    </div>
                    <p className="text-xs text-[var(--orb-text-muted)] leading-relaxed">
                      Yeni sunucu banner ve rol izinleri yayında, 21:00 oturumunda ses odasına geçiyoruz.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <img
                    src={ORBIT_AVATAR_ASSETS.eclipse.src}
                    alt="Deniz"
                    referrerPolicy="no-referrer"
                    className="w-7 h-7 rounded-full object-cover shrink-0 mt-0.5"
                  />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-baseline gap-2">
                      <span className="text-xs font-semibold text-[var(--orb-text-primary)]">Deniz Yılmaz</span>
                      <span className="text-[11px] font-mono text-[var(--orb-text-subtle)] tabular-nums">14:24</span>
                    </div>
                    <p className="text-xs text-[var(--orb-text-muted)] leading-relaxed">
                      Davet bağlantısını sabitledim, moderasyon kuralları da hazır.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'voice' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-[var(--orb-divider)] text-xs">
                <span className="font-semibold text-[var(--orb-text-primary)] inline-flex items-center gap-1.5">
                  <Icon icon={Volume2} size="xs" tone="success" />
                  <span>Akşam Sohbeti</span>
                </span>
                <span className="text-[11px] font-mono text-[var(--orb-text-muted)] tabular-nums">3 katılımcı</span>
              </div>

              <div className="divide-y divide-[var(--orb-divider)]">
                {[
                  { name: 'Deniz Yılmaz', status: 'Konuşuyor', avatar: ORBIT_AVATAR_ASSETS.eclipse.src, muted: false },
                  { name: 'Selin Aksoy', status: 'Dinliyor', avatar: ORBIT_AVATAR_ASSETS.horizon.src, muted: false },
                  { name: 'Kaan Demir', status: 'Mikrofon Kapalı', avatar: ORBIT_AVATAR_ASSETS.acoustics.src, muted: true },
                ].map((m) => (
                  <div key={m.name} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={m.avatar}
                        alt={m.name}
                        referrerPolicy="no-referrer"
                        className="w-6 h-6 rounded-full object-cover shrink-0"
                      />
                      <span className="font-medium text-[var(--orb-text-primary)] truncate">{m.name}</span>
                    </div>
                    <span className="text-[11px] text-[var(--orb-text-muted)] whitespace-nowrap shrink-0">
                      {m.status}
                    </span>
                  </div>
                ))}
              </div>

              <div className="pt-2 border-t border-[var(--orb-divider)] flex items-center justify-between text-[11px] text-[var(--orb-text-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <Icon icon={Mic} size="xs" tone="success" />
                  <span>Giriş eşiği aktif</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Icon icon={Headphones} size="xs" />
                  <span>Kulaklık çıkışı</span>
                </span>
              </div>
            </div>
          )}

          {tab === 'roles' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-[var(--orb-divider)] text-xs">
                <span className="font-semibold text-[var(--orb-text-primary)] inline-flex items-center gap-1.5">
                  <Icon icon={Shield} size="xs" tone="accent" />
                  <span>Rol ve Kanal Yetkileri</span>
                </span>
                <span className="text-[11px] text-[var(--orb-text-muted)]">Hiyerarşik</span>
              </div>

              <div className="divide-y divide-[var(--orb-divider)] text-xs">
                {[
                  { role: 'Sunucu Sahibi', scope: 'Tüm kanal ve rol ayarları', count: '1 üye' },
                  { role: 'Moderatör', scope: 'Mesaj yönetimi · Yavaş mod · Sabitleme', count: '4 üye' },
                  { role: 'Topluluk Üyesi', scope: 'Metin ve ses odalarına katılım', count: '42 üye' },
                ].map((r) => (
                  <div key={r.role} className="py-2 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-[var(--orb-text-primary)] truncate">{r.role}</p>
                      <p className="text-[11px] text-[var(--orb-text-muted)] truncate">{r.scope}</p>
                    </div>
                    <span className="text-[11px] font-mono text-[var(--orb-text-muted)] tabular-nums whitespace-nowrap shrink-0">
                      {r.count}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="pt-3 mt-2 border-t border-[var(--orb-divider)] flex items-center justify-between text-[11px] text-[var(--orb-text-muted)]">
            <span>Gerçek zamanlı senkronizasyon</span>
            <span className="font-mono">orbitsohbet.com</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AuthScreen({
  maintenanceBypassNotice,
  onBackToMaintenance,
}: {
  maintenanceBypassNotice?: string;
  onBackToMaintenance?: () => void;
} = {}) {
  const {
    savePendingDraft,
    authRedirectError,
    clearAuthRedirectError,
    setVerificationNotice,
    systemSettings,
  } = useAuth();
  const authFormContainerRef = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<AuthMode>('login');
  const [legalModal, setLegalModal] = useState<'terms' | 'privacy' | null>(null);

  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [touchedFields, setTouchedFields] = useState<{
    displayName?: boolean;
    username?: boolean;
  }>({});

  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorProvider, setErrorProvider] = useState<'google' | 'password'>('password');
  const [needsConsoleGuide, setNeedsConsoleGuide] = useState(false);
  const [showRedirectFallback, setShowRedirectFallback] = useState(false);
  const [showOpenInNewTab, setShowOpenInNewTab] = useState(false);
  const [resetSentEmail, setResetSentEmail] = useState<string | null>(null);

  const passwordStrength = useMemo(() => evaluatePasswordStrength(password), [password]);
  const displayNameError = useMemo(
    () => (touchedFields.displayName ? validateDisplayName(displayName) || undefined : undefined),
    [displayName, touchedFields.displayName]
  );
  const usernameError = useMemo(
    () => (touchedFields.username ? validateUsername(username) || undefined : undefined),
    [username, touchedFields.username]
  );
  const activeErrorMessage = errorMessage || authRedirectError;

  useEffect(() => {
    if (legalModal === 'terms') {
      applyOrbitPageMeta({
        title: 'Hizmet Koşulları | Orbit',
        description:
          'Orbit topluluk ve iletişim platformunun kullanım şartları ve hizmet koşulları.',
        robots: 'index, follow',
        canonicalPath: '/',
      });
      return;
    }
    if (legalModal === 'privacy') {
      applyOrbitPageMeta({
        title: 'Gizlilik Politikası | Orbit',
        description:
          'Orbit kullanıcı verilerinin korunması, işlenmesi ve gizlilik politikası ilkeleri.',
        robots: 'index, follow',
        canonicalPath: '/',
      });
      return;
    }
    if (mode === 'register') {
      applyOrbitPageMeta({
        title: 'Hesap Oluştur | Orbit',
        description:
          'Orbit hesabı oluştur, arkadaşlarınla iletişim kur, topluluklara katıl ve kendi sunucunu yönet.',
        robots: 'index, follow',
        canonicalPath: '/',
      });
      return;
    }
    if (mode === 'reset') {
      applyOrbitPageMeta({
        title: 'Şifre Sıfırlama | Orbit',
        description: 'Orbit hesabın için güvenli şifre yenileme bağlantısı talep et.',
        robots: 'noindex, nofollow',
        canonicalPath: '/',
      });
      return;
    }
    applyOrbitPageMeta({
      title: ORBIT_HOME_TITLE,
      description: ORBIT_HOME_DESCRIPTION,
      robots: 'index, follow',
      canonicalPath: '/',
    });
  }, [mode, legalModal]);

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setErrorMessage(null);
    clearAuthRedirectError();
    setNeedsConsoleGuide(false);
    setShowRedirectFallback(false);
    setShowOpenInNewTab(false);
    setResetSentEmail(null);
  };

  const focusAuthCard = (targetMode: AuthMode) => {
    switchMode(targetMode);
    authFormContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const buildGoogleDraft = (userEmail: string, googleDisplayName: string) => {
    const chosenDisplay = displayName.trim() || googleDisplayName;
    const validUser = !validateUsername(username) ? username : undefined;
    if (!chosenDisplay && !validUser && !acceptedTerms) return null;
    return {
      email: userEmail,
      displayName: chosenDisplay,
      username: validUser,
      inviteCode: '',
      betaCohort: 'open_beta' as const,
      authProvider: 'google' as const,
      acceptedTerms: mode === 'register' ? acceptedTerms : undefined,
    };
  };

  const handleGoogleAuth = async () => {
    if (googleLoading || submitting) return;
    setErrorMessage(null);
    setErrorProvider('google');
    clearAuthRedirectError();
    setNeedsConsoleGuide(false);
    setShowRedirectFallback(false);
    setShowOpenInNewTab(false);
    setGoogleLoading(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      savePendingDraft(
        buildGoogleDraft(result.user.email || '', result.user.displayName || '')
      );
    } catch (err) {
      console.error('[Orbit Auth] Google popup sign-in failed:', err);
      const translated = translateFirebaseAuthError(err, undefined, 'google');
      setErrorMessage(translated.message);
      setNeedsConsoleGuide(Boolean(translated.needsEmailProviderSetup));
      setShowRedirectFallback(Boolean(translated.canUseRedirectFallback));
      setShowOpenInNewTab(Boolean(translated.canOpenInNewTab));
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleGoogleRedirectFallback = async () => {
    if (googleLoading || submitting) return;
    setErrorMessage(null);
    setErrorProvider('google');
    clearAuthRedirectError();
    setShowOpenInNewTab(false);
    setGoogleLoading(true);
    try {
      const preDraft = buildGoogleDraft('', '');
      if (preDraft) savePendingDraft(preDraft);
      await signInWithRedirect(auth, googleProvider);
    } catch (err) {
      console.error('[Orbit Auth] Google redirect sign-in failed:', err);
      const translated = translateFirebaseAuthError(err, undefined, 'google');
      setErrorMessage(translated.message);
      setNeedsConsoleGuide(Boolean(translated.needsEmailProviderSetup));
      setShowOpenInNewTab(Boolean(translated.canOpenInNewTab));
      setGoogleLoading(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || googleLoading) return;
    setErrorMessage(null);
    setErrorProvider('password');
    clearAuthRedirectError();
    setNeedsConsoleGuide(false);
    setShowRedirectFallback(false);
    setShowOpenInNewTab(false);

    const emailErr = validateEmail(email);
    if (emailErr) {
      setErrorMessage(emailErr);
      return;
    }
    if (!password) {
      setErrorMessage('Lütfen şifrenizi girin.');
      return;
    }

    setSubmitting(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      const translated = translateFirebaseAuthError(err);
      setErrorMessage(translated.message);
      setNeedsConsoleGuide(Boolean(translated.needsEmailProviderSetup));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || googleLoading) return;
    if (systemSettings.registrationsPaused) {
      setErrorMessage(
        systemSettings.registrationsPausedMessage ||
          'Yeni hesap kayıtları sistem yöneticisi tarafından geçici olarak duraklatılmıştır.'
      );
      return;
    }
    setErrorMessage(null);
    clearAuthRedirectError();
    setVerificationNotice(null);
    setNeedsConsoleGuide(false);
    setShowRedirectFallback(false);
    setTouchedFields({ displayName: true, username: true });

    const emailErr = validateEmail(email);
    if (emailErr) {
      setErrorMessage(emailErr);
      return;
    }
    const displayErr = validateDisplayName(displayName);
    if (displayErr) {
      setErrorMessage(displayErr);
      return;
    }
    const usernameErr = validateUsername(username);
    if (usernameErr) {
      setErrorMessage(usernameErr);
      return;
    }
    if (password.length < 8) {
      setErrorMessage('Güvenliğiniz için şifreniz en az 8 karakter olmalıdır.');
      return;
    }
    if (!acceptedTerms) {
      setErrorMessage(
        "Devam etmek için Orbit'in Hizmet Koşulları'nı ve Gizlilik Politikası'nı okuyup kabul etmelisiniz."
      );
      return;
    }

    const cleanEmail = email.trim();
    const cleanDisplayName = displayName.trim();
    const cleanUsername = normalizeUsernameInput(username);

    setSubmitting(true);
    try {
      savePendingDraft({
        email: cleanEmail,
        displayName: cleanDisplayName,
        username: cleanUsername,
        inviteCode: '',
        betaCohort: 'open_beta',
        authProvider: 'password',
        acceptedTerms: true,
      });

      const credential = await createUserWithEmailAndPassword(auth, cleanEmail, password);

      await updateProfile(credential.user, { displayName: cleanDisplayName }).catch(() => {
        // Non-fatal auth displayName sync
      });

      try {
        window.sessionStorage.setItem(`orbit_otp_autosent_${credential.user.uid}`, '1');
      } catch {
        // ignore storage errors
      }

      try {
        const otpResult = await sendVerificationCodeEmail(credential.user);
        if (otpResult.ok) {
          setVerificationNotice({
            type: 'info',
            text: otpResult.message,
          });
        } else if (
          otpResult.code === 'smtp_not_configured' ||
          otpResult.code === 'send_failed'
        ) {
          await sendEmailVerification(credential.user);
          setVerificationNotice({
            type: 'info',
            text: 'Doğrulama bağlantısı e-posta adresine gönderildi.',
          });
        } else {
          setVerificationNotice({
            type: 'error',
            text: otpResult.message,
          });
        }
      } catch (verifyErr) {
        const translatedVerify = translateFirebaseAuthError(verifyErr);
        setVerificationNotice({
          type: 'error',
          text: `Hesabınız oluşturuldu ancak doğrulama e-postası gönderilemedi: ${translatedVerify.message}`,
        });
      }
    } catch (err) {
      savePendingDraft(null);
      const translated = translateFirebaseAuthError(err);
      setErrorMessage(translated.message);
      setNeedsConsoleGuide(Boolean(translated.needsEmailProviderSetup));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setNeedsConsoleGuide(false);

    const emailErr = validateEmail(email);
    if (emailErr) {
      setErrorMessage(emailErr);
      return;
    }

    setSubmitting(true);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setResetSentEmail(email.trim());
    } catch (err) {
      const translated = translateFirebaseAuthError(err);
      setErrorMessage(translated.message);
      setNeedsConsoleGuide(Boolean(translated.needsEmailProviderSetup));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--orb-bg-primary)] text-[var(--orb-text-primary)] flex flex-col">
      {/* Üst Gezinme Çubuğu (3 Bölge: Marka — Bağlantılar — Ana Eylem) */}
      <header className="sticky top-0 z-[var(--orb-z-sticky)] border-b border-[var(--orb-divider)] bg-[var(--orb-bg-primary)]/95">
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="whitespace-nowrap shrink-0 focus-visible:outline-none"
          >
            <OrbitWordmark />
          </a>

          <nav
            aria-label="Site gezinmesi"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[var(--orb-text-muted)]"
          >
            <a
              href="#ses-odalari"
              className="hover:text-[var(--orb-text-primary)] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Ses Odaları
            </a>
            <a
              href="#kanallar"
              className="hover:text-[var(--orb-text-primary)] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Kanallar
            </a>
            <a
              href="#guvenlik"
              className="hover:text-[var(--orb-text-primary)] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Güvenlik
            </a>
            <a
              href="#ozellikler"
              className="hover:text-[var(--orb-text-primary)] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Özellikler
            </a>
          </nav>

          <div className="shrink-0">
            <Button
              type="button"
              variant="primary"
              size="md"
              onClick={() => focusAuthCard(mode === 'register' ? 'login' : 'register')}
              className="whitespace-nowrap shrink-0"
            >
              {mode === 'register' ? 'Giriş Yap' : 'Hesap Oluştur'}
            </Button>
          </div>
        </div>
      </header>

      {/* Ana Kahraman Bölümü + Entegre Kimlik Doğrulama */}
      <main id="top" className="flex-1">
        <section className="border-b border-[var(--orb-divider)]">
          <div className="max-w-[1200px] mx-auto px-5 sm:px-8 py-10 lg:py-14 grid lg:grid-cols-12 gap-10 xl:gap-12 items-start">
            {/* Sol: Platform Tanıtımı ve Gerçek Arayüz Çerçevesi */}
            <div className="lg:col-span-7 space-y-8">
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-xs font-medium text-[var(--orb-text-muted)]">
                  <span>orbitsohbet.com</span>
                  <span aria-hidden="true">·</span>
                  <span>Topluluk ve İletişim Platformu</span>
                </div>

                <h1 className="text-[clamp(2.1rem,3.6vw,3.35rem)] font-bold tracking-tight text-[var(--orb-text-primary)] leading-[1.08] text-balance font-display">
                  Toplulukların yeni yörüngesi.
                </h1>

                <p className="text-base text-[var(--orb-text-muted)] leading-relaxed max-w-xl">
                  Sesli odalar, anlık kanallar ve rol tabanlı sunucu yönetimiyle hızlı, güvenli ve
                  düzenli bir sohbet deneyimi.
                </p>
              </div>

              <ProductWorkspacePreview />

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-2 border-t border-[var(--orb-divider)]">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[var(--orb-text-primary)]">
                    Düşük Gecikmeli Ses
                  </p>
                  <p className="text-xs text-[var(--orb-text-muted)] leading-relaxed">
                    Otomatik veya manuel mikrofon eşiğiyle kesintisiz oda görüşmeleri.
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[var(--orb-text-primary)]">
                    Rol Bazlı Erişim
                  </p>
                  <p className="text-xs text-[var(--orb-text-muted)] leading-relaxed">
                    Kategori ve kanal düzeyinde ayrıntılı yetki ve moderasyon denetimi.
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[var(--orb-text-primary)]">
                    Tek Hesap, Tüm Sunucular
                  </p>
                  <p className="text-xs text-[var(--orb-text-muted)] leading-relaxed">
                    Sunucuya özel takma ad, profil banner’ı ve doğrudan mesajlaşma.
                  </p>
                </div>
              </div>
            </div>

            {/* Sağ: Giriş / Kayıt Paneli */}
            <div ref={authFormContainerRef} className="lg:col-span-5 w-full max-w-[460px] lg:max-w-none mx-auto">
              <Card
                elevation={2}
                padding="lg"
                surface="surface"
                className="sm:p-7 space-y-5 bg-[var(--orb-bg-surface)] border border-[var(--orb-border-subtle)]"
              >
                {maintenanceBypassNotice && (
                  <div className="rounded-[var(--orb-radius-lg)] border border-[var(--orb-warning)]/40 bg-[var(--orb-warning-soft)] p-3 text-xs text-[var(--orb-warning-text)] space-y-2">
                    <p className="leading-relaxed">{maintenanceBypassNotice}</p>
                    {onBackToMaintenance && (
                      <Button variant="secondary" size="sm" onClick={onBackToMaintenance}>
                        Bakım Ekranına Dön
                      </Button>
                    )}
                  </div>
                )}

                {systemSettings.scheduledMaintenanceNotice?.trim() && (
                  <div className="rounded-[var(--orb-radius-lg)] border border-[var(--orb-accent)]/35 bg-[var(--orb-accent-soft)] p-3 text-xs text-[var(--orb-text-primary)] leading-relaxed">
                    {systemSettings.scheduledMaintenanceNotice}
                  </div>
                )}

                {mode !== 'reset' ? (
                  <>
                    <AnimatePresence mode="wait">
                      <motion.div
                        key={`heading-${mode}`}
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.16, ease: EASE_OUT }}
                        className="space-y-1"
                      >
                        <h2 className="text-2xl font-bold tracking-tight text-[var(--orb-text-primary)]">
                          {mode === 'login' ? 'Hesabına giriş yap' : 'Orbit hesabı oluştur'}
                        </h2>
                        <p className="text-sm text-[var(--orb-text-muted)]">
                          {mode === 'login'
                            ? 'Sunucularına ve doğrudan mesajlarına kaldığın yerden devam et.'
                            : 'Kullanıcı adını ve bilgilerini seçerek hemen topluluklara katıl.'}
                        </p>
                      </motion.div>
                    </AnimatePresence>

                    <Button
                      type="button"
                      variant="secondary"
                      size="lg"
                      fullWidth
                      loading={googleLoading}
                      disabled={googleLoading || submitting}
                      onClick={handleGoogleAuth}
                      className="gap-3"
                    >
                      <GoogleGIcon />
                      <span>
                        {googleLoading ? 'Google hesabı bağlanıyor...' : 'Google ile Devam Et'}
                      </span>
                    </Button>

                    <Divider label="veya e-posta ile" />

                    <div
                      role="tablist"
                      aria-label="Kimlik doğrulama modu"
                      className="grid grid-cols-2 gap-1 p-1 rounded-[var(--orb-radius-lg)] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)]"
                    >
                      {(
                        [
                          { id: 'login', label: 'Giriş Yap' },
                          { id: 'register', label: 'Kayıt Ol' },
                        ] as const
                      ).map((item) => {
                        const selected = mode === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            role="tab"
                            aria-selected={selected}
                            onClick={() => switchMode(item.id)}
                            className={`min-h-[40px] sm:min-h-[36px] px-3 py-1.5 rounded-[var(--orb-radius-md)] text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                              selected
                                ? 'bg-[var(--orb-bg-elevated)] text-[var(--orb-text-primary)] border border-[var(--orb-border-subtle)] shadow-[var(--orb-shadow-1)]'
                                : 'text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)]'
                            }`}
                          >
                            {item.label}
                          </button>
                        );
                      })}
                    </div>
                  </>
                ) : (
                  <div className="space-y-3">
                    <Button
                      variant="ghost"
                      size="sm"
                      leftIcon={ArrowLeft}
                      onClick={() => switchMode('login')}
                    >
                      Giriş ekranına dön
                    </Button>
                    <div className="space-y-1">
                      <h2 className="text-2xl font-bold tracking-tight text-[var(--orb-text-primary)]">
                        Şifreni sıfırla
                      </h2>
                      <p className="text-sm text-[var(--orb-text-muted)]">
                        Kayıtlı e-posta adresini gir, şifre yenileme bağlantısı gönderelim.
                      </p>
                    </div>
                  </div>
                )}

                <AnimatePresence>
                  {activeErrorMessage && (
                    <motion.div
                      initial={{ opacity: 0, y: -6, scale: 0.99 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -6, scale: 0.99 }}
                      transition={{ duration: 0.16, ease: EASE_OUT }}
                      role="alert"
                      className="rounded-[var(--orb-radius-lg)] border border-[var(--orb-border-subtle)] bg-[var(--orb-danger-soft)] p-3.5 text-xs sm:text-sm text-[var(--orb-danger-text)] space-y-2"
                    >
                      <div className="flex items-start gap-2.5">
                        <Icon icon={AlertCircle} size="sm" tone="danger" className="shrink-0 mt-0.5" />
                        <p className="leading-relaxed">{activeErrorMessage}</p>
                      </div>
                      {showOpenInNewTab && typeof window !== 'undefined' && (
                        <div className="pl-6">
                          <a
                            href={window.location.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--orb-radius-md)] bg-[var(--orb-bg-surface)] border border-[var(--orb-border-subtle)] text-xs font-semibold text-[var(--orb-text-primary)] hover:bg-[var(--orb-bg-hover)] transition-colors"
                          >
                            <span>Yeni Sekmede Aç ve Google ile Giriş Yap</span>
                            <Icon icon={ExternalLink} size="xs" />
                          </a>
                        </div>
                      )}
                      {showRedirectFallback && (
                        <div className="pl-6">
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            loading={googleLoading}
                            onClick={() => void handleGoogleRedirectFallback()}
                          >
                            Yönlendirme (Redirect) ile Google ile Giriş Yap
                          </Button>
                        </div>
                      )}
                      {needsConsoleGuide && (
                        <div className="pl-6 pt-1 space-y-1.5 text-[11px] leading-relaxed text-[var(--orb-text-primary)]/90 border-t border-[var(--orb-border-subtle)]/60">
                          <p className="font-semibold">
                            Proje: <span className="font-mono">{resolvedFirebaseProjectId}</span>
                            {typeof window !== 'undefined' && window.location?.hostname ? (
                              <>
                                {' '}
                                · Alan adı:{' '}
                                <span className="font-mono">{window.location.hostname}</span>
                              </>
                            ) : null}
                          </p>
                          {errorProvider === 'google' ? (
                            <ol className="list-decimal list-inside space-y-0.5 opacity-90">
                              <li>
                                Firebase Console → Authentication → Sign-in method bölümünde Google sağlayıcısının etkin olduğunu doğrulayın.
                              </li>
                              <li>
                                Authentication → Settings → Authorized domains listesinde bu alan adının bulunduğunu kontrol edin.
                              </li>
                              <li>
                                Google Cloud OAuth izin ekranı &quot;Testing&quot; modundaysa hesabınızı Test Users listesine ekleyin.
                              </li>
                            </ol>
                          ) : (
                            <ol className="list-decimal list-inside space-y-0.5 opacity-90">
                              <li>Firebase Console → Authentication → Sign-in method bölümünü açın.</li>
                              <li>Add new provider → Email/Password seçeneğini etkinleştirin ve kaydedin.</li>
                              <li>Settings → Authorized domains listesinde bu alan adının yer aldığını doğrulayın.</li>
                            </ol>
                          )}
                          <div className="flex flex-wrap items-center gap-3 pt-0.5">
                            <a
                              href={`https://console.firebase.google.com/project/${encodeURIComponent(
                                resolvedFirebaseProjectId
                              )}/authentication/providers`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-semibold text-[var(--orb-accent-text)] hover:underline"
                            >
                              <span>Firebase Console’u Aç</span>
                              <Icon icon={ExternalLink} size="xs" />
                            </a>
                            {errorProvider !== 'google' && (
                              <span className="opacity-80">
                                veya yukarıdan Google ile hemen giriş yapın.
                              </span>
                            )}
                          </div>
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>

                <AnimatePresence>
                  {mode === 'reset' && resetSentEmail && (
                    <motion.div
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.16, ease: EASE_OUT }}
                      role="status"
                      className="rounded-[var(--orb-radius-lg)] border border-[var(--orb-border-subtle)] bg-[var(--orb-success-soft)] p-4 text-sm text-[var(--orb-success-text)] flex items-start gap-2.5"
                    >
                      <Icon icon={CheckCircle2} size="sm" tone="success" className="shrink-0 mt-0.5" />
                      <p className="leading-relaxed">
                        <span className="font-semibold text-[var(--orb-text-primary)]">
                          {resetSentEmail}
                        </span>{' '}
                        adresine şifre sıfırlama bağlantısı gönderildi.
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>

                <AnimatePresence mode="wait">
                  {mode === 'login' && (
                    <motion.form
                      key="form-login"
                      initial={{ opacity: 0, x: -8 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: 8 }}
                      transition={{ duration: 0.18, ease: EASE_OUT }}
                      onSubmit={handleLoginSubmit}
                      className="space-y-4"
                      noValidate
                    >
                      <Input
                        id="login-email"
                        label="E-posta Adresi"
                        type="email"
                        autoComplete="email"
                        leftIcon={Mail}
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="ad@ornek.com"
                      />

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <label
                            htmlFor="login-password"
                            className="block text-xs font-semibold text-[var(--orb-text-muted)]"
                          >
                            Şifre
                          </label>
                          <button
                            type="button"
                            onClick={() => switchMode('reset')}
                            className="text-xs font-medium text-[var(--orb-accent-text)] hover:underline transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Şifremi unuttum?
                          </button>
                        </div>
                        <Input
                          id="login-password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="current-password"
                          leftIcon={Lock}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="••••••••"
                          rightElement={
                            <IconButton
                              icon={showPassword ? EyeOff : Eye}
                              label={showPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}
                              size="sm"
                              onClick={() => setShowPassword((prev) => !prev)}
                            />
                          }
                        />
                      </div>

                      <Button
                        type="submit"
                        variant="primary"
                        size="lg"
                        fullWidth
                        loading={submitting}
                        disabled={submitting || googleLoading}
                      >
                        {submitting ? 'Giriş yapılıyor...' : 'Giriş Yap'}
                      </Button>
                    </motion.form>
                  )}

                  {mode === 'register' && (
                    <motion.form
                      key="form-register"
                      initial={{ opacity: 0, x: 8 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -8 }}
                      transition={{ duration: 0.18, ease: EASE_OUT }}
                      onSubmit={handleRegisterSubmit}
                      className="space-y-3.5"
                      noValidate
                    >
                      {systemSettings.registrationsPaused && (
                        <div
                          role="alert"
                          className="rounded-[var(--orb-radius-lg)] border border-[var(--orb-warning)]/45 bg-[var(--orb-warning-soft)] p-3 text-xs text-[var(--orb-warning-text)] leading-relaxed"
                        >
                          {systemSettings.registrationsPausedMessage ||
                            'Yeni hesap kayıtları sistem yöneticisi tarafından geçici olarak duraklatılmıştır.'}
                        </div>
                      )}
                      <Input
                        id="reg-email"
                        label="E-posta"
                        type="email"
                        autoComplete="email"
                        leftIcon={Mail}
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="ad@ornek.com"
                      />

                      <Input
                        id="reg-display-name"
                        label="Görünen Ad"
                        type="text"
                        autoComplete="name"
                        maxLength={32}
                        leftIcon={User}
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        onBlur={() =>
                          setTouchedFields((prev) => ({ ...prev, displayName: true }))
                        }
                        error={displayNameError}
                        placeholder="Örn. Deniz Yılmaz"
                      />

                      <Input
                        id="reg-username"
                        label="Kullanıcı Adı"
                        type="text"
                        autoComplete="username"
                        maxLength={24}
                        leftIcon={AtSign}
                        value={username}
                        onChange={(e) => setUsername(normalizeUsernameInput(e.target.value))}
                        onBlur={() =>
                          setTouchedFields((prev) => ({ ...prev, username: true }))
                        }
                        error={usernameError}
                        hint={
                          usernameError
                            ? undefined
                            : 'Küçük harf, rakam ve alt çizgi (_) kullanabilirsiniz.'
                        }
                        placeholder="deniz_yilmaz"
                        className="font-mono"
                      />

                      <div className="space-y-2">
                        <Input
                          id="reg-password"
                          label="Şifre"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          leftIcon={Lock}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="En az 8 karakter"
                          rightElement={
                            <IconButton
                              icon={showPassword ? EyeOff : Eye}
                              label={showPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}
                              size="sm"
                              onClick={() => setShowPassword((prev) => !prev)}
                            />
                          }
                        />
                        {password && (
                          <div className="space-y-1 pt-0.5">
                            <div className="grid grid-cols-4 gap-1.5" aria-hidden="true">
                              {[1, 2, 3, 4].map((step) => (
                                <div
                                  key={step}
                                  className="h-1 rounded-full bg-[var(--orb-bg-input)] overflow-hidden"
                                >
                                  <motion.div
                                    initial={false}
                                    animate={{
                                      scaleX: passwordStrength.score >= step ? 1 : 0,
                                      opacity: passwordStrength.score >= step ? 1 : 0,
                                    }}
                                    transition={{ duration: 0.16, ease: EASE_OUT }}
                                    className={`h-full origin-left ${passwordStrength.barClass}`}
                                  />
                                </div>
                              ))}
                            </div>
                            <p className={`text-xs ${passwordStrength.toneClass}`}>
                              {passwordStrength.label}
                            </p>
                          </div>
                        )}
                      </div>

                      <Checkbox
                        id="reg-terms-checkbox"
                        checked={acceptedTerms}
                        onCheckedChange={setAcceptedTerms}
                        label={
                          <span className="font-normal text-xs sm:text-sm text-[var(--orb-text-muted)] leading-relaxed">
                            Orbit&apos;in{' '}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setLegalModal('terms');
                              }}
                              className="font-semibold text-[var(--orb-accent-text)] underline decoration-[var(--orb-accent-text)]/50 underline-offset-2 hover:decoration-[var(--orb-accent-text)] cursor-pointer"
                            >
                              Hizmet Koşulları
                            </button>
                            &apos;nı ve{' '}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setLegalModal('privacy');
                              }}
                              className="font-semibold text-[var(--orb-accent-text)] underline decoration-[var(--orb-accent-text)]/50 underline-offset-2 hover:decoration-[var(--orb-accent-text)] cursor-pointer"
                            >
                              Gizlilik Politikası
                            </button>
                            &apos;nı okudum ve kabul ediyorum.
                          </span>
                        }
                      />

                      <Button
                        type="submit"
                        variant="primary"
                        size="lg"
                        fullWidth
                        loading={submitting}
                        disabled={submitting || googleLoading || systemSettings.registrationsPaused}
                      >
                        {systemSettings.registrationsPaused
                          ? 'Yeni Kayıtlar Geçici Olarak Kapalı'
                          : submitting
                            ? 'Hesap oluşturuluyor...'
                            : 'Kayıt Ol ve Devam Et'}
                      </Button>
                    </motion.form>
                  )}

                  {mode === 'reset' && (
                    <motion.form
                      key="form-reset"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.16, ease: EASE_OUT }}
                      onSubmit={handleResetSubmit}
                      className="space-y-4"
                      noValidate
                    >
                      <Input
                        id="reset-email"
                        label="E-posta Adresi"
                        type="email"
                        autoComplete="email"
                        leftIcon={Mail}
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="ad@ornek.com"
                      />

                      <Button
                        type="submit"
                        variant="primary"
                        size="lg"
                        fullWidth
                        loading={submitting}
                        disabled={submitting}
                      >
                        {submitting ? 'Bağlantı gönderiliyor...' : 'Sıfırlama Bağlantısı Gönder'}
                      </Button>
                    </motion.form>
                  )}
                </AnimatePresence>
              </Card>
            </div>
          </div>
        </section>

        {/* Bölüm 1: Platform Mimarisi (Asimetrik Bento Grid) */}
        <section id="ozellikler" className="border-b border-[var(--orb-divider)] bg-[var(--orb-bg-dock)]/40">
          <div className="max-w-[1200px] mx-auto px-5 sm:px-8 py-14 lg:py-20 space-y-10">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-medium text-[var(--orb-accent-text)]">
                Platform Mimarisi
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--orb-text-primary)] text-balance font-display">
                Sadece sohbet değil, düzenli çalışan bir topluluk alanı.
              </h2>
              <p className="text-sm sm:text-base text-[var(--orb-text-muted)] leading-relaxed">
                Sesli görüşmeler, konu bazlı kanallar ve rol tabanlı erişim kuralları tek bir çalışma
                alanında birleşir.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              {/* 01. Ses Odaları (2 sütun) */}
              <div
                id="ses-odalari"
                className="lg:col-span-2 rounded-[var(--orb-radius-xl)] border border-[var(--orb-border-subtle)] bg-[var(--orb-bg-surface)] p-6 sm:p-8 flex flex-col justify-between gap-6"
              >
                <div className="space-y-3 max-w-xl">
                  <p className="text-xs font-mono text-[var(--orb-text-muted)]">01. Ses Odaları</p>
                  <h3 className="text-xl font-bold text-[var(--orb-text-primary)]">
                    Gürültüden arındırılmış, kontrolü sende ses kanalları
                  </h3>
                  <p className="text-sm text-[var(--orb-text-muted)] leading-relaxed">
                    Otomatik ses eşiği veya manuel hassasiyet ayarı, yankı engelleme ve tek tıkla
                    susturma/sağırlaştırma denetimleriyle kalabalık odalarda bile net iletişim kur.
                  </p>
                </div>

                <div className="pt-4 border-t border-[var(--orb-divider)] grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                  <div>
                    <p className="font-semibold text-[var(--orb-text-primary)]">Giriş &amp; Çıkış Seçimi</p>
                    <p className="text-[var(--orb-text-muted)] mt-0.5">
                      Mikrofon ve kulaklık aygıtını oturum içinden değiştir.
                    </p>
                  </div>
                  <div>
                    <p className="font-semibold text-[var(--orb-text-primary)]">Canlı Konuşmacı Takibi</p>
                    <p className="text-[var(--orb-text-muted)] mt-0.5">
                      Odaya katılan üyeler ve mikrofon durumları anlık güncellenir.
                    </p>
                  </div>
                  <div>
                    <p className="font-semibold text-[var(--orb-text-primary)]">Sabit Alt Kontrol</p>
                    <p className="text-[var(--orb-text-muted)] mt-0.5">
                      Kanal değiştirirken ses bağlantın kesilmeden devam eder.
                    </p>
                  </div>
                </div>
              </div>

              {/* 02. Kanallar (1 sütun) */}
              <div
                id="kanallar"
                className="rounded-[var(--orb-radius-xl)] border border-[var(--orb-border-subtle)] bg-[var(--orb-bg-surface)] p-6 sm:p-8 flex flex-col justify-between gap-6"
              >
                <div className="space-y-3">
                  <p className="text-xs font-mono text-[var(--orb-text-muted)]">02. Kanallar ve Alt Konular</p>
                  <h3 className="text-xl font-bold text-[var(--orb-text-primary)]">
                    Her sohbete uygun kanal türü
                  </h3>
                  <p className="text-sm text-[var(--orb-text-muted)] leading-relaxed">
                    Metin, duyuru, kurallar, forum ve medya kanallarını kategoriler altında grupla.
                    Alt konular, mesaj sabitleme, yavaş mod ve yer imleriyle konuşmalar dağılmasın.
                  </p>
                </div>

                <div className="pt-4 border-t border-[var(--orb-divider)] text-xs text-[var(--orb-text-muted)] space-y-1.5">
                  <p className="font-medium text-[var(--orb-text-primary)]">
                    Emoji tepkileri, GIF arama ve sesli mesaj
                  </p>
                  <p>235+ emojili hızlı seçici, kısa kodlar ve sunucuya özel emoji yükleme.</p>
                </div>
              </div>

              {/* 03. Rol & İzin Yönetimi (1 sütun) */}
              <div
                id="guvenlik"
                className="rounded-[var(--orb-radius-xl)] border border-[var(--orb-border-subtle)] bg-[var(--orb-bg-surface)] p-6 sm:p-8 flex flex-col justify-between gap-6"
              >
                <div className="space-y-3">
                  <p className="text-xs font-mono text-[var(--orb-text-muted)]">03. Güvenlik ve Roller</p>
                  <h3 className="text-xl font-bold text-[var(--orb-text-primary)]">
                    İzole veri ve ayrıntılı yetkiler
                  </h3>
                  <p className="text-sm text-[var(--orb-text-muted)] leading-relaxed">
                    E-posta doğrulamalı hesap yapısı, sunucu davet kodu denetimi ve kategori veya
                    kanal düzeyinde rol izin geçersiz kılmaları.
                  </p>
                </div>

                <div className="pt-4 border-t border-[var(--orb-divider)] text-xs text-[var(--orb-text-muted)]">
                  Güvenlik kurallarıyla korunan doğrudan mesajlar ve topluluk şikayet akışı.
                </div>
              </div>

              {/* 04. Sunucu ve Profil Kimliği (2 sütun) */}
              <div className="lg:col-span-2 rounded-[var(--orb-radius-xl)] border border-[var(--orb-border-subtle)] bg-[var(--orb-bg-surface)] overflow-hidden grid sm:grid-cols-12 items-stretch">
                <div className="sm:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-6">
                  <div className="space-y-3">
                    <p className="text-xs font-mono text-[var(--orb-text-muted)]">
                      04. Marka ve Profil Özelleştirme
                    </p>
                    <h3 className="text-xl font-bold text-[var(--orb-text-primary)]">
                      Sunucunu ve profilini kendi tarzına göre kur
                    </h3>
                    <p className="text-sm text-[var(--orb-text-muted)] leading-relaxed">
                      Her sunucu için özel logo, afiş görseli ve doğrulama düzeyi belirle. Kendi
                      profilinde farklı sunuculara özel takma ad, avatar çerçevesi ve Koyu, Gece
                      veya Açık tema tercihlerini kullan.
                    </p>
                  </div>

                  <div className="flex items-center gap-3 pt-4 border-t border-[var(--orb-divider)]">
                    <OrbitAvatar
                      avatarId="eclipse"
                      displayName="Deniz"
                      size="sm"
                      frame="orbit_pulse"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[var(--orb-text-primary)] truncate">
                        Sunucuya özel profil kartları
                      </p>
                      <p className="text-[11px] text-[var(--orb-text-muted)] truncate">
                        Profil fotoğrafı, banner ve görünüm mağazası desteği
                      </p>
                    </div>
                  </div>
                </div>

                <div className="sm:col-span-5 relative min-h-[200px] border-t sm:border-t-0 sm:border-l border-[var(--orb-divider)] bg-[var(--orb-bg-dock)]">
                  <img
                    src={authBackdropImg}
                    alt="Orbit topluluk alanı görseli"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
                  <div className="absolute bottom-4 left-4 right-4 flex items-center gap-2.5 text-white">
                    <img
                      src={ORBIT_LOGO_SRC}
                      alt="Orbit"
                      referrerPolicy="no-referrer"
                      className="w-8 h-8 rounded-[8px] object-cover border border-white/25 shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">Orbit Topluluk Alanı</p>
                      <p className="text-[11px] text-white/80 truncate">Web · Masaüstü · Mobil</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Bölüm 2: Kapanış Çağrısı */}
        <section className="bg-[var(--orb-bg-primary)]">
          <div className="max-w-[1200px] mx-auto px-5 sm:px-8 py-12 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div className="flex items-center gap-4">
              <img
                src={ORBIT_LOGO_SRC}
                alt="Orbit"
                referrerPolicy="no-referrer"
                className="w-12 h-12 rounded-[var(--orb-radius-lg)] object-cover border border-[var(--orb-border-subtle)] shrink-0"
              />
              <div className="space-y-1">
                <h2 className="text-lg sm:text-xl font-bold text-[var(--orb-text-primary)] font-display">
                  Topluluğunu birkaç dakikada başlat
                </h2>
                <p className="text-xs sm:text-sm text-[var(--orb-text-muted)]">
                  Ücretsiz hesap aç, sunucunu kur veya mevcut bir davet koduyla ekibine katıl.
                </p>
              </div>
            </div>

            <Button
              type="button"
              variant="primary"
              size="lg"
              rightIcon={ArrowUpRight}
              onClick={() => focusAuthCard('register')}
              className="whitespace-nowrap shrink-0"
            >
              Ücretsiz Hesap Oluştur
            </Button>
          </div>
        </section>
      </main>

      {/* Alt Bilgi (Footer) */}
      <footer className="border-t border-[var(--orb-divider)] bg-[var(--orb-bg-dock)]/60">
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[var(--orb-text-muted)]">
          <div className="flex items-center gap-2.5">
            <span>© {CURRENT_YEAR} Orbit</span>
            <span aria-hidden="true">·</span>
            <span>orbitsohbet.com</span>
          </div>

          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => setLegalModal('terms')}
              className="hover:text-[var(--orb-text-primary)] hover:underline underline-offset-4 transition-colors cursor-pointer whitespace-nowrap"
            >
              Hizmet Koşulları
            </button>
            <button
              type="button"
              onClick={() => setLegalModal('privacy')}
              className="hover:text-[var(--orb-text-primary)] hover:underline underline-offset-4 transition-colors cursor-pointer whitespace-nowrap"
            >
              Gizlilik Politikası
            </button>
          </div>
        </div>
      </footer>

      <LegalModal mode={legalModal} onClose={() => setLegalModal(null)} />
    </div>
  );
}
