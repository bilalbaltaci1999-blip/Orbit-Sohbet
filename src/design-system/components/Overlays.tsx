import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
  type LucideIcon,
} from 'lucide-react';
import { IconButton } from './Button';
import { Icon } from './Icon';

/* -------------------------------------------------------------------------- */
/*                                  TOOLTIP                                   */
/* -------------------------------------------------------------------------- */
export function Tooltip({
  content,
  side = 'top',
  children,
}: {
  content: React.ReactNode;
  side?: 'top' | 'bottom' | 'left' | 'right';
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const tooltipId = useId();

  const positionClass =
    side === 'bottom'
      ? 'top-full left-1/2 -translate-x-1/2 mt-2'
      : side === 'left'
        ? 'right-full top-1/2 -translate-y-1/2 mr-2'
        : side === 'right'
          ? 'left-full top-1/2 -translate-y-1/2 ml-2'
          : 'bottom-full left-1/2 -translate-x-1/2 mb-2';

  return (
    <span
      className="relative inline-flex"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
      onKeyDown={(e) => {
        if (e.key === 'Escape') setOpen(false);
      }}
      aria-describedby={open ? tooltipId : undefined}
    >
      {children}
      {open && (
        <span
          id={tooltipId}
          role="tooltip"
          className={`pointer-events-none absolute ${positionClass} z-[var(--orb-z-tooltip)] px-2.5 py-1.5 rounded-[var(--orb-radius-md)] bg-[var(--orb-bg-primary)] text-[var(--orb-text-primary)] border border-[var(--orb-border-strong)] shadow-[var(--orb-shadow-3)] text-xs font-medium whitespace-nowrap`}
        >
          {content}
        </span>
      )}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/*                                  POPOVER                                   */
/* -------------------------------------------------------------------------- */
export function Popover({
  trigger,
  children,
  open: controlledOpen,
  onOpenChange,
  align = 'start',
  className = '',
}: {
  trigger: React.ReactElement;
  children: React.ReactNode;
  open?: boolean;
  onOpenChange?: (next: boolean) => void;
  align?: 'start' | 'end';
  className?: string;
}) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : uncontrolledOpen;
  const setOpen = useCallback(
    (next: boolean) => {
      if (!isControlled) setUncontrolledOpen(next);
      onOpenChange?.(next);
    },
    [isControlled, onOpenChange]
  );

  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, setOpen]);

  return (
    <div ref={containerRef} className={`relative inline-flex ${className}`.trim()}>
      <div
        onClick={() => setOpen(!open)}
        className="inline-flex"
      >
        {trigger}
      </div>
      {open && (
        <div
          role="dialog"
          className={`absolute top-full mt-2 ${
            align === 'end' ? 'right-0' : 'left-0'
          } z-[var(--orb-z-popover)] min-w-[240px] rounded-[var(--orb-radius-xl)] bg-[var(--orb-bg-surface)] border border-[var(--orb-border-subtle)] shadow-[var(--orb-shadow-3)] p-3`}
        >
          {children}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                               DROPDOWN MENU                                */
/* -------------------------------------------------------------------------- */
export interface DropdownItem {
  id: string;
  label: string;
  icon?: LucideIcon;
  tone?: 'default' | 'danger';
  disabled?: boolean;
  onSelect: () => void;
}

export function Dropdown({
  trigger,
  items,
  align = 'end',
  menuLabel = 'Seçenekler menüsü',
  className = '',
}: {
  trigger: (props: {
    open: boolean;
    toggle: () => void;
    buttonProps: {
      'aria-haspopup': 'menu';
      'aria-expanded': boolean;
      onClick: () => void;
    };
  }) => React.ReactNode;
  items: DropdownItem[];
  align?: 'start' | 'end';
  menuLabel?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        close();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
        const triggerBtn = containerRef.current?.querySelector<HTMLElement>(
          '[aria-haspopup="menu"]'
        );
        triggerBtn?.focus();
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, close]);

  useEffect(() => {
    if (!open) return;
    const firstEnabled = menuRef.current?.querySelector<HTMLButtonElement>(
      '[role="menuitem"]:not([disabled])'
    );
    firstEnabled?.focus();
  }, [open]);

  const handleMenuKeyDown = (e: React.KeyboardEvent) => {
    const buttons = Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not([disabled])') ||
        []
    );
    if (buttons.length === 0) return;
    const currentIndex = buttons.indexOf(document.activeElement as HTMLButtonElement);

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      buttons[(currentIndex + 1) % buttons.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      buttons[(currentIndex - 1 + buttons.length) % buttons.length]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      buttons[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      buttons[buttons.length - 1]?.focus();
    }
  };

  return (
    <div ref={containerRef} className={`relative inline-flex ${className}`.trim()}>
      {trigger({
        open,
        toggle: () => setOpen((v) => !v),
        buttonProps: {
          'aria-haspopup': 'menu',
          'aria-expanded': open,
          onClick: () => setOpen((v) => !v),
        },
      })}

      {open && (
        <div
          ref={menuRef}
          role="menu"
          aria-label={menuLabel}
          onKeyDown={handleMenuKeyDown}
          className={`absolute top-full mt-1.5 ${
            align === 'end' ? 'right-0' : 'left-0'
          } z-[var(--orb-z-dropdown)] min-w-[208px] rounded-[var(--orb-radius-xl)] bg-[var(--orb-bg-surface)] border border-[var(--orb-border-subtle)] shadow-[var(--orb-shadow-3)] py-1 divide-y divide-[var(--orb-divider)]`}
        >
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              role="menuitem"
              disabled={item.disabled}
              onClick={() => {
                if (item.disabled) return;
                close();
                item.onSelect();
              }}
              className={[
                'min-h-[44px] sm:min-h-[38px] w-full px-3.5 py-2 flex items-center justify-start gap-2.5 text-left text-xs font-medium transition-colors',
                item.disabled
                  ? 'opacity-45 cursor-not-allowed'
                  : item.tone === 'danger'
                    ? 'text-[var(--orb-danger-text)] hover:bg-[var(--orb-danger-soft)] cursor-pointer'
                    : 'text-[var(--orb-text-primary)] hover:bg-[var(--orb-bg-hover)] cursor-pointer',
              ].join(' ')}
            >
              {item.icon && (
                <Icon
                  icon={item.icon}
                  size="sm"
                  tone={item.tone === 'danger' ? 'danger' : 'muted'}
                  className="shrink-0"
                />
              )}
              <span className="truncate">{item.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                         MODAL / DIALOG (FOCUS TRAP)                        */
/* -------------------------------------------------------------------------- */
const MODAL_SIZE_CLASS: Record<'sm' | 'md' | 'lg' | 'xl' | 'full', string> = {
  sm: 'sm:max-w-sm',
  md: 'sm:max-w-md',
  lg: 'sm:max-w-2xl',
  xl: 'sm:max-w-4xl',
  full: 'sm:max-w-[92vw] sm:h-[88vh]',
};

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const selector = [
    'button:not([disabled])',
    '[href]',
    'input:not([disabled])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])',
  ].join(',');
  return Array.from(container.querySelectorAll<HTMLElement>(selector)).filter(
    (el) => el.offsetParent !== null || el === document.activeElement
  );
}

export function Modal({
  open,
  onClose,
  title,
  description,
  size = 'md',
  closeOnBackdrop = true,
  closeOnEsc = true,
  headerActions,
  footer,
  children,
  className = '',
  bodyClassName = 'p-5 overflow-y-auto orbit-scroll flex-1 min-h-0',
}: {
  open: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  description?: React.ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'full';
  closeOnBackdrop?: boolean;
  closeOnEsc?: boolean;
  headerActions?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  const titleId = useId();
  const descId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const prevFocused = document.activeElement as HTMLElement | null;

    const dialogEl = dialogRef.current;
    if (dialogEl) {
      const focusables = getFocusableElements(dialogEl);
      if (focusables.length > 0) {
        focusables[0].focus();
      } else {
        dialogEl.focus();
      }
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && closeOnEsc) {
        e.preventDefault();
        onCloseRef.current();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = getFocusableElements(dialogRef.current);
        if (focusables.length === 0) {
          e.preventDefault();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey) {
          if (document.activeElement === first || !dialogRef.current.contains(document.activeElement)) {
            e.preventDefault();
            last.focus();
          }
        } else if (document.activeElement === last || !dialogRef.current.contains(document.activeElement)) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      prevFocused?.focus?.();
    };
  }, [open, closeOnEsc]);

  if (!open) return null;

  return (
    <div
      data-testid="orbit-modal-backdrop"
      onClick={() => {
        if (closeOnBackdrop) onClose();
      }}
      className="fixed inset-0 z-[var(--orb-z-modal)] bg-[var(--orb-backdrop)] backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className={[
          'w-full bg-[var(--orb-bg-surface)] border border-[var(--orb-border-subtle)] shadow-[var(--orb-shadow-4)]',
          'rounded-t-[var(--orb-radius-2xl)] sm:rounded-[var(--orb-radius-2xl)] overflow-hidden flex flex-col max-h-[90vh]',
          MODAL_SIZE_CLASS[size],
          className,
        ]
          .filter(Boolean)
          .join(' ')}
      >
        {(title || headerActions) && (
          <div className="px-5 py-4 border-b border-[var(--orb-divider)] flex items-start justify-between gap-3 shrink-0">
            <div className="min-w-0 space-y-0.5">
              {title && (
                <h2
                  id={titleId}
                  className="text-base font-bold font-display text-[var(--orb-text-primary)] truncate"
                >
                  {title}
                </h2>
              )}
              {description && (
                <p id={descId} className="text-xs text-[var(--orb-text-muted)]">
                  {description}
                </p>
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {headerActions}
              <IconButton icon={X} label="Kapat" size="sm" onClick={onClose} />
            </div>
          </div>
        )}

        <div className={bodyClassName}>{children}</div>

        {footer && (
          <div className="px-5 py-3.5 border-t border-[var(--orb-divider)] bg-[var(--orb-bg-dock)] flex items-center justify-end gap-2.5 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                                    TOAST                                   */
/* -------------------------------------------------------------------------- */
export type ToastTone = 'info' | 'success' | 'warning' | 'danger';

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  tone?: ToastTone;
  durationMs?: number;
}

interface ToastContextValue {
  toasts: ToastItem[];
  toast: (input: Omit<ToastItem, 'id'>) => string;
  dismiss: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const TOAST_ICON_MAP: Record<ToastTone, LucideIcon> = {
  info: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  danger: AlertCircle,
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback(
    (input: Omit<ToastItem, 'id'>) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const next: ToastItem = { tone: 'info', durationMs: 3600, ...input, id };
      setToasts((prev) => [...prev.slice(-3), next]);
      if (next.durationMs && next.durationMs > 0) {
        window.setTimeout(() => dismiss(id), next.durationMs);
      }
      return id;
    },
    [dismiss]
  );

  return (
    <ToastContext.Provider value={{ toasts, toast, dismiss }}>
      {children}
      <div
        role="region"
        aria-label="Bildirimler"
        aria-live="polite"
        className="fixed bottom-4 right-4 z-[var(--orb-z-toast)] flex flex-col gap-2 w-[min(360px,calc(100vw-2rem))] pointer-events-none"
      >
        {toasts.map((item) => {
          const tone = item.tone || 'info';
          return (
            <div
              key={item.id}
              role={tone === 'danger' ? 'alert' : 'status'}
              className="pointer-events-auto rounded-[var(--orb-radius-xl)] bg-[var(--orb-bg-surface)] border border-[var(--orb-border-strong)] shadow-[var(--orb-shadow-4)] px-3.5 py-3 flex items-start gap-3"
            >
              <span className="pt-0.5 shrink-0">
                <Icon icon={TOAST_ICON_MAP[tone]} size="md" tone={tone} />
              </span>
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="text-sm font-semibold text-[var(--orb-text-primary)]">{item.title}</p>
                {item.description && (
                  <p className="text-xs text-[var(--orb-text-muted)]">{item.description}</p>
                )}
              </div>
              <IconButton
                icon={X}
                label="Bildirimi kapat"
                size="sm"
                onClick={() => dismiss(item.id)}
              />
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return {
      toasts: [],
      toast: () => '',
      dismiss: () => {},
    };
  }
  return ctx;
}
