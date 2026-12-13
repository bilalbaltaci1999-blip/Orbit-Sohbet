import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Crown,
  Plus,
  Search,
  Shield,
  Trash2,
} from 'lucide-react';
import {
  Button,
  Icon,
  Input,
  Modal,
  ScrollArea,
  Switch,
  Tabs,
} from '../../design-system';
import {
  assignMemberRoles,
  createServerRole,
  deleteServerRole,
  ensureDefaultServerRoles,
  updateServerRole,
} from '../../lib/orbitFirestore';
import {
  canManageTargetRole,
  getHighestMemberRole,
  ORBIT_PERMISSION_META,
  ROLE_COLOR_PRESETS,
} from '../../lib/orbitPermissions';
import type {
  OrbitPermissionKey,
  OrbitServer,
  ServerMemberItem,
  ServerRoleItem,
  UserPublicProfile,
} from '../../lib/orbitTypes';
import { OrbitAvatar } from '../OrbitBrand';

export function RoleManagerModal({
  open,
  initialRoleId,
  initialTab = 'roles',
  server,
  profile,
  roles,
  members,
  canManageRoles,
  onClose,
  onToast,
}: {
  open: boolean;
  initialRoleId?: string | null;
  initialTab?: 'roles' | 'members';
  server: OrbitServer | null;
  profile: UserPublicProfile;
  roles: ServerRoleItem[];
  members: ServerMemberItem[];
  canManageRoles: boolean;
  onClose: () => void;
  onToast: (msg: string) => void;
}) {
  const [tab, setTab] = useState<'roles' | 'members'>(initialTab);
  const [selectedRoleId, setSelectedRoleId] = useState<string>(initialRoleId || 'role-everyone');
  const [roleName, setRoleName] = useState('');
  const [roleColor, setRoleColor] = useState<string>(ROLE_COLOR_PRESETS[1]);
  const [rolePosition, setRolePosition] = useState(1);
  const [roleHoist, setRoleHoist] = useState(false);
  const [roleMentionable, setRoleMentionable] = useState(true);
  const [rolePermissions, setRolePermissions] = useState<OrbitPermissionKey[]>([]);
  const [busy, setBusy] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    if (initialRoleId) {
      setSelectedRoleId(initialRoleId);
    }
  }, [open, initialRoleId, initialTab]);

  const sortedRoles = useMemo(
    () => [...roles].sort((a, b) => b.position - a.position),
    [roles]
  );

  const actorMember = useMemo(
    () => members.find((m) => m.uid === profile.uid) || null,
    [members, profile.uid]
  );
  const actorIsOwner = Boolean(server && server.ownerUid === profile.uid);
  const actorHighestPos = useMemo(
    () => getHighestMemberRole(actorMember, roles)?.position ?? 0,
    [actorMember, roles]
  );

  useEffect(() => {
    if (!open || !server?.id) return;
    if (canManageRoles && roles.length === 0) {
      void ensureDefaultServerRoles(server.id).catch(() => {
        // ignore if non-admin
      });
    }
  }, [open, server?.id, canManageRoles, roles.length]);

  const activeRole = useMemo(
    () => sortedRoles.find((r) => r.id === selectedRoleId) || sortedRoles[0] || null,
    [sortedRoles, selectedRoleId]
  );

  useEffect(() => {
    if (!open || !activeRole) return;
    setSelectedRoleId(activeRole.id);
    setRoleName(activeRole.name);
    setRoleColor(activeRole.color || ROLE_COLOR_PRESETS[0]);
    setRolePosition(activeRole.position);
    setRoleHoist(Boolean(activeRole.hoist));
    setRoleMentionable(Boolean(activeRole.mentionable));
    setRolePermissions([...activeRole.permissions]);
    setError(null);
  }, [open, activeRole?.id]);

  if (!open || !server) return null;

  const canEditSelected = Boolean(
    canManageRoles &&
      activeRole &&
      (activeRole.isDefault
        ? actorIsOwner || canManageRoles
        : canManageTargetRole(actorIsOwner, actorHighestPos, activeRole))
  );

  const handleTogglePerm = (perm: OrbitPermissionKey) => {
    if (!canEditSelected) return;
    setRolePermissions((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]
    );
  };

  const handleCreateRole = async () => {
    if (!canManageRoles || busy) return;
    setBusy(true);
    setError(null);
    try {
      const nextPos = Math.max(
        1,
        Math.min(490, (sortedRoles.find((r) => !r.isDefault)?.position || 5) + 1)
      );
      const createdId = await createServerRole({
        serverId: server.id,
        name: 'Yeni Rol',
        color: ROLE_COLOR_PRESETS[(roles.length + 1) % ROLE_COLOR_PRESETS.length],
        position: actorIsOwner ? nextPos : Math.max(1, actorHighestPos - 1),
        permissions: ['viewChannel', 'sendMessages'],
        mentionable: true,
        hoist: true,
      });
      setSelectedRoleId(createdId);
      onToast('Yeni rol oluşturuldu.');
    } catch {
      setError('Rol oluşturulamadı.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRole || !canEditSelected || busy) return;
    if (!roleName.trim()) {
      setError('Rol adı boş olamaz.');
      return;
    }
    const maxAllowedPos = actorIsOwner ? 499 : Math.max(1, actorHighestPos - 1);
    const parsedPos = Number(rolePosition);
    const safePos = activeRole.isDefault
      ? 0
      : Math.max(1, Math.min(maxAllowedPos, Number.isFinite(parsedPos) && parsedPos >= 1 ? Math.round(parsedPos) : 1));
    setBusy(true);
    setError(null);
    try {
      await updateServerRole({
        serverId: server.id,
        roleId: activeRole.id,
        name: activeRole.isDefault ? '@herkes' : roleName.trim(),
        color: roleColor,
        position: safePos,
        permissions: rolePermissions,
        mentionable: roleMentionable,
        hoist: activeRole.isDefault ? false : roleHoist,
      });
      setRolePosition(safePos);
      onToast(`${activeRole.isDefault ? '@herkes' : roleName.trim()} rolü kaydedildi.`);
    } catch {
      setError('Rol değişiklikleri kaydedilemedi.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteRole = async () => {
    if (!activeRole || activeRole.isDefault || !canEditSelected || busy) return;
    setBusy(true);
    setError(null);
    try {
      await deleteServerRole(server.id, activeRole.id);
      setSelectedRoleId('role-everyone');
      onToast(`${activeRole.name} rolü silindi.`);
    } catch {
      setError('Rol silinemedi.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleMemberRole = async (member: ServerMemberItem, role: ServerRoleItem) => {
    if (!canManageRoles || busy) return;
    const isTargetOwner = member.uid === server.ownerUid || member.role === 'owner';
    if (isTargetOwner && !actorIsOwner) return;
    if (!canManageTargetRole(actorIsOwner, actorHighestPos, role)) return;
    const currentIds = member.roleIds || [];
    const nextIds = currentIds.includes(role.id)
      ? currentIds.filter((id) => id !== role.id)
      : [...currentIds, role.id];
    setBusy(true);
    try {
      await assignMemberRoles({
        serverId: server.id,
        targetUid: member.uid,
        roleIds: nextIds,
        allRoles: roles,
        isTargetOwner: member.uid === server.ownerUid || member.role === 'owner',
      });
      onToast(`${member.displayName} rolleri güncellendi.`);
    } catch {
      onToast('Üye rolü güncellenemedi.');
    } finally {
      setBusy(false);
    }
  };

  const filteredMembers = members.filter(
    (m) =>
      !memberSearch.trim() ||
      m.displayName.toLowerCase().includes(memberSearch.toLowerCase()) ||
      m.username.toLowerCase().includes(memberSearch.toLowerCase())
  );

  const assignableRoles = sortedRoles.filter((r) => !r.isDefault);

  return (
    <Modal
      open={Boolean(open && server)}
      onClose={onClose}
      size="xl"
      bodyClassName="p-0 overflow-hidden flex-1 min-h-0 flex flex-col"
      title={
        <span className="inline-flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-[var(--orb-radius-lg)] bg-[var(--orb-accent-soft)] flex items-center justify-center shrink-0">
            <Icon icon={Shield} size="md" tone="accent" />
          </span>
          <span>Roller &amp; İzin Yöneticisi</span>
        </span>
      }
      description={server.name}
      headerActions={
        <Tabs
          variant="segmented"
          ariaLabel="Rol yöneticisi sekmeleri"
          value={tab}
          onChange={(id) => setTab(id as 'roles' | 'members')}
          className="space-y-0"
          items={[
            { id: 'roles', label: 'Roller', badge: roles.length },
            { id: 'members', label: 'Üyeler', badge: members.length },
          ]}
        />
      }
    >
      {!canManageRoles && (
        <div className="mx-5 mt-3 rounded-[var(--orb-radius-md)] border border-[var(--orb-border-subtle)] bg-[var(--orb-bg-dock)] p-3 text-xs text-[var(--orb-text-muted)] flex items-center gap-2 shrink-0">
          <Icon icon={Shield} size="sm" tone="muted" />
          <span>
            Yalnızca görüntüleme modu — rol veya üye izinlerini değiştirmek için Rolleri Yönet izni gerekir.
          </span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mx-5 mt-3 rounded-[var(--orb-radius-md)] border border-[var(--orb-danger)] bg-[var(--orb-danger-soft)] p-3 text-xs text-[var(--orb-danger-text)] flex items-center gap-2 shrink-0"
        >
          <Icon icon={AlertCircle} size="sm" tone="danger" />
          <span>{error}</span>
        </div>
      )}

      {tab === 'roles' ? (
        <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
          {/* Role List Column */}
          <ScrollArea className="w-full md:w-64 border-b md:border-b-0 md:border-r border-[var(--orb-divider)] p-3 flex flex-col gap-2 shrink-0 max-h-48 md:max-h-none bg-[var(--orb-bg-dock)]">
            {canManageRoles && (
              <Button
                variant="primary"
                size="sm"
                fullWidth
                leftIcon={Plus}
                disabled={busy}
                onClick={() => void handleCreateRole()}
              >
                Yeni Rol Oluştur
              </Button>
            )}

            <div className="space-y-1">
              {sortedRoles.map((r) => {
                const count = r.isDefault
                  ? members.length
                  : members.filter((m) => m.roleIds?.includes(r.id)).length;
                const selected = activeRole?.id === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setSelectedRoleId(r.id)}
                    className={`min-h-[44px] sm:min-h-[36px] w-full px-3 py-2 rounded-[var(--orb-radius-md)] text-left flex items-center justify-between gap-2 text-xs font-semibold cursor-pointer transition-colors ${
                      selected
                        ? 'bg-[var(--orb-bg-active)] text-[var(--orb-text-primary)]'
                        : 'text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] hover:bg-[var(--orb-bg-hover)]'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: r.color }}
                        aria-hidden="true"
                      />
                      <span className="truncate">{r.name}</span>
                    </span>
                    <span className="text-[11px] text-[var(--orb-text-muted)] tabular-nums shrink-0">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </ScrollArea>

          {/* Role Editor Column */}
          <ScrollArea className="flex-1 min-h-0">
            <form onSubmit={handleSaveRole} className="p-5 space-y-5">
              {!activeRole ? (
                <p className="text-sm text-[var(--orb-text-muted)] py-12 text-center">
                  Henüz rol oluşturulmamış.
                </p>
              ) : (
                <>
                  {!canEditSelected && (
                    <div className="rounded-[var(--orb-radius-lg)] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] px-3.5 py-2.5 text-xs text-[var(--orb-text-muted)]">
                      {!canManageRoles
                        ? 'Rol izinlerini yalnızca rol yönetimi yetkisine sahip üyeler düzenleyebilir.'
                        : 'Bu rol senin en yüksek rolünden yukarıda veya eşit seviyede olduğu için düzenlenemez.'}
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-[var(--orb-text-muted)]">
                        Düzenlenen Rol
                      </p>
                      <h3
                        className="text-lg font-bold flex items-center gap-2 mt-0.5"
                        style={{ color: roleColor }}
                      >
                        <span>
                          {activeRole.isDefault ? '@herkes' : roleName || activeRole.name}
                        </span>
                        {activeRole.isDefault && (
                          <span className="text-[11px] font-medium text-[var(--orb-text-muted)]">
                            (Varsayılan)
                          </span>
                        )}
                      </h3>
                    </div>

                    {canEditSelected && !activeRole.isDefault && (
                      <Button
                        type="button"
                        variant="danger"
                        size="sm"
                        leftIcon={Trash2}
                        disabled={busy}
                        onClick={() => void handleDeleteRole()}
                        className="self-start"
                      >
                        Rolü Sil
                      </Button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Input
                      label="Rol Adı"
                      type="text"
                      maxLength={32}
                      disabled={!canEditSelected || activeRole.isDefault}
                      value={roleName}
                      onChange={(e) => setRoleName(e.target.value)}
                    />

                    <Input
                      label="Öncelik Sırası (0–499)"
                      type="number"
                      min={activeRole.isDefault ? 0 : 1}
                      max={actorIsOwner ? 499 : Math.max(1, actorHighestPos - 1)}
                      disabled={!canEditSelected || activeRole.isDefault}
                      value={rolePosition}
                      onChange={(e) => {
                        const raw = e.target.value;
                        if (raw === '') {
                          setRolePosition(0);
                          return;
                        }
                        const n = Number(raw);
                        if (Number.isFinite(n)) setRolePosition(n);
                      }}
                      className="tabular-nums"
                    />
                  </div>

                  {/* Color Swatches */}
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-[var(--orb-text-muted)]">
                      Rol Rengi
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {ROLE_COLOR_PRESETS.map((c) => {
                        const selected = roleColor.toUpperCase() === c.toUpperCase();
                        return (
                          <button
                            key={c}
                            type="button"
                            disabled={!canEditSelected}
                            onClick={() => setRoleColor(c)}
                            aria-label={`Renk ${c}`}
                            aria-pressed={selected}
                            className={`w-8 h-8 rounded-[var(--orb-radius-md)] flex items-center justify-center cursor-pointer transition-transform disabled:opacity-50 ${
                              selected
                                ? 'ring-2 ring-[var(--orb-text-primary)] scale-110'
                                : 'opacity-85 hover:opacity-100'
                            }`}
                            style={{ backgroundColor: c }}
                          >
                            {selected && (
                              <Icon icon={Check} size="sm" tone="onAccent" className="drop-shadow" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Display toggles */}
                  {!activeRole.isDefault && (
                    <div className="bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] rounded-[var(--orb-radius-xl)] divide-y divide-[var(--orb-divider)] overflow-hidden">
                      <Switch
                        label="Üye Listesinde Ayrı Göster"
                        description="Bu role sahip üyeler sağ panelde kendi başlığı altında gruplanır."
                        checked={roleHoist}
                        disabled={!canEditSelected}
                        onChange={setRoleHoist}
                      />
                      <Switch
                        label="@Bahsedilebilir Rol"
                        description="Üyeler sohbet içinde bu rolden bahsedebilir."
                        checked={roleMentionable}
                        disabled={!canEditSelected}
                        onChange={setRoleMentionable}
                      />
                    </div>
                  )}

                  {/* Permission Matrix */}
                  <div className="space-y-4">
                    <div className="flex items-center justify-between px-1">
                      <p className="text-xs font-semibold text-[var(--orb-text-muted)]">
                        İzinler ({rolePermissions.length}/{ORBIT_PERMISSION_META.length})
                      </p>
                    </div>

                    {(['server', 'channel'] as const).map((cat) => {
                      const groupPerms = ORBIT_PERMISSION_META.filter((p) => p.category === cat);
                      return (
                        <div key={cat} className="space-y-1.5">
                          <p className="px-1 text-[11px] font-semibold text-[var(--orb-text-muted)]">
                            {cat === 'server' ? 'Sunucu İzinleri' : 'Kanal ve Mesaj İzinleri'}
                          </p>
                          <div className="bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] rounded-[var(--orb-radius-xl)] divide-y divide-[var(--orb-divider)] overflow-hidden">
                            {groupPerms.map((perm) => {
                              const enabled = rolePermissions.includes(perm.key);
                              return (
                                <Switch
                                  key={perm.key}
                                  label={perm.label}
                                  description={perm.description}
                                  checked={enabled}
                                  disabled={!canEditSelected}
                                  onChange={() => handleTogglePerm(perm.key)}
                                />
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {canEditSelected && (
                    <div className="pt-2 flex justify-end">
                      <Button type="submit" variant="primary" loading={busy}>
                        {busy ? 'Kaydediliyor...' : 'Rol Değişikliklerini Kaydet'}
                      </Button>
                    </div>
                  )}
                </>
              )}
            </form>
          </ScrollArea>
        </div>
      ) : (
        /* MEMBERS ROLE ASSIGNMENT TAB */
        <ScrollArea className="flex-1 min-h-0">
          <div className="p-5 space-y-4">
            <Input
              leftIcon={Search}
              value={memberSearch}
              onChange={(e) => setMemberSearch(e.target.value)}
              placeholder="Üye adı veya @kullanıcı_adı ile ara..."
              aria-label="Üye ara"
            />

            <div className="bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] rounded-[var(--orb-radius-xl)] divide-y divide-[var(--orb-divider)] overflow-hidden">
              {filteredMembers.length === 0 ? (
                <p className="py-10 text-center text-xs text-[var(--orb-text-muted)]">
                  Aramayla eşleşen üye bulunamadı.
                </p>
              ) : (
                filteredMembers.map((m) => {
                  const isMemberOwner = m.uid === server.ownerUid || m.role === 'owner';
                  const memberRoleIds = m.roleIds || [];
                  return (
                    <div key={m.uid} className="p-4 space-y-2.5">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <OrbitAvatar
                            avatarId={m.serverAvatarId || m.avatarId}
                            customUrl={
                              m.serverAvatarUrl ||
                              m.customAvatarUrl ||
                              (m.uid === profile.uid ? profile.customAvatarUrl : undefined)
                            }
                            displayName={m.nickname || m.displayName}
                            size="sm"
                            frame={m.avatarFrame}
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[var(--orb-text-primary)] truncate flex items-center gap-1.5">
                              <span className="truncate">{m.nickname || m.displayName}</span>
                              {isMemberOwner && (
                                <Icon icon={Crown} size="sm" tone="warning" label="Sunucu Sahibi" />
                              )}
                            </p>
                            <p className="text-xs text-[var(--orb-text-muted)] truncate">
                              @{m.username}
                            </p>
                          </div>
                        </div>
                        <span className="text-[11px] text-[var(--orb-text-muted)] tabular-nums shrink-0">
                          {memberRoleIds.length} rol
                        </span>
                      </div>

                      {assignableRoles.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {assignableRoles.map((r) => {
                            const has = memberRoleIds.includes(r.id);
                            const allowed =
                              canManageRoles &&
                              (!isMemberOwner || actorIsOwner) &&
                              canManageTargetRole(actorIsOwner, actorHighestPos, r);
                            return (
                              <button
                                key={r.id}
                                type="button"
                                disabled={!allowed || busy}
                                aria-pressed={has}
                                onClick={() => void handleToggleMemberRole(m, r)}
                                className={`min-h-[36px] px-2.5 py-1 rounded-[var(--orb-radius-md)] text-xs font-medium inline-flex items-center gap-1.5 border transition-colors cursor-pointer disabled:opacity-50 ${
                                  has
                                    ? 'bg-[var(--orb-bg-active)] border-[var(--orb-border-strong)] text-[var(--orb-text-primary)]'
                                    : 'border-[var(--orb-border-subtle)] text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] hover:bg-[var(--orb-bg-hover)]'
                                }`}
                              >
                                <span
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{ backgroundColor: r.color }}
                                  aria-hidden="true"
                                />
                                <span>{r.name}</span>
                                {has && <Icon icon={Check} size="xs" tone="success" />}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </ScrollArea>
      )}
    </Modal>
  );
}
