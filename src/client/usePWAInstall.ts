import { useCallback, useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  prompt: () => Promise<void>;
  userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
}

function detectIOS(): boolean {
  if (typeof navigator === 'undefined') return false;

  const ua = navigator.userAgent || '';

  return (
    /iPad|iPhone|iPod/.test(ua) ||
    (
      navigator.platform === 'MacIntel' &&
      navigator.maxTouchPoints > 1
    )
  );
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;

  const nav = window.navigator as Navigator & {
    standalone?: boolean;
  };

  return (
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    window.matchMedia?.('(display-mode: minimal-ui)').matches === true ||
    nav.standalone === true
  );
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);

  const [isInstalled, setIsInstalled] =
    useState<boolean>(() => detectStandalone());

  const [isOffline, setIsOffline] =
    useState<boolean>(() =>
      typeof navigator !== 'undefined'
        ? !navigator.onLine
        : false
    );

  const [isIOS] = useState<boolean>(() => detectIOS());

  const [updateAvailable, setUpdateAvailable] =
    useState(false);

  const [waitingWorker, setWaitingWorker] =
    useState<ServiceWorker | null>(null);

  /* -----------------------------------------------------
     INSTALL AND NETWORK EVENTS
  ----------------------------------------------------- */

  useEffect(() => {
    const handleBeforeInstall = (event: Event) => {
      event.preventDefault();

      setDeferredPrompt(
        event as BeforeInstallPromptEvent
      );
    };

    const handleInstalled = () => {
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
      handleBeforeInstall
    );

    window.addEventListener(
      'appinstalled',
      handleInstalled
    );

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener(
        'beforeinstallprompt',
        handleBeforeInstall
      );

      window.removeEventListener(
        'appinstalled',
        handleInstalled
      );

      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  /* -----------------------------------------------------
     SERVICE WORKER UPDATE DETECTION
  ----------------------------------------------------- */

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;

    let active = true;
    let registration: ServiceWorkerRegistration | null = null;
    let installingWorker: ServiceWorker | null = null;

    const handleWorkerStateChange = () => {
      if (!active || !installingWorker) return;

      if (
        installingWorker.state === 'installed' &&
        navigator.serviceWorker.controller
      ) {
        setWaitingWorker(installingWorker);
        setUpdateAvailable(true);
      }

      if (
        installingWorker.state === 'redundant'
      ) {
        installingWorker = null;
      }
    };

    const handleUpdateFound = () => {
      if (!registration) return;

      installingWorker = registration.installing;

      if (!installingWorker) return;

      installingWorker.addEventListener(
        'statechange',
        handleWorkerStateChange
      );
    };

    const initializeServiceWorker = async () => {
      try {
        const currentRegistration =
          await navigator.serviceWorker.getRegistration();

        if (!active || !currentRegistration) return;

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
      active = false;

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

  /* -----------------------------------------------------
     INSTALL APPLICATION
  ----------------------------------------------------- */

  const promptInstall = useCallback(
    async (): Promise<
      'accepted' | 'dismissed' | 'unavailable'
    > => {
      if (!deferredPrompt) {
        return 'unavailable';
      }

      try {
        await deferredPrompt.prompt();

        const { outcome } =
          await deferredPrompt.userChoice;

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

  /* -----------------------------------------------------
     APPLY APPLICATION UPDATE
  ----------------------------------------------------- */

  const applyAppUpdate = useCallback(async (): Promise<void> => {
    if (typeof window === 'undefined') return;

    if (!('serviceWorker' in navigator)) {
      window.location.reload();
      return;
    }

    const worker = waitingWorker;

    if (!worker) {
      window.location.reload();
      return;
    }

    await new Promise<void>((resolve) => {
      let completed = false;

      const finish = () => {
        if (completed) return;

        completed = true;

        navigator.serviceWorker.removeEventListener(
          'controllerchange',
          handleControllerChange
        );

        window.clearTimeout(timeout);

        resolve();
      };

      const handleControllerChange = () => {
        finish();
      };

      const timeout = window.setTimeout(() => {
        finish();
      }, 3000);

      navigator.serviceWorker.addEventListener(
        'controllerchange',
        handleControllerChange
      );

      try {
        worker.postMessage({
          type: 'SKIP_WAITING',
        });
      } catch {
        finish();
      }
    });

    window.location.reload();
  }, [waitingWorker]);

  /* -----------------------------------------------------
     RETURN
  ----------------------------------------------------- */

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
