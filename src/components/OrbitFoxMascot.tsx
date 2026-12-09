import { motion, useReducedMotion } from 'motion/react';

export type OrbitFoxPose =
  | 'happy'
  | 'blink'
  | 'curious'
  | 'sleep'
  | 'sad'
  | 'surprised'
  | 'angry'
  | 'excited'
  | 'funny'
  | 'celebrate'
  | 'maintenance'
  | 'orbit';

export type OrbitFoxSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';

const SIZE_CLASSES: Record<OrbitFoxSize, string> = {
  xs: 'w-7 h-7',
  sm: 'w-10 h-10',
  md: 'w-16 h-16',
  lg: 'w-24 h-24',
  xl: 'w-32 h-32',
  '2xl': 'w-40 h-40',
};

export function OrbitFoxMascot({
  pose = 'happy',
  size = 'lg',
  className = '',
  label,
}: {
  pose?: OrbitFoxPose;
  size?: OrbitFoxSize;
  className?: string;
  label?: string;
}) {
  const shouldReduceMotion = useReducedMotion();
  const animateEyes =
    !shouldReduceMotion &&
    (pose === 'happy' || pose === 'blink' || pose === 'curious' || pose === 'orbit');
  const floatBody =
    !shouldReduceMotion && (pose === 'orbit' || pose === 'celebrate' || pose === 'excited');

  const sizeClass = SIZE_CLASSES[size];

  const tailAnimation = shouldReduceMotion
    ? undefined
    : pose === 'excited' || pose === 'celebrate'
      ? { rotate: [0, 11, -7, 10, 0] }
      : pose === 'sleep'
        ? { rotate: [0, 2, 0] }
        : { rotate: [0, 5, -3, 0] };

  const earLeftAnim = shouldReduceMotion
    ? undefined
    : pose === 'curious' || pose === 'surprised'
      ? { rotate: [0, -7, 0] }
      : pose === 'blink' || pose === 'happy'
        ? { rotate: [0, -3, 0] }
        : undefined;

  const earRightAnim = shouldReduceMotion
    ? undefined
    : pose === 'curious'
      ? { rotate: [0, 8, 0] }
      : pose === 'blink' || pose === 'happy'
        ? { rotate: [0, 3, 0] }
        : undefined;

  return (
    <motion.div
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      animate={
        floatBody
          ? { y: [0, -5, 0] }
          : pose === 'sad' && !shouldReduceMotion
            ? { y: [0, 1.5, 0] }
            : undefined
      }
      transition={
        floatBody
          ? { duration: 3.2, repeat: Infinity, ease: 'easeInOut' }
          : { duration: 3.6, repeat: Infinity, ease: 'easeInOut' }
      }
      className={`relative inline-flex items-center justify-center select-none shrink-0 ${sizeClass} ${className}`}
    >
      <svg viewBox="0 0 120 120" fill="none" className="w-full h-full overflow-visible">
        <defs>
          <linearGradient id="orbFoxFur" x1="28" y1="20" x2="94" y2="104" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FB923C" />
            <stop offset="55%" stopColor="#F97316" />
            <stop offset="100%" stopColor="#EA580C" />
          </linearGradient>
          <linearGradient id="orbFoxEarInner" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#312E81" />
            <stop offset="100%" stopColor="#1E1B4B" />
          </linearGradient>
          <linearGradient id="orbFoxRing" x1="12" y1="30" x2="108" y2="90" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#818CF8" />
            <stop offset="100%" stopColor="#38BDF8" />
          </linearGradient>
        </defs>

        {/* Orbital background ring for orbit / celebrate / maintenance */}
        {(pose === 'orbit' || pose === 'celebrate' || pose === 'happy' || pose === 'blink') && (
          <ellipse
            cx="60"
            cy="68"
            rx="51"
            ry="18"
            transform="rotate(-16 60 68)"
            stroke="url(#orbFoxRing)"
            strokeOpacity={pose === 'orbit' ? '0.85' : '0.42'}
            strokeWidth={pose === 'orbit' ? '2.4' : '1.6'}
            strokeDasharray={pose === 'orbit' ? undefined : '4 5'}
          />
        )}

        {/* Orbiting star dots */}
        {pose === 'orbit' && (
          <>
            <circle cx="15" cy="48" r="3" fill="#38BDF8" />
            <circle cx="105" cy="76" r="2.5" fill="#A5B4FC" />
            <path d="M98 22L100 26L104 28L100 30L98 34L96 30L92 28L96 26Z" fill="#FDE68A" />
          </>
        )}

        {/* Celebrate sparkles */}
        {(pose === 'celebrate' || pose === 'excited') && (
          <>
            <path d="M18 24L20 28L24 30L20 32L18 36L16 32L12 30L16 28Z" fill="#FACC15" />
            <path d="M101 22L103 26L107 28L103 30L101 34L99 30L95 28L99 26Z" fill="#38BDF8" />
            <circle cx="24" cy="46" r="2.2" fill="#F472B6" />
            <circle cx="98" cy="48" r="2.2" fill="#34D399" />
          </>
        )}

        {/* Bushy Tail */}
        <motion.g
          style={{ transformOrigin: '78px 88px' }}
          animate={tailAnimation}
          transition={{ duration: pose === 'excited' || pose === 'celebrate' ? 1.4 : 3.2, repeat: Infinity, ease: 'easeInOut' }}
        >
          <path
            d="M78 88C94 86 106 74 103 58C101 49 91 49 87 58C84 65 82 77 73 83Z"
            fill="url(#orbFoxFur)"
            stroke="#9A3412"
            strokeWidth="1.5"
          />
          <path
            d="M93 52C98 51 103 55 103 61C99 63 94 61 91 57Z"
            fill="#FFF7ED"
          />
        </motion.g>

        {/* Body */}
        <path
          d="M40 78C38 92 44 102 60 102C76 102 82 92 80 78C78 70 42 70 40 78Z"
          fill="url(#orbFoxFur)"
          stroke="#9A3412"
          strokeWidth="1.5"
        />
        {/* Cream chest fluff */}
        <path
          d="M50 76C50 88 54 96 60 96C66 96 70 88 70 76C65 73 55 73 50 76Z"
          fill="#FFF7ED"
        />

        {/* Paws */}
        <ellipse cx="48" cy="99" rx="6" ry="3.8" fill="#1E1B4B" />
        <ellipse cx="72" cy="99" rx="6" ry="3.8" fill="#1E1B4B" />

        {/* Left Ear */}
        <motion.g
          style={{ transformOrigin: '40px 42px' }}
          animate={earLeftAnim}
          transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
        >
          <path
            d="M27 48L22 18C22 16 24 15 26 16L48 31Z"
            fill="url(#orbFoxFur)"
            stroke="#9A3412"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path d="M29 42L26 23L42 33Z" fill="url(#orbFoxEarInner)" />
        </motion.g>

        {/* Right Ear */}
        <motion.g
          style={{ transformOrigin: '80px 42px' }}
          animate={earRightAnim}
          transition={{ duration: 3.1, repeat: Infinity, ease: 'easeInOut' }}
        >
          <path
            d="M93 48L98 18C98 16 96 15 94 16L72 31Z"
            fill="url(#orbFoxFur)"
            stroke="#9A3412"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path d="M91 42L94 23L78 33Z" fill="url(#orbFoxEarInner)" />
        </motion.g>

        {/* Head Silhouette */}
        <path
          d="M25 56C25 38 40 28 60 28C80 28 95 38 95 56C95 72 78 82 60 82C42 82 25 72 25 56Z"
          fill="url(#orbFoxFur)"
          stroke="#9A3412"
          strokeWidth="1.6"
        />

        {/* Forehead dark-indigo cosmic tuft */}
        <path
          d="M55 29L60 36L65 29C63 28 57 28 55 29Z"
          fill="#C2410C"
        />

        {/* Cream Fox Cheeks */}
        <path
          d="M26 57C29 70 43 81 60 81C54 70 42 58 26 57Z"
          fill="#FFF7ED"
        />
        <path
          d="M94 57C91 70 77 81 60 81C66 70 78 58 94 57Z"
          fill="#FFF7ED"
        />

        {/* Maintenance headband & wrench prop */}
        {pose === 'maintenance' && (
          <g>
            <path d="M29 45C44 40 76 40 91 45" stroke="#38BDF8" strokeWidth="4" strokeLinecap="round" />
            <circle cx="60" cy="42" r="4.5" fill="#0F172A" stroke="#38BDF8" strokeWidth="1.8" />
            <circle cx="60" cy="42" r="1.6" fill="#38BDF8" />
            <g transform="translate(86 72) rotate(-25)">
              <rect x="-2.5" y="0" width="5" height="19" rx="2.5" fill="#CBD5E1" stroke="#475569" strokeWidth="1" />
              <path d="M-5 -2C-5 -6 5 -6 5 -2C5 1 2.5 2 2.5 2H-2.5C-2.5 2 -5 1 -5 -2Z" fill="#E2E8F0" stroke="#475569" strokeWidth="1" />
            </g>
          </g>
        )}

        {/* Eyes */}
        {pose === 'sleep' ? (
          <g>
            <path d="M39 55C42 59 48 59 51 55" stroke="#0F172A" strokeWidth="2.6" strokeLinecap="round" />
            <path d="M69 55C72 59 78 59 81 55" stroke="#0F172A" strokeWidth="2.6" strokeLinecap="round" />
            <motion.text
              x="86"
              y="28"
              fill="#818CF8"
              fontSize="11"
              fontWeight="800"
              animate={shouldReduceMotion ? undefined : { y: [28, 22, 28], opacity: [0.65, 1, 0.65] }}
              transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
            >
              z
            </motion.text>
            <motion.text
              x="95"
              y="19"
              fill="#A5B4FC"
              fontSize="13"
              fontWeight="800"
              animate={shouldReduceMotion ? undefined : { y: [19, 12, 19], opacity: [0.45, 1, 0.45] }}
              transition={{ duration: 2.8, repeat: Infinity, delay: 0.4, ease: 'easeInOut' }}
            >
              Z
            </motion.text>
          </g>
        ) : pose === 'funny' ? (
          <g>
            <path d="M39 55C42 50 48 50 51 55" stroke="#0F172A" strokeWidth="2.8" strokeLinecap="round" />
            <circle cx="75" cy="54" r="5" fill="#0F172A" />
            <circle cx="76.5" cy="52.3" r="1.8" fill="#FFFFFF" />
          </g>
        ) : pose === 'angry' ? (
          <g>
            <path d="M37 47L51 52" stroke="#0F172A" strokeWidth="2.8" strokeLinecap="round" />
            <path d="M83 47L69 52" stroke="#0F172A" strokeWidth="2.8" strokeLinecap="round" />
            <circle cx="45" cy="56" r="4.5" fill="#0F172A" />
            <circle cx="75" cy="56" r="4.5" fill="#0F172A" />
            <circle cx="46.4" cy="54.6" r="1.4" fill="#FFFFFF" />
            <circle cx="76.4" cy="54.6" r="1.4" fill="#FFFFFF" />
          </g>
        ) : pose === 'sad' ? (
          <g>
            <path d="M38 51L50 48" stroke="#0F172A" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M82 51L70 48" stroke="#0F172A" strokeWidth="2.2" strokeLinecap="round" />
            <circle cx="45" cy="56" r="4.6" fill="#0F172A" />
            <circle cx="75" cy="56" r="4.6" fill="#0F172A" />
            <circle cx="43.5" cy="54.5" r="1.7" fill="#FFFFFF" />
            <circle cx="73.5" cy="54.5" r="1.7" fill="#FFFFFF" />
            <path d="M40 63C40 65 42 66.5 42 68C42 69 41 70 40 70C39 70 38 69 38 68C38 66.5 40 65 40 63Z" fill="#38BDF8" />
          </g>
        ) : (
          <motion.g
            style={{ transformOrigin: '60px 55px' }}
            animate={
              animateEyes
                ? { scaleY: [1, 1, 1, 0.1, 1, 1, 1, 1] }
                : undefined
            }
            transition={{
              duration: 4.2,
              repeat: Infinity,
              times: [0, 0.44, 0.47, 0.5, 0.53, 0.56, 0.85, 1],
              ease: 'easeInOut',
            }}
          >
            <circle cx="45" cy="55" r={pose === 'surprised' ? 5.6 : 4.8} fill="#0F172A" />
            <circle cx="75" cy="55" r={pose === 'surprised' ? 5.6 : 4.8} fill="#0F172A" />
            <circle cx="46.6" cy="53.2" r="1.8" fill="#FFFFFF" />
            <circle cx="76.6" cy="53.2" r="1.8" fill="#FFFFFF" />
            <circle cx="43.5" cy="56.8" r="0.9" fill="#FFFFFF" opacity="0.7" />
            <circle cx="73.5" cy="56.8" r="0.9" fill="#FFFFFF" opacity="0.7" />
          </motion.g>
        )}

        {/* Curious eyebrow */}
        {pose === 'curious' && (
          <path d="M68 45C72 42 78 42 82 45" stroke="#0F172A" strokeWidth="2.1" strokeLinecap="round" />
        )}

        {/* Nose */}
        <path d="M56 64C56 62 64 62 64 64C64 66.5 61.5 68.5 60 68.5C58.5 68.5 56 66.5 56 64Z" fill="#0F172A" />

        {/* Mouth expression */}
        {pose === 'surprised' ? (
          <circle cx="60" cy="73.5" r="3" fill="#0F172A" />
        ) : pose === 'sad' || pose === 'angry' ? (
          <path d="M54.5 74.5C57 71.5 63 71.5 65.5 74.5" stroke="#0F172A" strokeWidth="2.1" strokeLinecap="round" />
        ) : pose === 'funny' ? (
          <g>
            <path d="M53 71C56.5 74 63.5 74 67 71" stroke="#0F172A" strokeWidth="2" strokeLinecap="round" />
            <path d="M57 73C57 78 63 78 63 73Z" fill="#FB7185" stroke="#0F172A" strokeWidth="1.2" />
          </g>
        ) : pose === 'excited' || pose === 'celebrate' ? (
          <path d="M53 70.5C55.5 76 64.5 76 67 70.5Z" fill="#FB7185" stroke="#0F172A" strokeWidth="1.6" strokeLinejoin="round" />
        ) : pose === 'sleep' ? (
          <circle cx="60" cy="73" r="1.5" fill="#0F172A" />
        ) : (
          <path
            d="M54 71.2C56.5 73.8 59.5 73.5 60 71C60.5 73.5 63.5 73.8 66 71.2"
            stroke="#0F172A"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {/* Subtle Rosy Cheek Tint */}
        {(pose === 'happy' || pose === 'blink' || pose === 'celebrate' || pose === 'excited' || pose === 'funny') && (
          <>
            <ellipse cx="36" cy="63" rx="3.8" ry="2.1" fill="#FB7185" opacity="0.45" />
            <ellipse cx="84" cy="63" rx="3.8" ry="2.1" fill="#FB7185" opacity="0.45" />
          </>
        )}

        {/* Orbit Badge / Collar Charm */}
        <circle cx="60" cy="84" r="3.4" fill="#6366F1" stroke="#FFFFFF" strokeWidth="1.1" />
      </svg>
    </motion.div>
  );
}

export function OrbitDefaultFoxAvatar({
  size = 'md',
  className = '',
}: {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}) {
  const boxSize =
    size === 'xs'
      ? 'w-6 h-6'
      : size === 'sm'
        ? 'w-8 h-8'
        : size === 'lg'
          ? 'w-14 h-14'
          : size === 'xl'
            ? 'w-20 h-20'
            : 'w-10 h-10';

  return (
    <span
      className={`${boxSize} rounded-full inline-flex items-center justify-center overflow-hidden bg-gradient-to-br from-indigo-600/35 via-orange-500/25 to-slate-900/90 border border-[var(--orb-border-subtle)] shrink-0 ${className}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 64 64" fill="none" className="w-full h-full">
        <path d="M16 29L13 11L28 21Z" fill="#F97316" />
        <path d="M48 29L51 11L36 21Z" fill="#F97316" />
        <path d="M17 26L15 15L25 22Z" fill="#1E1B4B" />
        <path d="M47 26L49 15L39 22Z" fill="#1E1B4B" />
        <circle cx="32" cy="37" r="18" fill="#F97316" />
        <path d="M14 38C17 48 25 55 32 55C29 47 22 40 14 38Z" fill="#FFF7ED" />
        <path d="M50 38C47 48 39 55 32 55C35 47 42 40 50 38Z" fill="#FFF7ED" />
        <circle cx="25" cy="35" r="2.7" fill="#0F172A" />
        <circle cx="39" cy="35" r="2.7" fill="#0F172A" />
        <circle cx="25.8" cy="34" r="1" fill="#FFFFFF" />
        <circle cx="39.8" cy="34" r="1" fill="#FFFFFF" />
        <path d="M29.5 42C29.5 40.5 34.5 40.5 34.5 42C34.5 43.5 32.8 45 32 45C31.2 45 29.5 43.5 29.5 42Z" fill="#0F172A" />
        <path d="M28 47.5C30 49.5 34 49.5 36 47.5" stroke="#0F172A" strokeWidth="1.7" strokeLinecap="round" />
      </svg>
    </span>
  );
}

export function OrbitBotAvatar({
  size = 'md',
}: {
  size?: 'xs' | 'sm' | 'md' | 'lg';
}) {
  const boxSize =
    size === 'xs'
      ? 'w-6 h-6'
      : size === 'sm'
        ? 'w-8 h-8'
        : size === 'lg'
          ? 'w-12 h-12'
          : 'w-10 h-10';
  return (
    <span
      className={`${boxSize} rounded-full inline-flex items-center justify-center overflow-hidden bg-gradient-to-br from-[var(--orb-accent)] to-indigo-950 ring-2 ring-[var(--orb-accent-soft)] shrink-0`}
      title="Orbit Bot"
    >
      <OrbitDefaultFoxAvatar size={size} className="border-0 bg-transparent" />
    </span>
  );
}
