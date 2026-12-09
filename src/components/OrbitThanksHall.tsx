import React, { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import {
  AlertCircle,
  Bug,
  CheckCircle2,
  Crown,
  Layout,
  Plus,
  Search,
  Send,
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
import { submitBetaFeedback } from '../lib/orbitFirestore';
import type {
  BetaBadgeHolder,
  BetaFeedbackCategory,
  BugContributorItem,
  UserPublicProfile,
} from '../lib/orbitTypes';
import {
  getContributorTier,
  ORBIT_LIMITS,
  validateFeedbackInput,
} from '../lib/orbitValidation';
import { OrbitAvatar } from './OrbitBrand';

const CATEGORY_META: Record<
  BetaFeedbackCategory,
  { label: string; icon: typeof Bug; tone: 'danger' | 'info' | 'accent' }
> = {
  bug: { label: 'Hata Avı', icon: Bug, tone: 'danger' },
  ui: { label: 'Arayüz', icon: Layout, tone: 'info' },
  feature: { label: 'Özellik', icon: Sparkles, tone: 'accent' },
};

export function OrbitThanksHall({ profile }: { profile: UserPublicProfile }) {
  const prefersReducedMotion = useReducedMotion();
  const [contributors, setContributors] = useState<BugContributorItem[]>([]);
  const [holders, setHolders] = useState<BetaBadgeHolder[]>([]);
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

  useEffect(() => {
    const contributorsQuery = query(
      collection(db, 'orbitStats', 'beta', 'contributors'),
      where('lastCategory', 'in', ['bug', 'ui', 'feature'])
    );
    const holdersQuery = query(
      collection(db, 'orbitStats', 'beta', 'holders'),
      where('betaCohort', 'in', ['founding_beta', 'open_beta'])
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

    return () => {
      unsubContributors();
      unsubHolders();
    };
  }, []);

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
        text: 'Katkın kaydedildi! Teşekkürler duvarındaki sıran güncellendi.',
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
    <div className="space-y-5">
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
            className="pointer-events-none absolute -right-12 -top-12 w-48 h-48 opacity-25"
            animate={prefersReducedMotion ? undefined : { rotate: 360 }}
            transition={
              prefersReducedMotion
                ? undefined
                : { duration: 40, repeat: Infinity, ease: 'linear' }
            }
          >
            <circle cx="110" cy="110" r="64" stroke="var(--orb-accent-text)" strokeWidth="1" strokeDasharray="4 6" />
            <circle cx="110" cy="110" r="94" stroke="var(--orb-info-text)" strokeWidth="1" />
            <circle cx="110" cy="16" r="3" fill="var(--orb-warning-text)" />
          </motion.svg>

          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-[var(--orb-warning-text)] text-xs font-bold uppercase tracking-wider">
                <Icon icon={Trophy} size="sm" tone="warning" />
                <span>Orbit Onur Duvarı</span>
              </div>
              <h3 className="text-lg font-bold text-[var(--orb-text-primary)] leading-snug">
                Hata Avcıları &amp; Katkı Sağlayanlar
              </h3>
              <p className="text-xs text-[var(--orb-text-muted)] leading-relaxed max-w-md">
                Orbit&apos;te hata bildiren, arayüz geliştirmesi veya özellik önerisi paylaşan tüm
                üyeler burada kalıcı olarak teşekkür rozetiyle listelenir.
              </p>
            </div>

            <Button
              variant="primary"
              size="md"
              leftIcon={Plus}
              onClick={() => {
                setShowReportForm((v) => !v);
                setSubmitNotice(null);
              }}
            >
              {showReportForm ? 'Formu Kapat' : 'Hata / Öneri Bildir'}
            </Button>
          </div>

          <div className="relative z-10 grid grid-cols-3 gap-2.5 mt-4 pt-4 border-t border-[var(--orb-divider)]">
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
                Senin Katkın
              </p>
              <p className="text-base font-bold text-[var(--orb-success-text)] tabular-nums">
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
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-[var(--orb-text-primary)]">
                  Yeni Hata veya İyileştirme Bildirimi
                </p>
                <span className="text-xs text-[var(--orb-text-muted)]">
                  Adın otomatik listeye eklenir
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'bug', label: 'Hata' },
                    { id: 'ui', label: 'Arayüz' },
                    { id: 'feature', label: 'Özellik' },
                  ] as const
                ).map((cat) => (
                  <Button
                    key={cat.id}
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
                placeholder="Kısa başlık (Örn. Sesli mesaj oynatıcı kaydırma çubuğu)"
              />

              <Textarea
                rows={3}
                maxLength={ORBIT_LIMITS.FEEDBACK_DETAILS_MAX}
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                placeholder="Karşılaştığın durumu veya önerini kısaca açıkla (en az 10 karakter)..."
              />

              <div className="flex items-center justify-end gap-2">
                <Button variant="secondary" size="sm" onClick={() => setShowReportForm(false)}>
                  Vazgeç
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  loading={submitting}
                  leftIcon={Send}
                >
                  {submitting ? 'Kaydediliyor...' : 'Gönder & Listeye Ekle'}
                </Button>
              </div>
            </Card>
          </motion.form>
        )}
      </AnimatePresence>

      <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
        <div className="flex-1">
          <Input
            type="text"
            size="sm"
            leftIcon={Search}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Katkıcı veya bildirim başlığı ara..."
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
              variant={categoryFilter === tab.id ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => setCategoryFilter(tab.id)}
            >
              {tab.label}
            </Button>
          ))}
        </div>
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
              ? 'Yukarıdaki "Hata / Öneri Bildir" butonundan ilk geri bildirimini göndererek Onur Duvarı\'na adını yazdırabilirsin.'
              : 'Farklı bir kategori seçebilir veya arama terimini temizleyebilirsin.'}
          </p>
        </Card>
      ) : (
        <div className="space-y-2.5">
          {filteredContributors.map((contributor, index) => {
            const tier = getContributorTier(contributor.reportCount);
            const catMeta = CATEGORY_META[contributor.lastCategory] || CATEGORY_META.bug;
            const isSelf = contributor.uid === profile.uid;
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
                          <span>{catMeta.label}</span>
                        </span>
                        <span>·</span>
                        <span className="truncate">{contributor.lastReportTitle}</span>
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0 space-y-1">
                    <Badge tone="accent" icon={Sparkles} size="sm">
                      {tier.label}
                    </Badge>
                    <p className="text-xs font-semibold text-[var(--orb-text-muted)] tabular-nums">
                      {contributor.reportCount} bildirim
                    </p>
                  </div>
                </Card>
              </motion.div>
            );
          })}
        </div>
      )}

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
                className="flex items-center gap-2.5"
              >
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
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
