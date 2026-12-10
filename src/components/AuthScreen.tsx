import React, { useEffect, useMemo, useState } from 'react';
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
  AtSign,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  Hash,
  Headphones,
  Lock,
  Mail,
  MessageSquare,
  Mic,
  ShieldCheck,
  User,
  Volume2,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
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
import { LegalModal } from './LegalModal';
import {
  GoogleGIcon,
  OrbitalGeometryRings,
  OrbitAvatar,
  OrbitBetaEmblem,
  OrbitNameplateBackdrop,
  OrbitWordmark,
} from './OrbitBrand';
import { OrbitFoxMascot } from './OrbitFoxMascot';

type AuthMode = 'login' | 'register' | 'reset';
type ShowcaseTab = 'voice' | 'chat' | 'profile';

const CURRENT_YEAR = new Date().getFullYear();
const EASE_OUT = [0.16, 1, 0.3, 1] as const;

const SHOWCASE_TABS: Array<{ id: ShowcaseTab; label: string; icon: typeof Volume2 }> = [
  { id: 'voice', label: 'Ses Odaları', icon: Volume2 },
  { id: 'chat', label: 'Anlık Kanallar', icon: MessageSquare },
  { id: 'profile', label: 'Özel Kimlik', icon: ShieldCheck },
];

