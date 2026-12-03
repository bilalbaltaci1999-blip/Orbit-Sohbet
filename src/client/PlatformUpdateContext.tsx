import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  BUILTIN_RELEASES,
  ORBIT_BUILD_TAG,
  ORBIT_CODE_VERSION,
  compareVersions,
} from '../shared/releases.ts';

import type {
  PlatformReleaseNote,
  PlatformStatus,
} from '../shared/types.ts';

import { apiFetch } from './api.ts';
import { usePWAInstall } from './usePWAInstall.ts';
import { wsClient } from './wsClient.ts';

const SEEN_RELEASE_STORAGE_KEY = 'orbit_seen_release_v1';
const STATUS_REFRESH_INTERVAL = 60_000;

interface PlatformUpdateContextValue {
  platformStatus: PlatformStatus | null;
  releases: PlatformReleaseNote[];
  latestRelease: PlatformReleaseNote | null;

  currentVersion: string;
  currentBuildTag: string;
  serverVersion: string;

  updatePending: boolean;
  hasUnseenRelease: boolean;
  bannerDismissed: boolean;

  releaseModalOpen: boolean;
  setReleaseModalOpen: (open: boolean) => void;

  checking: boolean;
  updating: boolean;
  lastCheckedAt: string | null;

  checkForUpdates: () => Promise<{
    hasUpdate: boolean;
    serverVersion: string;
  }>;

  applyUpdate: () => Promise<void>;
  markCurrentReleaseSeen: () => void;
  dismissBanner: () => void;
}

const PlatformUpdateContext =
  createContext<PlatformUpdateContextValue>({
    platformStatus: null,
    releases: BUILTIN_RELEASES,
    latestRelease: BUILTIN_RELEASES[0] || null,

    currentVersion: ORBIT_CODE_VERSION,
    currentBuildTag: ORBIT_BUILD_TAG,
    serverVersion: ORBIT_CODE_VERSION,

    updatePending: false,
    hasUnseenRelease: false,
    bannerDismissed: false,

    releaseModalOpen: false,
    setReleaseModalOpen: () => {},

    checking: false,
    updating: false,
    lastCheckedAt: null,

    checkForUpdates: async () => ({
      hasUpdate: false,
      serverVersion: ORBIT_CODE_VERSION,
    }),

    applyUpdate: async () => {},
    markCurrentReleaseSeen: () => {},
    dismissBanner: () => {},
  });

/* -------------------------------------------------------
   RELEASE HELPERS
------------------------------------------------------- */

function buildReleaseKey(status: PlatformStatus | null): string {
  const version =
    status?.latestRelease?.version ||
    status?.appVersion ||
    ORBIT_CODE_VERSION;

  const buildTag = status?.buildTag || ORBIT_BUILD_TAG;
  const releaseId = status?.latestRelease?.id || 'default';

  return `${version}::${buildTag}::${releaseId}`;
}

