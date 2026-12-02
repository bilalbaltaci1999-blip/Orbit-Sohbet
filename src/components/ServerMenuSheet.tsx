import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  BellOff,
  Calendar,
  Check,
  CheckCheck,
  ChevronRight,
  Compass,
  FolderKanban,
  Hash,
  Loader2,
  Lock,
  LogOut,
  Megaphone,
  MessageSquare,
  MessageSquareText,
  Plus,
  Radio,
  Rocket,
  Search,
  Settings,
  Shield,
  ShieldAlert,
  Sparkles,
  Unlock,
  User,
  UserPlus,
  Volume2,
  X,
} from 'lucide-react';
import { apiFetch, ApiError, resolveMediaUrl } from '../client/api.ts';
import { useAuth } from '../client/AuthContext.tsx';
import { useToast } from '../client/ToastContext.tsx';
import { formatOrbitInviteDisplay, formatOrbitInviteUrl } from '../shared/invites.ts';
import type { Permission } from '../shared/permissions.ts';
import type { Channel, ServerMemberPreferences, ServerSummary, UserWallet } from '../shared/types.ts';
import { ServerOfficialBadgeChip } from './BotBadge.tsx';

type SheetSubView = 'main' | 'notifications' | 'boost' | 'channels' | 'raid_report' | 'security';

const DEFAULT_MEMBER_PREFS: ServerMemberPreferences = {
  showAllChannels: true,
  hideMutedChannels: false,
  allowServerDms: true,
  allowMessageRequests: true,
};

function OrbitSwitch({
  checked,
  disabled,
  label,
  description,
  onToggle,
}: {
  checked: boolean;
  disabled?: boolean;
  label: string;
  description?: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={onToggle}
      className="w-full px-3.5 py-2.5 min-h-[48px] text-left hover:bg-slate-50 dark:hover:bg-[#1F2136] flex items-center justify-between gap-3 transition-colors disabled:opacity-60"
    >
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-medium text-slate-900 dark:text-[#F8FAFC] leading-snug">{label}</p>
        {description && (
          <p className="text-[11px] text-slate-500 dark:text-[#8E90A6] leading-tight mt-0.5">{description}</p>
        )}
      </div>
      <span
        aria-hidden="true"
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 ${
          checked ? 'bg-[#7C3AED]' : 'bg-slate-300 dark:bg-[#2E3048]'
        }`}
      >
        <span
          className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-sm transition-transform duration-200 ${
            checked ? 'translate-x-5.5' : 'translate-x-1'
          }`}
        />
      </span>
    </button>
  );
}

