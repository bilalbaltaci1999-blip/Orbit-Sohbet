import React, {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';

import {
  AnimatePresence,
  motion,
  useReducedMotion,
} from 'motion/react';

import {
  ArrowRight,
  Check,
  Lock,
} from 'lucide-react';

import { OrbitLogo } from './OrbitLogo.tsx';

/* =========================================================
   CONFIGURATION
   ========================================================= */

const ORBIT_LETTERS = ['O', 'R', 'B', 'I', 'T'] as const;

const INTRO_STORAGE_KEY = 'orbit_intro_played';

const ANIMATION_TIMINGS = {
  firstPhase: 320,
  secondPhase: 700,
  completion: 1180,
};

/* =========================================================
   TYPES
   ========================================================= */

interface OrbitLaunchSplashProps {
  authLoading?: boolean;
  onComplete?: () => void;
  showSkip?: boolean;
}

/* =========================================================
   ORBIT LAUNCH SPLASH
   ========================================================= */

export function OrbitLaunchSplash({
  authLoading = false,
  onComplete,
  showSkip = false,
}: OrbitLaunchSplashProps) {
  const [phase, setPhase] = useState<0 | 1 | 2>(0);

  const prefersReducedMotion = useReducedMotion();

  /* -------------------------------------------------------
     PHASE ANIMATION
     ------------------------------------------------------- */

  useEffect(() => {
    if (prefersReducedMotion) {
      setPhase(2);
      return;
    }

    const firstTimer = window.setTimeout(() => {
      setPhase(1);
    }, ANIMATION_TIMINGS.firstPhase);

    const secondTimer = window.setTimeout(() => {
      setPhase(2);
    }, ANIMATION_TIMINGS.secondPhase);

    return () => {
      window.clearTimeout(firstTimer);
      window.clearTimeout(secondTimer);
    };
  }, [prefersReducedMotion]);

  /* -------------------------------------------------------
     AUTOMATIC COMPLETION
     ------------------------------------------------------- */

  useEffect(() => {
    if (!onComplete || authLoading) {
      return;
    }

    const completionTimer = window.setTimeout(() => {
      onComplete();
    }, ANIMATION_TIMINGS.completion);

    return () => {
      window.clearTimeout(completionTimer);
    };
  }, [authLoading, onComplete]);

  /* -------------------------------------------------------
     KEYBOARD SHORTCUTS
     ------------------------------------------------------- */

  useEffect(() => {
    if (!showSkip || !onComplete) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.key === 'Escape' ||
        event.key === 'Enter'
      ) {
        event.preventDefault();
        onComplete();
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [showSkip, onComplete]);

  /* -------------------------------------------------------
     PROGRESS
     ------------------------------------------------------- */

  const progress = useMemo(() => {
    if (authLoading) {
      return {
        percentage: 74,
        scale: 0.74,
        message: 'Hesap verileri alınıyor',
        complete: false,
      };
    }

    if (phase === 0) {
      return {
        percentage: 36,
        scale: 0.36,
        message: 'Bağlantı hazırlanıyor',
        complete: false,
      };
    }

    if (phase === 1) {
      return {
        percentage: 74,
        scale: 0.74,
        message: 'Oturum doğrulanıyor',
        complete: false,
      };
    }

    return {
      percentage: 100,
      scale: 1,
      message: 'Yörüngeye giriş hazır',
      complete: true,
    };
  }, [phase, authLoading]);

  const handleSkip = useCallback(() => {
    onComplete?.();
  }, [onComplete]);

  /* -------------------------------------------------------
     RENDER
     ------------------------------------------------------- */

  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{
        opacity: 0,
        scale: 1.015,
      }}
      transition={{
        duration: prefersReducedMotion ? 0 : 0.32,
        ease: [0.16, 1, 0.3, 1],
      }}
      className="
        fixed inset-0 z-[100]
        flex flex-col items-center justify-center
        overflow-hidden
        bg-[#080911]
        text-[#F8FAFC]
        select-none
        px-6
      "
      role="status"
      aria-live="polite"
      aria-label="ORBIT başlatılıyor"
    >

      {/* BACKGROUND */}

      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: `
            radial-gradient(
              circle at 50% 45%,
              rgba(124, 58, 237, 0.16) 0%,
              rgba(56, 189, 248, 0.05) 32%,
              rgba(8, 9, 17, 0.98) 72%
            )
          `,
        }}
      />

      {/* BACKGROUND ORBITAL GEOMETRY */}

      <div
        className="
          pointer-events-none
          absolute inset-0
          flex items-center justify-center
        "
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 360 360"
          className="
            w-[290px] h-[290px]
            sm:w-[370px] sm:h-[370px]
            overflow-visible
          "
        >

          <motion.circle
            cx="180"
            cy="180"
            r="164"
            fill="none"
            stroke="rgba(255,255,255,0.06)"
            strokeWidth="1"
            initial={{
              pathLength: 0,
              opacity: 0,
            }}
            animate={{
              pathLength: 1,
              opacity: 1,
            }}
            transition={{
              duration: prefersReducedMotion ? 0 : 0.65,
              ease: [0.16, 1, 0.3, 1],
            }}
          />

          <motion.circle
            cx="180"
            cy="180"
            r="122"
            fill="none"
            stroke="rgba(168,85,247,0.22)"
            strokeWidth="1"
            strokeDasharray="4 6"
            initial={{
              scale: 0.85,
              opacity: 0,
            }}
            animate={{
              scale: 1,
              opacity: 1,
              rotate: prefersReducedMotion ? 0 : 360,
            }}
            transition={{
              scale: {
                duration: 0.5,
              },
              opacity: {
                duration: 0.4,
              },
              rotate: {
                duration: 28,
                repeat: Infinity,
                ease: 'linear',
              },
            }}
            style={{
              transformOrigin: '180px 180px',
            }}
          />

          <motion.g
            animate={{
              rotate: prefersReducedMotion ? 0 : 360,
            }}
            transition={{
              duration: 12,
              repeat: Infinity,
              ease: 'linear',
            }}
            style={{
              transformOrigin: '180px 180px',
            }}
          >
            <circle
              cx="180"
              cy="16"
              r="3"
              fill="#38BDF8"
            />
          </motion.g>

          <motion.g
            animate={{
              rotate: prefersReducedMotion ? 0 : -360,
            }}
            transition={{
              duration: 18,
              repeat: Infinity,
              ease: 'linear',
            }}
            style={{
              transformOrigin: '180px 180px',
            }}
          >
            <circle
              cx="180"
              cy="58"
              r="2.2"
              fill="#C084FC"
            />
          </motion.g>

        </svg>
      </div>

      {/* MAIN CONTENT */}

      <div
        className="
          relative z-10
          flex flex-col
          items-center
          text-center
          max-w-sm
          w-full
        "
      >

        {/* LOGO */}

        <motion.div
          initial={{
            opacity: 0,
            scale: 0.8,
            y: 8,
          }}
          animate={{
            opacity: 1,
            scale: 1,
            y: 0,
          }}
          transition={{
            duration: 0.42,
            ease: [0.16, 1, 0.3, 1],
          }}
          className="mb-5"
        >
          <OrbitLogo
            size={68}
            animated
          />
        </motion.div>

        {/* BRAND NAME */}

        <div
          className="overflow-hidden py-0.5"
          aria-label="ORBIT"
        >
          <div className="flex items-center justify-center gap-2">

            {ORBIT_LETTERS.map((letter, index) => (
              <motion.span
                key={letter}
                initial={{
                  opacity: 0,
                  y: 18,
                }}
                animate={{
                  opacity: 1,
                  y: 0,
                }}
                transition={{
                  duration: 0.34,
                  delay: prefersReducedMotion
                    ? 0
                    : 0.1 + index * 0.045,
                  ease: [0.16, 1, 0.3, 1],
                }}
                className="
                  font-display
                  text-3xl
                  sm:text-4xl
                  font-extrabold
                  tracking-tight
                  text-[#F8FAFC]
                "
              >
                {letter}
              </motion.span>
            ))}

          </div>
        </div>

        {/* DESCRIPTION */}

        <motion.p
          initial={{
            opacity: 0,
            y: 6,
          }}
          animate={{
            opacity: 1,
            y: 0,
          }}
          transition={{
            duration: 0.32,
            delay: 0.34,
          }}
          className="
            mt-1.5
            text-xs
            text-[#A1A1B5]
            font-medium
          "
        >
          Topluluk, ses ve gerçek zamanlı iletişim evreni
        </motion.p>

        {/* PROGRESS */}

        <motion.div
          initial={{
            opacity: 0,
            y: 8,
          }}
          animate={{
            opacity: 1,
            y: 0,
          }}
          transition={{
            duration: 0.32,
            delay: 0.4,
          }}
          className="
            mt-7
            w-full
            max-w-[260px]
            space-y-2.5
          "
        >

          {/* PROGRESS BAR */}

          <div className="
            h-1
            w-full
            rounded-full
            bg-white/10
            overflow-hidden
          ">
            <motion.div
              initial={{
                scaleX: 0,
              }}
              animate={{
                scaleX: progress.scale,
              }}
              transition={{
                duration: 0.45,
                ease: [0.16, 1, 0.3, 1],
              }}
              style={{
                transformOrigin: 'left center',
              }}
              className="
                h-full
                w-full
                rounded-full
                bg-gradient-to-r
                from-[#7C3AED]
                via-[#A855F7]
                to-[#38BDF8]
              "
            />
          </div>

          {/* PROGRESS INFORMATION */}

          <div className="
            flex
            items-center
            justify-between
            gap-2
            text-[11px]
            text-[#A1A1B5]
          ">

            <span className="
              inline-flex
              items-center
              gap-1.5
            ">
              <Lock className="
                w-3
                h-3
                text-emerald-400
              " />

              <span>
                {progress.message}
              </span>
            </span>

            <span className="
              inline-flex
              items-center
              gap-1
              font-mono
              tabular-nums
              text-[#C084FC]
            ">

              {progress.complete && (
                <Check className="
                  w-3
                  h-3
                  text-emerald-400
                " />
              )}

              {progress.percentage}%

            </span>

          </div>

        </motion.div>

      </div>

      {/* SKIP BUTTON */}

      {showSkip && onComplete && (
        <motion.button
          type="button"
          initial={{
            opacity: 0,
          }}
          animate={{
            opacity: 1,
          }}
          transition={{
            delay: 0.25,
            duration: 0.2,
          }}
          onClick={handleSkip}
          className="
            absolute
            bottom-6
            right-6
            z-20
            inline-flex
            items-center
            gap-1.5
            min-h-[40px]
            px-4
            py-2
            rounded-xl
            border
            border-white/10
            bg-white/[0.04]
            hover:bg-white/[0.08]
            text-xs
            font-semibold
            text-[#A1A1B5]
            hover:text-white
            transition-colors
            focus-visible:outline-none
            focus-visible:ring-2
            focus-visible:ring-violet-500
          "
        >

          <span>Geç</span>

          <ArrowRight className="w-3.5 h-3.5" />

        </motion.button>
      )}

    </motion.div>
  );
}

/* =========================================================
   ORBIT INTRO GATE
   ========================================================= */

export function OrbitIntroGate({
  authLoading = false,
  children,
}: {
  authLoading?: boolean;
  children: React.ReactNode;
}) {
  const [dismissed, setDismissed] = useState<boolean>(() => {

    if (typeof window === 'undefined') {
      return true;
    }

    const reducedMotion = window.matchMedia?.(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    const customReducedMotion =
      document.documentElement.classList.contains('reduce-motion');

    if (reducedMotion || customReducedMotion) {
      return true;
    }

    try {
      return (
        window.sessionStorage.getItem(INTRO_STORAGE_KEY) === '1'
      );
    } catch {
      return false;
    }
  });

  /* -------------------------------------------------------
     COMPLETE INTRO
     ------------------------------------------------------- */

  const handleComplete = useCallback(() => {

    try {
      window.sessionStorage.setItem(
        INTRO_STORAGE_KEY,
        '1'
      );
    } catch {
      // Storage unavailable: continue without persistence.
    }

    setDismissed(true);

  }, []);

  /* -------------------------------------------------------
     INTRO VISIBILITY
     ------------------------------------------------------- */

  return (
    <>
      {children}

      <AnimatePresence mode="wait">

        {!dismissed && (
          <OrbitLaunchSplash
            key="orbit-launch-splash"
            authLoading={authLoading}
            showSkip
            onComplete={handleComplete}
          />
        )}

      </AnimatePresence>
    </>
  );
}
