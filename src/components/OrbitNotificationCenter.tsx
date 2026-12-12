import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AtSign,
  Bell,
  Bookmark,
  Calendar,
  Check,
  CheckCheck,
  Clock,
  Hash,
  Megaphone,
  MessageCircle,
  PhoneCall,
  Reply,
  Settings,
  ShieldCheck,
  Smile,
  SmilePlus,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { Badge, Button, Icon, IconButton, ScrollArea } from '../design-system';
import {
  formatRelativeNotificationTime,
  getNotificationCategoryLabel,
} from '../lib/orbitNotifications';
import {
  ORBIT_STATUS_META,
  type OrbitNotificationItem,
  type OrbitNotificationType,
  type OrbitPresenceStatus,
} from '../lib/orbitTypes';
import { formatOrbsBalance } from '../lib/orbitValidation';
import { OrbitAvatar } from './OrbitBrand';

export type NotificationFilterTab = 'all' | 'unread' | 'mentions';

function getNotificationIcon(type: OrbitNotificationType) {
  switch (type) {
    case 'dm':
      return MessageCircle;
    case 'channel_message':
      return Hash;
    case 'reply':
      return Reply;
    case 'reaction':
      return SmilePlus;
    case 'friend_add':
      return UserPlus;
    case 'friend_accept':
      return UserCheck;
    case 'mention':
      return AtSign;
    case 'announcement':
      return Megaphone;
    case 'event':
      return Calendar;
    case 'voice_call':
      return PhoneCall;
    case 'admin_notice':
      return ShieldCheck;
    default:
      return Bell;
  }
}

