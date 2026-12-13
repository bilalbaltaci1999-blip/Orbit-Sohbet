import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Ban,
  Clock,
  FileWarning,
  RefreshCw,
  Server,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { Badge, Button, Card, Icon, Skeleton } from '../../design-system';
import { fetchAdminOverview } from '../../lib/orbitAdminService';
import {
  formatAdminTimestamp,
  type AdminAuditLogRecord,
  type AdminOverviewStats,
  type AdminSessionState,
  type PlatformSystemSettings,
  type SecurityEventRecord,
} from '../../lib/orbitAdminTypes';

const AUDIT_ACTION_LABELS: Record<string, string> = {
  warn_user: 'Uyarı verildi',
  suspend_user: 'Geçici askıya alındı',
  ban_user: 'Platform yasağı uygulandı',
  unban_user: 'Yasak kaldırıldı',
  revoke_sanction: 'Yaptırım geri alındı',
  server_kick: 'Sunucudan çıkarıldı',
  transfer_server_owner: 'Sunucu sahipliği devredildi',
  resolve_report: 'Şikâyet güncellendi',
  resolve_appeal: 'İtiraz karara bağlandı',
  assign_moderator: 'Moderatör atandı',
  update_moderator_permissions: 'Moderatör yetkisi güncellendi',
  revoke_moderator: 'Moderatör yetkisi kaldırıldı',
  update_system_settings: 'Sistem ayarları kaydedildi',
  permanent_delete_user: 'Kalıcı hesap silme',
  export_admin_data: 'Veri dışa aktarıldı',
  unauthorized_access_attempt: 'Yetkisiz erişim denemesi',
};

