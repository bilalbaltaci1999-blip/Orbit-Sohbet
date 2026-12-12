import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  ORBIT_BADGE_DEFINITIONS,
  type OrbitBadgeId,
} from '../lib/orbitBadges';

export type OrbitBadgeSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const SIZE_MAP: Record<OrbitBadgeSize, string> = {
  xs: 'w-4 h-4',
  sm: 'w-5 h-5',
  md: 'w-7 h-7',
  lg: 'w-11 h-11',
  xl: 'w-16 h-16',
};

export function OrbitBadgeEmblem({
  badgeId,
  size = 'sm',
  animated = true,
  className = '',
}: {
  badgeId: OrbitBadgeId;
  size?: OrbitBadgeSize;
  animated?: boolean;
  className?: string;
}) {
  const prefersReducedMotion = useReducedMotion();
  const shouldAnimate = animated && !prefersReducedMotion;
  const sizeCls = SIZE_MAP[size];

  switch (badgeId) {
    case 'founding_beta':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={`${sizeCls} shrink-0 ${className}`} aria-hidden="true">
          <defs>
            <linearGradient id="orb-fb-grad" x1="8" y1="6" x2="40" y2="42" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FDE68A" />
              <stop offset="50%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#D97706" />
            </linearGradient>
          </defs>
          <circle cx="24" cy="24" r="15" stroke="url(#orb-fb-grad)" strokeWidth="2.8" />
          <motion.g
            animate={shouldAnimate ? { rotate: [-22, -14, -22] } : undefined}
            transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
            style={{ originX: '24px', originY: '24px' }}
          >
            <ellipse
              cx="24"
              cy="24"
              rx="21"
              ry="7.5"
              transform="rotate(-22 24 24)"
              stroke="#FEF08A"
              strokeWidth="2.2"
            />
          </motion.g>
          <motion.circle
            cx="24"
            cy="24"
            r="5.2"
            fill="#FBBF24"
            animate={shouldAnimate ? { scale: [1, 1.16, 1] } : undefined}
            transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
          />
          <circle cx="37.5" cy="13.5" r="2.6" fill="#FEF08A" />
        </svg>
      );

    case 'open_beta':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={`${sizeCls} shrink-0 ${className}`} aria-hidden="true">
          <defs>
            <linearGradient id="orb-ob-grad" x1="6" y1="6" x2="42" y2="42" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#818CF8" />
              <stop offset="100%" stopColor="#38BDF8" />
            </linearGradient>
          </defs>
          <circle cx="24" cy="24" r="15" stroke="url(#orb-ob-grad)" strokeWidth="2.8" />
          <motion.ellipse
            cx="24"
            cy="24"
            rx="20.5"
            ry="7.5"
            transform="rotate(-24 24 24)"
            stroke="#38BDF8"
            strokeWidth="2"
            animate={shouldAnimate ? { opacity: [0.7, 1, 0.7] } : undefined}
            transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
          />
          <circle cx="24" cy="24" r="4.8" fill="#818CF8" />
          <circle cx="36" cy="14" r="2.2" fill="#BAE6FD" />
        </svg>
      );

    case 'orbit_nova':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={`${sizeCls} shrink-0 ${className}`} aria-hidden="true">
          <defs>
            <linearGradient id="orb-nova-grad" x1="6" y1="6" x2="42" y2="42" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#E879F9" />
              <stop offset="50%" stopColor="#A855F7" />
              <stop offset="100%" stopColor="#22D3EE" />
            </linearGradient>
          </defs>
          <motion.circle
            cx="24"
            cy="24"
            r="19"
            stroke="url(#orb-nova-grad)"
            strokeWidth="1.8"
            strokeDasharray="6 4"
            animate={shouldAnimate ? { rotate: 360 } : undefined}
            transition={{ duration: 14, repeat: Infinity, ease: 'linear' }}
            style={{ originX: '24px', originY: '24px' }}
          />
          <motion.path
            d="M24 7L29.5 18.5L41 24L29.5 29.5L24 41L18.5 29.5L7 24L18.5 18.5L24 7Z"
            fill="url(#orb-nova-grad)"
            stroke="#F5D0FE"
            strokeWidth="1.4"
            animate={shouldAnimate ? { scale: [0.94, 1.05, 0.94] } : undefined}
            transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
            style={{ originX: '24px', originY: '24px' }}
          />
          <circle cx="24" cy="24" r="3.6" fill="#FFFFFF" />
        </svg>
      );

    case 'bug_hunter_silver':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={`${sizeCls} shrink-0 ${className}`} aria-hidden="true">
          <defs>
            <linearGradient id="orb-bhs-grad" x1="10" y1="6" x2="38" y2="42" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#F8FAFC" />
              <stop offset="50%" stopColor="#94A3B8" />
              <stop offset="100%" stopColor="#475569" />
            </linearGradient>
          </defs>
          <path
            d="M24 5L39 11V23C39 32.5 32.6 40 24 43C15.4 40 9 32.5 9 23V11L24 5Z"
            fill="#1E293B"
            stroke="url(#orb-bhs-grad)"
            strokeWidth="2.6"
          />
          <motion.g
            animate={shouldAnimate ? { opacity: [0.8, 1, 0.8] } : undefined}
            transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
          >
            <ellipse cx="24" cy="26" rx="5.5" ry="7" fill="#CBD5E1" />
            <circle cx="24" cy="17.5" r="3" fill="#E2E8F0" />
            <path d="M18.5 22L14 19M29.5 22L34 19M18 27H13M30 27H35M19 31.5L15 34.5M29 31.5L33 34.5" stroke="#93C5FD" strokeWidth="2" strokeLinecap="round" />
            <path d="M24 19.5V32.5" stroke="#334155" strokeWidth="1.6" strokeLinecap="round" />
          </motion.g>
          <motion.circle
            cx="33.5"
            cy="14"
            r="2"
            fill="#60A5FA"
            animate={shouldAnimate ? { scale: [0.7, 1.35, 0.7], opacity: [0.4, 1, 0.4] } : undefined}
            transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
          />
        </svg>
      );

    case 'bug_hunter_gold':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={`${sizeCls} shrink-0 ${className}`} aria-hidden="true">
          <defs>
            <linearGradient id="orb-bhg-grad" x1="8" y1="4" x2="40" y2="44" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FEF08A" />
              <stop offset="50%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#B45309" />
            </linearGradient>
          </defs>
          <path
            d="M24 4.5L39.5 11V23C39.5 33 33 40.5 24 43.5C15 40.5 8.5 33 8.5 23V11L24 4.5Z"
            fill="#2B1C06"
            stroke="url(#orb-bhg-grad)"
            strokeWidth="2.8"
          />
          <motion.path
            d="M17 13.5L20 10.5L24 13L28 10.5L31 13.5"
            stroke="#FDE68A"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            animate={shouldAnimate ? { y: [0, -1, 0] } : undefined}
            transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
          />
          <ellipse cx="24" cy="26.5" rx="6" ry="7.2" fill="url(#orb-bhg-grad)" />
          <circle cx="24" cy="18" r="3.2" fill="#FEF08A" />
          <path d="M18 22.5L13.5 19.5M30 22.5L34.5 19.5M17.5 27.5H12.5M30.5 27.5H35.5M19 32.5L15 35.5M29 32.5L33 35.5" stroke="#FBBF24" strokeWidth="2.1" strokeLinecap="round" />
          <path d="M24 20V33" stroke="#78350F" strokeWidth="1.8" strokeLinecap="round" />
          <motion.circle
            cx="34"
            cy="13"
            r="2.2"
            fill="#FEF9C3"
            animate={shouldAnimate ? { scale: [0.8, 1.4, 0.8], opacity: [0.5, 1, 0.5] } : undefined}
            transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
          />
        </svg>
      );

    case 'orbit_booster':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={`${sizeCls} shrink-0 ${className}`} aria-hidden="true">
          <defs>
            <linearGradient id="orb-boost-grad" x1="12" y1="6" x2="36" y2="42" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#F9A8D4" />
              <stop offset="50%" stopColor="#EC4899" />
              <stop offset="100%" stopColor="#9333EA" />
            </linearGradient>
          </defs>
          <polygon
            points="24,5 39,14 39,34 24,43 9,34 9,14"
            fill="#270F25"
            stroke="url(#orb-boost-grad)"
            strokeWidth="2.6"
          />
          <motion.g
            animate={shouldAnimate ? { y: [1.5, -2, 1.5] } : undefined}
            transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
          >
            <path d="M16.5 29L24 21.5L31.5 29" stroke="#F472B6" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M16.5 21.5L24 14L31.5 21.5" stroke="#FDF2F8" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          </motion.g>
          <circle cx="24" cy="34.5" r="2.2" fill="#F9A8D4" />
        </svg>
      );

    case 'orbit_moderator':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={`${sizeCls} shrink-0 ${className}`} aria-hidden="true">
          <defs>
            <linearGradient id="orb-mod-grad" x1="8" y1="6" x2="40" y2="42" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#6EE7B7" />
              <stop offset="50%" stopColor="#10B981" />
              <stop offset="100%" stopColor="#047857" />
            </linearGradient>
          </defs>
          <path
            d="M24 5L39 10.5V22.5C39 32.5 32.5 40 24 43.5C15.5 40 9 32.5 9 22.5V10.5L24 5Z"
            fill="#06281E"
            stroke="url(#orb-mod-grad)"
            strokeWidth="2.8"
          />
          <motion.circle
            cx="24"
            cy="23.5"
            r="8.5"
            stroke="#34D399"
            strokeWidth="2"
            animate={shouldAnimate ? { scale: [0.95, 1.07, 0.95] } : undefined}
            transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
            style={{ originX: '24px', originY: '23.5px' }}
          />
          <path
            d="M19.5 23.8L22.6 26.9L29 20.5"
            stroke="#ECFDF5"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'quest_completed':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={`${sizeCls} shrink-0 ${className}`} aria-hidden="true">
          <defs>
            <linearGradient id="orb-quest-grad" x1="8" y1="6" x2="40" y2="42" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#5EEAD4" />
              <stop offset="55%" stopColor="#14B8A6" />
              <stop offset="100%" stopColor="#FBBF24" />
            </linearGradient>
          </defs>
          <circle cx="24" cy="24" r="17" fill="#0B2226" stroke="url(#orb-quest-grad)" strokeWidth="2.6" />
          <path
            d="M13 28C11.5 24 12 18.5 15.5 15M35 28C36.5 24 36 18.5 32.5 15"
            stroke="#FBBF24"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <motion.path
            d="M17 24.5L21.8 29.3L31.5 19"
            stroke="#99F6E4"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            animate={shouldAnimate ? { pathLength: [0.85, 1, 0.85] } : undefined}
            transition={{ duration: 2.5, repeat: Infinity, ease: 'easeInOut' }}
          />
          <motion.circle
            cx="24"
            cy="11"
            r="2.2"
            fill="#FDE68A"
            animate={shouldAnimate ? { scale: [0.8, 1.35, 0.8] } : undefined}
            transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
          />
        </svg>
      );

    case 'verified_bot_dev':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={`${sizeCls} shrink-0 ${className}`} aria-hidden="true">
          <defs>
            <linearGradient id="orb-botdev-grad" x1="8" y1="6" x2="40" y2="42" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="50%" stopColor="#6366F1" />
              <stop offset="100%" stopColor="#A855F7" />
            </linearGradient>
          </defs>
          <polygon
            points="24,5 40,14.5 40,33.5 24,43 8,33.5 8,14.5"
            fill="#0F172A"
            stroke="url(#orb-botdev-grad)"
            strokeWidth="2.6"
          />
          <path
            d="M18 19L13.5 24L18 29M30 19L34.5 24L30 29"
            stroke="#7DD3FC"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <motion.circle
            cx="24"
            cy="24"
            r="3.2"
            fill="#38BDF8"
            animate={shouldAnimate ? { scale: [0.88, 1.25, 0.88], opacity: [0.75, 1, 0.75] } : undefined}
            transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
          />
          <circle cx="24" cy="12" r="1.8" fill="#A5B4FC" />
          <circle cx="24" cy="36" r="1.8" fill="#A5B4FC" />
        </svg>
      );
  }
}