function AuthShowcasePanel() {
  const [activeTab, setActiveTab] = useState<ShowcaseTab>('voice');
  const [autoCycle, setAutoCycle] = useState(true);
  const shouldReduceMotion = useReducedMotion();

  useEffect(() => {
    if (!autoCycle || shouldReduceMotion) return;
    const timer = window.setInterval(() => {
      setActiveTab((prev) =>
        prev === 'voice' ? 'chat' : prev === 'chat' ? 'profile' : 'voice'
      );
    }, 5200);
    return () => window.clearInterval(timer);
  }, [autoCycle, shouldReduceMotion]);

  const handleSelectTab = (tab: ShowcaseTab) => {
    setAutoCycle(false);
    setActiveTab(tab);
  };

  return (
    <div className="rounded-[var(--orb-radius-2xl)] border border-[var(--orb-border-subtle)] bg-[var(--orb-bg-surface)]/80 backdrop-blur-md shadow-[var(--orb-shadow-4)] overflow-hidden">
      <div className="px-4 py-3 border-b border-[var(--orb-divider)] bg-[var(--orb-bg-dock)]/80 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <OrbitFoxMascot
            pose={
              activeTab === 'voice' ? 'happy' : activeTab === 'chat' ? 'curious' : 'orbit'
            }
            size="xs"
          />
          <span className="text-xs font-semibold text-[var(--orb-text-primary)] truncate">
            Orbit Resmi Topluluğu
          </span>
          <span className="text-xs text-[var(--orb-text-muted)]" aria-hidden="true">
            ·
          </span>
          <span className="text-xs text-[var(--orb-accent-text)] whitespace-nowrap">
            Canlı Önizleme
          </span>
        </div>

        <div
          role="tablist"
          aria-label="Orbit özellik önizlemesi"
          className="inline-flex items-center gap-1 p-0.5 rounded-[var(--orb-radius-md)] bg-[var(--orb-bg-primary)]/80 border border-[var(--orb-border-subtle)]"
        >
          {SHOWCASE_TABS.map((tab) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => handleSelectTab(tab.id)}
                className={`relative px-2.5 py-1 rounded-[var(--orb-radius-sm)] text-[11px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  selected
                    ? 'text-[var(--orb-text-primary)]'
                    : 'text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)]'
                }`}
              >
                {selected && (
                  <motion.span
                    layoutId="auth-showcase-tab"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-[var(--orb-radius-sm)] bg-[var(--orb-bg-elevated)] border border-[var(--orb-border-subtle)] shadow-[var(--orb-shadow-1)]"
                  />
                )}
                <Icon icon={tab.icon} size="xs" className="relative z-10" />
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="p-4 min-h-[212px] flex flex-col justify-between">
        <AnimatePresence mode="wait">
          {activeTab === 'voice' && (
            <motion.div
              key="showcase-voice"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22, ease: EASE_OUT }}
              className="space-y-3"
            >
              <div className="flex items-center justify-between text-xs text-[var(--orb-text-muted)]">
                <span className="inline-flex items-center gap-1.5 font-medium text-[var(--orb-text-primary)]">
                  <Icon icon={Volume2} size="xs" tone="accent" />
                  <span>Sesli Sohbet · Genel Oda</span>
                </span>
                <span className="font-mono text-[11px]">Krisp Aktif</span>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                {[
                  {
                    name: 'Deniz',
                    role: 'Konuşuyor',
                    src: ORBIT_AVATAR_ASSETS.eclipse.src,
                    speaking: true,
                  },
                  {
                    name: 'Selin',
                    role: 'Dinliyor',
                    src: ORBIT_AVATAR_ASSETS.horizon.src,
                    speaking: false,
                  },
                  {
                    name: 'Kaan',
                    role: 'Yayında',
                    src: ORBIT_AVATAR_ASSETS.acoustics.src,
                    speaking: false,
                  },
                ].map((member, idx) => (
                  <motion.div
                    key={member.name}
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.22, delay: idx * 0.05, ease: EASE_OUT }}
                    className={`rounded-[var(--orb-radius-lg)] p-3 border text-center space-y-2 ${
                      member.speaking
                        ? 'bg-[var(--orb-accent-soft)]/55 border-[var(--orb-accent)]/50'
                        : 'bg-[var(--orb-bg-dock)] border-[var(--orb-border-subtle)]'
                    }`}
                  >
                    <div className="relative mx-auto w-11 h-11 flex items-center justify-center">
                      {member.speaking && !shouldReduceMotion && (
                        <motion.span
                          aria-hidden="true"
                          animate={{ scale: [1, 1.18, 1], opacity: [0.65, 0.2, 0.65] }}
                          transition={{ duration: 2.1, repeat: Infinity, ease: 'easeInOut' }}
                          className="absolute inset-0 rounded-full ring-2 ring-[var(--orb-success-text)]"
                        />
                      )}
                      <img
                        src={member.src}
                        alt={member.name}
                        referrerPolicy="no-referrer"
                        className="w-10 h-10 rounded-full object-cover border border-[var(--orb-border-subtle)]"
                      />
                    </div>
                    <div className="space-y-0.5">
                      <p className="text-xs font-semibold text-[var(--orb-text-primary)] truncate">
                        {member.name}
                      </p>
                      <p className="text-[11px] text-[var(--orb-text-muted)]">{member.role}</p>
                    </div>
                  </motion.div>
                ))}
              </div>

              <div className="flex items-center justify-between pt-1 text-xs text-[var(--orb-text-muted)]">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 px-2 py-1 rounded-[var(--orb-radius-md)] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)]">
                    <Icon icon={Mic} size="xs" tone="success" />
                    <span>Mikrofon Açık</span>
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-1 rounded-[var(--orb-radius-md)] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)]">
                    <Icon icon={Headphones} size="xs" tone="muted" />
                    <span>Ses Net</span>
                  </span>
                </div>
                <span className="text-[11px]">Gerçek zamanlı ses odası</span>
              </div>
            </motion.div>
          )}

          {activeTab === 'chat' && (
            <motion.div
              key="showcase-chat"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22, ease: EASE_OUT }}
              className="space-y-2.5"
            >
              <div className="flex items-center justify-between text-xs text-[var(--orb-text-muted)]">
                <span className="inline-flex items-center gap-1.5 font-medium text-[var(--orb-text-primary)]">
                  <Icon icon={Hash} size="xs" tone="accent" />
                  <span>genel-sohbet</span>
                </span>
                <span className="text-[11px]">Alt Konular · Tepkiler</span>
              </div>

              {[
                {
                  name: 'Selin Aksoy',
                  time: '14:22',
                  text: 'Akşam 21:00 tasarım oturumunda yeni kanal izinlerini inceliyoruz.',
                  src: ORBIT_AVATAR_ASSETS.horizon.src,
                  reactions: ['🪐 4', '⚡ 2'],
                },
                {
                  name: 'Deniz Yılmaz',
                  time: '14:24',
                  text: 'Harika, sesli odaya ekran paylaşımını açıp örnek sunucuyu göstereceğim.',
                  src: ORBIT_AVATAR_ASSETS.eclipse.src,
                  reactions: ['✨ 3'],
                },
              ].map((msg, idx) => (
                <motion.div
                  key={msg.name}
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.2, delay: idx * 0.08, ease: EASE_OUT }}
                  className="rounded-[var(--orb-radius-lg)] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] p-2.5 flex items-start gap-2.5"
                >
                  <img
                    src={msg.src}
                    alt={msg.name}
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded-full object-cover shrink-0"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-baseline gap-2">
                      <span className="text-xs font-semibold text-[var(--orb-text-primary)]">
                        {msg.name}
                      </span>
                      <span className="text-[11px] font-mono text-[var(--orb-text-subtle)] tabular-nums">
                        {msg.time}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--orb-text-muted)] leading-relaxed">
                      {msg.text}
                    </p>
                    <div className="flex items-center gap-1.5 pt-0.5">
                      {msg.reactions.map((rx) => (
                        <span
                          key={rx}
                          className="px-1.5 py-0.5 rounded-[var(--orb-radius-sm)] bg-[var(--orb-bg-primary)] border border-[var(--orb-border-subtle)] text-[11px] text-[var(--orb-text-primary)] tabular-nums"
                        >
                          {rx}
                        </span>
                      ))}
                    </div>
                  </div>
                </motion.div>
              ))}
            </motion.div>
          )}

          {activeTab === 'profile' && (
            <motion.div
              key="showcase-profile"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22, ease: EASE_OUT }}
              className="rounded-[var(--orb-radius-xl)] border border-[var(--orb-border-subtle)] bg-[var(--orb-bg-dock)] overflow-hidden"
            >
              <div className="relative h-14 bg-gradient-to-r from-indigo-700 via-violet-700 to-slate-900 overflow-hidden">
                <OrbitNameplateBackdrop styleId="starlight_black" />
              </div>
              <div className="px-4 pb-4 -mt-6 relative z-10 space-y-2.5">
                <div className="flex items-end justify-between gap-3">
                  <div className="p-1 rounded-full bg-[var(--orb-bg-dock)]">
                    <OrbitAvatar
                      avatarId="eclipse"
                      displayName="Deniz Yılmaz"
                      size="md"
                      frame="orbit_pulse"
                      decoration="planet_ring"
                    />
                  </div>
                  <OrbitBetaEmblem cohort="founding_beta" />
                </div>
                <div>
                  <p className="text-sm font-bold text-[var(--orb-text-primary)]">Deniz Yılmaz</p>
                  <p className="text-xs font-mono text-[var(--orb-text-muted)]">@deniz_yilmaz</p>
                </div>
                <p className="text-xs text-[var(--orb-text-muted)] leading-relaxed">
                  Benzersiz @kullanıcı_adın, özel afişlerin ve gizlilik kontrollü profil kartın tüm
                  sunucularda yanında.
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

