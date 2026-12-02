import React, { useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  Check,
  Crown,
  Flame,
  MapPin,
  Plus,
  Sparkles,
  Trash2,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { apiFetch, ApiError } from '../client/api.ts';
import { useAuth } from '../client/AuthContext.tsx';
import { useToast } from '../client/ToastContext.tsx';
import type { LeaderboardEntry, OrbitMomentItem, ServerEventItem } from '../shared/types.ts';
import { UserAvatar } from './UserAvatar.tsx';

export function CommunityHubModal({
  serverId,
  serverName,
  canManageEvents,
  initialTab = 'leaderboard',
  initialOpenCreateEvent = false,
  onClose,
  onOpenProfile,
}: {
  serverId: string;
  serverName: string;
  canManageEvents: boolean;
  initialTab?: 'leaderboard' | 'events' | 'moments';
  initialOpenCreateEvent?: boolean;
  onClose: () => void;
  onOpenProfile: (userId: string) => void;
}) {
  const { profile: me } = useAuth();
  const { showToast } = useToast();
  const [tab, setTab] = useState<'leaderboard' | 'events' | 'moments'>(initialTab);
  const [loading, setLoading] = useState(true);

  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [events, setEvents] = useState<ServerEventItem[]>([]);
  const [moments, setMoments] = useState<OrbitMomentItem[]>([]);

  const [newEventOpen, setNewEventOpen] = useState(Boolean(initialOpenCreateEvent && canManageEvents));
  const [evTitle, setEvTitle] = useState('');
  const [evDesc, setEvDesc] = useState('');
  const [evLocation, setEvLocation] = useState('Ses Sahnesi');
  const [evStartsAt, setEvStartsAt] = useState('');
  const [evBusy, setEvBusy] = useState(false);

  const [momentTitle, setMomentTitle] = useState('');
  const [momentContent, setMomentContent] = useState('');
  const [momentBusy, setMomentBusy] = useState(false);

  const loadTab = useCallback(async () => {
    setLoading(true);
    try {
      if (tab === 'leaderboard') {
        const res = await apiFetch<{ leaderboard: LeaderboardEntry[] }>(`/servers/${serverId}/leaderboard`);
        setLeaderboard(res.leaderboard || []);
      } else if (tab === 'events') {
        const res = await apiFetch<{ events: ServerEventItem[] }>(`/servers/${serverId}/events`);
        setEvents(res.events || []);
      } else {
        const res = await apiFetch<{ moments: OrbitMomentItem[] }>(`/servers/${serverId}/moments`);
        setMoments(res.moments || []);
      }
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Topluluk verileri yüklenemedi.', 'error');
    } finally {
      setLoading(false);
    }
  }, [serverId, showToast, tab]);

  useEffect(() => {
    void loadTab();
  }, [loadTab]);

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evTitle.trim() || !evStartsAt) {
      showToast('Etkinlik başlığı ve başlangıç zamanı zorunludur.', 'error');
      return;
    }
    setEvBusy(true);
    try {
      const res = await apiFetch<{ events: ServerEventItem[] }>(`/servers/${serverId}/events`, {
        method: 'POST',
        body: JSON.stringify({
          title: evTitle.trim(),
          description: evDesc.trim(),
          location: evLocation.trim() || 'Ses Sahnesi',
          startsAt: new Date(evStartsAt).toISOString(),
        }),
      });
      setEvents(res.events || []);
      setEvTitle('');
      setEvDesc('');
      setEvStartsAt('');
      setNewEventOpen(false);
      showToast('Topluluk etkinliği oluşturuldu.', 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Etkinlik oluşturulamadı.', 'error');
    } finally {
      setEvBusy(false);
    }
  };

  const handleRsvp = async (eventId: string) => {
    try {
      const res = await apiFetch<{ going: boolean; events: ServerEventItem[] }>(
        `/servers/${serverId}/events/${eventId}/rsvp`,
        { method: 'POST' }
      );
      setEvents(res.events || []);
      showToast(res.going ? 'Etkinliğe katılımınız kaydedildi.' : 'Katılım kaydınız kaldırıldı.', 'info');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Katılım güncellenemedi.', 'error');
    }
  };

  const handleCompleteEvent = async (eventId: string) => {
    try {
      const res = await apiFetch<{ events: ServerEventItem[]; rewardedCount: number }>(
        `/servers/${serverId}/events/${eventId}/complete`,
        { method: 'POST' }
      );
      setEvents(res.events || []);
      showToast(`Etkinlik tamamlandı (${res.rewardedCount} katılımcı ödüllendirildi).`, 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Etkinlik tamamlanamadı.', 'error');
    }
  };

  const handleCreateMoment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!momentContent.trim()) return;
    setMomentBusy(true);
    try {
      const res = await apiFetch<{ moments: OrbitMomentItem[] }>(`/servers/${serverId}/moments`, {
        method: 'POST',
        body: JSON.stringify({
          title: momentTitle.trim(),
          content: momentContent.trim(),
          visibility: 'members',
        }),
      });
      setMoments(res.moments || []);
      setMomentTitle('');
      setMomentContent('');
      showToast('Orbit Anı paylaşıldı!', 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Paylaşım yapılamadı.', 'error');
    } finally {
      setMomentBusy(false);
    }
  };

  const handleDeleteMoment = async (momentId: string) => {
    try {
      const res = await apiFetch<{ moments: OrbitMomentItem[] }>(`/servers/${serverId}/moments/${momentId}`, {
        method: 'DELETE',
      });
      setMoments(res.moments || []);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Silinemedi.', 'error');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[88dvh] rounded-2xl bg-white dark:bg-[#151522] border border-slate-200 dark:border-[#29293D] shadow-2xl flex flex-col overflow-hidden animate-orbit-enter"
      >
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#29293D] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-base font-bold font-display truncate">{serverName} · Topluluk Merkezi</h3>
            <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
              Sunucu seviye sıralaması, yaklaşan etkinlikler ve Orbit Anıları
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#19192A] text-slate-400"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 pt-3 pb-2 border-b border-slate-200 dark:border-[#29293D] flex items-center gap-2 overflow-x-auto">
          <button
            type="button"
            onClick={() => setTab('leaderboard')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors ${
              tab === 'leaderboard'
                ? 'bg-[#7C3AED] text-white'
                : 'bg-slate-100 dark:bg-[#19192A] text-slate-600 dark:text-[#A1A1B5]'
            }`}
          >
            <Trophy className="w-3.5 h-3.5" />
            Sıralama
          </button>
          <button
            type="button"
            onClick={() => setTab('events')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors ${
              tab === 'events'
                ? 'bg-[#7C3AED] text-white'
                : 'bg-slate-100 dark:bg-[#19192A] text-slate-600 dark:text-[#A1A1B5]'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            Etkinlikler
          </button>
          <button
            type="button"
            onClick={() => setTab('moments')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors ${
              tab === 'moments'
                ? 'bg-[#7C3AED] text-white'
                : 'bg-slate-100 dark:bg-[#19192A] text-slate-600 dark:text-[#A1A1B5]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Anılar
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
          {loading ? (
            <div className="py-12 text-center text-xs text-slate-500 dark:text-[#A1A1B5]">Yükleniyor...</div>
          ) : tab === 'leaderboard' ? (
            leaderboard.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-500">Henüz sıralama verisi yok.</p>
            ) : (
              <div className="space-y-2">
                {leaderboard.map((entry) => (
                  <button
                    key={entry.userId}
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenProfile(entry.userId);
                    }}
                    className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-[#19192A]/80 border border-slate-200 dark:border-[#29293D] hover:border-[#A855F7]/50 flex items-center gap-3 text-left transition-colors"
                  >
                    <span className="w-6 text-center font-mono text-xs font-bold tabular-nums text-slate-400">
                      {entry.rank === 1 ? <Crown className="w-4 h-4 text-amber-400 mx-auto" /> : `#${entry.rank}`}
                    </span>
                    <UserAvatar
                      src={entry.avatarUrl}
                      name={entry.displayName}
                      frame={entry.avatarFrame}
                      size="sm"
                      showStatus={false}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold truncate">{entry.displayName}</p>
                      <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">
                        @{entry.username} · {entry.badgeCount} rozet
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 text-xs tabular-nums">
                      {entry.currentStreak > 0 && (
                        <span className="inline-flex items-center gap-0.5 text-orange-400 font-semibold">
                          <Flame className="w-3.5 h-3.5" />
                          {entry.currentStreak}
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/30 text-amber-400 font-semibold text-[11px]">
                        Sv {entry.level}
                      </span>
                      <span className="font-mono text-[11px] text-slate-400">{entry.xp} XP</span>
                    </div>
                  </button>
                ))}
              </div>
            )
          ) : tab === 'events' ? (
            <div className="space-y-3">
              {canManageEvents && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setNewEventOpen((v) => !v)}
                    className="h-8 px-3 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Yeni Etkinlik
                  </button>
                </div>
              )}

              {newEventOpen && (
                <form
                  onSubmit={handleCreateEvent}
                  className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] space-y-2.5"
                >
                  <input
                    type="text"
                    value={evTitle}
                    onChange={(e) => setEvTitle(e.target.value)}
                    placeholder="Etkinlik başlığı"
                    className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#10111B] border border-slate-200 dark:border-[#29293D] text-xs"
                  />
                  <textarea
                    rows={2}
                    value={evDesc}
                    onChange={(e) => setEvDesc(e.target.value)}
                    placeholder="Açıklama (isteğe bağlı)"
                    className="w-full p-2.5 rounded-lg bg-white dark:bg-[#10111B] border border-slate-200 dark:border-[#29293D] text-xs resize-none"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={evLocation}
                      onChange={(e) => setEvLocation(e.target.value)}
                      placeholder="Konum (örn. Ses Sahnesi)"
                      className="h-9 px-3 rounded-lg bg-white dark:bg-[#10111B] border border-slate-200 dark:border-[#29293D] text-xs"
                    />
                    <input
                      type="datetime-local"
                      value={evStartsAt}
                      onChange={(e) => setEvStartsAt(e.target.value)}
                      className="h-9 px-3 rounded-lg bg-white dark:bg-[#10111B] border border-slate-200 dark:border-[#29293D] text-xs"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setNewEventOpen(false)}
                      className="h-8 px-3 rounded-lg text-xs text-slate-400"
                    >
                      İptal
                    </button>
                    <button
                      type="submit"
                      disabled={evBusy}
                      className="h-8 px-3.5 rounded-lg bg-[#22C55E] text-slate-950 text-xs font-bold"
                    >
                      {evBusy ? 'Kaydediliyor...' : 'Oluştur'}
                    </button>
                  </div>
                </form>
              )}

              {events.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-500">Planlanmış sunucu etkinliği yok.</p>
              ) : (
                events.map((ev) => (
                  <div
                    key={ev.id}
                    className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#19192A]/80 border border-slate-200 dark:border-[#29293D] space-y-2"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-bold">{ev.title}</p>
                        <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5] flex items-center gap-2 flex-wrap mt-0.5">
                          <span>{new Date(ev.startsAt).toLocaleString('tr-TR', { dateStyle: 'medium', timeStyle: 'short' })}</span>
                          <span className="inline-flex items-center gap-0.5">
                            · <MapPin className="w-3 h-3" /> {ev.location}
                          </span>
                          <span className="inline-flex items-center gap-0.5 tabular-nums">
                            · <Users className="w-3 h-3" /> {ev.rsvpCount} katılımcı
                          </span>
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {ev.status === 'upcoming' ? (
                          <button
                            type="button"
                            onClick={() => void handleRsvp(ev.id)}
                            className={`h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1 ${
                              ev.myRsvp
                                ? 'bg-[#22C55E]/20 text-[#22C55E] border border-[#22C55E]/40'
                                : 'bg-[#7C3AED] hover:bg-[#6D28D9] text-white'
                            }`}
                          >
                            {ev.myRsvp && <Check className="w-3.5 h-3.5" />}
                            {ev.myRsvp ? 'Katılıyorum' : 'Katıl'}
                          </button>
                        ) : (
                          <span className="text-[11px] font-semibold text-emerald-400">Tamamlandı</span>
                        )}
                        {canManageEvents && ev.status === 'upcoming' && (
                          <button
                            type="button"
                            onClick={() => void handleCompleteEvent(ev.id)}
                            className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-[#29293D] text-[11px] hover:bg-slate-200/50 dark:hover:bg-[#222238]"
                          >
                            Bitir
                          </button>
                        )}
                      </div>
                    </div>
                    {ev.description && <p className="text-xs text-slate-600 dark:text-slate-300">{ev.description}</p>}
                  </div>
                ))
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <form
                onSubmit={handleCreateMoment}
                className="p-3 rounded-xl bg-slate-50 dark:bg-[#19192A] border border-slate-200 dark:border-[#29293D] space-y-2"
              >
                <input
                  type="text"
                  value={momentTitle}
                  onChange={(e) => setMomentTitle(e.target.value)}
                  placeholder="Başlık (isteğe bağlı)"
                  className="w-full h-8 px-3 rounded-lg bg-white dark:bg-[#10111B] border border-slate-200 dark:border-[#29293D] text-xs"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={momentContent}
                    onChange={(e) => setMomentContent(e.target.value)}
                    placeholder="Toplulukla bir anını paylaş..."
                    className="flex-1 h-9 px-3 rounded-lg bg-white dark:bg-[#10111B] border border-slate-200 dark:border-[#29293D] text-xs"
                  />
                  <button
                    type="submit"
                    disabled={momentBusy || !momentContent.trim()}
                    className="h-9 px-3.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-40 text-white text-xs font-semibold shrink-0"
                  >
                    Paylaş
                  </button>
                </div>
              </form>

              {moments.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-500">Henüz Orbit Anısı paylaşılmamış.</p>
              ) : (
                moments.map((m) => (
                  <div
                    key={m.id}
                    className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#19192A]/80 border border-slate-200 dark:border-[#29293D] space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenProfile(m.authorId);
                        }}
                        className="flex items-center gap-2 text-left min-w-0"
                      >
                        <UserAvatar
                          src={m.author.avatarUrl}
                          name={m.author.displayName}
                          frame={m.author.avatarFrame}
                          size="xs"
                          showStatus={false}
                        />
                        <span className="text-xs font-semibold truncate">{m.author.displayName}</span>
                        <span className="text-[10px] text-slate-400">
                          · {new Date(m.createdAt).toLocaleDateString('tr-TR')}
                        </span>
                      </button>
                      {(m.authorId === me?.userId || canManageEvents) && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteMoment(m.id)}
                          aria-label="Anıyı sil"
                          className="p-1 text-slate-400 hover:text-rose-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    {m.title && <p className="text-xs font-bold text-[#C084FC]">{m.title}</p>}
                    <p className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap">{m.content}</p>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