export function OrbitBadgePill({
  badgeId,
  compact = false,
  onClick,
  titleOverride,
}: {
  badgeId: OrbitBadgeId;
  compact?: boolean;
  onClick?: () => void;
  titleOverride?: string;
}) {
  const def = ORBIT_BADGE_DEFINITIONS[badgeId];
  const label = compact ? def.shortTitle : def.title;

  const content = (
    <>
      <OrbitBadgeEmblem badgeId={badgeId} size={compact ? 'xs' : 'sm'} animated />
      <span className="truncate font-semibold">{label}</span>
    </>
  );

  const sharedClasses = `inline-flex items-center gap-1.5 rounded-[var(--orb-radius-md)] border ${def.pillClass} ${
    compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
  } transition-all`;

  if (onClick) {
    return (
      <motion.button
        type="button"
        whileHover={{ y: -1, scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
        onClick={onClick}
        title={titleOverride || `${def.title} · ${def.rarityLabel}`}
        className={`${sharedClasses} cursor-pointer hover:brightness-110`}
      >
        {content}
      </motion.button>
    );
  }

  return (
    <span title={titleOverride || `${def.title} · ${def.rarityLabel}`} className={sharedClasses}>
      {content}
    </span>
  );
}

export function OrbitBadgeStrip({
  badgeIds,
  maxVisible = 6,
  size = 'sm',
  onSelectBadge,
  className = '',
}: {
  badgeIds: OrbitBadgeId[];
  maxVisible?: number;
  size?: 'xs' | 'sm' | 'md';
  onSelectBadge?: (badgeId: OrbitBadgeId) => void;
  className?: string;
}) {
  if (badgeIds.length === 0) return null;
  const visible = badgeIds.slice(0, maxVisible);
  const extraCount = badgeIds.length - visible.length;

  return (
    <div
      className={`inline-flex items-center flex-wrap gap-1.5 px-2 py-1 rounded-[var(--orb-radius-lg)] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] ${className}`}
    >
      {visible.map((id) => {
        const def = ORBIT_BADGE_DEFINITIONS[id];
        return (
          <motion.button
            key={id}
            type="button"
            whileHover={{ scale: 1.16, y: -1 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => onSelectBadge?.(id)}
            title={`${def.title} (${def.rarityLabel})`}
            aria-label={`Orbit Rozeti: ${def.title}`}
            className="p-0.5 rounded-[var(--orb-radius-sm)] hover:bg-[var(--orb-bg-hover)] cursor-pointer transition-colors flex items-center justify-center"
          >
            <OrbitBadgeEmblem badgeId={id} size={size} animated />
          </motion.button>
        );
      })}
      {extraCount > 0 && (
        <button
          type="button"
          onClick={() => onSelectBadge?.(badgeIds[0])}
          className="px-1.5 py-0.5 rounded-[var(--orb-radius-sm)] text-[10px] font-bold text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] cursor-pointer tabular-nums"
          title={`Toplam ${badgeIds.length} Orbit rozetini görüntüle`}
        >
          +{extraCount}
        </button>
      )}
    </div>
  );
}
