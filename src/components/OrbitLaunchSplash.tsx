import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, Check, Lock } from 'lucide-react';
import { OrbitLogo } from './OrbitLogo.tsx';

const ORBIT_LETTERS = ['O', 'R', 'B', 'I', 'T'];

interface OrbitLaunchSplashProps {
  authLoading?: boolean;
  onComplete?: () => void;
  showSkip?: boolean;
}

export function OrbitLaunchSplash({
  authLoading = false,
  onComplete,
  showSkip = false,
}: OrbitLaunchSplashProps) {
  const [phase, setPhase] = useState<0 | 1 | 2>(0);

  useEffect(() => {
    const t1 = window.setTimeout(() => setPhase(1), 320);
    const t2 = window.setTimeout(() => setPhase(2), 700);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, []);

  useEffect(() => {
    if (!onComplete || authLoading) return;
    const tDone = window.setTimeout(() => {
      onComplete();
    }, 1180);
    return () => window.clearTimeout(tDone);
  }, [authLoading, onComplete]);

  useEffect(() => {
    if (!showSkip || !onComplete) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onComplete();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showSkip, onComplete]);

  const progressScale = phase === 0 ? 0.36 : phase === 1 || authLoading ? 0.74 : 1;

  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.015 }}
      transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-[#080911] text-[#F8FAFC] select-none px-6"
      role="status"
      aria-live="polite"
      aria-label="ORBIT başlatılıyor"
    >
      {/* Subtle Radial Vignette */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 45%, rgba(124, 58, 237, 0.14) 0%, rgba(56, 189, 248, 0.05) 32%, rgba(8, 9, 17, 0.98) 72%)',
        }}
      />

      {/* Precision SVG Orbital Geometry (GPU-composited draw & rotation) */}
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden="true">
        <svg
          viewBox="0 0 360 360"
          className="w-[290px] h-[290px] sm:w-[370px] sm:h-[370px] overflow-visible"
        >
          <motion.circle
            cx="180"
            cy="180"
            r="164"
            fill="none"
            stroke="rgba(255,255,255,0.06)"
            strokeWidth="1"
            initial={{ pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
          />
          <motion.circle
            cx="180"
            cy="180"
            r="122"
            fill="none"
            stroke="rgba(168,85,247,0.22)"
            strokeWidth="1"
            strokeDasharray="4 6"
            initial={{ scale: 0.85, opacity: 0 }}
            animate={{ scale: 1, opacity: 1, rotate: 360 }}
            transition={{
              scale: { duration: 0.5, ease: [0.16, 1, 0.3, 1] },
              opacity: { duration: 0.4 },
              rotate: { duration: 28, repeat: Infinity, ease: 'linear' },
            }}
            style={{ transformOrigin: '180px 180px' }}
          />
          <motion.g
            animate={{ rotate: 360 }}
            transition={{ duration: 12, repeat: Infinity, ease: 'linear' }}
            style={{ transformOrigin: '180px 180px' }}
          >
            <circle cx="180" cy="16" r="3" fill="#38BDF8" />
          </motion.g>
          <motion.g
            animate={{ rotate: -360 }}
            transition={{ duration: 18, repeat: Infinity, ease: 'linear' }}
            style={{ transformOrigin: '180px 180px' }}
          >
            <circle cx="180" cy="58" r="2.2" fill="#C084FC" />
          </motion.g>
        </svg>
      </div>

      {/* Focal Centerpiece */}
      <div className="relative z-10 flex flex-col items-center text-center max-w-sm w-full">
        <motion.div
          initial={{ opacity: 0, scale: 0.8, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
          className="mb-5"
        >
          <OrbitLogo size={68} animated />
        </motion.div>

        <div className="overflow-hidden py-0.5" aria-label="ORBIT">
          <div className="flex items-center justify-center gap-2">
            {ORBIT_LETTERS.map((letter, idx) => (
              <motion.span
                key={letter}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.34,
                  delay: 0.1 + idx * 0.045,
                  ease: [0.16, 1, 0.3, 1],
                }}
                className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#F8FAFC]"
              >
                {letter}
              </motion.span>
            ))}
          </div>
        </div>

        <motion.p
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32, delay: 0.34, ease: [0.16, 1, 0.3, 1] }}
          className="mt-1.5 text-xs text-[#A1A1B5] font-medium"
        >
          Topluluk, ses ve gerçek zamanlı iletişim evreni
        </motion.p>

        {/* Launch Progress */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32, delay: 0.4, ease: [0.16, 1, 0.3, 1] }}
          className="mt-7 w-full max-w-[260px] space-y-2.5"
        >
          <div className="h-1 w-full rounded-full bg-white/10 overflow-hidden">
            <motion.div
              initial={{ scaleX: 0 }}
              animate={{ scaleX: progressScale }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              style={{ transformOrigin: 'left center' }}
              className="h-full w-full rounded-full bg-gradient-to-r from-[#7C3AED] to-[#38BDF8]"
            />
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px] text-[#A1A1B5]">
            <span className="inline-flex items-center gap-1.5">
              <Lock className="w-3 h-3 text-emerald-400" />
              <span>
                {phase === 0 && 'Bağlantı hazırlanıyor'}
                {phase === 1 && 'Oturum doğrulanıyor'}
                {phase === 2 && (authLoading ? 'Hesap verileri alınıyor' : 'Yörüngeye giriş hazır')}
              </span>
            </span>
            <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[#C084FC]">
              {phase >= 2 && !authLoading && <Check className="w-3 h-3 text-emerald-400" />}
              {phase === 0 ? '36%' : phase === 1 || authLoading ? '74%' : '100%'}
            </span>
          </div>
        </motion.div>
      </div>

      {showSkip && onComplete && (
        <motion.button
          type="button"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.25, duration: 0.2 }}
          onClick={onComplete}
          className="absolute bottom-6 right-6 z-20 inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-xl border border-white/10 bg-white/[0.04] hover:bg-white/[0.08] text-xs font-semibold text-[#A1A1B5] hover:text-white transition-colors"
        >
          <span>Geç</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </motion.button>
      )}
    </motion.div>
  );
}

export function OrbitIntroGate({
  authLoading = false,
  children,
}: {
  authLoading?: boolean;
  children: React.ReactNode;
}) {
  const [dismissed, setDismissed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    const reduced =
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ||
      document.documentElement.classList.contains('reduce-motion');
    if (reduced) return true;
    try {
      return window.sessionStorage.getItem('orbit_intro_played') === '1';
    } catch {
      return false;
    }
  });

  const handleComplete = () => {
    try {
      window.sessionStorage.setItem('orbit_intro_played', '1');
    } catch {
      // Ignore storage failures
    }
    setDismissed(true);
  };

  return (
    <>
      {children}
      <AnimatePresence>
        {!dismissed && (
          <OrbitLaunchSplash authLoading={authLoading} showSkip onComplete={handleComplete} />
        )}
      </AnimatePresence>
    </>
  );
}
