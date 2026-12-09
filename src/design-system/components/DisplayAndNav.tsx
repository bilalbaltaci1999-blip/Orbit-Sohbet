import React from 'react';
import { X, type LucideIcon } from 'lucide-react';
import { Icon } from './Icon';

export type SemanticTone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'info';

const TONE_BADGE_CLASSES: Record<SemanticTone, string> = {
  neutral:
    'bg-[var(--orb-bg-input)] text-[var(--orb-text-primary)] border-[var(--orb-border-subtle)]',
  accent:
    'bg-[var(--orb-accent-soft)] text-[var(--orb-accent-text)] border-[var(--orb-border-subtle)]',
  success:
    'bg-[var(--orb-success-soft)] text-[var(--orb-success-text)] border-[var(--orb-border-subtle)]',
  warning:
    'bg-[var(--orb-warning-soft)] text-[var(--orb-warning-text)] border-[var(--orb-border-subtle)]',
  danger:
    'bg-[var(--orb-danger-soft)] text-[var(--orb-danger-text)] border-[var(--orb-border-subtle)]',
  info: 'bg-[var(--orb-info-soft)] text-[var(--orb-info-text)] border-[var(--orb-border-subtle)]',
};

export function Badge({
  children,
  tone = 'neutral',
  size = 'sm',
  icon,
  className = '',
}: {
  children: React.ReactNode;
  tone?: SemanticTone;
  size?: 'sm' | 'md';
  icon?: LucideIcon;
  className?: string;
}) {
  return (
    <span
      className={[
        'inline-flex items-center gap-1.5 rounded-[var(--orb-radius-sm)] border font-semibold whitespace-nowrap shrink-0 tabular-nums',
        size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs',
        TONE_BADGE_CLASSES[tone],
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {icon && <Icon icon={icon} size="xs" />}
      <span>{children}</span>
    </span>
  );
}

export function Tag({
  children,
  tone = 'neutral',
  onRemove,
  removeLabel = 'Etiketi kaldır',
  className = '',
}: {
  children: React.ReactNode;
  tone?: SemanticTone;
  onRemove?: () => void;
  removeLabel?: string;
  className?: string;
}) {
  return (
    <span
      className={[
        'inline-flex items-center gap-1 rounded-[var(--orb-radius-md)] border px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0',
        TONE_BADGE_CLASSES[tone],
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <span>{children}</span>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={removeLabel}
          className="ml-0.5 p-0.5 rounded-[var(--orb-radius-sm)] hover:bg-[var(--orb-bg-hover)] text-current cursor-pointer"
        >
          <Icon icon={X} size="xs" />
        </button>
      )}
    </span>
  );
}

export function Divider({
  orientation = 'horizontal',
  label,
  className = '',
}: {
  orientation?: 'horizontal' | 'vertical';
  label?: string;
  className?: string;
}) {
  if (orientation === 'vertical') {
    return (
      <div
        role="separator"
        aria-orientation="vertical"
        className={`w-px self-stretch bg-[var(--orb-divider)] shrink-0 ${className}`.trim()}
      />
    );
  }

  if (label) {
    return (
      <div
        role="separator"
        className={`flex items-center gap-3 text-xs font-medium text-[var(--orb-text-muted)] ${className}`.trim()}
      >
        <div className="flex-1 h-px bg-[var(--orb-divider)]" />
        <span>{label}</span>
        <div className="flex-1 h-px bg-[var(--orb-divider)]" />
      </div>
    );
  }

  return (
    <hr
      role="separator"
      className={`border-0 border-t border-[var(--orb-divider)] w-full ${className}`.trim()}
    />
  );
}

export function Skeleton({
  variant = 'text',
  width,
  height,
  lines = 1,
  className = '',
}: {
  variant?: 'text' | 'circle' | 'rect';
  width?: string | number;
  height?: string | number;
  lines?: number;
  className?: string;
}) {
  const baseClass = 'animate-pulse bg-[var(--orb-bg-input)]';

  if (variant === 'circle') {
    return (
      <div
        aria-hidden="true"
        style={{ width: width ?? 40, height: height ?? 40 }}
        className={`${baseClass} rounded-[var(--orb-radius-full)] shrink-0 ${className}`.trim()}
      />
    );
  }

  if (variant === 'rect') {
    return (
      <div
        aria-hidden="true"
        style={{ width: width ?? '100%', height: height ?? 64 }}
        className={`${baseClass} rounded-[var(--orb-radius-lg)] ${className}`.trim()}
      />
    );
  }

  return (
    <div aria-hidden="true" className={`space-y-2 ${className}`.trim()}>
      {Array.from({ length: lines }).map((_, idx) => (
        <div
          key={idx}
          style={{
            width: idx === lines - 1 && lines > 1 ? '72%' : width ?? '100%',
            height: height ?? 12,
          }}
          className={`${baseClass} rounded-[var(--orb-radius-sm)]`}
        />
      ))}
    </div>
  );
}

export function ScrollArea({
  children,
  maxHeight,
  className = '',
}: {
  children: React.ReactNode;
  maxHeight?: string;
  className?: string;
}) {
  return (
    <div
      style={maxHeight ? { maxHeight } : undefined}
      className={`orbit-scroll overflow-y-auto overflow-x-hidden ${className}`.trim()}
    >
      {children}
    </div>
  );
}

export type CardElevation = 0 | 1 | 2 | 3 | 4;

const CARD_ELEVATION_CLASS: Record<CardElevation, string> = {
  0: 'shadow-[var(--orb-shadow-0)]',
  1: 'shadow-[var(--orb-shadow-1)]',
  2: 'shadow-[var(--orb-shadow-2)]',
  3: 'shadow-[var(--orb-shadow-3)]',
  4: 'shadow-[var(--orb-shadow-4)]',
};

const CARD_PADDING_CLASS: Record<'none' | 'sm' | 'md' | 'lg', string> = {
  none: 'p-0',
  sm: 'p-3',
  md: 'p-4',
  lg: 'p-6',
};

export function Card({
  children,
  elevation = 1,
  padding = 'md',
  surface = 'dock',
  className = '',
}: {
  children: React.ReactNode;
  elevation?: CardElevation;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  surface?: 'dock' | 'surface' | 'elevated';
  className?: string;
}) {
  const bgClass =
    surface === 'elevated'
      ? 'bg-[var(--orb-bg-elevated)]'
      : surface === 'surface'
        ? 'bg-[var(--orb-bg-surface)]'
        : 'bg-[var(--orb-bg-dock)]';

  return (
    <div
      className={[
        bgClass,
        'border border-[var(--orb-border-subtle)] rounded-[var(--orb-radius-xl)]',
        CARD_ELEVATION_CLASS[elevation],
        CARD_PADDING_CLASS[padding],
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {children}
    </div>
  );
}

export function ListItem({
  leading,
  title,
  description,
  trailing,
  active = false,
  disabled = false,
  onClick,
  className = '',
}: {
  leading?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  trailing?: React.ReactNode;
  active?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  className?: string;
}) {
  const baseClass = [
    'min-h-[44px] w-full px-3.5 py-2.5 rounded-[var(--orb-radius-md)] flex items-center justify-between gap-3 text-left transition-colors',
    active
      ? 'bg-[var(--orb-bg-active)] text-[var(--orb-text-primary)]'
      : 'text-[var(--orb-text-primary)]',
    disabled
      ? 'opacity-50 cursor-not-allowed'
      : onClick
        ? 'cursor-pointer hover:bg-[var(--orb-bg-hover)]'
        : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const content = (
    <>
      <div className="flex items-center gap-3 min-w-0 flex-1">
        {leading && <div className="shrink-0 flex items-center">{leading}</div>}
        <div className="min-w-0 flex-1">
          <div className="text-sm font-medium truncate">{title}</div>
          {description && (
            <div className="text-xs text-[var(--orb-text-muted)] truncate">{description}</div>
          )}
        </div>
      </div>
      {trailing && <div className="shrink-0 flex items-center gap-2">{trailing}</div>}
    </>
  );

  if (onClick) {
    return (
      <button type="button" disabled={disabled} onClick={onClick} className={baseClass}>
        {content}
      </button>
    );
  }

  return <div className={baseClass}>{content}</div>;
}

export interface TabItem {
  id: string;
  label: string;
  badge?: string | number;
  disabled?: boolean;
  content?: React.ReactNode;
}

export function Tabs({
  items,
  value,
  onChange,
  variant = 'underline',
  ariaLabel = 'Sekmeler',
  className = '',
}: {
  items: TabItem[];
  value: string;
  onChange: (id: string) => void;
  variant?: 'underline' | 'segmented';
  ariaLabel?: string;
  className?: string;
}) {
  const activeItem = items.find((i) => i.id === value) || items[0];

  const handleKeyDown = (e: React.KeyboardEvent, idx: number) => {
    const enabled = items.filter((item) => !item.disabled);
    if (enabled.length === 0) return;

    let targetIndex = -1;
    if (e.key === 'ArrowRight') {
      for (let step = 1; step <= items.length; step++) {
        const cand = (idx + step) % items.length;
        if (!items[cand].disabled) {
          targetIndex = cand;
          break;
        }
      }
    } else if (e.key === 'ArrowLeft') {
      for (let step = 1; step <= items.length; step++) {
        const cand = (idx - step + items.length) % items.length;
        if (!items[cand].disabled) {
          targetIndex = cand;
          break;
        }
      }
    } else if (e.key === 'Home') {
      targetIndex = items.findIndex((item) => !item.disabled);
    } else if (e.key === 'End') {
      for (let i = items.length - 1; i >= 0; i--) {
        if (!items[i].disabled) {
          targetIndex = i;
          break;
        }
      }
    }

    if (targetIndex >= 0) {
      e.preventDefault();
      onChange(items[targetIndex].id);
      const list = e.currentTarget.parentElement;
      const buttons = list?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
      buttons?.[targetIndex]?.focus();
    }
  };

  return (
    <div className={`space-y-4 ${className}`.trim()}>
      <div
        role="tablist"
        aria-label={ariaLabel}
        className={
          variant === 'segmented'
            ? 'inline-flex items-center gap-1 p-1 rounded-[var(--orb-radius-lg)] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)]'
            : 'flex items-center gap-4 border-b border-[var(--orb-divider)] overflow-x-auto'
        }
      >
        {items.map((item, idx) => {
          const selected = item.id === activeItem?.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              id={`tab-${item.id}`}
              aria-selected={selected}
              aria-controls={item.content ? `tabpanel-${item.id}` : undefined}
              tabIndex={selected ? 0 : -1}
              disabled={item.disabled}
              onClick={() => !item.disabled && onChange(item.id)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
              className={[
                'min-h-[44px] sm:min-h-[36px] inline-flex items-center gap-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors',
                item.disabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer',
                variant === 'segmented'
                  ? `px-3 py-1.5 rounded-[var(--orb-radius-md)] ${
                      selected
                        ? 'bg-[var(--orb-bg-elevated)] text-[var(--orb-text-primary)] shadow-[var(--orb-shadow-1)]'
                        : 'text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)]'
                    }`
                  : `relative px-1 py-2.5 border-b-2 -mb-px ${
                      selected
                        ? 'border-[var(--orb-accent-text)] text-[var(--orb-text-primary)]'
                        : 'border-transparent text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)]'
                    }`,
              ].join(' ')}
            >
              <span>{item.label}</span>
              {item.badge !== undefined && (
                <span className="px-1.5 py-0.5 rounded-[var(--orb-radius-sm)] bg-[var(--orb-bg-input)] text-[var(--orb-text-muted)] text-xs tabular-nums">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {activeItem?.content && (
        <div
          role="tabpanel"
          id={`tabpanel-${activeItem.id}`}
          aria-labelledby={`tab-${activeItem.id}`}
        >
          {activeItem.content}
        </div>
      )}
    </div>
  );
}
