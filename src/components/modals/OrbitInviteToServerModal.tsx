import React, { useEffect, useMemo, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import {
  AlertCircle,
  BadgeCheck,
  Check,
  Clock,
  Search,
  Send,
  Shield,
  Users,
  X,
} from 'lucide-react';
import {
  Badge,
  Button,
  Icon,
  IconButton,
  Input,
  Modal,
  ScrollArea,
} from '../../design-system';
import { db } from '../../lib/firebase';
import {
  createOrGetDmThread,
  createServerInviteWithOptions,
  sendDmMessage,
  translateOrbitFirestoreError,
} from '../../lib/orbitFirestore';
import { buildOrbitShareUrl } from '../../lib/orbitSeo';
import type {
  JoinedServerRef,
  OrbitServer,
  UserPublicProfile,
} from '../../lib/orbitTypes';
import { OrbitAppIconBadge } from '../OrbitBrand';
import { OrbitEmptyState, OrbitSearchEmptyState } from '../OrbitStateViews';

interface ServerRowMeta {
  server: OrbitServer | null;
  isTargetAlreadyMember: boolean;
  loaded: boolean;
}

export function OrbitInviteToServerModal({
  open,
  viewer,
  targetUser,
  viewerServers,
  isBlocked = false,
  onClose,
  onInvited,
}: {
  open: boolean;
  viewer: UserPublicProfile;
  targetUser: UserPublicProfile;
  viewerServers: JoinedServerRef[];
  isBlocked?: boolean;
  onClose: () => void;
  onInvited?: (msg: string) => void;
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [metaByServerId, setMetaByServerId] = useState<Record<string, ServerRowMeta>>({});
  const [sendingServerId, setSendingServerId] = useState<string | null>(null);
  const [sentCodesByServerId, setSentCodesByServerId] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!open) return;
    setSearchQuery('');
    setSendingServerId(null);
    setSentCodesByServerId({});
    setNotice(null);
  }, [open, targetUser.uid]);

  useEffect(() => {
    if (!open || viewerServers.length === 0) return;
    let cancelled = false;

    const loadAllMetadata = async () => {
      const entries = await Promise.all(
        viewerServers.map(async (srv): Promise<[string, ServerRowMeta]> => {
          try {
            const [serverSnap, memberSnap] = await Promise.all([
              getDoc(doc(db, 'servers', srv.serverId)),
              getDoc(doc(db, 'servers', srv.serverId, 'members', targetUser.uid)).catch(() => null),
            ]);
            return [
              srv.serverId,
              {
                server: serverSnap.exists() ? (serverSnap.data() as OrbitServer) : null,
                isTargetAlreadyMember: Boolean(memberSnap && memberSnap.exists()),
                loaded: true,
              },
            ];
          } catch {
            return [
              srv.serverId,
              {
                server: null,
                isTargetAlreadyMember: false,
                loaded: true,
              },
            ];
          }
        })
      );
      if (cancelled) return;
      const next: Record<string, ServerRowMeta> = {};
      for (const [id, data] of entries) {
        next[id] = data;
      }
      setMetaByServerId(next);
    };

    void loadAllMetadata();
    return () => {
      cancelled = true;
    };
  }, [open, viewerServers, targetUser.uid]);

  const filteredServers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return viewerServers;
    return viewerServers.filter((s) => s.name.toLowerCase().includes(q));
  }, [viewerServers, searchQuery]);

  const ownedServers = useMemo(
    () => filteredServers.filter((s) => s.role === 'owner'),
    [filteredServers]
  );

  const otherServers = useMemo(
    () => filteredServers.filter((s) => s.role !== 'owner'),
    [filteredServers]
  );

  const handleInviteToServer = async (srv: JoinedServerRef) => {
    if (sendingServerId) return;
    if (isBlocked) {
      setNotice({
        type: 'error',
        text: 'Engellediğin bir kullanıcıya sunucu daveti gönderemezsin.',
      });
      return;
    }

    const meta = metaByServerId[srv.serverId];
    if (meta?.isTargetAlreadyMember) {
      setNotice({
        type: 'error',
        text: `${targetUser.displayName} zaten ${srv.name} sunucusunun üyesi.`,
      });
      return;
    }

    const existingSentCode = sentCodesByServerId[srv.serverId];
    if (existingSentCode) {
      const shareUrl = buildOrbitShareUrl(`/davet/${existingSentCode}`);
      void navigator.clipboard?.writeText(shareUrl).catch(() => {});
      setNotice({
        type: 'success',
        text: `${srv.name} davet bağlantısı tekrar panoya kopyalandı: ${existingSentCode}`,
      });
      return;
    }

    setSendingServerId(srv.serverId);
    setNotice(null);

    try {
      const serverDoc = meta?.server;
      let inviteCode = serverDoc?.inviteCode || '';

      const fallbackServer: OrbitServer = serverDoc || {
        id: srv.serverId,
        name: srv.name,
        initials: srv.initials,
        iconColor: srv.iconColor,
        iconUrl: srv.iconUrl,
        template: 'custom',
        description: `${srv.name} Orbit Topluluğu`,
        ownerUid: srv.role === 'owner' ? viewer.uid : viewer.uid,
        inviteCode: srv.serverId === 'orbit-resmi' ? 'ORBITRESMI' : '',
        isDiscoverable: false,
        isVerified: srv.serverId === 'orbit-resmi',
        memberCount: 1,
        onlineCount: 1,
        boostLevel: 0,
      };

      const canCreateFreshInvite = srv.role === 'owner' || srv.role === 'admin';
      if (canCreateFreshInvite) {
        try {
          const created = await createServerInviteWithOptions({
            server: fallbackServer,
            createdBy: viewer.uid,
            expiresInHours: 168, // 7 gün
            maxUses: 0,
          });
          inviteCode = created.code;
        } catch {
          // Non-owner or stale rules fallback to server's active inviteCode
          inviteCode = serverDoc?.inviteCode || fallbackServer.inviteCode;
        }
      }

      if (!inviteCode) {
        setNotice({
          type: 'error',
          text: `${srv.name} için aktif bir davet kodu oluşturulamadı. Sunucu yetkilerini kontrol et.`,
        });
        return;
      }

      const inviteUrl = buildOrbitShareUrl(`/davet/${inviteCode}`);
      const threadId = await createOrGetDmThread(viewer, targetUser);
      const participantUids = [viewer.uid, targetUser.uid].sort();

      await sendDmMessage({
        threadId,
        participantUids,
        profile: viewer,
        content: `Seni **${srv.name}** sunucusuna davet ediyorum! Katılmak için Orbit davet bağlantısını açabilirsin:\n${inviteUrl}`,
      });

      void navigator.clipboard?.writeText(inviteUrl).catch(() => {});
      setSentCodesByServerId((prev) => ({ ...prev, [srv.serverId]: inviteCode }));

      const successMsg = `${targetUser.displayName} (@${targetUser.username}) kullanıcısına ${srv.name} daveti DM olarak gönderildi ve bağlantı kopyalandı.`;
      setNotice({ type: 'success', text: successMsg });
      onInvited?.(successMsg);
    } catch (err) {
      console.error('Invite from profile error:', err);
      setNotice({
        type: 'error',
        text: translateOrbitFirestoreError(
          err,
          'Davet gönderilirken bir hata oluştu. Lütfen tekrar dene.'
        ),
      });
    } finally {
      setSendingServerId(null);
    }
  };

  const renderServerRow = (srv: JoinedServerRef) => {
    const meta = metaByServerId[srv.serverId];
    const memberCount = meta?.server?.memberCount;
    const isVerified = Boolean(meta?.server?.isVerified || srv.serverId === 'orbit-resmi');
    const isAlreadyMember = Boolean(meta?.isTargetAlreadyMember);
    const isSent = Boolean(sentCodesByServerId[srv.serverId]);
    const isBusy = sendingServerId === srv.serverId;

    return (
      <div
        key={srv.serverId}
        className="px-3.5 py-3 flex items-center justify-between gap-3 hover:bg-[var(--orb-bg-hover)]/60 transition-colors"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-11 h-11 rounded-[var(--orb-radius-lg)] bg-gradient-to-br ${srv.iconColor} flex items-center justify-center text-sm font-bold text-white overflow-hidden shrink-0 border border-[var(--orb-border-subtle)]`}
          >
            {meta?.server?.iconUrl || srv.iconUrl ? (
              <img
                src={meta?.server?.iconUrl || srv.iconUrl}
                alt={srv.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : srv.serverId === 'orbit-resmi' ? (
              <OrbitAppIconBadge
                variant="mavimor"
                sizeClass="w-11 h-11"
                roundedClass="rounded-[var(--orb-radius-lg)]"
              />
            ) : (
              srv.initials
            )}
          </div>

          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <p className="text-sm font-bold text-[var(--orb-text-primary)] truncate">
                {srv.name}
              </p>
              {isVerified && (
                <Icon
                  icon={BadgeCheck}
                  size="xs"
                  tone="info"
                  className="shrink-0"
                />
              )}
              {srv.role === 'owner' && (
                <span
                  title="Sunucu Sahibi"
                  className="inline-flex items-center px-1.5 py-0.5 rounded-[var(--orb-radius-sm)] bg-[var(--orb-accent-soft)] text-[10px] font-bold text-[var(--orb-accent-text)] shrink-0"
                >
                  Sahip
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 text-xs text-[var(--orb-text-muted)]">
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Icon icon={Users} size="xs" tone="muted" className="w-3 h-3" />
                <span>{memberCount !== undefined ? `${memberCount} Üye` : 'Üye bilgisi yükleniyor'}</span>
              </span>
              {meta?.server?.onlineCount !== undefined && meta.server.onlineCount > 0 && (
                <span className="inline-flex items-center gap-1 text-[11px]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--orb-success)]" />
                  <span className="tabular-nums">{meta.server.onlineCount} çevrimiçi</span>
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="shrink-0">
          {isAlreadyMember ? (
            <Badge tone="neutral" size="sm">
              Zaten üye
            </Badge>
          ) : isSent ? (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              leftIcon={Check}
              onClick={() => void handleInviteToServer(srv)}
              className="!rounded-full min-h-[38px] text-[var(--orb-success-text)] border-[var(--orb-success)]/40 bg-[var(--orb-success-soft)]"
            >
              Gönderildi
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              leftIcon={Send}
              loading={isBusy}
              disabled={Boolean(sendingServerId && !isBusy)}
              onClick={() => void handleInviteToServer(srv)}
              className="!rounded-full min-h-[38px] px-4 font-semibold"
            >
              {isBusy ? 'Gönderiliyor' : 'Davet et'}
            </Button>
          )}
        </div>
      </div>
    );
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      bodyClassName="p-0 overflow-hidden flex-1 min-h-0 flex flex-col"
    >
      {/* Header */}
      <div className="px-4 py-3.5 border-b border-[var(--orb-divider)] flex items-center justify-between gap-3 shrink-0">
        <IconButton
          icon={X}
          label="Kapat"
          size="sm"
          onClick={onClose}
        />
        <div className="min-w-0 text-center">
          <h2 className="text-base font-bold text-[var(--orb-text-primary)] truncate">
            Sunuculara Davet Et
          </h2>
          <p className="text-[11px] text-[var(--orb-text-muted)] truncate">
            {targetUser.displayName} (@{targetUser.username})
          </p>
        </div>
        <span className="w-8 shrink-0" aria-hidden="true" />
      </div>

      {/* Search + Expiry Banner */}
      <div className="px-4 pt-3.5 pb-2.5 space-y-2.5 border-b border-[var(--orb-divider)]/60 shrink-0">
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

        <div className="flex items-center justify-between gap-2 px-1 text-xs text-[var(--orb-text-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <Icon icon={Clock} size="xs" tone="accent" />
            <span>Davetler 7 gün içinde geçersiz olacak.</span>
          </span>
          <span className="inline-flex items-center gap-1 text-[11px] text-[var(--orb-accent-text)] font-medium shrink-0">
            <Icon icon={Send} size="xs" tone="accent" />
            <span>DM ile iletilir</span>
          </span>
        </div>

        {isBlocked && (
          <div
            role="alert"
            className="rounded-[var(--orb-radius-md)] border border-[var(--orb-danger)]/40 bg-[var(--orb-danger-soft)] px-3 py-2 text-xs text-[var(--orb-danger-text)] flex items-center gap-2"
          >
            <Icon icon={Shield} size="xs" tone="danger" />
            <span>Engellediğin bir kullanıcıyı sunucularına davet edemezsin.</span>
          </div>
        )}

        {notice && (
          <div
            role={notice.type === 'error' ? 'alert' : 'status'}
            className={`rounded-[var(--orb-radius-md)] border px-3 py-2 text-xs flex items-center gap-2 ${
              notice.type === 'error'
                ? 'border-[var(--orb-danger)]/40 bg-[var(--orb-danger-soft)] text-[var(--orb-danger-text)]'
                : 'border-[var(--orb-success)]/40 bg-[var(--orb-success-soft)] text-[var(--orb-success-text)]'
            }`}
          >
            <Icon
              icon={notice.type === 'error' ? AlertCircle : Check}
              size="xs"
              tone={notice.type === 'error' ? 'danger' : 'success'}
            />
            <span className="leading-snug">{notice.text}</span>
          </div>
        )}
      </div>

      {/* Grouped Server Lists */}
      <ScrollArea className="flex-1 min-h-0 p-4 space-y-5">
        {viewerServers.length === 0 ? (
          <OrbitEmptyState
            pose="curious"
            title="Henüz bir sunucun yok"
            description="Bir kullanıcıyı davet etmek için önce bir Orbit topluluğu oluştur veya mevcut bir sunucuya katıl."
          />
        ) : filteredServers.length === 0 ? (
          <OrbitSearchEmptyState
            query={searchQuery}
            onClear={() => setSearchQuery('')}
          />
        ) : (
          <div className="space-y-5">
            {ownedServers.length > 0 && (
              <section className="space-y-2" aria-label="Sahibi oldukların">
                <p className="px-1 text-xs font-semibold text-[var(--orb-text-muted)]">
                  Sahibi oldukların
                </p>
                <div className="bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] rounded-[var(--orb-radius-xl)] divide-y divide-[var(--orb-divider)] overflow-hidden">
                  {ownedServers.map(renderServerRow)}
                </div>
              </section>
            )}

            {otherServers.length > 0 && (
              <section className="space-y-2" aria-label="Diğer sunucular">
                <p className="px-1 text-xs font-semibold text-[var(--orb-text-muted)]">
                  Diğer sunucular
                </p>
                <div className="bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] rounded-[var(--orb-radius-xl)] divide-y divide-[var(--orb-divider)] overflow-hidden">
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
