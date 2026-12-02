import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Coins,
  Flame,
  Gift,
  Lock,
  Play,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  Target,
  Trophy,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { apiFetch, ApiError } from '../client/api.ts';
import { useAuth } from '../client/AuthContext.tsx';
import { useToast } from '../client/ToastContext.tsx';
import { BADGE_RARITIES } from '../shared/badges.ts';
import type {
  AchievementItem,
  QuestItem,
  StreakInfo,
  TaskCategoryKey,
  TaskDifficultyKey,
  UserProfile,
  UserWallet,
} from '../shared/types.ts';

interface TasksPayload {
  tasks: QuestItem[];
  achievements: AchievementItem[];
  wallet: UserWallet;
  xp: number;
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
  progressPct: number;
  streak: StreakInfo;
}

const CATEGORY_TABS: Array<{ key: 'all' | TaskCategoryKey; label: string }> = [
  { key: 'all', label: 'Tümü' },
  { key: 'starter', label: 'Başlangıç' },
  { key: 'daily', label: 'Günlük' },
  { key: 'weekly', label: 'Haftalık' },
  { key: 'monthly', label: 'Aylık' },
  { key: 'social', label: 'Sosyal' },
  { key: 'community', label: 'Topluluk' },
  { key: 'event', label: 'Etkinlik' },
  { key: 'achievement', label: 'Başarı' },
  { key: 'challenge', label: 'Meydan Okuma' },
  { key: 'secret', label: 'Gizli' },
];

const DIFFICULTY_META: Record<TaskDifficultyKey, { label: string; textClass: string }> = {
  easy: { label: 'Kolay', textClass: 'text-emerald-600 dark:text-emerald-400' },
  medium: { label: 'Orta', textClass: 'text-sky-600 dark:text-sky-400' },
  hard: { label: 'Zor', textClass: 'text-amber-600 dark:text-amber-400' },
  epic: { label: 'Epik', textClass: 'text-fuchsia-600 dark:text-fuchsia-400' },
};

function formatTimeRemaining(expiresAt: string | null): string | null {
  if (!expiresAt) return null;
  const targetMs = new Date(expiresAt).getTime();
  if (Number.isNaN(targetMs)) return null;
  const diffMs = targetMs - Date.now();
  if (diffMs <= 0) return 'Süresi doldu';
  const totalHours = Math.floor(diffMs / 3600000);
  const days = Math.floor(totalHours / 24);
  if (days >= 1) return `${days} gün kaldı`;
  if (totalHours >= 1) return `${totalHours} sa kaldı`;
  const mins = Math.max(1, Math.floor(diffMs / 60000));
  return `${mins} dk kaldı`;
}

