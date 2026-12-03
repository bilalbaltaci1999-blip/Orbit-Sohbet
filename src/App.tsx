import React, { useState } from 'react';
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';

import {
  ArrowUpCircle,
  Sparkles,
  X,
} from 'lucide-react';

import { AuthProvider, useAuth } from './client/AuthContext.tsx';
import { ErrorBoundary } from './client/ErrorBoundary.tsx';
import { FirebaseProvider } from './client/FirebaseContext.tsx';
import {
  PlatformUpdateProvider,
  usePlatformUpdate,
} from './client/PlatformUpdateContext.tsx';
import { ToastProvider } from './client/ToastContext.tsx';
import { VoiceProvider } from './client/VoiceContext.tsx';

import { AuthScreen } from './components/AuthPages.tsx';
import { FounderPanel } from './components/FounderPanel.tsx';
import { InviteAcceptView } from './components/FriendsAndDiscoverView.tsx';

import {
  OrbitIntroGate,
  OrbitLaunchSplash,
} from './components/OrbitLaunchSplash.tsx';

import { OrbitLogo } from './components/OrbitLogo.tsx';
import { OrbitWorkspace } from './components/OrbitWorkspace.tsx';
import { OfflineIndicator } from './components/PWAInstallBanner.tsx';
import { ReleaseNotesModal } from './components/ReleaseNotesModal.tsx';

/* =========================================================
   ORBIT MOTION SYSTEM
   ========================================================= */

function OrbitMotionStyles() {
  return (
    <style>{`
      @keyframes orbitFadeIn {
        from {
          opacity: 0;
          transform: translateY(12px);
        }
        to {
          opacity: 1;
          transform: translateY(0);
        }
      }

      @keyframes orbitScaleIn {
        from {
          opacity: 0;
          transform: scale(.96) translateY(8px);
        }
        to {
          opacity: 1;
          transform: scale(1) translateY(0);
        }
      }

      @keyframes orbitGlow {
        0%, 100% {
          box-shadow: 0 0 18px rgba(124, 58, 237, .08);
        }
        50% {
          box-shadow: 0 0 30px rgba(124, 58, 237, .20);
        }
      }

      @keyframes orbitShimmer {
        0% {
          background-position: -200% 0;
        }
        100% {
          background-position: 200% 0;
        }
      }

      @keyframes orbitPulse {
        0%, 100% {
          opacity: .65;
          transform: scale(.98);
        }
        50% {
          opacity: 1;
          transform: scale(1);
        }
      }

      .orbit-enter {
        animation: orbitFadeIn .35s cubic-bezier(.2,.8,.2,1) both;
      }

      .orbit-scale-enter {
        animation: orbitScaleIn .3s cubic-bezier(.2,.8,.2,1) both;
      }

      .orbit-glow {
        animation: orbitGlow 4s ease-in-out infinite;
      }

      .orbit-pulse {
        animation: orbitPulse 2.5s ease-in-out infinite;
      }

      .orbit-glass {
        background: rgba(21, 21, 34, .82);
        backdrop-filter: blur(18px);
        -webkit-backdrop-filter: blur(18px);
      }

      .orbit-interactive {
        transition:
          background-color .2s ease,
          border-color .2s ease,
          color .2s ease,
          box-shadow .2s ease,
          transform .2s ease;
      }

      .orbit-interactive:active {
        transform: scale(.98);
      }

      .orbit-focus:focus-visible {
        outline: 2px solid #A78BFA;
        outline-offset: 3px;
      }

      @media (prefers-reduced-motion: reduce) {
        .orbit-enter,
        .orbit-scale-enter,
        .orbit-glow,
        .orbit-pulse {
          animation: none !important;
        }

        .orbit-interactive {
          transition: none !important;
        }
      }
    `}</style>
  );
}

/* =========================================================
   LOADING
   ========================================================= */

function LoadingScreen() {
  return <OrbitLaunchSplash authLoading />;
}

/* =========================================================
   ROUTE PROTECTION
   ========================================================= */

function ProtectedRoute({
  children,
}: {
  children: React.ReactNode;
}) {
  const { profile, loading } = useAuth();

  if (loading) {
    return <LoadingScreen />;
  }

  if (!profile) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}

