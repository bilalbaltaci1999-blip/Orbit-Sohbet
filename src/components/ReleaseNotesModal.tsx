import React, { useEffect } from 'react';
import {
  ArrowUpCircle,
  CheckCircle2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { usePlatformUpdate } from '../client/PlatformUpdateContext.tsx';
import { useToast } from '../client/ToastContext.tsx';
import type { PlatformReleaseHighlight } from '../shared/types.ts';

const CATEGORY_META: Record<
  PlatformReleaseHighlight['category'],
  { label: string; colorClass: string }
> = {
  feature: {
    label: 'Yeni Özellik',
    colorClass: 'text-[#7C3AED] dark:text-[#C084FC]',
  },
  improvement: {
    label: 'İyileştirme',
    colorClass: 'text-sky-600 dark:text-sky-400',
  },
  fix: {
    label: 'Düzeltme',
    colorClass: 'text-amber-600 dark:text-amber-400',
  },
  security: {
    label: 'Güvenlik & Yedek',
    colorClass: 'text-emerald-600 dark:text-emerald-400',
  },
  nova: {
    label: 'Orbit Nova',
    colorClass: 'text-fuchsia-600 dark:text-fuchsia-400',
  },
};

function formatReleaseDate(iso: string): string {
  const normalized =
    iso.endsWith('Z') || /[+-]\d{2}:?\d{2}$/.test(iso) ? iso : `${iso.replace(' ', 'T')}Z`;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('tr-TR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

function CategoryIcon({ category }: { category: PlatformReleaseHighlight['category'] }) {
  switch (category) {
    case 'security':
      return <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />;
    case 'nova':
      return <Zap className="w-4 h-4 text-fuchsia-500 shrink-0 mt-0.5" />;
    case 'fix':
      return <Wrench className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />;
    case 'improvement':
      return <CheckCircle2 className="w-4 h-4 text-sky-500 shrink-0 mt-0.5" />;
    default:
      return <Sparkles className="w-4 h-4 text-[#7C3AED] dark:text-[#C084FC] shrink-0 mt-0.5" />;
  }
}

export function ReleaseNotesModal() {
  const {
    releases,
    latestRelease,
    currentVersion,
    currentBuildTag,
    serverVersion,
    platformStatus,
    updatePending,
    releaseModalOpen,
    setReleaseModalOpen,
    checking,
    updating,
    checkForUpdates,
    applyUpdate,
    markCurrentReleaseSeen,
  } = usePlatformUpdate();
  const { showToast } = useToast();

  useEffect(() => {
    if (!releaseModalOpen) return;
    markCurrentReleaseSeen();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setReleaseModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [markCurrentReleaseSeen, releaseModalOpen, setReleaseModalOpen]);

  if (!releaseModalOpen) return null;

  const olderReleases = releases.filter((r) => r.id !== latestRelease?.id);

  const handleCheck = async () => {
    const res = await checkForUpdates();
    if (res.hasUpdate) {
      showToast(`Yeni güncelleme hazır: v${res.serverVersion}`, 'success');
    } else {
      showToast(`ORBIT en güncel sürümde (v${res.serverVersion}).`, 'info');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="orbit-release-modal-title"
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-orbit-enter"
      onClick={(e) => {
        if (e.target === e.currentTarget) setReleaseModalOpen(false);
      }}
    >
      <div className="w-full max-w-2xl max-h-[88dvh] flex flex-col rounded-2xl border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#151522] text-slate-900 dark:text-[#F8FAFC] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-[#29293D] flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <h2
              id="orbit-release-modal-title"
              className="text-lg font-bold font-display tracking-tight truncate"
            >
              ORBIT Sürüm Notları &amp; Güncelleme Merkezi
            </h2>
            <p className="text-xs text-slate-500 dark:text-[#A1A1B5] flex flex-wrap items-center gap-2 mt-0.5">
              <span>
                Yüklü: <strong className="font-mono tabular-nums">v{currentVersion}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Sunucu: <strong className="font-mono tabular-nums">v{serverVersion}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                Yapı {platformStatus?.buildTag || currentBuildTag}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => setReleaseModalOpen(false)}
            aria-label="Kapat"
            className="w-9 h-9 rounded-lg border border-slate-200 dark:border-[#29293D] hover:bg-slate-100 dark:hover:bg-[#19192A] inline-flex items-center justify-center text-slate-500 dark:text-[#A1A1B5] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Action Strip */}
        <div className="px-6 py-3 bg-slate-50 dark:bg-[#10111B] border-b border-slate-200 dark:border-[#29293D] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-slate-600 dark:text-[#CBD5E1]">
            {updatePending ? (
              <span className="font-semibold text-[#7C3AED] dark:text-[#C084FC]">
                Yeni sürüm veya güncelleme uygulanmayı bekliyor.
              </span>
            ) : (
              <span>Tüm yenilikler aktif. İsterseniz önbelleği yenileyip en son yapıyı uygulayabilirsiniz.</span>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={checking || updating}
              onClick={() => void handleCheck()}
              className="h-9 px-3.5 rounded-lg border border-slate-200 dark:border-[#29293D] bg-white dark:bg-[#151522] hover:bg-slate-100 dark:hover:bg-[#19192A] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
              Sürümü Denetle
            </button>
            <button
              type="button"
              disabled={updating}
              onClick={() => void applyUpdate()}
              className="h-9 px-4 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <ArrowUpCircle className="w-3.5 h-3.5" />
              {updating
                ? 'Güncelleniyor...'
                : updatePending
                ? 'Şimdi Güncelle'
                : 'Güncellemeyi Uygula'}
            </button>
          </div>
        </div>

        {/* Scrollable Releases Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {latestRelease && (
            <section className="space-y-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-[#A1A1B5]">
                  <span className="font-mono font-semibold text-[#7C3AED] dark:text-[#C084FC] tabular-nums">
                    v{latestRelease.version}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Son Güncelleme</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{formatReleaseDate(latestRelease.createdAt)}</span>
                </div>
                <h3 className="text-base font-bold font-display leading-snug">
                  {latestRelease.title}
                </h3>
                <p className="text-sm text-slate-600 dark:text-[#CBD5E1] leading-relaxed">
                  {latestRelease.summary}
                </p>
              </div>

              <div className="divide-y divide-slate-200 dark:divide-[#29293D] border-t border-b border-slate-200 dark:border-[#29293D]">
                {latestRelease.highlights.map((item, idx) => {
                  const meta = CATEGORY_META[item.category] || CATEGORY_META.feature;
                  return (
                    <div key={`${item.title}-${idx}`} className="py-3.5 flex items-start gap-3">
                      <CategoryIcon category={item.category} />
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-sm font-semibold leading-snug">
                          <span className={`text-xs font-semibold mr-1.5 ${meta.colorClass}`}>
                            {meta.label} ·
                          </span>
                          <span>{item.title}</span>
                        </p>
                        {item.description && (
                          <p className="text-xs text-slate-600 dark:text-[#A1A1B5] leading-relaxed">
                            {item.description}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {olderReleases.length > 0 && (
            <section className="space-y-4">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-[#A1A1B5]">
                Önceki Sürümler
              </h4>
              <div className="space-y-4 divide-y divide-slate-200 dark:divide-[#29293D]">
                {olderReleases.map((rel) => (
                  <article key={rel.id} className="pt-4 first:pt-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-[#A1A1B5]">
                      <span className="font-mono font-semibold text-slate-800 dark:text-[#F8FAFC] tabular-nums">
                        v{rel.version}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{formatReleaseDate(rel.createdAt)}</span>
                    </div>
                    <h5 className="text-sm font-bold font-display">{rel.title}</h5>
                    <p className="text-xs text-slate-600 dark:text-[#CBD5E1] leading-relaxed">
                      {rel.summary}
                    </p>
                    {rel.highlights.length > 0 && (
                      <ul className="space-y-1.5 pt-1">
                        {rel.highlights.map((h, i) => {
                          const meta = CATEGORY_META[h.category] || CATEGORY_META.feature;
                          return (
                            <li key={`${rel.id}-h-${i}`} className="text-xs text-slate-600 dark:text-[#A1A1B5]">
                              <span className={`font-semibold mr-1 ${meta.colorClass}`}>
                                {meta.label}:
                              </span>
                              <span className="font-medium text-slate-800 dark:text-[#E2E8F0]">
                                {h.title}
                              </span>
                              {h.description ? ` — ${h.description}` : ''}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </article>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
