import { useEffect, useState, type ReactNode } from 'react';
import { Crown } from 'lucide-react';
import { resolveMediaUrl } from '../client/api.ts';
import {
  AVATAR_FRAMES,
  BANNER_PRESETS,
  DISPLAY_NAME_STYLES,
  NAMEPLATE_STYLES,
  PROFILE_EFFECTS,
  type AvatarFrameKey,
  type BannerPresetKey,
  type DisplayNameStyleKey,
  type NameplateStyleKey,
  type ProfileEffectKey,
} from '../shared/badges.ts';
import type { PresenceStatus } from '../shared/types.ts';

const STATUS_META: Record<PresenceStatus, { label: string; dotClass: string }> = {
  online: { label: 'Çevrimiçi', dotClass: 'bg-emerald-500' },
  idle: { label: 'Boşta', dotClass: 'bg-amber-400' },
  dnd: { label: 'Rahatsız Etmeyin', dotClass: 'bg-rose-500' },
  offline: { label: 'Çevrimdışı', dotClass: 'bg-slate-500' },
};

export function UserAvatar({
  src,
  name,
  status,
  frame = 'none',
  size = 'md',
  showStatus = true,
}: {
  src: string | null | undefined;
  name: string;
  status?: PresenceStatus;
  frame?: AvatarFrameKey;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  showStatus?: boolean;
}) {
  const resolvedSrc = resolveMediaUrl(src);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [resolvedSrc]);

  const sizeClasses = {
    xs: 'w-6 h-6 text-[10px]',
    sm: 'w-8 h-8 text-xs',
    md: 'w-9 h-9 text-xs',
    lg: 'w-11 h-11 text-sm',
    xl: 'w-16 h-16 text-lg',
  }[size];

  const dotSizeClasses = {
    xs: 'w-2 h-2 border',
    sm: 'w-2.5 h-2.5 border-2',
    md: 'w-3 h-3 border-2',
    lg: 'w-3.5 h-3.5 border-2',
    xl: 'w-4 h-4 border-2',
  }[size];

  const initials = (name || '?')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const meta = status ? STATUS_META[status] : null;
  const frameMeta = AVATAR_FRAMES.find((f) => f.key === frame);
  const frameClass = frameMeta?.ringClass || '';
  const decorationKind = frameMeta?.decorationKind;
  const showDecor = Boolean(decorationKind && (size === 'lg' || size === 'xl'));

  return (
    <div className={`relative inline-flex shrink-0 items-center justify-center rounded-full ${sizeClasses} ${frameClass}`}>
      {showDecor && decorationKind === 'orbit' && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -inset-1 rounded-full orbit-spin-slow"
        >
          <span className="absolute top-0 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-fuchsia-400 shadow-[0_0_8px_#E879F9]" />
          <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-violet-300 opacity-80" />
        </span>
      )}

      {showDecor && decorationKind === 'pulse' && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -inset-1.5 rounded-full border border-cyan-400/55 orbit-pulse-glow"
        />
      )}

      {showDecor && decorationKind === 'prism' && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -inset-[3px] rounded-full orbit-spin-slow opacity-85"
          style={{
            background: 'conic-gradient(from 0deg, #EC4899, #8B5CF6, #22D3EE, #EC4899)',
            WebkitMask: 'radial-gradient(farthest-side, transparent calc(100% - 2.5px), #000 calc(100% - 2px))',
            mask: 'radial-gradient(farthest-side, transparent calc(100% - 2.5px), #000 calc(100% - 2px))',
          }}
        />
      )}

      {showDecor && decorationKind === 'flame' && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -inset-1 rounded-full border-2 border-orange-400/60 shadow-[0_0_12px_rgba(249,115,22,0.55)] orbit-flame-flicker"
        />
      )}

      {showDecor && decorationKind === 'galaxy' && (
        <svg
          aria-hidden="true"
          viewBox="0 0 64 64"
          className="pointer-events-none absolute -inset-1.5 w-[calc(100%+12px)] h-[calc(100%+12px)] orbit-spin-slow"
        >
          <circle
            cx="32"
            cy="32"
            r="30"
            fill="none"
            stroke="rgba(217,70,239,0.75)"
            strokeWidth="1.6"
            strokeDasharray="11 5 3 5"
          />
          <circle cx="32" cy="2" r="2.4" fill="#38BDF8" />
          <circle cx="62" cy="32" r="2" fill="#F0ABFC" />
          <circle cx="8" cy="48" r="1.5" fill="#A855F7" />
        </svg>
      )}

      {showDecor && decorationKind === 'starburst' && (
        <svg
          aria-hidden="true"
          viewBox="0 0 64 64"
          className="pointer-events-none absolute -inset-1.5 w-[calc(100%+12px)] h-[calc(100%+12px)] orbit-spin-slow"
        >
          <circle
            cx="32"
            cy="32"
            r="29.5"
            fill="none"
            stroke="rgba(251,191,36,0.8)"
            strokeWidth="1.5"
            strokeDasharray="4 6"
          />
          <circle cx="32" cy="2.5" r="2.3" fill="#FDE047" />
          <circle cx="32" cy="61.5" r="2.3" fill="#F59E0B" />
        </svg>
      )}

      {showDecor && decorationKind === 'crystal' && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-[3px] rounded-full orbit-spin-reverse opacity-90"
            style={{
              background: 'conic-gradient(from 45deg, #22D3EE, #6366F1, #5EEAD4, #22D3EE)',
              WebkitMask: 'radial-gradient(farthest-side, transparent calc(100% - 2.5px), #000 calc(100% - 2px))',
              mask: 'radial-gradient(farthest-side, transparent calc(100% - 2.5px), #000 calc(100% - 2px))',
            }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-1.5 rounded-full border border-cyan-300/45 orbit-pulse-glow"
          />
        </>
      )}

      {showDecor && (decorationKind === 'circuit' || decorationKind === 'ice' || decorationKind === 'mist' || decorationKind === 'holo') && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -inset-[3px] rounded-full orbit-spin-slow opacity-85"
          style={{
            background:
              decorationKind === 'circuit'
                ? 'conic-gradient(from 0deg, #06B6D4, transparent 25%, #3B82F6 50%, transparent 75%, #06B6D4)'
                : decorationKind === 'ice'
                ? 'conic-gradient(from 0deg, #BAE6FD, #38BDF8, #E0F2FE, #BAE6FD)'
                : decorationKind === 'mist'
                ? 'conic-gradient(from 0deg, #A855F7, #6366F1, #EC4899, #A855F7)'
                : 'conic-gradient(from 0deg, #F0ABFC, #38BDF8, #FDE047, #F0ABFC)',
            WebkitMask: 'radial-gradient(farthest-side, transparent calc(100% - 2.5px), #000 calc(100% - 2px))',
            mask: 'radial-gradient(farthest-side, transparent calc(100% - 2.5px), #000 calc(100% - 2px))',
          }}
        />
      )}

      {showDecor && decorationKind === 'crown' && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-1 rounded-full border border-amber-300/75 orbit-pulse-glow"
          />
          {(size === 'lg' || size === 'xl') && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -top-2.5 left-1/2 -translate-x-1/2 z-10 text-amber-300 drop-shadow-[0_2px_6px_rgba(251,191,36,0.75)] orbit-crown-float"
            >
              <Crown className={size === 'xl' ? 'w-4 h-4 fill-amber-300/40' : 'w-3 h-3 fill-amber-300/40'} />
            </span>
          )}
        </>
      )}

      {resolvedSrc && !imgFailed ? (
        <img
          src={resolvedSrc}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full rounded-full object-cover bg-slate-800 relative z-[1]"
        />
      ) : (
        <div className="w-full h-full rounded-full bg-[#7C3AED]/25 border border-[#A855F7]/30 text-[#7C3AED] dark:text-[#C084FC] font-semibold flex items-center justify-center select-none relative z-[1]">
          {initials}
        </div>
      )}
      {showStatus && meta && (
        <span
          title={meta.label}
          aria-label={meta.label}
          className={`absolute -bottom-0.5 -right-0.5 z-[2] rounded-full border-white dark:border-[#151522] ${dotSizeClasses} ${meta.dotClass}`}
        />
      )}
    </div>
  );
}