function FounderRoute({
  children,
}: {
  children: React.ReactNode;
}) {
  const { profile, loading } = useAuth();

  if (loading) {
    return <LoadingScreen />;
  }

  if (!profile) {
    return <Navigate to="/login" replace />;
  }

  if (!profile.isFounder) {
    return <Navigate to="/channels/@me" replace />;
  }

  return <>{children}</>;
}

function PublicOnlyRoute({
  children,
}: {
  children: React.ReactNode;
}) {
  const { profile, loading } = useAuth();

  if (loading) {
    return <LoadingScreen />;
  }

  if (profile) {
    return <Navigate to="/channels/@me" replace />;
  }

  return <>{children}</>;
}

/* =========================================================
   PASSWORD RESET
   ========================================================= */

function ResetPasswordRoute() {
  const [searchParams] = useSearchParams();

  const hasToken = Boolean(
    searchParams.get('token') ||
    searchParams.get('resetToken')
  );

  if (hasToken) {
    return <AuthScreen initialMode="reset" />;
  }

  return (
    <PublicOnlyRoute>
      <AuthScreen initialMode="reset" />
    </PublicOnlyRoute>
  );
}

/* =========================================================
   INVITE SYSTEM
   ========================================================= */

function InviteRouteWrapper() {
  const navigate = useNavigate();

  return (
    <InviteAcceptView
      onJoined={(serverId, defaultChannelId) => {
        navigate(
          defaultChannelId
            ? `/channels/${serverId}/${defaultChannelId}`
            : `/channels/${serverId}`
        );
      }}
    />
  );
}

function ShortInviteRouteWrapper() {
  const { code } = useParams();

  if (!code || !/^[A-Za-z0-9_-]{4,40}$/.test(code)) {
    return <Navigate to="/channels/@me" replace />;
  }

  return <InviteRouteWrapper />;
}

/* =========================================================
   MAINTENANCE SCREEN
   ========================================================= */

function MaintenanceScreen({
  message,
  version,
}: {
  message?: string;
  version?: string;
}) {
  return (
    <main className="min-h-dvh relative overflow-hidden bg-[#090910] text-white flex items-center justify-center p-5">

      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute w-[420px] h-[420px] rounded-full bg-violet-700/10 blur-[120px] -top-40 -left-40" />

        <div className="absolute w-[380px] h-[380px] rounded-full bg-indigo-600/10 blur-[120px] -bottom-40 -right-40" />

        <div className="absolute inset-0 opacity-[0.035] bg-[radial-gradient(#ffffff_1px,transparent_1px)] [background-size:24px_24px]" />
      </div>

      <section className="relative z-10 max-w-md w-full orbit-scale-enter">

        <div className="rounded-[28px] border border-white/[0.09] bg-[#12121D]/90 backdrop-blur-2xl p-7 sm:p-9 shadow-[0_25px_100px_rgba(0,0,0,0.5)] text-center">

          <div className="flex justify-center mb-7">
            <div className="relative">
              <div className="absolute inset-0 rounded-full bg-violet-600/30 blur-2xl orbit-pulse" />
              <div className="relative">
                <OrbitLogo size={68} />
              </div>
            </div>
          </div>

          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-violet-500/20 bg-violet-500/10 text-violet-300 text-[10px] font-bold tracking-[0.18em] uppercase mb-5">
            <span className="w-1.5 h-1.5 rounded-full bg-violet-400 orbit-pulse" />
            ORBIT SYSTEM
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold font-display tracking-tight mb-3">
            Bakım Çalışması
          </h1>

          <p className="text-sm text-slate-400 leading-7">
            {message || 'Orbit şu anda iyileştiriliyor. Daha iyi bir deneyim için kısa süre içerisinde tekrar burada olacağız.'}
          </p>

          <div className="mt-7 rounded-2xl border border-white/[0.06] bg-white/[0.025] p-4">

            <div className="flex items-center justify-center gap-2 text-xs text-slate-400">
              <span className="w-2 h-2 rounded-full bg-emerald-400 orbit-pulse" />
              Sistem geliştirme aşamasında
            </div>

          </div>

          <a
            href="/login"
            className="mt-6 w-full h-12 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold inline-flex items-center justify-center orbit-interactive orbit-focus shadow-lg shadow-violet-900/20"
          >
            Kurucu Girişi
          </a>

          <p className="mt-5 text-[10px] font-mono tracking-wider text-slate-600">
            ORBIT · VERSION {version || 'UNKNOWN'}
          </p>

        </div>

      </section>
    </main>
  );
}

