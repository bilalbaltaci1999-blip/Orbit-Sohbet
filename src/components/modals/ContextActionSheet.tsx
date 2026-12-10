import React, { useEffect, useMemo } from 'react';
import { ChevronRight, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { IconButton } from '../../design-system';

export interface ContextActionItem {
  id: string;
  label: string;
  sublabel?: string;
  icon?: React.ReactNode;
  tone?: 'default' | 'accent' | 'danger' | 'amber';
  group?: string;
  hasSubmenu?: boolean;
  disabled?: boolean;
  onClick: () => void;
}

export function ContextActionSheet({
  open,
  title,
  subtitle,
  badge,
  hideHeader = false,
  topSlot,
  items,
  onClose,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  badge?: React.ReactNode;
  hideHeader?: boolean;
  topSlot?: React.ReactNode;
  items: ContextActionItem[];
  onClose: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const groupedSections = useMemo(() => {
    const order: string[] = [];
    const buckets = new Map<string, ContextActionItem[]>();
    for (const item of items) {
      const key = item.group ?? (item.tone === 'danger' ? '__danger' : '__default');
      if (!buckets.has(key)) {
        buckets.set(key, []);
        order.push(key);
      }
      buckets.get(key)!.push(item);
    }
    return order.map((key) => ({ key, items: buckets.get(key)! }));
  }, [items]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-[var(--orb-z-popover)] bg-[var(--orb-backdrop)] backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={{ y: 40, scale: 0.98, opacity: 0 }}
            animate={{ y: 0, scale: 1, opacity: 1 }}
            exit={{ y: 28, scale: 0.98, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-[400px] max-h-[86vh] flex flex-col rounded-t-[20px] sm:rounded-[20px] overflow-hidden bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] shadow-[var(--orb-shadow-4)]"
          >
            {/* Top Drag Pill */}
            <div
              className={`pt-2.5 pb-1.5 flex justify-center shrink-0 ${hideHeader ? '' : 'sm:hidden'}`}
              onClick={onClose}
              aria-hidden="true"
            >
              <div className="w-9 h-1 rounded-full bg-[var(--orb-border-strong)]/70" />
            </div>

            {/* Optional Header (used for server/channel sheets) */}
            {!hideHeader && (
              <div className="px-4 py-3 border-b border-[var(--orb-divider)] flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  {badge && <div className="shrink-0">{badge}</div>}
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-[var(--orb-text-primary)] truncate">
                      {title}
                    </h3>
                    {subtitle && (
                      <p className="text-[11px] text-[var(--orb-text-muted)] truncate">
                        {subtitle}
                      </p>
                    )}
                  </div>
                </div>
                <IconButton icon={X} label="Kapat" size="sm" onClick={onClose} />
              </div>
            )}

            {/* Scrollable Body */}
            <div className="flex-1 min-h-0 overflow-y-auto orbit-scroll overscroll-contain px-3.5 pt-1.5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-3">
              {topSlot && <div>{topSlot}</div>}

              {groupedSections.map((section) => (
                <div
                  key={section.key}
                  className="rounded-[16px] bg-[var(--orb-bg-elevated)] border border-[var(--orb-border-subtle)] overflow-hidden divide-y divide-[var(--orb-divider)]"
                >
                  {section.items.map((item) => {
                    const toneClass =
                      item.tone === 'danger'
                        ? 'text-[var(--orb-danger-text)] hover:bg-[var(--orb-danger-soft)] active:bg-[var(--orb-danger-soft)]'
                        : item.tone === 'accent'
                          ? 'text-[var(--orb-accent-text)] hover:bg-[var(--orb-accent-soft)] active:bg-[var(--orb-bg-hover)]'
                          : item.tone === 'amber'
                            ? 'text-[var(--orb-warning-text)] hover:bg-[var(--orb-warning-soft)] active:bg-[var(--orb-bg-hover)]'
                            : 'text-[var(--orb-text-primary)] hover:bg-[var(--orb-bg-hover)] active:bg-[var(--orb-bg-active)]';

                    return (
                      <button
                        key={item.id}
                        type="button"
                        disabled={item.disabled}
                        onClick={() => {
                          item.onClick();
                          onClose();
                        }}
                        className={`w-full min-h-[50px] sm:min-h-[46px] px-4 py-3 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer disabled:opacity-50 ${toneClass}`}
                      >
                        <div className="flex items-center gap-3.5 min-w-0 flex-1">
                          {item.icon && (
                            <span className="w-5 h-5 flex items-center justify-center shrink-0 opacity-90">
                              {item.icon}
                            </span>
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="text-[15px] sm:text-[14px] font-medium leading-tight truncate">
                              {item.label}
                            </p>
                            {item.sublabel && (
                              <p className="text-[11px] text-[var(--orb-text-muted)] truncate mt-0.5">
                                {item.sublabel}
                              </p>
                            )}
                          </div>
                        </div>
                        {item.hasSubmenu && (
                          <ChevronRight className="w-4 h-4 text-[var(--orb-text-muted)] shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
