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
  Lock,
  Mail,
  User,
} from 'lucide-react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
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
import { ORBIT_PRIVACY_PATH, ORBIT_TERMS_PATH } from '../lib/orbitLegalContent';
import authLoungeBackdropImg from '../assets/images/auth_lounge_backdrop_1796933244319.jpg';
import { LegalModal } from './LegalModal';
import { GoogleGIcon, OrbitWordmark } from './OrbitBrand';

type AuthMode = 'login' | 'register' | 'reset';

const CURRENT_YEAR = new Date().getFullYear();
const EASE_OUT = [0.16, 1, 0.3, 1] as const;

interface AuthScreenProps {
  onNavigatePath?: (path: string) => void;
}

export function AuthScreen({ onNavigatePath }: AuthScreenProps = {}) {
  const { savePendingDraft, authRedirectError, clearAuthRedirectError, setVerificationNotice } =
    useAuth();

  const handleLegalPageNavigation =
    (path: string) => (event: React.MouseEvent<HTMLAnchorElement>) => {
      if (
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      event.preventDefault();
      if (onNavigatePath) {
        onNavigatePath(path);
      } else if (typeof window !== 'undefined') {
        window.history.pushState({}, '', path);
        window.dispatchEvent(new PopStateEvent('popstate'));
      }
    };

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
        title: 'Hizmet Şartları | Orbit Sohbet',
        description:
          'Orbit Sohbet topluluk ve iletişim platformunun kullanım şartları ve hizmet koşulları.',
        robots: 'index, follow',
        canonicalPath: '/',
      });
      return;
    }
    if (legalModal === 'privacy') {
      applyOrbitPageMeta({
        title: 'Gizlilik Politikası | Orbit Sohbet',
        description:
          'Orbit Sohbet kullanıcı verilerinin korunması, işlenmesi ve gizlilik politikası ilkeleri.',
        robots: 'index, follow',
        canonicalPath: '/',
      });
      return;
    }
    if (mode === 'register') {
      applyOrbitPageMeta({
        title: 'Hesap Oluştur | Orbit',
        description:
          'Orbit hesabı oluştur, profil fotoğrafını yükle, topluluklara katıl ve sohbete başla.',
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
        'Devam etmek için Orbit Sohbet Hizmet Şartları’nı ve Gizlilik Politikası’nı okuyup kabul etmelisiniz.'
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
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-screen overflow-x-hidden bg-[var(--orb-bg-primary)] text-[var(--orb-text-primary)] flex flex-col items-center justify-center px-4 py-8 sm:p-6">
        {/* Uyumlu Atmosferik Arka Plan Katmanı */}
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
          <img
            src={authLoungeBackdropImg}
            alt=""
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-center opacity-50 scale-[1.02]"
          />
          <div className="absolute inset-0 bg-[linear-gradient(180deg,color-mix(in_srgb,var(--orb-bg-primary)_68%,transparent)_0%,color-mix(in_srgb,var(--orb-bg-primary)_52%,transparent)_45%,var(--orb-bg-primary)_100%)]" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_75%_65%_at_50%_45%,transparent_15%,color-mix(in_srgb,var(--orb-bg-primary)_86%,transparent)_82%)]" />
          <div className="absolute inset-x-0 top-0 h-[360px] bg-[radial-gradient(ellipse_60%_50%_at_50%_0%,var(--orb-accent-soft)_0%,transparent_75%)] opacity-60" />
        </div>

        <main className="relative z-10 w-full max-w-[456px] mx-auto space-y-5">
          <Card
            elevation={3}
            padding="lg"
            surface="surface"
            className="p-5 sm:p-8 space-y-5 bg-[var(--orb-bg-surface)]/92 backdrop-blur-xl border border-[var(--orb-border-subtle)] shadow-[var(--orb-shadow-4)]"
          >
            <div className="flex justify-center pb-1">
              <OrbitWordmark />
            </div>

            {mode !== 'reset' ? (
              <>
                <AnimatePresence mode="wait">
                  <motion.div
                    key={`heading-${mode}`}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.16, ease: EASE_OUT }}
                    className="space-y-1 text-center"
                  >
                    <h1 className="font-display text-2xl font-bold tracking-tight text-center text-[var(--orb-text-primary)] leading-snug">
                      {mode === 'login' ? 'Hesabına giriş yap' : 'Orbit Sohbet’e Kayıt Ol'}
                    </h1>
                    <p className="text-sm text-[var(--orb-text-muted)] leading-relaxed max-w-[34ch] mx-auto text-center text-balance">
                      {mode === 'login'
                        ? 'Sohbetlerine kaldığın yerden devam et.'
                        : 'Topluluklara katılmak için hesabını oluştur.'}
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
                        className={`min-h-[44px] sm:min-h-[38px] px-3 py-1.5 rounded-[var(--orb-radius-md)] text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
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
                  <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--orb-text-primary)]">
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
                        </ol>
                      ) : (
                        <ol className="list-decimal list-inside space-y-0.5 opacity-90">
                          <li>Firebase Console → Authentication → Sign-in method bölümünü açın.</li>
                          <li>Add new provider → Email/Password seçeneğini etkinleştirin ve kaydedin.</li>
                        </ol>
                      )}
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
                    placeholder="Deniz Yılmaz"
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

                  <div className="rounded-[var(--orb-radius-lg)] bg-[var(--orb-bg-dock)]/45 border border-[var(--orb-border-subtle)] px-3.5 py-2.5">
                    <Checkbox
                      id="reg-terms-checkbox"
                      checked={acceptedTerms}
                      onCheckedChange={setAcceptedTerms}
                      label={
                        <span className="font-normal text-xs text-[var(--orb-text-muted)] leading-relaxed">
                          Orbit Sohbet{' '}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setLegalModal('terms');
                            }}
                            className="font-semibold text-[var(--orb-accent-text)] hover:underline underline-offset-2 cursor-pointer"
                          >
                            Hizmet Şartları
                          </button>
                          ’nı ve{' '}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setLegalModal('privacy');
                            }}
                            className="font-semibold text-[var(--orb-accent-text)] hover:underline underline-offset-2 cursor-pointer"
                          >
                            Gizlilik Politikası
                          </button>
                          ’nı okudum, kabul ediyorum.
                        </span>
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
                    {submitting ? 'Hesap oluşturuluyor...' : 'Kayıt Ol ve Devam Et'}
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

          <footer className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-[var(--orb-text-muted)]">
            <span>© {CURRENT_YEAR} Orbit Sohbet</span>
            <span aria-hidden="true">·</span>
            <a
              href={ORBIT_TERMS_PATH}
              onClick={handleLegalPageNavigation(ORBIT_TERMS_PATH)}
              className="min-h-[36px] sm:min-h-0 inline-flex items-center hover:text-[var(--orb-text-primary)] hover:underline underline-offset-4 transition-colors"
            >
              Hizmet Şartları
            </a>
            <a
              href={ORBIT_PRIVACY_PATH}
              onClick={handleLegalPageNavigation(ORBIT_PRIVACY_PATH)}
              className="min-h-[36px] sm:min-h-0 inline-flex items-center hover:text-[var(--orb-text-primary)] hover:underline underline-offset-4 transition-colors"
            >
              Gizlilik Politikası
            </a>
          </footer>
        </main>

        <LegalModal
          mode={legalModal}
          onClose={() => setLegalModal(null)}
          onNavigatePath={onNavigatePath}
        />
      </div>
    </MotionConfig>
  );
}