/* =========================================================
   ANNOUNCEMENT
   ========================================================= */

function AnnouncementBanner({
  announcement,
  onDismiss,
}: {
  announcement: {
    id: string;
    title: string;
    body: string;
    severity: string;
  };
  onDismiss: () => void;
}) {
  const severityStyles: Record<string, string> = {
    critical:
      'bg-rose-950/90 border-rose-500/30 text-rose-100',

    warning:
      'bg-amber-950/90 border-amber-500/30 text-amber-100',

    success:
      'bg-emerald-950/90 border-emerald-500/30 text-emerald-100',

    info:
      'bg-[#19192A] border-violet-500/30 text-slate-100',
  };

  const style =
    severityStyles[announcement.severity] ||
    severityStyles.info;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`relative z-40 px-4 py-3 border-b orbit-enter ${style}`}
    >
      <div className="max-w-screen-2xl mx-auto flex items-center justify-between gap-3">

        <div className="min-w-0 flex items-center gap-3">

          <div className="hidden sm:flex w-8 h-8 shrink-0 rounded-xl bg-white/[0.07] items-center justify-center">
            <Sparkles className="w-4 h-4" />
          </div>

          <p className="text-xs leading-relaxed min-w-0">
            <strong className="font-bold mr-1.5">
              {announcement.title}:
            </strong>

            <span className="opacity-90">
              {announcement.body}
            </span>
          </p>

        </div>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Duyuruyu kapat"
          className="w-8 h-8 shrink-0 rounded-lg flex items-center justify-center hover:bg-white/10 orbit-interactive orbit-focus"
        >
          <X className="w-4 h-4" />
        </button>

      </div>
    </div>
  );
}

/* =========================================================
   UPDATE NOTIFICATION
   ========================================================= */

