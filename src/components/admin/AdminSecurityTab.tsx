import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  RefreshCw,
  ServerCog,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { Badge, Button, Card, Icon, Select, Skeleton, useToast } from '../../design-system';
import {
  exportSafeAdminData,
  fetchSecurityEventsAndDeletionJobs,
} from '../../lib/orbitAdminService';
import {
  formatAdminTimestamp,
  hasAdminPermission,
  type AccountDeletionJob,
  type AdminSessionState,
  type SecurityEventRecord,
} from '../../lib/orbitAdminTypes';

export function AdminSecurityTab({
  session,
  refreshNonce,
}: {
  session: AdminSessionState;
  refreshNonce: number;
}) {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [events, setEvents] = useState<SecurityEventRecord[]>([]);
  const [deletionJobs, setDeletionJobs] = useState<AccountDeletionJob[]>([]);
  const [severityFilter, setSeverityFilter] = useState<'all' | 'critical' | 'warning' | 'info'>('all');
  const [exporting, setExporting] = useState(false);

  const canViewEvents = hasAdminPermission(session, 'viewSecurityEvents');
  const canExport = hasAdminPermission(session, 'exportAdminData');
  const isOwner = session.role === 'owner';

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchSecurityEventsAndDeletionJobs(isOwner);
      setEvents(res.events);
      setDeletionJobs(res.deletionJobs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Güvenlik verileri alınamadı.');
    } finally {
      setLoading(false);
    }
  }, [isOwner]);

  useEffect(() => {
    void loadData();
  }, [loadData, refreshNonce]);

  const handleExport = async () => {
    setExporting(true);
    try {
      const payload = await exportSafeAdminData(session);
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `orbit-admin-ozet-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast({
        tone: 'success',
        title: 'Güvenli yönetim verisi dışa aktarıldı',
        description: 'Parola, belirteç ve özel mesaj içerikleri dışa aktarıma dahil edilmedi.',
      });
    } catch (err) {
      toast({
        tone: 'danger',
        title: 'Dışa aktarma başarısız',
        description: err instanceof Error ? err.message : 'Yetki veya ağ hatası.',
      });
    } finally {
      setExporting(false);
    }
  };

  const filteredEvents = events.filter((e) =>
    severityFilter === 'all' ? true : e.severity === severityFilter
  );

  return (
    <div className="space-y-4">
      {/* Admin SDK & Security Posture Card */}
      <Card surface="surface" padding="md" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Icon icon={ServerCog} size="md" tone="accent" />
            <div>
              <h2 className="text-sm font-bold text-[var(--orb-text-primary)]">
                Güvenlik Kontrolleri ve Sunucu Yetki Durumu
              </h2>
              <p className="text-xs text-[var(--orb-text-muted)]">
                Firebase Kimlik Doğrulama, Firestore Güvenlik Kuralları ve Admin SDK durumu
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" leftIcon={RefreshCw} onClick={() => void loadData()}>
              Yenile
            </Button>
            {canExport && (
              <Button
                variant="primary"
                size="sm"
                leftIcon={Download}
                loading={exporting}
                onClick={() => void handleExport()}
              >
                Güvenli JSON Dışa Aktar
              </Button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <Card surface="dock" padding="sm" className="flex items-center justify-between">
            <span className="text-xs text-[var(--orb-text-muted)]">Kimlik Token Doğrulama</span>
            <Badge tone={session.capabilities.idTokenVerification ? 'success' : 'warning'} size="sm">
              {session.capabilities.idTokenVerification ? 'Aktif' : 'Kontrol Gerekli'}
            </Badge>
          </Card>
          <Card surface="dock" padding="sm" className="flex items-center justify-between">
            <span className="text-xs text-[var(--orb-text-muted)]">Sunucu Admin Firestore</span>
            <Badge tone={session.capabilities.adminFirestoreAvailable ? 'success' : 'warning'} size="sm">
              {session.capabilities.adminFirestoreAvailable ? 'Bağlı' : 'Kurallar Modu'}
            </Badge>
          </Card>
          <Card surface="dock" padding="sm" className="flex items-center justify-between">
            <span className="text-xs text-[var(--orb-text-muted)]">Admin Auth Hesap Silme</span>
            <Badge
              tone={session.capabilities.adminAuthDeletionAvailable ? 'success' : 'warning'}
              size="sm"
            >
              {session.capabilities.adminAuthDeletionAvailable ? 'Hazır' : 'IAM Gerekli'}
            </Badge>
          </Card>
        </div>

        {!session.capabilities.adminAuthDeletionAvailable && (
          <p className="text-xs text-[var(--orb-warning-text)]">
            Bilgi: Sunucu ortamında Firebase Admin IAM kimlik bilgisi tanımlı değilse Firestore
            üzerindeki tüm yönetim işlemleri katı güvenlik kurallarıyla çalışmaya devam eder; ancak
            Firebase Auth kaydının sunucudan tamamen silinmesi için hizmet hesabı IAM izni gerekir.
          </p>
        )}
      </Card>

      {error && (
        <Card surface="surface" padding="md" className="border-[var(--orb-danger)]/50">
          <div className="flex items-center gap-2 text-xs text-[var(--orb-danger-text)]">
            <Icon icon={AlertTriangle} size="sm" tone="danger" />
            <span>{error}</span>
          </div>
        </Card>
      )}

      {/* Owner-only Account Deletion Job Monitor */}
      {isOwner && (
        <Card surface="surface" padding="md" className="space-y-3">
          <div className="flex items-center gap-2">
            <Icon icon={Trash2} size="sm" tone="danger" />
            <h3 className="text-sm font-bold text-[var(--orb-text-primary)]">
              Kalıcı Hesap Silme İş Takibi ({deletionJobs.length})
            </h3>
          </div>

          {loading ? (
            <Skeleton variant="text" lines={3} />
          ) : deletionJobs.length === 0 ? (
            <p className="text-xs text-[var(--orb-text-muted)]">
              Henüz kalıcı hesap silme kaydı oluşturulmamış.
            </p>
          ) : (
            <div className="space-y-2">
              {deletionJobs.map((job) => (
                <Card key={job.id} surface="dock" padding="sm" className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-[var(--orb-text-primary)]">
                        {job.targetDisplayName} (@{job.targetUsername})
                      </span>
                      <Badge
                        tone={
                          job.status === 'completed'
                            ? 'success'
                            : job.status === 'partial_requires_admin_iam'
                              ? 'warning'
                              : job.status === 'failed'
                                ? 'danger'
                                : 'info'
                        }
                        size="sm"
                      >
                        {job.status === 'completed'
                          ? 'Tamamlandı'
                          : job.status === 'partial_requires_admin_iam'
                            ? 'Firestore Silindi / Auth IAM Bekliyor'
                            : job.status === 'failed'
                              ? 'Başarısız'
                              : 'İşleniyor'}
                      </Badge>
                    </div>
                    <span className="text-[11px] text-[var(--orb-text-subtle)] tabular-nums">
                      {formatAdminTimestamp(job.startedAtMs)}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--orb-text-muted)]">
                    Gerekçe: {job.reason} • İşleyen: {job.requestedByLabel}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {job.steps.map((st) => (
                      <Badge
                        key={st.key}
                        tone={
                          st.status === 'completed'
                            ? 'success'
                            : st.status === 'requires_admin_iam'
                              ? 'warning'
                              : st.status === 'failed'
                                ? 'danger'
                                : 'neutral'
                        }
                        size="sm"
                        icon={st.status === 'completed' ? CheckCircle2 : undefined}
                      >
                        {st.label}
                      </Badge>
                    ))}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* Security Events Feed */}
      {canViewEvents && (
        <Card surface="surface" padding="md" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Icon icon={ShieldAlert} size="sm" tone="warning" />
              <h3 className="text-sm font-bold text-[var(--orb-text-primary)]">
                Güvenlik Olayları Akışı
              </h3>
            </div>
            <div className="w-44">
              <Select
                size="sm"
                value={severityFilter}
                options={[
                  { value: 'all', label: 'Tüm Seviyeler' },
                  { value: 'critical', label: 'Kritik Olaylar' },
                  { value: 'warning', label: 'Uyarılar' },
                  { value: 'info', label: 'Bilgilendirme' },
                ]}
                onChange={(e) =>
                  setSeverityFilter(e.target.value as 'all' | 'critical' | 'warning' | 'info')
                }
              />
            </div>
          </div>

          {loading ? (
            <Skeleton variant="text" lines={5} />
          ) : filteredEvents.length === 0 ? (
            <p className="text-xs text-[var(--orb-text-muted)] py-6 text-center">
              Seçili filtreye uygun güvenlik olayı yok.
            </p>
          ) : (
            <div className="divide-y divide-[var(--orb-divider)]">
              {filteredEvents.map((ev) => (
                <div key={ev.id} className="py-2.5 flex items-start justify-between gap-3">
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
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
                      <span className="text-xs font-semibold text-[var(--orb-text-primary)]">
                        {ev.summary}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--orb-text-subtle)]">
                      Tür: {ev.type} • Aktör: {ev.actorLabel || ev.actorUid}
                      {ev.targetUid ? ` • Hedef UID: ${ev.targetUid}` : ''}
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
      )}
    </div>
  );
}
