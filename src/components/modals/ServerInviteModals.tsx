import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  Link2,
  Search,
  Send,
  Settings2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { Button, Icon, IconButton, Input, Modal, Select } from '../../design-system';
import {
  createServerInviteWithOptions,
  fetchServerSnapshotMap,
  sendServerInviteViaDm,
} from '../../lib/orbitFirestore';
import {
  ORBIT_STATUS_META,
  type JoinedServerRef,
  type OrbitServer,
  type UserPublicProfile,
} from '../../lib/orbitTypes';
import { OrbitAppIconBadge, OrbitAvatar } from '../OrbitBrand';

function ServerRowIcon({
  serverId,
  name,
  initials,
  iconColor,
  iconUrl,
  sizeClass = 'w-10 h-10',
}: {
  serverId: string;
  name: string;
  initials: string;
  iconColor: string;
  iconUrl?: string;
  sizeClass?: string;
}) {
  if (iconUrl) {
    return (
      <img
        src={iconUrl}
        alt={name}
        referrerPolicy="no-referrer"
        className={`${sizeClass} rounded-[var(--orb-radius-lg)] object-cover border border-[var(--orb-border-subtle)] shrink-0`}
      />
    );
  }
  if (serverId === 'orbit-resmi') {
    return (
      <OrbitAppIconBadge
        variant="aurora_limited"
        sizeClass={sizeClass}
        roundedClass="rounded-[var(--orb-radius-lg)]"
      />
    );
  }
  return (
    <div
      className={`${sizeClass} rounded-[var(--orb-radius-lg)] bg-gradient-to-br ${iconColor} flex items-center justify-center text-xs font-bold text-white shrink-0 shadow-[var(--orb-shadow-1)]`}
    >
      {initials}
    </div>
  );
}

/**
 * Kullanıcı Profili -> "Sunuculara Davet Et" Sheet
 * Ekran görüntüsüne uygun: Arama çubuğu, "Davetler 7 gün içinde geçersiz olacak." bilgisi,
 * "Sahibi oldukların" ve "Diğer sunucular" grupları, tek dokunuşla DM daveti ve bağlantı kopyalama.
 */
