import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, ClipboardList, RefreshCw, Search } from 'lucide-react';
import { Badge, Button, Card, Icon, Input, Select, Skeleton } from '../../design-system';
import { fetchAdminAuditLogs } from '../../lib/orbitAdminService';
import { formatAdminTimestamp, type AdminAuditLogRecord } from '../../lib/orbitAdminTypes';

const ACTION_OPTIONS = [
  { value: 'all', label: 'Tüm İşlemler' },
  { value: 'warn_user', label: 'Uyarı Verme' },
  { value: 'suspend_user', label: 'Geçici Askıya Alma' },
  { value: 'ban_user', label: 'Platform Yasağı' },
  { value: 'unban_user', label: 'Yasak Kaldırma' },
  { value: 'revoke_sanction', label: 'Yaptırım Geri Alma' },
  { value: 'server_kick', label: 'Sunucudan Çıkarma' },
  { value: 'transfer_server_owner', label: 'Sunucu Sahipliği Devri' },
  { value: 'resolve_report', label: 'Şikâyet Güncelleme' },
  { value: 'resolve_appeal', label: 'İtiraz Kararı' },
  { value: 'assign_moderator', label: 'Moderatör Atama' },
  { value: 'update_moderator_permissions', label: 'Moderatör Yetki Güncelleme' },
  { value: 'revoke_moderator', label: 'Moderatör Kaldırma' },
  { value: 'update_system_settings', label: 'Sistem Ayarları' },
  { value: 'permanent_delete_user', label: 'Kalıcı Hesap Silme' },
  { value: 'export_admin_data', label: 'Veri Dışa Aktarma' },
];

export function AdminAuditLogsTab({ refreshNonce }: { refreshNonce: number }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [logs, setLogs] = useState<AdminAuditLogRecord[]>([]);
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('all');
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const items = await fetchAdminAuditLogs();
      setLogs(items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Denetim kayıtları alınamadı.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs, refreshNonce]);

  const filtered = logs.filter((item) => {
    if (actionFilter !== 'all' && item.action !== actionFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      item.actorLabel.toLowerCase().includes(q) ||
      item.targetId.toLowerCase().includes(q) ||
      (item.targetLabel || '').toLowerCase().includes(q) ||
      (item.reason || '').toLowerCase().includes(q)
    );
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  return (
    <div className="space-y-4">
      <Card surface="surface" padding="md">
        <div className="flex flex-col md:flex-row md:items-center gap-3">
          <div className="flex-1">
            <Input
              placeholder="Aktör, hedef ID, ad veya gerekçe ile filtrele..."
              leftIcon={Search}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="w-full md:w-64">
            <Select
              value={actionFilter}
              options={ACTION_OPTIONS}
              onChange={(e) => {
                setActionFilter(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <Button variant="secondary" size="md" leftIcon={RefreshCw} onClick={() => void loadLogs()}>
            Yenile
          </Button>
        </div>
      </Card>

      {error && (
        <Card surface="surface" padding="md" className="border-[var(--orb-danger)]/50">
          <div className="flex items-center gap-2 text-xs text-[var(--orb-danger-text)]">
            <Icon icon={AlertTriangle} size="sm" tone="danger" />
            <span>{error}</span>
          </div>
        </Card>
      )}

      <Card surface="surface" padding="none" className="overflow-hidden">
        {loading ? (
          <div className="p-5">
            <Skeleton variant="text" lines={6} />
          </div>
        ) : paged.length === 0 ? (
          <div className="p-10 text-center space-y-1">
            <p className="text-sm font-semibold text-[var(--orb-text-primary)]">
              Denetim kaydı bulunamadı
            </p>
            <p className="text-xs text-[var(--orb-text-muted)]">
              Tüm yönetim ve moderasyon eylemleri değiştirilemez denetim günlüğüne kaydedilir.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--orb-divider)] bg-[var(--orb-bg-dock)] text-[11px] font-semibold uppercase tracking-wide text-[var(--orb-text-muted)]">
                  <th className="py-3 px-4">Zaman</th>
                  <th className="py-3 px-4">İşlem</th>
                  <th className="py-3 px-4">Yetkili</th>
                  <th className="py-3 px-4">Hedef</th>
                  <th className="py-3 px-4">Gerekçe / Özet</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--orb-divider)]">
                {paged.map((row) => (
                  <tr key={row.id} className="hover:bg-[var(--orb-bg-hover)]/60">
                    <td className="py-3 px-4 whitespace-nowrap tabular-nums text-[var(--orb-text-muted)]">
                      {formatAdminTimestamp(row.createdAtMs)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <Icon icon={ClipboardList} size="xs" tone="accent" />
                        <span className="font-semibold text-[var(--orb-text-primary)]">
                          {ACTION_OPTIONS.find((o) => o.value === row.action)?.label || row.action}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1.5">
                        <Badge tone={row.actorRole === 'owner' ? 'accent' : 'info'} size="sm">
                          {row.actorRole === 'owner' ? 'Sahip' : 'Moderatör'}
                        </Badge>
                        <span className="text-[var(--orb-text-primary)] truncate max-w-[180px]">
                          {row.actorLabel}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-medium text-[var(--orb-text-primary)]">
                        {row.targetLabel || row.targetId}
                      </span>
                      <span className="block text-[10px] font-mono text-[var(--orb-text-subtle)]">
                        {row.targetType}:{row.targetId}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-[var(--orb-text-muted)] max-w-md">
                      {row.reason || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="px-4 py-3 border-t border-[var(--orb-divider)] bg-[var(--orb-bg-dock)] flex items-center justify-between text-xs text-[var(--orb-text-muted)]">
          <span className="tabular-nums">
            {filtered.length} kayıt • Sayfa {page} / {totalPages}
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Önceki
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Sonraki
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