export function ProfileBannerSurface({
  bannerUrl,
  bannerPreset = 'none',
  bannerColor = '#4F46E5',
  profileEffect = 'none',
  className = 'h-24',
  children,
}: {
  bannerUrl?: string | null;
  bannerPreset?: BannerPresetKey;
  bannerColor?: string;
  profileEffect?: ProfileEffectKey;
  className?: string;
  children?: ReactNode;
}) {
  const resolvedBanner = resolveMediaUrl(bannerUrl);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [resolvedBanner]);

  const presetMeta = BANNER_PRESETS.find((p) => p.key === bannerPreset);
  const effectMeta = PROFILE_EFFECTS.find((e) => e.key === profileEffect);
  const usePresetClass = (!resolvedBanner || imgFailed) && presetMeta && presetMeta.key !== 'none';

  return (
    <div
      className={`relative shrink-0 overflow-hidden ${usePresetClass ? presetMeta.previewClass : ''} ${className}`}
      style={
        !resolvedBanner || imgFailed
          ? usePresetClass
            ? undefined
            : {
                background: bannerColor
                  ? `linear-gradient(135deg, ${bannerColor}, #10111B)`
                  : 'linear-gradient(135deg, #7C3AED, #10111B)',
              }
          : undefined
      }
    >
      {resolvedBanner && !imgFailed && (
        <>
          <img
            src={resolvedBanner}
            alt="Profil Banner"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/15 to-transparent pointer-events-none" />
        </>
      )}

      {profileEffect && profileEffect !== 'none' && effectMeta && (
        <>
          <div
            className={`absolute inset-0 pointer-events-none bg-gradient-to-br ${effectMeta.gradientClass} orbit-banner-shift`}
          />
          {(profileEffect === 'starfall' || profileEffect === 'stardust') && (
            <div aria-hidden="true" className="absolute inset-0 pointer-events-none overflow-hidden">
              <span className="absolute top-2 left-[14%] w-1.5 h-1.5 rounded-full bg-white shadow-[0_0_8px_#fff] orbit-twinkle" />
              <span
                className="absolute top-5 left-[44%] w-1 h-1 rounded-full bg-cyan-200 shadow-[0_0_6px_#bae6fd] orbit-twinkle"
                style={{ animationDelay: '0.8s' }}
              />
              <span
                className="absolute top-3 left-[72%] w-1.5 h-1.5 rounded-full bg-fuchsia-200 shadow-[0_0_8px_#f5d0fe] orbit-twinkle"
                style={{ animationDelay: '1.5s' }}
              />
              {profileEffect === 'starfall' && (
                <>
                  <span className="absolute -top-2 left-[22%] w-8 h-[1.5px] bg-gradient-to-r from-transparent via-white to-cyan-300 orbit-starfall-streak" />
                  <span
                    className="absolute -top-2 left-[64%] w-10 h-[1.5px] bg-gradient-to-r from-transparent via-fuchsia-200 to-white orbit-starfall-streak"
                    style={{ animationDelay: '1.2s' }}
                  />
                </>
              )}
            </div>
          )}
          {profileEffect === 'comet_trail' && (
            <div aria-hidden="true" className="absolute inset-0 pointer-events-none overflow-hidden">
              <span className="absolute top-2 -left-8 w-20 h-[2px] rounded-full bg-gradient-to-r from-transparent via-cyan-300 to-white shadow-[0_0_10px_#22d3ee] orbit-comet-streak" />
              <span
                className="absolute top-10 -left-12 w-24 h-[2px] rounded-full bg-gradient-to-r from-transparent via-violet-300 to-white shadow-[0_0_10px_#c084fc] orbit-comet-streak"
                style={{ animationDelay: '1.6s' }}
              />
            </div>
          )}
          {(profileEffect === 'supernova_glow' || profileEffect === 'electric_arc') && (
            <div
              aria-hidden="true"
              className={`absolute inset-0 pointer-events-none orbit-pulse-glow ${
                profileEffect === 'supernova_glow'
                  ? 'bg-[radial-gradient(circle_at_75%_25%,rgba(251,191,36,0.34),transparent_55%)]'
                  : 'bg-[radial-gradient(circle_at_25%_35%,rgba(34,211,238,0.36),transparent_55%)]'
              }`}
            />
          )}
        </>
      )}

      {children}
    </div>
  );
}

