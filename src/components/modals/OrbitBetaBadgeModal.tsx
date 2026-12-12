import React, { useEffect, useRef, useState } from 'react';
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import {
  Award,
  Bug,
  CheckCircle2,
  Lock,
  Sparkles,
  Target,
  Users,
  X,
} from 'lucide-react';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from 'motion/react';
import { Badge, Button, Card, Icon, IconButton, ScrollArea } from '../../design-system';
import { db } from '../../lib/firebase';
import {
  ORBIT_BADGE_DEFINITIONS,
  ORBIT_BADGE_ORDER,
  type OrbitBadgeId,
} from '../../lib/orbitBadges';
import type {
  BetaBadgeHolder,
  BetaCohortStats,
  OrbitBetaCohort,
} from '../../lib/orbitTypes';
import { OrbitAvatar } from '../OrbitBrand';
import { OrbitBadgeEmblem } from '../OrbitBadges';

export function OrbitBetaBadgeModal({
  open,
  cohort,
  holderName,
  initialBadgeId,
  earnedBadgeIds,
  onNavigateToReport,
  onNavigateToQuests,
  onClose,
}: {
  open: boolean;
  cohort: OrbitBetaCohort;
  holderName?: string;
  initialBadgeId?: OrbitBadgeId;
  earnedBadgeIds?: OrbitBadgeId[];
  onNavigateToReport?: () => void;
  onNavigateToQuests?: () => void;
  onClose: () => void;
}) {
  const prefersReducedMotion = useReducedMotion();
  const defaultBadgeId: OrbitBadgeId =
    initialBadgeId || (cohort === 'founding_beta' ? 'founding_beta' : 'open_beta');
  const [selectedBadgeId, setSelectedBadgeId] = useState<OrbitBadgeId>(defaultBadgeId);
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
    if (open) {
      setSelectedBadgeId(
        initialBadgeId || (cohort === 'founding_beta' ? 'founding_beta' : 'open_beta')
      );
    }
  }, [open, cohort, initialBadgeId]);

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

  const badgeDef = ORBIT_BADGE_DEFINITIONS[selectedBadgeId];
  const effectiveEarnedIds = new Set<OrbitBadgeId>(
    earnedBadgeIds && earnedBadgeIds.length > 0
      ? earnedBadgeIds
      : [cohort === 'founding_beta' ? 'founding_beta' : 'open_beta']
  );
  const isEarned = effectiveEarnedIds.has(selectedBadgeId);

  const isBetaBadge =
    selectedBadgeId === 'founding_beta' || selectedBadgeId === 'open_beta';
  const isFounding = selectedBadgeId === 'founding_beta';
  const totalBetaUsers = Math.max(1, stats.totalUsers || holders.length || 1);
  const foundingCount = stats.foundingBetaCount;
  const openCount = stats.openBetaCount;
  const cohortHolderCount = isFounding ? foundingCount : openCount;
  const rarityPct =
    totalBetaUsers > 0 ? Math.min(100, (cohortHolderCount / totalBetaUsers) * 100) : 0;

  const matchingHolders = holders.filter(
    (h) => h.betaCohort === (isFounding ? 'founding_beta' : 'open_beta')
  );

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!cardRef.current || prefersReducedMotion) return;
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
          aria-label="Orbit Rozet Vitrini ve Nadirlik"
          initial={{ scale: 0.94, opacity: 0, y: 18 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.96, opacity: 0, y: 12 }}
          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
          onClick={(e) => e.stopPropagation()}
          className="orbit-panel w-full max-w-2xl rounded-[var(--orb-radius-2xl)] overflow-hidden max-h-[90vh] flex flex-col"
        >
          {/* Header */}
          <div className="px-5 py-4 border-b border-[var(--orb-divider)] flex items-center justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              <Icon icon={Award} size="md" tone="warning" />
              <div className="min-w-0">
                <h2 className="text-base font-bold text-[var(--orb-text-primary)] truncate">
                  Orbit Rozet Vitrini &amp; Nadirlik
                </h2>
                <p className="text-[11px] text-[var(--orb-text-muted)]">
                  {effectiveEarnedIds.size}/{ORBIT_BADGE_ORDER.length} rozet aktif
                  {holderName ? ` · ${holderName}` : ''}
                </p>
              </div>
            </div>
            <IconButton icon={X} label="Kapat" size="sm" onClick={onClose} />
          </div>

          <ScrollArea className="p-5 space-y-5">
            {/* All Orbit Badges Switcher */}
            <div className="space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--orb-text-muted)]">
                Tüm Orbit Rozetleri
              </p>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                {ORBIT_BADGE_ORDER.map((id) => {
                  const def = ORBIT_BADGE_DEFINITIONS[id];
                  const selected = selectedBadgeId === id;
                  const unlocked = effectiveEarnedIds.has(id);
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setSelectedBadgeId(id)}
                      className={`min-h-[68px] p-2 rounded-[var(--orb-radius-lg)] border flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer transition-all relative ${
                        selected
                          ? 'bg-[var(--orb-bg-active)] border-[var(--orb-accent)] shadow-[var(--orb-shadow-2)]'
                          : 'bg-[var(--orb-bg-dock)] border-[var(--orb-border-subtle)] hover:bg-[var(--orb-bg-hover)]'
                      } ${!unlocked && !selected ? 'opacity-70' : ''}`}
                    >
                      <OrbitBadgeEmblem badgeId={id} size="md" animated={selected || unlocked} />
                      <span className="text-[10px] font-semibold text-[var(--orb-text-primary)] leading-tight line-clamp-2">
                        {def.shortTitle}
                      </span>
                      <span
                        className={`absolute top-1.5 right-1.5 w-2 h-2 rounded-full ${
                          unlocked ? 'bg-[var(--orb-success)]' : 'bg-[var(--orb-border-strong)]'
                        }`}
                        title={unlocked ? 'Kazanıldı' : 'Kilitli'}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3D Interactive Holographic Showcase Card */}
            <div style={{ perspective: 900 }}>
              <motion.div
                ref={cardRef}
                onPointerMove={handlePointerMove}
                onPointerLeave={handlePointerLeave}
                style={prefersReducedMotion ? undefined : { rotateX, rotateY }}
                className="relative rounded-[var(--orb-radius-xl)] p-5 sm:p-6 overflow-hidden border border-[var(--orb-border-strong)] bg-gradient-to-br from-[#16192B] via-[#111420] to-[#0B0D14] select-none shadow-[0_22px_50px_-18px_rgba(15,23,42,0.8)]"
              >
                {!prefersReducedMotion && (
                  <motion.div
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-y-10 -left-1/2 w-1/2 rotate-12 opacity-25"
                    style={{
                      background: `linear-gradient(90deg, transparent, ${badgeDef.accentHex}88, transparent)`,
                    }}
                    animate={{ x: ['0%', '340%'] }}
                    transition={{
                      duration: 3.4,
                      repeat: Infinity,
                      repeatDelay: 1.6,
                      ease: 'easeInOut',
                    }}
                  />
                )}

                <motion.svg
                  viewBox="0 0 240 240"
                  fill="none"
                  className="pointer-events-none absolute -right-12 -top-12 w-56 h-56 opacity-25"
                  animate={prefersReducedMotion ? undefined : { rotate: 360 }}
                  transition={{ duration: 48, repeat: Infinity, ease: 'linear' }}
                >
                  <circle
                    cx="120"
                    cy="120"
                    r="64"
                    stroke={badgeDef.accentHex}
                    strokeWidth="1"
                    strokeDasharray="4 6"
                  />
                  <circle cx="120" cy="120" r="96" stroke={badgeDef.secondaryHex} strokeWidth="1" />
                  <circle cx="120" cy="24" r="3.5" fill={badgeDef.secondaryHex} />
                </motion.svg>

                <div className="relative z-10 flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-5">
                  <motion.div
                    animate={prefersReducedMotion ? undefined : { y: [0, -4, 0] }}
                    transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
                    className={`w-20 h-20 rounded-[var(--orb-radius-xl)] flex items-center justify-center shrink-0 border border-white/15 bg-black/30 ${badgeDef.glowClass}`}
                  >
                    <OrbitBadgeEmblem badgeId={selectedBadgeId} size="xl" animated />
                  </motion.div>

                  <div className="min-w-0 space-y-2 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[var(--orb-radius-md)] text-[10px] font-bold uppercase tracking-wider border ${badgeDef.pillClass}`}
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>{badgeDef.rarityLabel}</span>
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--orb-radius-md)] text-[10px] font-bold border ${
                          isEarned
                            ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300'
                            : 'border-slate-500/35 bg-slate-500/15 text-slate-300'
                        }`}
                      >
                        {isEarned ? (
                          <>
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Kazanıldı</span>
                          </>
                        ) : (
                          <>
                            <Lock className="w-3 h-3" />
                            <span>Kilitli</span>
                          </>
                        )}
                      </span>
                    </div>

                    <h3 className="text-xl font-bold text-white leading-tight">
                      {badgeDef.title}
                    </h3>
                    <p className="text-xs text-slate-300 leading-relaxed">{badgeDef.description}</p>
                  </div>
                </div>
              </motion.div>
            </div>

            {/* How to Earn & Quick Action */}
            <Card padding="md" surface="dock" className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--orb-text-muted)]">
                    Nasıl Kazanılır?
                  </p>
                  <p className="text-xs text-[var(--orb-text-primary)] font-medium">
                    {badgeDef.howToEarn}
                  </p>
                </div>

                {(selectedBadgeId === 'bug_hunter_silver' || selectedBadgeId === 'bug_hunter_gold') &&
                  onNavigateToReport && (
                    <Button
                      variant="primary"
                      size="sm"
                      leftIcon={Bug}
                      onClick={() => {
                        onClose();
                        onNavigateToReport();
                      }}
                      className="shrink-0"
                    >
                      Sorun Bildir
                    </Button>
                  )}

                {selectedBadgeId === 'quest_completed' && onNavigateToQuests && (
                  <Button
                    variant="primary"
                    size="sm"
                    leftIcon={Target}
                    onClick={() => {
                      onClose();
                      onNavigateToQuests();
                    }}
                    className="shrink-0"
                  >
                    Görevlere Git
                  </Button>
                )}
              </div>

              <div className="pt-2 border-t border-[var(--orb-divider)] space-y-1.5 text-xs text-[var(--orb-text-primary)]">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--orb-text-muted)]">
                  Rozet Ayrıcalıkları
                </p>
                {badgeDef.perks.map((perk) => (
                  <p key={perk} className="flex items-center gap-2">
                    <Icon icon={CheckCircle2} size="xs" tone="success" className="shrink-0" />
                    <span>{perk}</span>
                  </p>
                ))}
              </div>
            </Card>

            {/* Beta Cohort Live Stats (Shown for Beta cohort badges) */}
            {isBetaBadge && (
              <>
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
                        isFounding ? 'text-[var(--orb-warning-text)]' : 'text-[var(--orb-accent-text)]'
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
                    <Card
                      padding="none"
                      className="divide-y divide-[var(--orb-divider)] overflow-hidden"
                    >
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
                              frame={
                                holder.betaCohort === 'founding_beta' ? 'nova_gold' : 'orbit_pulse'
                              }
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
                          >
                            {holder.betaCohort === 'founding_beta' ? 'Kurucu' : 'Açık Beta'}
                          </Badge>
                        </div>
                      ))}
                    </Card>
                  )}
                </div>
              </>
            )}
          </ScrollArea>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
