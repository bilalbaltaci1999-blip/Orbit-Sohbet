import React, { useEffect, useMemo, useState } from 'react';
import { updateProfile } from 'firebase/auth';
import { AlertCircle, Check, Loader2, LogOut, Ticket, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import {
  Button,
  Card,
  Checkbox,
  Divider,
  Icon,
  Input,
  Select,
  Textarea,
} from '../design-system';
import { checkUsernameAvailable, createOrbitAccountRecords } from '../lib/orbitFirestore';
import { sendSmtpWelcomeEmail } from '../lib/orbitSmtp';
import {
  ORBIT_AVATAR_ASSETS,
  type OrbitAuthProvider,
  type OrbitAvatarId,
} from '../lib/orbitTypes';
import {
  evaluateBetaInviteCode,
  normalizeInviteCodeInput,
  normalizeUsernameInput,
  ORBIT_LIMITS,
  TURKISH_MONTHS,
  validateBirthDate,
  validateDisplayName,
  validateUsername,
} from '../lib/orbitValidation';
import { LegalModal } from './LegalModal';
import {
  OrbitAvatar,
  OrbitBetaEmblem,
  OrbitWordmark,
} from './OrbitBrand';

const CURRENT_YEAR = new Date().getFullYear();
const BIRTH_YEARS = Array.from({ length: 100 }, (_, i) => String(CURRENT_YEAR - 13 - i));
const BIRTH_DAYS = Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, '0'));

type UsernameCheckState = 'idle' | 'checking' | 'available' | 'taken' | 'invalid';

