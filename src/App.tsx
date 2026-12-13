import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SettingsProvider, useOrbitSettings } from './context/SettingsContext';
import { AuthScreen } from './components/AuthScreen';
import { EmailVerificationScreen } from './components/EmailVerificationScreen';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OnboardingScreen } from './components/OnboardingScreen';
import { OpeningSplash } from './components/OpeningSplash';
import { OrbitLegalPage } from './components/OrbitLegalPage';
import { OrbitWordmark } from './components/OrbitBrand';
import { OrbitNotFoundPage, OrbitMaintenanceScreen } from './components/OrbitStateViews';
import { OrbitAccountGateScreen } from './components/OrbitAccountGateScreen';
import { OrbitWorkspace } from './components/OrbitWorkspace';
import { DesignSystemCatalog } from './design-system/DesignSystemCatalog';
import { Icon } from './design-system/components/Icon';
import { ToastProvider } from './design-system/components/Overlays';
import { isSanctionCurrentlyActive } from './lib/orbitAdminTypes';
import { orbitClientConfig } from './lib/orbitConfig';
import { ORBIT_PRIVACY_PATH, ORBIT_TERMS_PATH } from './lib/orbitLegalContent';
import { applyOrbitPageMeta } from './lib/orbitSeo';

type OrbitRouteKind = 'app' | 'design-system' | 'privacy' | 'terms' | 'not-found';

const MAINTENANCE_MODE = orbitClientConfig.maintenanceMode;

function resolveRouteKind(): OrbitRouteKind {
  if (typeof window === 'undefined') return 'app';
  const normalized = window.location.pathname.replace(/\/+$/, '') || '/';
  if (normalized === '/' || normalized === '/index.html') return 'app';
  if (normalized === '/design-system') return 'design-system';
  if (normalized === ORBIT_PRIVACY_PATH) return 'privacy';
  if (normalized === ORBIT_TERMS_PATH) return 'terms';
  return 'not-found';
}

