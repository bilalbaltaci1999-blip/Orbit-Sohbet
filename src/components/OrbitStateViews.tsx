import type { ReactNode } from 'react';
import {
  ArrowLeft,
  Bell,
  BellOff,
  Compass,
  Home,
  Moon,
  Plus,
  RefreshCw,
  Search,
  Trophy,
  Wrench,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Badge, Button, Card, Icon, IconButton, Modal } from '../design-system';
import { OrbitFoxMascot, type OrbitFoxPose, type OrbitFoxSize } from './OrbitFoxMascot';
import { OrbitWordmark } from './OrbitBrand';

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

export function OrbitEmptyState({
  pose = 'curious',
  size = 'xl',
  title,
  description,
  action,
  secondaryAction,
  compact = false,
  className = '',
}: {
  pose?: OrbitFoxPose;
  size?: OrbitFoxSize;
  title: string;
  description?: string;
  action?: ReactNode;
  secondaryAction?: ReactNode;
  compact?: boolean;
  className?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: EASE_OUT }}
      className={`text-center mx-auto flex flex-col items-center ${
        compact ? 'py-7 px-4 max-w-xs space-y-2.5' : 'py-14 px-5 max-w-md space-y-3.5'
      } ${className}`}
    >
      <div className="relative flex items-center justify-center">
        <span
          aria-hidden="true"
          className="absolute inset-0 rounded-full bg-[var(--orb-accent-soft)] blur-xl opacity-55"
        />
        <OrbitFoxMascot pose={pose} size={compact ? 'lg' : size} className="relative z-10" />
      </div>

      <div className="space-y-1.5">
        <h3
          className={`font-bold text-[var(--orb-text-primary)] ${
            compact ? 'text-sm' : 'text-lg'
          }`}
        >
          {title}
        </h3>
        {description && (
          <p className="text-xs text-[var(--orb-text-muted)] leading-relaxed">{description}</p>
        )}
      </div>

      {(action || secondaryAction) && (
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          {action}
          {secondaryAction}
        </div>
      )}
    </motion.div>
  );
}

export function OrbitSearchEmptyState({
  query,
  onClear,
  compact = false,
}: {
  query?: string;
  onClear?: () => void;
  compact?: boolean;
}) {
  return (
    <OrbitEmptyState
      pose="curious"
      compact={compact}
      title="Hiçbir şey bulamadım."
      description={
        query?.trim()
          ? `"${query.trim()}" aramasıyla eşleşen bir kayıt yok. Farklı bir kelime deneyebilirsin.`
          : 'Aradığın kriterle eşleşen bir sonuç bulunamadı.'
      }
      action={
        onClear ? (
          <Button variant="secondary" size="sm" leftIcon={Search} onClick={onClear}>
            Aramayı Temizle
          </Button>
        ) : undefined
      }
    />
  );
}

export function OrbitFirstWelcomeModal({
  open,
  displayName,
  onCreateCommunity,
  onJoinCommunity,
  onDismiss,
}: {
  open: boolean;
  displayName: string;
  onCreateCommunity: () => void;
  onJoinCommunity: () => void;
  onDismiss: () => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onDismiss}
      size="md"
    >
      <div className="text-center space-y-5 py-2">
        <div className="flex justify-center">
          <div className="relative p-3 rounded-full bg-[var(--orb-accent-soft)] border border-[var(--orb-border-subtle)]">
            <OrbitFoxMascot pose="happy" size="xl" />
          </div>
        </div>

        <div className="space-y-2 max-w-sm mx-auto">
          <Badge tone="accent" size="sm">
            Orbit Başlangıç Rehberi
          </Badge>
          <h2 className="text-xl font-bold text-[var(--orb-text-primary)] tracking-tight">
            Hoş geldin! İlk topluluğunu kuralım.
          </h2>
          <p className="text-xs sm:text-sm text-[var(--orb-text-muted)] leading-relaxed">
            Merhaba <span className="font-semibold text-[var(--orb-text-primary)]">{displayName}</span>,
            kendi sunucunu kurarak arkadaşlarını toplayabilir ya da davet koduyla mevcut bir
            topluluğa katılabilirsin.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
          <Button
            variant="primary"
            size="lg"
            leftIcon={Plus}
            onClick={onCreateCommunity}
            fullWidth
          >
            Topluluk Oluştur
          </Button>
          <Button
            variant="secondary"
            size="lg"
            leftIcon={Compass}
            onClick={onJoinCommunity}
            fullWidth
          >
            Topluluğa Katıl
          </Button>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          className="text-xs font-medium text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] transition-colors cursor-pointer"
        >
          Şimdilik Orbit Resmi sunucusuna göz at
        </button>
      </div>
    </Modal>
  );
}