export function OnboardingScreen() {
  const { user, pendingDraft, savePendingDraft, logout, systemSettings } = useAuth();
  const [legalModal, setLegalModal] = useState<'terms' | 'privacy' | null>(null);

  const initialDisplayName =
    pendingDraft?.displayName || user?.displayName || user?.email?.split('@')[0] || '';
  const initialUsername = normalizeUsernameInput(
    pendingDraft?.username || user?.email?.split('@')[0] || ''
  );
  const [birthY, birthM, birthD] = (pendingDraft?.birthDate || '').split('-');

  const [displayName, setDisplayName] = useState(initialDisplayName.slice(0, 32));
  const [username, setUsername] = useState(initialUsername);
  const [avatarId, setAvatarId] = useState<OrbitAvatarId>(pendingDraft?.avatarId || 'eclipse');
  const [bio, setBio] = useState(pendingDraft?.bio || '');
  const [inviteCode, setInviteCode] = useState(pendingDraft?.inviteCode || '');
  const [birthDay, setBirthDay] = useState(birthD || '');
  const [birthMonth, setBirthMonth] = useState(birthM || '');
  const [birthYear, setBirthYear] = useState(birthY || '');
  const [acceptedTerms, setAcceptedTerms] = useState(Boolean(pendingDraft?.acceptedTerms));

  const [usernameStatus, setUsernameStatus] = useState<UsernameCheckState>('idle');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const inviteEval = useMemo(() => evaluateBetaInviteCode(inviteCode), [inviteCode]);

  useEffect(() => {
    const validationErr = validateUsername(username);
    if (!username) {
      setUsernameStatus('idle');
      return;
    }
    if (validationErr) {
      setUsernameStatus('invalid');
      return;
    }

    let cancelled = false;
    setUsernameStatus('checking');
    const timer = window.setTimeout(() => {
      checkUsernameAvailable(username)
        .then((available) => {
          if (!cancelled) {
            setUsernameStatus(available ? 'available' : 'taken');
          }
        })
        .catch(() => {
          if (!cancelled) {
            setUsernameStatus('idle');
          }
        });
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [username]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (systemSettings.registrationsPaused) {
      setErrorMessage(
        systemSettings.registrationsPausedMessage ||
          'Yeni hesap kayıtları sistem yöneticisi tarafından geçici olarak duraklatılmıştır.'
      );
      return;
    }
    if (!user) {
      setErrorMessage('Oturum bilgisi bulunamadı. Lütfen çıkış yapıp tekrar giriş yapın.');
      return;
    }

    setErrorMessage(null);

    const displayErr = validateDisplayName(displayName);
    if (displayErr) {
      setErrorMessage(displayErr);
      return;
    }
    const userErr = validateUsername(username);
    if (userErr) {
      setErrorMessage(userErr);
      return;
    }
    const birthErr = validateBirthDate(birthYear, birthMonth, birthDay);
    if (birthErr) {
      setErrorMessage(birthErr);
      return;
    }
    if (inviteEval.error) {
      setErrorMessage(inviteEval.error);
      return;
    }
    if (bio.trim().length > ORBIT_LIMITS.BIO_MAX) {
      setErrorMessage(`Hakkında metni en fazla ${ORBIT_LIMITS.BIO_MAX} karakter olabilir.`);
      return;
    }
    if (!acceptedTerms) {
      setErrorMessage('Devam etmek için Kullanım Koşulları ve Gizlilik Politikasını onaylayın.');
      return;
    }

    setSubmitting(true);
    try {
      await user.getIdToken(true);
      const tokenResult = await user.getIdTokenResult();
      const tokenEmail =
        typeof tokenResult.claims.email === 'string' ? tokenResult.claims.email.trim() : '';
      const resolvedEmail =
        tokenEmail ||
        user.email?.trim() ||
        user.providerData?.[0]?.email?.trim() ||
        pendingDraft?.email?.trim() ||
        '';

      if (!resolvedEmail) {
        setErrorMessage('Hesap e-posta bilgisi alınamadı. Lütfen çıkış yapıp tekrar giriş yapın.');
        setSubmitting(false);
        return;
      }

      if (tokenResult.claims.email_verified === false) {
        setErrorMessage(
          'E-posta doğrulama bilginiz henüz oturum jetonuna yansımadı. Sayfayı yenileyip tekrar deneyin.'
        );
        setSubmitting(false);
        return;
      }

      const available = await checkUsernameAvailable(username);
      if (!available) {
        setUsernameStatus('taken');
        setErrorMessage('Bu kullanıcı adı az önce başka biri tarafından alındı. Başka bir ad deneyin.');
        setSubmitting(false);
        return;
      }

      const hasGoogleProvider = user.providerData.some((p) => p.providerId === 'google.com');
      const authProvider: OrbitAuthProvider = hasGoogleProvider
        ? 'google'
        : pendingDraft?.authProvider || 'password';

      const cleanDisplay = displayName.trim();
      await createOrbitAccountRecords({
        uid: user.uid,
        email: resolvedEmail,
        username,
        displayName: cleanDisplay,
        birthDate: `${birthYear}-${birthMonth}-${birthDay}`,
        avatarId,
        bio: bio.trim(),
        betaCohort: inviteEval.cohort,
        inviteCode: inviteEval.normalized,
        authProvider,
      });

      if (user.displayName !== cleanDisplay) {
        await updateProfile(user, { displayName: cleanDisplay }).catch(() => {
          // Non-fatal profile sync error
        });
      }
      void sendSmtpWelcomeEmail(user, {
        displayName: cleanDisplay,
        username,
      });
      savePendingDraft(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('permission-denied') || msg.includes('PERMISSION_DENIED')) {
        setErrorMessage(
          'Profil kaydı güvenlik kuralları tarafından reddedildi. E-posta doğrulamanızı ve giriş bilgilerinizi yenileyip tekrar deneyin.'
        );
      } else {
        setErrorMessage('Profiliniz kaydedilirken bir sorun oluştu. Lütfen tekrar deneyin.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--orb-bg-primary)] text-[var(--orb-text-primary)] flex flex-col justify-between p-6 sm:p-10 relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top_right,var(--orb-accent-soft)_0%,transparent_55%)] opacity-60"
      />

      <header className="max-w-5xl w-full mx-auto flex items-center justify-between gap-4 relative z-10">
        <OrbitWordmark />
        <div className="flex items-center gap-4">
          <span className="hidden sm:inline text-xs text-[var(--orb-text-muted)] truncate max-w-[220px]">
            {user?.email}
          </span>
          <Button variant="secondary" size="sm" leftIcon={LogOut} onClick={() => void logout()}>
            Çıkış Yap
          </Button>
        </div>
      </header>

      <main className="max-w-2xl w-full mx-auto my-8 relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        >
          <Card elevation={3} padding="lg" surface="surface" className="sm:p-10 space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
              <div className="space-y-1.5">
                <OrbitBetaEmblem cohort={inviteEval.cohort} />
                <h1 className="text-2xl font-bold tracking-tight text-[var(--orb-text-primary)]">
                  Orbit Beta profilini tamamla
                </h1>
                <p className="text-sm text-[var(--orb-text-muted)]">
                  Sunucularda ve sesli odalarda görünecek kalıcı kimliğini seç.
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0 p-2.5 rounded-[var(--orb-radius-lg)] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)]">
                <OrbitAvatar avatarId={avatarId} displayName={displayName || 'Orbit'} size="md" />
                <div className="min-w-0 pr-1">
                  <p className="text-sm font-semibold text-[var(--orb-text-primary)] truncate max-w-[140px]">
                    {displayName.trim() || 'Görünen Ad'}
                  </p>
                  <p className="text-xs font-mono text-[var(--orb-text-muted)] truncate max-w-[140px]">
                    @{username || 'kullanici'}
                  </p>
                </div>
              </div>
            </div>

            <Divider />

            <AnimatePresence>
              {errorMessage && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16 }}
                  role="alert"
                  className="rounded-[var(--orb-radius-lg)] border border-[var(--orb-border-subtle)] bg-[var(--orb-danger-soft)] p-3.5 text-sm text-[var(--orb-danger-text)] flex items-start gap-2.5"
                >
                  <Icon icon={AlertCircle} size="sm" tone="danger" className="shrink-0 mt-0.5" />
                  <p className="leading-relaxed">{errorMessage}</p>
                </motion.div>
              )}
            </AnimatePresence>

            {systemSettings.registrationsPaused && (
              <div
                role="alert"
                className="rounded-[var(--orb-radius-lg)] border border-[var(--orb-warning)]/45 bg-[var(--orb-warning-soft)] p-3.5 text-xs text-[var(--orb-warning-text)] leading-relaxed"
              >
                {systemSettings.registrationsPausedMessage ||
                  'Yeni hesap kayıtları sistem yöneticisi tarafından geçici olarak duraklatılmıştır.'}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-6" noValidate>
              <div className="space-y-2.5">
                <span className="block text-sm font-medium text-[var(--orb-text-primary)]">
                  Avatar Seçimi
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {(['eclipse', 'horizon', 'acoustics'] as const).map((presetKey) => {
                    const item = ORBIT_AVATAR_ASSETS[presetKey];
                    const selected = avatarId === presetKey;
                    return (
                      <motion.button
                        key={presetKey}
                        type="button"
                        whileTap={{ scale: 0.97 }}
                        whileHover={{ y: -1 }}
                        transition={{ duration: 0.14 }}
                        onClick={() => setAvatarId(presetKey)}
                        className={`min-h-[48px] p-3 rounded-[var(--orb-radius-lg)] border text-left flex items-center gap-3 transition-colors cursor-pointer ${
                          selected
                            ? 'border-[var(--orb-accent)] bg-[var(--orb-accent-soft)]'
                            : 'border-[var(--orb-border-subtle)] bg-[var(--orb-bg-dock)] hover:bg-[var(--orb-bg-hover)]'
                        }`}
                      >
                        <OrbitAvatar avatarId={presetKey} displayName={item.label} size="sm" />
                        <span className="text-xs font-medium text-[var(--orb-text-primary)] whitespace-nowrap">
                          {item.label}
                        </span>
                      </motion.button>
                    );
                  })}
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    whileHover={{ y: -1 }}
                    transition={{ duration: 0.14 }}
                    onClick={() => setAvatarId('monogram')}
                    className={`min-h-[48px] p-3 rounded-[var(--orb-radius-lg)] border text-left flex items-center gap-3 transition-colors cursor-pointer ${
                      avatarId === 'monogram'
                        ? 'border-[var(--orb-accent)] bg-[var(--orb-accent-soft)]'
                        : 'border-[var(--orb-border-subtle)] bg-[var(--orb-bg-dock)] hover:bg-[var(--orb-bg-hover)]'
                    }`}
                  >
                    <OrbitAvatar avatarId="monogram" displayName={displayName || 'O'} size="sm" />
                    <span className="text-xs font-medium text-[var(--orb-text-primary)] whitespace-nowrap">
                      Baş Harf
                    </span>
                  </motion.button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  id="onb-display"
                  label="Görünen Ad"
                  type="text"
                  maxLength={32}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Deniz Yılmaz"
                />

                <div className="space-y-1.5">
                  <label
                    htmlFor="onb-username"
                    className="block text-xs font-semibold text-[var(--orb-text-muted)]"
                  >
                    Kullanıcı Adı
                  </label>
                  <div className="relative flex items-center">
                    <span
                      className="text-sm font-mono text-[var(--orb-text-muted)] absolute left-3 pointer-events-none"
                      aria-hidden="true"
                    >
                      @
                    </span>
                    <input
                      id="onb-username"
                      type="text"
                      maxLength={24}
                      value={username}
                      onChange={(e) => setUsername(normalizeUsernameInput(e.target.value))}
                      placeholder="deniz_y"
                      className="w-full min-h-[44px] sm:min-h-[40px] pl-8 pr-9 rounded-[var(--orb-radius-md)] bg-[var(--orb-bg-input)] border border-[var(--orb-border-strong)] font-mono text-sm text-[var(--orb-text-primary)] placeholder:text-[var(--orb-text-subtle)] focus:border-[var(--orb-focus-ring)] transition-colors"
                    />
                    <div className="absolute right-3 flex items-center">
                      {usernameStatus === 'checking' && (
                        <Icon icon={Loader2} size="sm" tone="muted" spin />
                      )}
                      {usernameStatus === 'available' && (
                        <Icon icon={Check} size="sm" tone="success" />
                      )}
                      {(usernameStatus === 'taken' || usernameStatus === 'invalid') && (
                        <Icon icon={X} size="sm" tone="danger" />
                      )}
                    </div>
                  </div>
                  <p className="text-xs">
                    {usernameStatus === 'available' && (
                      <span className="text-[var(--orb-success-text)]">
                        Bu kullanıcı adı kullanılabilir.
                      </span>
                    )}
                    {usernameStatus === 'taken' && (
                      <span className="text-[var(--orb-danger-text)]">
                        Bu kullanıcı adı zaten alınmış.
                      </span>
                    )}
                    {usernameStatus === 'invalid' && (
                      <span className="text-[var(--orb-danger-text)]">
                        En az 3 karakter (a-z, 0-9, _) gereklidir.
                      </span>
                    )}
                    {usernameStatus === 'idle' && (
                      <span className="text-[var(--orb-text-muted)]">
                        Küçük harf, rakam ve alt çizgi (_) kullanabilirsiniz.
                      </span>
                    )}
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-[var(--orb-text-muted)]">
                  Doğum Tarihi
                </span>
                <div className="grid grid-cols-3 gap-3">
                  <Select
                    aria-label="Doğum günü"
                    value={birthDay}
                    onChange={(e) => setBirthDay(e.target.value)}
                    options={[
                      { value: '', label: 'Gün' },
                      ...BIRTH_DAYS.map((d) => ({ value: d, label: String(Number(d)) })),
                    ]}
                  />
                  <Select
                    aria-label="Doğum ayı"
                    value={birthMonth}
                    onChange={(e) => setBirthMonth(e.target.value)}
                    options={[
                      { value: '', label: 'Ay' },
                      ...TURKISH_MONTHS.map((m) => ({ value: m.value, label: m.label })),
                    ]}
                  />
                  <Select
                    aria-label="Doğum yılı"
                    value={birthYear}
                    onChange={(e) => setBirthYear(e.target.value)}
                    options={[
                      { value: '', label: 'Yıl' },
                      ...BIRTH_YEARS.map((y) => ({ value: y, label: y })),
                    ]}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="onb-invite"
                    className="block text-xs font-semibold text-[var(--orb-text-muted)]"
                  >
                    Beta Davet Kodu <span className="font-normal">(isteğe bağlı)</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setInviteCode('ORBIT2026')}
                    className="text-xs font-mono text-[var(--orb-warning-text)] hover:underline transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    ORBIT2026 uygula
                  </button>
                </div>
                <Input
                  id="onb-invite"
                  type="text"
                  maxLength={24}
                  leftIcon={Ticket}
                  value={inviteCode}
                  onChange={(e) => setInviteCode(normalizeInviteCodeInput(e.target.value))}
                  placeholder="Kurucu Beta kodu veya boş bırakın"
                  className="font-mono"
                />
                <p className="text-xs">
                  {inviteEval.isRecognized ? (
                    <span className="text-[var(--orb-warning-text)]">
                      Kurucu Beta Üyesi statüsü profilinize tanımlanacak.
                    </span>
                  ) : inviteEval.error ? (
                    <span className="text-[var(--orb-danger-text)]">{inviteEval.error}</span>
                  ) : (
                    <span className="text-[var(--orb-text-muted)]">
                      Kodunuz yoksa boş bırakarak Açık Beta ile devam edebilirsiniz.
                    </span>
                  )}
                </p>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="onb-bio"
                    className="block text-xs font-semibold text-[var(--orb-text-muted)]"
                  >
                    Hakkında <span className="font-normal">(isteğe bağlı)</span>
                  </label>
                  <span className="text-xs text-[var(--orb-text-muted)] tabular-nums">
                    {bio.length}/{ORBIT_LIMITS.BIO_MAX}
                  </span>
                </div>
                <Textarea
                  id="onb-bio"
                  rows={2}
                  maxLength={ORBIT_LIMITS.BIO_MAX}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Oynadığın oyunlar, ilgilendiğin konular veya kısa bir selam..."
                />
              </div>

              <Checkbox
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
                disabled={
                  submitting ||
                  usernameStatus === 'taken' ||
                  usernameStatus === 'checking' ||
                  systemSettings.registrationsPaused
                }
              >
                {systemSettings.registrationsPaused
                  ? 'Yeni Kayıtlar Duraklatıldı'
                  : submitting
                    ? 'Profil kaydediliyor...'
                    : 'Orbit Beta’ya Başla'}
              </Button>
            </form>
          </Card>
        </motion.div>
      </main>

      <div className="h-6" aria-hidden="true" />
      <LegalModal mode={legalModal} onClose={() => setLegalModal(null)} />
    </div>
  );
}
