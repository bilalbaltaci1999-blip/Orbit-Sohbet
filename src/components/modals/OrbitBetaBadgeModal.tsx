import React, { useEffect, useRef, useState } from 'react';
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import { Award, BadgeCheck, CheckCircle2, Crown, ShieldCheck, Users, X } from 'lucide-react';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useSpring,
  useTransform,
} from 'motion/react';
import { Badge, Card, Icon, IconButton, ScrollArea } from '../../design-system';
import { db } from '../../lib/firebase';
import type {
  BetaBadgeHolder,
  BetaCohortStats,
  OrbitBetaCohort,
} from '../../lib/orbitTypes';
import { OrbitAvatar } from '../OrbitBrand';

export function OrbitBetaBadgeModal({
  open,
  cohort,
  holderName,
  onClose,
}: {
  open: boolean;
  cohort: OrbitBetaCohort;
  holderName?: string;
  onClose: () => void;
}) {
  const [selectedCohort, setSelectedCohort] = useState<OrbitBetaCohort>(cohort);
  const [stats, setStats] = useState<BetaCohortStats>({
    id: 'beta',
    totalUsers: 1,
    foundingBetaCount: cohort === 'founding_beta' ? 1 : 0,
    openBetaCount: cohort === 'open_beta' ? 1 : 0,
  });
  const [holders, setHolders] = useState<BetaBadgeHolder[]>([]);

  const cardRef = useRef<HTMLDivElement | null>(null);
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const rotateX = useSpring(useTransform(mouseY, [-0.5, 0.5], [10, -10]), {
    stiffness: 220,
    damping: 22,
  });
  const rotateY = useSpring(useTransform(mouseX, [-0.5, 0.5], [-12, 12]), {
    stiffness: 220,
    damping: 22,
  });

  useEffect(() => {
    if (open) setSelectedCohort(cohort);
  }, [open, cohort]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const unsubStats = onSnapshot(
      doc(db, 'orbitStats', 'beta'),
      (snap) => {
        if (snap.exists()) {
          setStats(snap.data() as BetaCohortStats);
        }
      },
      (err) => console.error('betaStats listener error:', err)
    );

    const q = query(
      collection(db, 'orbitStats', 'beta', 'holders'),
      where('betaCohort', 'in', ['founding_beta', 'open_beta'])
    );
    const unsubHolders = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as BetaBadgeHolder)
          .sort((a, b) => (b.awardedAt?.toMillis() || 0) - (a.awardedAt?.toMillis() || 0));
        setHolders(list);
      },
      (err) => console.error('betaHolders listener error:', err)
    );

    return () => {
      unsubStats();
      unsubHolders();
    };
  }, [open]);

  if (!open) return null;

  const isFounding = selectedCohort === 'founding_beta';
  const totalBetaUsers = Math.max(1, stats.totalUsers || holders.length || 1);
  const foundingCount = stats.foundingBetaCount;
  const openCount = stats.openBetaCount;
  const cohortHolderCount = isFounding ? foundingCount : openCount;
  const rarityPct =
    totalBetaUsers > 0 ? Math.min(100, (cohortHolderCount / totalBetaUsers) * 100) : 0;

  const rarityTierLabel = isFounding
    ? rarityPct <= 25
      ? 'Efsanevi · Çok Nadir'
      : 'Efsanevi · Kurucu Nesil'
    : rarityPct <= 40
      ? 'Destansı · Erken Erişim'
      : 'Nadir · Beta Öncüsü';

  const matchingHolders = holders.filter((h) => h.betaCohort === selectedCohort);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    mouseX.set(nx);
    mouseY.set(ny);
  };

  const handlePointerLeave = () => {
    mouseX.set(0);
    mouseY.set(0);
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[var(--orb-z-popover)] bg-[var(--orb-backdrop)] backdrop-blur-sm flex items-center justify-center p-4"
        onClick={onClose}
      >
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Beta Rozeti ve Nadirlik"
          initial={{ scale: 0.94, opacity: 0, y: 18 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.96, opacity: 0, y: 12 }}
          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
          onClick={(e) => e.stopPropagation()}
          className="orbit-panel w-full max-w-lg rounded-[var(--orb-radius-2xl)] overflow-hidden max-h-[90vh] flex flex-col"
        >
          {/* Header */}
          <div className="px-5 py-4 border-b border-[var(--orb-divider)] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Icon icon={Award} size="md" tone={isFounding ? 'warning' : 'accent'} />
              <h2 className="text-base font-bold text-[var(--orb-text-primary)]">
                Beta Rozeti &amp; Nadirlik
              </h2>
            </div>
            <IconButton icon={X} label="Kapat" size="sm" onClick={onClose} />
          </div>

          <ScrollArea className="p-5 space-y-5">
            {/* Cohort Switcher */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-[var(--orb-radius-lg)] orbit-surface">
              <button
                type="button"
                onClick={() => setSelectedCohort('founding_beta')}
                className={`min-h-[40px] py-2 px-3 rounded-[var(--orb-radius-md)] text-xs font-semibold transition-all cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                  selectedCohort === 'founding_beta'
                    ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 shadow-[var(--orb-shadow-2)]'
                    : 'text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)]'
                }`}
              >
                <Icon icon={Crown} size="xs" />
                <span>Kurucu Beta</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedCohort('open_beta')}
                className={`min-h-[40px] py-2 px-3 rounded-[var(--orb-radius-md)] text-xs font-semibold transition-all cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                  selectedCohort === 'open_beta'
                    ? 'bg-[var(--orb-accent)] text-[var(--orb-text-on-accent)] shadow-[var(--orb-shadow-2)]'
                    : 'text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)]'
                }`}
              >
                <Icon icon={BadgeCheck} size="xs" />
                <span>Açık Beta</span>
              </button>
            </div>

            {/* 3D Interactive Holographic Badge Showcase Card (Intentional Artwork) */}
            <div style={{ perspective: 900 }}>
              <motion.div
                ref={cardRef}
                onPointerMove={handlePointerMove}
                onPointerLeave={handlePointerLeave}
                style={{ rotateX, rotateY }}
                className={`relative rounded-[var(--orb-radius-xl)] p-6 overflow-hidden border select-none ${
                  isFounding
                    ? 'bg-gradient-to-br from-[#2B1F0A] via-[#1B1726] to-[#111218] border-amber-400/40 shadow-[0_20px_50px_-18px_rgba(245,158,11,0.45)]'
                    : 'bg-gradient-to-br from-[#161B3A] via-[#1B1D2E] to-[#111218] border-indigo-400/40 shadow-[0_20px_50px_-18px_rgba(88,101,242,0.45)]'
                }`}
              >
                <motion.div
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-y-10 -left-1/2 w-1/2 rotate-12 opacity-30"
                  style={{
                    background: isFounding
                      ? 'linear-gradient(90deg, transparent, rgba(251,191,36,0.55), transparent)'
                      : 'linear-gradient(90deg, transparent, rgba(129,140,248,0.55), transparent)',
                  }}
                  animate={{ x: ['0%', '340%'] }}
                  transition={{ duration: 3.4, repeat: Infinity, repeatDelay: 1.6, ease: 'easeInOut' }}
                />

                <motion.svg
                  viewBox="0 0 240 240"
                  fill="none"
                  className="pointer-events-none absolute -right-12 -top-12 w-56 h-56 opacity-35"
                  animate={{ rotate: 360 }}
                  transition={{ duration: 48, repeat: Infinity, ease: 'linear' }}
                >
                  <circle
                    cx="120"
                    cy="120"
                    r="64"
                    stroke={isFounding ? '#FBBF24' : '#818CF8'}
                    strokeWidth="1"
                    strokeDasharray="4 6"
                  />
                  <circle
                    cx="120"
                    cy="120"
                    r="96"
                    stroke={isFounding ? '#F59E0B' : '#38BDF8'}
                    strokeWidth="1"
                  />
                  <circle cx="120" cy="24" r="3.5" fill={isFounding ? '#FDE68A' : '#A5B4FC'} />
                </motion.svg>

                <div className="relative z-10 flex items-center gap-5">
                  <motion.div
                    animate={{ y: [0, -4, 0] }}
                    transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
                    className={`w-20 h-20 rounded-[var(--orb-radius-xl)] flex items-center justify-center shrink-0 border shadow-inner relative ${
                      isFounding
                        ? 'bg-amber-500/15 border-amber-400/50'
                        : 'bg-indigo-500/15 border-indigo-400/50'
                    }`}
                  >
                    <svg viewBox="0 0 48 48" fill="none" className="w-12 h-12">
                      <motion.circle
                        cx="24"
                        cy="24"
                        r="16"
                        stroke={isFounding ? '#F59E0B' : '#5865F2'}
                        strokeWidth="2.6"
                      />
                      <motion.ellipse
                        cx="24"
                        cy="24"
                        rx="21"
                        ry="8"
                        transform="rotate(-24 24 24)"
                        stroke={isFounding ? '#FDE68A' : '#38BDF8'}
                        strokeWidth="2"
                        animate={{ rotate: [-24, -18, -24] }}
                        transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
                      />
                      <circle cx="24" cy="24" r="4.5" fill={isFounding ? '#FBBF24' : '#818CF8'} />
                      <circle cx="37" cy="14" r="2.5" fill={isFounding ? '#FEF08A' : '#38BDF8'} />
                    </svg>
                  </motion.div>

                  <div className="min-w-0 space-y-1.5">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                        isFounding
                          ? 'bg-amber-400/20 text-amber-300 border border-amber-400/35'
                          : 'bg-indigo-500/20 text-indigo-300 border border-indigo-400/35'
                      }`}
                    >
                      {rarityTierLabel}
                    </span>
                    <h3 className="text-xl font-bold text-white leading-tight">
                      {isFounding ? 'Kurucu Beta Rozeti' : 'Açık Beta Rozeti'}
                    </h3>
                    <p className="text-xs text-slate-300">
                      {holderName
                        ? cohort === selectedCohort
                          ? `${holderName} hesabında aktif olarak sergileniyor`
                          : `${holderName} farklı bir beta kohortuna ait`
                        : 'Orbit Beta test sürecine özel kalıcı kimlik nişanı'}
                    </p>
                  </div>
                </div>
              </motion.div>
            </div>

            {/* Live Ownership & Rarity Metrics */}
            <div className="grid grid-cols-3 gap-2.5">
              <Card padding="sm" className="space-y-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--orb-text-muted)]">
                  Rozet Sahibi
                </p>
                <p className="text-lg font-bold text-[var(--orb-text-primary)] tabular-nums">
                  {cohortHolderCount.toLocaleString('tr-TR')} kişi
                </p>
              </Card>
              <Card padding="sm" className="space-y-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--orb-text-muted)]">
                  Nadirlik Oranı
                </p>
                <p
                  className={`text-lg font-bold tabular-nums ${
                    isFounding
                      ? 'text-[var(--orb-warning-text)]'
                      : 'text-[var(--orb-accent-text)]'
                  }`}
                >
                  %{rarityPct.toFixed(1)}
                </p>
              </Card>
              <Card padding="sm" className="space-y-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--orb-text-muted)]">
                  Toplam Beta
                </p>
                <p className="text-lg font-bold text-[var(--orb-text-primary)] tabular-nums">
                  {totalBetaUsers.toLocaleString('tr-TR')} üye
                </p>
              </Card>
            </div>

            {/* Animated Distribution Bar */}
            <Card padding="md" className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--orb-text-primary)]">
                  Canlı Kohort Dağılımı
                </span>
                <span className="text-[var(--orb-text-muted)] tabular-nums">
                  {foundingCount} Kurucu · {openCount} Açık Beta
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-[var(--orb-bg-primary)] overflow-hidden flex">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{
                    width: `${
                      totalBetaUsers > 0 ? Math.max(4, (foundingCount / totalBetaUsers) * 100) : 50
                    }%`,
                  }}
                  transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
                  className="h-full bg-[var(--orb-warning)]"
                />
                <motion.div
                  initial={{ width: 0 }}
                  animate={{
                    width: `${
                      totalBetaUsers > 0 ? Math.max(4, (openCount / totalBetaUsers) * 100) : 50
                    }%`,
                  }}
                  transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
                  className="h-full bg-[var(--orb-accent)]"
                />
              </div>
              <p className="text-[11px] text-[var(--orb-text-muted)] leading-relaxed">
                {isFounding
                  ? 'Kurucu Beta rozeti yalnızca özel davet kodu (ORBIT2026 / KURUCU) ile kayıt olan ilk dalga test üyelerine verilir.'
                  : 'Açık Beta rozeti Orbit beta döneminde topluluğa katılan ve geri bildirim sağlayan öncü üyelere atanır.'}
              </p>
            </Card>

            {/* Verified Perks */}
            <Card padding="md" className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--orb-text-muted)]">
                Rozet Ayrıcalıkları
              </p>
              <div className="space-y-1.5 text-xs text-[var(--orb-text-primary)]">
                {(isFounding
                  ? [
                      'Kalıcı Kurucu Beta profil nişanı & 2.500 başlangıç ORBS',
                      'Nova Altın Hale avatar çerçevesi & kurucu önceliği',
                      'Beta Merkezi geri bildirimlerinde yüksek öncelik',
                    ]
                  : [
                      'Kalıcı Açık Beta profil nişanı & 1.200 başlangıç ORBS',
                      'Yörünge Nabzı avatar çerçevesi erişimi',
                      'Topluluk görevleri ve mağaza erken erişimi',
                    ]
                ).map((perk) => (
                  <p key={perk} className="flex items-center gap-2">
                    <Icon
                      icon={CheckCircle2}
                      size="xs"
                      tone={isFounding ? 'warning' : 'accent'}
                      className="shrink-0"
                    />
                    <span>{perk}</span>
                  </p>
                ))}
              </div>
            </Card>

            {/* Recent Verified Holders */}
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--orb-text-muted)] inline-flex items-center gap-1.5">
                <Icon icon={Users} size="xs" tone="muted" />
                <span>
                  Bu Rozeti Taşıyan Üyeler ({matchingHolders.length || cohortHolderCount})
                </span>
              </p>
              {matchingHolders.length === 0 ? (
                <Card padding="md" className="text-xs text-[var(--orb-text-muted)] text-center">
                  Bu kategoride henüz kayıtlı üye görünmüyor.
                </Card>
              ) : (
                <Card padding="none" className="divide-y divide-[var(--orb-divider)] overflow-hidden">
                  {matchingHolders.slice(0, 6).map((holder) => (
                    <div
                      key={holder.uid}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <OrbitAvatar
                          avatarId={holder.avatarId}
                          displayName={holder.displayName}
                          size="sm"
                          frame={holder.betaCohort === 'founding_beta' ? 'nova_gold' : 'orbit_pulse'}
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[var(--orb-text-primary)] truncate">
                            {holder.displayName}
                          </p>
                          <p className="text-[11px] font-mono text-[var(--orb-text-muted)] truncate">
                            @{holder.username}
                          </p>
                        </div>
                      </div>
                      <Badge
                        tone={holder.betaCohort === 'founding_beta' ? 'warning' : 'accent'}
                        icon={ShieldCheck}
                      >
                        {holder.betaCohort === 'founding_beta' ? 'Kurucu' : 'Açık Beta'}
                      </Badge>
                    </div>
                  ))}
                </Card>
              )}
            </div>
          </ScrollArea>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