export function OrbitNotificationPromptCard({
  onAllow,
  onDismiss,
  busy = false,
}: {
  onAllow: () => void;
  onDismiss: () => void;
  busy?: boolean;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 8 }}
      transition={{ duration: 0.22, ease: EASE_OUT }}
    >
      <Card
        surface="elevated"
        elevation={3}
        padding="sm"
        className="border-[var(--orb-accent)]/45 bg-[var(--orb-bg-elevated)] shadow-[var(--orb-shadow-3)]"
      >
        <div className="flex items-start gap-3">
          <OrbitFoxMascot pose="curious" size="sm" className="mt-0.5" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="space-y-0.5">
              <p className="text-xs font-bold text-[var(--orb-text-primary)]">
                Mesaj gelince haber vereyim mi?
              </p>
              <p className="text-[11px] text-[var(--orb-text-muted)] leading-relaxed">
                Önemli bahsetmeler ve doğrudan mesajlar geldiğinde masaüstü veya mobil tarayıcı
                bildirimi al.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="primary"
                size="sm"
                leftIcon={Bell}
                loading={busy}
                onClick={onAllow}
              >
                İzin Ver
              </Button>
              <Button variant="ghost" size="sm" leftIcon={BellOff} onClick={onDismiss}>
                Şimdi Değil
              </Button>
            </div>
          </div>
        </div>
      </Card>
    </motion.div>
  );
}

export function OrbitDndBanner({ onDisableDnd }: { onDisableDnd: () => void }) {
  return (
    <div
      role="status"
      className="px-3 sm:px-4 py-1.5 bg-[var(--orb-danger-soft)] border-b border-[var(--orb-border-subtle)] flex items-center justify-between gap-3 shrink-0"
    >
      <div className="flex items-center gap-2 min-w-0">
        <OrbitFoxMascot pose="sleep" size="xs" />
        <Icon icon={Moon} size="xs" tone="danger" className="shrink-0" />
        <span className="text-xs font-medium text-[var(--orb-text-primary)] truncate">
          Rahatsız Etmeyin modu açık — bildirimler sessize alındı.
        </span>
      </div>
      <Button variant="secondary" size="sm" onClick={onDisableDnd} className="shrink-0">
        Modu Kapat
      </Button>
    </div>
  );
}

export function OrbitCelebrationOverlay({
  celebration,
  onClose,
}: {
  celebration: { title: string; subtitle: string } | null;
  onClose: () => void;
}) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <AnimatePresence>
      {celebration && (
        <motion.div
          key="orbit-celebration"
          initial={{ opacity: 0, y: 18, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.96 }}
          transition={{ duration: 0.24, ease: EASE_OUT }}
          onClick={onClose}
          role="status"
          aria-live="polite"
          className="fixed bottom-20 lg:bottom-8 right-4 sm:right-6 z-[var(--orb-z-toast)] max-w-xs w-[calc(100%-2rem)] cursor-pointer"
        >
          <Card
            surface="elevated"
            elevation={4}
            padding="md"
            className="border-[var(--orb-accent)]/60 overflow-hidden relative"
          >
            {!shouldReduceMotion && (
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
                {[
                  { left: '12%', delay: 0, color: '#FACC15' },
                  { left: '34%', delay: 0.12, color: '#38BDF8' },
                  { left: '58%', delay: 0.06, color: '#F472B6' },
                  { left: '82%', delay: 0.18, color: '#34D399' },
                ].map((dot, idx) => (
                  <motion.span
                    key={idx}
                    initial={{ y: -8, opacity: 0 }}
                    animate={{ y: [0, 38, 62], opacity: [0, 1, 0] }}
                    transition={{ duration: 1.5, delay: dot.delay, ease: 'easeOut' }}
                    style={{ left: dot.left, backgroundColor: dot.color }}
                    className="absolute top-1 w-2 h-2 rounded-full"
                  />
                ))}
              </div>
            )}

            <div className="flex items-center gap-3 relative z-10">
              <OrbitFoxMascot pose="celebrate" size="md" />
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--orb-accent-text)]">
                  <Icon icon={Trophy} size="xs" tone="accent" />
                  <span>Başarım Açıldı</span>
                </div>
                <p className="text-sm font-bold text-[var(--orb-text-primary)] leading-snug">
                  {celebration.title}
                </p>
                <p className="text-xs text-[var(--orb-text-muted)] leading-relaxed">
                  {celebration.subtitle}
                </p>
              </div>
            </div>
          </Card>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function OrbitNotFoundPage({
  onGoHome,
  onGoBack,
}: {
  onGoHome: () => void;
  onGoBack: () => void;
}) {
  return (
    <div className="min-h-screen orbit-bg flex flex-col justify-between p-6 sm:p-10 relative overflow-hidden">
      <header className="max-w-5xl w-full mx-auto flex items-center justify-between">
        <OrbitWordmark />
        <Button variant="secondary" size="sm" leftIcon={Home} onClick={onGoHome}>
          Ana Sayfa
        </Button>
      </header>

      <main className="max-w-md w-full mx-auto my-auto text-center space-y-5">
        <div className="flex justify-center">
          <OrbitFoxMascot pose="orbit" size="2xl" label="Yörüngede kaybolmuş Orbit tilkisi" />
        </div>
        <div className="space-y-2">
          <Badge tone="accent" size="sm">
            404 · Sayfa Bulunamadı
          </Badge>
          <h1 className="text-2xl sm:text-3xl font-bold text-[var(--orb-text-primary)] tracking-tight">
            Bu yörüngede bir şey yok.
          </h1>
          <p className="text-xs sm:text-sm text-[var(--orb-text-muted)] leading-relaxed">
            Aradığın sayfa taşınmış ya da hiç var olmamış olabilir. Güvenli yörüngeye hemen
            dönebilirsin.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <Button variant="primary" size="lg" leftIcon={Home} onClick={onGoHome}>
            Ana Sayfaya Dön
          </Button>
          <Button variant="secondary" size="lg" leftIcon={ArrowLeft} onClick={onGoBack}>
            Geri Dön
          </Button>
        </div>
      </main>

      <div className="h-6" aria-hidden="true" />
    </div>
  );
}

