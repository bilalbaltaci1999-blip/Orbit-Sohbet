import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Coins,
  Crown,
  Flame,
  Medal,
  RefreshCw,
  Target,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import { apiFetch, ApiError } from '../client/api.ts';
import { TITLE_CATALOG } from '../shared/badges.ts';
import type { LeaderboardCategoryKey, LeaderboardEntry, LeaderboardResponse, ServerSummary } from '../shared/types.ts';
import { UserAvatar } from './UserAvatar.tsx';

const LEADERBOARD_TABS: Array<{ key: LeaderboardCategoryKey; label: string; unitLabel: string }> = [
  { key: 'xp', label: 'En Yüksek XP', unitLabel: 'XP' },
  { key: 'level', label: 'En Yüksek Seviye', unitLabel: 'Sv.' },
  { key: 'orbs', label: 'En Çok ORBS', unitLabel: 'ORBS' },
  { key: 'tasks', label: 'En Çok Görev', unitLabel: 'Görev' },
  { key: 'active', label: 'En Aktif Üyeler', unitLabel: 'Puan' },
  { key: 'weekly', label: 'Haftalık', unitLabel: 'Puan' },
  { key: 'monthly', label: 'Aylık', unitLabel: 'Puan' },
];

function getMetricDisplay(category: LeaderboardCategoryKey, entry: LeaderboardEntry): string {
  switch (category) {
    case 'orbs':
      return `${(entry.orbBalance ?? 0).toLocaleString('tr-TR')} ORBS`;
    case 'level':
      return `Sv. ${entry.level} · ${entry.xp.toLocaleString('tr-TR')} XP`;
    case 'tasks':
      return `${(entry.completedTasks ?? 0).toLocaleString('tr-TR')} görev`;
    case 'active':
    case 'weekly':
    case 'monthly':
      return `${(entry.activityScore ?? 0).toLocaleString('tr-TR')} puan`;
    case 'xp':
    default:
      return `${entry.xp.toLocaleString('tr-TR')} XP`;
  }
}

