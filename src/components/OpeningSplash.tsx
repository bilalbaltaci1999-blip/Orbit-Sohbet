import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Button } from '../design-system';
import type { OrbitAppIconId } from '../lib/orbitTypes';
import { APP_ICON_META } from './OrbitBrand';
import { OrbitFoxMascot } from './OrbitFoxMascot';

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

export function OpeningSplash({
  iconVariant = 'aurora_limited',
  ready = true,
  onComplete,
}: {
  iconVariant?: OrbitAppIconId;
  ready?: boolean;
  onComplete: () => void;
}) {
  const [visible, setVisible] = useState(true);
  const [minElapsed, setMinElapsed] = useState(false);
  const completedRef = useRef(false);
  const shouldReduceMotion = useReducedMotion();
  const meta = APP_ICON_META[iconVariant] || APP_ICON_META.aurora_limited;

  const triggerClose = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    setVisible(false);
    window.setTimeout(() => onComplete(), shouldReduceMotion ? 160 : 260);
  };

  useEffect(() => {
    const minMs = shouldReduceMotion ? 260 : 720;
    const minTimer = window.setTimeout(() => setMinElapsed(true), minMs);
    // Safety cap so slow network checks never leave the splash stuck indefinitely
    const maxCapTimer = window.setTimeout(() => triggerClose(), 4200);
    return () => {
      window.clearTimeout(minTimer);
      window.clearTimeout(maxCapTimer);
    };
  }, [shouldReduceMotion]);

  useEffect(() => {
    if (minElapsed && ready) {
      triggerClose();
    }
  }, [minElapsed, ready]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="orbit-splash"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 0.985 }}
          transition={{ duration: 0.24, ease: EASE_OUT }}
          onClick={triggerClose}
          className="fixed inset-0 z-[var(--orb-z-tooltip)] bg-[var(--orb-bg-primary)] flex flex-col items-center justify-center p-6 select-none cursor-pointer overflow-hidden"
          role="status"
          aria-label="Yörüngeye giriliyor…"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.65, ease: EASE_OUT }}
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none bg-[radial-gradient(circle_at_50%_48%,var(--orb-accent-soft)_0%,transparent_62%)]"
          />

          <div className="relative flex items-center justify-center w-48 h-48">
            <motion.svg
              viewBox="0 0 180 180"
              fill="none"
              aria-hidden="true"
              className="w-48 h-48"
              initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, rotate: -22, scale: 0.88 }}
              animate={
                shouldReduceMotion
                  ? { opacity: 1 }
                  : { opacity: 1, rotate: 0, scale: 1 }
              }
              transition={{ duration: 0.64, ease: EASE_OUT }}
            >
              <ellipse
                cx="90"
                cy="90"
                rx="78"
                ry="32"
                transform="rotate(-22 90 90)"
                stroke={meta.ringColor}
                strokeOpacity="0.6"
                strokeWidth="1.6"
              />
              <ellipse
                cx="90"
                cy="90"
                rx="62"
                ry="62"
                stroke="var(--orb-border-subtle)"
                strokeWidth="1"
              />
              <circle cx="155" cy="62" r="3.5" fill={meta.dotColor} />
            </motion.svg>

            <motion.div
              initial={
                shouldReduceMotion
                  ? { opacity: 0 }
                  : { opacity: 0, scale: 0.8, y: 10 }
              }
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={
                shouldReduceMotion
                  ? { duration: 0.2 }
                  : { type: 'spring', stiffness: 300, damping: 24, delay: 0.06 }
              }
              className="absolute flex items-center justify-center"
            >
              <OrbitFoxMascot pose="blink" size="lg" />
            </motion.div>
          </div>

          <motion.div
            initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.36, delay: shouldReduceMotion ? 0 : 0.14, ease: EASE_OUT }}
            className="mt-1 text-center space-y-3 relative z-10"
          >
            <div className="space-y-1">
              <h1 className="text-2xl font-bold tracking-tight text-[var(--orb-text-primary)] font-display">
                Orbit
              </h1>
              <p className="text-xs sm:text-sm font-medium text-[var(--orb-text-muted)]">
                Yörüngeye giriliyor…
              </p>
            </div>

            <div className="w-32 h-1 mx-auto rounded-full bg-[var(--orb-bg-input)] overflow-hidden">
              <motion.div
                initial={{ x: '-100%' }}
                animate={{ x: ready && minElapsed ? '0%' : ['-60%', '60%'] }}
                transition={
                  ready && minElapsed
                    ? { duration: 0.25, ease: EASE_OUT }
                    : { duration: 1.2, repeat: Infinity, repeatType: 'reverse', ease: 'easeInOut' }
                }
                className="h-full w-2/3 rounded-full bg-[var(--orb-accent)]"
              />
            </div>
          </motion.div>

          <div className="fixed bottom-6 right-6" onClick={(e) => e.stopPropagation()}>
            <Button variant="ghost" size="sm" onClick={triggerClose}>
              Geç
            </Button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