export function OrbitMaintenanceScreen({
  message,
  onRetry,
  onOwnerLogin,
  signedInEmail,
  onLogout,
}: {
  message?: string;
  onRetry?: () => void;
  onOwnerLogin?: () => void;
  signedInEmail?: string | null;
  onLogout?: () => void;
}) {
  return (
    <div className="min-h-screen orbit-bg flex flex-col justify-between p-6 sm:p-10 relative overflow-hidden">
      <header className="max-w-5xl w-full mx-auto flex items-center justify-between gap-3">
        <OrbitWordmark />
        <div className="flex items-center gap-2">
          <Badge tone="warning" size="sm">
            Planlı Bakım
          </Badge>
          {signedInEmail && onLogout && (
            <Button variant="secondary" size="sm" onClick={onLogout}>
              Çıkış Yap
            </Button>
          )}
        </div>
      </header>

      <main className="max-w-md w-full mx-auto my-auto text-center space-y-5">
        <div className="flex justify-center">
          <OrbitFoxMascot pose="maintenance" size="2xl" label="Bakım çalışması yapan Orbit tilkisi" />
        </div>
        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--orb-warning-text)]">
            <Icon icon={Wrench} size="xs" tone="warning" />
            <span>Sistem Güncelleniyor</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[var(--orb-text-primary)] tracking-tight">
            Birazdan döneceğim.
          </h1>
          <p className="text-xs sm:text-sm text-[var(--orb-text-muted)] leading-relaxed">
            {message?.trim() ||
              'Orbit şu anda kısa süreli bir güncelleme ve bakım çalışmasından geçiyor. Verilerin güvende; birazdan tekrar kontrol edebilirsin.'}
          </p>
          {signedInEmail && (
            <p className="text-[11px] text-[var(--orb-text-subtle)] pt-1">
              Oturum açık: <span className="font-mono">{signedInEmail}</span> — bakım sırasında yalnızca yetkili yöneticiler erişebilir.
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          {onRetry && (
            <Button variant="primary" size="lg" leftIcon={RefreshCw} onClick={onRetry}>
              Tekrar Dene
            </Button>
          )}
          {onOwnerLogin && !signedInEmail && (
            <Button variant="secondary" size="lg" onClick={onOwnerLogin}>
              Yetkili Girişi
            </Button>
          )}
        </div>
      </main>

      <div className="h-6" aria-hidden="true" />
    </div>
  );
}

export function OrbitIconAction({
  icon,
  label,
  onClick,
}: {
  icon: typeof Bell;
  label: string;
  onClick: () => void;
}) {
  return <IconButton icon={icon} label={label} size="sm" onClick={onClick} />;
}