export function AdminOverviewTab({
  session,
  refreshNonce,
  onNavigateTab,
}: {
  session: AdminSessionState;
  refreshNonce: number;
  onNavigateTab: (tab: 'users' | 'moderation' | 'servers' | 'audit' | 'settings' | 'security') => void;
}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState<AdminOverviewStats | null>(null);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLogRecord[]>([]);
  const [securityEvents, setSecurityEvents] = useState<SecurityEventRecord[]>([]);
  const [systemSettings, setSystemSettings] = useState<PlatformSystemSettings | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminOverview();
      setStats(res.stats);
      setAuditLogs(res.recentAuditLogs);
      setSecurityEvents(res.recentSecurityEvents);
      setSystemSettings(res.systemSettings);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Genel bakış verileri alınamadı.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData, refreshNonce]);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {Array.from({ length: 8 }).map((_, i) => (
            <Card key={i} surface="surface" padding="md">
              <Skeleton variant="text" lines={2} />
            </Card>
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card surface="surface" padding="md">
            <Skeleton variant="rect" height={180} />
          </Card>
          <Card surface="surface" padding="md">
            <Skeleton variant="rect" height={180} />
          </Card>
        </div>
      </div>
    );
  }

  if (error || !stats) {
    return (
      <Card surface="surface" padding="lg" className="border-[var(--orb-danger)]/40">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Icon icon={AlertTriangle} size="lg" tone="danger" />
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-[var(--orb-text-primary)]">
                Platform istatistikleri alınamadı
              </h3>
              <p className="text-xs text-[var(--orb-text-muted)]">
                {error || 'Firestore yönetim sorgusu şu anda erişilebilir değil. Gerçek veri olmadan örnek sayı gösterilmez.'}
              </p>
            </div>
          </div>
          <Button variant="secondary" size="sm" leftIcon={RefreshCw} onClick={() => void loadData()}>
            Yeniden Dene
          </Button>
        </div>
      </Card>
    );
  }

  const statCards: Array<{
    label: string;
    value: number;
    icon: typeof Users;
    tone: 'neutral' | 'success' | 'accent' | 'warning' | 'danger' | 'info';
    sub?: string;
    targetTab?: 'users' | 'moderation' | 'servers';
  }> = [
    {
      label: 'Toplam Kullanıcı',
      value: stats.totalUsers,
      icon: Users,
      tone: 'accent',
      sub: 'Kayıtlı profiller',
      targetTab: 'users',
    },
    {
      label: 'Aktif Hesaplar',
      value: stats.activeUsers,
      icon: Activity,
      tone: 'success',
      sub: 'Yaptırımsız hesap',
      targetTab: 'users',
    },
    {
      label: 'Yeni Kayıt (7 Gün)',
      value: stats.newRegistrations7d,
      icon: UserPlus,
      tone: 'info',
      sub: 'Son 7 günlük katılım',
      targetTab: 'users',
    },
    {
      label: 'Askıya Alınmış',
      value: stats.suspendedUsers,
      icon: Clock,
      tone: 'warning',
      sub: 'Geçici kısıtlı',
      targetTab: 'users',
    },
    {
      label: 'Yasaklanmış Hesap',
      value: stats.bannedUsers,
      icon: Ban,
      tone: 'danger',
      sub: 'Platform yasağı aktif',
      targetTab: 'users',
    },
    {
      label: 'Açık Şikâyetler',
      value: stats.openReports,
      icon: FileWarning,
      tone: stats.openReports > 0 ? 'warning' : 'neutral',
      sub: `${stats.pendingAppeals} bekleyen itiraz`,
      targetTab: 'moderation',
    },
    {
      label: 'Toplam Sunucu',
      value: stats.totalServers,
      icon: Server,
      tone: 'accent',
      sub: 'Aktif ORBIT sunucusu',
      targetTab: 'servers',
    },
    {
      label: 'Yetkili Moderatör',
      value: stats.activeModerators,
      icon: ShieldCheck,
      tone: 'info',
      sub: `${stats.deletingOrDeletedUsers} silme / silinen kayıt`,
    },
  ];

  return (
    <div className="space-y-5">
      {/* System Status Banner */}
      <Card surface="surface" padding="md" className="border-[var(--orb-border-subtle)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-[var(--orb-radius-lg)] bg-[var(--orb-bg-elevated)] border border-[var(--orb-border-subtle)] flex items-center justify-center shrink-0">
              <Icon
                icon={systemSettings?.maintenanceMode ? AlertTriangle : ShieldCheck}
                size="md"
                tone={systemSettings?.maintenanceMode ? 'warning' : 'success'}
              />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold text-[var(--orb-text-primary)]">
                  Sistem Durumu
                </h2>
                <Badge tone={systemSettings?.maintenanceMode ? 'warning' : 'success'}>
                  {systemSettings?.maintenanceMode ? 'Bakım Modu Açık' : 'Çalışıyor'}
                </Badge>
                {systemSettings?.registrationsPaused && (
                  <Badge tone="danger">Yeni Kayıtlar Duraklatıldı</Badge>
                )}
                <Badge tone={session.capabilities.adminFirestoreAvailable ? 'info' : 'neutral'}>
                  {session.capabilities.adminFirestoreAvailable
                    ? 'Tam Sunucu Admin SDK'
                    : 'Hibrit Güvenlik Kuralları Modu'}
                </Badge>
              </div>
              <p className="text-xs text-[var(--orb-text-muted)] mt-0.5 truncate">
                Son hesaplama: {formatAdminTimestamp(stats.computedAtMs)} — Kaynak:{' '}
                {stats.source === 'server_admin_sdk' ? 'Sunucu Firestore Admin' : 'Firestore Doğrulamalı İstemci'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" leftIcon={RefreshCw} onClick={() => void loadData()}>
              Yenile
            </Button>
          </div>
        </div>
      </Card>

      {/* Metrics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {statCards.map((item) => (
          <Card
            key={item.label}
            surface="surface"
            padding="md"
            className="flex flex-col justify-between gap-3 hover:border-[var(--orb-border-strong)] transition-colors"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--orb-text-muted)]">{item.label}</span>
              <Badge tone={item.tone} icon={item.icon} size="sm">
                Canlı
              </Badge>
            </div>
            <div className="flex items-end justify-between gap-2">
              <div>
                <p className="text-2xl font-extrabold font-display tabular-nums text-[var(--orb-text-primary)]">
                  {item.value.toLocaleString('tr-TR')}
                </p>
                {item.sub && (
                  <p className="text-[11px] text-[var(--orb-text-subtle)] mt-0.5">{item.sub}</p>
                )}
              </div>
              {item.targetTab && (
                <button
                  type="button"
                  onClick={() => onNavigateTab(item.targetTab!)}
                  className="text-xs font-semibold text-[var(--orb-accent-text)] hover:underline cursor-pointer"
                >
                  İncele →
                </button>
              )}
            </div>
          </Card>
        ))}
      </div>

      {/* Recent Audit Logs & Security Events */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card surface="surface" padding="md" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[var(--orb-text-primary)]">Son Yönetim İşlemleri</h3>
            <button
              type="button"
              onClick={() => onNavigateTab('audit')}
              className="text-xs font-semibold text-[var(--orb-accent-text)] hover:underline cursor-pointer"
            >
              Tümünü Gör
            </button>
          </div>

          {auditLogs.length === 0 ? (
            <p className="text-xs text-[var(--orb-text-muted)] py-6 text-center">
              Henüz kaydedilmiş bir yönetim işlemi bulunmuyor.
            </p>
          ) : (
            <div className="divide-y divide-[var(--orb-divider)]">
              {auditLogs.slice(0, 6).map((log) => (
                <div key={log.id} className="py-2.5 flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-semibold text-[var(--orb-text-primary)]">
                        {AUDIT_ACTION_LABELS[log.action] || log.action}
                      </span>
                      <Badge tone={log.actorRole === 'owner' ? 'accent' : 'neutral'} size="sm">
                        {log.actorRole === 'owner' ? 'Sahip' : 'Moderatör'}
                      </Badge>
                    </div>
                    <p className="text-xs text-[var(--orb-text-muted)] truncate">
                      Hedef: {log.targetLabel || log.targetId} — İşleyen: {log.actorLabel}
                    </p>
                  </div>
                  <span className="text-[11px] text-[var(--orb-text-subtle)] whitespace-nowrap tabular-nums">
                    {formatAdminTimestamp(log.createdAtMs)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card surface="surface" padding="md" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Icon icon={ShieldAlert} size="sm" tone="warning" />
              <h3 className="text-sm font-bold text-[var(--orb-text-primary)]">Son Güvenlik Olayları</h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('security')}
              className="text-xs font-semibold text-[var(--orb-accent-text)] hover:underline cursor-pointer"
            >
              Kontrol Merkezi
            </button>
          </div>

          {securityEvents.length === 0 ? (
            <p className="text-xs text-[var(--orb-text-muted)] py-6 text-center">
              Henüz güvenlik olayı kaydedilmemiş.
            </p>
          ) : (
            <div className="divide-y divide-[var(--orb-divider)]">
              {securityEvents.slice(0, 6).map((ev) => (
                <div key={ev.id} className="py-2.5 flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5">
                      <Badge
                        tone={
                          ev.severity === 'critical'
                            ? 'danger'
                            : ev.severity === 'warning'
                              ? 'warning'
                              : 'info'
                        }
                        size="sm"
                      >
                        {ev.severity === 'critical'
                          ? 'Kritik'
                          : ev.severity === 'warning'
                            ? 'Uyarı'
                            : 'Bilgi'}
                      </Badge>
                      <span className="text-xs font-medium text-[var(--orb-text-primary)] truncate">
                        {ev.summary}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--orb-text-subtle)] truncate">
                      Kaynak: {ev.source === 'server' ? 'Sunucu API' : 'Güvenlik Koruması'} • Aktör: {ev.actorLabel || ev.actorUid}
                    </p>
                  </div>
                  <span className="text-[11px] text-[var(--orb-text-subtle)] whitespace-nowrap tabular-nums">
                    {formatAdminTimestamp(ev.createdAtMs)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