export function DisplayNameText({
  name,
  styleKey = 'default',
  className = '',
}: {
  name: string;
  styleKey?: DisplayNameStyleKey;
  className?: string;
}) {
  const meta = DISPLAY_NAME_STYLES.find((s) => s.key === styleKey);
  const fontClass = meta?.fontClass || 'font-display';
  return <span className={`${fontClass} ${className}`}>{name}</span>;
}

export function ProfileNameplateSurface({
  styleKey = 'none',
  className = '',
  children,
}: {
  styleKey?: NameplateStyleKey;
  className?: string;
  children: ReactNode;
}) {
  const meta = NAMEPLATE_STYLES.find((n) => n.key === styleKey);
  const active = Boolean(meta && meta.key !== 'none' && meta.surfaceClass);
  return (
    <div
      className={`relative overflow-hidden transition-all ${
        active
          ? `${meta!.surfaceClass} orbit-sweep-overlay border rounded-2xl px-3.5 py-2.5`
          : ''
      } ${className}`}
    >
      {active && styleKey === 'supernova_flare' && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          <span className="absolute top-1.5 right-6 w-1.5 h-1.5 rounded-full bg-amber-300 shadow-[0_0_8px_#fde047] orbit-twinkle" />
          <span
            className="absolute bottom-2 right-16 w-1 h-1 rounded-full bg-fuchsia-200 shadow-[0_0_6px_#f5d0fe] orbit-twinkle"
            style={{ animationDelay: '0.9s' }}
          />
        </div>
      )}
      <div className="relative z-[1]">{children}</div>
    </div>
  );
}

export function getStatusLabel(status: PresenceStatus): string {
  return STATUS_META[status]?.label || 'Çevrimdışı';
}
