import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileWarning,
  RefreshCw,
  Scale,
  ShieldAlert,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  Icon,
  Modal,
  Select,
  Skeleton,
  Tabs,
  Textarea,
  useToast,
} from '../../design-system';
import {
  fetchAdminReportsAndAppeals,
  issueUserSanction,
  revokeUserSanction,
  updateSafetyReportStatus,
  updateSanctionAppealStatus,
} from '../../lib/orbitAdminService';
import {
  formatAdminTimestamp,
  hasAdminPermission,
  type AdminSessionState,
  type SanctionAppealRecord,
  type SanctionAppealStatus,
} from '../../lib/orbitAdminTypes';
import type {
  SafetyReportCategory,
  SafetyReportItem,
  SafetyReportStatus,
} from '../../lib/orbitTypes';

const REPORT_CATEGORY_LABELS: Record<SafetyReportCategory, string> = {
  spam: 'Spam / İstenmeyen İçerik',
  harassment: 'Taciz veya Zorbalık',
  inappropriate: 'Uygunsuz İçerik',
  raid: 'Toplu Saldırı / Baskın',
  other: 'Diğer İhlal',
};

const REPORT_STATUS_LABELS: Record<SafetyReportStatus, string> = {
  new: 'Yeni',
  submitted: 'Yeni (İletildi)',
  reviewing: 'İnceleniyor',
  action_taken: 'İşlem uygulandı',
  no_violation: 'İhlal bulunamadı',
  closed: 'Kapatıldı',
};

const APPEAL_STATUS_LABELS: Record<SanctionAppealStatus, string> = {
  pending: 'Bekliyor',
  reviewing: 'İnceleniyor',
  approved: 'Onaylandı',
  rejected: 'Reddedildi',
};

function reportTone(status: SafetyReportStatus): 'warning' | 'info' | 'danger' | 'success' | 'neutral' {
  if (status === 'new' || status === 'submitted') return 'warning';
  if (status === 'reviewing') return 'info';
  if (status === 'action_taken') return 'danger';
  if (status === 'no_violation') return 'success';
  return 'neutral';
}

