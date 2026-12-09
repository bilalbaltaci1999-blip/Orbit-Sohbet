import React from 'react';
import { Loader2, type LucideIcon } from 'lucide-react';
import { Icon, type IconSize } from './Icon';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'icon-only';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  active?: boolean;
  fullWidth?: boolean;
  leftIcon?: LucideIcon;
  rightIcon?: LucideIcon;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[var(--orb-accent)] text-[var(--orb-text-on-accent)] border border-transparent hover:bg-[var(--orb-accent-hover)] shadow-[var(--orb-shadow-1)]',
  secondary:
    'bg-[var(--orb-bg-surface)] text-[var(--orb-text-primary)] border border-[var(--orb-border-strong)] hover:bg-[var(--orb-bg-hover)]',
  ghost:
    'bg-transparent text-[var(--orb-text-muted)] border border-transparent hover:text-[var(--orb-text-primary)] hover:bg-[var(--orb-bg-hover)]',
  danger:
    'bg-[var(--orb-danger)] text-[var(--orb-text-on-danger)] border border-transparent hover:bg-[var(--orb-danger-hover)] shadow-[var(--orb-shadow-1)]',
  'icon-only':
    'bg-transparent text-[var(--orb-text-muted)] border border-transparent hover:text-[var(--orb-text-primary)] hover:bg-[var(--orb-bg-hover)]',
};

const ACTIVE_CLASSES: Record<ButtonVariant, string> = {
  primary: 'bg-[var(--orb-accent-hover)] ring-2 ring-[var(--orb-focus-ring)]',
  secondary: 'bg-[var(--orb-bg-active)] border-[var(--orb-accent)] text-[var(--orb-text-primary)]',
  ghost: 'bg-[var(--orb-bg-active)] text-[var(--orb-text-primary)]',
  danger: 'bg-[var(--orb-danger-hover)] ring-2 ring-[var(--orb-danger-text)]',
  'icon-only': 'bg-[var(--orb-bg-active)] text-[var(--orb-text-primary)]',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-[44px] sm:min-h-[32px] px-3 py-1.5 text-xs rounded-[var(--orb-radius-md)] gap-1.5',
  md: 'min-h-[44px] sm:min-h-[40px] px-4 py-2 text-sm rounded-[var(--orb-radius-md)] gap-2',
  lg: 'min-h-[44px] sm:min-h-[44px] px-5 py-2.5 text-sm rounded-[var(--orb-radius-lg)] gap-2',
};

const ICON_ONLY_SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-w-[44px] min-h-[44px] sm:min-w-[32px] sm:min-h-[32px] sm:w-8 sm:h-8 p-0 rounded-[var(--orb-radius-md)]',
  md: 'min-w-[44px] min-h-[44px] sm:min-w-[40px] sm:min-h-[40px] sm:w-10 sm:h-10 p-0 rounded-[var(--orb-radius-md)]',
  lg: 'min-w-[44px] min-h-[44px] w-11 h-11 p-0 rounded-[var(--orb-radius-lg)]',
};

const ICON_SIZE_BY_BTN: Record<ButtonSize, IconSize> = {
  sm: 'sm',
  md: 'md',
  lg: 'lg',
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'primary',
    size = 'md',
    loading = false,
    active = false,
    fullWidth = false,
    leftIcon,
    rightIcon,
    disabled,
    type = 'button',
    children,
    className = '',
    ...rest
  },
  ref
) {
  const isDisabled = Boolean(disabled || loading);
  const iconSize = ICON_SIZE_BY_BTN[size];
  const sizeClass =
    variant === 'icon-only' ? ICON_ONLY_SIZE_CLASSES[size] : SIZE_CLASSES[size];

  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      aria-pressed={active ? true : undefined}
      className={[
        'inline-flex items-center justify-center font-semibold whitespace-nowrap shrink-0 select-none',
        'transition-colors duration-[var(--orb-duration-fast)] ease-[var(--orb-ease-standard)]',
        'active:scale-[0.98]',
        isDisabled ? 'opacity-50 cursor-not-allowed pointer-events-none' : 'cursor-pointer',
        fullWidth ? 'w-full' : '',
        VARIANT_CLASSES[variant],
        active ? ACTIVE_CLASSES[variant] : '',
        sizeClass,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...rest}
    >
      {loading ? (
        <Icon icon={Loader2} size={iconSize} spin />
      ) : (
        leftIcon && <Icon icon={leftIcon} size={iconSize} />
      )}
      {children}
      {!loading && rightIcon && <Icon icon={rightIcon} size={iconSize} />}
    </button>
  );
});

export interface IconButtonProps
  extends Omit<ButtonProps, 'variant' | 'leftIcon' | 'rightIcon' | 'children'> {
  icon: LucideIcon;
  label: string;
  tone?: 'ghost' | 'secondary' | 'primary' | 'danger';
}

const ICON_BUTTON_TONE_OVERRIDE: Record<NonNullable<IconButtonProps['tone']>, string> = {
  ghost: '',
  secondary:
    'bg-[var(--orb-bg-surface)] text-[var(--orb-text-primary)] border-[var(--orb-border-strong)] hover:bg-[var(--orb-bg-hover)]',
  primary:
    'bg-[var(--orb-accent)] text-[var(--orb-text-on-accent)] hover:bg-[var(--orb-accent-hover)]',
  danger:
    'bg-[var(--orb-danger-soft)] text-[var(--orb-danger-text)] border-[var(--orb-danger)] hover:bg-[var(--orb-danger)] hover:text-[var(--orb-text-on-danger)]',
};

export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { icon, label, tone = 'ghost', size = 'md', className = '', ...rest },
  ref
) {
  return (
    <Button
      ref={ref}
      variant="icon-only"
      size={size}
      aria-label={label}
      title={label}
      className={`${ICON_BUTTON_TONE_OVERRIDE[tone]} ${className}`.trim()}
      {...rest}
    >
      <Icon icon={icon} size={ICON_SIZE_BY_BTN[size]} />
    </Button>
  );
});
