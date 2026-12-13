import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  Eye,
  Lock,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  Icon,
  Input,
  Modal,
  Select,
  Skeleton,
  Textarea,
  useToast,
} from '../../design-system';
import { OrbitAvatar } from '../OrbitBrand';
import {
  executePermanentAccountDelete,
  fetchAdminUserDetail,
  fetchAdminUsers,
  issueUserSanction,
  reauthenticatePlatformOwner,
  revokeUserSanction,
} from '../../lib/orbitAdminService';
import {
  DELETED_USER_DISPLAY_NAME,
  formatAdminTimestamp,
  formatRemainingDuration,
  hasAdminPermission,
  type AccountDeletionStepStatus,
  type AdminSessionState,
  type AdminUserSummary,
  type DeletedUserRecord,
  type PlatformSystemSettings,
  type SuspensionDurationPreset,
  type UserAccountStatusRecord,
  type UserSanctionRecord,
} from '../../lib/orbitAdminTypes';
import type { SafetyReportCategory, SafetyReportItem, UserPublicProfile } from '../../lib/orbitTypes';

const REPORT_CATEGORY_LABELS: Record<SafetyReportCategory, string> = {
  spam: 'Spam / İstenmeyen İçerik',
  harassment: 'Taciz veya Zorbalık',
  inappropriate: 'Uygunsuz İçerik',
  raid: 'Toplu Saldırı / Baskın',
  other: 'Diğer İhlal',
};

type UserFilterType = 'all' | 'active' | 'suspended' | 'banned' | 'new' | 'sanctioned' | 'deleting';

const FILTER_OPTIONS: Array<{ value: UserFilterType; label: string }> = [
  { value: 'all', label: 'Tüm Kullanıcılar' },
  { value: 'active', label: 'Aktif Kullanıcılar' },
  { value: 'suspended', label: 'Geçici Askıya Alınmış' },
  { value: 'banned', label: 'Yasaklanmış Hesaplar' },
  { value: 'new', label: 'Yeni Kayıtlar (7 Gün)' },
  { value: 'sanctioned', label: 'İşlem Uygulanmış' },
  { value: 'deleting', label: 'Silinen / Silme Sürecinde' },
];

const SANCTION_LABELS: Record<string, string> = {
  warning: 'Resmi Uyarı',
  temp_suspend: 'Geçici Askıya Alma',
  temp_ban: 'Geçici Platform Yasağı',
  perm_ban: 'Kalıcı Platform Yasağı',
  server_kick: 'Sunucudan Çıkarma',
};

function statusBadgeTone(status: AdminUserSummary['lifecycleStatus']): 'success' | 'warning' | 'danger' | 'neutral' {
  if (status === 'active') return 'success';
  if (status === 'suspended') return 'warning';
  if (status === 'banned' || status === 'deleting' || status === 'deleted') return 'danger';
  return 'neutral';
}

function statusLabelTr(status: AdminUserSummary['lifecycleStatus']): string {
  switch (status) {
    case 'active':
      return 'Aktif';
    case 'suspended':
      return 'Askıda';
    case 'banned':
      return 'Yasaklı';
    case 'deleting':
      return 'Silme Sürecinde';
    case 'deleted':
      return 'Kalıcı Silindi';
    default:
      return status;
  }
}