export function AuthScreen() {
  const { savePendingDraft, authRedirectError, clearAuthRedirectError, setVerificationNotice } =
    useAuth();
  const shouldReduceMotion = useReducedMotion();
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
          "Orbit topluluk ve iletişim platformunun kullanım şartları ve hizmet koşulları.",
        robots: 'index, follow',
        canonicalPath: '/',
      });
      return;
    }
    if (legalModal === 'privacy') {
      applyOrbitPageMeta({
        title: 'Gizlilik Politikası | Orbit',
        description:
          "Orbit kullanıcı verilerinin korunması, işlenmesi ve gizlilik politikası ilkeleri.",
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
    <div className="min-h-screen bg-[var(--orb-bg-primary)] text-[var(--orb-text-primary)] grid lg:grid-cols-12 items-stretch relative overflow-x-hidden">
      {/* Sol Mimari & Animasyonlu Tanıtım Sütunu */}
      <aside className="hidden lg:flex lg:col-span-6 xl:col-span-7 relative overflow-hidden border-r border-[var(--orb-divider)]">
        <motion.img
          src="/src/assets/images/orbit_auth_backdrop_1796247501798.jpg"
          alt="Orbit gözlemevi çalışma alanı"
          referrerPolicy="no-referrer"
          initial={shouldReduceMotion ? undefined : { scale: 1.06, opacity: 0.7 }}
          animate={shouldReduceMotion ? undefined : { scale: 1.01, opacity: 0.85 }}
          transition={{ duration: 1.2, ease: EASE_OUT }}
          className="absolute inset-0 w-full h-full object-cover"
        />

        <div
          className="absolute inset-0 bg-gradient-to-t from-[var(--orb-bg-primary)] via-[var(--orb-bg-primary)]/75 to-[var(--orb-bg-primary)]/40"
          aria-hidden="true"
        />
        <div
          className="absolute inset-0 bg-[radial-gradient(circle_at_24%_22%,var(--orb-accent-soft)_0%,transparent_54%)]"
          aria-hidden="true"
        />

        <OrbitalGeometryRings className="absolute -top-28 -right-28 w-[560px] h-[560px] opacity-65" />

        {!shouldReduceMotion && (
          <motion.div
            aria-hidden="true"
            animate={{ rotate: -360 }}
            transition={{ duration: 95, repeat: Infinity, ease: 'linear' }}
            className="pointer-events-none absolute -bottom-36 -left-24 w-[420px] h-[420px] opacity-25"
          >
            <svg viewBox="0 0 400 400" fill="none" className="w-full h-full">
              <circle
                cx="200"
                cy="200"
                r="170"
                stroke="var(--orb-accent-text)"
                strokeWidth="1"
                strokeDasharray="6 10"
              />
              <circle cx="200" cy="30" r="4" fill="var(--orb-accent-text)" />
            </svg>
          </motion.div>
        )}

        <div className="relative z-10 flex flex-col justify-between w-full p-10 xl:p-14 gap-8">
          <motion.div
            initial={shouldReduceMotion ? undefined : { opacity: 0, y: -10 }}
            animate={shouldReduceMotion ? undefined : { opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: EASE_OUT }}
            className="flex items-center justify-between gap-4"
          >
            <OrbitWordmark />
            <span className="text-xs font-medium text-[var(--orb-text-muted)]">
              Sesli Odalar · Kanallar · Topluluklar
            </span>
          </motion.div>

          <div className="max-w-xl space-y-6 my-auto">
            <motion.div
              initial={shouldReduceMotion ? undefined : { opacity: 0, y: 14 }}
              animate={shouldReduceMotion ? undefined : { opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.06, ease: EASE_OUT }}
              className="space-y-3"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--orb-accent-text)]">
                <span>Orbit Topluluk Platformu</span>
                <span aria-hidden="true">·</span>
                <span>Gerçek Zamanlı İletişim</span>
              </div>
              <h2 className="text-4xl xl:text-[44px] font-bold tracking-tight text-[var(--orb-text-primary)] leading-[1.1] text-balance">
                Toplulukların yeni yörüngesi.
              </h2>
              <p className="text-sm xl:text-base text-[var(--orb-text-muted)] leading-relaxed max-w-lg">
                Sesli odalar, anlık kanallar ve rol tabanlı sunucu yönetimiyle hızlı, güvenli ve
                düzenli bir sohbet deneyimi.
              </p>
            </motion.div>

            <motion.div
              initial={shouldReduceMotion ? undefined : { opacity: 0, y: 18 }}
              animate={shouldReduceMotion ? undefined : { opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.14, ease: EASE_OUT }}
            >
              <AuthShowcasePanel />
            </motion.div>
          </div>

          <motion.div
            initial={shouldReduceMotion ? undefined : { opacity: 0, y: 10 }}
            animate={shouldReduceMotion ? undefined : { opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.22, ease: EASE_OUT }}
            className="pt-5 border-t border-[var(--orb-divider)] grid grid-cols-3 gap-6 max-w-xl"
          >
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[var(--orb-text-primary)]">Hızlı Kurulum</p>
              <p className="text-xs text-[var(--orb-text-muted)] leading-relaxed">
                Google veya e-posta ile saniyeler içinde katıl
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[var(--orb-text-primary)]">Benzersiz @Kimlik</p>
              <p className="text-xs text-[var(--orb-text-muted)] leading-relaxed">
                Görünen adın ve @kullanıcı_adınla öne çık
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[var(--orb-text-primary)]">Güvenli Mimari</p>
              <p className="text-xs text-[var(--orb-text-muted)] leading-relaxed">
                İzole hesap verileri ve rol tabanlı erişim
              </p>
            </div>
          </motion.div>
        </div>
      </aside>

      {/* Sağ Kimlik Doğrulama Sütunu */}
      <main className="lg:col-span-6 xl:col-span-5 flex flex-col justify-between p-5 sm:p-8 lg:p-10 xl:p-12 relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 right-0 w-[380px] h-[380px] bg-[radial-gradient(circle,var(--orb-accent-soft)_0%,transparent_70%)] opacity-70"
        />
        <OrbitalGeometryRings className="lg:hidden absolute -top-24 -right-24 w-72 h-72 opacity-35" />

        <motion.div
          initial={shouldReduceMotion ? undefined : { opacity: 0, y: -8 }}
          animate={shouldReduceMotion ? undefined : { opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: EASE_OUT }}
          className="flex items-center justify-between lg:hidden pb-4 relative z-10"
        >
          <OrbitWordmark size="sm" />
          <div className="inline-flex items-center gap-2">
            <OrbitFoxMascot pose="blink" size="xs" />
            <span className="text-xs font-medium text-[var(--orb-accent-text)]">
              Topluluk Platformu
            </span>
          </div>
        </motion.div>

        <motion.div
          initial={shouldReduceMotion ? undefined : { opacity: 0, y: 16, scale: 0.99 }}
          animate={shouldReduceMotion ? undefined : { opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.36, ease: EASE_OUT }}
          className="w-full max-w-[444px] mx-auto my-auto relative z-10"
        >
          <Card
            elevation={4}
            padding="lg"
            surface="surface"
            className="sm:p-8 space-y-5 backdrop-blur-sm"
          >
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
                    <h1 className="text-2xl font-bold tracking-tight text-[var(--orb-text-primary)]">
                      {mode === 'login' ? 'Tekrar hoş geldin' : 'Orbit hesabı oluştur'}
                    </h1>
                    <p className="text-sm text-[var(--orb-text-muted)]">
                      {mode === 'login'
                        ? 'Orbit hesabına giriş yap ve topluluklarına devam et.'
                        : 'Bilgilerini düzenli şekilde girerek hemen aramıza katıl.'}
                    </p>
                  </motion.div>
                </AnimatePresence>

                <motion.div whileHover={shouldReduceMotion ? undefined : { y: -1 }} whileTap={{ scale: 0.99 }}>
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
                </motion.div>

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
                        className={`relative min-h-[40px] sm:min-h-[36px] px-3 py-1.5 rounded-[var(--orb-radius-md)] text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                          selected
                            ? 'text-[var(--orb-text-primary)]'
                            : 'text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)]'
                        }`}
                      >
                        {selected && (
                          <motion.span
                            layoutId="auth-mode-pill"
                            transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                            className="absolute inset-0 rounded-[var(--orb-radius-md)] bg-[var(--orb-bg-elevated)] border border-[var(--orb-border-subtle)] shadow-[var(--orb-shadow-1)]"
                          />
                        )}
                        <span className="relative z-10">{item.label}</span>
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
                  <h1 className="text-2xl font-bold tracking-tight text-[var(--orb-text-primary)]">
                    Şifreni sıfırla
                  </h1>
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

                  <motion.div whileTap={{ scale: 0.99 }}>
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
                  </motion.div>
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

                  <motion.div whileTap={{ scale: 0.99 }} className="pt-0.5">
                    <Button
                      type="submit"
                      variant="primary"
                      size="lg"
                      fullWidth
                      loading={submitting}
                      disabled={submitting || googleLoading}
                    >
                      {submitting ? 'Hesap oluşturuluyor...' : 'Kayıt Ol ve Devam Et'}
                    </Button>
                  </motion.div>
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
        </motion.div>

        <footer className="pt-5 text-center text-xs text-[var(--orb-text-muted)] flex items-center justify-center gap-3 relative z-10">
          <span>© {CURRENT_YEAR} Orbit</span>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => setLegalModal('terms')}
            className="hover:text-[var(--orb-text-primary)] transition-colors cursor-pointer"
          >
            Hizmet Koşulları
          </button>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => setLegalModal('privacy')}
            className="hover:text-[var(--orb-text-primary)] transition-colors cursor-pointer"
          >
            Gizlilik Politikası
          </button>
        </footer>
      </main>

      <LegalModal mode={legalModal} onClose={() => setLegalModal(null)} />
    </div>
  );
}
