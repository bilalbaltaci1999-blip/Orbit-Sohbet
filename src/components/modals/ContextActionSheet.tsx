import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { IconButton, ScrollArea } from '../../design-system';

export interface ContextActionItem {
  id: string;
  label: string;
  sublabel?: string;
  icon?: React.ReactNode;
  tone?: 'default' | 'accent' | 'danger' | 'amber';
  onClick: () => void;
}

export function ContextActionSheet({
  open,
  title,
  subtitle,
  badge,
  topSlot,
  items,
  onClose,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  badge?: React.ReactNode;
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
            initial={{ y: 36, scale: 0.97, opacity: 0 }}
            animate={{ y: 0, scale: 1, opacity: 1 }}
            exit={{ y: 24, scale: 0.97, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="orbit-panel w-full sm:max-w-[360px] rounded-t-[var(--orb-radius-xl)] sm:rounded-[var(--orb-radius-xl)] overflow-hidden shadow-[var(--orb-shadow-4)]"
          >
            <div className="w-10 h-1 rounded-full bg-[var(--orb-border-strong)] mx-auto mt-2.5 sm:hidden" />

            {/* Header */}
            <div className="px-4 py-3.5 border-b border-[var(--orb-divider)] flex items-center justify-between gap-3">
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

            {topSlot && (
              <div className="px-3.5 py-3 border-b border-[var(--orb-divider)] bg-[var(--orb-bg-dock)]">
                {topSlot}
              </div>
            )}

            {/* Action List */}
            <ScrollArea maxHeight="60vh" className="p-2 space-y-1">
              {items.map((item) => {
                const toneClass =
                  item.tone === 'danger'
                    ? 'text-[var(--orb-danger-text)] hover:bg-[var(--orb-danger-soft)]'
                    : item.tone === 'accent'
                      ? 'text-[var(--orb-accent-text)] hover:bg-[var(--orb-accent-soft)]'
                      : item.tone === 'amber'
                        ? 'text-[var(--orb-warning-text)] hover:bg-[var(--orb-warning-soft)]'
                        : 'text-[var(--orb-text-primary)] hover:bg-[var(--orb-bg-hover)]';

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      item.onClick();
                      onClose();
                    }}
                    className={`w-full min-h-[44px] sm:min-h-[38px] px-3 py-2.5 rounded-[var(--orb-radius-lg)] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${toneClass}`}
                  >
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold truncate">{item.label}</p>
                      {item.sublabel && (
                        <p className="text-[11px] text-[var(--orb-text-muted)] truncate">
                          {item.sublabel}
                        </p>
                      )}
                    </div>
                    {item.icon && <span className="shrink-0 opacity-85">{item.icon}</span>}
                  </button>
                );
              })}
            </ScrollArea>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
