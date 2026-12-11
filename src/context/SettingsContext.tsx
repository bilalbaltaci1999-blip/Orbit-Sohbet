import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useAuth } from './AuthContext';
import { fetchOrInitUserSettings, saveUserSettings } from '../lib/orbitFirestore';
import {
  createDefaultOrbitSettings,
  type OrbitThemeMode,
  type OrbitUserSettings,
} from '../lib/orbitTypes';

interface SettingsContextValue {
  settings: OrbitUserSettings;
  settingsLoaded: boolean;
  effectiveTheme: OrbitThemeMode;
  updateSettings: (
    updater: (prev: OrbitUserSettings) => OrbitUserSettings
  ) => Promise<void>;
  resetTypingSettings: () => Promise<void>;
  resetAllSettings: () => Promise<void>;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

const LOCAL_SETTINGS_KEY = 'orbit_local_settings_preview_v1';

function readCachedSettings(uid?: string): OrbitUserSettings {
  const targetUid = uid || 'guest';
  try {
    const raw = localStorage.getItem(LOCAL_SETTINGS_KEY);
    if (!raw) return createDefaultOrbitSettings(targetUid);
    const parsed = JSON.parse(raw) as Partial<OrbitUserSettings>;
    const base = createDefaultOrbitSettings(targetUid);
    return {
      ...base,
      ...parsed,
      uid: targetUid,
      appearance: { ...base.appearance, ...(parsed.appearance || {}) },
      voice: { ...base.voice, ...(parsed.voice || {}) },
      chat: { ...base.chat, ...(parsed.chat || {}) },
      typing: { ...base.typing, ...(parsed.typing || {}) },
      notifications: { ...base.notifications, ...(parsed.notifications || {}) },
      accessibility: { ...base.accessibility, ...(parsed.accessibility || {}) },
      browser: { ...base.browser, ...(parsed.browser || {}) },
      privacy: { ...base.privacy, ...(parsed.privacy || {}) },
      advanced: { ...base.advanced, ...(parsed.advanced || {}) },
    };
  } catch {
    return createDefaultOrbitSettings(targetUid);
  }
}

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const { user, profile } = useAuth();
  const [settings, setSettings] = useState<OrbitUserSettings>(() =>
    readCachedSettings(user?.uid)
  );
  const [settingsLoaded, setSettingsLoaded] = useState(false);

  useEffect(() => {
    if (!user || !profile) {
      setSettingsLoaded(true);
      return;
    }

    let cancelled = false;
    fetchOrInitUserSettings(user.uid)
      .then((loaded) => {
        if (!cancelled) {
          setSettings(loaded);
          setSettingsLoaded(true);
          try {
            localStorage.setItem(LOCAL_SETTINGS_KEY, JSON.stringify(loaded));
          } catch {
            // ignore storage errors
          }
        }
      })
      .catch(() => {
        if (!cancelled) setSettingsLoaded(true);
      });

    return () => {
      cancelled = true;
    };
  }, [user?.uid, profile?.uid]);

  const [systemPrefersLight, setSystemPrefersLight] = useState<boolean>(() =>
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-color-scheme: light)').matches
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const media = window.matchMedia('(prefers-color-scheme: light)');
    const onChange = (e: MediaQueryListEvent) => setSystemPrefersLight(e.matches);
    setSystemPrefersLight(media.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  const effectiveTheme: OrbitThemeMode = settings.appearance.sameAsDevice
    ? systemPrefersLight
      ? 'light'
      : 'dark'
    : settings.appearance.theme;

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-orbit-theme', effectiveTheme);
    root.setAttribute('data-orbit-chat-theme', settings.appearance.chatTheme || 'default');
    root.setAttribute('data-orbit-font', settings.appearance.fontFamily || 'jakarta');
    root.setAttribute('data-orbit-bubble', settings.appearance.chatBubbleStyle || 'flat');
    root.setAttribute('lang', settings.language === 'en' ? 'en' : 'tr');
    if (settings.accessibility.highContrastText) {
      root.setAttribute('data-orbit-contrast', 'high');
    } else {
      root.removeAttribute('data-orbit-contrast');
    }
    if (effectiveTheme === 'light') {
      root.classList.remove('dark');
    } else {
      root.classList.add('dark');
    }
    root.style.fontSize = settings.accessibility.largeFontScale ? '17px' : '';
  }, [
    effectiveTheme,
    settings.accessibility.largeFontScale,
    settings.accessibility.highContrastText,
    settings.appearance.chatTheme,
    settings.appearance.fontFamily,
    settings.appearance.chatBubbleStyle,
    settings.language,
  ]);

  const latestSettingsRef = React.useRef(settings);
  latestSettingsRef.current = settings;

  const userUid = user?.uid;
  const profileUid = profile?.uid;

  const updateSettings = useCallback(
    async (updater: (prev: OrbitUserSettings) => OrbitUserSettings) => {
      const next = updater(latestSettingsRef.current);
      latestSettingsRef.current = next;
      setSettings(next);
      try {
        localStorage.setItem(LOCAL_SETTINGS_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      if (userUid && profileUid) {
        try {
          await saveUserSettings({ ...next, uid: userUid });
        } catch (err) {
          console.error('Failed to persist settings to Firestore:', err);
        }
      }
    },
    [userUid, profileUid]
  );

  const resetTypingSettings = useCallback(async () => {
    await updateSettings((prev) => ({
      ...prev,
      typing: {
        emojis: ['🪐', '⚡', '✨'],
        animation: 'pulse',
        formatText: 'yazıyor...',
      },
    }));
  }, [updateSettings]);

  const resetAllSettings = useCallback(async () => {
    const targetUid = user?.uid || 'guest';
    await updateSettings(() => createDefaultOrbitSettings(targetUid));
  }, [updateSettings, user?.uid]);

  return (
    <SettingsContext.Provider
      value={{
        settings,
        settingsLoaded,
        effectiveTheme,
        updateSettings,
        resetTypingSettings,
        resetAllSettings,
      }}
    >
      {children}
    </SettingsContext.Provider>
  );
}

export function useOrbitSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) {
    throw new Error('useOrbitSettings must be used inside SettingsProvider');
  }
  return ctx;
}
