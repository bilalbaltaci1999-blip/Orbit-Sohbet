import React, { useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowUpCircle, Sparkles, X } from 'lucide-react';
import { AuthProvider, useAuth } from './client/AuthContext.tsx';
import { ErrorBoundary } from './client/ErrorBoundary.tsx';
import { FirebaseProvider } from './client/FirebaseContext.tsx';
import { PlatformUpdateProvider, usePlatformUpdate } from './client/PlatformUpdateContext.tsx';
import { ToastProvider } from './client/ToastContext.tsx';
import { VoiceProvider } from './client/VoiceContext.tsx';
import { AuthScreen } from './components/AuthPages.tsx';
import { FounderPanel } from './components/FounderPanel.tsx';
import { InviteAcceptView } from './components/FriendsAndDiscoverView.tsx';
import { OrbitIntroGate, OrbitLaunchSplash } from './components/OrbitLaunchSplash.tsx';
import { OrbitLogo } from './components/OrbitLogo.tsx';
import { OrbitWorkspace } from './components/OrbitWorkspace.tsx';
import { OfflineIndicator } from './components/PWAInstallBanner.tsx';
import { ReleaseNotesModal } from './components/ReleaseNotesModal.tsx';

function LoadingScreen() {
  return <OrbitLaunchSplash authLoading />;
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { profile, loading } = useAuth();
  if (loading) return <LoadingScreen />;
  if (!profile) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function FounderRoute({ children }: { children: React.ReactNode }) {
  const { profile, loading } = useAuth();
  if (loading) return <LoadingScreen />;
  if (!profile) return <Navigate to="/login" replace />;
  if (!profile.isFounder) return <Navigate to="/channels/@me" replace />;
  return <>{children}</>;
}

function PublicOnlyRoute({ children }: { children: React.ReactNode }) {
  const { profile, loading } = useAuth();
  if (loading) return <LoadingScreen />;
  if (profile) return <Navigate to="/channels/@me" replace />;
  return <>{children}</>;
}

function ResetPasswordRoute() {
  const [searchParams] = useSearchParams();
  const hasToken = Boolean(searchParams.get('token') || searchParams.get('resetToken'));
  if (hasToken) {
    return <AuthScreen initialMode="reset" />;
  }
  return (
    <PublicOnlyRoute>
      <AuthScreen initialMode="reset" />
    </PublicOnlyRoute>
  );
}

function InviteRouteWrapper() {
  const navigate = useNavigate();
  return (
    <InviteAcceptView
      onJoined={(serverId, defaultChannelId) =>
        navigate(defaultChannelId ? `/channels/${serverId}/${defaultChannelId}` : `/channels/${serverId}`)
      }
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

function PlatformShell({ children }: { children: React.ReactNode }) {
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
  const [dismissedIds, setDismissedIds] = useState<Record<string, boolean>>({});

  const isLoginPath = location.pathname === '/login' || location.pathname === '/reset-password';
  if (platformStatus?.maintenanceMode && !profile?.isFounder && !isLoginPath) {
    return (
      <div className="min-h-dvh bg-[#0B0B12] text-[#F8FAFC] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-[#29293D] bg-[#151522] p-6 text-center space-y-4 shadow-xl">
          <div className="flex justify-center">
            <OrbitLogo size={52} />
          </div>
          <h1 className="text-xl font-bold font-display">ORBIT Bakım Çalışması</h1>
          <p className="text-sm text-[#A1A1B5] leading-relaxed">{platformStatus.maintenanceMessage}</p>
          <div className="pt-2 flex flex-col gap-2">
            <a
              href="/login"
              className="h-10 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold inline-flex items-center justify-center"
            >
              Kurucu Girişi
            </a>
            <span className="text-[11px] font-mono tabular-nums text-[#A1A1B5]">
              Sürüm v{platformStatus.appVersion}
            </span>
          </div>
        </div>
      </div>
    );
  }

  const activeAnnouncement = (platformStatus?.announcements || []).find((a) => !dismissedIds[a.id]);
  const showUpdateCard = (updatePending || hasUnseenRelease) && !bannerDismissed && !isLoginPath;
  const previewHighlights = (latestRelease?.highlights || []).slice(0, 3);

  return (
    <>
      <OfflineIndicator />
      {showUpdateCard && (
        <aside
          aria-label="Yeni güncelleme ve özellikler"
          className="fixed bottom-4 right-4 left-4 sm:left-auto z-[60] sm:w-[390px] rounded-2xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#151522] text-slate-900 dark:text-[#F8FAFC] p-4 shadow-2xl space-y-3 animate-orbit-enter"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-0.5">
              <p className="text-[11px] font-semibold text-[#7C3AED] dark:text-[#C084FC] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>{updatePending ? 'Yeni Güncelleme Hazır' : 'Sürüm Yenilikleri'}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">v{serverVersion}</span>
              </p>
              <h3 className="text-sm font-bold font-display leading-snug">
                {latestRelease?.title || 'ORBIT için yeni sürüm hazır'}
              </h3>
            </div>
            <button
              type="button"
              onClick={dismissBanner}
              aria-label="Bildirimi kapat"
              className="w-7 h-7 rounded-lg hover:bg-slate-100 dark:hover:bg-[#19192A] inline-flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {previewHighlights.length > 0 ? (
            <ul className="space-y-1.5 border-t border-b border-slate-200 dark:border-[#29293D] py-2.5">
              {previewHighlights.map((item, idx) => (
                <li key={`${item.title}-${idx}`} className="text-xs leading-snug text-slate-600 dark:text-[#CBD5E1]">
                  <span className="font-semibold text-slate-900 dark:text-[#F8FAFC]">{item.title}</span>
                  {item.description ? (
                    <span className="text-slate-500 dark:text-[#A1A1B5]"> — {item.description}</span>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            latestRelease?.summary && (
              <p className="text-xs text-slate-600 dark:text-[#A1A1B5] leading-relaxed border-t border-b border-slate-200 dark:border-[#29293D] py-2">
                {latestRelease.summary}
              </p>
            )
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={updating}
                onClick={() => void applyUpdate()}
                className="h-9 px-3.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                <ArrowUpCircle className="w-3.5 h-3.5" />
                {updating
                  ? 'Güncelleniyor...'
                  : updatePending
                  ? 'Şimdi Güncelle'
                  : 'Güncellemeyi Uygula'}
              </button>
              <button
                type="button"
                onClick={() => {
                  dismissBanner();
                  setReleaseModalOpen(true);
                }}
                className="h-9 px-3 rounded-lg border border-slate-200 dark:border-[#29293D] hover:bg-slate-100 dark:hover:bg-[#19192A] text-xs font-semibold whitespace-nowrap shrink-0"
              >
                Tüm Yenilikleri Gör
              </button>
            </div>
            <button
              type="button"
              onClick={dismissBanner}
              className="h-9 px-2.5 rounded-lg text-xs font-medium text-slate-500 dark:text-[#A1A1B5] hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0"
            >
              Sonra
            </button>
          </div>
        </aside>
      )}
      {activeAnnouncement && (
        <div
          className={`px-4 py-2 text-xs flex items-center justify-between gap-3 border-b ${
            activeAnnouncement.severity === 'critical'
              ? 'bg-rose-950/90 border-rose-500/40 text-rose-100'
              : activeAnnouncement.severity === 'warning'
              ? 'bg-amber-950/90 border-amber-500/40 text-amber-100'
              : activeAnnouncement.severity === 'success'
              ? 'bg-emerald-950/90 border-emerald-500/40 text-emerald-100'
              : 'bg-[#19192A] border-[#7C3AED]/40 text-[#F8FAFC]'
          }`}
        >
          <p className="truncate">
            <strong className="mr-1.5">{activeAnnouncement.title}:</strong>
            {activeAnnouncement.body}
          </p>
          <button
            type="button"
            onClick={() => setDismissedIds((prev) => ({ ...prev, [activeAnnouncement.id]: true }))}
            className="px-2 py-0.5 rounded border border-white/20 text-[11px] shrink-0 hover:bg-white/10"
          >
            Kapat
          </button>
        </div>
      )}
      {children}
      <ReleaseNotesModal />
    </>
  );
}

function AppRoutes() {
  const { loading } = useAuth();
  return (
    <OrbitIntroGate authLoading={loading}>
      <BrowserRouter>
        <PlatformShell>
          <Routes>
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
            <Route path="/reset-password" element={<ResetPasswordRoute />} />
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
            <Route
              path="/invite/:code"
              element={
                <ProtectedRoute>
                  <InviteRouteWrapper />
                </ProtectedRoute>
              }
            />
            <Route
              path="/discover"
              element={
                <ProtectedRoute>
                  <OrbitWorkspace viewMode="discover" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/tasks"
              element={
                <ProtectedRoute>
                  <OrbitWorkspace viewMode="tasks" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/wallet"
              element={
                <ProtectedRoute>
                  <OrbitWorkspace viewMode="wallet" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/market"
              element={
                <ProtectedRoute>
                  <OrbitWorkspace viewMode="market" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/leaderboard"
              element={
                <ProtectedRoute>
                  <OrbitWorkspace viewMode="leaderboard" />
                </ProtectedRoute>
              }
            />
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
            <Route
              path="/:code"
              element={
                <ProtectedRoute>
                  <ShortInviteRouteWrapper />
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<Navigate to="/channels/@me" replace />} />
          </Routes>
        </PlatformShell>
      </BrowserRouter>
    </OrbitIntroGate>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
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
    </ErrorBoundary>
  );
}
