import { useEffect, useState } from 'react';
import { AlertTriangle, RefreshCw, WifiOff } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Button, Icon } from '../design-system';
import { OrbitFoxMascot } from './OrbitFoxMascot';

export function NetworkStatusBanner({
  syncError,
  onRetry,
  onDismissError,
}: {
  syncError: string | null;
  onRetry?: () => void;
  onDismissError?: () => void;
}) {
  const shouldReduceMotion = useReducedMotion();
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [retryCountdown, setRetryCountdown] = useState(4);
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    const goOnline = () => {
      setIsOnline(true);
      setRetrying(false);
      setRetryCountdown(4);
      onRetry?.();
    };
    const goOffline = () => {
      setIsOnline(false);
      setRetryCountdown(4);
    };
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, [onRetry]);

  useEffect(() => {
    if (isOnline) return;
    const timer = window.setInterval(() => {
      setRetryCountdown((prev) => {
        if (prev <= 1) {
          if (typeof navigator !== 'undefined' && navigator.onLine) {
            setIsOnline(true);
            onRetry?.();
          } else {
            setRetrying(true);
            window.setTimeout(() => setRetrying(false), 600);
          }
          return 4;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isOnline, onRetry]);

  const showOffline = !isOnline;
  const showError = isOnline && Boolean(syncError);

  const handleManualRetry = () => {
    setRetrying(true);
    if (typeof navigator !== 'undefined' && navigator.onLine) {
      setIsOnline(true);
    }
    onRetry?.();
    window.setTimeout(() => setRetrying(false), 600);
  };

  return (
    <AnimatePresence>
      {(showOffline || showError) && (
        <motion.div
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className={`px-3 sm:px-4 py-2 border-b text-xs flex items-center justify-between gap-3 shrink-0 ${
            showOffline
              ? 'bg-[var(--orb-warning-soft)] border-[var(--orb-border-subtle)] text-[var(--orb-warning-text)]'
              : 'bg-[var(--orb-danger-soft)] border-[var(--orb-border-subtle)] text-[var(--orb-danger-text)]'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <OrbitFoxMascot pose="curious" size="xs" />
            {showOffline ? (
              <Icon
                icon={WifiOff}
                size="sm"
                tone="warning"
                className={!shouldReduceMotion && retrying ? 'animate-pulse shrink-0' : 'shrink-0'}
              />
            ) : (
              <Icon icon={AlertTriangle} size="sm" tone="danger" className="shrink-0" />
            )}
            <div className="min-w-0">
              <p className="truncate font-semibold">
                {showOffline ? 'Bağlantı koptu, tekrar deniyorum.' : syncError}
              </p>
              {showOffline && (
                <p className="text-[11px] opacity-85 truncate tabular-nums">
                  {retrying
                    ? 'Yeniden bağlanılıyor… Taslak mesajların korunuyor.'
                    : `${retryCountdown} sn içinde tekrar denenecek · Taslak mesajların güvende.`}
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="secondary"
              size="sm"
              leftIcon={RefreshCw}
              loading={retrying}
              onClick={handleManualRetry}
            >
              Tekrar Dene
            </Button>
            {showError && onDismissError && (
              <Button variant="ghost" size="sm" onClick={onDismissError}>
                Kapat
              </Button>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