function OrbitRouter() {
  const {
    user,
    profile,
    authReady,
    profileLoading,
    systemSettings,
    adminSession,
    accountStatus,
    isAccountDeleted,
    refreshAuthUser,
    refreshAdminSession,
    logout,
  } = useAuth();
  const { settings } = useOrbitSettings();
  const [routeKind, setRouteKind] = useState<OrbitRouteKind>(() => resolveRouteKind());
  const [splashDone, setSplashDone] = useState(() => resolveRouteKind() !== 'app' || MAINTENANCE_MODE);
  const [maintenanceOwnerLoginOpen, setMaintenanceOwnerLoginOpen] = useState(false);

  useEffect(() => {
    const onPopState = () => {
      const next = resolveRouteKind();
      setRouteKind(next);
      if (next !== 'app') setSplashDone(true);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (!systemSettings.maintenanceMode || adminSession.authorized) {
      setMaintenanceOwnerLoginOpen(false);
    }
  }, [systemSettings.maintenanceMode, adminSession.authorized]);

  const isAppReady = authReady && (!user || (!profileLoading && adminSession.checked));
  const sanctionEval = isSanctionCurrentlyActive(accountStatus);
  const isAccountBlockedByGate = Boolean(
    user &&
      adminSession.role !== 'owner' &&
      (isAccountDeleted ||
        accountStatus?.status === 'deleted' ||
        accountStatus?.status === 'deleting' ||
        (sanctionEval.active &&
          (sanctionEval.effectiveStatus === 'suspended' ||
            sanctionEval.effectiveStatus === 'banned')))
  );
  const isRuntimeMaintenanceGate = Boolean(
    isAppReady && !MAINTENANCE_MODE && systemSettings.maintenanceMode && !adminSession.authorized
  );

  const viewKey = !user
    ? 'auth'
    : isAccountBlockedByGate
      ? 'account_gate'
      : !user.emailVerified
        ? 'verify'
        : !profile
          ? 'onboarding'
          : 'workspace';

  useEffect(() => {
    if (MAINTENANCE_MODE || isRuntimeMaintenanceGate) {
      applyOrbitPageMeta({
        title: 'Planlı Bakım | Orbit',
        description:
          'Orbit şu anda kısa süreli bir güncelleme ve bakım çalışmasından geçiyor. Kısa süre içinde tekrar yayında olacağız.',
        robots: 'noindex, nofollow',
        canonicalPath: null,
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

    if (routeKind === 'privacy' || routeKind === 'terms') {
      const isPrivacy = routeKind === 'privacy';
      applyOrbitPageMeta({
        title: isPrivacy ? 'Gizlilik Politikası | Orbit' : 'Hizmet Şartları | Orbit',
        description: isPrivacy
          ? 'Orbit Sohbet gizlilik politikası.'
          : 'Orbit Sohbet hizmet şartları.',
        robots: 'index, follow',
        canonicalPath: isPrivacy ? ORBIT_PRIVACY_PATH : ORBIT_TERMS_PATH,
      });
      return;
    }

    if (!isAppReady) return;

    if (viewKey === 'account_gate') {
      applyOrbitPageMeta({
        title: 'Hesap Erişimi Kısıtlı | Orbit',
        description: 'Hesabınızın güncel yaptırım veya yaşam döngüsü durumu.',
        robots: 'noindex, nofollow',
        canonicalPath: null,
      });
    } else if (viewKey === 'verify') {
      applyOrbitPageMeta({
        title: 'E-posta Doğrulama | Orbit',
        description: 'Orbit hesabını güvenle etkinleştirmek için e-posta doğrulama adımını tamamla.',
        robots: 'noindex, nofollow',
        canonicalPath: null,
      });
    } else if (viewKey === 'onboarding') {
      applyOrbitPageMeta({
        title: 'Profil Kurulumu | Orbit',
        description: 'Orbit profilini, kullanıcı adını ve topluluk tercihlerini tamamla.',
        robots: 'noindex, nofollow',
        canonicalPath: null,
      });
    }
  }, [routeKind, isAppReady, isRuntimeMaintenanceGate, viewKey]);

  if (MAINTENANCE_MODE) {
    return <OrbitMaintenanceScreen onRetry={() => window.location.reload()} />;
  }

  if (routeKind === 'design-system') {
    return (
      <DesignSystemCatalog
        onBack={() => {
          window.history.pushState({}, '', '/');
          setRouteKind('app');
        }}
      />
    );
  }

  if (routeKind === 'privacy' || routeKind === 'terms') {
    return (
      <OrbitLegalPage
        key={routeKind}
        docType={routeKind}
        onNavigatePath={(path) => {
          window.history.pushState({}, '', path);
          const next = resolveRouteKind();
          setRouteKind(next);
          if (next !== 'app') setSplashDone(true);
          window.scrollTo(0, 0);
        }}
      />
    );
  }

  if (routeKind === 'not-found') {
    return (
      <OrbitNotFoundPage
        onGoHome={() => {
          window.history.pushState({}, '', '/');
          setRouteKind('app');
        }}
        onGoBack={() => {
          if (window.history.length > 1) {
            window.history.back();
          } else {
            window.history.pushState({}, '', '/');
            setRouteKind('app');
          }
        }}
      />
    );
  }

  if (isRuntimeMaintenanceGate) {
    if (!user && maintenanceOwnerLoginOpen) {
      return (
        <AuthScreen
          maintenanceBypassNotice="Bakım modu aktif. Yalnızca yetkili Platform Sahibi veya moderatör girişi yönetim paneline erişebilir."
          onBackToMaintenance={() => setMaintenanceOwnerLoginOpen(false)}
        />
      );
    }
    return (
      <OrbitMaintenanceScreen
        message={systemSettings.maintenanceMessage}
        onRetry={() => {
          void refreshAdminSession();
          window.location.reload();
        }}
        onOwnerLogin={!user ? () => setMaintenanceOwnerLoginOpen(true) : undefined}
        signedInEmail={user?.email}
        onLogout={user ? () => logout() : undefined}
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
            {viewKey === 'auth' && <AuthScreen />}
            {viewKey === 'account_gate' && user && (
              <OrbitAccountGateScreen
                uid={user.uid}
                email={user.email || ''}
                username={profile?.username || ''}
                displayName={profile?.displayName || user.displayName || ''}
                accountStatus={accountStatus}
                isAccountDeleted={isAccountDeleted}
                allowAppeals={systemSettings.allowAppealsOnSanctions}
                onRefreshStatus={async () => {
                  await refreshAuthUser();
                  await refreshAdminSession();
                }}
                onLogout={logout}
              />
            )}
            {viewKey === 'verify' && <EmailVerificationScreen />}
            {viewKey === 'onboarding' && <OnboardingScreen />}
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
