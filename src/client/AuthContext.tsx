import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { UserProfile, UserSettings } from '../shared/types.ts';
import { ApiError, apiFetch, getStoredToken, setStoredToken } from './api.ts';
import { signOutFirebase } from './firebase.ts';
import { wsClient } from './wsClient.ts';

const CACHED_SESSION_KEY = 'orbit_cached_session_v1';

interface CachedSessionPayload {
  profile: UserProfile;
  settings: UserSettings;
  cachedAt: number;
}

function readCachedSession(): CachedSessionPayload | null {
  try {
    if (!getStoredToken()) return null;
    const raw = localStorage.getItem(CACHED_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedSessionPayload;
    if (parsed?.profile?.userId && parsed?.settings?.userId) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function writeCachedSession(profile: UserProfile | null, settings: UserSettings | null): void {
  try {
    if (!profile || !settings) {
      localStorage.removeItem(CACHED_SESSION_KEY);
      return;
    }
    localStorage.setItem(
      CACHED_SESSION_KEY,
      JSON.stringify({ profile, settings, cachedAt: Date.now() })
    );
  } catch {
    // Ignore storage quota errors
  }
}

interface AuthContextValue {
  profile: UserProfile | null;
  settings: UserSettings | null;
  pendingVerificationToken: string | null;
  loading: boolean;
  setSession: (token: string, profile: UserProfile, settings: UserSettings, verificationToken?: string | null) => void;
  refreshMe: () => Promise<void>;
  updateProfileState: (profile: UserProfile) => void;
  updateSettingsState: (settings: UserSettings) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function applyThemeAndAccessibility(settings: UserSettings | null) {
  const root = document.documentElement;
  const theme = settings?.theme || 'dark';
  const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? true;
  const isDark = theme === 'dark' || (theme === 'system' && prefersDark);
  root.classList.toggle('dark', isDark);

  root.classList.toggle('reduce-motion', Boolean(settings?.reducedMotion));

  const sizeMap = { sm: '14px', md: '15px', lg: '17px' };
  root.style.fontSize = sizeMap[settings?.fontSize || 'md'];
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const initialCache = readCachedSession();
  const [profile, setProfile] = useState<UserProfile | null>(() => initialCache?.profile || null);
  const [settings, setSettings] = useState<UserSettings | null>(() => initialCache?.settings || null);
  const [pendingVerificationToken, setPendingVerificationToken] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(() => !initialCache);
  const refreshingRef = useRef(false);

  const clearAuthClientState = useCallback(() => {
    setProfile(null);
    setSettings(null);
    setPendingVerificationToken(null);
    setStoredToken(null);
    writeCachedSession(null, null);
    wsClient.disconnect();
  }, []);

  const refreshMe = useCallback(async () => {
    if (refreshingRef.current) return;
    refreshingRef.current = true;

    const attemptFetch = async () => {
      return apiFetch<{
        profile: UserProfile;
        settings: UserSettings;
        pendingVerificationToken?: string | null;
      }>('/auth/me');
    };

    try {
      let data;
      try {
        data = await attemptFetch();
      } catch (firstErr) {
        const isFatalAuth =
          firstErr instanceof ApiError &&
          (firstErr.status === 401 || firstErr.status === 403 || firstErr.status === 404);
        if (isFatalAuth) {
          throw firstErr;
        }
        // Transient network / 5xx error: retry once after short backoff before giving up
        await new Promise((r) => setTimeout(r, 1200));
        data = await attemptFetch();
      }

      setProfile(data.profile);
      setSettings(data.settings);
      setPendingVerificationToken(data.pendingVerificationToken || null);
      writeCachedSession(data.profile, data.settings);
      applyThemeAndAccessibility(data.settings);
      wsClient.connect();
    } catch (err) {
      const isAuthFailure =
        err instanceof ApiError && (err.status === 401 || err.status === 403 || err.status === 404);
      if (isAuthFailure || !getStoredToken()) {
        clearAuthClientState();
      } else {
        // Keep session token & cached state intact during offline / transient 5xx outages
        wsClient.connect();
      }
    } finally {
      refreshingRef.current = false;
      setLoading(false);
    }
  }, [clearAuthClientState]);

  useEffect(() => {
    void refreshMe();
  }, [refreshMe]);

  useEffect(() => {
    applyThemeAndAccessibility(settings);
    if ((settings?.theme || 'dark') !== 'system' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handleMediaChange = () => applyThemeAndAccessibility(settings);
    mq.addEventListener?.('change', handleMediaChange);
    return () => {
      mq.removeEventListener?.('change', handleMediaChange);
    };
  }, [settings]);

  // Multi-tab session synchronization & iOS/Safari wake-up validation
  useEffect(() => {
    const handleStorage = (ev: StorageEvent) => {
      if (ev.key !== 'orbit_auth_token') return;
      if (!ev.newValue) {
        setProfile(null);
        setSettings(null);
        setPendingVerificationToken(null);
        writeCachedSession(null, null);
        wsClient.disconnect();
      } else if (ev.newValue !== ev.oldValue) {
        void refreshMe();
      }
    };

    const handleWakeOrOnline = () => {
      if (document.visibilityState === 'hidden') return;
      if (getStoredToken()) {
        void refreshMe();
      }
    };

    window.addEventListener('storage', handleStorage);
    window.addEventListener('online', handleWakeOrOnline);
    window.addEventListener('pageshow', handleWakeOrOnline);
    document.addEventListener('visibilitychange', handleWakeOrOnline);
    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('online', handleWakeOrOnline);
      window.removeEventListener('pageshow', handleWakeOrOnline);
      document.removeEventListener('visibilitychange', handleWakeOrOnline);
    };
  }, [refreshMe]);

  const setSession = useCallback(
    (token: string, nextProfile: UserProfile, nextSettings: UserSettings, verificationToken?: string | null) => {
      setStoredToken(token);
      setProfile(nextProfile);
      setSettings(nextSettings);
      writeCachedSession(nextProfile, nextSettings);
      if (verificationToken !== undefined) {
        setPendingVerificationToken(verificationToken);
      }
      applyThemeAndAccessibility(nextSettings);
      wsClient.connect();
    },
    []
  );

  const updateProfileState = useCallback(
    (nextProfile: UserProfile) => {
      setProfile(nextProfile);
      if (settings) writeCachedSession(nextProfile, settings);
    },
    [settings]
  );

  const updateSettingsState = useCallback(
    (nextSettings: UserSettings) => {
      setSettings(nextSettings);
      if (profile) writeCachedSession(profile, nextSettings);
    },
    [profile]
  );

  const logout = useCallback(async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
    } catch {
      // Ignore
    }
    try {
      await signOutFirebase();
    } catch {
      // Ignore
    }
    clearAuthClientState();
  }, [clearAuthClientState]);

  return (
    <AuthContext.Provider
      value={{
        profile,
        settings,
        pendingVerificationToken,
        loading,
        setSession,
        refreshMe,
        updateProfileState,
        updateSettingsState,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
