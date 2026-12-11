import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Crown,
  LogOut,
  Search,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import { Badge, Button, Input, Modal, ScrollArea } from '../../design-system';
import { compressAvatarFileToDataUrl } from '../../lib/orbitMediaUtils';
import {
  ORBIT_STATUS_META,
  SERVER_ICON_PRESETS,
  type GroupChatItem,
  type OrbitPresenceStatus,
  type UserPublicProfile,
} from '../../lib/orbitTypes';
import {
  validateGroupChatName,
  validateGroupMemberUids,
} from '../../lib/orbitValidation';
import { OrbitAvatar } from '../OrbitBrand';

export interface GroupChatModalProps {
  open: boolean;
  mode: 'create' | 'manage';
  selfProfile: UserPublicProfile;
  friends: UserPublicProfile[];
  liveStatusByUid?: Record<string, OrbitPresenceStatus>;
  group?: GroupChatItem | null;
  onClose: () => void;
  onCreateGroup?: (input: {
    name: string;
    members: UserPublicProfile[];
    iconColor: string;
    photoUrl?: string;
  }) => Promise<void>;
  onUpdateGroupInfo?: (input: {
    groupId: string;
    name: string;
    iconColor: string;
    photoUrl?: string;
  }) => Promise<void>;
  onAddMembers?: (group: GroupChatItem, newMembers: UserPublicProfile[]) => Promise<void>;
  onRemoveMember?: (group: GroupChatItem, targetUid: string) => Promise<void>;
  onLeaveGroup?: (group: GroupChatItem) => Promise<void>;
}

