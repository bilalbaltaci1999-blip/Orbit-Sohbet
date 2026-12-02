import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  BUILTIN_RELEASES,
  ORBIT_BUILD_TAG,
  ORBIT_CODE_VERSION,
  compareVersions,
} from '../shared/releases.ts';
import type { PlatformReleaseNote, PlatformStatus } from '../shared/types.ts';
import { apiFetch } from './api.ts';
import { usePWAInstall } from './usePWAInstall.ts';
import { wsClient } from './wsClient.ts';

const SEEN_RELEASE_STORAGE_KEY = 'orbit_seen_release_v1';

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
  checkForUpdates: () => Promise<{ hasUpdate: boolean; serverVersion: string }>;
  applyUpdate: () => Promise<void>;
  markCurrentReleaseSeen: () => void;
  dismissBanner: () => void;
}

const PlatformUpdateContext = createContext<PlatformUpdateContextValue>({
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
  checkForUpdates: async () => ({ hasUpdate: false, serverVersion: ORBIT_CODE_VERSION }),
  applyUpdate: async () => {},
  markCurrentReleaseSeen: () => {},
  dismissBanner: () => {},
});

function buildReleaseKey(status: PlatformStatus | null): string {
  const ver = status?.latestRelease?.version || status?.appVersion || ORBIT_CODE_VERSION;
  const tag = status?.buildTag || ORBIT_BUILD_TAG;
  const relId = status?.latestRelease?.id || 'default';
  return `${ver}::${tag}::${relId}`;
}

function readSeenReleaseKey(): string {
  try {
    return localStorage.getItem(SEEN_RELEASE_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function PlatformUpdateProvider({ children }: { children: React.ReactNode }) {
  const pwa = usePWAInstall();
  const [platformStatus, setPlatformStatus] = useState<PlatformStatus | null>(null);
  const [releaseModalOpen, setReleaseModalOpen] = useState(false);
  const [checking, setChecking] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);
  const [seenKey, setSeenKey] = useState<string>(() => readSeenReleaseKey());
  const [dismissedKey, setDismissedKey] = useState<string>('');

  const fetchStatus = useCallback(async (): Promise<PlatformStatus | null> => {
    try {
      const res = await apiFetch<PlatformStatus>('/platform/status');
      setPlatformStatus(res);
      setLastCheckedAt(new Date().toISOString());
      return res;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    void fetchStatus();

    const intervalId = window.setInterval(() => {
      void fetchStatus();
    }, 60_000);

    const onFocus = () => {
      void fetchStatus();
    };
    window.addEventListener('focus', onFocus);

    const unsubWs = wsClient.onEvent((ev) => {
      if (ev.type === 'platform:updated' && ev.payload) {
        setPlatformStatus(ev.payload as unknown as PlatformStatus);
        setLastCheckedAt(new Date().toISOString());
      }
    });

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', onFocus);
      unsubWs();
    };
  }, [fetchStatus]);

  const releases = useMemo<PlatformReleaseNote[]>(() => {
    const list = platformStatus?.releases;
    if (Array.isArray(list) && list.length > 0) return list;
    return BUILTIN_RELEASES;
  }, [platformStatus?.releases]);

  const latestRelease = useMemo<PlatformReleaseNote | null>(() => {
    return platformStatus?.latestRelease || releases[0] || null;
  }, [platformStatus?.latestRelease, releases]);

  const serverVersion = platformStatus?.appVersion || latestRelease?.version || ORBIT_CODE_VERSION;
  const activeReleaseKey = useMemo(() => buildReleaseKey(platformStatus), [platformStatus]);

  const updatePending = useMemo(() => {
    if (pwa.updateAvailable) return true;
    if (platformStatus?.buildTag && platformStatus.buildTag !== ORBIT_BUILD_TAG) return true;
    if (compareVersions(serverVersion, ORBIT_CODE_VERSION) > 0) return true;
    return false;
  }, [pwa.updateAvailable, platformStatus?.buildTag, serverVersion]);

  const hasUnseenRelease = Boolean(latestRelease && seenKey !== activeReleaseKey);
  const bannerDismissed = dismissedKey === activeReleaseKey;

  const markCurrentReleaseSeen = useCallback(() => {
    try {
      localStorage.setItem(SEEN_RELEASE_STORAGE_KEY, activeReleaseKey);
    } catch {
      // ignore storage errors
    }
    setSeenKey(activeReleaseKey);
  }, [activeReleaseKey]);

  const dismissBanner = useCallback(() => {
    setDismissedKey(activeReleaseKey);
    markCurrentReleaseSeen();
  }, [activeReleaseKey, markCurrentReleaseSeen]);

  const checkForUpdates = useCallback(async () => {
    setChecking(true);
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration().catch(() => null);
        await reg?.update().catch(() => {});
      }
      const next = await fetchStatus();
      const nextVer = next?.appVersion || ORBIT_CODE_VERSION;
      const hasUpd =
        pwa.updateAvailable ||
        Boolean(next?.buildTag && next.buildTag !== ORBIT_BUILD_TAG) ||
        compareVersions(nextVer, ORBIT_CODE_VERSION) > 0;
      if (hasUpd) {
        setDismissedKey('');
      }
      return { hasUpdate: hasUpd, serverVersion: nextVer };
    } finally {
      setChecking(false);
    }
  }, [fetchStatus, pwa.updateAvailable]);

  const applyUpdate = useCallback(async () => {
    if (updating) return;
    setUpdating(true);
    markCurrentReleaseSeen();
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration().catch(() => null);
        if (reg) {
          await reg.update().catch(() => {});
          if (reg.waiting) {
            reg.waiting.postMessage({ type: 'SKIP_WAITING' });
          }
        }
      }
      if ('caches' in window) {
        const keys = await window.caches.keys().catch(() => [] as string[]);
        await Promise.all(keys.map((k) => window.caches.delete(k).catch(() => false)));
      }
    } finally {
      if (pwa.updateAvailable) {
        pwa.applyAppUpdate();
      } else {
        window.location.reload();
      }
    }
  }, [markCurrentReleaseSeen, pwa, updating]);

  return (
    <PlatformUpdateContext.Provider
      value={{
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
      }}
    >
      {children}
    </PlatformUpdateContext.Provider>
  );
}

export function usePlatformUpdate(): PlatformUpdateContextValue {
  return useContext(PlatformUpdateContext);
}
