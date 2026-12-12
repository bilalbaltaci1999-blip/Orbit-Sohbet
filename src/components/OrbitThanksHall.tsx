import React, { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import {
  AlertCircle,
  Award,
  Bug,
  CheckCircle2,
  Crown,
  FileCheck2,
  Layout,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Badge,
  Button,
  Card,
  Icon,
  Input,
  Skeleton,
  Textarea,
} from '../design-system';
import { db } from '../lib/firebase';
import {
  buildOfficialThanksEntries,
  ORBIT_BADGE_DEFINITIONS,
  resolveUserOrbitBadges,
  type OrbitBadgeId,
} from '../lib/orbitBadges';
import { submitBetaFeedback } from '../lib/orbitFirestore';
import type {
  BetaBadgeHolder,
  BetaFeedbackCategory,
  BetaFeedbackItem,
  BugContributorItem,
  UserPublicProfile,
} from '../lib/orbitTypes';
import {
  ORBIT_LIMITS,
  validateFeedbackInput,
} from '../lib/orbitValidation';
import { OrbitAvatar } from './OrbitBrand';
import { OrbitBadgeEmblem, OrbitBadgePill } from './OrbitBadges';
import { OrbitBetaBadgeModal } from './modals/OrbitBetaBadgeModal';

const CATEGORY_META: Record<
  BetaFeedbackCategory,
  { label: string; shippedLabel: string; icon: typeof Bug; tone: 'danger' | 'info' | 'accent' }
> = {
  bug: { label: 'Hata Avı', shippedLabel: 'Çözülen Hata', icon: Bug, tone: 'danger' },
  ui: { label: 'Arayüz Fikri', shippedLabel: 'Arayüz İyileştirmesi', icon: Layout, tone: 'info' },
  feature: { label: 'Özellik Önerisi', shippedLabel: 'Eklenen Özellik', icon: Sparkles, tone: 'accent' },
};

export function OrbitThanksHall({
  profile,
  onOpenReportTab,
}: {
  profile: UserPublicProfile;
  onOpenReportTab?: () => void;
}) {
  const prefersReducedMotion = useReducedMotion();
  const [contributors, setContributors] = useState<BugContributorItem[]>([]);
  const [holders, setHolders] = useState<BetaBadgeHolder[]>([]);
  const [myFeedback, setMyFeedback] = useState<BetaFeedbackItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | BetaFeedbackCategory>('all');

  const [showReportForm, setShowReportForm] = useState(false);
  const [reportCat, setReportCat] = useState<BetaFeedbackCategory>('bug');
  const [reportTitle, setReportTitle] = useState('');
  const [reportDetails, setReportDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitNotice, setSubmitNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [badgeModalOpen, setBadgeModalOpen] = useState(false);
  const [badgeModalInitialId, setBadgeModalInitialId] = useState<OrbitBadgeId>('bug_hunter_gold');

  useEffect(() => {
    const contributorsQuery = query(
      collection(db, 'orbitStats', 'beta', 'contributors'),
      where('lastCategory', 'in', ['bug', 'ui', 'feature'])
    );
    const holdersQuery = query(
      collection(db, 'orbitStats', 'beta', 'holders'),
      where('betaCohort', 'in', ['founding_beta', 'open_beta'])
    );
    const myFeedbackQuery = query(
      collection(db, 'betaFeedback'),
      where('uid', '==', profile.uid)
    );

    const unsubContributors = onSnapshot(
      contributorsQuery,
      (snap) => {
        const items = snap.docs
          .map((d) => d.data() as BugContributorItem)
          .sort((a, b) => {
            if (b.reportCount !== a.reportCount) return b.reportCount - a.reportCount;
            return (b.updatedAt?.toMillis() || 0) - (a.updatedAt?.toMillis() || 0);
          });
        setContributors(items);
        setLoading(false);
      },
      (err) => {
        console.error('Contributors snapshot error:', err);
        setLoading(false);
      }
    );

    const unsubHolders = onSnapshot(
      holdersQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as BetaBadgeHolder)
          .sort((a, b) => (b.awardedAt?.toMillis() || 0) - (a.awardedAt?.toMillis() || 0));
        setHolders(list);
      },
      (err) => {
        console.error('Holders snapshot error:', err);
      }
    );

    const unsubMyFeedback = onSnapshot(
      myFeedbackQuery,
      (snap) => {
        const items = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<BetaFeedbackItem, 'id'>) }))
          .sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
        setMyFeedback(items);
      },
      (err) => {
        console.error('My feedback snapshot error:', err);
      }
    );

    return () => {
      unsubContributors();
      unsubHolders();
      unsubMyFeedback();
    };
  }, [profile.uid]);

  const officialEntries = useMemo(
    () =>
      buildOfficialThanksEntries({
        liveFeedback: myFeedback,
        includeCoreReleases: true,
      }),
    [myFeedback]
  );

  const filteredOfficialEntries = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return officialEntries.filter((entry) => {
      if (categoryFilter !== 'all' && entry.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        entry.displayName.toLowerCase().includes(q) ||
        entry.username.toLowerCase().includes(q) ||
        entry.reportedSummary.toLowerCase().includes(q) ||
        entry.shippedSolution.toLowerCase().includes(q)
      );
    });
  }, [officialEntries, categoryFilter, searchTerm]);

  const filteredContributors = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return contributors.filter((c) => {
      if (categoryFilter !== 'all' && c.lastCategory !== categoryFilter) return false;
      if (!q) return true;
      return (
        c.displayName.toLowerCase().includes(q) ||
        c.username.toLowerCase().includes(q) ||
        c.lastReportTitle.toLowerCase().includes(q)
      );
    });
  }, [contributors, categoryFilter, searchTerm]);

  const totalReports = useMemo(
    () => contributors.reduce((sum, item) => sum + (item.reportCount || 0), 0),
    [contributors]
  );

  const foundingHolders = useMemo(
    () => holders.filter((h) => h.betaCohort === 'founding_beta'),
    [holders]
  );

  const myContribution = useMemo(
    () => contributors.find((c) => c.uid === profile.uid),
    [contributors, profile.uid]
  );

  const myEarnedBadges = useMemo(
    () =>
      resolveUserOrbitBadges({
        profile,
        contributor: myContribution,
        hasShippedContribution: myFeedback.some((fb) => fb.status === 'reviewed'),
      }),
    [profile, myContribution, myFeedback]
  );

  const openBadgeDetail = (badgeId: OrbitBadgeId) => {
    setBadgeModalInitialId(badgeId);
    setBadgeModalOpen(true);
  };

  const handleQuickReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitNotice(null);
    const err = validateFeedbackInput(reportTitle, reportDetails);
    if (err) {
      setSubmitNotice({ type: 'error', text: err });
      return;
    }
    setSubmitting(true);
    try {
      await submitBetaFeedback({
        uid: profile.uid,
        username: profile.username,
        displayName: profile.displayName,
        avatarId: profile.avatarId,
        betaCohort: profile.betaCohort || 'open_beta',
        category: reportCat,
        title: reportTitle,
        details: reportDetails,
      });
      setReportTitle('');
      setReportDetails('');
      setShowReportForm(false);
      setSubmitNotice({
        type: 'success',
        text: 'Bildirimin kaydedildi! Adın Onur Siciline eklendi ve Hata Avcısı rozetin güncellendi.',
      });
    } catch {
      setSubmitNotice({
        type: 'error',
        text: 'Bildirim gönderilirken bir hata oluştu. Lütfen tekrar dene.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Summary */}
      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
      >
        <Card
          elevation={2}
          padding="lg"
          surface="surface"
          className="relative overflow-hidden border-[var(--orb-border-strong)]"
        >
          <motion.svg
            aria-hidden="true"
            viewBox="0 0 220 220"
            fill="none"
            className="pointer-events-none absolute -right-12 -top-12 w-48 h-48 opacity-20"
            animate={prefersReducedMotion ? undefined : { rotate: 360 }}
            transition={
              prefersReducedMotion
                ? undefined
                : { duration: 42, repeat: Infinity, ease: 'linear' }
            }
          >
            <circle
              cx="110"
              cy="110"
              r="64"
              stroke="var(--orb-accent-text)"
              strokeWidth="1"
              strokeDasharray="4 6"
            />
            <circle cx="110" cy="110" r="94" stroke="var(--orb-info-text)" strokeWidth="1" />
            <circle cx="110" cy="16" r="3" fill="var(--orb-warning-text)" />
          </motion.svg>

          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-[var(--orb-warning-text)] text-xs font-bold uppercase tracking-wider">
                <Icon icon={Trophy} size="sm" tone="warning" />
                <span>Resmî Orbit Katkı ve Teşekkür Sicili</span>
              </div>
              <h3 className="text-lg font-bold text-[var(--orb-text-primary)] leading-snug">
                Orbit&apos;e Katkı Sağlayanlar &amp; Eklenen Çözümler
              </h3>
              <p className="text-xs text-[var(--orb-text-muted)] leading-relaxed max-w-lg">
                Orbit&apos;te hata tespit eden, arayüz iyileştirmesi veya özellik fikri sunan üyeler
                ile bildirimleri doğrudan Orbit&apos;e eklenen katkı sahipleri bu resmî sicilde
                kalıcı olarak yer alır.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                variant="secondary"
                size="sm"
                leftIcon={Award}
                onClick={() => openBadgeDetail('bug_hunter_gold')}
              >
                Rozetler
              </Button>
              <Button
                variant="primary"
                size="sm"
                leftIcon={Plus}
                onClick={() => {
                  if (onOpenReportTab && !showReportForm) {
                    setShowReportForm(true);
                  } else {
                    setShowReportForm((v) => !v);
                  }
                  setSubmitNotice(null);
                }}
              >
                {showReportForm ? 'Formu Kapat' : 'Sorun / Öneri Bildir'}
              </Button>
            </div>
          </div>

          <div className="relative z-10 grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-4 pt-4 border-t border-[var(--orb-divider)]">
            <div className="rounded-[var(--orb-radius-lg)] bg-[var(--orb-bg-dock)] px-3 py-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--orb-text-muted)]">
                Hata Avcısı
              </p>
              <p className="text-base font-bold text-[var(--orb-text-primary)] tabular-nums">
                {contributors.length.toLocaleString('tr-TR')} kişi
              </p>
            </div>
            <div className="rounded-[var(--orb-radius-lg)] bg-[var(--orb-bg-dock)] px-3 py-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--orb-text-muted)]">
                Toplam Bildirim
              </p>
              <p className="text-base font-bold text-[var(--orb-accent-text)] tabular-nums">
                {totalReports.toLocaleString('tr-TR')}
              </p>
            </div>
            <div className="rounded-[var(--orb-radius-lg)] bg-[var(--orb-bg-dock)] px-3 py-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--orb-text-muted)]">
                Orbit&apos;e Eklenen
              </p>
              <p className="text-base font-bold text-[var(--orb-success-text)] tabular-nums">
                {officialEntries.length} kayıt
              </p>
            </div>
            <div className="rounded-[var(--orb-radius-lg)] bg-[var(--orb-bg-dock)] px-3 py-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--orb-text-muted)]">
                Senin Katkın
              </p>
              <p className="text-base font-bold text-[var(--orb-warning-text)] tabular-nums">
                {myContribution ? `${myContribution.reportCount} bildirim` : 'Henüz yok'}
              </p>
            </div>
          </div>
        </Card>
      </motion.div>

      <AnimatePresence>
        {submitNotice && (
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className={`rounded-[var(--orb-radius-lg)] border border-[var(--orb-border-subtle)] p-3.5 text-xs flex items-center gap-2.5 ${
              submitNotice.type === 'success'
                ? 'bg-[var(--orb-success-soft)] text-[var(--orb-success-text)]'
                : 'bg-[var(--orb-danger-soft)] text-[var(--orb-danger-text)]'
            }`}
          >
            <Icon
              icon={submitNotice.type === 'success' ? CheckCircle2 : AlertCircle}
              size="sm"
              tone={submitNotice.type === 'success' ? 'success' : 'danger'}
              className="shrink-0"
            />
            <span>{submitNotice.text}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Quick Inline Submission Form */}
      <AnimatePresence>
        {showReportForm && (
          <motion.form
            initial={prefersReducedMotion ? false : { opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            onSubmit={handleQuickReport}
          >
            <Card elevation={2} padding="md" surface="dock" className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-[var(--orb-text-primary)]">
                  Yeni Hata, Fikir veya Öneri Bildirimi
                </p>
                <span className="text-[11px] text-[var(--orb-text-muted)]">
                  Gönderildiğinde Hata Avcısı · Gümüş rozetin açılır
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'bug', label: 'Hata / Sorun' },
                    { id: 'ui', label: 'Arayüz Fikri' },
                    { id: 'feature', label: 'Özellik Önerisi' },
                  ] as const
                ).map((cat) => (
                  <Button
                    key={cat.id}
                    type="button"
                    variant={reportCat === cat.id ? 'primary' : 'secondary'}
                    size="sm"
                    onClick={() => setReportCat(cat.id)}
                  >
                    {cat.label}
                  </Button>
                ))}
              </div>

              <Input
                type="text"
                maxLength={ORBIT_LIMITS.FEEDBACK_TITLE_MAX}
                value={reportTitle}
                onChange={(e) => setReportTitle(e.target.value)}
                placeholder="Özet başlık (Örn. Ses odası ayrılma tonu ayarı eklenebilir)"
              />

              <Textarea
                rows={3}
                maxLength={ORBIT_LIMITS.FEEDBACK_DETAILS_MAX}
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                placeholder="Karşılaştığın hatayı, nerede oluştuğunu veya önerdiğin geliştirme fikrini açıkça yaz..."
              />

              <div className="flex items-center justify-between gap-2">
                {onOpenReportTab ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={onOpenReportTab}
                  >
                    Detaylı Sorun Bildir Sayfasına Git
                  </Button>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setShowReportForm(false)}
                  >
                    Vazgeç
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    loading={submitting}
                    leftIcon={Send}
                  >
                    {submitting ? 'Kaydediliyor...' : 'Gönder & Sicili Güncelle'}
                  </Button>
                </div>
              </div>
            </Card>
          </motion.form>
        )}
      </AnimatePresence>

      {/* Search & Category Filter */}
      <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
        <div className="flex-1">
          <Input
            type="text"
            size="sm"
            leftIcon={Search}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Katkıcı adı, @kullanıcı veya bildirilen sorun/öneri ara..."
          />
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {(
            [
              { id: 'all', label: 'Tümü' },
              { id: 'bug', label: 'Hata' },
              { id: 'ui', label: 'Arayüz' },
              { id: 'feature', label: 'Özellik' },
            ] as const
          ).map((tab) => (
            <Button
              key={tab.id}
              type="button"
              variant={categoryFilter === tab.id ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => setCategoryFilter(tab.id)}
            >
              {tab.label}
            </Button>
          ))}
        </div>
      </div>

      {/* SECTION 1: Resmî "Orbit'e Eklenen Katkılar" Sicili */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1 gap-2 flex-wrap">
          <div className="inline-flex items-center gap-2">
            <Icon icon={FileCheck2} size="sm" tone="success" />
            <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--orb-text-primary)]">
              Orbit&apos;e Eklenen Katkılar (Resmî Sicil)
            </h4>
          </div>
          <span className="text-[11px] text-[var(--orb-text-muted)]">
            Onaylanıp Orbit sürümüne dahil edilen bulgu ve öneriler
          </span>
        </div>

        {filteredOfficialEntries.length === 0 ? (
          <Card padding="md" surface="dock" className="text-xs text-[var(--orb-text-muted)] text-center">
            Bu filtreye uygun resmî eklenmiş kayıt bulunamadı.
          </Card>
        ) : (
          <div className="space-y-3">
            {filteredOfficialEntries.map((entry, idx) => {
              const catMeta = CATEGORY_META[entry.category] || CATEGORY_META.feature;
              return (
                <motion.div
                  key={entry.id}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.2,
                    delay: prefersReducedMotion ? 0 : Math.min(idx * 0.05, 0.2),
                  }}
                >
                  <Card
                    padding="md"
                    surface="dock"
                    elevation={1}
                    className="space-y-3 border-[var(--orb-border-subtle)]"
                  >
                    {/* Contributor Identity + Official Shipped Seal */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2.5 border-b border-[var(--orb-divider)]">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <OrbitAvatar
                          avatarId={entry.avatarId}
                          displayName={entry.displayName}
                          size="sm"
                          frame="orbit_pulse"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-bold text-[var(--orb-text-primary)] truncate">
                              {entry.displayName}
                            </span>
                            <span className="text-xs font-mono text-[var(--orb-text-muted)]">
                              @{entry.username}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                            <OrbitBadgePill
                              badgeId={entry.badgeId}
                              compact
                              onClick={() => openBadgeDetail(entry.badgeId)}
                            />
                            <Badge tone={catMeta.tone} size="sm" icon={catMeta.icon}>
                              {catMeta.shippedLabel}
                            </Badge>
                          </div>
                        </div>
                      </div>

                      <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1 shrink-0">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[var(--orb-radius-md)] border border-emerald-400/35 bg-emerald-500/12 text-emerald-300 text-[11px] font-bold">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>{entry.statusLabel}</span>
                        </span>
                        <span className="text-[11px] font-mono text-[var(--orb-text-muted)]">
                          {entry.version} · {entry.dateLabel}
                        </span>
                      </div>
                    </div>

                    {/* Structured Report -> Added Fix Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      <div className="rounded-[var(--orb-radius-lg)] bg-[var(--orb-bg-primary)]/60 border border-[var(--orb-divider)] p-3 space-y-1">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--orb-text-muted)]">
                          Bildirilen Hata / Öneri
                        </p>
                        <p className="text-xs text-[var(--orb-text-primary)] leading-relaxed">
                          {entry.reportedSummary}
                        </p>
                      </div>
                      <div className="rounded-[var(--orb-radius-lg)] bg-[var(--orb-success-soft)]/45 border border-[var(--orb-success)]/25 p-3 space-y-1">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--orb-success-text)]">
                          Orbit&apos;e Eklenen Çözüm / Özellik
                        </p>
                        <p className="text-xs text-[var(--orb-text-primary)] leading-relaxed">
                          {entry.shippedSolution}
                        </p>
                      </div>
                    </div>
                  </Card>
                </motion.div>
              );
            })}
          </div>
        )}
      </section>

      {/* SECTION 2: Canlı Hata Avcıları & Katkı Sıralaması */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <span className="text-xs font-bold uppercase tracking-wider text-[var(--orb-text-primary)] inline-flex items-center gap-1.5">
            <Icon icon={Bug} size="xs" tone="accent" />
            <span>Hata Avcıları &amp; Katkı Sıralaması ({filteredContributors.length})</span>
          </span>
          <span className="text-[11px] text-[var(--orb-text-muted)]">
            5+ bildirim: Altın Avcı
          </span>
        </div>

        {loading ? (
          <div className="space-y-2.5">
            {[1, 2, 3].map((idx) => (
              <Skeleton key={idx} variant="rect" height={64} />
            ))}
          </div>
        ) : filteredContributors.length === 0 ? (
          <Card padding="lg" surface="dock" className="text-center space-y-2">
            <Icon icon={Bug} size="xl" tone="accent" className="mx-auto" />
            <p className="text-sm font-semibold text-[var(--orb-text-primary)]">
              {contributors.length === 0
                ? 'İlk Hata Avcısı Sen Ol'
                : 'Aramana uygun katkı bulunamadı'}
            </p>
            <p className="text-xs text-[var(--orb-text-muted)] max-w-sm mx-auto leading-relaxed">
              {contributors.length === 0
                ? 'Yukarıdaki "Sorun / Öneri Bildir" butonundan ilk geri bildirimini göndererek Onur Sicili\'ne adını yazdırabilirsin.'
                : 'Farklı bir kategori seçebilir veya arama terimini temizleyebilirsin.'}
            </p>
          </Card>
        ) : (
          <div className="space-y-2.5">
            {filteredContributors.map((contributor, index) => {
              const catMeta = CATEGORY_META[contributor.lastCategory] || CATEGORY_META.bug;
              const isSelf = contributor.uid === profile.uid;
              const hunterBadgeId: OrbitBadgeId =
                contributor.reportCount >= 5 ? 'bug_hunter_gold' : 'bug_hunter_silver';
              const hunterDef = ORBIT_BADGE_DEFINITIONS[hunterBadgeId];

              return (
                <motion.div
                  key={contributor.uid}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.22,
                    delay: prefersReducedMotion ? 0 : Math.min(index * 0.04, 0.28),
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  whileHover={prefersReducedMotion ? undefined : { y: -1 }}
                >
                  <Card
                    elevation={1}
                    padding="sm"
                    surface="dock"
                    className={`flex items-center justify-between gap-3 ${
                      isSelf
                        ? 'border-[var(--orb-accent)] bg-[var(--orb-accent-soft)]'
                        : index === 0
                          ? 'border-[var(--orb-warning-text)]'
                          : ''
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-7 h-7 rounded-[var(--orb-radius-md)] flex items-center justify-center text-xs font-bold tabular-nums shrink-0 ${
                          index === 0
                            ? 'bg-[var(--orb-warning-soft)] text-[var(--orb-warning-text)]'
                            : index === 1
                              ? 'bg-[var(--orb-bg-input)] text-[var(--orb-text-primary)]'
                              : 'bg-[var(--orb-bg-surface)] text-[var(--orb-text-muted)]'
                        }`}
                      >
                        #{index + 1}
                      </div>
                      <OrbitAvatar
                        avatarId={contributor.avatarId}
                        displayName={contributor.displayName}
                        size="sm"
                        frame={
                          contributor.betaCohort === 'founding_beta' ? 'nova_gold' : 'orbit_pulse'
                        }
                      />
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-sm font-bold text-[var(--orb-text-primary)] truncate">
                            {contributor.displayName}
                          </p>
                          <span className="text-xs font-mono text-[var(--orb-text-muted)]">
                            @{contributor.username}
                          </span>
                          {isSelf && (
                            <Badge tone="accent" size="sm">
                              Sen
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-[var(--orb-text-muted)] truncate flex items-center gap-1.5">
                          <span className="inline-flex items-center gap-1">
                            <Icon icon={catMeta.icon} size="xs" tone={catMeta.tone} />
                            <span>{catMeta.label}:</span>
                          </span>
                          <span className="truncate font-medium text-[var(--orb-text-primary)]">
                            {contributor.lastReportTitle}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0 flex flex-col items-end gap-1">
                      <OrbitBadgePill
                        badgeId={hunterBadgeId}
                        compact
                        titleOverride={`${hunterDef.title} · ${contributor.reportCount} katkı`}
                        onClick={() => openBadgeDetail(hunterBadgeId)}
                      />
                      <p className="text-[11px] font-semibold text-[var(--orb-text-muted)] tabular-nums">
                        {contributor.reportCount} bildirim
                      </p>
                    </div>
                  </Card>
                </motion.div>
              );
            })}
          </div>
        )}
      </section>

      {/* SECTION 3: Kurucu Beta Öncüleri */}
      {foundingHolders.length > 0 && (
        <div className="space-y-2.5 pt-2">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--orb-text-muted)] inline-flex items-center gap-1.5">
              <Icon icon={Crown} size="xs" tone="warning" />
              <span>Kurucu Beta Öncüleri ({foundingHolders.length})</span>
            </span>
            <span className="text-xs text-[var(--orb-text-muted)] inline-flex items-center gap-1">
              <Icon icon={Users} size="xs" tone="muted" />
              <span>İlk Dalga</span>
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {foundingHolders.slice(0, 6).map((holder) => (
              <Card
                key={holder.uid}
                padding="sm"
                surface="dock"
                className="flex items-center justify-between gap-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <OrbitAvatar
                    avatarId={holder.avatarId}
                    displayName={holder.displayName}
                    size="sm"
                    frame="nova_gold"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--orb-text-primary)] truncate">
                      {holder.displayName}
                    </p>
                    <p className="text-xs font-mono text-[var(--orb-text-muted)] truncate">
                      @{holder.username}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => openBadgeDetail('founding_beta')}
                  title="Kurucu Beta Rozeti"
                  className="p-1 rounded-[var(--orb-radius-md)] hover:bg-[var(--orb-bg-hover)] cursor-pointer shrink-0"
                >
                  <OrbitBadgeEmblem badgeId="founding_beta" size="sm" animated />
                </button>
              </Card>
            ))}
          </div>
        </div>
      )}

      <OrbitBetaBadgeModal
        open={badgeModalOpen}
        cohort={profile.betaCohort || 'open_beta'}
        holderName={profile.displayName}
        initialBadgeId={badgeModalInitialId}
        earnedBadgeIds={myEarnedBadges}
        onNavigateToReport={onOpenReportTab}
        onClose={() => setBadgeModalOpen(false)}
      />
    </div>
  );
}