function UpdateNotification({
  updatePending,
  hasUnseenRelease,
  bannerDismissed,
  updating,
  latestRelease,
  serverVersion,
  onDismiss,
  onApply,
  onOpenReleaseNotes,
}: {
  updatePending: boolean;
  hasUnseenRelease: boolean;
  bannerDismissed: boolean;
  updating: boolean;
  latestRelease: any;
  serverVersion: string;
  onDismiss: () => void;
  onApply: () => void;
  onOpenReleaseNotes: () => void;
}) {
  const shouldShow =
    (updatePending || hasUnseenRelease) &&
    !bannerDismissed;

  if (!shouldShow) {
    return null;
  }

  const highlights = (
    latestRelease?.highlights || []
  ).slice(0, 3);

  return (
    <aside
      aria-label="Yeni güncelleme ve özellikler"
      role="region"
      className="fixed bottom-4 right-4 left-4 sm:left-auto z-[60] sm:w-[410px] rounded-[22px] border border-violet-500/20 bg-white dark:bg-[#151522] text-slate-900 dark:text-white p-4 shadow-[0_20px_80px_rgba(0,0,0,0.35)] orbit-scale-enter orbit-glow"
    >

      <div className="flex items-start justify-between gap-3">

        <div className="min-w-0 flex-1">

          <div className="flex items-center gap-2 mb-2">

            <div className="w-7 h-7 rounded-lg bg-violet-500/10 flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-violet-500" />
            </div>

            <span className="text-[10px] font-bold uppercase tracking-wider text-violet-600 dark:text-violet-300">
              {updatePending
                ? 'Yeni güncelleme'
                : 'Sürüm yenilikleri'}
            </span>

            <span className="text-slate-300 dark:text-slate-600">
              ·
            </span>

            <span className="text-[10px] font-mono text-slate-400">
              v{serverVersion}
            </span>

          </div>

          <h3 className="text-sm font-bold font-display leading-snug">
            {latestRelease?.title ||
              'ORBIT için yeni sürüm hazır'}
          </h3>

        </div>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Güncelleme bildirimini kapat"
          className="w-8 h-8 rounded-lg hover:bg-slate-100 dark:hover:bg-white/[0.06] flex items-center justify-center text-slate-400 hover:text-slate-900 dark:hover:text-white orbit-interactive orbit-focus"
        >
          <X className="w-4 h-4" />
        </button>

      </div>

      {highlights.length > 0 ? (
        <ul className="mt-4 py-3 space-y-2 border-y border-slate-200 dark:border-white/[0.07]">

          {highlights.map((item: any, index: number) => (
            <li
              key={`${item.title}-${index}`}
              className="flex items-start gap-2 text-xs leading-relaxed"
            >

              <span className="w-1.5 h-1.5 mt-1.5 rounded-full bg-violet-500 shrink-0" />

              <span className="min-w-0">
                <strong className="font-semibold">
                  {item.title}
                </strong>

                {item.description && (
                  <span className="text-slate-500 dark:text-slate-400">
                    {' — '}
                    {item.description}
                  </span>
                )}
              </span>

            </li>
          ))}

        </ul>
      ) : latestRelease?.summary ? (
        <p className="mt-3 py-3 border-y border-slate-200 dark:border-white/[0.07] text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          {latestRelease.summary}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-2 mt-4">

        <button
          type="button"
          disabled={updating}
          onClick={onApply}
          className="flex-1 min-w-[135px] h-10 px-3 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold flex items-center justify-center gap-2 shadow-lg shadow-violet-900/20 orbit-interactive orbit-focus"
        >

          <ArrowUpCircle className="w-4 h-4" />

          {updating
            ? 'Güncelleniyor...'
            : updatePending
            ? 'Şimdi Güncelle'
            : 'Güncellemeyi Uygula'}

        </button>

        <button
          type="button"
          onClick={onOpenReleaseNotes}
          className="flex-1 min-w-[135px] h-10 px-3 rounded-xl border border-slate-200 dark:border-white/[0.08] hover:bg-slate-100 dark:hover:bg-white/[0.05] text-xs font-semibold orbit-interactive orbit-focus"
        >
          Tüm Yenilikleri Gör
        </button>

        <button
          type="button"
          onClick={onDismiss}
          className="h-10 px-3 rounded-xl text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white orbit-interactive orbit-focus"
        >
          Sonra
        </button>

      </div>

    </aside>
  );
}

/* =========================================================
   PLATFORM SHELL
   ========================================================= */

function PlatformShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const { profile } = useAuth();

  const {
    platformStatus,
    latestRelease,
    serverVersion,
    updatePending,
    hasUnseenRelease,
    bannerDismissed,
    updating,
    applyUpdate,
    dismissBanner,
    setReleaseModalOpen,
  } = usePlatformUpdate();

  const location = useLocation();

  const [dismissedIds, setDismissedIds] = useState<
    Record<string, boolean>
  >({});

  const isLoginPath =
    location.pathname === '/login' ||
    location.pathname === '/reset-password';

  const isMaintenance =
    Boolean(platformStatus?.maintenanceMode) &&
    !profile?.isFounder &&
    !isLoginPath;

  const activeAnnouncement = (
    platformStatus?.announcements || []
  ).find((announcement) => !dismissedIds[announcement.id]);

  if (isMaintenance) {
    return (
      <MaintenanceScreen
        message={platformStatus?.maintenanceMessage}
        version={platformStatus?.appVersion}
      />
    );
  }

  return (
    <div className="relative min-h-dvh">

      <OfflineIndicator />

      <UpdateNotification
        updatePending={updatePending}
        hasUnseenRelease={hasUnseenRelease}
        bannerDismissed={bannerDismissed}
        updating={updating}
        latestRelease={latestRelease}
        serverVersion={serverVersion}
        onDismiss={dismissBanner}
        onApply={() => {
          void applyUpdate();
        }}
        onOpenReleaseNotes={() => {
          dismissBanner();
          setReleaseModalOpen(true);
        }}
      />

      {activeAnnouncement && (
        <AnnouncementBanner
          announcement={activeAnnouncement}
          onDismiss={() => {
            setDismissedIds((previous) => ({
              ...previous,
              [activeAnnouncement.id]: true,
            }));
          }}
        />
      )}

      {children}

      <ReleaseNotesModal />

    </div>
  );
}

/* =========================================================
   APPLICATION ROUTES
   ========================================================= */

function AppRoutes() {
  const { loading } = useAuth();

  return (
    <OrbitIntroGate authLoading={loading}>

      <PlatformShell>

        <Routes>

          {/* AUTHENTICATION */}

          <Route
            path="/login"
            element={
              <PublicOnlyRoute>
                <AuthScreen initialMode="login" />
              </PublicOnlyRoute>
            }
          />

          <Route
            path="/register"
            element={
              <PublicOnlyRoute>
                <AuthScreen initialMode="register" />
              </PublicOnlyRoute>
            }
          />

          <Route
            path="/reset-password"
            element={<ResetPasswordRoute />}
          />

          {/* FOUNDER */}

          <Route
            path="/founder"
            element={
              <FounderRoute>
                <FounderPanel />
              </FounderRoute>
            }
          />

          <Route
            path="/admin"
            element={
              <FounderRoute>
                <FounderPanel />
              </FounderRoute>
            }
          />

          {/* INVITATIONS */}

          <Route
            path="/invite/:code"
            element={
              <ProtectedRoute>
                <InviteRouteWrapper />
              </ProtectedRoute>
            }
          />

          {/* DISCOVER */}

          <Route
            path="/discover"
            element={
              <ProtectedRoute>
                <OrbitWorkspace viewMode="discover" />
              </ProtectedRoute>
            }
          />

          {/* TASKS */}

          <Route
            path="/tasks"
            element={
              <ProtectedRoute>
                <OrbitWorkspace viewMode="tasks" />
              </ProtectedRoute>
            }
          />

          {/* WALLET */}

          <Route
            path="/wallet"
            element={
              <ProtectedRoute>
                <OrbitWorkspace viewMode="wallet" />
              </ProtectedRoute>
            }
          />

          {/* MARKET */}

          <Route
            path="/market"
            element={
              <ProtectedRoute>
                <OrbitWorkspace viewMode="market" />
              </ProtectedRoute>
            }
          />

          {/* LEADERBOARD */}

          <Route
            path="/leaderboard"
            element={
              <ProtectedRoute>
                <OrbitWorkspace viewMode="leaderboard" />
              </ProtectedRoute>
            }
          />

          {/* PERSONAL CHANNELS */}

          <Route
            path="/channels/@me"
            element={
              <ProtectedRoute>
                <OrbitWorkspace viewMode="home" />
              </ProtectedRoute>
            }
          />

          <Route
            path="/channels/@me/:conversationId"
            element={
              <ProtectedRoute>
                <OrbitWorkspace viewMode="home" />
              </ProtectedRoute>
            }
          />

          {/* SERVER CHANNELS */}

          <Route
            path="/channels/:serverId"
            element={
              <ProtectedRoute>
                <OrbitWorkspace viewMode="server" />
              </ProtectedRoute>
            }
          />

          <Route
            path="/channels/:serverId/:channelId"
            element={
              <ProtectedRoute>
                <OrbitWorkspace viewMode="server" />
              </ProtectedRoute>
            }
          />

          {/* SHORT INVITE */}

          <Route
            path="/:code"
            element={
              <ProtectedRoute>
                <ShortInviteRouteWrapper />
              </ProtectedRoute>
            }
          />

          {/* FALLBACK */}

          <Route
            path="*"
            element={
              <Navigate
                to="/channels/@me"
                replace
              />
            }
          />

        </Routes>

      </PlatformShell>

    </OrbitIntroGate>
  );
}

/* =========================================================
   ROOT APPLICATION
   ========================================================= */

export default function App() {
  return (
    <ErrorBoundary>

      <BrowserRouter>

        <OrbitMotionStyles />

        <ToastProvider>

          <PlatformUpdateProvider>

            <AuthProvider>

              <FirebaseProvider>

                <VoiceProvider>

                  <AppRoutes />

                </VoiceProvider>

              </FirebaseProvider>

            </AuthProvider>

          </PlatformUpdateProvider>

        </ToastProvider>

      </BrowserRouter>

    </ErrorBoundary>
  );
            }
