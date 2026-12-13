import { useCallback, useEffect, useState } from 'react';
import { Timestamp } from 'firebase/firestore';
import {
  AlertTriangle,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  Trash2,
  UserCheck,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  Checkbox,
  Icon,
  Input,
  Modal,
  Skeleton,
  Switch,
  Textarea,
  useToast,
} from '../../design-system';
import { OrbitAvatar } from '../OrbitBrand';
import {
  fetchPlatformModerators,
  lookupUserForModeratorAssignment,
  removePlatformModerator,
  upsertPlatformModerator,
} from '../../lib/orbitAdminService';
import {
  createEmptyModeratorPermissions,
  formatAdminTimestamp,
  PLATFORM_MODERATOR_PERMISSION_META,
  type AdminSessionState,
  type PlatformModeratorPermissions,
  type PlatformModeratorRecord,
} from '../../lib/orbitAdminTypes';
import type { UserPublicProfile } from '../../lib/orbitTypes';

const GROUP_LABELS: Record<'users' | 'moderation' | 'servers' | 'platform', string> = {
  users: 'Kullanıcı İşlemleri',
  moderation: 'Moderasyon & Şikâyetler',
  servers: 'Sunucu Yönetimi',
  platform: 'Platform & Güvenlik',
};

export function AdminModeratorsTab({
  session,
  refreshNonce,
}: {
  session: AdminSessionState;
  refreshNonce: number;
}) {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [moderators, setModerators] = useState<PlatformModeratorRecord[]>([]);

  // Lookup & editor modal state
  const [editorOpen, setEditorOpen] = useState(false);
  const [lookupInput, setLookupInput] = useState('');
  const [lookupBusy, setLookupBusy] = useState(false);
  const [targetUser, setTargetUser] = useState<UserPublicProfile | null>(null);
  const [modEmail, setModEmail] = useState('');
  const [modActive, setModActive] = useState(true);
  const [modPerms, setModPerms] = useState<PlatformModeratorPermissions>(() =>
    createEmptyModeratorPermissions()
  );
  const [modNote, setModNote] = useState('');
  const [saving, setSaving] = useState(false);

  // Revoke confirm modal
  const [revokeTarget, setRevokeTarget] = useState<PlatformModeratorRecord | null>(null);
  const [revoking, setRevoking] = useState(false);

  const loadModerators = useCallback(async () => {
    if (session.role !== 'owner') {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const items = await fetchPlatformModerators();
      setModerators(items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Moderatör listesi alınamadı.');
    } finally {
      setLoading(false);
    }
  }, [session.role]);

  useEffect(() => {
    void loadModerators();
  }, [loadModerators, refreshNonce]);

  if (session.role !== 'owner') {
    return (
      <Card surface="surface" padding="lg" className="border-[var(--orb-danger)]/40">
        <div className="flex items-start gap-3">
          <Icon icon={Lock} size="lg" tone="danger" />
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-[var(--orb-text-primary)]">
              Yalnızca Platform Sahibine Açık Bölüm
            </h3>
            <p className="text-xs text-[var(--orb-text-muted)]">
              Moderatör atama, yetki yükseltme veya diğer moderatörlerin yetkilerini değiştirme
              işlemleri kesinlikle yalnızca doğrulanmış Platform Sahibi tarafından yapılabilir.
            </p>
          </div>
        </div>
      </Card>
    );
  }

  const openCreateModal = () => {
    setLookupInput('');
    setTargetUser(null);
    setModEmail('');
    setModActive(true);
    setModPerms(createEmptyModeratorPermissions());
    setModNote('');
    setEditorOpen(true);
  };

  const openEditModal = (mod: PlatformModeratorRecord) => {
    setTargetUser({
      uid: mod.uid,
      username: mod.username,
      displayName: mod.displayName,
      avatarId: mod.avatarId || 'eclipse',
      status: 'online',
      bio: '',
      customStatus: '',
      betaCohort: 'open_beta',
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    });
    setLookupInput(mod.username || mod.uid);
    setModEmail(mod.email);
    setModActive(mod.active);
    setModPerms({ ...mod.permissions });
    setModNote(mod.note || '');
    setEditorOpen(true);
  };

  const handleLookup = async () => {
    if (!lookupInput.trim()) return;
    setLookupBusy(true);
    try {
      const found = await lookupUserForModeratorAssignment(lookupInput.trim());
      if (!found) {
        toast({
          tone: 'warning',
          title: 'Kullanıcı bulunamadı',
          description: 'Lütfen geçerli bir @kullanıcı_adı veya UID girin.',
        });
        setTargetUser(null);
        return;
      }
      if (found.uid === session.uid) {
        toast({
          tone: 'warning',
          title: 'Platform Sahibi hesabı seçilemez',
          description: 'Platform Sahibi zaten tüm yetkilere sahiptir.',
        });
        return;
      }
      setTargetUser(found);
      toast({ tone: 'success', title: `Kullanıcı bulundu: ${found.displayName}` });
    } catch (err) {
      toast({
        tone: 'danger',
        title: 'Arama hatası',
        description: err instanceof Error ? err.message : 'Kullanıcı sorgulanamadı.',
      });
    } finally {
      setLookupBusy(false);
    }
  };

  const handleSaveModerator = async () => {
    if (!targetUser) {
      toast({ tone: 'warning', title: 'Önce kullanıcı arayıp seçin.' });
      return;
    }
    if (!modEmail.trim() || !modEmail.includes('@')) {
      toast({ tone: 'warning', title: 'Geçerli bir moderatör e-postası girin.' });
      return;
    }
    setSaving(true);
    try {
      await upsertPlatformModerator({
        session,
        targetUser,
        email: modEmail.trim(),
        active: modActive,
        permissions: modPerms,
        note: modNote.trim(),
      });
      toast({
        tone: 'success',
        title: 'Moderatör yetkileri kaydedildi',
        description: `${targetUser.displayName} (@${targetUser.username}) güncellendi.`,
      });
      setEditorOpen(false);
      await loadModerators();
    } catch (err) {
      toast({
        tone: 'danger',
        title: 'Moderatör kaydedilemedi',
        description: err instanceof Error ? err.message : 'İşlem başarısız.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmRevoke = async () => {
    if (!revokeTarget) return;
    setRevoking(true);
    try {
      await removePlatformModerator(session, revokeTarget.uid, revokeTarget.displayName);
      toast({
        tone: 'success',
        title: 'Moderatör yetkisi kaldırıldı',
        description: `${revokeTarget.displayName} artık yönetim paneline erişemez.`,
      });
      setRevokeTarget(null);
      await loadModerators();
    } catch (err) {
      toast({
        tone: 'danger',
        title: 'Moderatör kaldırılamadı',
        description: err instanceof Error ? err.message : 'İşlem başarısız.',
      });
    } finally {
      setRevoking(false);
    }
  };

  const applyPreset = (preset: 'support' | 'senior' | 'clear') => {
    const next = createEmptyModeratorPermissions();
    if (preset === 'support') {
      next.viewOverview = true;
      next.viewUsers = true;
      next.warnUsers = true;
      next.viewReports = true;
      next.resolveReports = true;
    } else if (preset === 'senior') {
      next.viewOverview = true;
      next.viewUsers = true;
      next.warnUsers = true;
      next.suspendUsers = true;
      next.banUsers = true;
      next.revokeSanctions = true;
      next.viewReports = true;
      next.resolveReports = true;
      next.viewServers = true;
      next.kickMembers = true;
      next.viewAuditLogs = true;
    }
    setModPerms(next);
  };

  return (
    <div className="space-y-4">
      <Card surface="surface" padding="md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Icon icon={ShieldCheck} size="sm" tone="accent" />
              <h2 className="text-sm font-bold text-[var(--orb-text-primary)]">
                Platform Moderatörleri & Ayrıntılı Yetki Kontrolü
              </h2>
            </div>
            <p className="text-xs text-[var(--orb-text-muted)]">
              Her moderatör yalnızca kendisine açıkça tanımlanan yetkileri kullanabilir. Kalıcı
              hesap silme ve moderatör yönetimi hiçbir zaman moderatörlere devredilmez.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button variant="secondary" size="sm" leftIcon={RefreshCw} onClick={() => void loadModerators()}>
              Yenile
            </Button>
            <Button variant="primary" size="sm" leftIcon={Plus} onClick={openCreateModal}>
              Moderatör Ekle
            </Button>
          </div>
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
      ) : moderators.length === 0 ? (
        <Card surface="surface" padding="lg" className="text-center space-y-2">
          <p className="text-sm font-semibold text-[var(--orb-text-primary)]">
            Henüz atanmış moderatör yok
          </p>
          <p className="text-xs text-[var(--orb-text-muted)]">
            İhtiyaç duyduğunuz ekip üyelerine özel izin profilleriyle moderatör yetkisi verebilirsiniz.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {moderators.map((mod) => {
            const enabledCount = Object.values(mod.permissions).filter(Boolean).length;
            return (
              <Card key={mod.uid} surface="surface" padding="md" className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <OrbitAvatar
                      avatarId={mod.avatarId || 'eclipse'}
                      displayName={mod.displayName}
                      size="md"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-[var(--orb-text-primary)] truncate">
                          {mod.displayName}
                        </span>
                        <Badge tone={mod.active ? 'success' : 'warning'} size="sm">
                          {mod.active ? 'Aktif' : 'Duraklatıldı'}
                        </Badge>
                      </div>
                      <p className="text-xs text-[var(--orb-text-muted)] truncate">
                        @{mod.username} • {mod.email}
                      </p>
                      <p className="text-[11px] text-[var(--orb-text-subtle)]">
                        {enabledCount} aktif yetki • Güncelleme: {formatAdminTimestamp(mod.updatedAtMs)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button variant="secondary" size="sm" onClick={() => openEditModal(mod)}>
                      Yetkiler
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      leftIcon={Trash2}
                      onClick={() => setRevokeTarget(mod)}
                    >
                      Kaldır
                    </Button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {PLATFORM_MODERATOR_PERMISSION_META.filter((m) => mod.permissions[m.key]).map(
                    (meta) => (
                      <Badge key={meta.key} tone={meta.risk === 'high' ? 'warning' : 'neutral'} size="sm">
                        {meta.label}
                      </Badge>
                    )
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create / Edit Moderator Modal */}
      <Modal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        size="xl"
        title={targetUser ? `Moderatör Yetkilendirme — ${targetUser.displayName}` : 'Yeni Moderatör Ekle'}
        description="Moderatör erişimi Firestore güvenlik kuralları ve sunucu API katmanında ayrı ayrı doğrulanır."
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setEditorOpen(false)}>
              Vazgeç
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={saving}
              disabled={!targetUser || !modEmail.trim()}
              onClick={() => void handleSaveModerator()}
            >
              Yetkileri Kaydet
            </Button>
          </>
        }
      >
        <div className="space-y-5">
          {/* User Lookup */}
          <Card surface="dock" padding="md" className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-end gap-2">
              <div className="flex-1">
                <Input
                  label="Kullanıcı Ara (@kullanici_adi veya UID)"
                  placeholder="ör. ahmet veya Firebase UID"
                  leftIcon={Search}
                  value={lookupInput}
                  onChange={(e) => setLookupInput(e.target.value)}
                />
              </div>
              <Button
                variant="secondary"
                size="md"
                loading={lookupBusy}
                onClick={() => void handleLookup()}
              >
                Kullanıcıyı Bul
              </Button>
            </div>

            {targetUser && (
              <div className="flex items-center gap-3 pt-1">
                <OrbitAvatar
                  avatarId={targetUser.avatarId}
                  customUrl={targetUser.customAvatarUrl}
                  displayName={targetUser.displayName}
                  size="sm"
                />
                <div className="text-xs">
                  <div className="flex items-center gap-1.5 font-semibold text-[var(--orb-text-primary)]">
                    <Icon icon={UserCheck} size="xs" tone="success" />
                    <span>
                      {targetUser.displayName} (@{targetUser.username})
                    </span>
                  </div>
                  <p className="text-[11px] font-mono text-[var(--orb-text-muted)]">
                    UID: {targetUser.uid}
                  </p>
                </div>
              </div>
            )}
          </Card>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Moderatör Doğrulanmış E-posta Adresi"
              type="email"
              placeholder="moderator@ornek.com"
              value={modEmail}
              onChange={(e) => setModEmail(e.target.value)}
              hint="Yalnızca doğrulanmış e-posta eşleşmesi ile giriş kabul edilir."
            />
            <div className="rounded-[var(--orb-radius-lg)] border border-[var(--orb-border-subtle)] bg-[var(--orb-bg-dock)] overflow-hidden flex items-center">
              <Switch
                label="Moderatör Erişimi Aktif"
                description="Kapatıldığında panel erişimi anında durdurulur."
                checked={modActive}
                onChange={setModActive}
              />
            </div>
          </div>

          {/* Preset shortcuts */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-[var(--orb-text-primary)] flex items-center gap-1.5">
              <Icon icon={Shield} size="sm" tone="accent" />
              Ayrıntılı Yetki Matrisi
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" size="sm" onClick={() => applyPreset('support')}>
                Destek Moderatörü Şablonu
              </Button>
              <Button variant="secondary" size="sm" onClick={() => applyPreset('senior')}>
                Kıdemli Moderatör Şablonu
              </Button>
              <Button variant="ghost" size="sm" onClick={() => applyPreset('clear')}>
                Tümünü Temizle
              </Button>
            </div>
          </div>

          {/* Grouped Permission Checkboxes */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {(['users', 'moderation', 'servers', 'platform'] as const).map((grp) => (
              <Card key={grp} surface="dock" padding="md" className="space-y-1">
                <h4 className="text-xs font-bold uppercase tracking-wide text-[var(--orb-text-muted)] pb-1 border-b border-[var(--orb-divider)]">
                  {GROUP_LABELS[grp]}
                </h4>
                <div className="divide-y divide-[var(--orb-divider)]">
                  {PLATFORM_MODERATOR_PERMISSION_META.filter((m) => m.group === grp).map((meta) => (
                    <Checkbox
                      key={meta.key}
                      checked={Boolean(modPerms[meta.key])}
                      onCheckedChange={(checked) =>
                        setModPerms((prev) => ({ ...prev, [meta.key]: checked }))
                      }
                      label={
                        <span className="inline-flex items-center gap-2">
                          <span>{meta.label}</span>
                          {meta.risk === 'high' && (
                            <Badge tone="warning" size="sm">
                              Yüksek Etki
                            </Badge>
                          )}
                        </span>
                      }
                      description={meta.description}
                    />
                  ))}
                </div>
              </Card>
            ))}
          </div>

          <Textarea
            label="Atama Notu (İsteğe Bağlı)"
            placeholder="Sorumluluk alanı veya görev notu..."
            value={modNote}
            onChange={(e) => setModNote(e.target.value)}
            rows={2}
          />
        </div>
      </Modal>

      {/* Revoke Moderator Confirmation */}
      <Modal
        open={Boolean(revokeTarget)}
        onClose={() => setRevokeTarget(null)}
        size="sm"
        title="Moderatör Yetkisini Kaldır"
        description={
          revokeTarget
            ? `${revokeTarget.displayName} (@${revokeTarget.username}) artık ORBIT Yönetim Paneli erişimine sahip olmayacak.`
            : undefined
        }
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setRevokeTarget(null)}>
              Vazgeç
            </Button>
            <Button
              variant="danger"
              size="sm"
              loading={revoking}
              onClick={() => void handleConfirmRevoke()}
            >
              Yetkiyi Kaldır
            </Button>
          </>
        }
      >
        <p className="text-xs text-[var(--orb-text-muted)]">
          Bu işlem yalnızca moderatör yetkisini kaldırır; kullanıcının normal ORBIT hesabı korunur ve
          işlem denetim kaydına yazılır.
        </p>
      </Modal>
    </div>
  );
}
