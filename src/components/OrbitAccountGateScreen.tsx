import { useEffect, useState } from 'react';
import {
  Ban,
  Clock,
  LogOut,
  RefreshCw,
  Send,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { Badge, Button, Card, Icon, Textarea, useToast } from '../design-system';
import { OrbitWordmark } from './OrbitBrand';
import { fetchMyAppeals, submitSanctionAppeal } from '../lib/orbitAdminService';
import {
  formatAdminTimestamp,
  formatRemainingDuration,
  type SanctionAppealRecord,
  type UserAccountStatusRecord,
} from '../lib/orbitAdminTypes';

export function OrbitAccountGateScreen({
  uid,
  email,
  username,
  displayName,
  accountStatus,
  isAccountDeleted,
  allowAppeals,
  onRefreshStatus,
  onLogout,
}: {
  uid: string;
  email: string;
  username: string;
  displayName: string;
  accountStatus: UserAccountStatusRecord | null;
  isAccountDeleted: boolean;
  allowAppeals: boolean;
  onRefreshStatus: () => Promise<void>;
  onLogout: () => Promise<void>;
}) {
  const { toast } = useToast();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [appealText, setAppealText] = useState('');
  const [submittingAppeal, setSubmittingAppeal] = useState(false);
  const [appeals, setAppeals] = useState<SanctionAppealRecord[]>([]);
  const [checking, setChecking] = useState(false);

  const gateMode: 'deleted' | 'banned' | 'suspended' =
    isAccountDeleted ||
    accountStatus?.status === 'deleted' ||
    accountStatus?.status === 'deleting'
      ? 'deleted'
      : accountStatus?.status === 'banned'
        ? 'banned'
        : 'suspended';

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (gateMode === 'deleted' || !uid) return;
    let cancelled = false;
    void fetchMyAppeals(uid).then((list) => {
      if (!cancelled) setAppeals(list);
    });
    return () => {
      cancelled = true;
    };
  }, [uid, gateMode]);

  const handleSubmitAppeal = async () => {
    if (gateMode === 'deleted' || submittingAppeal) return;
    setSubmittingAppeal(true);
    try {
      await submitSanctionAppeal({
        uid,
        username: username || email.split('@')[0] || 'kullanici',
        displayName: displayName || username || email || 'ORBIT Kullanıcısı',
        sanctionId: accountStatus?.activeSanctionId || undefined,
        accountStatus: gateMode,
        message: appealText,
      });
      setAppealText('');
      toast({
        tone: 'success',
        title: 'İtirazınız iletildi',
        description: 'Yönetim ekibi itirazınızı incelemeye aldığında durumunuz güncellenecektir.',
      });
      const updated = await fetchMyAppeals(uid);
      setAppeals(updated);
    } catch (err) {
      toast({
        tone: 'danger',
        title: 'İtiraz gönderilemedi',
        description: err instanceof Error ? err.message : 'Lütfen daha sonra tekrar deneyin.',
      });
    } finally {
      setSubmittingAppeal(false);
    }
  };

  const handleRefresh = async () => {
    setChecking(true);
    try {
      await onRefreshStatus();
    } finally {
      setChecking(false);
    }
  };

  const hasOpenAppeal = appeals.some((a) => a.status === 'pending' || a.status === 'reviewing');

  return (
    <div className="min-h-screen orbit-bg flex flex-col justify-between p-5 sm:p-8">
      <header className="max-w-3xl w-full mx-auto flex items-center justify-between gap-3">
        <OrbitWordmark />
        <Button variant="secondary" size="sm" leftIcon={LogOut} onClick={() => void onLogout()}>
          Oturumu Kapat
        </Button>
      </header>

      <main className="max-w-xl w-full mx-auto my-8">
        <Card
          surface="surface"
          elevation={3}
          padding="lg"
          className="space-y-5 border-[var(--orb-border-strong)]"
        >
          <div className="flex items-start gap-3.5">
            <div
              className={`w-12 h-12 rounded-[var(--orb-radius-lg)] flex items-center justify-center shrink-0 ${
                gateMode === 'suspended'
                  ? 'bg-[var(--orb-warning-soft)] text-[var(--orb-warning-text)]'
                  : 'bg-[var(--orb-danger-soft)] text-[var(--orb-danger-text)]'
              }`}
            >
              <Icon
                icon={gateMode === 'deleted' ? Trash2 : gateMode === 'banned' ? Ban : Clock}
                size="lg"
                tone={gateMode === 'suspended' ? 'warning' : 'danger'}
              />
            </div>
            <div className="space-y-1 min-w-0">
              <Badge tone={gateMode === 'suspended' ? 'warning' : 'danger'} size="sm">
                {gateMode === 'deleted'
                  ? 'Hesap Silindi'
                  : gateMode === 'banned'
                    ? 'Platform Yasağı'
                    : 'Geçici Askıya Alma'}
              </Badge>
              <h1 className="text-xl font-bold text-[var(--orb-text-primary)] tracking-tight">
                {gateMode === 'deleted'
                  ? 'Bu hesap kalıcı olarak silindi.'
                  : gateMode === 'banned'
                    ? 'Platform erişiminiz yasaklandı.'
                    : 'Hesabınız geçici olarak askıya alındı.'}
              </h1>
              <p className="text-xs text-[var(--orb-text-muted)]">
                Oturum: <span className="font-mono text-[var(--orb-text-primary)]">{email || uid}</span>
              </p>
            </div>
          </div>

          <div className="rounded-[var(--orb-radius-lg)] border border-[var(--orb-border-subtle)] bg-[var(--orb-bg-dock)] p-4 space-y-2 text-xs">
            {gateMode === 'deleted' ? (
              <p className="text-[var(--orb-text-muted)] leading-relaxed">
                Bu ORBIT hesabı kalıcı silme işleminden geçmiştir. Profil ve kişisel verileriniz
                kaldırılmış olup bu oturumdan uygulamaya erişilemez.
              </p>
            ) : (
              <>
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[var(--orb-text-muted)]">Gerekçe:</span>
                  <span className="font-medium text-[var(--orb-text-primary)] text-right">
                    {accountStatus?.reason?.trim() || 'Topluluk ve güvenlik kuralları ihlali.'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--orb-text-muted)]">Bitiş / Kalan Süre:</span>
                  <span className="font-semibold text-[var(--orb-text-primary)] tabular-nums">
                    {accountStatus?.expiresAtMs
                      ? `${formatRemainingDuration(accountStatus.expiresAtMs, nowMs)} (${formatAdminTimestamp(
                          accountStatus.expiresAtMs
                        )})`
                      : 'Kalıcı / Süresiz'}
                  </span>
                </div>
                {accountStatus?.updatedByLabel && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[var(--orb-text-muted)]">İşlem Yetkilisi:</span>
                    <span className="text-[var(--orb-text-primary)] truncate">
                      {accountStatus.updatedByLabel}
                    </span>
                  </div>
                )}
              </>
            )}
          </div>

          {gateMode !== 'deleted' && allowAppeals && (
            <div className="space-y-3 pt-1 border-t border-[var(--orb-divider)]">
              <div className="flex items-center gap-2">
                <Icon icon={ShieldAlert} size="sm" tone="accent" />
                <h2 className="text-sm font-bold text-[var(--orb-text-primary)]">
                  Karara İtiraz Et
                </h2>
              </div>

              {hasOpenAppeal ? (
                <div className="rounded-[var(--orb-radius-md)] border border-[var(--orb-border-subtle)] bg-[var(--orb-accent-soft)] p-3 text-xs text-[var(--orb-text-primary)]">
                  Açık bir itiraz kaydınız inceleme sırasındadır. Sonuçlandığında durumunuz otomatik
                  olarak güncellenecektir.
                </div>
              ) : (
                <div className="space-y-2.5">
                  <Textarea
                    rows={3}
                    maxLength={800}
                    value={appealText}
                    onChange={(e) => setAppealText(e.target.value)}
                    placeholder="Durumu açıklayan itiraz mesajınızı yazın (en az 10 karakter)..."
                  />
                  <div className="flex justify-end">
                    <Button
                      variant="primary"
                      size="sm"
                      leftIcon={Send}
                      loading={submittingAppeal}
                      disabled={submittingAppeal || appealText.trim().length < 10}
                      onClick={() => void handleSubmitAppeal()}
                    >
                      İtiraz Gönder
                    </Button>
                  </div>
                </div>
              )}

              {appeals.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold text-[var(--orb-text-muted)] uppercase tracking-wider">
                    Önceki İtirazlarınız
                  </p>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto">
                    {appeals.map((apl) => (
                      <div
                        key={apl.id}
                        className="rounded-[var(--orb-radius-md)] border border-[var(--orb-border-subtle)] bg-[var(--orb-bg-dock)] p-2.5 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <Badge
                            size="sm"
                            tone={
                              apl.status === 'approved'
                                ? 'success'
                                : apl.status === 'rejected'
                                  ? 'danger'
                                  : 'warning'
                            }
                          >
                            {apl.status === 'approved'
                              ? 'Onaylandı'
                              : apl.status === 'rejected'
                                ? 'Reddedildi'
                                : apl.status === 'reviewing'
                                  ? 'İnceleniyor'
                                  : 'Beklemede'}
                          </Badge>
                          <span className="text-[11px] text-[var(--orb-text-muted)]">
                            {formatAdminTimestamp(apl.createdAtMs)}
                          </span>
                        </div>
                        <p className="text-[var(--orb-text-primary)] line-clamp-2">{apl.message}</p>
                        {apl.moderatorNote && (
                          <p className="text-[11px] text-[var(--orb-text-muted)]">
                            Moderatör Notu: {apl.moderatorNote}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--orb-divider)]">
            <Button
              variant="secondary"
              size="md"
              leftIcon={RefreshCw}
              loading={checking}
              onClick={() => void handleRefresh()}
            >
              Durumu Kontrol Et
            </Button>
            <Button
              variant="danger"
              size="md"
              leftIcon={LogOut}
              onClick={() => void onLogout()}
            >
              Oturumu Kapat
            </Button>
          </div>
        </Card>
      </main>

      <div className="h-6" aria-hidden="true" />
    </div>
  );
}
