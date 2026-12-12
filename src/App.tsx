import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Loader2, LogOut, RefreshCw } from 'lucide-react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SettingsProvider, useOrbitSettings } from './context/SettingsContext';
import { AuthScreen } from './components/AuthScreen';
import { EmailVerificationScreen } from './components/EmailVerificationScreen';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OpeningSplash } from './components/OpeningSplash';
import { OrbitWordmark } from './components/OrbitBrand';
import { OrbitLegalPage } from './components/OrbitLegalPage';
import { OrbitNotFoundPage, OrbitMaintenanceScreen } from './components/OrbitStateViews';
import { OrbitWorkspace } from './components/OrbitWorkspace';
import { DesignSystemCatalog } from './design-system/DesignSystemCatalog';
import { Button, Card } from './design-system';
import { Icon } from './design-system/components/Icon';
import { ToastProvider } from './design-system/components/Overlays';
import { checkUsernameAvailable, createOrbitAccountRecords } from './lib/orbitFirestore';
import { ORBIT_PRIVACY_PATH, ORBIT_TERMS_PATH } from './lib/orbitLegalContent';
import {
  applyOrbitPageMeta,
  ORBIT_PRIVACY_DESCRIPTION,
  ORBIT_PRIVACY_TITLE,
  ORBIT_TERMS_DESCRIPTION,
  ORBIT_TERMS_TITLE,
} from './lib/orbitSeo';
import { normalizeUsernameInput, validateUsername } from './lib/orbitValidation';

type OrbitRouteKind = 'app' | 'design-system' | 'privacy' | 'terms' | 'not-found';

const MAINTENANCE_MODE = import.meta.env.VITE_ORBIT_MAINTENANCE === 'true';

function resolveRouteKind(): OrbitRouteKind {
  if (typeof window === 'undefined') return 'app';
  const normalized = window.location.pathname.replace(/\/+$/, '') || '/';
  if (normalized === '/' || normalized === '/index.html') return 'app';
  if (normalized === '/design-system') return 'design-system';
  if (normalized === ORBIT_PRIVACY_PATH) return 'privacy';
  if (normalized === ORBIT_TERMS_PATH) return 'terms';
  return 'not-found';
}

function resolveSafeAvatarUrl(candidate?: string | null): string {
  const clean = (candidate || '').trim();
  if (!clean || clean.length > 180000) return '';
  if (clean.startsWith('data:image/') || clean.startsWith('https://')) {
    return clean;
  }
  return '';
}

function buildBaseUsername(rawSource: string, uid: string): string {
  const normalized = normalizeUsernameInput(rawSource);
  if (normalized.length >= 3) {
    return normalized.slice(0, 18);
  }
  const uidSuffix = uid.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 6) || '101';
  return `${normalized || 'orbit'}_${uidSuffix}`.slice(0, 24);
}

