import { motion } from 'motion/react';
import { Avatar, Badge } from '../design-system';
import {
  ORBIT_AVATAR_ASSETS,
  ORBIT_DISPLAY_NAME_STYLES,
  type OrbitAppIconId,
  type OrbitAvatarId,
  type OrbitBetaCohort,
} from '../lib/orbitTypes';
import { OrbitDefaultFoxAvatar } from './OrbitFoxMascot';

export const APP_ICON_META: Record<
  OrbitAppIconId,
  { label: string; bgStyle: string; strokeColor: string; dotColor: string; ringColor: string }
> = {
  aurora_limited: {
    label: 'Aurora Nova (Sınırlı Süreli)',
    bgStyle: 'linear-gradient(135deg, #4C1D95 0%, #6D28D9 48%, #1E1B4B 100%)',
    strokeColor: '#FFFFFF',
    ringColor: '#C4B5FD',
    dotColor: '#38BDF8',
  },
  mavimor: {
    label: 'Mavimor (Varsayılan)',
    bgStyle: 'linear-gradient(135deg, #5865F2 0%, #3B49DF 100%)',
    strokeColor: '#FFFFFF',
    ringColor: '#DBEAFE',
    dotColor: '#FFFFFF',
  },
  rainbow: {
    label: 'Gökkuşağının Altında',
    bgStyle: 'linear-gradient(135deg, #F472B6 0%, #FACC15 50%, #38BDF8 100%)',
    strokeColor: '#FFFFFF',
    ringColor: '#FEF9C3',
    dotColor: '#FFFFFF',
  },
  midnight_prism: {
    label: 'Gece Yarısı Prizması',
    bgStyle: 'linear-gradient(135deg, #09090B 0%, #18181B 100%)',
    strokeColor: '#34D399',
    ringColor: '#A78BFA',
    dotColor: '#F472B6',
  },
  color_wave: {
    label: 'Renk Dalgası',
    bgStyle: 'linear-gradient(135deg, #FFFFFF 0%, #E2E8F0 100%)',
    strokeColor: '#4F46E5',
    ringColor: '#EC4899',
    dotColor: '#10B981',
  },
  twilight: {
    label: 'Mavimor Alacakaranlık',
    bgStyle: 'linear-gradient(135deg, #1E1B4B 0%, #3730A3 55%, #4F46E5 100%)',
    strokeColor: '#E0E7FF',
    ringColor: '#93C5FD',
    dotColor: '#FDE68A',
  },
  gothic: {
    label: 'Gotik',
    bgStyle: 'linear-gradient(135deg, #0F172A 0%, #020617 100%)',
    strokeColor: '#F8FAFC',
    ringColor: '#64748B',
    dotColor: '#E2E8F0',
  },
};

export function OrbitAppIconBadge({
  variant = 'aurora_limited',
  sizeClass = 'w-8 h-8',
  roundedClass = 'rounded-[var(--orb-radius-md)]',
}: {
  variant?: OrbitAppIconId;
  sizeClass?: string;
  roundedClass?: string;
}) {
  const meta = APP_ICON_META[variant] || APP_ICON_META.aurora_limited;
  return (
    <div
      className={`${sizeClass} ${roundedClass} flex items-center justify-center shrink-0 relative overflow-hidden border border-[var(--orb-border-subtle)] shadow-[var(--orb-shadow-2)]`}
      style={{ background: meta.bgStyle }}
    >
      <svg viewBox="0 0 36 36" fill="none" className="w-full h-full p-1" aria-hidden="true">
        <circle cx="18" cy="18" r="8.2" stroke={meta.strokeColor} strokeWidth="2.2" />
        <ellipse
          cx="18"
          cy="18"
          rx="13.5"
          ry="5.1"
          transform="rotate(-24 18 18)"
          stroke={meta.ringColor}
          strokeWidth="1.6"
        />
        <circle cx="24.5" cy="11.5" r="2.3" fill={meta.dotColor} />
      </svg>
    </div>
  );
}