export function InviteUserToServersSheet({
  open,
  viewer,
  targetUser,
  servers,
  activeServer,
  onClose,
  onToast,
}: {
  open: boolean;
  viewer: UserPublicProfile;
  targetUser: UserPublicProfile | null;
  servers: JoinedServerRef[];
  activeServer?: OrbitServer | null;
  onClose: () => void;
  onToast?: (msg: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [serverDetailsMap, setServerDetailsMap] = useState<Record<string, OrbitServer>>({});
  const [invitingServerId, setInvitingServerId] = useState<string | null>(null);
  const [invitedByServerId, setInvitedByServerId] = useState<Record<string, string>>({});
  const [copiedServerId, setCopiedServerId] = useState<string | null>(null);
  const [showOptions, setShowOptions] = useState(false);
  const [expiresInHours, setExpiresInHours] = useState<string>('168'); // 7 gün
  const [customNote, setCustomNote] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setSearch('');
    setInvitingServerId(null);
    setInvitedByServerId({});
    setCopiedServerId(null);
    setShowOptions(false);
    setExpiresInHours('168');
    setCustomNote('');
    setErrorMsg(null);

    const ids = servers.map((s) => s.serverId);
    if (ids.length > 0) {
      void fetchServerSnapshotMap(ids).then((map) => {
        setServerDetailsMap(map);
      });
    }
  }, [open, targetUser?.uid, servers]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const enrichedServers = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('tr');
    return servers
      .filter((s) => !q || s.name.toLocaleLowerCase('tr').includes(q))
      .map((s) => {
        const snap =
          serverDetailsMap[s.serverId] ||
          (activeServer && activeServer.id === s.serverId ? activeServer : undefined);
        return {
          ref: s,
          snap,
          isOwned: s.role === 'owner' || snap?.ownerUid === viewer.uid,
          memberCount: snap?.memberCount,
        };
      });
  }, [servers, search, serverDetailsMap, activeServer, viewer.uid]);

  const ownedServers = useMemo(
    () => enrichedServers.filter((item) => item.isOwned),
    [enrichedServers]
  );
  const otherServers = useMemo(
    () => enrichedServers.filter((item) => !item.isOwned),
    [enrichedServers]
  );

  if (!open || !targetUser) return null;

  const hoursNum = Number(expiresInHours) || 0;
  const expirySummary =
    hoursNum === 168
      ? 'Davetler 7 gün içinde geçersiz olacak.'
      : hoursNum > 0
        ? `Davetler ${hoursNum >= 24 ? `${Math.round(hoursNum / 24)} gün` : `${hoursNum} saat`} içinde geçersiz olacak.`
        : 'Oluşturulan davetler süresiz olarak geçerli olacak.';

  const handleInviteToServer = async (item: (typeof enrichedServers)[number]) => {
    if (invitingServerId || invitedByServerId[item.ref.serverId]) return;
    setErrorMsg(null);
    setInvitingServerId(item.ref.serverId);
    try {
      const result = await sendServerInviteViaDm({
        sender: viewer,
        recipient: targetUser,
        server: item.snap,
        serverRef: item.ref,
        expiresInHours: hoursNum,
        customNote: customNote.trim() || undefined,
      });
      setInvitedByServerId((prev) => ({
        ...prev,
        [item.ref.serverId]: result.inviteUrl,
      }));
      onToast?.(
        `${targetUser.displayName} kullanıcısına ${item.ref.name} daveti DM ile gönderildi.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error && err.message
          ? err.message
          : 'Sunucu daveti gönderilemedi. Lütfen tekrar dene.'
      );
    } finally {
      setInvitingServerId(null);
    }
  };

  const handleCopyServerLink = (item: (typeof enrichedServers)[number]) => {
    const existingUrl = invitedByServerId[item.ref.serverId];
    const fallbackCode = item.snap?.inviteCode || 'ORBITRESMI';
    const url = existingUrl || `https://orbit.chat/davet/${fallbackCode}`;
    void navigator.clipboard?.writeText(url);
    setCopiedServerId(item.ref.serverId);
    onToast?.(`${item.ref.name} davet bağlantısı kopyalandı.`);
    window.setTimeout(() => {
      setCopiedServerId((prev) => (prev === item.ref.serverId ? null : prev));
    }, 1800);
  };

  const renderServerRow = (item: (typeof enrichedServers)[number]) => {
    const invitedUrl = invitedByServerId[item.ref.serverId];
    const busy = invitingServerId === item.ref.serverId;
    const copied = copiedServerId === item.ref.serverId;

    return (
      <div
        key={item.ref.serverId}
        className="px-3.5 py-3 flex items-center justify-between gap-3"
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <ServerRowIcon
            serverId={item.ref.serverId}
            name={item.ref.name}
            initials={item.ref.initials}
            iconColor={item.ref.iconColor}
            iconUrl={item.snap?.iconUrl || item.ref.iconUrl}
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-[var(--orb-text-primary)] leading-snug line-clamp-2">
              {item.ref.name}
            </p>
            <p className="text-xs text-[var(--orb-text-muted)] tabular-nums mt-0.5">
              {item.memberCount !== undefined
                ? `${item.memberCount.toLocaleString('tr-TR')} Üye`
                : item.isOwned
                  ? 'Sahibi olduğun sunucu'
                  : 'Üye olduğun sunucu'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {invitedUrl && (
            <IconButton
              icon={copied ? Check : Copy}
              label="Davet bağlantısını kopyala"
              size="sm"
              tone={copied ? 'primary' : 'secondary'}
              onClick={() => handleCopyServerLink(item)}
            />
          )}
          <Button
            type="button"
            variant={invitedUrl ? 'secondary' : 'secondary'}
            size="sm"
            loading={busy}
            disabled={Boolean(invitedUrl) || Boolean(invitingServerId && !busy)}
            leftIcon={invitedUrl ? Check : Send}
            className={
              invitedUrl
                ? '!text-[var(--orb-success-text)] !border-[var(--orb-success)]/40 !bg-[var(--orb-success-soft)]'
                : 'min-w-[82px]'
            }
            onClick={() => void handleInviteToServer(item)}
          >
            {invitedUrl ? 'Davet edildi' : busy ? 'Gönderiliyor' : 'Davet et'}
          </Button>
        </div>
      </div>
    );
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.16 }}
        className="fixed inset-0 z-[calc(var(--orb-z-modal)+15)] bg-[var(--orb-backdrop)] backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        onClick={onClose}
      >
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Sunuculara Davet Et"
          initial={{ y: 36, scale: 0.98, opacity: 0 }}
          animate={{ y: 0, scale: 1, opacity: 1 }}
          exit={{ y: 24, scale: 0.98, opacity: 0 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          onClick={(e) => e.stopPropagation()}
          className="w-full sm:max-w-[440px] max-h-[88vh] flex flex-col rounded-t-[24px] sm:rounded-[20px] overflow-hidden bg-[var(--orb-bg-surface)] border border-[var(--orb-border-subtle)] shadow-[var(--orb-shadow-4)]"
        >
          {/* Top Drag Pill + Title */}
          <div className="px-4 pt-2.5 pb-3 border-b border-[var(--orb-divider)] shrink-0 space-y-2">
            <div className="flex justify-center" aria-hidden="true">
              <div className="w-9 h-1 rounded-full bg-[var(--orb-border-strong)]/70" />
            </div>
            <div className="relative flex items-center justify-center min-h-[32px]">
              <h3 className="text-base font-bold text-[var(--orb-text-primary)]">
                Sunuculara Davet Et
              </h3>
              <IconButton
                icon={X}
                label="Kapat"
                size="sm"
                onClick={onClose}
                className="absolute right-0"
              />
            </div>
            <div className="flex items-center justify-center gap-2 text-xs text-[var(--orb-text-muted)]">
              <OrbitAvatar
                avatarId={targetUser.avatarId}
                customUrl={targetUser.customAvatarUrl}
                displayName={targetUser.displayName}
                size="xs"
              />
              <span className="truncate">
                <strong className="text-[var(--orb-text-primary)]">{targetUser.displayName}</strong>{' '}
                (@{targetUser.username}) için sunucu seç
              </span>
            </div>
          </div>

          {/* Body */}
          <div className="flex-1 min-h-0 overflow-y-auto orbit-scroll px-4 py-3.5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4">
            <div className="space-y-2">
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                leftIcon={Search}
                placeholder="Sunucularını ara"
                aria-label="Sunucularını ara"
              />
              <div className="flex items-center justify-between gap-2 px-0.5">
                <p className="text-xs text-[var(--orb-text-muted)]">{expirySummary}</p>
                <button
                  type="button"
                  onClick={() => setShowOptions((v) => !v)}
                  className="text-xs font-semibold text-[var(--orb-accent-text)] hover:underline inline-flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <Settings2 className="w-3.5 h-3.5" />
                  <span>{showOptions ? 'Gizle' : 'Detaylar'}</span>
                </button>
              </div>
            </div>

            {showOptions && (
              <div className="p-3 rounded-[var(--orb-radius-xl)] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] space-y-2.5">
                <Select
                  label="Davet Geçerlilik Süresi"
                  value={expiresInHours}
                  onChange={(e) => setExpiresInHours(e.target.value)}
                  options={[
                    { value: '1', label: '1 saat' },
                    { value: '6', label: '6 saat' },
                    { value: '24', label: '24 saat (1 gün)' },
                    { value: '168', label: '7 gün (Varsayılan)' },
                    { value: '0', label: 'Süresiz' },
                  ]}
                />
                <Input
                  label="Kişisel Davet Notu (İsteğe bağlı)"
                  value={customNote}
                  maxLength={140}
                  onChange={(e) => setCustomNote(e.target.value)}
                  placeholder="Örn: Akşam sesli sohbete bekliyoruz!"
                />
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="rounded-[var(--orb-radius-lg)] border border-[var(--orb-danger)] bg-[var(--orb-danger-soft)] px-3 py-2 text-xs text-[var(--orb-danger-text)]"
              >
                {errorMsg}
              </div>
            )}

            {ownedServers.length === 0 && otherServers.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <Icon icon={Users} size="lg" tone="muted" className="mx-auto" />
                <p className="text-xs text-[var(--orb-text-muted)]">
                  {servers.length === 0
                    ? 'Henüz davet gönderebileceğin bir sunucuya üye değilsin.'
                    : 'Aramana uygun sunucu bulunamadı.'}
                </p>
              </div>
            ) : (
              <>
                {ownedServers.length > 0 && (
                  <div className="space-y-2">
                    <p className="px-0.5 text-xs font-semibold text-[var(--orb-text-muted)]">
                      Sahibi oldukların
                    </p>
                    <div className="rounded-[var(--orb-radius-xl)] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] divide-y divide-[var(--orb-divider)] overflow-hidden">
                      {ownedServers.map(renderServerRow)}
                    </div>
                  </div>
                )}

                {otherServers.length > 0 && (
                  <div className="space-y-2">
                    <p className="px-0.5 text-xs font-semibold text-[var(--orb-text-muted)]">
                      Diğer sunucular
                    </p>
                    <div className="rounded-[var(--orb-radius-xl)] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] divide-y divide-[var(--orb-divider)] overflow-hidden">
                      {otherServers.map(renderServerRow)}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

/**
 * Sunucu Menüsü / Başlığı -> "Sunucuya Davet Et" Detaylı Pencere
 * Arkadaşları ve DM kişilerini arayarak doğrudan DM ile 7 günlük davet gönderme,
 * aktif davet bağlantısını kopyalama ve (yetkiliyse) süre/kullanım limitli özel bağlantı üretme.
 */
export function ServerInviteModal({
  open,
  server,
  profile,
  contacts,
  friendUids = [],
  serverMemberUids = [],
  canManageInvites,
  onClose,
  onToast,
}: {
  open: boolean;
  server: OrbitServer | null;
  profile: UserPublicProfile;
  contacts: UserPublicProfile[];
  friendUids?: string[];
  serverMemberUids?: string[];
  canManageInvites: boolean;
  onClose: () => void;
  onToast?: (msg: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [activeCode, setActiveCode] = useState('');
  const [expiresHours, setExpiresHours] = useState('168');
  const [maxUsesOpt, setMaxUsesOpt] = useState('0');
  const [showLinkSettings, setShowLinkSettings] = useState(false);
  const [creatingLink, setCreatingLink] = useState(false);
  const [copied, setCopied] = useState(false);
  const [invitingUid, setInvitingUid] = useState<string | null>(null);
  const [invitedUids, setInvitedUids] = useState<Record<string, boolean>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !server) return;
    setSearch('');
    setActiveCode(server.inviteCode || 'ORBITRESMI');
    setExpiresHours('168');
    setMaxUsesOpt('0');
    setShowLinkSettings(false);
    setCreatingLink(false);
    setCopied(false);
    setInvitingUid(null);
    setInvitedUids({});
    setErrorMsg(null);
  }, [open, server]);

  const filteredContacts = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('tr');
    return contacts
      .filter((c) => c.uid !== profile.uid)
      .filter(
        (c) =>
          !q ||
          c.displayName.toLocaleLowerCase('tr').includes(q) ||
          c.username.toLocaleLowerCase('tr').includes(q)
      )
      .sort((a, b) => {
        const rank = (uid: string) => serverMemberUids.includes(uid) ? 2 : friendUids.includes(uid) ? 0 : 1;
        return rank(a.uid) - rank(b.uid) || a.displayName.localeCompare(b.displayName, 'tr');
      })
      .slice(0, 30);
  }, [contacts, profile.uid, search, friendUids, serverMemberUids]);

  if (!open || !server) return null;

  const inviteUrl = `https://orbit.chat/davet/${activeCode || server.inviteCode}`;
  const hoursNum = Number(expiresHours) || 0;
  const maxUsesNum = Number(maxUsesOpt) || 0;

  const handleCopy = () => {
    void navigator.clipboard?.writeText(inviteUrl);
    setCopied(true);
    onToast?.(`Davet bağlantısı kopyalandı: ${activeCode || server.inviteCode}`);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleCreateCustomLink = async () => {
    if (!canManageInvites || creatingLink) return;
    setErrorMsg(null);
    setCreatingLink(true);
    try {
      const created = await createServerInviteWithOptions({
        server,
        createdBy: profile.uid,
        expiresInHours: hoursNum,
        maxUses: maxUsesNum,
      });
      setActiveCode(created.code);
      void navigator.clipboard?.writeText(`https://orbit.chat/davet/${created.code}`);
      setCopied(true);
      onToast?.(`Yeni davet bağlantısı oluşturuldu ve kopyalandı: ${created.code}`);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setErrorMsg('Yeni davet bağlantısı oluşturulamadı.');
    } finally {
      setCreatingLink(false);
    }
  };

  const handleInviteContact = async (contact: UserPublicProfile) => {
    if (invitingUid || invitedUids[contact.uid]) return;
    setErrorMsg(null);
    setInvitingUid(contact.uid);
    try {
      const res = await sendServerInviteViaDm({
        sender: profile,
        recipient: contact,
        server,
        expiresInHours: hoursNum,
        maxUses: maxUsesNum,
        existingCode: activeCode !== server.inviteCode ? activeCode : undefined,
      });
      setActiveCode(res.code);
      setInvitedUids((prev) => ({ ...prev, [contact.uid]: true }));
      onToast?.(`${contact.displayName} kullanıcısına sunucu daveti gönderildi.`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error && err.message
          ? err.message
          : 'Davet gönderilirken bir hata oluştu.'
      );
    } finally {
      setInvitingUid(null);
    }
  };

  const expiryDescription =
    hoursNum === 168
      ? 'Davetler 7 gün içinde geçersiz olacak.'
      : hoursNum > 0
        ? `Davet bağlantısı ${hoursNum >= 24 ? `${Math.round(hoursNum / 24)} gün` : `${hoursNum} saat`} geçerli olacak.`
        : 'Davet bağlantısı süresiz geçerli olacak.';

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      title={`${server.name} · Üye Davet Et`}
      description={`${server.memberCount.toLocaleString('tr-TR')} Üye · ${server.onlineCount.toLocaleString('tr-TR')} Çevrimiçi`}
    >
      <div className="space-y-4">
        {/* Server Header Summary */}
        <div className="flex items-center gap-3 p-3 rounded-[var(--orb-radius-xl)] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)]">
          <ServerRowIcon
            serverId={server.id}
            name={server.name}
            initials={server.initials}
            iconColor={server.iconColor}
            iconUrl={server.iconUrl}
            sizeClass="w-11 h-11"
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-[var(--orb-text-primary)] truncate">
              {server.name}
            </p>
            <p className="text-xs text-[var(--orb-text-muted)]">
              Arkadaşlarına DM ile doğrudan davet gönder veya bağlantıyı paylaş.
            </p>
          </div>
        </div>

        {/* Friend / Contact Quick Invite List */}
        <div className="space-y-2.5">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            leftIcon={Search}
            placeholder="Arkadaş veya kişi ara..."
            aria-label="Arkadaş veya kişi ara"
          />

          <div className="max-h-56 overflow-y-auto orbit-scroll rounded-[var(--orb-radius-xl)] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] divide-y divide-[var(--orb-divider)]">
            {filteredContacts.length === 0 ? (
              <div className="py-7 px-4 text-center space-y-1">
                <Icon icon={UserPlus} size="md" tone="muted" className="mx-auto" />
                <p className="text-xs text-[var(--orb-text-muted)]">
                  {contacts.length === 0
                    ? 'Henüz hızlı davet gönderebileceğin arkadaş veya DM kişisi yok.'
                    : 'Aramana uygun kişi bulunamadı.'}
                </p>
              </div>
            ) : (
              filteredContacts.map((c, index) => {
                const invited = Boolean(invitedUids[c.uid]);
                const busy = invitingUid === c.uid;
                const isMember = serverMemberUids.includes(c.uid);
                const isFriend = friendUids.includes(c.uid);
                const groupLabel = isMember ? 'Sunucuda' : isFriend ? 'Arkadaşların' : 'Diğer kişiler';
                const previous = filteredContacts[index - 1];
                const previousLabel = previous
                  ? serverMemberUids.includes(previous.uid) ? 'Sunucuda' : friendUids.includes(previous.uid) ? 'Arkadaşların' : 'Diğer kişiler'
                  : '';
                return (
                  <React.Fragment key={c.uid}>
                  {groupLabel !== previousLabel && (
                    <p className="px-3.5 py-2 text-[11px] font-bold uppercase tracking-wider text-[var(--orb-text-muted)]">
                      {groupLabel}
                    </p>
                  )}
                  <div
                    className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <span className="relative shrink-0">
                        <OrbitAvatar
                          avatarId={c.avatarId}
                          customUrl={c.customAvatarUrl}
                          displayName={c.displayName}
                          size="sm"
                        />
                        <span
                          className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-[var(--orb-bg-dock)] ${
                            ORBIT_STATUS_META[c.status || 'offline'].dotClass
                          }`}
                        />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[var(--orb-text-primary)] truncate">
                          {c.displayName}
                        </p>
                        <p className="text-[11px] text-[var(--orb-text-muted)] truncate">
                          @{c.username}
                        </p>
                      </div>
                    </div>

                    {isMember ? (
                      <span className="text-[11px] font-semibold text-[var(--orb-text-muted)]">Sunucuda</span>
                    ) : (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      loading={busy}
                      disabled={invited || Boolean(invitingUid && !busy)}
                      leftIcon={invited ? Check : Send}
                      className={
                        invited
                          ? '!text-[var(--orb-success-text)] !border-[var(--orb-success)]/40 !bg-[var(--orb-success-soft)]'
                          : undefined
                      }
                      onClick={() => void handleInviteContact(c)}
                    >
                      {invited ? 'Davet edildi' : 'Davet et'}
                    </Button>
                    )}
                  </div>
                  </React.Fragment>
                );
              })
            )}
          </div>
        </div>

        {/* Invite Link Box + Settings */}
        <div className="space-y-2 pt-1 border-t border-[var(--orb-divider)]">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[var(--orb-text-muted)] inline-flex items-center gap-1.5">
              <Icon icon={Link2} size="xs" tone="accent" />
              <span>Veya sunucu davet bağlantısı gönder</span>
            </p>
            {canManageInvites && (
              <button
                type="button"
                onClick={() => setShowLinkSettings((v) => !v)}
                className="text-xs font-semibold text-[var(--orb-accent-text)] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <Clock className="w-3.5 h-3.5" />
                <span>{showLinkSettings ? 'Ayarları Gizle' : 'Bağlantıyı Düzenle'}</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 p-2 rounded-[var(--orb-radius-lg)] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)]">
            <code className="flex-1 min-w-0 truncate text-xs font-mono text-[var(--orb-text-primary)] px-1.5">
              {inviteUrl}
            </code>
            <Button
              type="button"
              variant={copied ? 'secondary' : 'primary'}
              size="sm"
              leftIcon={copied ? Check : Copy}
              onClick={handleCopy}
            >
              {copied ? 'Kopyalandı' : 'Kopyala'}
            </Button>
          </div>

          <p className="text-[11px] text-[var(--orb-text-muted)]">
            {expiryDescription}
            {maxUsesNum > 0 ? ` · En fazla ${maxUsesNum} kullanım.` : ''}
          </p>

          {showLinkSettings && canManageInvites && (
            <div className="p-3 rounded-[var(--orb-radius-xl)] bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <Select
                  label="Geçerlilik Süresi"
                  value={expiresHours}
                  onChange={(e) => setExpiresHours(e.target.value)}
                  options={[
                    { value: '0.5', label: '30 dakika' },
                    { value: '1', label: '1 saat' },
                    { value: '6', label: '6 saat' },
                    { value: '12', label: '12 saat' },
                    { value: '24', label: '1 gün' },
                    { value: '168', label: '7 gün (Varsayılan)' },
                    { value: '0', label: 'Süresiz' },
                  ]}
                />
                <Select
                  label="Maksimum Kullanım"
                  value={maxUsesOpt}
                  onChange={(e) => setMaxUsesOpt(e.target.value)}
                  options={[
                    { value: '0', label: 'Sınırsız' },
                    { value: '1', label: '1 kullanım' },
                    { value: '5', label: '5 kullanım' },
                    { value: '10', label: '10 kullanım' },
                    { value: '25', label: '25 kullanım' },
                    { value: '50', label: '50 kullanım' },
                    { value: '100', label: '100 kullanım' },
                  ]}
                />
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                fullWidth
                loading={creatingLink}
                leftIcon={Link2}
                onClick={() => void handleCreateCustomLink()}
              >
                {creatingLink ? 'Oluşturuluyor...' : 'Bu Ayarlarla Yeni Bağlantı Oluştur'}
              </Button>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="rounded-[var(--orb-radius-lg)] border border-[var(--orb-danger)] bg-[var(--orb-danger-soft)] px-3 py-2 text-xs text-[var(--orb-danger-text)]"
            >
              {errorMsg}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
