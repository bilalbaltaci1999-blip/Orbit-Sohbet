import React, { useState } from 'react';

export type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';
export type AvatarStatus = 'online' | 'idle' | 'dnd' | 'invisible' | 'offline';

export interface AvatarProps {
  displayName: string;
  src?: string;
  alt?: string;
  size?: AvatarSize;
  status?: AvatarStatus;
  showStatus?: boolean;
  frame?: 'none' | 'orbit_pulse' | 'nova_gold' | 'azure_flame' | 'aurora_prism' | string;
  fallbackNode?: React.ReactNode;
  className?: string;
}

const SIZE_CLASSES: Record<AvatarSize, string> = {
  xs: 'w-7 h-7 text-xs',
  sm: 'w-8 h-8 text-xs',
  md: 'w-10 h-10 text-sm',
  lg: 'w-14 h-14 text-lg',
  xl: 'w-20 h-20 text-2xl',
};

const BADGE_SIZE_CLASSES: Record<AvatarSize, string> = {
  xs: 'w-2.5 h-2.5 -bottom-0.5 -right-0.5',
  sm: 'w-3 h-3 -bottom-0.5 -right-0.5',
  md: 'w-3.5 h-3.5 bottom-0 right-0',
  lg: 'w-4 h-4 bottom-0.5 right-0.5',
  xl: 'w-5 h-5 bottom-1 right-1',
};

const FRAME_CLASSES: Record<string, string> = {
  none: 'ring-1 ring-[var(--orb-border-subtle)]',
  orbit_pulse: 'ring-2 ring-[var(--orb-accent-text)] shadow-[var(--orb-shadow-2)]',
  nova_gold: 'ring-2 ring-[var(--orb-warning-text)] shadow-[var(--orb-shadow-2)]',
  azure_flame: 'ring-2 ring-[var(--orb-info-text)] shadow-[var(--orb-shadow-2)]',
  aurora_prism: 'ring-2 ring-[var(--orb-success-text)] shadow-[var(--orb-shadow-2)]',
};

export const AVATAR_STATUS_LABELS: Record<AvatarStatus, string> = {
  online: 'Çevrim içi',
  idle: 'Boşta',
  dnd: 'Rahatsız Etme',
  invisible: 'Görünmez',
  offline: 'Çevrim dışı',
};

export function getAvatarInitials(displayName: string): string {
  return (
    displayName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || 'O'
  );
}

export function Avatar({
  displayName,
  src,
  alt,
  size = 'md',
  status,
  showStatus = Boolean(status),
  frame = 'none',
  fallbackNode,
  className = '',
}: AvatarProps) {
  const [imgError, setImgError] = useState(false);
  const initials = getAvatarInitials(displayName);
  const frameClass = FRAME_CLASSES[frame] || FRAME_CLASSES.none;
  const showImage = Boolean(src && !imgError);

  return (
    <div className={`relative inline-flex shrink-0 ${className}`.trim()}>
      <div
        className={`${SIZE_CLASSES[size]} ${frameClass} rounded-[var(--orb-radius-full)] overflow-hidden bg-[var(--orb-bg-input)] text-[var(--orb-text-primary)] flex items-center justify-center font-semibold select-none`}
        aria-label={!showImage ? `${displayName} avatarı` : undefined}
      >
        {showImage ? (
          <img
            src={src}
            alt={alt || `${displayName} avatarı`}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          fallbackNode || <span>{initials}</span>
        )}
      </div>

      {showStatus && status && (
        <span
          role="img"
          aria-label={`Durum: ${AVATAR_STATUS_LABELS[status]}`}
          title={AVATAR_STATUS_LABELS[status]}
          className={`absolute ${BADGE_SIZE_CLASSES[size]} rounded-[var(--orb-radius-full)] border-2 border-[var(--orb-bg-surface)] flex items-center justify-center ${
            status === 'online'
              ? 'bg-[var(--orb-success-text)]'
              : status === 'idle'
                ? 'bg-[var(--orb-warning-text)]'
                : status === 'dnd'
                  ? 'bg-[var(--orb-danger-text)]'
                  : 'bg-[var(--orb-bg-surface)] ring-2 ring-inset ring-[var(--orb-text-muted)]'
          }`}
        >
          {status === 'dnd' && (
            <span className="w-1.5 h-0.5 rounded-full bg-[var(--orb-bg-primary)]" aria-hidden="true" />
          )}
          {status === 'idle' && (
            <span className="w-1 h-1 rounded-full bg-[var(--orb-bg-primary)] -translate-x-0.5 -translate-y-0.5" aria-hidden="true" />
          )}
        </span>
      )}
    </div>
  );
}

export interface AvatarGroupItem {
  id: string;
  displayName: string;
  src?: string;
  status?: AvatarStatus;
}

export function AvatarGroup({
  items,
  max = 4,
  size = 'sm',
  className = '',
}: {
  items: AvatarGroupItem[];
  max?: number;
  size?: Extract<AvatarSize, 'xs' | 'sm' | 'md'>;
  className?: string;
}) {
  const visible = items.slice(0, max);
  const overflow = Math.max(0, items.length - max);

  return (
    <div
      className={`inline-flex items-center -space-x-2 ${className}`.trim()}
      role="group"
      aria-label={`${items.length} kullanıcı`}
    >
      {visible.map((item) => (
        <div
          key={item.id}
          className="rounded-[var(--orb-radius-full)] ring-2 ring-[var(--orb-bg-surface)]"
        >
          <Avatar
            displayName={item.displayName}
            src={item.src}
            size={size}
            status={item.status}
            showStatus={false}
          />
        </div>
      ))}
      {overflow > 0 && (
        <span
          className={`${SIZE_CLASSES[size]} rounded-[var(--orb-radius-full)] bg-[var(--orb-bg-input)] border border-[var(--orb-border-strong)] ring-2 ring-[var(--orb-bg-surface)] text-[var(--orb-text-primary)] font-semibold tabular-nums flex items-center justify-center`}
          aria-label={`Ve ${overflow} kullanıcı daha`}
        >
          +{overflow}
        </span>
      )}
    </div>
  );
}