export function OrbitNotificationCenter({
  open,
  notifications,
  currentStatus,
  orbsBalance,
  bookmarksCount,
  pendingRemindersCount,
  onClose,
  onNavigate,
  onMarkRead,
  onMarkAllRead,
  onDeleteNotification,
  onClearAllNotifications,
  onChangeStatus,
  onOpenStatusModal,
  onOpenBookmarks,
  onOpenReminders,
  onOpenNotificationSettings,
}: {
  open: boolean;
  notifications: OrbitNotificationItem[];
  currentStatus: OrbitPresenceStatus;
  orbsBalance: number;
  bookmarksCount: number;
  pendingRemindersCount: number;
  onClose: () => void;
  onNavigate: (item: OrbitNotificationItem) => void;
  onMarkRead: (notificationId: string, read: boolean) => void;
  onMarkAllRead: () => void;
  onDeleteNotification: (notificationId: string) => void;
  onClearAllNotifications: () => void;
  onChangeStatus: (status: OrbitPresenceStatus) => void;
  onOpenStatusModal: () => void;
  onOpenBookmarks: () => void;
  onOpenReminders: () => void;
  onOpenNotificationSettings: () => void;
}) {
  const [filterTab, setFilterTab] = useState<NotificationFilterTab>('all');
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (panelRef.current?.contains(target)) return;
      if (target.closest('[data-orbit-notif-trigger]')) return;
      onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
    };
  }, [onClose, open]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const mentionCount = useMemo(
    () =>
      notifications.filter(
        (n) => n.type === 'mention' || n.type === 'reply' || n.type === 'dm'
      ).length,
    [notifications]
  );

  const filteredNotifications = useMemo(() => {
    if (filterTab === 'unread') {
      return notifications.filter((n) => !n.read);
    }
    if (filterTab === 'mentions') {
      return notifications.filter(
        (n) => n.type === 'mention' || n.type === 'reply' || n.type === 'dm'
      );
    }
    return notifications;
  }, [notifications, filterTab]);

  if (!open) return null;

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-label="Bildirim Merkezi"
      className="fixed inset-x-3 bottom-[calc(4rem+env(safe-area-inset-bottom))] lg:inset-x-auto lg:left-[76px] lg:bottom-16 lg:w-[23.5rem] max-h-[76dvh] lg:max-h-[34rem] orbit-panel rounded-[var(--orb-radius-lg)] flex flex-col overflow-hidden z-[var(--orb-z-popover)] shadow-[var(--orb-shadow-4)]"
    >
      {/* Header */}
      <div className="px-3.5 py-2.5 border-b border-[var(--orb-divider)] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Icon icon={Bell} size="sm" tone="accent" className="shrink-0" />
          <span className="text-xs font-bold text-[var(--orb-text-primary)] truncate">
            Bildirim Merkezi
          </span>
          {unreadCount > 0 && (
            <Badge tone="danger" size="sm">
              {unreadCount} okunmamış
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <IconButton
            icon={Settings}
            label="Bildirim Ayarları"
            size="sm"
            onClick={() => {
              onClose();
              onOpenNotificationSettings();
            }}
          />
          <IconButton icon={X} label="Bildirim Merkezini Kapat" size="sm" onClick={onClose} />
        </div>
      </div>

      {/* Quick Presence Strip */}
      <div className="px-3 py-2.5 border-b border-[var(--orb-divider)] bg-[var(--orb-bg-dock)]/60 space-y-2 shrink-0">
        <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Çevrimiçi durumu seç">
          {(Object.keys(ORBIT_STATUS_META) as OrbitPresenceStatus[]).map((st) => {
            const active = currentStatus === st;
            return (
              <button
                key={st}
                type="button"
                onClick={() => onChangeStatus(st)}
                className={`min-h-[30px] px-2 py-1 rounded-[var(--orb-radius-md)] border text-left flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer transition-colors ${
                  active
                    ? 'bg-[var(--orb-accent-soft)] border-[var(--orb-accent)] text-[var(--orb-text-primary)]'
                    : 'bg-[var(--orb-bg-surface)] border-[var(--orb-border-subtle)] text-[var(--orb-text-muted)] hover:bg-[var(--orb-bg-hover)] hover:text-[var(--orb-text-primary)]'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${ORBIT_STATUS_META[st].dotClass}`}
                />
                <span className="truncate">{ORBIT_STATUS_META[st].label}</span>
              </button>
            );
          })}
        </div>
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenStatusModal();
            }}
            className="text-[11px] font-semibold text-[var(--orb-accent-text)] hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <Icon icon={Smile} size="xs" tone="accent" />
            <span>Özel Durumu Düzenle</span>
          </button>
          <span className="text-[11px] font-semibold text-[var(--orb-warning-text)] tabular-nums">
            {formatOrbsBalance(orbsBalance)} ORBS
          </span>
        </div>
      </div>

      {/* Filter Tabs + Bulk Actions */}
      <div className="px-3 py-2 border-b border-[var(--orb-divider)] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1" role="tablist" aria-label="Bildirim filtreleri">
          {(
            [
              { id: 'all', label: 'Tümü', count: notifications.length },
              { id: 'unread', label: 'Okunmamış', count: unreadCount },
              { id: 'mentions', label: 'Bahsetme & DM', count: mentionCount },
            ] as const
          ).map((tab) => {
            const active = filterTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilterTab(tab.id)}
                className={`px-2 py-1 rounded-[var(--orb-radius-sm)] text-[11px] font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--orb-accent)] text-[var(--orb-text-on-accent)]'
                    : 'text-[var(--orb-text-muted)] hover:bg-[var(--orb-bg-hover)] hover:text-[var(--orb-text-primary)]'
                }`}
              >
                {tab.label}
                {tab.count > 0 ? ` (${tab.count})` : ''}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {unreadCount > 0 && (
            <IconButton
              icon={CheckCheck}
              label="Tümünü okundu işaretle"
              size="sm"
              tone="ghost"
              onClick={onMarkAllRead}
            />
          )}
          {notifications.length > 0 && (
            <IconButton
              icon={Trash2}
              label="Tüm bildirimleri temizle"
              size="sm"
              tone="danger"
              onClick={onClearAllNotifications}
            />
          )}
        </div>
      </div>

      {/* Real-time Notification Feed */}
      <ScrollArea className="flex-1 min-h-[10rem] p-2.5 space-y-1.5">
        {filteredNotifications.length === 0 ? (
          <div className="py-8 px-3 text-center space-y-1.5">
            <div className="w-9 h-9 rounded-full bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] flex items-center justify-center mx-auto">
              <Icon icon={Bell} size="sm" tone="muted" />
            </div>
            <p className="text-xs font-semibold text-[var(--orb-text-primary)]">
              {filterTab === 'unread'
                ? 'Okunmamış bildirimin yok'
                : filterTab === 'mentions'
                  ? 'Henüz bahsetme veya direkt mesaj bildirimi yok'
                  : 'Henüz bildirim yok'}
            </p>
            <p className="text-[11px] text-[var(--orb-text-muted)] leading-relaxed">
              Yeni mesaj, yanıt, tepki, arkadaşlık veya arama gerçekleştiğinde burada anlık
              olarak görünecektir.
            </p>
          </div>
        ) : (
          filteredNotifications.map((item) => {
            const CategoryIcon = getNotificationIcon(item.type);
            const createdMs = item.createdAt?.toMillis ? item.createdAt.toMillis() : null;
            return (
              <div
                key={item.id}
                className={`group rounded-[var(--orb-radius-md)] border p-2.5 transition-colors flex items-start gap-2.5 ${
                  item.read
                    ? 'bg-[var(--orb-bg-dock)]/60 border-[var(--orb-border-subtle)] hover:bg-[var(--orb-bg-hover)]'
                    : 'bg-[var(--orb-accent-soft)]/35 border-[var(--orb-accent)]/40 hover:bg-[var(--orb-accent-soft)]/50'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onNavigate(item)}
                  className="flex items-start gap-2.5 flex-1 min-w-0 text-left cursor-pointer"
                >
                  <div className="relative shrink-0 mt-0.5">
                    <OrbitAvatar
                      avatarId={item.senderAvatarId}
                      customUrl={item.senderCustomAvatarUrl}
                      displayName={item.senderName}
                      size="sm"
                    />
                    <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-[var(--orb-bg-surface)] border border-[var(--orb-border-subtle)] flex items-center justify-center">
                      <Icon
                        icon={CategoryIcon}
                        size="xs"
                        tone={item.type === 'voice_call' ? 'success' : 'accent'}
                        className="w-2.5 h-2.5"
                      />
                    </span>
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--orb-accent-text)] truncate">
                        {getNotificationCategoryLabel(item.type)}
                      </span>
                      <span className="text-[10px] text-[var(--orb-text-muted)] tabular-nums shrink-0 inline-flex items-center gap-1">
                        {!item.read && (
                          <span
                            aria-label="Okunmadı"
                            className="w-1.5 h-1.5 rounded-full bg-[var(--orb-accent)] shrink-0"
                          />
                        )}
                        {formatRelativeNotificationTime(createdMs)}
                      </span>
                    </div>
                    <p
                      className={`text-xs leading-snug line-clamp-1 ${
                        item.read
                          ? 'font-medium text-[var(--orb-text-primary)]'
                          : 'font-bold text-[var(--orb-text-primary)]'
                      }`}
                    >
                      {item.title}
                    </p>
                    <p className="text-[11px] text-[var(--orb-text-muted)] line-clamp-2 leading-snug">
                      {item.body}
                    </p>
                  </div>
                </button>

                <div className="flex flex-col gap-0.5 shrink-0">
                  <IconButton
                    icon={Check}
                    label={item.read ? 'Okunmadı işaretle' : 'Okundu işaretle'}
                    size="sm"
                    tone="ghost"
                    active={!item.read}
                    className="!w-6 !h-6"
                    onClick={(e) => {
                      e.stopPropagation();
                      onMarkRead(item.id, !item.read);
                    }}
                  />
                  <IconButton
                    icon={Trash2}
                    label="Bildirimi sil"
                    size="sm"
                    tone="danger"
                    className="!w-6 !h-6"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteNotification(item.id);
                    }}
                  />
                </div>
              </div>
            );
          })
        )}
      </ScrollArea>

      {/* Footer Bookmarks & Reminders */}
      <div className="p-2.5 border-t border-[var(--orb-divider)] grid grid-cols-2 gap-1.5 shrink-0 bg-[var(--orb-bg-dock)]/40">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          leftIcon={Bookmark}
          onClick={() => {
            onClose();
            onOpenBookmarks();
          }}
        >
          Kaydedilen ({bookmarksCount})
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          leftIcon={Clock}
          onClick={() => {
            onClose();
            onOpenReminders();
          }}
        >
          Hatırlatıcı ({pendingRemindersCount})
        </Button>
      </div>
    </div>
  );
}