export function AdminUsersTab({
  session,
  systemSettings,
  refreshNonce,
}: {
  session: AdminSessionState;
  systemSettings: PlatformSystemSettings;
  refreshNonce: number;
}) {
  const { toast } = useToast();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<UserFilterType>('all');
  const [page, setPage] = useState(1);
  const pageSize = 15;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [total, setTotal] = useState(0);

  // Selected user detail modal
  const [selectedSummary, setSelectedSummary] = useState<AdminUserSummary | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailData, setDetailData] = useState<{
    profile: Partial<UserPublicProfile> | null;
    deletedRecord: DeletedUserRecord | null;
    accountStatus: UserAccountStatusRecord | null;
    sanctions: UserSanctionRecord[];
    reports: SafetyReportItem[];
    isPlatformOwner: boolean;
  } | null>(null);

  // Action modal inside user detail
  const [actionMode, setActionMode] = useState<'warning' | 'temp_suspend' | 'temp_ban' | 'perm_ban' | null>(null);
  const [actionReason, setActionReason] = useState('');
  const [durationPreset, setDurationPreset] = useState<SuspensionDurationPreset>('24h');
  const [customMinutes, setCustomMinutes] = useState('120');
  const [actionBusy, setActionBusy] = useState(false);

  // Revoke confirmation modal
  const [revokeTarget, setRevokeTarget] = useState<UserSanctionRecord | null>(null);
  const [revokeReason, setRevokeReason] = useState('');
  const [revokeBusy, setRevokeBusy] = useState(false);

  // Permanent deletion wizard (Platform Owner ONLY)
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteStep, setDeleteStep] = useState<'reauth' | 'confirm' | 'result'>('reauth');
  const [reauthPassword, setReauthPassword] = useState('');
  const [reauthVerified, setReauthVerified] = useState(false);
  const [reauthBusy, setReauthBusy] = useState(false);
  const [deleteReason, setDeleteReason] = useState('');
  const [deleteConfirmInput, setDeleteConfirmInput] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteResult, setDeleteResult] = useState<{
    jobId: string;
    status: string;
    authDeleted: boolean;
    firestoreCleaned: boolean;
    steps: AccountDeletionStepStatus[];
  } | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminUsers({ search, filter, page, pageSize });
      setUsers(res.items);
      setTotal(res.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kullanıcı listesi yüklenemedi.');
    } finally {
      setLoading(false);
    }
  }, [search, filter, page]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers, refreshNonce]);

  const openUserDetail = async (userRow: AdminUserSummary) => {
    setSelectedSummary(userRow);
    setDetailLoading(true);
    setActionMode(null);
    try {
      const d = await fetchAdminUserDetail(userRow.uid);
      setDetailData(d);
    } catch (err) {
      toast({
        tone: 'danger',
        title: 'Kullanıcı detayı alınamadı',
        description: err instanceof Error ? err.message : 'Veri okunamadı.',
      });
    } finally {
      setDetailLoading(false);
    }
  };

  const refreshSelectedDetail = async () => {
    if (!selectedSummary) return;
    await Promise.all([
      loadUsers(),
      fetchAdminUserDetail(selectedSummary.uid).then(setDetailData).catch(() => undefined),
    ]);
  };

  const canWarn = hasAdminPermission(session, 'warnUsers');
  const canSuspend = hasAdminPermission(session, 'suspendUsers');
  const canBan = hasAdminPermission(session, 'banUsers');
  const canRevoke = hasAdminPermission(session, 'revokeSanctions');
  const isOwner = session.role === 'owner';

  const targetProtectedFromActor = Boolean(
    selectedSummary &&
      (selectedSummary.isPlatformOwner ||
        detailData?.isPlatformOwner ||
        (session.role !== 'owner' && selectedSummary.isModerator) ||
        selectedSummary.uid === session.uid)
  );

  const handleApplySanction = async () => {
    if (!selectedSummary || !actionMode) return;
    if (actionReason.trim().length < 5) {
      toast({ tone: 'warning', title: 'Gerekçe en az 5 karakter olmalıdır.' });
      return;
    }
    setActionBusy(true);
    try {
      await issueUserSanction({
        session,
        targetUid: selectedSummary.uid,
        targetUsername: selectedSummary.username,
        targetDisplayName: selectedSummary.displayName,
        type: actionMode,
        reason: actionReason.trim(),
        durationPreset,
        customMinutes: durationPreset === 'custom' ? Number(customMinutes) || 60 : undefined,
      });
      toast({
        tone: 'success',
        title: `${SANCTION_LABELS[actionMode]} uygulandı`,
        description: `${selectedSummary.displayName} için işlem kaydedildi.`,
      });
      setActionMode(null);
      setActionReason('');
      await refreshSelectedDetail();
    } catch (err) {
      toast({
        tone: 'danger',
        title: 'İşlem uygulanamadı',
        description: err instanceof Error ? err.message : 'Yetki veya doğrulama hatası.',
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleConfirmRevoke = async () => {
    if (!revokeTarget) return;
    setRevokeBusy(true);
    try {
      await revokeUserSanction({
        session,
        sanction: revokeTarget,
        reason: revokeReason.trim() || 'Yetkili incelemesi sonucu kaldırıldı.',
      });
      toast({
        tone: 'success',
        title: 'Yaptırım kaldırıldı',
        description: 'Kullanıcı hesap durumu güncellendi.',
      });
      setRevokeTarget(null);
      setRevokeReason('');
      await refreshSelectedDetail();
    } catch (err) {
      toast({
        tone: 'danger',
        title: 'Yaptırım kaldırılamadı',
        description: err instanceof Error ? err.message : 'İşlem başarısız.',
      });
    } finally {
      setRevokeBusy(false);
    }
  };

  const openPermanentDeleteWizard = () => {
    if (!isOwner || !selectedSummary) return;
    setDeleteStep(systemSettings.requireFreshReauthForDelete ? 'reauth' : 'confirm');
    setReauthVerified(!systemSettings.requireFreshReauthForDelete);
    setReauthPassword('');
    setDeleteReason('');
    setDeleteConfirmInput('');
    setDeleteResult(null);
    setDeleteOpen(true);
  };

  const handleReauth = async (mode: 'password' | 'google') => {
    setReauthBusy(true);
    try {
      await reauthenticatePlatformOwner(mode === 'password' ? reauthPassword : undefined);
      setReauthVerified(true);
      setDeleteStep('confirm');
      toast({ tone: 'success', title: 'Platform Sahibi kimliği doğrulandı' });
    } catch (err) {
      toast({
        tone: 'danger',
        title: 'Yeniden doğrulama başarısız',
        description: err instanceof Error ? err.message : 'Lütfen bilgilerinizi kontrol edin.',
      });
    } finally {
      setReauthBusy(false);
    }
  };

  const handleExecutePermanentDelete = async () => {
    if (!selectedSummary || !isOwner) return;
    if (deleteReason.trim().length < 8) {
      toast({ tone: 'warning', title: 'Silme gerekçesi en az 8 karakter olmalıdır.' });
      return;
    }
    setDeleteBusy(true);
    try {
      const res = await executePermanentAccountDelete({
        session,
        targetUid: selectedSummary.uid,
        targetUsername: selectedSummary.username,
        targetDisplayName: selectedSummary.displayName,
        reason: deleteReason.trim(),
        confirmationText: deleteConfirmInput.trim(),
      });
      setDeleteResult(res);
      setDeleteStep('result');
      toast({
        tone: res.status === 'completed' ? 'success' : 'warning',
        title:
          res.status === 'completed'
            ? 'Hesap kalıcı olarak silindi'
            : 'Firestore verileri silindi (Sunucu Auth IAM gerekli)',
      });
      await refreshSelectedDetail();
    } catch (err) {
      toast({
        tone: 'danger',
        title: 'Kalıcı silme işlemi tamamlanamadı',
        description: err instanceof Error ? err.message : 'İşlem başarısız.',
      });
    } finally {
      setDeleteBusy(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-4">
      {/* Search & Filters */}
      <Card surface="surface" padding="md">
        <div className="flex flex-col md:flex-row md:items-center gap-3">
          <div className="flex-1">
            <Input
              placeholder="Kullanıcı adı, görünen ad veya UID ile ara..."
              value={search}
              leftIcon={Search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="w-full md:w-64">
            <Select
              value={filter}
              options={FILTER_OPTIONS}
              onChange={(e) => {
                setFilter(e.target.value as UserFilterType);
                setPage(1);
              }}
            />
          </div>
          <Button variant="secondary" size="md" leftIcon={RefreshCw} onClick={() => void loadUsers()}>
            Yenile
          </Button>
        </div>
      </Card>

      {/* Error State */}
      {error && (
        <Card surface="surface" padding="md" className="border-[var(--orb-danger)]/50">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-[var(--orb-danger-text)]">
              <Icon icon={AlertTriangle} size="sm" tone="danger" />
              <span>{error}</span>
            </div>
            <Button variant="secondary" size="sm" onClick={() => void loadUsers()}>
              Tekrar Dene
            </Button>
          </div>
        </Card>
      )}

      {/* User Table */}
      <Card surface="surface" padding="none" className="overflow-hidden">
        {loading ? (
          <div className="p-5 space-y-3">
            <Skeleton variant="text" lines={5} />
          </div>
        ) : users.length === 0 ? (
          <div className="p-10 text-center space-y-1">
            <p className="text-sm font-semibold text-[var(--orb-text-primary)]">
              Eşleşen kullanıcı bulunamadı
            </p>
            <p className="text-xs text-[var(--orb-text-muted)]">
              Arama terimini veya durum filtresini değiştirerek tekrar deneyin.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--orb-divider)] bg-[var(--orb-bg-dock)] text-[11px] font-semibold uppercase tracking-wide text-[var(--orb-text-muted)]">
                  <th className="py-3 px-4">Kullanıcı</th>
                  <th className="py-3 px-4">UID</th>
                  <th className="py-3 px-4">Oluşturulma</th>
                  <th className="py-3 px-4">Hesap Durumu</th>
                  <th className="py-3 px-4">Yaptırım / Şikâyet</th>
                  <th className="py-3 px-4 text-right">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--orb-divider)] text-xs">
                {users.map((u) => (
                  <tr key={u.uid} className="hover:bg-[var(--orb-bg-hover)]/60 transition-colors">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <OrbitAvatar
                          avatarId={u.lifecycleStatus === 'deleted' ? 'monogram' : u.avatarId}
                          customUrl={u.lifecycleStatus === 'deleted' ? undefined : u.customAvatarUrl}
                          displayName={
                            u.lifecycleStatus === 'deleted'
                              ? DELETED_USER_DISPLAY_NAME
                              : u.displayName || u.username
                          }
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-semibold text-[var(--orb-text-primary)] truncate">
                              {u.lifecycleStatus === 'deleted'
                                ? DELETED_USER_DISPLAY_NAME
                                : u.displayName || 'İsimsiz'}
                            </span>
                            {u.isPlatformOwner && (
                              <Badge tone="accent" size="sm">
                                Platform Sahibi
                              </Badge>
                            )}
                            {u.isModerator && !u.isPlatformOwner && (
                              <Badge tone="info" size="sm">
                                Moderatör
                              </Badge>
                            )}
                          </div>
                          <p className="text-[11px] text-[var(--orb-text-muted)] truncate">
                            @{u.username || 'kullanici'}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-[var(--orb-text-muted)]">
                      {u.uid.slice(0, 14)}…
                    </td>
                    <td className="py-3 px-4 text-[var(--orb-text-muted)] tabular-nums whitespace-nowrap">
                      {formatAdminTimestamp(u.createdAtMs)}
                    </td>
                    <td className="py-3 px-4">
                      <div className="space-y-0.5">
                        <Badge tone={statusBadgeTone(u.lifecycleStatus)} size="sm">
                          {statusLabelTr(u.lifecycleStatus)}
                        </Badge>
                        {u.activeSanction?.expiresAtMs && u.lifecycleStatus !== 'active' && (
                          <p className="text-[10px] text-[var(--orb-text-subtle)] tabular-nums">
                            Kalan: {formatRemainingDuration(u.activeSanction.expiresAtMs)}
                          </p>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 tabular-nums">
                      <div className="flex items-center gap-2">
                        <Badge tone={u.sanctionCount > 0 ? 'warning' : 'neutral'} size="sm">
                          {u.sanctionCount} yaptırım
                        </Badge>
                        {u.openReportCount > 0 && (
                          <Badge tone="danger" size="sm">
                            {u.openReportCount} açık şikâyet
                          </Badge>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Button
                        variant="secondary"
                        size="sm"
                        leftIcon={Eye}
                        onClick={() => void openUserDetail(u)}
                      >
                        İncele
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        <div className="px-4 py-3 border-t border-[var(--orb-divider)] bg-[var(--orb-bg-dock)] flex items-center justify-between text-xs text-[var(--orb-text-muted)]">
          <span className="tabular-nums">
            Toplam {total} kullanıcı • Sayfa {page} / {totalPages}
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Önceki
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={page >= totalPages || loading}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Sonraki
            </Button>
          </div>
        </div>
      </Card>

      {/* User Detail Modal */}
      <Modal
        open={Boolean(selectedSummary)}
        onClose={() => {
          setSelectedSummary(null);
          setDetailData(null);
          setActionMode(null);
        }}
        size="xl"
        title={
          selectedSummary
            ? `${selectedSummary.lifecycleStatus === 'deleted' ? DELETED_USER_DISPLAY_NAME : selectedSummary.displayName} (@${selectedSummary.username})`
            : 'Kullanıcı Ayrıntısı'
        }
        description={selectedSummary ? `Kullanıcı Kimliği (UID): ${selectedSummary.uid}` : undefined}
      >
        {detailLoading || !selectedSummary ? (
          <div className="py-8">
            <Skeleton variant="text" lines={6} />
          </div>
        ) : (
          <div className="space-y-5">
            {/* Profile summary header (NO passwords/tokens/secrets shown) */}
            <Card surface="dock" padding="md">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <OrbitAvatar
                    avatarId={selectedSummary.lifecycleStatus === 'deleted' ? 'monogram' : selectedSummary.avatarId}
                    customUrl={selectedSummary.lifecycleStatus === 'deleted' ? undefined : selectedSummary.customAvatarUrl}
                    displayName={
                      selectedSummary.lifecycleStatus === 'deleted'
                        ? DELETED_USER_DISPLAY_NAME
                        : selectedSummary.displayName
                    }
                    size="lg"
                  />
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-bold text-[var(--orb-text-primary)]">
                        {selectedSummary.lifecycleStatus === 'deleted'
                          ? DELETED_USER_DISPLAY_NAME
                          : detailData?.profile?.displayName || selectedSummary.displayName}
                      </span>
                      <Badge tone={statusBadgeTone(selectedSummary.lifecycleStatus)}>
                        {statusLabelTr(selectedSummary.lifecycleStatus)}
                      </Badge>
                      {(selectedSummary.isPlatformOwner || detailData?.isPlatformOwner) && (
                        <Badge tone="accent" icon={ShieldCheck}>
                          Platform Sahibi (Korumalı)
                        </Badge>
                      )}
                      {selectedSummary.isModerator && !selectedSummary.isPlatformOwner && (
                        <Badge tone="info">Moderatör</Badge>
                      )}
                    </div>
                    <p className="text-xs text-[var(--orb-text-muted)]">
                      Kayıt: {formatAdminTimestamp(selectedSummary.createdAtMs)} • Son etkinlik:{' '}
                      {formatAdminTimestamp(selectedSummary.updatedAtMs)} • Durum:{' '}
                      {selectedSummary.presenceStatus}
                    </p>
                    {detailData?.accountStatus?.reason && (
                      <p className="text-xs text-[var(--orb-warning-text)]">
                        Güncel Durum Notu: {detailData.accountStatus.reason}
                        {detailData.accountStatus.expiresAtMs
                          ? ` (Bitiş: ${formatAdminTimestamp(detailData.accountStatus.expiresAtMs)})`
                          : ''}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </Card>

            {/* Protected Staff Notice */}
            {targetProtectedFromActor && (
              <Card surface="dock" padding="sm" className="border-[var(--orb-accent)]/40">
                <div className="flex items-center gap-2 text-xs text-[var(--orb-text-muted)]">
                  <Icon icon={Lock} size="sm" tone="accent" />
                  <span>
                    {selectedSummary.uid === session.uid
                      ? 'Kendi hesabınız üzerinde yaptırım veya silme işlemi uygulanamaz.'
                      : 'Bu hesap koruma kapsamındadır (Platform Sahibi veya yetkili personel). Yaptırım ve kalıcı silme engellenmiştir.'}
                  </span>
                </div>
              </Card>
            )}

            {/* Action Toolbar */}
            {!targetProtectedFromActor && selectedSummary.lifecycleStatus !== 'deleted' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  {canWarn && (
                    <Button
                      variant={actionMode === 'warning' ? 'primary' : 'secondary'}
                      size="sm"
                      leftIcon={AlertTriangle}
                      onClick={() => setActionMode((m) => (m === 'warning' ? null : 'warning'))}
                    >
                      Uyarı Ver
                    </Button>
                  )}
                  {canSuspend && (
                    <Button
                      variant={actionMode === 'temp_suspend' ? 'primary' : 'secondary'}
                      size="sm"
                      leftIcon={Clock}
                      onClick={() =>
                        setActionMode((m) => (m === 'temp_suspend' ? null : 'temp_suspend'))
                      }
                    >
                      Geçici Askıya Al
                    </Button>
                  )}
                  {canBan && (
                    <>
                      <Button
                        variant={actionMode === 'temp_ban' ? 'danger' : 'secondary'}
                        size="sm"
                        leftIcon={Ban}
                        onClick={() => setActionMode((m) => (m === 'temp_ban' ? null : 'temp_ban'))}
                      >
                        Süreli Yasakla
                      </Button>
                      <Button
                        variant={actionMode === 'perm_ban' ? 'danger' : 'secondary'}
                        size="sm"
                        leftIcon={ShieldAlert}
                        onClick={() => setActionMode((m) => (m === 'perm_ban' ? null : 'perm_ban'))}
                      >
                        Kalıcı Yasakla
                      </Button>
                    </>
                  )}
                  {isOwner && (
                    <Button
                      variant="danger"
                      size="sm"
                      leftIcon={Trash2}
                      onClick={openPermanentDeleteWizard}
                      className="ml-auto"
                    >
                      Hesabı Kalıcı Sil
                    </Button>
                  )}
                </div>

                {/* Inline Sanction Form */}
                {actionMode && (
                  <Card surface="dock" padding="md" className="space-y-3 border-[var(--orb-border-strong)]">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold text-[var(--orb-text-primary)]">
                        {SANCTION_LABELS[actionMode]} Formu
                      </h4>
                      <button
                        type="button"
                        onClick={() => setActionMode(null)}
                        className="text-xs text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] cursor-pointer"
                      >
                        İptal
                      </button>
                    </div>

                    {(actionMode === 'temp_suspend' || actionMode === 'temp_ban') && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <Select
                          label="Yaptırım Süresi"
                          value={durationPreset}
                          options={[
                            { value: '1h', label: '1 saat' },
                            { value: '24h', label: '24 saat' },
                            { value: '7d', label: '7 gün' },
                            { value: '30d', label: '30 gün' },
                            { value: 'custom', label: 'Özel süre (dakika)' },
                          ]}
                          onChange={(e) => setDurationPreset(e.target.value as SuspensionDurationPreset)}
                        />
                        {durationPreset === 'custom' && (
                          <Input
                            label="Özel Süre (Dakika)"
                            type="number"
                            min={5}
                            max={525600}
                            value={customMinutes}
                            onChange={(e) => setCustomMinutes(e.target.value)}
                          />
                        )}
                      </div>
                    )}

                    <Textarea
                      label="Zorunlu İşlem Gerekçesi"
                      placeholder="Yaptırım gerekçesini açık ve anlaşılır biçimde yazın..."
                      value={actionReason}
                      onChange={(e) => setActionReason(e.target.value)}
                      rows={3}
                    />

                    <div className="flex justify-end gap-2">
                      <Button variant="secondary" size="sm" onClick={() => setActionMode(null)}>
                        Vazgeç
                      </Button>
                      <Button
                        variant={actionMode === 'perm_ban' || actionMode === 'temp_ban' ? 'danger' : 'primary'}
                        size="sm"
                        loading={actionBusy}
                        onClick={() => void handleApplySanction()}
                      >
                        İşlemi Onayla ve Uygula
                      </Button>
                    </div>
                  </Card>
                )}
              </div>
            )}

            {/* Sanction History */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wide text-[var(--orb-text-muted)]">
                Yaptırım Geçmişi ({detailData?.sanctions.length || 0})
              </h4>
              {!detailData?.sanctions.length ? (
                <Card surface="dock" padding="sm">
                  <p className="text-xs text-[var(--orb-text-muted)]">
                    Bu kullanıcı için kayıtlı bir yaptırım geçmişi yok.
                  </p>
                </Card>
              ) : (
                <div className="space-y-2">
                  {detailData.sanctions.map((s) => {
                    const isRevocable =
                      s.status === 'active' &&
                      s.type !== 'server_kick' &&
                      (s.type === 'temp_ban' || s.type === 'perm_ban' ? canBan : canRevoke);
                    return (
                      <Card key={s.id} surface="dock" padding="sm" className="space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-[var(--orb-text-primary)]">
                              {SANCTION_LABELS[s.type] || s.type}
                            </span>
                            <Badge
                              tone={
                                s.status === 'active'
                                  ? 'warning'
                                  : s.status === 'revoked'
                                    ? 'success'
                                    : 'neutral'
                              }
                              size="sm"
                            >
                              {s.status === 'active'
                                ? 'Aktif'
                                : s.status === 'revoked'
                                  ? 'Kaldırıldı'
                                  : 'Süresi Doldu'}
                            </Badge>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] text-[var(--orb-text-subtle)] tabular-nums">
                              {formatAdminTimestamp(s.startsAtMs)}
                            </span>
                            {isRevocable && (
                              <Button
                                variant="secondary"
                                size="sm"
                                leftIcon={RotateCcw}
                                onClick={() => setRevokeTarget(s)}
                              >
                                {s.type === 'temp_ban' || s.type === 'perm_ban'
                                  ? 'Yasağı Kaldır'
                                  : 'Geri Al'}
                              </Button>
                            )}
                          </div>
                        </div>
                        <p className="text-xs text-[var(--orb-text-muted)]">{s.reason}</p>
                        <p className="text-[11px] text-[var(--orb-text-subtle)]">
                          İşleyen: {s.issuedByLabel}
                          {s.expiresAtMs ? ` • Bitiş: ${formatAdminTimestamp(s.expiresAtMs)}` : ''}
                          {s.serverName ? ` • Sunucu: ${s.serverName}` : ''}
                          {s.revokedByLabel ? ` • Kaldıran: ${s.revokedByLabel}` : ''}
                        </p>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Related Safety Reports */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wide text-[var(--orb-text-muted)]">
                İlgili Şikâyetler ({detailData?.reports.length || 0})
              </h4>
              {!detailData?.reports.length ? (
                <Card surface="dock" padding="sm">
                  <p className="text-xs text-[var(--orb-text-muted)]">
                    Bu kullanıcı hakkında açılmış şikâyet kaydı bulunmuyor.
                  </p>
                </Card>
              ) : (
                <div className="space-y-2">
                  {detailData.reports.map((rep) => (
                    <Card key={rep.id} surface="dock" padding="sm" className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[var(--orb-text-primary)]">
                          {REPORT_CATEGORY_LABELS[rep.category] || rep.category}
                        </span>
                        <Badge tone="neutral" size="sm">
                          {rep.status}
                        </Badge>
                      </div>
                      {rep.details && (
                        <p className="text-xs text-[var(--orb-text-muted)]">{rep.details}</p>
                      )}
                    </Card>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Revoke / Unban Confirmation Modal */}
      <Modal
        open={Boolean(revokeTarget)}
        onClose={() => {
          setRevokeTarget(null);
          setRevokeReason('');
        }}
        size="sm"
        title="Yaptırımı Kaldır"
        description="Yaptırım kaldırılmadan başarı mesajı gösterilmez ve işlem denetim kaydına yazılır."
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setRevokeTarget(null)}>
              Vazgeç
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={revokeBusy}
              onClick={() => void handleConfirmRevoke()}
            >
              Yaptırımı Kaldır
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-xs text-[var(--orb-text-muted)]">
            Kaldırılacak işlem:{' '}
            <strong className="text-[var(--orb-text-primary)]">
              {revokeTarget ? SANCTION_LABELS[revokeTarget.type] || revokeTarget.type : ''}
            </strong>
          </p>
          <Textarea
            label="Kaldırma Gerekçesi"
            placeholder="Yaptırımın neden kaldırıldığını belirtin..."
            value={revokeReason}
            onChange={(e) => setRevokeReason(e.target.value)}
            rows={3}
          />
        </div>
      </Modal>

      {/* Platform Owner ONLY: Permanent Account Deletion Wizard */}
      <Modal
        open={deleteOpen}
        onClose={() => {
          if (!deleteBusy) setDeleteOpen(false);
        }}
        size="lg"
        title="Kalıcı Hesap Silme (Yalnızca Platform Sahibi)"
        description={
          selectedSummary
            ? `${selectedSummary.displayName} (@${selectedSummary.username}) hesabı için geri alınamaz silme süreci`
            : undefined
        }
      >
        {deleteStep === 'reauth' && (
          <div className="space-y-4">
            <Card surface="dock" padding="md" className="border-[var(--orb-warning)]/40 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[var(--orb-warning-text)]">
                <Icon icon={Lock} size="sm" tone="warning" />
                <span>Güvenlik Doğrulaması Gerekli</span>
              </div>
              <p className="text-xs text-[var(--orb-text-muted)] leading-relaxed">
                Kalıcı hesap silme işlemine devam etmek için Platform Sahibi kimliğinizi yeniden
                doğrulamanız gerekir.
              </p>
            </Card>

            <div className="space-y-3">
              <Input
                label="Hesap Parolanız (E-posta ile giriş kullanıyorsanız)"
                type="password"
                placeholder="Parolanızı girin"
                value={reauthPassword}
                onChange={(e) => setReauthPassword(e.target.value)}
              />
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  loading={reauthBusy}
                  disabled={!reauthPassword}
                  onClick={() => void handleReauth('password')}
                >
                  Parola ile Doğrula
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  loading={reauthBusy}
                  onClick={() => void handleReauth('google')}
                >
                  Google ile Yeniden Doğrula
                </Button>
              </div>
            </div>
          </div>
        )}

        {deleteStep === 'confirm' && selectedSummary && (
          <div className="space-y-4">
            <Card surface="dock" padding="md" className="border-[var(--orb-danger)]/50 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[var(--orb-danger-text)]">
                <Icon icon={AlertTriangle} size="sm" tone="danger" />
                <span>Geri Dönüşü Olmayan İşlem Uyarısı</span>
              </div>
              <ul className="list-disc pl-5 text-xs text-[var(--orb-text-muted)] space-y-1">
                <li>
                  Kullanıcının profili, özel ayarları, kişisel notları ve kullanıcı adı rezervasyonu
                  kalıcı olarak silinir.
                </li>
                <li>
                  Sunucu üyelikleri temizlenir; kullanıcı bir sunucunun sahibiyse sahiplik başka bir
                  üyeye devredilir.
                </li>
                <li>
                  Diğer kullanıcıların hesapları ve ortak mesaj geçmişleri korunur; silinen kişi
                  ORBIT genelinde <strong>Kullanıcı Bulunamadı</strong> olarak görünür.
                </li>
                <li>Bu işlem geri alınamaz.</li>
              </ul>
            </Card>

            <Textarea
              label="Zorunlu Kalıcı Silme Gerekçesi"
              placeholder="Bu hesabın neden kalıcı olarak silindiğini açıklayın (en az 8 karakter)..."
              value={deleteReason}
              onChange={(e) => setDeleteReason(e.target.value)}
              rows={3}
            />

            <Input
              label={`Ek Onay: Kutuya "${selectedSummary.username}" veya "HESABI KALICI SIL" yazın`}
              placeholder="HESABI KALICI SIL"
              value={deleteConfirmInput}
              onChange={(e) => setDeleteConfirmInput(e.target.value)}
            />

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button variant="secondary" size="sm" disabled={deleteBusy} onClick={() => setDeleteOpen(false)}>
                Vazgeç
              </Button>
              <Button
                variant="danger"
                size="sm"
                loading={deleteBusy}
                disabled={
                  !reauthVerified ||
                  deleteReason.trim().length < 8 ||
                  (deleteConfirmInput.trim() !== 'HESABI KALICI SIL' &&
                    deleteConfirmInput.trim() !== selectedSummary.username)
                }
                onClick={() => void handleExecutePermanentDelete()}
              >
                Kalıcı Silme İşlemini Başlat
              </Button>
            </div>
          </div>
        )}

        {deleteStep === 'result' && deleteResult && (
          <div className="space-y-4">
            <Card surface="dock" padding="md" className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[var(--orb-text-primary)]">
                  İşlem Takip Özeti ({deleteResult.jobId})
                </span>
                <Badge tone={deleteResult.status === 'completed' ? 'success' : 'warning'}>
                  {deleteResult.status === 'completed'
                    ? 'Tamamlandı'
                    : 'Kısmi (Sunucu Auth IAM Bekliyor)'}
                </Badge>
              </div>
              <p className="text-xs text-[var(--orb-text-muted)]">
                Firestore temizliği: {deleteResult.firestoreCleaned ? 'Tamamlandı' : 'Tamamlanmadı'} •
                Firebase Auth silme: {deleteResult.authDeleted ? 'Tamamlandı' : 'Sunucu IAM Gerekli'}
              </p>
            </Card>

            <div className="space-y-2">
              {deleteResult.steps.map((st) => (
                <Card key={st.key} surface="dock" padding="sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[var(--orb-text-primary)]">{st.label}</span>
                    <Badge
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
                    >
                      {st.status === 'completed'
                        ? 'Tamamlandı'
                        : st.status === 'requires_admin_iam'
                          ? 'IAM Gerekli'
                          : st.status === 'failed'
                            ? 'Başarısız'
                            : st.status}
                    </Badge>
                  </div>
                  {st.detail && (
                    <p className="text-[11px] text-[var(--orb-text-muted)] mt-1">{st.detail}</p>
                  )}
                </Card>
              ))}
            </div>

            <div className="flex justify-end">
              <Button
                variant="primary"
                size="sm"
                leftIcon={CheckCircle2}
                onClick={() => setDeleteOpen(false)}
              >
                Kapat
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
