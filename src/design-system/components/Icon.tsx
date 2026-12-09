import React from 'react';
import type { LucideIcon } from 'lucide-react';

export type IconSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';
export type IconTone =
  | 'current'
  | 'primary'
  | 'muted'
  | 'subtle'
  | 'accent'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info'
  | 'onAccent';

const ICON_SIZE_PX: Record<IconSize, number> = {
  xs: 12,
  sm: 14,
  md: 16,
  lg: 20,
  xl: 24,
};

const ICON_TONE_CLASS: Record<IconTone, string> = {
  current: 'text-current',
  primary: 'text-[var(--orb-text-primary)]',
  muted: 'text-[var(--orb-text-muted)]',
  subtle: 'text-[var(--orb-text-subtle)]',
  accent: 'text-[var(--orb-accent-text)]',
  success: 'text-[var(--orb-success-text)]',
  warning: 'text-[var(--orb-warning-text)]',
  danger: 'text-[var(--orb-danger-text)]',
  info: 'text-[var(--orb-info-text)]',
  onAccent: 'text-[var(--orb-text-on-accent)]',
};

export interface IconProps {
  icon: LucideIcon;
  size?: IconSize;
  tone?: IconTone;
  /** Anlamlı ikonlar için erişilebilir etiket; verilmezse ekran okuyucudan gizlenir. */
  label?: string;
  spin?: boolean;
  strokeWidth?: number;
  className?: string;
}

export function Icon({
  icon: LucideComponent,
  size = 'md',
  tone = 'current',
  label,
  spin = false,
  strokeWidth = 2,
  className = '',
}: IconProps) {
  const px = ICON_SIZE_PX[size];
  const isMeaningful = Boolean(label && label.trim().length > 0);

  return (
    <LucideComponent
      width={px}
      height={px}
      strokeWidth={strokeWidth}
      role={isMeaningful ? 'img' : undefined}
      aria-label={isMeaningful ? label : undefined}
      aria-hidden={isMeaningful ? undefined : true}
      className={`shrink-0 ${ICON_TONE_CLASS[tone]} ${spin ? 'animate-spin' : ''} ${className}`.trim()}
    />
  );
}
