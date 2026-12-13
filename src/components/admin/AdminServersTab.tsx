import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  RefreshCw,
  Search,
  Server,
  UserMinus,
  Users,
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
  fetchAdminServers,
  kickUserFromServer,
  transferServerOwnership,
  type AdminServerSummary,
} from '../../lib/orbitAdminService';
import { hasAdminPermission, type AdminSessionState } from '../../lib/orbitAdminTypes';
import type { ServerMemberItem } from '../../lib/orbitTypes';

export function AdminServersTab({
  session,
  refreshNonce,
}: {
  session: AdminSessionState;
  refreshNonce: number;
}) {
  const { toast } = useToast();
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [servers, setServers] = useState<AdminServerSummary[]>([]);

  const [selectedServer, setSelectedServer] = useState<AdminServerSummary | null>(null);
  const [kickTarget, setKickTarget] = useState<ServerMemberItem | null>(null);
  const [kickReason, setKickReason] = useState('');
  const [kickBusy, setKickBusy] = useState(false);

  const [transferOpen, setTransferOpen] = useState(false);
  const [newOwnerUid, setNewOwnerUid] = useState('');
  const [transferReason, setTransferReason] = useState('');
  const [transferBusy, setTransferBusy] = useState(false);

  const canKick = hasAdminPermission(session, 'kickMembers');

  const loadServers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const items = await fetchAdminServers();
      setServers(items);
      if (selectedServer) {
        const updated = items.find((s) => s.id === selectedServer.id) || null;
        setSelectedServer(updated);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sunucu listesi alınamadı.');
    } finally {
      setLoading(false);
    }
  }, [selectedServer?.id]);

  useEffect(() => {
    void loadServers();
  }, [loadServers, refreshNonce]);

  const filtered = servers.filter((s) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return s.name.toLowerCase().includes(q) || s.id.toLowerCase().includes(q);
  });

  const handleConfirmKick = async () => {
    if (!selectedServer || !kickTarget) return;
    if (kickReason.trim().length < 5) {
      toast({ tone: 'warning', title: 'Çıkarma gerekçesi en az 5 karakter olmalıdır.' });
      return;
    }
    setKickBusy(true);
    try {
      await kickUserFromServer({
        session,
        serverId: selectedServer.id,
        serverName: selectedServer.name,
        targetUid: kickTarget.uid,
        targetUsername: kickTarget.username,
        targetDisplayName: kickTarget.displayName,
        reason: kickReason.trim(),
      });
      toast({
        tone: 'success',
        title: 'Üye sunucudan çıkarıldı',
        description: `${kickTarget.displayName} yalnızca ${selectedServer.name} sunucusundan çıkarıldı; hesabı ve diğer sunucuları korundu.`,
      });
      setKickTarget(null);
      setKickReason('');
      await loadServers();
    } catch (err) {
      toast({
        tone: 'danger',
        title: 'Üye çıkarılamadı',
        description: err instanceof Error ? err.message : 'İşlem başarısız.',
      });
    } finally {
      setKickBusy(false);
    }
  };

  const handleTransferOwner = async () => {
    if (!selectedServer || !newOwnerUid) return;
    setTransferBusy(true);
    try {
      await transferServerOwnership({
        session,
        serverId: selectedServer.id,
        serverName: selectedServer.name,
        oldOwnerUid: selectedServer.ownerUid,
        newOwnerUid,
        reason: transferReason.trim() || 'Platform yönetimi tarafından sahiplik devredildi.',
      });
      toast({ tone: 'success', title: 'Sunucu sahipliği devredildi' });
      setTransferOpen(false);
      setTransferReason('');
      await loadServers();
    } catch (err) {
      toast({
        tone: 'danger',
        title: 'Sahiplik devredilemedi',
        description: err instanceof Error ? err.message : 'İşlem başarısız.',
      });
    } finally {
      setTransferBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card surface="surface" padding="md">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="flex-1">
            <Input
              placeholder="Sunucu adı veya kimliği ile ara..."
              leftIcon={Search}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Button variant="secondary" size="md" leftIcon={RefreshCw} onClick={() => void loadServers()}>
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

      {loading ? (
        <Card surface="surface" padding="md">
          <Skeleton variant="text" lines={5} />
        </Card>
      ) : filtered.length === 0 ? (
        <Card surface="surface" padding="lg" className="text-center space-y-1">
          <p className="text-sm font-semibold text-[var(--orb-text-primary)]">Sunucu bulunamadı</p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filtered.map((srv) => (
            <Card key={srv.id} surface="surface" padding="md" className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-[var(--orb-radius-lg)] bg-[var(--orb-bg-elevated)] border border-[var(--orb-border-subtle)] flex items-center justify-center shrink-0">
                    <Icon icon={Server} size="md" tone="accent" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm font-bold text-[var(--orb-text-primary)] truncate">
                        {srv.name}
                      </h3>
                      {(srv.isOfficial || srv.id === 'orbit-resmi') && (
                        <Badge tone="accent" size="sm">
                          Resmi
                        </Badge>
                      )}
                      {srv.openReportCount > 0 && (
                        <Badge tone="danger" size="sm">
                          {srv.openReportCount} açık şikâyet
                        </Badge>
                      )}
                    </div>
                    <p className="text-[11px] text-[var(--orb-text-muted)] truncate">
                      ID: {srv.id} • Sahip UID: {srv.ownerUid.slice(0, 12)}…
                    </p>
                  </div>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={Users}
                  onClick={() => setSelectedServer(srv)}
                >
                  Üyeler ({srv.members.length || srv.memberCount})
                </Button>
              </div>
              {srv.description && (
                <p className="text-xs text-[var(--orb-text-muted)] line-clamp-2">{srv.description}</p>
              )}
            </Card>
          ))}
        </div>
      )}

      {/* Server Members Modal */}
      <Modal
        open={Boolean(selectedServer)}
        onClose={() => setSelectedServer(null)}
        size="lg"
        title={selectedServer ? `${selectedServer.name} — Üye Yönetimi` : 'Sunucu Üyeleri'}
        description={
          selectedServer
            ? 'Bir üyeyi sunucudan çıkarmak yalnızca bu sunucu üyeliğini sonlandırır; kullanıcı hesabını, diğer sunucuları veya ortak mesaj geçmişini silmez.'
            : undefined
        }
        headerActions={
          canKick && selectedServer && selectedServer.members.length > 1 ? (
            <Button
              variant="secondary"
              size="sm"
              leftIcon={ArrowRightLeft}
              onClick={() => {
                const candidate = selectedServer.members.find((m) => m.uid !== selectedServer.ownerUid);
                setNewOwnerUid(candidate?.uid || '');
                setTransferOpen(true);
              }}
            >
              Sahipliği Devret
            </Button>
          ) : undefined
        }
      >
        {selectedServer && (
          <div className="space-y-2">
            {selectedServer.members.length === 0 ? (
              <p className="text-xs text-[var(--orb-text-muted)] py-6 text-center">
                Sunucu üye kaydı bulunamadı.
              </p>
            ) : (
              selectedServer.members.map((m) => {
                const isSrvOwner = m.uid === selectedServer.ownerUid || m.role === 'owner';
                return (
                  <Card key={m.uid} surface="dock" padding="sm">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <OrbitAvatar
                          avatarId={m.avatarId || 'eclipse'}
                          customUrl={m.customAvatarUrl}
                          displayName={m.displayName || m.username}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-semibold text-[var(--orb-text-primary)] truncate">
                              {m.displayName}
                            </span>
                            {isSrvOwner && (
                              <Badge tone="accent" size="sm">
                                Sunucu Sahibi
                              </Badge>
                            )}
                          </div>
                          <p className="text-[11px] text-[var(--orb-text-muted)] truncate">
                            @{m.username} • {m.role}
                          </p>
                        </div>
                      </div>

                      {canKick && !isSrvOwner && (
                        <Button
                          variant="danger"
                          size="sm"
                          leftIcon={UserMinus}
                          onClick={() => setKickTarget(m)}
                        >
                          Sunucudan Çıkar
                        </Button>
                      )}
                    </div>
                  </Card>
                );
              })
            )}
          </div>
        )}
      </Modal>

      {/* Kick Confirmation Modal */}
      <Modal
        open={Boolean(kickTarget)}
        onClose={() => {
          setKickTarget(null);
          setKickReason('');
        }}
        size="sm"
        title="Üyeyi Sunucudan Çıkar"
        description={
          kickTarget && selectedServer
            ? `${kickTarget.displayName}, yalnızca "${selectedServer.name}" sunucusundan çıkarılacak.`
            : undefined
        }
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setKickTarget(null)}>
              Vazgeç
            </Button>
            <Button
              variant="danger"
              size="sm"
              loading={kickBusy}
              onClick={() => void handleConfirmKick()}
            >
              Sunucudan Çıkar
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-xs text-[var(--orb-text-muted)]">
            Kullanıcının hesabı ve diğer sunuculardaki üyelikleri korunur; işlem denetim kaydına yazılır.
          </p>
          <Textarea
            label="Çıkarma Gerekçesi"
            placeholder="Sunucudan çıkarma gerekçesini yazın..."
            value={kickReason}
            onChange={(e) => setKickReason(e.target.value)}
            rows={3}
          />
        </div>
      </Modal>

      {/* Transfer Ownership Modal */}
      <Modal
        open={transferOpen}
        onClose={() => setTransferOpen(false)}
        size="sm"
        title="Sunucu Sahipliğini Devret"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setTransferOpen(false)}>
              Vazgeç
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={transferBusy}
              disabled={!newOwnerUid}
              onClick={() => void handleTransferOwner()}
            >
              Sahipliği Devret
            </Button>
          </>
        }
      >
        {selectedServer && (
          <div className="space-y-3">
            <Select
              label="Yeni Sunucu Sahibi"
              value={newOwnerUid}
              options={selectedServer.members
                .filter((m) => m.uid !== selectedServer.ownerUid)
                .map((m) => ({ value: m.uid, label: `${m.displayName} (@${m.username})` }))}
              onChange={(e) => setNewOwnerUid(e.target.value)}
            />
            <Textarea
              label="Devir Gerekçesi"
              placeholder="Sahiplik devri nedenini yazın..."
              value={transferReason}
              onChange={(e) => setTransferReason(e.target.value)}
              rows={3}
            />
          </div>
        )}
      </Modal>
    </div>
  );
}
