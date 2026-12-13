import { useEffect, useState } from 'react';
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
    label: 'Aurora Prizması (Sınırlı Süreli)',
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
    label: 'Gökkuşağı Kristali',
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
    label: 'Gotik Kristal',
    bgStyle: 'linear-gradient(135deg, #0F172A 0%, #020617 100%)',
    strokeColor: '#F8FAFC',
    ringColor: '#64748B',
    dotColor: '#E2E8F0',
  },
};

export const ORBIT_LOGO_SRC = '/assets/aistudio/IMG_1953_524fd786.jpeg';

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
  const isCustomTint = variant !== 'aurora_limited' && variant !== 'mavimor';
  return (
    <div
      className={`${sizeClass} ${roundedClass} flex items-center justify-center shrink-0 relative overflow-hidden border border-[var(--orb-border-subtle)] shadow-[var(--orb-shadow-2)]`}
      style={{ background: meta.bgStyle }}
    >
      <img
        src={ORBIT_LOGO_SRC}
        alt="Orbit"
        referrerPolicy="no-referrer"
        className="w-full h-full object-cover select-none"
      />
      {isCustomTint && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 mix-blend-soft-light opacity-55"
          style={{ background: meta.bgStyle }}
        />
      )}
    </div>
  );
}

export function OrbitWordmark({
  size = 'md',
  iconVariant = 'aurora_limited',
  label = 'Orbit',
}: {
  size?: 'sm' | 'md';
  iconVariant?: OrbitAppIconId;
  label?: string;
}) {
  const iconSize = size === 'sm' ? 'w-7 h-7' : 'w-8 h-8';
  const textSize = size === 'sm' ? 'text-lg' : 'text-xl';

  return (
    <div className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 group select-none">
      <motion.div
        whileHover={{ y: -1, scale: 1.04 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      >
        <OrbitAppIconBadge variant={iconVariant} sizeClass={iconSize} />
      </motion.div>
      <span className={`${textSize} font-bold tracking-tight text-[var(--orb-text-primary)] font-display`}>
        {label}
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
  const primaryStroke = isFounding ? 'var(--orb-warning-text)' : 'var(--orb-accent-text)';
  const accentStroke = isFounding ? 'var(--orb-warning-text)' : 'var(--orb-info-text)';

  const content = (
    <>
      <motion.svg
        viewBox="0 0 20 20"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-4 h-4 shrink-0"
        aria-hidden="true"
        animate={onClick ? { scale: [1, 1.07, 1] } : undefined}
        transition={onClick ? { duration: 3.6, repeat: Infinity, ease: 'easeInOut' } : undefined}
      >
        <path
          d="M10 2L17 7L14.5 16L10 18.5L5.5 16L3 7L10 2Z"
          stroke={primaryStroke}
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path
          d="M10 5.5L13.5 10L10 14.5L6.5 10L10 5.5Z"
          fill={accentStroke}
          fillOpacity="0.28"
          stroke={accentStroke}
          strokeWidth="1.2"
          strokeLinejoin="round"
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
      <div className="w-full h-full opacity-40 bg-[radial-gradient(ellipse_at_top_right,var(--orb-accent-soft)_0%,transparent_68%)]" />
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
  customUrl,
  displayName,
  size = 'md',
  frame = 'none',
  decoration = 'none',
}: {
  avatarId: OrbitAvatarId;
  customUrl?: string | null;
  displayName: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  frame?: string;
  decoration?: string;
}) {
  const [customFailed, setCustomFailed] = useState(false);

  useEffect(() => {
    setCustomFailed(false);
  }, [customUrl]);

  const cleanCustom = typeof customUrl === 'string' ? customUrl.trim() : '';
  const hasValidCustom =
    Boolean(cleanCustom) &&
    !customFailed &&
    (cleanCustom.startsWith('data:image/') || cleanCustom.startsWith('https://'));

  const asset =
    avatarId === 'monogram' || !avatarId
      ? undefined
      : ORBIT_AVATAR_ASSETS[avatarId];
  const activeDec = decoration && decoration !== 'none' ? decoration : null;

  return (
    <span className="relative inline-flex items-center justify-center shrink-0">
      {hasValidCustom ? (
        <Avatar
          displayName={displayName}
          src={cleanCustom}
          size={size}
          frame={frame}
          showStatus={false}
          fallbackNode={
            <img
              src={cleanCustom}
              alt={displayName}
              onError={() => setCustomFailed(true)}
              referrerPolicy="no-referrer"
              className="hidden"
            />
          }
        />
      ) : (
        <Avatar
          displayName={displayName}
          src={asset?.src}
          size={size}
          frame={frame}
          showStatus={false}
          fallbackNode={<OrbitDefaultFoxAvatar size={size} className="w-full h-full border-0" />}
        />
      )}
      {activeDec === 'planet_ring' && (
        <svg
          viewBox="0 0 64 64"
          fill="none"
          aria-hidden="true"
          className="pointer-events-none absolute -inset-1.5 w-[calc(100%+12px)] h-[calc(100%+12px)]"
        >
          <path
            d="M32 3L40 9L52 10L55 22L61 32L55 42L52 54L40 55L32 61L24 55L12 54L9 42L3 32L9 22L12 10L24 9L32 3Z"
            stroke="var(--orb-accent-text)"
            strokeWidth="1.6"
            strokeOpacity="0.82"
          />
          <path d="M51 9L53 13L57 15L53 17L51 21L49 17L45 15L49 13L51 9Z" fill="var(--orb-info-text)" />
        </svg>
      )}
      {activeDec === 'star_crown' && (
        <svg
          viewBox="0 0 64 64"
          fill="none"
          aria-hidden="true"
          className="pointer-events-none absolute -inset-1.5 w-[calc(100%+12px)] h-[calc(100%+12px)]"
        >
          <path
            d="M15 9L17 13L21 15L17 17L15 21L13 17L9 15L13 13L15 9Z"
            fill="var(--orb-warning-text)"
          />
          <path
            d="M50 11L51.5 14L54.5 15.5L51.5 17L50 20L48.5 17L45.5 15.5L48.5 14L50 11Z"
            fill="var(--orb-accent-text)"
          />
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
          <path d="M38 14L39.5 17L42.5 18.5L39.5 20L38 23L36.5 20L33.5 18.5L36.5 17L38 14Z" fill="#E2E8F0" opacity="0.75" />
          <path d="M144 15L145.5 18L148.5 19.5L145.5 21L144 24L142.5 21L139.5 19.5L142.5 18L144 15Z" fill="#F8FAFC" opacity="0.85" />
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
          <path d="M160 0L210 64M188 0L238 64M216 0L266 64" stroke="#818CF8" strokeWidth="1" strokeOpacity="0.45" />
          <path d="M140 24L260 24M150 44L260 44" stroke="#38BDF8" strokeWidth="1" strokeOpacity="0.35" />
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
          <path d="M42 20L43.5 23L46.5 24.5L43.5 26L42 29L40.5 26L37.5 24.5L40.5 23L42 20Z" fill="#FFFFFF" />
          <path d="M195 18L197 22L201 24L197 26L195 30L193 26L189 24L193 22L195 18Z" fill="#FDE68A" />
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

const VERIFIED_BADGE_SIZES: Record<'xs' | 'sm' | 'md', string> = {
  xs: 'w-3.5 h-3.5',
  sm: 'w-4 h-4',
  md: 'w-[18px] h-[18px]',
};

export function OrbitVerifiedBadge({
  variant = 'official',
  size = 'sm',
  showLabel = false,
  className = '',
}: {
  variant?: 'official' | 'partner';
  size?: 'xs' | 'sm' | 'md';
  showLabel?: boolean;
  className?: string;
}) {
  const isOfficial = variant === 'official';
  const title = isOfficial ? 'Onaylı Resmi Orbit Sunucusu' : 'Onaylı Topluluk';
  const fillColor = isOfficial ? '#5865F2' : '#10B981';

  return (
    <span
      title={title}
      aria-label={title}
      className={`inline-flex items-center gap-1 shrink-0 select-none ${className}`.trim()}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${VERIFIED_BADGE_SIZES[size]} shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)]`}
        aria-hidden="true"
      >
        <path
          d="M12 1.75L14.85 3.3L18.08 3.22L19.63 6.07L22.48 7.62L22.4 10.85L23.95 13.7L22.4 16.55L22.48 19.78L19.63 21.33L18.08 24.18L14.85 24.1L12 25.65L9.15 24.1L5.92 24.18L4.37 21.33L1.52 19.78L1.6 16.55L0.05 13.7L1.6 10.85L1.52 7.62L4.37 6.07L5.92 3.22L9.15 3.3L12 1.75Z"
          transform="translate(0 -1.7) scale(1 0.99)"
          fill={fillColor}
        />
        <path
          d="M8.4 12.2L10.8 14.6L15.9 9.4"
          stroke="#FFFFFF"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {showLabel && (
        <span
          className={`text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-[var(--orb-radius-sm)] border ${
            isOfficial
              ? 'bg-[var(--orb-accent-soft)] text-[var(--orb-accent-text)] border-[var(--orb-accent)]/40'
              : 'bg-[var(--orb-success-soft)] text-[var(--orb-success-text)] border-[var(--orb-success)]/40'
          }`}
        >
          {isOfficial ? 'Resmi' : 'Onaylı'}
        </span>
      )}
    </span>
  );
}