export function ServerMenuSheet({
  server: initialServer,
  channels: initialChannels,
  permissions: initialPermissions,
  activeChannelId,
  onClose,
  onServerPatched,
  onMarkedAllRead,
  onNavigateChannel,
  onOpenSettings,
  onCreateChannel,
  onCreateEvent,
  onEditServerProfile,
  onOpenNitroBoost,
  onLeaveServer,
  onRefreshServer,
}: {
  server: ServerSummary;
  channels: Channel[];
  permissions: Permission[];
  activeChannelId?: string;
  onClose: () => void;
  onServerPatched: (updated: ServerSummary) => void;
  onMarkedAllRead: (serverId: string) => void;
  onNavigateChannel: (serverId: string, channelId: string) => void;
  onOpenSettings: (server: ServerSummary) => void;
  onCreateChannel: (server: ServerSummary, type: 'text' | 'category') => void;
  onCreateEvent: (server: ServerSummary) => void;
  onEditServerProfile: (server: ServerSummary) => void;
  onOpenNitroBoost: (server: ServerSummary) => void;
  onLeaveServer: (serverId: string) => void;
  onRefreshServer: (serverId: string) => void;
}) {
  const { profile: me, updateProfileState } = useAuth();
  const { showToast } = useToast();

  const [server, setServer] = useState<ServerSummary>(initialServer);
  const [channels, setChannels] = useState<Channel[]>(initialChannels);
  const [permissions, setPermissions] = useState<Permission[]>(initialPermissions);
  const [subView, setSubView] = useState<SheetSubView>('main');

  // Drag-down to close state
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);
  const dragStartYRef = useRef<number | null>(null);
  const dragCanCloseRef = useRef(false);
  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  // Action busy states
  const [readBusy, setReadBusy] = useState(false);
  const [inviteBusy, setInviteBusy] = useState(false);
  const [notifBusy, setNotifBusy] = useState(false);
  const [prefBusyKey, setPrefBusyKey] = useState<string | null>(null);
  const [wallet, setWallet] = useState<UserWallet | null>(null);
  const [walletLoading, setWalletLoading] = useState(false);
  const [boostBusy, setBoostBusy] = useState(false);

  // Channel browser search
  const [channelQuery, setChannelQuery] = useState('');

  // Raid report form
  const [raidReason, setRaidReason] = useState('Toplu bot ve spam saldırısı');
  const [raidNote, setRaidNote] = useState('');
  const [raidBusy, setRaidBusy] = useState(false);

  // Security actions state
  const [securityBusy, setSecurityBusy] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);

  // Keep synced when prop server updates
  useEffect(() => {
    setServer((prev) => (prev.id === initialServer.id ? { ...prev, ...initialServer } : initialServer));
  }, [initialServer]);

  useEffect(() => {
    if (initialChannels.length > 0) {
      setChannels(initialChannels);
    }
  }, [initialChannels]);

  useEffect(() => {
    if (initialPermissions.length > 0) {
      setPermissions(initialPermissions);
    }
  }, [initialPermissions]);

  // Always hydrate fresh details (onlineCount, permissions, channels, memberPrefs) for target server
  useEffect(() => {
    let cancelled = false;
    apiFetch<{
      server: ServerSummary;
      channels: Channel[];
      myPermissions: Permission[];
    }>(`/servers/${initialServer.id}`)
      .then((res) => {
        if (cancelled) return;
        setServer(res.server);
        setChannels(res.channels || []);
        setPermissions(res.myPermissions || []);
        onServerPatched(res.server);
      })
      .catch(() => {
        // Ignore transient network error; use initialServer fallback
      });
    return () => {
      cancelled = true;
    };
  }, [initialServer.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fetch ORBS wallet when boost sub-view opens
  useEffect(() => {
    if (subView !== 'boost') return;
    let cancelled = false;
    setWalletLoading(true);
    apiFetch<{ wallet: UserWallet }>('/wallet/me')
      .then((res) => {
        if (!cancelled) setWallet(res.wallet);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setWalletLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [subView]);

  // Close on Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (subView !== 'main') setSubView('main');
        else onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, subView]);

  const isOwner = Boolean(me?.userId && server.ownerId === me.userId);
  const canManageChannels = Boolean(isOwner || permissions.includes('MANAGE_CHANNELS'));
  const canManageServer = Boolean(isOwner || permissions.includes('MANAGE_SERVER'));
  const canManageEvents = Boolean(isOwner || canManageServer || canManageChannels);
  const canCreateInvites = Boolean(isOwner || permissions.includes('CREATE_INVITES'));
  const showCreateGroup = canManageChannels || canManageEvents;

  const memberPrefs: ServerMemberPreferences = server.memberPrefs || DEFAULT_MEMBER_PREFS;
  const unreadCount = server.unreadCount || 0;
  const hasUnread = unreadCount > 0;
  const onlineCount = server.onlineCount ?? 0;
  const memberCount = server.memberCount ?? 1;

  // Touch drag-down to close handlers
  const handleTouchStart = useCallback((e: React.TouchEvent, forceHandle = false) => {
    const touch = e.touches[0];
    if (!touch) return;
    const scrollTop = scrollBodyRef.current?.scrollTop ?? 0;
    if (!forceHandle && scrollTop > 4) {
      dragCanCloseRef.current = false;
      return;
    }
    dragCanCloseRef.current = true;
    dragStartYRef.current = touch.clientY;
    setIsDragging(true);
  }, []);

  const handleTouchMove = useCallback((e: React.TouchEvent) => {
    if (!dragCanCloseRef.current || dragStartYRef.current === null) return;
    const touch = e.touches[0];
    if (!touch) return;
    const delta = touch.clientY - dragStartYRef.current;
    if (delta > 0) {
      setDragY(delta);
    } else {
      setDragY(0);
    }
  }, []);

  const handleTouchEnd = useCallback(() => {
    if (!dragCanCloseRef.current) return;
    setIsDragging(false);
    if (dragY > 72) {
      onClose();
    } else {
      setDragY(0);
    }
    dragStartYRef.current = null;
    dragCanCloseRef.current = false;
  }, [dragY, onClose]);

  const handleMouseDragStart = useCallback((e: React.MouseEvent) => {
    dragCanCloseRef.current = true;
    dragStartYRef.current = e.clientY;
    setIsDragging(true);
    const onMove = (ev: MouseEvent) => {
      if (dragStartYRef.current === null) return;
      const delta = ev.clientY - dragStartYRef.current;
      setDragY(delta > 0 ? delta : 0);
    };
    const onUp = (ev: MouseEvent) => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      const finalDelta = dragStartYRef.current !== null ? ev.clientY - dragStartYRef.current : 0;
      setIsDragging(false);
      dragStartYRef.current = null;
      dragCanCloseRef.current = false;
      if (finalDelta > 72) {
        onClose();
      } else {
        setDragY(0);
      }
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }, [onClose]);

  const handleInvite = async () => {
    if (inviteBusy) return;
    if (!canCreateInvites) {
      showToast('Bu sunucuda davet oluşturma yetkiniz bulunmuyor.', 'error');
      return;
    }
    setInviteBusy(true);
    try {
      const res = await apiFetch<{ invite: { code: string } }>(`/servers/${server.id}/invites`, {
        method: 'POST',
        body: JSON.stringify({ expiresInHours: 168 }),
      });
      const url = formatOrbitInviteUrl(res.invite.code);
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        try {
          await navigator.share({
            title: `${server.name} · Orbit Sunucu Daveti`,
            text: `${server.name} sunucusuna Orbit'te katıl!`,
            url,
          });
          onClose();
          return;
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') {
            return;
          }
        }
      }
      await navigator.clipboard?.writeText(url);
      showToast(`Davet bağlantısı kopyalandı: ${formatOrbitInviteDisplay(res.invite.code)}`, 'success');
      onClose();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Davet bağlantısı oluşturulamadı.', 'error');
    } finally {
      setInviteBusy(false);
    }
  };

  const handleMarkAllRead = async () => {
    if (!hasUnread || readBusy) return;
    setReadBusy(true);
    try {
      const res = await apiFetch<{ server: ServerSummary }>(`/servers/${server.id}/read`, { method: 'POST' });
      const updated = { ...res.server, unreadCount: 0 };
      setServer(updated);
      onServerPatched(updated);
      onMarkedAllRead(server.id);
      showToast(`${server.name} sunucusundaki tüm mesajlar okundu işaretlendi.`, 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Okundu olarak işaretlenemedi.', 'error');
    } finally {
      setReadBusy(false);
    }
  };

  const handleSetNotificationLevel = async (level: 'all' | 'mentions' | 'muted') => {
    if (notifBusy) return;
    const prevLevel = server.notificationLevel;
    setServer((prev) => ({ ...prev, notificationLevel: level }));
    setNotifBusy(true);
    try {
      const res = await apiFetch<{ level: 'all' | 'mentions' | 'muted'; server?: ServerSummary }>(
        `/servers/${server.id}/notifications`,
        {
          method: 'PATCH',
          body: JSON.stringify({ level }),
        }
      );
      const updated = res.server || { ...server, notificationLevel: res.level };
      setServer(updated);
      onServerPatched(updated);
      showToast(
        level === 'all'
          ? 'Bildirimler: Tüm mesajlar'
          : level === 'mentions'
          ? 'Bildirimler: Sadece bahsedilmeler'
          : 'Sunucu bildirimleri sessize alındı',
        'info'
      );
    } catch (err) {
      setServer((prev) => ({ ...prev, notificationLevel: prevLevel }));
      showToast(err instanceof ApiError ? err.message : 'Bildirim ayarı güncellenemedi.', 'error');
    } finally {
      setNotifBusy(false);
    }
  };

  const handleToggleMemberPref = async (key: keyof ServerMemberPreferences) => {
    if (prefBusyKey) return;
    const prevPrefs = memberPrefs;
    const nextPrefs: ServerMemberPreferences = { ...prevPrefs, [key]: !prevPrefs[key] };
    setServer((prev) => ({ ...prev, memberPrefs: nextPrefs }));
    onServerPatched({ ...server, memberPrefs: nextPrefs });
    setPrefBusyKey(key);
    try {
      const res = await apiFetch<{ memberPrefs: ServerMemberPreferences; server?: ServerSummary }>(
        `/servers/${server.id}/member-preferences`,
        {
          method: 'PATCH',
          body: JSON.stringify({ [key]: nextPrefs[key] }),
        }
      );
      const updated = res.server || { ...server, memberPrefs: res.memberPrefs };
      setServer(updated);
      onServerPatched(updated);
    } catch (err) {
      const rolledBack = { ...server, memberPrefs: prevPrefs };
      setServer(rolledBack);
      onServerPatched(rolledBack);
      showToast(err instanceof ApiError ? err.message : 'Tercih kaydedilemedi.', 'error');
    } finally {
      setPrefBusyKey(null);
    }
  };

  const handleBoostWithOrbs = async () => {
    if (boostBusy) return;
    setBoostBusy(true);
    try {
      const res = await apiFetch<{
        ok: boolean;
        orbBalance: number;
        boostCost: number;
        boostCount: number;
        boostLevel: number;
        server?: ServerSummary;
      }>(`/servers/${server.id}/boost-orbs`, { method: 'POST' });

      if (wallet) {
        setWallet({ ...wallet, orbBalance: res.orbBalance });
      }
      if (me) {
        updateProfileState({ ...me, orbBalance: res.orbBalance });
      }
      const updated = res.server || {
        ...server,
        boostCount: res.boostCount,
        boostLevel: res.boostLevel,
        myBoosted: true,
      };
      setServer(updated);
      onServerPatched(updated);
      onRefreshServer(server.id);
      showToast(`${server.name} sunucusuna ORBS ile takviye sağlandı! (+40 XP)`, 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'ORBS takviyesi başarısız oldu.', 'error');
    } finally {
      setBoostBusy(false);
    }
  };

  const handleSubmitRaidReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (raidBusy) return;
    const reasonText = raidNote.trim() ? `${raidReason}: ${raidNote.trim()}` : raidReason;
    setRaidBusy(true);
    try {
      await apiFetch('/reports', {
        method: 'POST',
        body: JSON.stringify({
          targetType: 'server',
          targetId: server.id,
          serverId: server.id,
          category: 'raid',
          reason: reasonText.slice(0, 400),
        }),
      });
      showToast('İstila bildirimi Orbit güvenlik ekibine ve sunucu moderasyonuna iletildi.', 'success');
      setRaidNote('');
      setSubView('main');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'İstila bildirimi gönderilemedi.', 'error');
    } finally {
      setRaidBusy(false);
    }
  };

  const allTextChannelsLocked = useMemo(() => {
    const textOnes = channels.filter((c) => c.type === 'text' || c.type === 'announcement' || c.type === 'forum');
    return textOnes.length > 0 && textOnes.every((c) => Boolean(c.isLocked));
  }, [channels]);

  const handleToggleLockdown = async () => {
    if (securityBusy || !canManageServer) return;
    const nextLocked = !allTextChannelsLocked;
    setSecurityBusy(true);
    try {
      const res = await apiFetch<{ ok: boolean; locked: boolean; affectedChannels: number }>(
        `/servers/${server.id}/security/lockdown`,
        {
          method: 'POST',
          body: JSON.stringify({ locked: nextLocked }),
        }
      );
      setChannels((prev) =>
        prev.map((c) =>
          c.type === 'text' || c.type === 'announcement' || c.type === 'forum'
            ? { ...c, isLocked: res.locked }
            : c
        )
      );
      onRefreshServer(server.id);
      showToast(
        res.locked
          ? `Acil kanal kilidi etkinleştirildi (${res.affectedChannels} kanal kilitlendi).`
          : 'Acil kanal kilidi kaldırıldı.',
        res.locked ? 'info' : 'success'
      );
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Güvenlik kilidi uygulanamadı.', 'error');
    } finally {
      setSecurityBusy(false);
    }
  };

  const handleToggleServerSecurityField = async (field: 'invitesPaused' | 'raidProtection') => {
    if (securityBusy || !canManageServer) return;
    const nextVal = !server[field];
    setSecurityBusy(true);
    try {
      const res = await apiFetch<{ server: ServerSummary }>(`/servers/${server.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ [field]: nextVal }),
      });
      setServer(res.server);
      onServerPatched(res.server);
      onRefreshServer(server.id);
      if (field === 'invitesPaused') {
        showToast(nextVal ? 'Sunucu davetleri duraklatıldı.' : 'Sunucu davetleri yeniden açıldı.', 'info');
      } else {
        showToast(nextVal ? 'İstila koruması etkinleştirildi.' : 'İstila koruması kapatıldı.', 'info');
      }
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Güvenlik ayarı güncellenemedi.', 'error');
    } finally {
      setSecurityBusy(false);
    }
  };

  const handleLeaveConfirmed = async () => {
    if (securityBusy || isOwner) return;
    setSecurityBusy(true);
    try {
      await apiFetch(`/servers/${server.id}/leave`, { method: 'POST' });
      showToast(`${server.name} sunucusundan ayrıldınız.`, 'info');
      onLeaveServer(server.id);
      onClose();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Sunucudan ayrılınamadı.', 'error');
    } finally {
      setSecurityBusy(false);
    }
  };

  const browsableChannels = useMemo(() => {
    const q = channelQuery.trim().toLocaleLowerCase('tr');
    return channels
      .filter((c) => c.type !== 'category')
      .filter((c) => !q || c.name.toLocaleLowerCase('tr').includes(q));
  }, [channels, channelQuery]);

  const renderChannelTypeIcon = (ch: Channel) => {
    if (ch.type === 'voice') {
      return ch.isStage ? (
        <Radio className="w-4 h-4 text-fuchsia-400 shrink-0" />
      ) : (
        <Volume2 className="w-4 h-4 text-emerald-400 shrink-0" />
      );
    }
    if (ch.type === 'announcement') return <Megaphone className="w-4 h-4 text-amber-400 shrink-0" />;
    if (ch.type === 'forum') return <MessageSquareText className="w-4 h-4 text-sky-400 shrink-0" />;
    return <Hash className="w-4 h-4 text-[#C084FC] shrink-0" />;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`${server.name} sunucu menüsü`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          transform: `translateY(${dragY}px)`,
          opacity: Math.max(0.45, 1 - dragY / 360),
          transition: isDragging ? 'none' : 'transform 220ms cubic-bezier(0.22,1,0.36,1), opacity 220ms ease',
        }}
        className="w-full max-w-lg max-h-[88dvh] flex flex-col rounded-t-[26px] bg-[#EEF1F7] dark:bg-[#0F101B] border-t border-x border-slate-200 dark:border-[#29293D] shadow-2xl overflow-hidden animate-orbit-slide-up"
      >
        {/* Drag Handle Area */}
        <div
          onTouchStart={(e) => handleTouchStart(e, true)}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchEnd}
          onMouseDown={handleMouseDragStart}
          className="pt-2.5 pb-1.5 px-4 flex flex-col items-center cursor-grab active:cursor-grabbing select-none shrink-0"
        >
          <div className="w-11 h-1.5 rounded-full bg-slate-400/50 dark:bg-slate-600/80" />
        </div>

        {/* Top Server Header */}
        <div
          onTouchStart={(e) => handleTouchStart(e, true)}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchEnd}
          className="px-4 pb-3 pt-1 flex items-center gap-3 border-b border-slate-200/80 dark:border-[#222337] shrink-0"
        >
          {subView !== 'main' ? (
            <button
              type="button"
              onClick={() => setSubView('main')}
              className="w-10 h-10 rounded-xl bg-white dark:bg-[#18192A] border border-slate-200 dark:border-[#29293D] flex items-center justify-center text-slate-600 dark:text-[#F8FAFC] hover:border-[#A855F7]/60 shrink-0"
              aria-label="Geri"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          ) : (
            <div className="w-12 h-12 rounded-2xl bg-white dark:bg-[#19192B] border border-[#7C3AED]/35 overflow-hidden flex items-center justify-center shrink-0 shadow-sm">
              {server.iconUrl ? (
                <img
                  src={resolveMediaUrl(server.iconUrl)}
                  alt={server.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="font-display font-bold text-sm text-[#C084FC]">
                  {server.name.slice(0, 2).toUpperCase()}
                </span>
              )}
            </div>
          )}

          <div className="min-w-0 flex-1">
            {subView === 'main' ? (
              <>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h3 className="font-display font-bold text-[15px] text-slate-900 dark:text-[#F8FAFC] truncate">
                    {server.name}
                  </h3>
                  {server.officialBadgeKey && server.officialBadgeKey !== 'none' && (
                    <ServerOfficialBadgeChip badgeKey={server.officialBadgeKey} />
                  )}
                  {(!server.officialBadgeKey || server.officialBadgeKey === 'none') &&
                    server.customBadgeLabel && (
                      <span
                        className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-bold border"
                        style={{
                          color: server.customBadgeColor || '#C084FC',
                          borderColor: `${server.customBadgeColor || '#A855F7'}55`,
                          backgroundColor: `${server.customBadgeColor || '#7C3AED'}1A`,
                        }}
                      >
                        {server.customBadgeLabel}
                      </span>
                    )}
                </div>
                <div className="flex items-center gap-3 mt-0.5 text-[11px] font-medium text-slate-500 dark:text-[#A1A1B5] tabular-nums">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                    <span>{onlineCount} Çevrim İçi</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-slate-400 dark:bg-slate-500 shrink-0" />
                    <span>{memberCount} Üye</span>
                  </span>
                </div>
              </>
            ) : (
              <div>
                <h3 className="font-display font-bold text-[15px] text-slate-900 dark:text-[#F8FAFC] truncate">
                  {subView === 'notifications'
                    ? 'Bildirim Ayarları'
                    : subView === 'boost'
                    ? 'Sunucu Takviyesi'
                    : subView === 'channels'
                    ? 'Kanallara Göz At'
                    : subView === 'raid_report'
                    ? 'İstila Bildir'
                    : 'Güvenlik Eylemleri'}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5] truncate">{server.name}</p>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="p-2 rounded-xl text-slate-400 hover:text-slate-900 dark:hover:text-[#F8FAFC] hover:bg-slate-200/60 dark:hover:bg-[#19192A] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div
          ref={scrollBodyRef}
          onTouchStart={(e) => handleTouchStart(e, false)}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchEnd}
          className="flex-1 overflow-y-auto px-3.5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-3"
        >
          {subView === 'main' && (
            <>
              {/* 4 Quick Action Buttons */}
              <div className="grid grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={() => setSubView('boost')}
                  className="py-2.5 px-1.5 rounded-2xl bg-white dark:bg-[#171828] border border-slate-200/80 dark:border-[#262840] hover:border-[#A855F7]/60 flex flex-col items-center justify-center gap-1.5 transition-colors orbit-press"
                >
                  <div className="w-9 h-9 rounded-xl bg-fuchsia-500/15 text-fuchsia-400 flex items-center justify-center">
                    <Rocket className="w-4 h-4" />
                  </div>
                  <span className="text-[11px] font-semibold text-slate-800 dark:text-[#F8FAFC]">Takviye</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleInvite()}
                  disabled={inviteBusy}
                  className="py-2.5 px-1.5 rounded-2xl bg-white dark:bg-[#171828] border border-slate-200/80 dark:border-[#262840] hover:border-[#A855F7]/60 flex flex-col items-center justify-center gap-1.5 transition-colors orbit-press disabled:opacity-60"
                >
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center">
                    {inviteBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                  </div>
                  <span className="text-[11px] font-semibold text-slate-800 dark:text-[#F8FAFC]">Davet et</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSubView('notifications')}
                  className="py-2.5 px-1.5 rounded-2xl bg-white dark:bg-[#171828] border border-slate-200/80 dark:border-[#262840] hover:border-[#A855F7]/60 flex flex-col items-center justify-center gap-1.5 transition-colors orbit-press"
                >
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                      server.notificationLevel === 'muted'
                        ? 'bg-rose-500/15 text-rose-400'
                        : 'bg-[#7C3AED]/15 text-[#C084FC]'
                    }`}
                  >
                    {server.notificationLevel === 'muted' ? (
                      <BellOff className="w-4 h-4" />
                    ) : (
                      <Bell className="w-4 h-4" />
                    )}
                  </div>
                  <span className="text-[11px] font-semibold text-slate-800 dark:text-[#F8FAFC]">Bildirimler</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenSettings(server);
                  }}
                  className="py-2.5 px-1.5 rounded-2xl bg-white dark:bg-[#171828] border border-slate-200/80 dark:border-[#262840] hover:border-[#A855F7]/60 flex flex-col items-center justify-center gap-1.5 transition-colors orbit-press"
                >
                  <div className="w-9 h-9 rounded-xl bg-slate-200/70 dark:bg-[#24263D] text-slate-700 dark:text-[#E2E8F0] flex items-center justify-center">
                    <Settings className="w-4 h-4" />
                  </div>
                  <span className="text-[11px] font-semibold text-slate-800 dark:text-[#F8FAFC]">Ayarlar</span>
                </button>
              </div>

              {/* Group 1: Okunmuş Olarak İşaretle & Kanallara Göz At */}
              <div className="rounded-2xl bg-white dark:bg-[#171828] border border-slate-200/80 dark:border-[#262840] overflow-hidden divide-y divide-slate-100 dark:divide-[#23253A]">
                <button
                  type="button"
                  disabled={!hasUnread || readBusy}
                  onClick={() => void handleMarkAllRead()}
                  className={`w-full px-3.5 min-h-[46px] text-left flex items-center justify-between gap-3 transition-colors ${
                    hasUnread
                      ? 'hover:bg-slate-50 dark:hover:bg-[#1F2136] text-slate-900 dark:text-[#F8FAFC] font-medium'
                      : 'opacity-45 cursor-default text-slate-400 dark:text-[#8E90A6]'
                  }`}
                >
                  <span className="flex items-center gap-3 text-[13px]">
                    {readBusy ? (
                      <Loader2 className="w-4 h-4 animate-spin text-[#A855F7] shrink-0" />
                    ) : (
                      <CheckCheck className={`w-4 h-4 shrink-0 ${hasUnread ? 'text-[#A855F7]' : 'text-slate-400'}`} />
                    )}
                    <span>Okunmuş Olarak İşaretle</span>
                  </span>
                  {hasUnread && (
                    <span className="px-2 py-0.5 rounded-full bg-[#EF4444]/15 text-[#EF4444] text-[11px] font-mono font-bold tabular-nums">
                      {unreadCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setSubView('channels')}
                  className="w-full px-3.5 min-h-[46px] text-left hover:bg-slate-50 dark:hover:bg-[#1F2136] flex items-center justify-between gap-3 text-[13px] font-medium text-slate-900 dark:text-[#F8FAFC] transition-colors"
                >
                  <span className="flex items-center gap-3">
                    <Compass className="w-4 h-4 text-sky-400 shrink-0" />
                    <span>Kanallara Göz At</span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              </div>

              {/* Group 2: Kanal / Kategori / Etkinlik Oluştur (Yetkisiz kullanıcılar için tamamen gizli) */}
              {showCreateGroup && (
                <div className="rounded-2xl bg-white dark:bg-[#171828] border border-slate-200/80 dark:border-[#262840] overflow-hidden divide-y divide-slate-100 dark:divide-[#23253A]">
                  {canManageChannels && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onCreateChannel(server, 'text');
                      }}
                      className="w-full px-3.5 min-h-[46px] text-left hover:bg-slate-50 dark:hover:bg-[#1F2136] flex items-center gap-3 text-[13px] font-medium text-slate-900 dark:text-[#F8FAFC] transition-colors"
                    >
                      <Plus className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>Kanal Oluştur</span>
                    </button>
                  )}
                  {canManageChannels && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onCreateChannel(server, 'category');
                      }}
                      className="w-full px-3.5 min-h-[46px] text-left hover:bg-slate-50 dark:hover:bg-[#1F2136] flex items-center gap-3 text-[13px] font-medium text-slate-900 dark:text-[#F8FAFC] transition-colors"
                    >
                      <FolderKanban className="w-4 h-4 text-[#C084FC] shrink-0" />
                      <span>Kategori Oluştur</span>
                    </button>
                  )}
                  {canManageEvents && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onCreateEvent(server);
                      }}
                      className="w-full px-3.5 min-h-[46px] text-left hover:bg-slate-50 dark:hover:bg-[#1F2136] flex items-center gap-3 text-[13px] font-medium text-slate-900 dark:text-[#F8FAFC] transition-colors"
                    >
                      <Calendar className="w-4 h-4 text-amber-400 shrink-0" />
                      <span>Etkinlik Oluştur</span>
                    </button>
                  )}
                </div>
              )}

              {/* Group 3: Sunucu Başına Profilini Düzenle */}
              <div className="rounded-2xl bg-white dark:bg-[#171828] border border-slate-200/80 dark:border-[#262840] overflow-hidden">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onEditServerProfile(server);
                  }}
                  className="w-full px-3.5 min-h-[46px] text-left hover:bg-slate-50 dark:hover:bg-[#1F2136] flex items-center justify-between gap-3 text-[13px] font-medium text-slate-900 dark:text-[#F8FAFC] transition-colors"
                >
                  <span className="flex items-center gap-3">
                    <User className="w-4 h-4 text-[#A855F7] shrink-0" />
                    <span>Sunucu Başına Profilini Düzenle</span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              </div>

              {/* Group 4: Aç / Kapa Anahtarları */}
              <div className="rounded-2xl bg-white dark:bg-[#171828] border border-slate-200/80 dark:border-[#262840] overflow-hidden divide-y divide-slate-100 dark:divide-[#23253A]">
                <OrbitSwitch
                  checked={memberPrefs.showAllChannels}
                  disabled={prefBusyKey === 'showAllChannels'}
                  label="Tüm Kanalları Göster"
                  onToggle={() => void handleToggleMemberPref('showAllChannels')}
                />
                <OrbitSwitch
                  checked={memberPrefs.hideMutedChannels}
                  disabled={prefBusyKey === 'hideMutedChannels'}
                  label="Susturulmuş Kanalları Gizle"
                  onToggle={() => void handleToggleMemberPref('hideMutedChannels')}
                />
                <OrbitSwitch
                  checked={memberPrefs.allowServerDms}
                  disabled={prefBusyKey === 'allowServerDms'}
                  label="Direkt Mesajlara izin ver"
                  description="Bu sunucudaki üyelerden doğrudan mesaj almayı yönet"
                  onToggle={() => void handleToggleMemberPref('allowServerDms')}
                />
                <OrbitSwitch
                  checked={memberPrefs.allowMessageRequests}
                  disabled={prefBusyKey === 'allowMessageRequests'}
                  label="Mesaj İsteklerine İzin Ver"
                  description="Arkadaş olmadığın üyelerden gelen istekleri kabul et"
                  onToggle={() => void handleToggleMemberPref('allowMessageRequests')}
                />
              </div>

              {/* Group 5: İstila Bildir */}
              <div className="rounded-2xl bg-white dark:bg-[#171828] border border-slate-200/80 dark:border-[#262840] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setSubView('raid_report')}
                  className="w-full px-3.5 min-h-[46px] text-left hover:bg-amber-500/10 flex items-center justify-between gap-3 text-[13px] font-medium text-amber-600 dark:text-amber-400 transition-colors"
                >
                  <span className="flex items-center gap-3">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span>İstila Bildir</span>
                  </span>
                  <ChevronRight className="w-4 h-4 opacity-70 shrink-0" />
                </button>
              </div>

              {/* Bottom Red Row: Güvenlik Eylemleri */}
              <div className="rounded-2xl bg-white dark:bg-[#171828] border border-rose-500/30 dark:border-rose-500/30 overflow-hidden">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmLeave(false);
                    setSubView('security');
                  }}
                  className="w-full px-3.5 min-h-[46px] text-left hover:bg-rose-500/10 flex items-center justify-between gap-3 text-[13px] font-semibold text-[#EF4444] transition-colors"
                >
                  <span className="flex items-center gap-3">
                    <Shield className="w-4 h-4 shrink-0" />
                    <span>Güvenlik Eylemleri</span>
                  </span>
                  <ChevronRight className="w-4 h-4 opacity-80 shrink-0" />
                </button>
              </div>
            </>
          )}

          {/* Sub-view: Sunucu Bildirim Ayarları */}
          {subView === 'notifications' && (
            <div className="space-y-3">
              <div className="rounded-2xl bg-white dark:bg-[#171828] border border-slate-200/80 dark:border-[#262840] overflow-hidden divide-y divide-slate-100 dark:divide-[#23253A]">
                {(
                  [
                    {
                      id: 'all',
                      title: 'Hepsi',
                      desc: 'Sunucudaki tüm yeni mesajlar için bildirim al.',
                    },
                    {
                      id: 'mentions',
                      title: 'Sadece Bahsedilmeler',
                      desc: 'Yalnızca @kullanıcı veya rol bahsetmelerinde uyar.',
                    },
                    {
                      id: 'muted',
                      title: 'Sessize Al',
                      desc: 'Bu sunucudan bildirim ve ses alma.',
                    },
                  ] as const
                ).map((opt) => {
                  const selected = (server.notificationLevel || 'all') === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={notifBusy}
                      onClick={() => void handleSetNotificationLevel(opt.id)}
                      className="w-full px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-[#1F2136] flex items-center justify-between gap-3 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-[#F8FAFC]">{opt.title}</p>
                        <p className="text-xs text-slate-500 dark:text-[#A1A1B5] mt-0.5">{opt.desc}</p>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                          selected
                            ? 'bg-[#7C3AED] border-[#A855F7] text-white'
                            : 'border-slate-300 dark:border-[#343652]'
                        }`}
                      >
                        {selected && <Check className="w-3 h-3" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Sub-view: Takviye (ORBS + NOVA Yörünge Koruyucusu) */}
          {subView === 'boost' && (
            <div className="space-y-3">
              <div className="p-4 rounded-2xl bg-gradient-to-br from-[#7C3AED]/20 via-[#171828] to-fuchsia-600/15 border border-[#A855F7]/35 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[#C084FC]">Orbit Takviye Sistemi</p>
                    <h4 className="text-base font-display font-bold text-white mt-0.5">
                      Seviye {server.boostLevel || 0} · {server.boostCount || 0} Takviye
                    </h4>
                  </div>
                  <div className="px-3 py-1.5 rounded-xl bg-[#10111B]/80 border border-[#A855F7]/40 text-right">
                    <p className="text-[10px] text-[#A1A1B5]">ORBS Bakiyen</p>
                    <p className="text-sm font-mono font-bold text-amber-300 tabular-nums">
                      {walletLoading ? '...' : `${wallet?.orbBalance ?? me?.orbBalance ?? 0} ORBS`}
                    </p>
                  </div>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  ORBS puanlarınla bu sunucuyu doğrudan takviye ederek ses kalitesini, emoji kapasitesini ve Yörünge
                  Koruyucusu avantajlarını açabilirsin.
                </p>

                {server.myBoosted ? (
                  <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-xs font-semibold flex items-center gap-2">
                    <Sparkles className="w-4 h-4 shrink-0" />
                    Bu sunucuya aktif desteğin bulunuyor!
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={boostBusy}
                    onClick={() => void handleBoostWithOrbs()}
                    className="w-full h-11 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-lg shadow-[#7C3AED]/25 transition-colors disabled:opacity-60"
                  >
                    {boostBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Rocket className="w-4 h-4" />}
                    <span>250 ORBS ile Takviye Et</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenNitroBoost(server);
                  }}
                  className="w-full h-10 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-fuchsia-200 flex items-center justify-center gap-2 transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5 text-fuchsia-300" />
                  <span>NOVA Yörünge Koruyucusu ile Yönet</span>
                </button>
              </div>
            </div>
          )}

          {/* Sub-view: Kanallara Göz At */}
          {subView === 'channels' && (
            <div className="space-y-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={channelQuery}
                  onChange={(e) => setChannelQuery(e.target.value)}
                  placeholder="Kanal ara..."
                  className="w-full h-10 pl-9 pr-3 rounded-xl bg-white dark:bg-[#171828] border border-slate-200 dark:border-[#262840] text-sm focus:outline-none focus:border-[#A855F7]"
                />
              </div>

              <div className="rounded-2xl bg-white dark:bg-[#171828] border border-slate-200/80 dark:border-[#262840] overflow-hidden divide-y divide-slate-100 dark:divide-[#23253A]">
                {browsableChannels.length === 0 ? (
                  <p className="p-4 text-center text-xs text-slate-500 dark:text-[#A1A1B5]">
                    Eşleşen kanal bulunamadı.
                  </p>
                ) : (
                  browsableChannels.map((ch) => {
                    const isActive = ch.id === activeChannelId;
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => {
                          onClose();
                          onNavigateChannel(server.id, ch.id);
                        }}
                        className={`w-full px-3.5 py-2.5 min-h-[44px] text-left flex items-center justify-between gap-2.5 transition-colors ${
                          isActive
                            ? 'bg-[#7C3AED]/15 text-[#7C3AED] dark:text-[#F8FAFC]'
                            : 'hover:bg-slate-50 dark:hover:bg-[#1F2136] text-slate-800 dark:text-[#E2E8F0]'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          {renderChannelTypeIcon(ch)}
                          <span className="text-[13px] font-medium truncate">{ch.name}</span>
                          {ch.isMuted && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-[#23253A] text-slate-500">
                              Susturuldu
                            </span>
                          )}
                        </span>
                        {(ch.unreadCount || 0) > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-[#EF4444] text-white text-[10px] font-mono font-bold tabular-nums">
                            {ch.unreadCount}
                          </span>
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* Sub-view: İstila Bildir */}
          {subView === 'raid_report' && (
            <form onSubmit={handleSubmitRaidReport} className="space-y-3">
              <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 leading-relaxed">
                Sunucuda koordineli bot akını, toplu spam veya güvenlik ihlali gözlemliyorsanız ekibimize bildirin.
              </div>
              <div className="rounded-2xl bg-white dark:bg-[#171828] border border-slate-200/80 dark:border-[#262840] overflow-hidden divide-y divide-slate-100 dark:divide-[#23253A]">
                {[
                  'Toplu bot ve spam saldırısı',
                  'Koordineli taciz / istila',
                  'Zararlı veya oltalama bağlantı dalgası',
                  'Diğer istila / güvenlik tehdidi',
                ].map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setRaidReason(opt)}
                    className="w-full px-3.5 min-h-[44px] text-left flex items-center justify-between gap-2 text-[13px] font-medium hover:bg-slate-50 dark:hover:bg-[#1F2136]"
                  >
                    <span>{opt}</span>
                    {raidReason === opt && <Check className="w-4 h-4 text-[#A855F7]" />}
                  </button>
                ))}
              </div>
              <textarea
                rows={2}
                value={raidNote}
                onChange={(e) => setRaidNote(e.target.value)}
                placeholder="Ek açıklama veya etkilenen kanallar (isteğe bağlı)"
                className="w-full p-3 rounded-xl bg-white dark:bg-[#171828] border border-slate-200 dark:border-[#262840] text-xs focus:outline-none focus:border-[#A855F7]"
              />
              <button
                type="submit"
                disabled={raidBusy}
                className="w-full h-11 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {raidBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <AlertTriangle className="w-4 h-4" />}
                <span>İstila Bildirimini Gönder</span>
              </button>
            </form>
          )}

          {/* Sub-view: Güvenlik Eylemleri */}
          {subView === 'security' && (
            <div className="space-y-3">
              {canManageServer && (
                <div className="rounded-2xl bg-white dark:bg-[#171828] border border-rose-500/30 overflow-hidden divide-y divide-slate-100 dark:divide-[#23253A]">
                  <button
                    type="button"
                    disabled={securityBusy}
                    onClick={() => void handleToggleLockdown()}
                    className="w-full px-3.5 min-h-[48px] text-left hover:bg-rose-500/10 flex items-center justify-between gap-3 transition-colors"
                  >
                    <span className="flex items-center gap-3">
                      {allTextChannelsLocked ? (
                        <Unlock className="w-4 h-4 text-emerald-400 shrink-0" />
                      ) : (
                        <Lock className="w-4 h-4 text-[#EF4444] shrink-0" />
                      )}
                      <div>
                        <p className="text-[13px] font-semibold text-slate-900 dark:text-[#F8FAFC]">
                          {allTextChannelsLocked ? 'Acil Kanal Kilidini Kaldır' : 'Acil Kanal Kilidi Uygula'}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">
                          Tüm metin, duyuru ve forum kanallarında mesajlaşmayı kilitle
                        </p>
                      </div>
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        allTextChannelsLocked
                          ? 'bg-rose-500/20 text-rose-400'
                          : 'bg-slate-200 dark:bg-[#23253A] text-slate-400'
                      }`}
                    >
                      {allTextChannelsLocked ? 'KİLİTLİ' : 'AÇIK'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={securityBusy}
                    onClick={() => void handleToggleServerSecurityField('invitesPaused')}
                    className="w-full px-3.5 min-h-[48px] text-left hover:bg-rose-500/10 flex items-center justify-between gap-3 transition-colors"
                  >
                    <div>
                      <p className="text-[13px] font-semibold text-slate-900 dark:text-[#F8FAFC]">
                        {server.invitesPaused ? 'Davetleri Yeniden Başlat' : 'Davetleri Duraklat'}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">
                        Yeni üyelerin davet bağlantılarıyla katılımını geçici durdur
                      </p>
                    </div>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        server.invitesPaused
                          ? 'bg-rose-500/20 text-rose-400'
                          : 'bg-slate-200 dark:bg-[#23253A] text-slate-400'
                      }`}
                    >
                      {server.invitesPaused ? 'DURAKLATILDI' : 'AKTİF'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={securityBusy}
                    onClick={() => void handleToggleServerSecurityField('raidProtection')}
                    className="w-full px-3.5 min-h-[48px] text-left hover:bg-rose-500/10 flex items-center justify-between gap-3 transition-colors"
                  >
                    <div>
                      <p className="text-[13px] font-semibold text-slate-900 dark:text-[#F8FAFC]">
                        İstila Koruması
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">
                        Şüpheli ani katılım artışlarına karşı koruma kalkanını yönet
                      </p>
                    </div>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        server.raidProtection
                          ? 'bg-emerald-500/20 text-emerald-400'
                          : 'bg-slate-200 dark:bg-[#23253A] text-slate-400'
                      }`}
                    >
                      {server.raidProtection ? 'ETKİN' : 'KAPALI'}
                    </span>
                  </button>
                </div>
              )}

              <div className="rounded-2xl bg-white dark:bg-[#171828] border border-slate-200/80 dark:border-[#262840] overflow-hidden divide-y divide-slate-100 dark:divide-[#23253A]">
                <button
                  type="button"
                  onClick={() => setSubView('raid_report')}
                  className="w-full px-3.5 min-h-[46px] text-left hover:bg-amber-500/10 flex items-center gap-3 text-[13px] font-medium text-amber-500"
                >
                  <MessageSquare className="w-4 h-4 shrink-0" />
                  <span>Sunucuyu veya İstilayı Bildir</span>
                </button>

                {!isOwner && (
                  <button
                    type="button"
                    disabled={securityBusy}
                    onClick={() => {
                      if (!confirmLeave) {
                        setConfirmLeave(true);
                        return;
                      }
                      void handleLeaveConfirmed();
                    }}
                    className="w-full px-3.5 min-h-[46px] text-left hover:bg-rose-500/10 flex items-center justify-between gap-3 text-[13px] font-semibold text-[#EF4444]"
                  >
                    <span className="flex items-center gap-3">
                      <LogOut className="w-4 h-4 shrink-0" />
                      <span>{confirmLeave ? 'Emin misin? Ayrılmak için tekrar dokun' : 'Sunucudan Ayrıl'}</span>
                    </span>
                    {securityBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
