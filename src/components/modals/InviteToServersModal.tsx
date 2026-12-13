import React, { useEffect, useMemo, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { Check, Link2, Search, Send, Users, X } from 'lucide-react';
import { Button, Icon, IconButton, Input, Modal, ScrollArea } from '../../design-system';
import { useOrbitSettings } from '../../context/SettingsContext';
import { db } from '../../lib/firebase';
import {
  createOrGetDmThread,
  createServerInviteWithOptions,
  sendDmMessage,
} from '../../lib/orbitFirestore';
import type { JoinedServerRef, OrbitServer, UserPublicProfile } from '../../lib/orbitTypes';
import { OrbitAppIconBadge, OrbitAvatar, OrbitVerifiedBadge } from '../OrbitBrand';
import { OrbitSearchEmptyState } from '../OrbitStateViews';
import { useDeletedUserFlag } from '../../lib/orbitAdminService';
import { DELETED_USER_DISPLAY_NAME, DELETED_USER_HANDLE } from '../../lib/orbitAdminTypes';

function buildCrispServerInitials(name: string, fallbackInitials?: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toLocaleUpperCase('tr-TR');
  }
  const base = (words[0] || fallbackInitials || 'OR').replace(/[^a-zA-Z0-9ğüşıöçĞÜŞİÖÇ]/g, '');
  return (base.slice(0, 2) || 'OR').toLocaleUpperCase('tr-TR');
}

interface HydratedServerEntry {
  ref: JoinedServerRef;
  serverDoc: OrbitServer | null;
  isOwned: boolean;
  isVerified: boolean;
  memberCount: number | null;
  onlineCount: number | null;
  inviteCode: string | null;
  iconUrl: string;
}