export function TasksView() {
  const { updateProfileState } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [data, setData] = useState<TasksPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [category, setCategory] = useState<'all' | TaskCategoryKey>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'claimable' | 'completed'>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadTasks = useCallback(async () => {
    setError('');
    try {
      const res = await apiFetch<TasksPayload>('/tasks/me');
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Görev verileri yüklenemedi.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTasks();
  }, [loadTasks]);

  const handleStartTask = async (taskId: string) => {
    setBusyId(taskId);
    try {
      const res = await apiFetch<{ ok: boolean; tasks: QuestItem[] }>(`/tasks/${taskId}/start`, {
        method: 'POST',
      });
      setData((prev) => (prev ? { ...prev, tasks: res.tasks } : prev));
      showToast('Görev başlatıldı! İlerleme kaydedilmeye hazır.', 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Görev başlatılamadı.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleClaimTask = async (taskId: string) => {
    setBusyId(taskId);
    try {
      const res = await apiFetch<{
        ok: boolean;
        xpAwarded: number;
        orbsAwarded: number;
        profile?: UserProfile;
        wallet?: UserWallet;
        tasks?: QuestItem[];
        achievements?: AchievementItem[];
      }>(`/tasks/${taskId}/claim`, { method: 'POST' });

      if (res.profile) {
        updateProfileState(res.profile);
      }
      setData((prev) => {
        if (!prev) return prev;
        const nextXp = res.profile?.xp ?? prev.xp + (res.xpAwarded || 0);
        const nextLevel = res.profile?.level ?? prev.level;
        return {
          ...prev,
          xp: nextXp,
          level: nextLevel,
          wallet: res.wallet || prev.wallet,
          tasks: res.tasks || prev.tasks,
          achievements: res.achievements || prev.achievements,
        };
      });

      const rewardParts: string[] = [];
      if (res.orbsAwarded > 0) rewardParts.push(`+${res.orbsAwarded} ORBS`);
      if (res.xpAwarded > 0) rewardParts.push(`+${res.xpAwarded} XP`);
      showToast(`Ödül alındı (${rewardParts.join(' · ')})`, 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Ödül alınamadı.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const filteredTasks = useMemo(() => {
    if (!data) return [];
    return data.tasks.filter((task) => {
      if (category !== 'all' && task.questType !== category) return false;
      const isDone = Boolean(task.completedAt || task.progress >= task.targetCount);
      const isClaimed = Boolean(task.claimedAt);
      if (statusFilter === 'claimable') return isDone && !isClaimed;
      if (statusFilter === 'completed') return isClaimed;
      if (statusFilter === 'active') return !isClaimed && !isDone;
      return true;
    });
  }, [data, category, statusFilter]);

  const claimableCount = useMemo(
    () => (data?.tasks || []).filter((t) => (t.completedAt || t.progress >= t.targetCount) && !t.claimedAt).length,
    [data]
  );

  if (loading) {
    return (
      <div className="p-4 sm:p-6 max-w-6xl mx-auto space-y-5">
        <div className="h-32 rounded-2xl bg-white dark:bg-[#151522] border border-slate-200 dark:border-[#29293D] orbit-skeleton" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="h-36 rounded-2xl bg-white dark:bg-[#151522] border border-slate-200 dark:border-[#29293D] orbit-skeleton"
            />
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-6 max-w-2xl mx-auto">
        <div className="rounded-2xl border border-rose-500/30 bg-white dark:bg-[#151522] p-6 text-center space-y-3">
          <AlertCircle className="w-8 h-8 text-rose-500 mx-auto" />
          <p className="text-sm font-semibold text-slate-900 dark:text-[#F8FAFC]">
            {error || 'Görev merkezi yüklenemedi.'}
          </p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              void loadTasks();
            }}
            className="h-9 px-4 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold inline-flex items-center gap-1.5 orbit-press"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Tekrar Dene
          </button>
        </div>
      </div>
    );
  }

  const unlockedAchCount = data.achievements.filter((a) => Boolean(a.unlockedAt)).length;

  return (
    <div className="p-3 sm:p-5 max-w-6xl mx-auto space-y-4 animate-orbit-enter">
      {/* Header Summary Hero */}
      <section className="rounded-xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#151522] p-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-[#A1A1B5]">
              <Target className="w-3.5 h-3.5 text-[#7C3AED] dark:text-[#C084FC]" />
              <span>ORBIT Görev &amp; İlerleme Merkezi</span>
              {claimableCount > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">
                    {claimableCount} ödül alınmayı bekliyor
                  </span>
                </>
              )}
            </div>
            <h1 className="text-lg sm:text-xl font-bold font-display tracking-tight text-slate-900 dark:text-[#F8FAFC]">
              Görevleri Tamamla, ORBS &amp; XP Kazan
            </h1>
            <p className="text-xs text-slate-500 dark:text-[#A1A1B5] max-w-2xl">
              Günlük, haftalık ve topluluk görevlerinden ORBS biriktir; Market’ten kalıcı görünümler aç.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/wallet')}
              className="h-9 px-3.5 rounded-lg border border-amber-500/35 bg-amber-500/10 hover:bg-amber-500/15 text-amber-600 dark:text-amber-300 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Coins className="w-3.5 h-3.5" />
              <span className="font-mono tabular-nums">{data.wallet.orbBalance.toLocaleString('tr-TR')} ORBS</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/market')}
              className="h-9 px-3.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              Markete Git
            </button>
          </div>
        </div>

        {/* Clean 4-Metric Strip */}
        <div className="mt-3.5 pt-3.5 border-t border-slate-200 dark:border-[#29293D] grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">Seviye &amp; Deneyim</p>
            <p className="text-lg font-bold font-display tabular-nums text-slate-900 dark:text-[#F8FAFC] mt-0.5">
              Seviye {data.level}
              <span className="ml-2 text-xs font-mono font-normal text-slate-500 dark:text-[#A1A1B5]">
                {data.xp.toLocaleString('tr-TR')} XP
              </span>
            </p>
            <div className="mt-1.5 h-1.5 rounded-full bg-slate-200 dark:bg-[#10111B] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#7C3AED] transition-all duration-300"
                style={{ width: `${data.progressPct}%` }}
              />
            </div>
          </div>

          <div>
            <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">Aktif Seri</p>
            <p className="text-lg font-bold font-display tabular-nums text-slate-900 dark:text-[#F8FAFC] mt-0.5 flex items-center gap-1.5">
              <Flame className="w-4 h-4 text-amber-500 shrink-0" />
              <span>{data.streak.currentStreak} gün</span>
            </p>
            <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-[#A1A1B5] mt-1">
              En uzun: {data.streak.longestStreak} gün
            </p>
          </div>

          <div>
            <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">Alınabilir Ödül</p>
            <p className="text-lg font-bold font-display tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
              {claimableCount} görev
            </p>
            <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5] mt-1">
              Tamamlanan görevleri hemen topla
            </p>
          </div>

          <div>
            <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">Açılan Başarılar</p>
            <p className="text-lg font-bold font-display tabular-nums text-slate-900 dark:text-[#F8FAFC] mt-0.5">
              {unlockedAchCount} / {data.achievements.length}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5] mt-1">
              Kalıcı platform kilometre taşları
            </p>
          </div>
        </div>
      </section>

      {/* Filter Toolbar */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#151522] border border-slate-200 dark:border-[#29293D] overflow-x-auto max-w-full">
            {CATEGORY_TABS.map((tab) => {
              const active = category === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setCategory(tab.key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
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

          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#151522] border border-slate-200 dark:border-[#29293D] shrink-0">
            {(
              [
                { key: 'all', label: 'Tümü' },
                { key: 'active', label: 'Devam Eden' },
                { key: 'claimable', label: `Alınabilir (${claimableCount})` },
                { key: 'completed', label: 'Tamamlanan' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setStatusFilter(opt.key)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  statusFilter === opt.key
                    ? 'bg-white dark:bg-[#19192A] text-slate-900 dark:text-[#F8FAFC] shadow-sm'
                    : 'text-slate-500 dark:text-[#A1A1B5] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Tasks Grid */}
        {filteredTasks.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#151522] p-10 text-center space-y-2.5">
            <Target className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="text-sm font-semibold text-slate-900 dark:text-[#F8FAFC]">
              Bu filtrede gösterilecek görev bulunamadı
            </p>
            <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
              Tüm görevleri görmek için kategori veya durum filtresini sıfırlayabilirsin.
            </p>
            {(category !== 'all' || statusFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setCategory('all');
                  setStatusFilter('all');
                }}
                className="h-8 px-3.5 rounded-lg border border-slate-200 dark:border-[#29293D] text-xs font-semibold hover:bg-slate-50 dark:hover:bg-[#19192A] orbit-press"
              >
                Filtreleri Sıfırla
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {filteredTasks.map((task) => {
              const target = Math.max(1, task.targetCount);
              const pct = Math.min(100, Math.round((task.progress / target) * 100));
              const isDone = Boolean(task.completedAt || task.progress >= target);
              const isClaimed = Boolean(task.claimedAt);
              const needsStart = Boolean(task.requiresStart && !task.startedAt && !isDone && !isClaimed);
              const catLabel = CATEGORY_TABS.find((c) => c.key === task.questType)?.label || task.questType;
              const diff = DIFFICULTY_META[task.difficulty] || DIFFICULTY_META.easy;
              const timeLeft = formatTimeRemaining(task.expiresAt);
              const isBusy = busyId === task.id;

              return (
                <article
                  key={task.id}
                  className={`rounded-2xl border p-4 flex flex-col justify-between gap-3.5 transition-colors ${
                    isClaimed
                      ? 'bg-emerald-500/[0.04] border-emerald-500/30'
                      : isDone
                      ? 'bg-[#7C3AED]/[0.06] border-[#A855F7]/45'
                      : 'bg-white dark:bg-[#151522] border-slate-200 dark:border-[#29293D]'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-[#A1A1B5]">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {task.isSecret && <Lock className="w-3 h-3 text-amber-500 shrink-0" />}
                        <span className="font-medium text-slate-700 dark:text-[#CBD5E1]">{catLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span className={`font-semibold ${diff.textClass}`}>{diff.label}</span>
                        {timeLeft && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                              <Clock className="w-3 h-3" />
                              {timeLeft}
                            </span>
                          </>
                        )}
                      </div>
                      <span className="font-mono tabular-nums font-semibold text-amber-600 dark:text-amber-400 shrink-0">
                        +{task.rewardOrbs} ORBS · +{task.rewardXp} XP
                      </span>
                    </div>

                    <h3 className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">{task.title}</h3>
                    <p className="text-xs text-slate-500 dark:text-[#A1A1B5] leading-relaxed">{task.description}</p>
                  </div>

                  <div className="space-y-3">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500 dark:text-[#A1A1B5]">
                        <span>
                          {needsStart
                            ? 'Başlatılmayı bekliyor'
                            : isClaimed
                            ? 'Tamamlandı ve ödül alındı'
                            : isDone
                            ? 'Tamamlandı — ödül hazır'
                            : 'İlerleme'}
                        </span>
                        <span>
                          {Math.min(task.progress, target)} / {target}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-200 dark:bg-[#10111B] overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: isClaimed ? '#22C55E' : isDone ? '#A855F7' : '#6366F1',
                          }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <div className="text-[11px] text-slate-500 dark:text-[#A1A1B5] truncate">
                        {task.rewardBadgeKey && (
                          <span className="inline-flex items-center gap-1 text-[#7C3AED] dark:text-[#C084FC] font-medium">
                            <Sparkles className="w-3 h-3 shrink-0" />
                            Özel Rozet Dahil
                          </span>
                        )}
                      </div>
                      <div className="shrink-0">
                        {isClaimed ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="w-4 h-4" />
                            Ödül Alındı
                          </span>
                        ) : isDone ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleClaimTask(task.id)}
                            className="h-8 px-3.5 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap orbit-press disabled:opacity-60"
                          >
                            <Gift className="w-3.5 h-3.5" />
                            {isBusy ? 'Alınıyor...' : 'Ödülü Al'}
                          </button>
                        ) : needsStart ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleStartTask(task.id)}
                            className="h-8 px-3.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap orbit-press disabled:opacity-60"
                          >
                            <Play className="w-3 h-3" />
                            {isBusy ? 'Başlatılıyor...' : 'Görevi Başlat'}
                          </button>
                        ) : (
                          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-[#A1A1B5]">
                            %{pct}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Achievements Showcase */}
      <section className="space-y-3 pt-2">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold font-display text-slate-900 dark:text-[#F8FAFC] flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-500" />
              Platform Başarıları ({unlockedAchCount} / {data.achievements.length})
            </h2>
            <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
              Kilidi açılan her başarı otomatik olarak XP ve ORBS kazandırır.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {data.achievements.map((ach) => {
            const pct = Math.min(100, Math.round((ach.progress / Math.max(1, ach.target)) * 100));
            const unlocked = Boolean(ach.unlockedAt);
            const rarityMeta = ach.rarity ? BADGE_RARITIES[ach.rarity] : BADGE_RARITIES.standard;
            return (
              <article
                key={ach.key}
                className={`rounded-2xl border p-4 space-y-2.5 ${
                  unlocked
                    ? 'bg-emerald-500/[0.04] border-emerald-500/35'
                    : 'bg-white dark:bg-[#151522] border-slate-200 dark:border-[#29293D]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-[11px] flex items-center gap-1.5" style={{ color: rarityMeta.color }}>
                      <span className="font-semibold">{rarityMeta.label}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums text-amber-600 dark:text-amber-400">
                        +{ach.rewardOrbs ?? 0} ORBS · +{ach.xpReward} XP
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-[#F8FAFC] truncate">{ach.title}</h3>
                    <p className="text-xs text-slate-500 dark:text-[#A1A1B5] line-clamp-2">{ach.description}</p>
                  </div>
                  {unlocked && <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-1" />}
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500 dark:text-[#A1A1B5]">
                    <span>{unlocked ? 'Kilidi açıldı' : 'İlerleme'}</span>
                    <span>
                      {Math.min(ach.progress, ach.target)} / {ach.target}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-200 dark:bg-[#10111B] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: unlocked ? '#22C55E' : ach.color || '#7C3AED',
                      }}
                    />
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
