import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Coins,
  RefreshCw,
  ShoppingBag,
  Target,
  Wallet,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { apiFetch, ApiError } from '../client/api.ts';
import type { OrbTransaction, UserWallet } from '../shared/types.ts';

interface WalletPayload {
  wallet: UserWallet;
  transactions: OrbTransaction[];
}

const TX_TYPE_LABELS: Record<OrbTransaction['txType'], string> = {
  task_reward: 'Görev Ödülü',
  achievement_reward: 'Başarı Ödülü',
  level_reward: 'Seviye Ödülü',
  daily_login: 'Günlük Giriş',
  market_purchase: 'Market Satın Alma',
  admin_grant: 'Kurucu Hediyesi',
  admin_revoke: 'Yönetici Düzeltmesi',
  event_reward: 'Etkinlik Ödülü',
  refund: 'İade',
  server_boost: 'Sunucu Takviyesi',
};

function formatTxDate(iso: string): string {
  const normalized = iso.endsWith('Z') || iso.includes('+') ? iso : `${iso.replace(' ', 'T')}Z`;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('tr-TR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function WalletView() {
  const navigate = useNavigate();
  const [filter, setFilter] = useState<'all' | 'earned' | 'spent'>('all');
  const [data, setData] = useState<WalletPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadWallet = useCallback(async (nextFilter: 'all' | 'earned' | 'spent') => {
    setError('');
    try {
      const res = await apiFetch<WalletPayload>(`/wallet/me?filter=${nextFilter}`);
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Cüzdan verileri yüklenemedi.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWallet(filter);
  }, [filter, loadWallet]);

  if (loading) {
    return (
      <div className="p-4 sm:p-6 max-w-5xl mx-auto space-y-5">
        <div className="h-44 rounded-2xl bg-white dark:bg-[#151522] border border-slate-200 dark:border-[#29293D] orbit-skeleton" />
        <div className="h-64 rounded-2xl bg-white dark:bg-[#151522] border border-slate-200 dark:border-[#29293D] orbit-skeleton" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-6 max-w-2xl mx-auto">
        <div className="rounded-2xl border border-rose-500/30 bg-white dark:bg-[#151522] p-6 text-center space-y-3">
          <AlertCircle className="w-8 h-8 text-rose-500 mx-auto" />
          <p className="text-sm font-semibold text-slate-900 dark:text-[#F8FAFC]">
            {error || 'Cüzdan bilgisi alınamadı.'}
          </p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              void loadWallet(filter);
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

  return (
    <div className="p-3 sm:p-5 max-w-5xl mx-auto space-y-4 animate-orbit-enter">
      {/* Balance Hero Card */}
      <section className="rounded-xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#151522] p-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3.5">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-[#A1A1B5]">
              <Wallet className="w-3.5 h-3.5 text-amber-500" />
              <span>ORBIT Ekonomi Cüzdanı</span>
              <span aria-hidden="true">·</span>
              <span>Gerçek zamanlı bakiye defteri</span>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl sm:text-3xl font-bold font-display tabular-nums text-slate-900 dark:text-[#F8FAFC]">
                {data.wallet.orbBalance.toLocaleString('tr-TR')}
              </span>
              <span className="text-xs font-bold text-amber-600 dark:text-amber-400">ORBS</span>
            </div>
            <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
              Görevler ve başarılar tamamlayarak ORBS kazan, Market üzerinden özel kozmetik ve unvanların kilidini aç.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/tasks')}
              className="h-9 px-3.5 rounded-lg border border-slate-200 dark:border-[#29293D] bg-slate-50 dark:bg-[#19192A] hover:border-[#7C3AED]/50 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Target className="w-3.5 h-3.5 text-[#7C3AED] dark:text-[#C084FC]" />
              ORBS Kazan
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

        <div className="mt-3.5 pt-3.5 border-t border-slate-200 dark:border-[#29293D] grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">Mevcut Bakiye</p>
            <p className="text-base font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-0.5">
              {data.wallet.orbBalance.toLocaleString('tr-TR')} ORBS
            </p>
          </div>
          <div>
            <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">Toplam Kazanılan</p>
            <p className="text-base font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
              +{data.wallet.lifetimeEarned.toLocaleString('tr-TR')} ORBS
            </p>
          </div>
          <div>
            <p className="text-[11px] text-slate-500 dark:text-[#A1A1B5]">Toplam Harcanan</p>
            <p className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-[#F8FAFC] mt-0.5">
              -{data.wallet.lifetimeSpent.toLocaleString('tr-TR')} ORBS
            </p>
          </div>
        </div>
      </section>

      {/* Transaction History */}
      <section className="rounded-2xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#151522] overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#29293D] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold font-display text-slate-900 dark:text-[#F8FAFC]">İşlem Geçmişi</h2>
            <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
              Tüm ORBS kazanç ve market harcamaların kayıt altındadır.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#10111B] border border-slate-200 dark:border-[#29293D]">
            {(
              [
                { key: 'all', label: 'Tümü' },
                { key: 'earned', label: 'Kazançlar' },
                { key: 'spent', label: 'Harcamalar' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setFilter(opt.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                  filter === opt.key
                    ? 'bg-white dark:bg-[#7C3AED] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-[#A1A1B5] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {data.transactions.length === 0 ? (
          <div className="p-12 text-center space-y-2.5">
            <Coins className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="text-sm font-semibold text-slate-900 dark:text-[#F8FAFC]">
              Henüz işlem kaydı bulunmuyor
            </p>
            <p className="text-xs text-slate-500 dark:text-[#A1A1B5]">
              İlk görevini tamamlayarak veya günlük serini sürdürerek ORBS kazanmaya başla.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-[#29293D]">
            {data.transactions.map((tx) => {
              const isCredit = tx.amount > 0;
              return (
                <div
                  key={tx.id}
                  className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-[#19192A]/50 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
                        isCredit
                          ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-600 dark:text-emerald-400'
                          : 'bg-rose-500/10 border-rose-500/25 text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {isCredit ? (
                        <ArrowDownLeft className="w-4 h-4" />
                      ) : (
                        <ArrowUpRight className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-[#F8FAFC] truncate">
                        {tx.description}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-[#A1A1B5] flex items-center gap-1.5 flex-wrap">
                        <span>{TX_TYPE_LABELS[tx.txType] || tx.txType}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{formatTxDate(tx.createdAt)}</span>
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <p
                      className={`text-sm font-bold font-mono tabular-nums ${
                        isCredit ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {isCredit ? '+' : ''}
                      {tx.amount.toLocaleString('tr-TR')} ORBS
                    </p>
                    <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-[#A1A1B5]">
                      Bakiye: {tx.balanceAfter.toLocaleString('tr-TR')}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