export function OrbitWordmark({
  size = 'md',
  iconVariant = 'aurora_limited',
}: {
  size?: 'sm' | 'md';
  iconVariant?: OrbitAppIconId;
}) {
  const iconSize = size === 'sm' ? 'w-7 h-7' : 'w-8 h-8';
  const textSize = size === 'sm' ? 'text-lg' : 'text-xl';

  return (
    <div className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 group select-none">
      <motion.div
        whileHover={{ rotate: 14, scale: 1.04 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      >
        <OrbitAppIconBadge variant={iconVariant} sizeClass={iconSize} />
      </motion.div>
      <span className={`${textSize} font-bold tracking-tight text-[var(--orb-text-primary)] font-display`}>
        Orbit
      </span>
    </div>
  );
}

export function OrbitBetaEmblem({
  cohort,
  onClick,
  rarityLabel,
}: {
  cohort: OrbitBetaCohort;
  onClick?: () => void;
  rarityLabel?: string;
}) {
  const isFounding = cohort === 'founding_beta';

  const content = (
    <>
      <motion.svg
        viewBox="0 0 20 20"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-4 h-4 shrink-0"
        aria-hidden="true"
        animate={onClick ? { rotate: [0, 8, -4, 0] } : undefined}
        transition={onClick ? { duration: 4.5, repeat: Infinity, ease: 'easeInOut' } : undefined}
      >
        <circle
          cx="10"
          cy="10"
          r="7.5"
          stroke={isFounding ? 'var(--orb-warning-text)' : 'var(--orb-accent-text)'}
          strokeWidth="1.5"
        />
        <ellipse
          cx="10"
          cy="10"
          rx="9"
          ry="3.4"
          transform="rotate(-25 10 10)"
          stroke={isFounding ? 'var(--orb-warning-text)' : 'var(--orb-info-text)'}
          strokeWidth="1.2"
        />
        <circle
          cx="10"
          cy="10"
          r="2.2"
          fill={isFounding ? 'var(--orb-warning-text)' : 'var(--orb-accent-text)'}
        />
      </motion.svg>
      <span
        className={`text-xs font-semibold ${
          isFounding ? 'text-[var(--orb-warning-text)]' : 'text-[var(--orb-accent-text)]'
        }`}
      >
        {isFounding ? 'Kurucu Beta Üyesi' : 'Açık Beta Üyesi'}
      </span>
      {rarityLabel && (
        <Badge tone={isFounding ? 'warning' : 'accent'} size="sm">
          {rarityLabel}
        </Badge>
      )}
    </>
  );

  if (onClick) {
    return (
      <motion.button
        type="button"
        onClick={onClick}
        whileHover={{ scale: 1.03 }}
        whileTap={{ scale: 0.97 }}
        title="Beta rozeti nadirliğini ve detaylarını görüntüle"
        className={`relative overflow-hidden inline-flex items-center gap-2 whitespace-nowrap shrink-0 px-2.5 py-1 rounded-[var(--orb-radius-md)] border border-[var(--orb-border-subtle)] transition-colors cursor-pointer ${
          isFounding
            ? 'bg-[var(--orb-warning-soft)] hover:bg-[var(--orb-bg-hover)]'
            : 'bg-[var(--orb-accent-soft)] hover:bg-[var(--orb-bg-hover)]'
        }`}
      >
        {content}
      </motion.button>
    );
  }

  return (
    <div className="inline-flex items-center gap-2 whitespace-nowrap shrink-0">
      {content}
    </div>
  );
}

export function OrbitalGeometryRings({ className = '' }: { className?: string }) {
  return (
    <div className={`pointer-events-none select-none overflow-hidden ${className}`} aria-hidden="true">
      <motion.svg
        viewBox="0 0 600 600"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full opacity-35"
        animate={{ rotate: 360 }}
        transition={{ duration: 120, repeat: Infinity, ease: 'linear' }}
      >
        <circle cx="300" cy="300" r="140" stroke="var(--orb-border-subtle)" strokeWidth="1" />
        <circle
          cx="300"
          cy="300"
          r="210"
          stroke="var(--orb-border-subtle)"
          strokeWidth="1"
          strokeDasharray="4 8"
        />
        <circle cx="300" cy="300" r="280" stroke="var(--orb-accent-soft)" strokeWidth="1.5" />
        <circle cx="300" cy="90" r="3" fill="var(--orb-info-text)" />
        <circle cx="510" cy="300" r="2.5" fill="var(--orb-warning-text)" />
      </motion.svg>
    </div>
  );
}

export function GoogleGIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

export const AVATAR_FRAME_CLASSES: Record<string, string> = {
  none: 'ring-1 ring-[var(--orb-border-subtle)]',
  orbit_pulse: 'ring-2 ring-[var(--orb-accent-text)] shadow-[var(--orb-shadow-2)]',
  nova_gold: 'ring-2 ring-[var(--orb-warning-text)] shadow-[var(--orb-shadow-2)]',
  azure_flame: 'ring-2 ring-[var(--orb-info-text)] shadow-[var(--orb-shadow-2)]',
  aurora_prism: 'ring-2 ring-[var(--orb-success-text)] shadow-[var(--orb-shadow-2)]',
};

export function OrbitAvatar({
  avatarId,
  displayName,
  size = 'md',
  frame = 'none',
  decoration = 'none',
}: {
  avatarId: OrbitAvatarId;
  displayName: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  frame?: string;
  decoration?: string;
}) {
  const asset =
    avatarId === 'monogram' || !avatarId
      ? undefined
      : ORBIT_AVATAR_ASSETS[avatarId];
  const activeDec = decoration && decoration !== 'none' ? decoration : null;

  return (
    <span className="relative inline-flex items-center justify-center shrink-0">
      <Avatar
        displayName={displayName}
        src={asset?.src}
        size={size}
        frame={frame}
        showStatus={false}
        fallbackNode={<OrbitDefaultFoxAvatar size={size} className="w-full h-full border-0" />}
      />
      {activeDec === 'planet_ring' && (
        <svg
          viewBox="0 0 64 64"
          fill="none"
          aria-hidden="true"
          className="pointer-events-none absolute -inset-1.5 w-[calc(100%+12px)] h-[calc(100%+12px)]"
        >
          <ellipse
            cx="32"
            cy="32"
            rx="29"
            ry="11"
            transform="rotate(-22 32 32)"
            stroke="var(--orb-accent-text)"
            strokeWidth="2.2"
            strokeOpacity="0.9"
          />
          <circle cx="53" cy="21" r="3" fill="var(--orb-info-text)" />
        </svg>
      )}
      {activeDec === 'star_crown' && (
        <svg
          viewBox="0 0 64 64"
          fill="none"
          aria-hidden="true"
          className="pointer-events-none absolute -inset-1.5 w-[calc(100%+12px)] h-[calc(100%+12px)]"
        >
          <circle
            cx="32"
            cy="32"
            r="27"
            stroke="var(--orb-warning-text)"
            strokeWidth="1.6"
            strokeDasharray="6 4"
            strokeOpacity="0.75"
          />
          <path
            d="M15 9L17 13L21 15L17 17L15 21L13 17L9 15L13 13L15 9Z"
            fill="var(--orb-warning-text)"
          />
          <circle cx="51" cy="14" r="2.2" fill="var(--orb-accent-text)" />
        </svg>
      )}
      {activeDec === 'cyber_halo' && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -inset-1 rounded-full border-2 border-[var(--orb-info-text)] shadow-[0_0_12px_var(--orb-accent-soft)] opacity-85"
        />
      )}
    </span>
  );
}

export function OrbitNameplateBackdrop({
  styleId,
  className = '',
}: {
  styleId?: string;
  className?: string;
}) {
  if (!styleId || styleId === 'none') return null;

  if (styleId === 'starlight_black') {
    return (
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 overflow-hidden bg-gradient-to-r from-[#090B11] via-[#131726] to-[#0C0F1A] ${className}`}
      >
        <svg viewBox="0 0 260 64" fill="none" className="w-full h-full opacity-90" preserveAspectRatio="xMidYMid slice">
          <circle cx="38" cy="16" r="1.2" fill="#E2E8F0" opacity="0.75" />
          <circle cx="96" cy="44" r="1.1" fill="#C7D2FE" opacity="0.6" />
          <circle cx="144" cy="18" r="1.6" fill="#F8FAFC" opacity="0.85" />
          <circle cx="176" cy="40" r="1.2" fill="#A5B4FC" opacity="0.65" />
          <circle cx="242" cy="16" r="1.5" fill="#FFFFFF" opacity="0.8" />
          <path
            d="M214 13C206.5 15 201 21.8 201 30C201 39.4 208.6 47 218 47C222.8 47 227.1 45 230.2 41.8C221.4 42.3 214 35.3 214 26.4C214 21 216.6 16.3 220.6 13.4C218.5 12.8 216.2 12.6 214 13Z"
            fill="#F8FAFC"
            opacity="0.85"
          />
          <path
            d="M168 62C184 46 210 43 236 52C248 56 256 60 264 62H168Z"
            fill="#334155"
            opacity="0.45"
          />
        </svg>
      </div>
    );
  }

  if (styleId === 'aurora_mist') {
    return (
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 overflow-hidden bg-gradient-to-r from-emerald-950/90 via-teal-900/75 to-indigo-950/90 ${className}`}
      >
        <div className="absolute -right-6 -top-6 w-32 h-24 rounded-full bg-emerald-400/20 blur-xl" />
        <div className="absolute left-1/3 bottom-0 w-28 h-16 rounded-full bg-indigo-400/20 blur-xl" />
      </div>
    );
  }

  if (styleId === 'orbit_grid') {
    return (
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 overflow-hidden bg-gradient-to-r from-[#17132B] via-[#271F52] to-[#111827] ${className}`}
      >
        <svg viewBox="0 0 260 64" fill="none" className="w-full h-full opacity-45" preserveAspectRatio="xMidYMid slice">
          <circle cx="220" cy="32" r="26" stroke="#818CF8" strokeWidth="1" />
          <ellipse cx="220" cy="32" rx="44" ry="13" transform="rotate(-18 220 32)" stroke="#38BDF8" strokeWidth="1.2" />
        </svg>
      </div>
    );
  }

  return null;
}

export function OrbitProfileEffectOverlay({
  effectId,
  className = '',
}: {
  effectId?: string;
  className?: string;
}) {
  if (!effectId || effectId === 'none') return null;

  if (effectId === 'starfall') {
    return (
      <div aria-hidden="true" className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}>
        <svg viewBox="0 0 320 120" fill="none" className="w-full h-full opacity-75" preserveAspectRatio="xMidYMid slice">
          <circle cx="42" cy="24" r="1.8" fill="#FFFFFF" />
          <circle cx="110" cy="48" r="1.4" fill="#E0E7FF" />
          <circle cx="195" cy="22" r="2.2" fill="#FDE68A" />
          <circle cx="272" cy="42" r="1.6" fill="#FFFFFF" />
          <path d="M245 14L204 54" stroke="#C7D2FE" strokeWidth="1.4" strokeLinecap="round" strokeOpacity="0.65" />
          <path d="M98 12L66 44" stroke="#FFFFFF" strokeWidth="1.2" strokeLinecap="round" strokeOpacity="0.55" />
        </svg>
      </div>
    );
  }

  if (effectId === 'aurora_shimmer') {
    return (
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 overflow-hidden bg-gradient-to-tr from-emerald-400/20 via-transparent to-violet-400/25 ${className}`}
      />
    );
  }

  if (effectId === 'orbit_sparks') {
    return (
      <div aria-hidden="true" className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}>
        <div className="absolute top-2 right-10 w-24 h-24 rounded-full bg-indigo-400/25 blur-xl" />
        <div className="absolute -bottom-4 left-12 w-24 h-20 rounded-full bg-sky-400/20 blur-xl" />
      </div>
    );
  }

  return null;
}

export function OrbitDisplayName({
  name,
  styleId = 'default',
  className = '',
}: {
  name: string;
  styleId?: string;
  className?: string;
}) {
  const stylePreset =
    ORBIT_DISPLAY_NAME_STYLES.find((s) => s.id === styleId) || ORBIT_DISPLAY_NAME_STYLES[0];
  return (
    <span className={`${stylePreset.className} ${className}`.trim()}>
      {name}
    </span>
  );
}