export function GroupChatModal({
  open,
  mode,
  selfProfile,
  friends,
  liveStatusByUid = {},
  group,
  onClose,
  onCreateGroup,
  onUpdateGroupInfo,
  onAddMembers,
  onRemoveMember,
  onLeaveGroup,
}: GroupChatModalProps) {
  const [name, setName] = useState('');
  const [iconColor, setIconColor] = useState<string>(SERVER_ICON_PRESETS[0].id);
  const [photoUrl, setPhotoUrl] = useState('');
  const [selectedUids, setSelectedUids] = useState<string[]>([]);
  const [friendSearch, setFriendSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setConfirmLeave(false);
    setFriendSearch('');
    if (mode === 'manage' && group) {
      setName(group.name);
      setIconColor(group.iconColor || SERVER_ICON_PRESETS[0].id);
      setPhotoUrl(group.photoUrl || '');
      setSelectedUids([]);
    } else {
      setName('');
      setIconColor(SERVER_ICON_PRESETS[0].id);
      setPhotoUrl('');
      setSelectedUids([]);
    }
  }, [open, mode, group]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    try {
      const encoded = await compressAvatarFileToDataUrl(file);
      setPhotoUrl(encoded);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Grup fotoğrafı yüklenemedi.');
    }
  };

  const existingMemberSet = useMemo(
    () => new Set(group?.memberUids || []),
    [group?.memberUids]
  );

  const filteredFriends = useMemo(() => {
    const q = friendSearch.trim().toLowerCase();
    return friends.filter((f) => {
      if (mode === 'manage' && existingMemberSet.has(f.uid)) return false;
      if (!q) return true;
      return (
        f.displayName.toLowerCase().includes(q) ||
        f.username.toLowerCase().includes(q)
      );
    });
  }, [friends, friendSearch, mode, existingMemberSet]);

  const toggleFriend = (uid: string) => {
    setSelectedUids((prev) => {
      if (prev.includes(uid)) return prev.filter((id) => id !== uid);
      const maxAddable = mode === 'manage' && group ? 25 - group.memberUids.length : 24;
      if (prev.length >= maxAddable) return prev;
      return [...prev, uid];
    });
  };

  const handleSubmitCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onCreateGroup) return;
    setError(null);
    const nameErr = validateGroupChatName(name);
    if (nameErr) {
      setError(nameErr);
      return;
    }
    const members = friends.filter((f) => selectedUids.includes(f.uid));
    const memberErr = validateGroupMemberUids([selfProfile.uid, ...members.map((m) => m.uid)]);
    if (memberErr) {
      setError(memberErr);
      return;
    }
    setBusy(true);
    try {
      await onCreateGroup({
        name: name.trim(),
        members,
        iconColor,
        photoUrl,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Grup oluşturulamadı.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveInfo = async () => {
    if (!group || !onUpdateGroupInfo) return;
    setError(null);
    const nameErr = validateGroupChatName(name);
    if (nameErr) {
      setError(nameErr);
      return;
    }
    setBusy(true);
    try {
      await onUpdateGroupInfo({
        groupId: group.id,
        name: name.trim(),
        iconColor,
        photoUrl,
      });
      if (selectedUids.length > 0 && onAddMembers) {
        const toAdd = friends.filter((f) => selectedUids.includes(f.uid));
        if (toAdd.length > 0) {
          await onAddMembers(group, toAdd);
          setSelectedUids([]);
        }
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Grup bilgileri güncellenemedi.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddSelectedOnly = async () => {
    if (!group || !onAddMembers || selectedUids.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const toAdd = friends.filter((f) => selectedUids.includes(f.uid));
      await onAddMembers(group, toAdd);
      setSelectedUids([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Üyeler eklenemedi.');
    } finally {
      setBusy(false);
    }
  };

  const isOwner = mode === 'manage' && group?.ownerUid === selfProfile.uid;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={mode === 'create' ? 'Yeni Grup Sohbeti Oluştur' : `${group?.name || 'Grup'} · Grup Ayarları`}
      description={
        mode === 'create'
          ? 'Arkadaşlarınla en fazla 25 kişilik özel grup sohbeti başlat.'
          : `${group?.memberUids.length || 0} / 25 üye`
      }
      size="md"
    >
      <div className="space-y-4">
        {/* Group Photo & Name */}
        <div className="flex flex-col sm:flex-row items-center gap-3.5">
          <div className="relative shrink-0">
            <div
              className={`w-16 h-16 rounded-2xl bg-gradient-to-br ${iconColor} flex items-center justify-center text-white font-bold text-lg overflow-hidden border border-[var(--orb-border-subtle)]`}
            >
              {photoUrl ? (
                <img src={photoUrl} alt="Grup fotoğrafı" className="w-full h-full object-cover" />
              ) : (
                (name.trim().slice(0, 2) || 'GR').toUpperCase()
              )}
            </div>
            {(mode === 'create' || isOwner) && (
              <>
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  title="Grup fotoğrafı seç (GIF destekli)"
                  className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full bg-[var(--orb-accent)] text-white flex items-center justify-center shadow cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>

          <div className="flex-1 w-full space-y-2">
            <Input
              label="Grup Adı"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={48}
              disabled={mode === 'manage' && !isOwner}
              placeholder="Örn. Gece Tayfası"
            />
            {(mode === 'create' || isOwner) && (
              <div className="flex items-center gap-1.5 flex-wrap">
                {SERVER_ICON_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setIconColor(preset.id)}
                    title={preset.label}
                    className={`w-5 h-5 rounded-full bg-gradient-to-br ${preset.id} cursor-pointer ${
                      iconColor === preset.id ? 'ring-2 ring-white ring-offset-1 ring-offset-[var(--orb-bg-surface)]' : ''
                    }`}
                  />
                ))}
                {photoUrl && (
                  <button
                    type="button"
                    onClick={() => setPhotoUrl('')}
                    className="ml-auto text-[11px] text-[var(--orb-danger-text)] hover:underline cursor-pointer"
                  >
                    Fotoğrafı Kaldır
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Existing Group Members (Manage Mode) */}
        {mode === 'manage' && group && (
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--orb-text-muted)] flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" />
              Grup Üyeleri ({group.memberUids.length})
            </p>
            <ScrollArea className="max-h-44 rounded-[var(--orb-radius-md)] orbit-surface p-2 space-y-1">
              {group.memberUids.map((uid) => {
                const meta = group.memberProfiles[uid];
                const memberStatus = liveStatusByUid[uid] || meta?.status || 'offline';
                const memberIsOwner = group.ownerUid === uid;
                return (
                  <div
                    key={uid}
                    className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-[var(--orb-radius-sm)] hover:bg-[var(--orb-bg-hover)]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <OrbitAvatar
                        avatarId={meta?.avatarId || 'eclipse'}
                        customUrl={meta?.customAvatarUrl}
                        displayName={meta?.displayName || 'Üye'}
                        size="xs"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[var(--orb-text-primary)] truncate inline-flex items-center gap-1.5">
                          <span>{meta?.displayName || 'Orbit Üyesi'}</span>
                          {memberIsOwner && (
                            <Badge tone="warning" size="sm">
                              <Crown className="w-3 h-3 mr-0.5" />
                              Kurucu
                            </Badge>
                          )}
                        </p>
                        <p className="text-[11px] text-[var(--orb-text-muted)] truncate">
                          @{meta?.username || uid.slice(0, 8)} · {ORBIT_STATUS_META[memberStatus].label}
                        </p>
                      </div>
                    </div>
                    {isOwner && uid !== selfProfile.uid && onRemoveMember && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setBusy(true);
                          void onRemoveMember(group, uid).finally(() => setBusy(false));
                        }}
                        className="p-1.5 rounded hover:bg-[var(--orb-danger-soft)] text-[var(--orb-danger-text)] cursor-pointer"
                        title="Gruptan çıkar"
                      >
                        <UserMinus className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </ScrollArea>
          </div>
        )}

        {/* Friend Selector to Add Members */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--orb-text-muted)] flex items-center gap-1.5">
              <UserPlus className="w-3.5 h-3.5" />
              {mode === 'create' ? 'Arkadaşlarını Seç' : 'Gruba Arkadaş Ekle'}
            </p>
            {selectedUids.length > 0 && (
              <span className="text-xs font-semibold text-[var(--orb-accent-text)]">
                {selectedUids.length} seçili
              </span>
            )}
          </div>
          <Input
            size="sm"
            leftIcon={Search}
            value={friendSearch}
            onChange={(e) => setFriendSearch(e.target.value)}
            placeholder="Arkadaş ara..."
          />
          <ScrollArea className="max-h-40 rounded-[var(--orb-radius-md)] orbit-surface p-2 space-y-1">
            {filteredFriends.length === 0 ? (
              <p className="text-xs text-[var(--orb-text-muted)] text-center py-4">
                {mode === 'manage'
                  ? 'Eklenebilecek başka arkadaş bulunamadı.'
                  : 'Grup kurmak için önce arkadaş ekleyin.'}
              </p>
            ) : (
              filteredFriends.map((friend) => {
                const picked = selectedUids.includes(friend.uid);
                return (
                  <button
                    key={friend.uid}
                    type="button"
                    onClick={() => toggleFriend(friend.uid)}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[var(--orb-radius-sm)] text-left transition-colors cursor-pointer ${
                      picked
                        ? 'bg-[var(--orb-accent-soft)] text-[var(--orb-text-primary)]'
                        : 'hover:bg-[var(--orb-bg-hover)] text-[var(--orb-text-primary)]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <OrbitAvatar
                        avatarId={friend.avatarId}
                        customUrl={friend.customAvatarUrl}
                        displayName={friend.displayName}
                        size="xs"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate">{friend.displayName}</p>
                        <p className="text-[11px] text-[var(--orb-text-muted)] truncate">
                          @{friend.username}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                        picked
                          ? 'bg-[var(--orb-accent)] border-[var(--orb-accent)] text-white'
                          : 'border-[var(--orb-border-strong)]'
                      }`}
                    >
                      {picked && <Check className="w-3.5 h-3.5" />}
                    </span>
                  </button>
                );
              })
            )}
          </ScrollArea>
        </div>

        {error && (
          <p className="text-xs font-medium text-[var(--orb-danger-text)] bg-[var(--orb-danger-soft)] px-3 py-2 rounded-[var(--orb-radius-md)]">
            {error}
          </p>
        )}

        {/* Footer Actions */}
        {mode === 'create' ? (
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--orb-divider)]">
            <Button variant="ghost" size="sm" onClick={onClose} disabled={busy}>
              Vazgeç
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={busy}
              disabled={selectedUids.length < 1}
              onClick={(e) => void handleSubmitCreate(e as unknown as React.FormEvent)}
            >
              Grubu Oluştur ({selectedUids.length + 1} üye)
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--orb-divider)]">
            {group && onLeaveGroup && (
              confirmLeave ? (
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="danger"
                    size="sm"
                    loading={busy}
                    onClick={() => {
                      setBusy(true);
                      void onLeaveGroup(group)
                        .then(() => onClose())
                        .finally(() => setBusy(false));
                    }}
                  >
                    Ayrılmayı Onayla
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setConfirmLeave(false)}>
                    İptal
                  </Button>
                </div>
              ) : (
                <Button
                  variant="ghost"
                  size="sm"
                  leftIcon={LogOut}
                  className="text-[var(--orb-danger-text)]"
                  onClick={() => setConfirmLeave(true)}
                >
                  Gruptan Ayrıl
                </Button>
              )
            )}

            <div className="flex items-center gap-2 ml-auto">
              <Button variant="ghost" size="sm" onClick={onClose} disabled={busy}>
                Kapat
              </Button>
              {isOwner ? (
                <Button variant="primary" size="sm" loading={busy} onClick={() => void handleSaveInfo()}>
                  Değişiklikleri Kaydet
                </Button>
              ) : (
                selectedUids.length > 0 && (
                  <Button variant="primary" size="sm" loading={busy} onClick={() => void handleAddSelectedOnly()}>
                    Seçilenleri Ekle ({selectedUids.length})
                  </Button>
                )
              )}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