export function AdminModerationTab({
  session,
  refreshNonce,
}: {
  session: AdminSessionState;
  refreshNonce: number;
}) {
  const { toast } = useToast();
  const [subTab, setSubTab] = useState<'reports' | 'appeals'>('reports');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'resolved'>('open');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reports, setReports] = useState<SafetyReportItem[]>([]);
  const [appeals, setAppeals] = useState<SanctionAppealRecord[]>([]);

  // Report resolution modal
  const [selectedReport, setSelectedReport] = useState<SafetyReportItem | null>(null);
  const [nextReportStatus, setNextReportStatus] =
    useState<Exclude<SafetyReportStatus, 'submitted'>>('reviewing');
  const [reportNote, setReportNote] = useState('');
  const [quickSanction, setQuickSanction] = useState<'none' | 'warning' | 'temp_suspend' | 'perm_ban'>('none');
  const [savingReport, setSavingReport] = useState(false);

  // Appeal review modal
  const [selectedAppeal, setSelectedAppeal] = useState<SanctionAppealRecord | null>(null);
  const [nextAppealStatus, setNextAppealStatus] =
    useState<Exclude<SanctionAppealStatus, 'pending'>>('reviewing');
  const [appealNote, setAppealNote] = useState('');
  const [savingAppeal, setSavingAppeal] = useState(false);

  const canResolve = hasAdminPermission(session, 'resolveReports');
  const canWarn = hasAdminPermission(session, 'warnUsers');
  const canSuspend = hasAdminPermission(session, 'suspendUsers');
  const canBan = hasAdminPermission(session, 'banUsers');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminReportsAndAppeals();
      setReports(res.reports);
      setAppeals(res.appeals);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Şikâyet ve itiraz kayıtları alınamadı.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData, refreshNonce]);

  const filteredReports = reports.filter((r) => {
    const isOpen = r.status === 'new' || r.status === 'submitted' || r.status === 'reviewing';
    if (statusFilter === 'open') return isOpen;
    if (statusFilter === 'resolved') return !isOpen;
    return true;
  });

  const handleSaveReport = async () => {
    if (!selectedReport) return;
    setSavingReport(true);
    try {
      let actionSummary = '';
      if (quickSanction !== 'none' && selectedReport.targetType === 'user') {
        await issueUserSanction({
          session,
          targetUid: selectedReport.targetId,
          targetDisplayName: selectedReport.targetLabel,
          type: quickSanction,
          reason:
            reportNote.trim() ||
            `Şikâyet incelemesi (${REPORT_CATEGORY_LABELS[selectedReport.category] || selectedReport.category})`,
          durationPreset: '24h',
        });
        actionSummary = quickSanction;
      }

      await updateSafetyReportStatus({
        session,
        reportId: selectedReport.id,
        status: nextReportStatus,
        moderatorNote: reportNote.trim(),
        resolutionAction: actionSummary,
      });

      toast({
        tone: 'success',
        title: 'Şikâyet güncellendi',
        description: `Durum: ${REPORT_STATUS_LABELS[nextReportStatus]}`,
      });
      setSelectedReport(null);
      setReportNote('');
      setQuickSanction('none');
      await loadData();
    } catch (err) {
      toast({
        tone: 'danger',
        title: 'Şikâyet güncellenemedi',
        description: err instanceof Error ? err.message : 'İşlem başarısız.',
      });
    } finally {
      setSavingReport(false);
    }
  };

  const handleSaveAppeal = async () => {
    if (!selectedAppeal) return;
    setSavingAppeal(true);
    try {
      await updateSanctionAppealStatus({
        session,
        appealId: selectedAppeal.id,
        status: nextAppealStatus,
        moderatorNote: appealNote.trim(),
      });

      if (nextAppealStatus === 'approved' && selectedAppeal.sanctionId) {
        await revokeUserSanction({
          session,
          sanction: {
            id: selectedAppeal.sanctionId,
            targetUid: selectedAppeal.uid,
            targetUsername: selectedAppeal.username,
            targetDisplayName: selectedAppeal.displayName,
            type: selectedAppeal.accountStatus === 'banned' ? 'perm_ban' : 'temp_suspend',
            status: 'active',
            reason: 'İtiraz onaylandı',
            startsAtMs: selectedAppeal.createdAtMs,
            issuedByUid: session.uid,
            issuedByLabel: session.email,
            issuedByRole: session.role === 'owner' ? 'owner' : 'moderator',
          },
          reason: appealNote.trim() || 'Kullanıcı itirazı onaylanarak yaptırım kaldırıldı.',
        }).catch(() => undefined);
      }

      toast({
        tone: 'success',
        title: 'İtiraz kararı kaydedildi',
        description: `Durum: ${APPEAL_STATUS_LABELS[nextAppealStatus]}`,
      });
      setSelectedAppeal(null);
      setAppealNote('');
      await loadData();
    } catch (err) {
      toast({
        tone: 'danger',
        title: 'İtiraz güncellenemedi',
        description: err instanceof Error ? err.message : 'İşlem başarısız.',
      });
    } finally {
      setSavingAppeal(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          variant="segmented"
          value={subTab}
          onChange={(id) => setSubTab(id as 'reports' | 'appeals')}
          items={[
            {
              id: 'reports',
              label: 'Şikâyetler',
              badge: reports.filter((r) => ['new', 'submitted', 'reviewing'].includes(r.status)).length,
            },
            {
              id: 'appeals',
              label: 'Yaptırım İtirazları',
              badge: appeals.filter((a) => a.status === 'pending' || a.status === 'reviewing').length,
            },
          ]}
        />

        <div className="flex items-center gap-2">
          {subTab === 'reports' && (
            <div className="w-44">
              <Select
                size="sm"
                value={statusFilter}
                options={[
                  { value: 'open', label: 'Açık Şikâyetler' },
                  { value: 'resolved', label: 'Sonuçlanmış' },
                  { value: 'all', label: 'Tümü' },
                ]}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | 'open' | 'resolved')}
              />
            </div>
          )}
          <Button variant="secondary" size="sm" leftIcon={RefreshCw} onClick={() => void loadData()}>
            Yenile
          </Button>
        </div>
      </div>

      {error && (
        <Card surface="surface" padding="md" className="border-[var(--orb-danger)]/50">
          <div className="flex items-center gap-2 text-xs text-[var(--orb-danger-text)]">
            <Icon icon={AlertTriangle} size="sm" tone="danger" />
            <span>{error}</span>
          </div>
        </Card>
      )}

      {loading ? (
        <Card surface="surface" padding="md">
          <Skeleton variant="text" lines={6} />
        </Card>
      ) : subTab === 'reports' ? (
        filteredReports.length === 0 ? (
          <Card surface="surface" padding="lg" className="text-center space-y-1">
            <p className="text-sm font-semibold text-[var(--orb-text-primary)]">
              Bu görünümde şikâyet kaydı yok
            </p>
            <p className="text-xs text-[var(--orb-text-muted)]">
              Kullanıcılar tarafından bildirilen şikâyetler burada sıraya girer.
            </p>
          </Card>
        ) : (
          <div className="space-y-2.5">
            {filteredReports.map((rep) => (
              <Card key={rep.id} surface="surface" padding="md" className="space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Icon icon={FileWarning} size="sm" tone="warning" />
                      <span className="text-sm font-bold text-[var(--orb-text-primary)]">
                        {rep.targetLabel}
                      </span>
                      <Badge tone={reportTone(rep.status)} size="sm">
                        {REPORT_STATUS_LABELS[rep.status] || rep.status}
                      </Badge>
                      <Badge tone="neutral" size="sm">
                        {rep.targetType}
                      </Badge>
                    </div>
                    <p className="text-xs font-semibold text-[var(--orb-text-primary)]">
                      Kategori: {REPORT_CATEGORY_LABELS[rep.category] || rep.category}
                    </p>
                    {rep.details && (
                      <p className="text-xs text-[var(--orb-text-muted)]">{rep.details}</p>
                    )}
                    {rep.moderatorNote && (
                      <p className="text-xs text-[var(--orb-info-text)]">
                        Moderatör Notu: {rep.moderatorNote} ({rep.reviewedByLabel || 'Yetkili'})
                      </p>
                    )}
                    <p className="text-[11px] text-[var(--orb-text-subtle)]">
                      Bildiren: {rep.reporterUsername ? `@${rep.reporterUsername}` : rep.reporterUid} • Hedef ID: {rep.targetId}
                    </p>
                  </div>

                  {canResolve && (
                    <Button
                      variant="secondary"
                      size="sm"
                      leftIcon={ShieldAlert}
                      onClick={() => {
                        setSelectedReport(rep);
                        setNextReportStatus(rep.status === 'submitted' ? 'reviewing' : rep.status);
                        setReportNote(rep.moderatorNote || '');
                        setQuickSanction('none');
                      }}
                    >
                      İncele & Karar Ver
                    </Button>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )
      ) : appeals.length === 0 ? (
        <Card surface="surface" padding="lg" className="text-center space-y-1">
          <p className="text-sm font-semibold text-[var(--orb-text-primary)]">
            Henüz yaptırım itirazı yok
          </p>
          <p className="text-xs text-[var(--orb-text-muted)]">
            Askıya alınmış veya yasaklanmış kullanıcıların gönderdiği itirazlar burada listelenir.
          </p>
        </Card>
      ) : (
        <div className="space-y-2.5">
          {appeals.map((apl) => (
            <Card key={apl.id} surface="surface" padding="md" className="space-y-2">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Icon icon={Scale} size="sm" tone="info" />
                    <span className="text-sm font-bold text-[var(--orb-text-primary)]">
                      {apl.displayName} (@{apl.username})
                    </span>
                    <Badge
                      tone={
                        apl.status === 'approved'
                          ? 'success'
                          : apl.status === 'rejected'
                            ? 'danger'
                            : 'warning'
                      }
                      size="sm"
                    >
                      {APPEAL_STATUS_LABELS[apl.status]}
                    </Badge>
                    <Badge tone="neutral" size="sm">
                      {apl.accountStatus === 'banned' ? 'Platform Yasağı' : 'Geçici Askıya Alma'}
                    </Badge>
                  </div>
                  <p className="text-xs text-[var(--orb-text-primary)] whitespace-pre-wrap">
                    {apl.message}
                  </p>
                  <p className="text-[11px] text-[var(--orb-text-subtle)]">
                    Gönderim: {formatAdminTimestamp(apl.createdAtMs)}
                    {apl.moderatorNote ? ` • Karar Notu: ${apl.moderatorNote}` : ''}
                  </p>
                </div>

                {canResolve && (
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={CheckCircle2}
                    onClick={() => {
                      setSelectedAppeal(apl);
                      setNextAppealStatus(apl.status === 'pending' ? 'reviewing' : apl.status);
                      setAppealNote(apl.moderatorNote || '');
                    }}
                  >
                    Değerlendir
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Report Review Modal */}
      <Modal
        open={Boolean(selectedReport)}
        onClose={() => setSelectedReport(null)}
        size="md"
        title="Şikâyet İnceleme ve Sonuçlandırma"
        description={selectedReport ? `${selectedReport.targetLabel} (${selectedReport.id})` : undefined}
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setSelectedReport(null)}>
              Vazgeç
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={savingReport}
              onClick={() => void handleSaveReport()}
            >
              Kararı Kaydet
            </Button>
          </>
        }
      >
        {selectedReport && (
          <div className="space-y-4">
            <Select
              label="Şikâyet Durumu"
              value={nextReportStatus}
              options={[
                { value: 'new', label: 'Yeni' },
                { value: 'reviewing', label: 'İnceleniyor' },
                { value: 'action_taken', label: 'İşlem uygulandı' },
                { value: 'no_violation', label: 'İhlal bulunamadı' },
                { value: 'closed', label: 'Kapatıldı' },
              ]}
              onChange={(e) =>
                setNextReportStatus(e.target.value as Exclude<SafetyReportStatus, 'submitted'>)
              }
            />

            {selectedReport.targetType === 'user' && (canWarn || canSuspend || canBan) && (
              <Select
                label="İsteğe Bağlı Doğrudan Yaptırım Uygula"
                value={quickSanction}
                options={[
                  { value: 'none', label: 'Ek yaptırım uygulama (Sadece durum güncelle)' },
                  ...(canWarn ? [{ value: 'warning', label: 'Resmi Uyarı Ver' }] : []),
                  ...(canSuspend ? [{ value: 'temp_suspend', label: '24 Saat Askıya Al' }] : []),
                  ...(canBan ? [{ value: 'perm_ban', label: 'Kalıcı Platform Yasağı Uygula' }] : []),
                ]}
                onChange={(e) =>
                  setQuickSanction(e.target.value as 'none' | 'warning' | 'temp_suspend' | 'perm_ban')
                }
              />
            )}

            <Textarea
              label="Moderatör İnceleme Notu"
              placeholder="İnceleme sonucunu ve alınan kararı özetleyin..."
              value={reportNote}
              onChange={(e) => setReportNote(e.target.value)}
              rows={3}
            />
          </div>
        )}
      </Modal>

      {/* Appeal Decision Modal */}
      <Modal
        open={Boolean(selectedAppeal)}
        onClose={() => setSelectedAppeal(null)}
        size="md"
        title="Yaptırım İtirazını Değerlendir"
        description={selectedAppeal ? `${selectedAppeal.displayName} (@${selectedAppeal.username})` : undefined}
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setSelectedAppeal(null)}>
              Vazgeç
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={savingAppeal}
              onClick={() => void handleSaveAppeal()}
            >
              İtiraz Kararını Kaydet
            </Button>
          </>
        }
      >
        {selectedAppeal && (
          <div className="space-y-4">
            <Card surface="dock" padding="sm">
              <p className="text-xs text-[var(--orb-text-muted)] whitespace-pre-wrap">
                {selectedAppeal.message}
              </p>
            </Card>
            <Select
              label="İtiraz Kararı"
              value={nextAppealStatus}
              options={[
                { value: 'reviewing', label: 'İnceleniyor' },
                { value: 'approved', label: 'Onaylandı (Yaptırımı kaldır)' },
                { value: 'rejected', label: 'Reddedildi' },
              ]}
              onChange={(e) =>
                setNextAppealStatus(e.target.value as Exclude<SanctionAppealStatus, 'pending'>)
              }
            />
            <Textarea
              label="Moderatör Karar Notu"
              placeholder="Kullanıcıya veya denetim kaydına yazılacak açıklama..."
              value={appealNote}
              onChange={(e) => setAppealNote(e.target.value)}
              rows={3}
            />
          </div>
        )}
      </Modal>
    </div>
  );
}