export function LeaderboardView({
  servers = [],
  onOpenProfile,
}: {
  servers?: ServerSummary[];
  onOpenProfile?: (userId: string) => void;
}) {
  const [category, setCategory] = useState<LeaderboardCategoryKey>('xp');
  const [serverId, setServerId] = useState<string>('');
  const [data, setData] = useState<LeaderboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadLeaderboard = useCallback(async (cat: LeaderboardCategoryKey, srvId: string) => {
    setError('');
    try {
      const qs = new URLSearchParams({ category: cat });
      if (srvId) qs.set('serverId', srvId);
      const res = await apiFetch<LeaderboardResponse>(`/leaderboard?${qs.toString()}`);
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Sıralama verileri yüklenemedi.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    void loadLeaderboard(category, serverId);
  }, [category, serverId, loadLeaderboard]);

  const topThree = (data?.entries || []).slice(0, 3);
  const myRank = data?.myRank || null;

  return (
    <div className="p-3 sm:p-5 max-w-6xl mx-auto space-y-4 animate-orbit-enter">
      {/* Header */}
      <section className="rounded-xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#151522] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-[#A1A1B5]">
            <Trophy className="w-3.5 h-3.5 text-amber-500" />
            <span>ORBIT Çok Kategorili Liderlik Tablosu</span>
            <span aria-hidden="true">·</span>
            <span>{serverId ? 'Sunucu Sıralaması' : 'Tüm Platform'}</span>
          </div>
          <h1 className="text-lg sm:text-xl font-bold font-display text-slate-900 dark:text-[#F8FAFC]">Sıralamalar</h1>
          <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
            XP, seviye, ORBS birikimi, görev tamamlama ve topluluk aktivitesine göre öne çıkan üyeler.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <label className="text-xs text-slate-500 dark:text-[#A1A1B5] flex items-center gap-2">
            <Users className="w-4 h-4" />
            <select
              value={serverId}
              onChange={(e) => setServerId(e.target.value)}
              className="h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#10111B] border border-slate-200 dark:border-[#29293D] text-xs font-semibold text-slate-900 dark:text-[#F8FAFC] outline-none focus:border-[#7C3AED]"
            >
              <option value="">Tüm Platform</option>
              {servers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      {/* Category Switcher */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#151522] border border-slate-200 dark:border-[#29293D] overflow-x-auto">
        {LEADERBOARD_TABS.map((tab) => {
          const active = category === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setCategory(tab.key)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-white dark:bg-[#7C3AED] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-[#A1A1B5] hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={idx}
                className="h-32 rounded-2xl bg-white dark:bg-[#151522] border border-slate-200 dark:border-[#29293D] orbit-skeleton"
              />
            ))}
          </div>
          <div className="h-72 rounded-2xl bg-white dark:bg-[#151522] border border-slate-200 dark:border-[#29293D] orbit-skeleton" />
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-rose-500/30 bg-white dark:bg-[#151522] p-6 text-center space-y-3">
          <AlertCircle className="w-8 h-8 text-rose-500 mx-auto" />
          <p className="text-sm font-semibold text-slate-900 dark:text-[#F8FAFC]">{error}</p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              void loadLeaderboard(category, serverId);
            }}
            className="h-9 px-4 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Tekrar Dene
          </button>
        </div>
      ) : !data || data.entries.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#151522] p-12 text-center space-y-2.5">
          <Trophy className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-semibold text-slate-900 dark:text-[#F8FAFC]">
            Bu kategoride henüz sıralama verisi yok
          </p>
          <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
            Topluluk üyeleri görev tamamlayıp mesajlaştıkça sıralama otomatik güncellenir.
          </p>
        </div>
      ) : (
        <>
          {/* My Rank Highlight Card */}
          {myRank && (
            <section className="rounded-2xl border border-[#7C3AED]/45 bg-[#7C3AED]/[0.07] p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-[#7C3AED] text-white font-mono tabular-nums text-sm font-bold flex items-center justify-center shrink-0">
                  #{myRank.rank}
                </span>
                <UserAvatar
                  src={myRank.avatarUrl}
                  name={myRank.displayName}
                  frame={myRank.avatarFrame}
                  size="md"
                  showStatus={false}
                />
                <div className="min-w-0">
                  <p className="text-xs text-[#7C3AED] dark:text-[#C084FC] font-semibold">Senin Sıralaman</p>
                  <p className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC] truncate">
                    {myRank.displayName}{' '}
                    <span className="text-xs font-mono font-normal text-slate-500 dark:text-[#A1A1B5]">
                      @{myRank.username}
                    </span>
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-4 font-mono tabular-nums text-xs shrink-0">
                <span className="font-bold text-sm text-slate-900 dark:text-[#F8FAFC]">
                  {getMetricDisplay(category, myRank)}
                </span>
                <span className="text-slate-500 dark:text-[#A1A1B5]">
                  {myRank.currentStreak > 0 ? `${myRank.currentStreak} gün seri` : 'Seri başlat'}
                </span>
              </div>
            </section>
          )}

          {/* Top 3 Podium */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {topThree.map((entry, idx) => {
              const accentClass =
                idx === 0
                  ? 'border-amber-400/60 bg-amber-500/[0.06]'
                  : idx === 1
                  ? 'border-slate-300 dark:border-slate-500/50 bg-slate-100/50 dark:bg-slate-500/[0.06]'
                  : 'border-orange-400/50 bg-orange-500/[0.05]';
              const titleMeta =
                entry.equippedTitle && entry.equippedTitle !== 'none'
                  ? TITLE_CATALOG.find((t) => t.key === entry.equippedTitle)
                  : null;
              return (
                <button
                  key={entry.userId}
                  type="button"
                  onClick={() => onOpenProfile?.(entry.userId)}
                  className={`rounded-2xl border p-4 text-left flex flex-col justify-between gap-3 transition-colors hover:border-[#7C3AED]/60 orbit-press ${accentClass}`}
                >
                  <div className="flex items-center justify-between gap-2 w-full">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold font-mono tabular-nums text-slate-700 dark:text-[#F8FAFC]">
                      {idx === 0 ? (
                        <Crown className="w-4 h-4 text-amber-500" />
                      ) : (
                        <Medal className="w-4 h-4 text-slate-400" />
                      )}
                      #{entry.rank}
                    </span>
                    <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-[#A1A1B5]">
                      Sv. {entry.level}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 min-w-0 w-full">
                    <UserAvatar
                      src={entry.avatarUrl}
                      name={entry.displayName}
                      frame={entry.avatarFrame}
                      size="lg"
                      showStatus={false}
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC] truncate">
                        {entry.displayName}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-[#A1A1B5] truncate">
                        @{entry.username}
                        {titleMeta ? ` · ${titleMeta.label}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-slate-200/70 dark:border-[#29293D] flex items-center justify-between text-xs font-mono tabular-nums w-full">
                    <span className="font-bold text-slate-900 dark:text-[#F8FAFC]">
                      {getMetricDisplay(category, entry)}
                    </span>
                    <span className="text-slate-500 dark:text-[#A1A1B5] inline-flex items-center gap-1">
                      <Flame className="w-3.5 h-3.5 text-amber-500" />
                      {entry.currentStreak}g
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Full Ranked List */}
          <section className="rounded-2xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#151522] overflow-hidden divide-y divide-slate-200 dark:divide-[#29293D]">
            {data.entries.map((entry) => {
              const titleMeta =
                entry.equippedTitle && entry.equippedTitle !== 'none'
                  ? TITLE_CATALOG.find((t) => t.key === entry.equippedTitle)
                  : null;
              return (
                <button
                  key={entry.userId}
                  type="button"
                  onClick={() => onOpenProfile?.(entry.userId)}
                  className="w-full px-4 sm:px-5 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-[#19192A]/60 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-8 text-center font-mono tabular-nums text-xs font-bold text-slate-500 dark:text-[#A1A1B5] shrink-0">
                      #{entry.rank}
                    </span>
                    <UserAvatar
                      src={entry.avatarUrl}
                      name={entry.displayName}
                      frame={entry.avatarFrame}
                      size="sm"
                      showStatus={false}
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-[#F8FAFC] truncate">
                        {entry.displayName}
                        {titleMeta && (
                          <span className="ml-2 text-[11px] font-medium" style={{ color: titleMeta.color }}>
                            {titleMeta.label}
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5] font-mono truncate">
                        @{entry.username}#{entry.discriminator} · Sv. {entry.level}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 text-xs font-mono tabular-nums shrink-0">
                    <span className="hidden sm:inline-flex items-center gap-1 text-slate-500 dark:text-[#A1A1B5]">
                      <Target className="w-3.5 h-3.5" />
                      {entry.completedTasks ?? 0}
                    </span>
                    <span className="hidden sm:inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                      <Coins className="w-3.5 h-3.5" />
                      {(entry.orbBalance ?? 0).toLocaleString('tr-TR')}
                    </span>
                    <span className="font-bold text-slate-900 dark:text-[#F8FAFC] inline-flex items-center gap-1">
                      <Zap className="w-3.5 h-3.5 text-[#7C3AED] dark:text-[#C084FC]" />
                      {getMetricDisplay(category, entry)}
                    </span>
                  </div>
                </button>
              );
            })}
          </section>
        </>
      )}
    </div>
  );
}
