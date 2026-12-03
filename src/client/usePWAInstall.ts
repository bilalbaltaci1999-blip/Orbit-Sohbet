import { useCallback, useEffect, useState } from 'react';

/* =====================================================
   TYPES
===================================================== */

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];

  prompt: () => Promise<void>;

  userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
}

type InstallResult = 'accepted' | 'dismissed' | 'unavailable';

interface PWAInstallResult {
  canInstall: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  isOffline: boolean;
  updateAvailable: boolean;
  applyAppUpdate: () => Promise<void>;
  promptInstall: () => Promise<InstallResult>;
}

/* =====================================================
   CONSTANTS
===================================================== */

const INSTALL_DISPLAY_MODES = [
  '(display-mode: standalone)',
  '(display-mode: minimal-ui)',
];

const SERVICE_WORKER_UPDATE_TIMEOUT = 3000;

/* =====================================================
   DEVICE DETECTION
===================================================== */

function detectIOS(): boolean {
  if (typeof navigator === 'undefined') {
    return false;
  }

  const userAgent = navigator.userAgent || '';

  const isAppleMobile = /iPad|iPhone|iPod/.test(userAgent);

  const isIPadOS =
    navigator.platform === 'MacIntel' &&
    navigator.maxTouchPoints > 1;

  return isAppleMobile || isIPadOS;
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }

  const navigatorWithStandalone = navigator as Navigator & {
    standalone?: boolean;
  };

  const matchesDisplayMode = INSTALL_DISPLAY_MODES.some(
    (mode) => window.matchMedia?.(mode).matches === true
  );

  return (
    matchesDisplayMode ||
    navigatorWithStandalone.standalone === true
  );
}

function detectOffline(): boolean {
  if (typeof navigator === 'undefined') {
    return false;
  }

  return !navigator.onLine;
}

/* =====================================================
   SERVICE WORKER HELPERS
===================================================== */

async function getServiceWorkerRegistration(): Promise<
  ServiceWorkerRegistration | undefined
> {
  if (
    typeof navigator === 'undefined' ||
    !('serviceWorker' in navigator)
  ) {
    return undefined;
  }

  try {
    return await navigator.serviceWorker.getRegistration();
  } catch {
    return undefined;
  }
}

/* =====================================================
   MAIN PWA INSTALL HOOK
===================================================== */

export function usePWAInstall(): PWAInstallResult {
  /* -----------------------------------------------
     STATE
  ----------------------------------------------- */

  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);

  const [isInstalled, setIsInstalled] =
    useState<boolean>(detectStandalone);

  const [isOffline, setIsOffline] =
    useState<boolean>(detectOffline);

  const [isIOS] = useState<boolean>(detectIOS);

  const [updateAvailable, setUpdateAvailable] =
    useState<boolean>(false);

  const [waitingWorker, setWaitingWorker] =
    useState<ServiceWorker | null>(null);

  /* -----------------------------------------------
     BROWSER EVENTS
  ----------------------------------------------- */

  useEffect(() => {
    const handleInstallPrompt = (event: Event) => {
      event.preventDefault();

      setDeferredPrompt(
        event as BeforeInstallPromptEvent
      );
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    const handleOnline = () => {
      setIsOffline(false);
    };

    const handleOffline = () => {
      setIsOffline(true);
    };

    window.addEventListener(
      'beforeinstallprompt',
      handleInstallPrompt
    );

    window.addEventListener(
      'appinstalled',
      handleAppInstalled
    );

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener(
        'beforeinstallprompt',
        handleInstallPrompt
      );

      window.removeEventListener(
        'appinstalled',
        handleAppInstalled
      );

      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  /* -----------------------------------------------
     SERVICE WORKER UPDATE DETECTION
  ----------------------------------------------- */

  useEffect(() => {
    if (!('serviceWorker' in navigator)) {
      return;
    }

    let isActive = true;

    let registration: ServiceWorkerRegistration | null = null;

    let installingWorker: ServiceWorker | null = null;

    const handleWorkerStateChange = () => {
      if (!isActive || !installingWorker) {
        return;
      }

      if (
        installingWorker.state === 'installed' &&
        navigator.serviceWorker.controller
      ) {
        setWaitingWorker(installingWorker);
        setUpdateAvailable(true);
      }

      if (installingWorker.state === 'redundant') {
        installingWorker.removeEventListener(
          'statechange',
          handleWorkerStateChange
        );

        installingWorker = null;
      }
    };

    const handleUpdateFound = () => {
      if (!registration) {
        return;
      }

      installingWorker = registration.installing;

      if (!installingWorker) {
        return;
      }

      installingWorker.addEventListener(
        'statechange',
        handleWorkerStateChange
      );
    };

    const initializeServiceWorker = async () => {
      try {
        const currentRegistration =
          await getServiceWorkerRegistration();

        if (!isActive || !currentRegistration) {
          return;
        }

        registration = currentRegistration;

        if (registration.waiting) {
          setWaitingWorker(registration.waiting);
          setUpdateAvailable(true);
        }

        registration.addEventListener(
          'updatefound',
          handleUpdateFound
        );
      } catch {
        // Service Worker kullanılamıyorsa uygulama çalışmaya devam eder.
      }
    };

    void initializeServiceWorker();

    return () => {
      isActive = false;

      registration?.removeEventListener(
        'updatefound',
        handleUpdateFound
      );

      installingWorker?.removeEventListener(
        'statechange',
        handleWorkerStateChange
      );
    };
  }, []);

  /* -----------------------------------------------
     INSTALL APPLICATION
  ----------------------------------------------- */

  const promptInstall = useCallback(
    async (): Promise<InstallResult> => {
      if (!deferredPrompt) {
        return 'unavailable';
      }

      try {
        await deferredPrompt.prompt();

        const { outcome } = await deferredPrompt.userChoice;

        if (outcome === 'accepted') {
          setIsInstalled(true);
        }

        return outcome;
      } catch {
        return 'unavailable';
      } finally {
        setDeferredPrompt(null);
      }
    },
    [deferredPrompt]
  );

  /* -----------------------------------------------
     APPLY APPLICATION UPDATE
  ----------------------------------------------- */

  const applyAppUpdate = useCallback(async (): Promise<void> => {
    if (typeof window === 'undefined') {
      return;
    }

    if (
      !('serviceWorker' in navigator) ||
      !waitingWorker
    ) {
      window.location.reload();
      return;
    }

    await new Promise<void>((resolve) => {
      let completed = false;

      let timeoutId: number;

      const finish = () => {
        if (completed) {
          return;
        }

        completed = true;

        navigator.serviceWorker.removeEventListener(
          'controllerchange',
          handleControllerChange
        );

        window.clearTimeout(timeoutId);

        resolve();
      };

      const handleControllerChange = () => {
        finish();
      };

      timeoutId = window.setTimeout(
        finish,
        SERVICE_WORKER_UPDATE_TIMEOUT
      );

      navigator.serviceWorker.addEventListener(
        'controllerchange',
        handleControllerChange
      );

      try {
        waitingWorker.postMessage({
          type: 'SKIP_WAITING',
        });
      } catch {
        finish();
      }
    });

    window.location.reload();
  }, [waitingWorker]);

  /* -----------------------------------------------
     RETURN PUBLIC API
  ----------------------------------------------- */

  return {
    canInstall: Boolean(deferredPrompt) && !isInstalled,

    isInstalled,
    isIOS,
    isOffline,

    updateAvailable,

    applyAppUpdate,
    promptInstall,
  };
}