function AutoProvisionProfileView() {
  const { user, pendingDraft, refreshProfile, logout } = useAuth();
  const { effectiveTheme, settings } = useOrbitSettings();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const runningUidRef = useRef<string | null>(null);

  const runProvision = useCallback(async () => {
    if (!user || !user.emailVerified) return;
    if (runningUidRef.current === `${user.uid}:${attempt}`) return;
    runningUidRef.current = `${user.uid}:${attempt}`;
    setErrorMsg(null);

    try {
      await user.getIdToken(true).catch(() => undefined);

      const existing = await refreshProfile();
      if (existing) return;

      const email = (user.email || pendingDraft?.email || '').trim();
      if (!email) {
        setErrorMsg('Hesap e-posta bilgisi alınamadı. Lütfen tekrar giriş yapın.');
        return;
      }

      const preferredUsername =
        pendingDraft?.username && !validateUsername(pendingDraft.username)
          ? pendingDraft.username
          : buildBaseUsername(
              pendingDraft?.displayName || user.displayName || email.split('@')[0] || 'orbit',
              user.uid
            );

      const pickAvailableUsername = async (excludeCurrent = false): Promise<string> => {
        if (!excludeCurrent) {
          const isPreferredFree = await checkUsernameAvailable(preferredUsername).catch(() => false);
          if (isPreferredFree) return preferredUsername;
        }
        const stem = preferredUsername.slice(0, 17);
        for (let i = 0; i < 5; i += 1) {
          const suffix = Math.floor(100 + Math.random() * 8900);
          const candidate = `${stem}_${suffix}`;
          const free = await checkUsernameAvailable(candidate).catch(() => false);
          if (free) return candidate;
        }
        const uidTail = user.uid.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 6) || 'orbit';
        return `${stem.slice(0, 16)}_${uidTail}`;
      };

      let resolvedUsername = await pickAvailableUsername(false);

      const rawDisplay = (
        pendingDraft?.displayName ||
        user.displayName ||
        resolvedUsername
      )
        .trim()
        .slice(0, 32);
      const displayName = rawDisplay.length >= 2 ? rawDisplay : 'Orbit Üyesi';

      const customAvatarUrl =
        resolveSafeAvatarUrl(pendingDraft?.customAvatarUrl) ||
        resolveSafeAvatarUrl(user.photoURL);

      const isGoogle =
        pendingDraft?.authProvider === 'google' ||
        user.providerData.some((p) => p.providerId === 'google.com');

      const birthDate =
        pendingDraft?.birthDate && /^\d{4}-\d{2}-\d{2}$/.test(pendingDraft.birthDate)
          ? pendingDraft.birthDate
          : '2000-01-01';

      let provisioned = false;
      for (let usernameRetry = 0; usernameRetry < 2 && !provisioned; usernameRetry += 1) {
        try {
          await createOrbitAccountRecords({
            uid: user.uid,
            email,
            username: resolvedUsername,
            displayName,
            birthDate,
            avatarId: pendingDraft?.avatarId || 'eclipse',
            customAvatarUrl,
            customBannerUrl: resolveSafeAvatarUrl(pendingDraft?.customBannerUrl),
            bannerStyle: pendingDraft?.bannerStyle || 'nebula',
            themeMode: effectiveTheme,
            bio: (pendingDraft?.bio || '').trim().slice(0, 160),
            betaCohort: pendingDraft?.betaCohort || 'open_beta',
            inviteCode: pendingDraft?.inviteCode || '',
            authProvider: isGoogle ? 'google' : 'password',
          });
          provisioned = true;
        } catch (createErr) {
          if (
            createErr instanceof Error &&
            createErr.message === 'USERNAME_TAKEN' &&
            usernameRetry === 0
          ) {
            resolvedUsername = await pickAvailableUsername(true);
            continue;
          }
          throw createErr;
        }
      }

      await refreshProfile();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setErrorMsg(
        msg.includes('permission') || msg.includes('PERMISSION_DENIED')
          ? 'Hesap kaydı güvenlik kuralları nedeniyle tamamlanamadı. Çıkış yapıp tekrar giriş yapmayı deneyin.'
          : 'Hesabınız hazırlanırken beklenmeyen bir sorun oluştu. Lütfen tekrar deneyin.'
      );
    }
  }, [user, pendingDraft, effectiveTheme, attempt, refreshProfile]);

  useEffect(() => {
    void runProvision();
  }, [runProvision]);

  return (
    <div className="min-h-screen orbit-bg flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-[420px] space-y-5">
        <div className="flex justify-center">
          <OrbitWordmark iconVariant={settings.appIcon} />
        </div>

        <Card
          elevation={2}
          padding="lg"
          surface="surface"
          className="p-6 text-center space-y-4 bg-[var(--orb-bg-surface)] border border-[var(--orb-border-subtle)] shadow-[var(--orb-shadow-3)]"
        >
          {errorMsg ? (
            <>
              <div className="w-11 h-11 mx-auto rounded-full bg-[var(--orb-danger-soft)] flex items-center justify-center">
                <Icon icon={AlertCircle} size="md" tone="danger" />
              </div>
              <div className="space-y-1.5">
                <h1 className="font-display text-lg font-bold text-[var(--orb-text-primary)]">
                  Hesap hazırlanamadı
                </h1>
                <p className="text-xs sm:text-sm text-[var(--orb-text-muted)] leading-relaxed">
                  {errorMsg}
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  fullWidth
                  leftIcon={RefreshCw}
                  onClick={() => setAttempt((n) => n + 1)}
                >
                  Tekrar Dene
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  fullWidth
                  leftIcon={LogOut}
                  onClick={() => void logout()}
                >
                  Çıkış Yap
                </Button>
              </div>
            </>
          ) : (
            <div className="py-4 space-y-3">
              <div className="flex justify-center">
                <Icon icon={Loader2} size="lg" tone="accent" spin />
              </div>
              <div className="space-y-1">
                <h1 className="font-display text-lg font-bold text-[var(--orb-text-primary)]">
                  Hesabın hazırlanıyor...
                </h1>
                <p className="text-xs sm:text-sm text-[var(--orb-text-muted)]">
                  Profilin oluşturuluyor ve sohbete yönlendiriliyorsun.
                </p>
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

function OrbitRouter() {
  const { user, profile, authReady, profileLoading } = useAuth();
  const { settings } = useOrbitSettings();
  const [routeKind, setRouteKind] = useState<OrbitRouteKind>(() => resolveRouteKind());
  const [splashDone, setSplashDone] = useState(() => resolveRouteKind() !== 'app' || MAINTENANCE_MODE);

  useEffect(() => {
    const onPopState = () => {
      const next = resolveRouteKind();
      setRouteKind(next);
      if (next !== 'app') setSplashDone(true);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigateToPath = useCallback((path: string) => {
    const target = path || '/';
    window.history.pushState({}, '', target);
    const next = resolveRouteKind();
    setRouteKind(next);
    if (next !== 'app') setSplashDone(true);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const isAppReady = authReady && (!user || !profileLoading);

  const viewKey = !user
    ? 'auth'
    : !user.emailVerified
      ? 'verify'
      : !profile
        ? 'provisioning'
        : 'workspace';

  useEffect(() => {
    if (MAINTENANCE_MODE) {
      applyOrbitPageMeta({
        title: 'Planlı Bakım | Orbit',
        description:
          'Orbit şu anda kısa süreli bir güncelleme ve bakım çalışmasından geçiyor. Kısa süre içinde tekrar yayında olacağız.',
        robots: 'noindex, nofollow',
        canonicalPath: null,
      });
      return;
    }

    if (routeKind === 'privacy') {
      applyOrbitPageMeta({
        title: ORBIT_PRIVACY_TITLE,
        description: ORBIT_PRIVACY_DESCRIPTION,
        robots: 'index, follow',
        canonicalPath: ORBIT_PRIVACY_PATH,
      });
      return;
    }

    if (routeKind === 'terms') {
      applyOrbitPageMeta({
        title: ORBIT_TERMS_TITLE,
        description: ORBIT_TERMS_DESCRIPTION,
        robots: 'index, follow',
        canonicalPath: ORBIT_TERMS_PATH,
      });
      return;
    }

    if (routeKind === 'design-system') {
      applyOrbitPageMeta({
        title: 'Tasarım Sistemi | Orbit',
        description: 'Orbit arayüz tasarım tokenları, tipografi ve bileşen kataloğu.',
        robots: 'noindex, nofollow',
        canonicalPath: null,
      });
      return;
    }

    if (routeKind === 'not-found') {
      applyOrbitPageMeta({
        title: 'Sayfa Bulunamadı (404) | Orbit',
        description: 'Aradığın sayfa Orbit üzerinde bulunamadı veya taşınmış olabilir.',
        robots: 'noindex, nofollow',
        canonicalPath: null,
      });
      return;
    }

    if (!isAppReady) return;

    if (viewKey === 'verify') {
      applyOrbitPageMeta({
        title: 'E-posta Doğrulama | Orbit',
        description: 'Orbit hesabını güvenle etkinleştirmek için e-posta doğrulama adımını tamamla.',
        robots: 'noindex, nofollow',
        canonicalPath: null,
      });
    }
  }, [routeKind, isAppReady, viewKey]);

  if (MAINTENANCE_MODE) {
    return <OrbitMaintenanceScreen onRetry={() => window.location.reload()} />;
  }

  if (routeKind === 'privacy') {
    return <OrbitLegalPage docType="privacy" onNavigatePath={navigateToPath} />;
  }

  if (routeKind === 'terms') {
    return <OrbitLegalPage docType="terms" onNavigatePath={navigateToPath} />;
  }

  if (routeKind === 'design-system') {
    return (
      <DesignSystemCatalog
        onBack={() => navigateToPath('/')}
      />
    );
  }

  if (routeKind === 'not-found') {
    return (
      <OrbitNotFoundPage
        onGoHome={() => navigateToPath('/')}
        onGoBack={() => {
          if (window.history.length > 1) {
            window.history.back();
          } else {
            navigateToPath('/');
          }
        }}
        onNavigatePath={navigateToPath}
      />
    );
  }

  return (
    <>
      {!splashDone && (
        <OpeningSplash
          iconVariant={settings.appIcon}
          ready={isAppReady}
          onComplete={() => setSplashDone(true)}
        />
      )}

      {!isAppReady ? (
        <div className="min-h-screen orbit-bg flex flex-col items-center justify-center gap-4 p-6">
          <OrbitWordmark iconVariant={settings.appIcon} />
          <div className="inline-flex items-center gap-2 text-xs orbit-muted">
            <Icon icon={Loader2} size="md" tone="accent" spin />
            <span>Oturum bilgileri hazırlanıyor...</span>
          </div>
        </div>
      ) : (
        <AnimatePresence mode="wait">
          <motion.div
            key={viewKey}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          >
            {viewKey === 'auth' && <AuthScreen onNavigatePath={navigateToPath} />}
            {viewKey === 'verify' && <EmailVerificationScreen />}
            {viewKey === 'provisioning' && <AutoProvisionProfileView />}
            {viewKey === 'workspace' && <OrbitWorkspace />}
          </motion.div>
        </AnimatePresence>
      )}
    </>
  );
}

function OrbitMotionRoot() {
  const { settings } = useOrbitSettings();
  return (
    <MotionConfig reducedMotion={settings.accessibility.reducedMotion ? 'always' : 'user'}>
      <OrbitRouter />
    </MotionConfig>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <SettingsProvider>
          <ToastProvider>
            <OrbitMotionRoot />
          </ToastProvider>
        </SettingsProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