function readSeenReleaseKey(): string {
  if (typeof window === 'undefined') return '';

  try {
    return window.localStorage.getItem(SEEN_RELEASE_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

/* -------------------------------------------------------
   PROVIDER
------------------------------------------------------- */

export function PlatformUpdateProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const pwa = usePWAInstall();

  const mountedRef = useRef(false);

  // Aynı anda birden fazla durum isteği gönderilmesini önler.
  const statusRequestRef = useRef<Promise<PlatformStatus | null> | null>(
    null
  );

  const [platformStatus, setPlatformStatus] =
    useState<PlatformStatus | null>(null);

  const [releaseModalOpen, setReleaseModalOpen] = useState(false);

  const [checking, setChecking] = useState(false);
  const [updating, setUpdating] = useState(false);

  const [lastCheckedAt, setLastCheckedAt] =
    useState<string | null>(null);

  const [seenKey, setSeenKey] = useState<string>(
    readSeenReleaseKey
  );

  const [dismissedKey, setDismissedKey] = useState('');

  /* -----------------------------------------------------
     FETCH PLATFORM STATUS
  ----------------------------------------------------- */

  const fetchStatus = useCallback((): Promise<PlatformStatus | null> => {
    // Devam eden istek varsa aynı isteği kullan.
    if (statusRequestRef.current) {
      return statusRequestRef.current;
    }

    const request = (async (): Promise<PlatformStatus | null> => {
      try {
        const response = await apiFetch<PlatformStatus>(
          '/platform/status'
        );

        if (mountedRef.current) {
          setPlatformStatus(response);
          setLastCheckedAt(new Date().toISOString());
        }

        return response;
      } catch {
        // Sunucuya ulaşılamazsa uygulamanın çalışmasını engelleme.
        return null;
      } finally {
        statusRequestRef.current = null;
      }
    })();

    statusRequestRef.current = request;

    return request;
  }, []);

  /* -----------------------------------------------------
     INITIALIZATION AND EVENT LISTENERS
  ----------------------------------------------------- */

  useEffect(() => {
    mountedRef.current = true;

    void fetchStatus();

    const intervalId = window.setInterval(() => {
      void fetchStatus();
    }, STATUS_REFRESH_INTERVAL);

    const handleFocus = () => {
      void fetchStatus();
    };

    window.addEventListener('focus', handleFocus);

    const unsubscribe = wsClient.onEvent((event) => {
      if (
        event.type === 'platform:updated' &&
        event.payload
      ) {
        const nextStatus =
          event.payload as unknown as PlatformStatus;

        setPlatformStatus(nextStatus);
        setLastCheckedAt(new Date().toISOString());
      }
    });

    return () => {
      mountedRef.current = false;

      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleFocus);

      unsubscribe();
    };
  }, [fetchStatus]);

  /* -----------------------------------------------------
     RELEASE LIST
  ----------------------------------------------------- */

  const releases = useMemo<PlatformReleaseNote[]>(() => {
    const serverReleases = platformStatus?.releases;

    if (
      Array.isArray(serverReleases) &&
      serverReleases.length > 0
    ) {
      return serverReleases;
    }

    return BUILTIN_RELEASES;
  }, [platformStatus?.releases]);

  /* -----------------------------------------------------
     LATEST RELEASE
  ----------------------------------------------------- */

  const latestRelease = useMemo<PlatformReleaseNote | null>(() => {
    return platformStatus?.latestRelease || releases[0] || null;
  }, [platformStatus?.latestRelease, releases]);

  /* -----------------------------------------------------
     VERSION MANAGEMENT
  ----------------------------------------------------- */

  const serverVersion =
    platformStatus?.appVersion ||
    latestRelease?.version ||
    ORBIT_CODE_VERSION;

  const activeReleaseKey = useMemo(
    () => buildReleaseKey(platformStatus),
    [platformStatus]
  );

  /* -----------------------------------------------------
     UPDATE DETECTION
  ----------------------------------------------------- */

  const updatePending = useMemo(() => {
    if (pwa.updateAvailable) {
      return true;
    }

    if (
      platformStatus?.buildTag &&
      platformStatus.buildTag !== ORBIT_BUILD_TAG
    ) {
      return true;
    }

    if (compareVersions(serverVersion, ORBIT_CODE_VERSION) > 0) {
      return true;
    }

    return false;
  }, [
    pwa.updateAvailable,
    platformStatus?.buildTag,
    serverVersion,
  ]);

  /* -----------------------------------------------------
     RELEASE NOTIFICATIONS
  ----------------------------------------------------- */

  const hasUnseenRelease = Boolean(
    latestRelease && seenKey !== activeReleaseKey
  );

  const bannerDismissed =
    dismissedKey === activeReleaseKey;

  /* -----------------------------------------------------
     MARK RELEASE AS SEEN
  ----------------------------------------------------- */

  const markCurrentReleaseSeen = useCallback(() => {
    try {
      window.localStorage.setItem(
        SEEN_RELEASE_STORAGE_KEY,
        activeReleaseKey
      );
    } catch {
      // Storage kullanılamıyorsa uygulama çalışmaya devam eder.
    }

    setSeenKey(activeReleaseKey);
  }, [activeReleaseKey]);

  /* -----------------------------------------------------
     DISMISS UPDATE BANNER
  ----------------------------------------------------- */

  const dismissBanner = useCallback(() => {
    setDismissedKey(activeReleaseKey);
    markCurrentReleaseSeen();
  }, [
    activeReleaseKey,
    markCurrentReleaseSeen,
  ]);

  /* -----------------------------------------------------
     CHECK FOR UPDATES
  ----------------------------------------------------- */

  const checkForUpdates = useCallback(async () => {
    setChecking(true);

    try {
      // Service Worker güncellemesini kontrol et.
      if (
        typeof navigator !== 'undefined' &&
        'serviceWorker' in navigator
      ) {
        try {
          const registration =
            await navigator.serviceWorker.getRegistration();

          await registration?.update();
        } catch {
          // Service Worker kontrolü başarısız olsa da
          // sunucu sürüm kontrolüne devam et.
        }
      }

      const nextStatus = await fetchStatus();

      const nextVersion =
        nextStatus?.appVersion ||
        nextStatus?.latestRelease?.version ||
        ORBIT_CODE_VERSION;

      const hasUpdate =
        pwa.updateAvailable ||
        Boolean(
          nextStatus?.buildTag &&
          nextStatus.buildTag !== ORBIT_BUILD_TAG
        ) ||
        compareVersions(nextVersion, ORBIT_CODE_VERSION) > 0;

      if (hasUpdate) {
        setDismissedKey('');
      }

      return {
        hasUpdate,
        serverVersion: nextVersion,
      };
    } finally {
      if (mountedRef.current) {
        setChecking(false);
      }
    }
  }, [
    fetchStatus,
    pwa.updateAvailable,
  ]);

  /* -----------------------------------------------------
     APPLY UPDATE
  ----------------------------------------------------- */

  const applyUpdate = useCallback(async () => {
    if (updating) return;

    setUpdating(true);

    markCurrentReleaseSeen();

    try {
      if (
        typeof navigator !== 'undefined' &&
        'serviceWorker' in navigator
      ) {
        const registration =
          await navigator.serviceWorker.getRegistration();

        if (registration) {
          try {
            await registration.update();
          } catch {
            // Güncelleme kontrolü başarısız olabilir.
          }

          // Bekleyen yeni Service Worker varsa etkinleştir.
          if (registration.waiting) {
            registration.waiting.postMessage({
              type: 'SKIP_WAITING',
            });
          }
        }
      }

      if (pwa.updateAvailable) {
        await Promise.resolve(pwa.applyAppUpdate());
      } else {
        window.location.reload();
      }
    } catch {
      // Güncelleme işlemi başarısız olursa sayfayı yenile.
      window.location.reload();
    } finally {
      if (mountedRef.current) {
        setUpdating(false);
      }
    }
  }, [
    updating,
    markCurrentReleaseSeen,
    pwa.updateAvailable,
    pwa.applyAppUpdate,
  ]);

  /* -----------------------------------------------------
     CONTEXT VALUE
  ----------------------------------------------------- */

  const contextValue = useMemo<PlatformUpdateContextValue>(
    () => ({
      platformStatus,
      releases,
      latestRelease,

      currentVersion: ORBIT_CODE_VERSION,
      currentBuildTag: ORBIT_BUILD_TAG,
      serverVersion,

      updatePending,
      hasUnseenRelease,
      bannerDismissed,

      releaseModalOpen,
      setReleaseModalOpen,

      checking,
      updating,
      lastCheckedAt,

      checkForUpdates,
      applyUpdate,
      markCurrentReleaseSeen,
      dismissBanner,
    }),
    [
      platformStatus,
      releases,
      latestRelease,
      serverVersion,
      updatePending,
      hasUnseenRelease,
      bannerDismissed,
      releaseModalOpen,
      checking,
      updating,
      lastCheckedAt,
      checkForUpdates,
      applyUpdate,
      markCurrentReleaseSeen,
      dismissBanner,
    ]
  );

  return (
    <PlatformUpdateContext.Provider value={contextValue}>
      {children}
    </PlatformUpdateContext.Provider>
  );
}

/* -------------------------------------------------------
   HOOK
------------------------------------------------------- */

export function usePlatformUpdate(): PlatformUpdateContextValue {
  return useContext(PlatformUpdateContext);
        }