export function InviteToServersModal({
  open,
  onClose,
  viewer,
  joinedServers,
  targetUser = null,
  activeServer = null,
  onToast,
}: {
  open: boolean;
  onClose: () => void;
  viewer: UserPublicProfile;
  joinedServers: JoinedServerRef[];
  targetUser?: UserPublicProfile | null;
  activeServer?: OrbitServer | null;
  onToast?: (msg: string) => void;
}) {
  const { settings } = useOrbitSettings();
  const [searchQuery, setSearchQuery] = useState('');
  const [serverDetails, setServerDetails] = useState<Record<string, OrbitServer>>({});
  const [sendingServerId, setSendingServerId] = useState<string | null>(null);
  const [sentServerIds, setSentServerIds] = useState<Record<string, boolean>>({});
  const isTargetDeleted = useDeletedUserFlag(targetUser?.uid, targetUser?.displayName);

  useEffect(() => {
    if (!open) return;
    setSearchQuery('');
    setSendingServerId(null);
    setSentServerIds({});
  }, [open, targetUser?.uid]);

  useEffect(() => {
    if (!open || joinedServers.length === 0) return;
    let cancelled = false;

    const initialMap: Record<string, OrbitServer> = {};
    if (activeServer) {
      initialMap[activeServer.id] = activeServer;
    }

    const toFetch = joinedServers.filter((srv) => !initialMap[srv.serverId]);
    if (toFetch.length === 0) {
      setServerDetails((prev) => ({ ...prev, ...initialMap }));
      return;
    }

    Promise.allSettled(toFetch.map((srv) => getDoc(doc(db, 'servers', srv.serverId)))).then(
      (results) => {
        if (cancelled) return;
        const nextMap: Record<string, OrbitServer> = { ...initialMap };
        for (const res of results) {
          if (res.status === 'fulfilled' && res.value.exists()) {
            const data = res.value.data() as OrbitServer;
            nextMap[data.id] = data;
          }
        }
        setServerDetails((prev) => ({ ...prev, ...nextMap }));
      }
    );

    return () => {
      cancelled = true;
    };
  }, [open, joinedServers, activeServer]);

  const entries = useMemo<HydratedServerEntry[]>(() => {
    const seen = new Set<string>();
    const list: HydratedServerEntry[] = [];
    for (const ref of joinedServers) {
      if (seen.has(ref.serverId)) continue;
      seen.add(ref.serverId);
      const serverDoc =
        serverDetails[ref.serverId] ||
        (activeServer && activeServer.id === ref.serverId ? activeServer : null);
      const isOwned =
        ref.role === 'owner' || (serverDoc ? serverDoc.ownerUid === viewer.uid : false);
      const isVerified = Boolean(
        serverDoc?.isVerified || ref.isVerified || ref.serverId === 'orbit-resmi'
      );
      list.push({
        ref: {
          ...ref,
          name: serverDoc?.name || ref.name,
          iconColor: serverDoc?.iconColor || ref.iconColor,
          initials: serverDoc?.initials || ref.initials,
        },
        serverDoc,
        isOwned,
        isVerified,
        memberCount: typeof serverDoc?.memberCount === 'number' ? serverDoc.memberCount : null,
        onlineCount: typeof serverDoc?.onlineCount === 'number' ? serverDoc.onlineCount : null,
        inviteCode: serverDoc?.inviteCode || null,
        iconUrl: serverDoc?.iconUrl || ref.iconUrl || '',
      });
    }
    return list;
  }, [joinedServers, serverDetails, activeServer, viewer.uid]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase('tr-TR');
    if (!q) return entries;
    return entries.filter((item) => item.ref.name.toLocaleLowerCase('tr-TR').includes(q));
  }, [entries, searchQuery]);

  const ownedServers = useMemo(
    () => filteredEntries.filter((item) => item.isOwned),
    [filteredEntries]
  );
  const otherServers = useMemo(
    () => filteredEntries.filter((item) => !item.isOwned),
    [filteredEntries]
  );

  const handleInviteAction = async (item: HydratedServerEntry) => {
    if (sendingServerId) return;
    if (targetUser && isTargetDeleted) {
      onToast?.('Silinmiş bir hesaba sunucu daveti gönderilemez.');
      return;
    }
    setSendingServerId(item.ref.serverId);
    try {
      let inviteCode = item.inviteCode;
      const canCreateInvite =
        item.isOwned || item.ref.role === 'admin' || item.serverDoc?.ownerUid === viewer.uid;

      if (item.serverDoc && canCreateInvite) {
        try {
          const created = await createServerInviteWithOptions({
            server: item.serverDoc,
            createdBy: viewer.uid,
            expiresInHours: 168,
            maxUses: 0,
          });
          inviteCode = created.code;
        } catch {
          inviteCode = item.serverDoc.inviteCode || inviteCode;
        }
      }

      if (!inviteCode && item.ref.serverId === 'orbit-resmi') {
        inviteCode = 'ORBITRESMI';
      }

      const inviteUrl = inviteCode
        ? `https://orbitsohbet.com/davet/${inviteCode}`
        : `https://orbitsohbet.com/sunucu/${item.ref.serverId}`;

      if (targetUser && targetUser.uid !== viewer.uid) {
        const threadId = await createOrGetDmThread(viewer, targetUser);
        const participantUids = [viewer.uid, targetUser.uid].sort();
        await sendDmMessage({
          threadId,
          participantUids,
          profile: viewer,
          content: `**${item.ref.name}** sunucusuna davet edildin! Katılmak için tıkla: ${inviteUrl}`,
        });
        void navigator.clipboard?.writeText(inviteUrl).catch(() => undefined);
        setSentServerIds((prev) => ({ ...prev, [item.ref.serverId]: true }));
        onToast?.(`@${targetUser.username} kullanıcısına "${item.ref.name}" daveti gönderildi.`);
      } else {
        await navigator.clipboard?.writeText(inviteUrl);
        setSentServerIds((prev) => ({ ...prev, [item.ref.serverId]: true }));
        onToast?.(`Davet bağlantısı kopyalandı: ${inviteCode || item.ref.name}`);
      }
    } catch {
      onToast?.('Davet işlemi sırasında bir hata oluştu.');
    } finally {
      setSendingServerId(null);
    }
  };

  const renderServerRow = (item: HydratedServerEntry) => {
    const busy = sendingServerId === item.ref.serverId;
    const done = Boolean(sentServerIds[item.ref.serverId]);
    const crispInitials = buildCrispServerInitials(item.ref.name, item.ref.initials);
    const isOfficial = item.ref.serverId === 'orbit-resmi';

    return (
      <div
        key={item.ref.serverId}
        className="px-3.5 py-3 flex items-center justify-between gap-3 transition-colors hover:bg-[var(--orb-bg-hover)]/65"
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div
            className={`w-10 h-10 rounded-[13px] bg-gradient-to-br ${item.ref.iconColor} flex items-center justify-center text-xs font-extrabold tracking-tight text-white shrink-0 overflow-hidden shadow-[var(--orb-shadow-1)] ring-1 ring-white/10`}
          >
            {item.iconUrl ? (
              <img
                src={item.iconUrl}
                alt={item.ref.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : isOfficial ? (
              <OrbitAppIconBadge
                variant={settings.appIcon}
                sizeClass="w-10 h-10"
                roundedClass="rounded-[13px]"
              />
            ) : (
              <span className="select-none">{crispInitials}</span>
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex items-start gap-1.5 min-w-0">
              <p className="text-[13.5px] font-semibold leading-snug text-[var(--orb-text-primary)] line-clamp-2 break-words min-w-0">
                {item.ref.name}
              </p>
              {item.isVerified && (
                <OrbitVerifiedBadge
                  variant={isOfficial ? 'official' : 'partner'}
                  size="xs"
                  className="mt-0.5 shrink-0"
                />
              )}
            </div>
            <p className="text-[11.5px] text-[var(--orb-text-muted)] tabular-nums truncate">
              {item.memberCount !== null ? (
                <>
                  <span>{item.memberCount.toLocaleString('tr-TR')} Üye</span>
                  {item.onlineCount !== null && item.onlineCount > 0 && (
                    <span> · {item.onlineCount.toLocaleString('tr-TR')} Çevrim içi</span>
                  )}
                </>
              ) : item.isOwned ? (
                'Sunucu Sahibi'
              ) : (
                'Katıldığın Sunucu'
              )}
            </p>
          </div>
        </div>

        <Button
          type="button"
          size="sm"
          variant={done ? 'secondary' : 'primary'}
          loading={busy}
          disabled={Boolean(targetUser && isTargetDeleted)}
          leftIcon={done ? Check : targetUser ? Send : Link2}
          onClick={() => void handleInviteAction(item)}
          className="shrink-0 whitespace-nowrap min-w-[94px]"
        >
          {done ? (targetUser ? 'Gönderildi' : 'Kopyalandı') : 'Davet et'}
        </Button>
      </div>
    );
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      title="Sunuculara Davet Et"
      bodyClassName="p-0 overflow-hidden flex-1 min-h-0 flex flex-col"
    >
      <div className="px-4 sm:px-5 pt-3.5 pb-3 border-b border-[var(--orb-divider)] space-y-2.5 shrink-0">
        {targetUser && (
          <div className="space-y-2">
            <div className="flex items-center gap-2.5 px-3 py-2 rounded-[var(--orb-radius-lg)] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)]">
              <OrbitAvatar
                avatarId={isTargetDeleted ? 'monogram' : targetUser.avatarId}
                customUrl={isTargetDeleted ? '' : targetUser.customAvatarUrl}
                displayName={isTargetDeleted ? DELETED_USER_DISPLAY_NAME : targetUser.displayName}
                size="xs"
                frame={isTargetDeleted ? undefined : targetUser.avatarFrame}
              />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-[var(--orb-text-primary)] truncate">
                  {isTargetDeleted ? DELETED_USER_DISPLAY_NAME : targetUser.displayName}
                </p>
                <p className="text-[11px] font-mono text-[var(--orb-text-muted)] truncate">
                  {isTargetDeleted
                    ? `@${DELETED_USER_HANDLE} · Silinmiş hesap`
                    : `@${targetUser.username} kullanıcısına direkt mesaj olarak davet gönderilecek`}
                </p>
              </div>
            </div>
            {isTargetDeleted && (
              <div className="px-3 py-2 rounded-[var(--orb-radius-md)] border border-[var(--orb-danger)]/40 bg-[var(--orb-danger-soft)] text-xs text-[var(--orb-danger-text)]">
                Bu hesap kalıcı olarak silindiği için sunucu daveti gönderilemez.
              </div>
            )}
          </div>
        )}

        <Input
          size="sm"
          leftIcon={Search}
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Sunucularını ara"
          aria-label="Sunucularını ara"
          rightElement={
            searchQuery ? (
              <IconButton
                icon={X}
                label="Aramayı temizle"
                size="sm"
                onClick={() => setSearchQuery('')}
              />
            ) : undefined
          }
        />

        <p className="text-[11.5px] text-[var(--orb-text-muted)] leading-snug">
          Davet bağlantıları 7 gün içinde geçersiz olur.
        </p>
      </div>

      <ScrollArea className="flex-1 min-h-0 px-4 sm:px-5 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
        {joinedServers.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <Icon icon={Users} size="lg" tone="muted" className="mx-auto" />
            <p className="text-sm font-semibold text-[var(--orb-text-primary)]">
              Henüz katıldığın sunucu yok
            </p>
            <p className="text-xs text-[var(--orb-text-muted)]">
              Bir sunucu kurduğunda veya katıldığında buradan kolayca davet gönderebilirsin.
            </p>
          </div>
        ) : filteredEntries.length === 0 ? (
          <OrbitSearchEmptyState query={searchQuery} onClear={() => setSearchQuery('')} />
        ) : (
          <div className="space-y-5">
            {ownedServers.length > 0 && (
              <section className="space-y-2">
                <h3 className="text-xs font-bold text-[var(--orb-text-muted)] px-0.5">
                  Sahibi oldukların
                </h3>
                <div className="rounded-[var(--orb-radius-xl)] border border-[var(--orb-border-subtle)] bg-[var(--orb-bg-dock)] divide-y divide-[var(--orb-divider)] overflow-hidden">
                  {ownedServers.map(renderServerRow)}
                </div>
              </section>
            )}

            {otherServers.length > 0 && (
              <section className="space-y-2">
                <h3 className="text-xs font-bold text-[var(--orb-text-muted)] px-0.5">
                  Diğer sunucular
                </h3>
                <div className="rounded-[var(--orb-radius-xl)] border border-[var(--orb-border-subtle)] bg-[var(--orb-bg-dock)] divide-y divide-[var(--orb-divider)] overflow-hidden">
                  {otherServers.map(renderServerRow)}
                </div>
              </section>
            )}
          </div>
        )}
      </ScrollArea>
    </Modal>
  );
}
