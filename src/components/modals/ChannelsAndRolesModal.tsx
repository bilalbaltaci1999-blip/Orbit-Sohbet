import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  Crown,
  FolderPlus,
  Hash,
  Image as ImageIcon,
  Layers,
  Lock,
  Megaphone,
  MessagesSquare,
  Plus,
  ScrollText,
  Search,
  Shield,
  SlidersHorizontal,
  Star,
  Volume2,
} from 'lucide-react';
import {
  Button,
  Icon,
  IconButton,
  Input,
  Modal,
  ScrollArea,
  Switch,
  Tabs,
} from '../../design-system';
import {
  filterChannelsForDirectory,
  getRoleAccessiblePrivateChannels,
  getRoleMemberCount,
  isChannelMutedForMember,
  summarizeRolePermissions,
  type ChannelDirectoryFilter,
} from '../../lib/orbitChannelsAndRoles';
import { getMemberRoles } from '../../lib/orbitPermissions';
import type {
  JoinedServerRef,
  OrbitServer,
  ServerCategoryItem,
  ServerChannelItem,
  ServerMemberItem,
  ServerRoleItem,
  UserPublicProfile,
} from '../../lib/orbitTypes';

function getChannelVisual(type: ServerChannelItem['type']) {
  switch (type) {
    case 'announcement':
      return { icon: Megaphone, tone: 'warning' as const, label: 'Duyuru' };
    case 'voice':
      return { icon: Volume2, tone: 'success' as const, label: 'Ses' };
    case 'rules':
      return { icon: ScrollText, tone: 'info' as const, label: 'Kurallar' };
    case 'forum':
      return { icon: MessagesSquare, tone: 'accent' as const, label: 'Forum' };
    case 'media':
      return { icon: ImageIcon, tone: 'accent' as const, label: 'Medya' };
    default:
      return { icon: Hash, tone: 'accent' as const, label: 'Metin' };
  }
}

export function ChannelsAndRolesModal({
  open,
  initialTab = 'channels',
  server,
  membership,
  profile,
  channels,
  categories,
  roles,
  members,
  currentMember,
  canManageChannels,
  canManageRoles,
  voiceConnectedChannelId,
  onClose,
  onSelectChannel,
  onToggleFavorite,
  onToggleMuteChannel,
  onToggleHideMutedChannels,
  onToggleVoiceJoin,
  onOpenCreateChannel,
  onOpenCreateCategory,
  onOpenCategorySettings,
  onOpenChannelSettings,
  onOpenRoleManager,
}: {
  open: boolean;
  initialTab?: 'channels' | 'roles';
  server: OrbitServer | null;
  membership: JoinedServerRef | null;
  profile: UserPublicProfile;
  channels: ServerChannelItem[];
  categories: ServerCategoryItem[];
  roles: ServerRoleItem[];
  members: ServerMemberItem[];
  currentMember: ServerMemberItem | null;
  canManageChannels: boolean;
  canManageRoles: boolean;
  voiceConnectedChannelId?: string | null;
  onClose: () => void;
  onSelectChannel: (channelId: string) => void;
  onToggleFavorite: (channelId: string) => void;
  onToggleMuteChannel: (channelId: string) => void;
  onToggleHideMutedChannels: (hide: boolean) => void;
  onToggleVoiceJoin?: (channelId: string) => void;
  onOpenCreateChannel: (categoryId?: string) => void;
  onOpenCreateCategory: () => void;
  onOpenCategorySettings: (category: ServerCategoryItem) => void;
  onOpenChannelSettings: (channel: ServerChannelItem, initialSubView?: 'main' | 'permissions') => void;
  onOpenRoleManager: (roleId?: string, initialTab?: 'roles' | 'members') => void;
}) {
  const [tab, setTab] = useState<'channels' | 'roles'>(initialTab);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<ChannelDirectoryFilter>('all');

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setSearch('');
    setFilter('all');
  }, [open, initialTab]);

  const favoriteIds = membership?.favoriteChannelIds || [];
  const mutedIds = membership?.mutedChannelIds || [];
  const channelNotifications = membership?.channelNotifications;

  const filteredChannels = useMemo(
    () =>
      filterChannelsForDirectory(channels, categories, {
        search,
        filter,
        favoriteIds,
        mutedChannelIds: mutedIds,
        channelNotifications,
      }),
    [channels, categories, search, filter, favoriteIds, mutedIds, channelNotifications]
  );

  const sortedCategories = useMemo(
    () => [...categories].sort((a, b) => a.position - b.position),
    [categories]
  );

  const categorizedGroups = useMemo(() => {
    const groups: { category: ServerCategoryItem | null; items: ServerChannelItem[] }[] = [];
    const seenIds = new Set<string>();
    for (const cat of sortedCategories) {
      const items = filteredChannels
        .filter((ch) => ch.categoryId === cat.id)
        .sort((a, b) => a.position - b.position);
      if (items.length > 0 || (!search.trim() && filter === 'all')) {
        items.forEach((ch) => seenIds.add(ch.id));
        groups.push({ category: cat, items });
      }
    }
    const orphans = filteredChannels
      .filter((ch) => !seenIds.has(ch.id))
      .sort((a, b) => a.position - b.position);
    if (orphans.length > 0) {
      groups.push({ category: null, items: orphans });
    }
    return groups;
  }, [sortedCategories, filteredChannels, search, filter]);

  const sortedRoles = useMemo(
    () => [...roles].sort((a, b) => b.position - a.position),
    [roles]
  );

  const viewerRoles = useMemo(
    () => getMemberRoles(currentMember, roles),
    [currentMember, roles]
  );

  const isViewerOwner = Boolean(
    (server && server.ownerUid === profile.uid) || currentMember?.role === 'owner'
  );

  const mutedCount = useMemo(
    () =>
      channels.filter((ch) =>
        isChannelMutedForMember(ch.id, mutedIds, channelNotifications)
      ).length,
    [channels, mutedIds, channelNotifications]
  );

  if (!open) return null;

  const renderChannelRow = (ch: ServerChannelItem) => {
    const visual = getChannelVisual(ch.type);
    const isFav = favoriteIds.includes(ch.id);
    const isMuted = isChannelMutedForMember(ch.id, mutedIds, channelNotifications);
    const isConnectedVoice = ch.type === 'voice' && voiceConnectedChannelId === ch.id;
    const activeVoiceCount =
      ch.type === 'voice'
        ? members.filter(
            (m) =>
              (m.uid === profile.uid && isConnectedVoice) ||
              (m.uid !== profile.uid && m.voiceChannelId === ch.id)
          ).length
        : 0;

    const metaParts: string[] = [visual.label];
    if (ch.type === 'voice' && activeVoiceCount > 0) {
      metaParts.push(`${activeVoiceCount} kişi seste`);
    }
    if (ch.isPrivate) metaParts.push('Özel kanal');
    if (typeof ch.slowmodeSeconds === 'number' && ch.slowmodeSeconds > 0) {
      metaParts.push(`${ch.slowmodeSeconds} sn yavaş mod`);
    }
    if (ch.topic.trim()) {
      metaParts.push(ch.topic.trim());
    }

    return (
      <div
        key={ch.id}
        className="px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-[var(--orb-bg-hover)] transition-colors"
      >
        <button
          type="button"
          onClick={() => {
            onSelectChannel(ch.id);
            onClose();
          }}
          className="min-h-[44px] flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
        >
          <Icon
            icon={visual.icon}
            size="md"
            tone={isConnectedVoice ? 'success' : isMuted ? 'muted' : visual.tone}
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className={`text-sm font-semibold truncate ${
                  isConnectedVoice
                    ? 'text-[var(--orb-success-text)]'
                    : isMuted
                      ? 'text-[var(--orb-text-muted)]'
                      : 'text-[var(--orb-text-primary)]'
                }`}
              >
                {ch.name}
              </span>
              {ch.isPrivate && (
                <Icon
                  icon={Lock}
                  size="xs"
                  tone="muted"
                  label="Özel kanal"
                  className="shrink-0"
                />
              )}
              {isMuted && (
                <Icon
                  icon={BellOff}
                  size="xs"
                  tone="muted"
                  label="Sessizde"
                  className="shrink-0"
                />
              )}
            </div>
            <p className="text-[11px] text-[var(--orb-text-muted)] truncate">
              {metaParts.join(' · ')}
            </p>
          </div>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          {ch.type === 'voice' && onToggleVoiceJoin && (
            <Button
              type="button"
              size="sm"
              variant={isConnectedVoice ? 'danger' : 'secondary'}
              onClick={() => onToggleVoiceJoin(ch.id)}
              className="mr-0.5"
            >
              {isConnectedVoice ? 'Ayrıl' : 'Katıl'}
            </Button>
          )}
          <IconButton
            icon={Star}
            label={isFav ? 'Favorilerden çıkar' : 'Favorilere ekle'}
            size="sm"
            active={isFav}
            onClick={() => onToggleFavorite(ch.id)}
            className={isFav ? 'text-[var(--orb-warning-text)]' : ''}
          />
          <IconButton
            icon={isMuted ? BellOff : Bell}
            label={isMuted ? 'Kanal sesini aç' : 'Kanalı sessize al'}
            size="sm"
            active={isMuted}
            onClick={() => onToggleMuteChannel(ch.id)}
            className={isMuted ? 'text-[var(--orb-warning-text)]' : ''}
          />
          {(canManageChannels || canManageRoles) && (
            <IconButton
              icon={SlidersHorizontal}
              label="Kanal ayarları ve izinleri"
              size="sm"
              onClick={() => {
                onClose();
                onOpenChannelSettings(ch, 'permissions');
              }}
            />
          )}
        </div>
      </div>
    );
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      bodyClassName="p-0 overflow-hidden flex-1 min-h-0 flex flex-col"
      title={
        <span className="inline-flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-[var(--orb-radius-lg)] bg-[var(--orb-accent-soft)] flex items-center justify-center shrink-0">
            <Icon icon={Layers} size="md" tone="accent" />
          </span>
          <span>Kanallar ve Roller</span>
        </span>
      }
      description={server ? `${server.name} · ${channels.length} kanal · ${roles.length} rol` : undefined}
      headerActions={
        <Tabs
          variant="segmented"
          ariaLabel="Kanallar ve Roller sekmeleri"
          value={tab}
          onChange={(v) => setTab(v as 'channels' | 'roles')}
          className="space-y-0"
          items={[
            { id: 'channels', label: 'Kanallar', badge: channels.length },
            { id: 'roles', label: 'Roller', badge: roles.length },
          ]}
        />
      }
    >
      {tab === 'channels' ? (
        <ScrollArea className="flex-1 min-h-0">
          <div className="p-4 sm:p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-4">
            <div className="flex flex-col sm:flex-row gap-2.5 sm:items-center justify-between">
              <div className="flex-1 min-w-0">
                <Input
                  leftIcon={Search}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Kanal adı, kategori veya konu ara..."
                  aria-label="Kanal ara"
                />
              </div>
              {canManageChannels && (
                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    leftIcon={FolderPlus}
                    onClick={() => {
                      onClose();
                      onOpenCreateCategory();
                    }}
                  >
                    Kategori
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    leftIcon={Plus}
                    onClick={() => {
                      onClose();
                      onOpenCreateChannel(categories[0]?.id);
                    }}
                  >
                    Kanal Oluştur
                  </Button>
                </div>
              )}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <Tabs
                variant="segmented"
                ariaLabel="Kanal görünüm filtresi"
                value={filter}
                onChange={(v) => setFilter(v as ChannelDirectoryFilter)}
                className="space-y-0"
                items={[
                  { id: 'all', label: 'Tümü', badge: channels.length },
                  { id: 'favorites', label: 'Favoriler', badge: favoriteIds.length },
                  { id: 'muted', label: 'Sessizdekiler', badge: mutedCount },
                ]}
              />

              {membership && (
                <div className="sm:max-w-xs w-full bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] rounded-[var(--orb-radius-lg)] overflow-hidden">
                  <Switch
                    label="Sessiz kanalları gizle"
                    checked={Boolean(membership.hideMutedChannels)}
                    onChange={onToggleHideMutedChannels}
                  />
                </div>
              )}
            </div>

            {categorizedGroups.length === 0 ? (
              <div className="bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] rounded-[var(--orb-radius-xl)] py-10 px-4 text-center space-y-1">
                <p className="text-sm font-semibold text-[var(--orb-text-primary)]">
                  Eşleşen kanal bulunamadı
                </p>
                <p className="text-xs text-[var(--orb-text-muted)]">
                  Arama terimini değiştir veya filtreyi sıfırla.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {categorizedGroups.map(({ category, items }) => (
                  <section key={category?.id || 'uncategorized'} className="space-y-1.5">
                    <div className="px-1 flex items-center justify-between gap-2">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--orb-text-muted)] truncate">
                        {category ? category.name : 'Diğer Kanallar'} · {items.length}
                      </p>
                      {category && (canManageChannels || canManageRoles) && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenCategorySettings(category);
                            }}
                            className="text-[11px] font-medium text-[var(--orb-text-muted)] hover:text-[var(--orb-text-primary)] px-1.5 py-0.5 rounded-[var(--orb-radius-sm)] hover:bg-[var(--orb-bg-hover)] cursor-pointer transition-colors"
                          >
                            İzinler
                          </button>
                          {canManageChannels && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenCreateChannel(category.id);
                              }}
                              className="text-[11px] font-medium text-[var(--orb-accent-text)] hover:underline px-1.5 py-0.5 cursor-pointer"
                            >
                              + Kanal
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] rounded-[var(--orb-radius-xl)] divide-y divide-[var(--orb-divider)] overflow-hidden">
                      {items.length === 0 ? (
                        <p className="px-4 py-4 text-xs text-[var(--orb-text-muted)]">
                          Bu kategoride henüz kanal yok.
                        </p>
                      ) : (
                        items.map((ch) => renderChannelRow(ch))
                      )}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </div>
        </ScrollArea>
      ) : (
        <ScrollArea className="flex-1 min-h-0">
          <div className="p-4 sm:p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-5">
            {/* Viewer Roles Overview */}
            <section className="space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-1">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--orb-text-muted)]">
                    Senin Rollerin
                  </p>
                  <p className="text-xs text-[var(--orb-text-muted)]">
                    Görüntüleyebildiğin {channels.length} kanaldan sorumlu yetki katmanların
                  </p>
                </div>

                <Button
                  type="button"
                  variant={canManageRoles ? 'primary' : 'secondary'}
                  size="sm"
                  leftIcon={Shield}
                  onClick={() => {
                    onClose();
                    onOpenRoleManager(undefined, canManageRoles ? 'members' : 'roles');
                  }}
                >
                  {canManageRoles ? 'Rolleri & Üyeleri Yönet' : 'Rol İzinlerini İncele'}
                </Button>
              </div>

              <div className="bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] rounded-[var(--orb-radius-xl)] p-4 space-y-2">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
                  {isViewerOwner && (
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--orb-warning-text)]">
                      <Icon icon={Crown} size="sm" tone="warning" />
                      <span>Sunucu Sahibi</span>
                    </span>
                  )}
                  {viewerRoles.map((r) => (
                    <span
                      key={r.id}
                      className="inline-flex items-center gap-1.5 font-semibold text-[var(--orb-text-primary)]"
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: r.color }}
                        aria-hidden="true"
                      />
                      <span>{r.name}</span>
                    </span>
                  ))}
                  <span className="inline-flex items-center gap-1.5 font-medium text-[var(--orb-text-muted)]">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0 bg-[#99AAB5]"
                      aria-hidden="true"
                    />
                    <span>@herkes (Temel)</span>
                  </span>
                </div>
                {viewerRoles.length === 0 && !isViewerOwner && (
                  <p className="text-xs text-[var(--orb-text-muted)]">
                    Şu anda sana atanmış ek bir özel rol bulunmuyor; sunucu varsayılanı olan{' '}
                    <strong className="text-[var(--orb-text-primary)]">@herkes</strong> izinleri geçerli.
                  </p>
                )}
              </div>
            </section>

            {/* Full Server Roles Directory */}
            <section className="space-y-2">
              <div className="px-1 flex items-center justify-between gap-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--orb-text-muted)]">
                  Sunucu Rolleri · {sortedRoles.length}
                </p>
                {canManageRoles && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenRoleManager(undefined, 'roles');
                    }}
                    className="text-xs font-semibold text-[var(--orb-accent-text)] hover:underline cursor-pointer"
                  >
                    Yeni Rol Oluştur / Sırala
                  </button>
                )}
              </div>

              {sortedRoles.length === 0 ? (
                <div className="bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] rounded-[var(--orb-radius-xl)] py-10 px-4 text-center space-y-2">
                  <p className="text-sm font-semibold text-[var(--orb-text-primary)]">
                    Henüz rol oluşturulmamış
                  </p>
                  <p className="text-xs text-[var(--orb-text-muted)]">
                    Roller &amp; İzin Yöneticisinden sunucu rollerini başlatabilirsin.
                  </p>
                </div>
              ) : (
                <div className="bg-[var(--orb-bg-dock)] border border-[var(--orb-border-subtle)] rounded-[var(--orb-radius-xl)] divide-y divide-[var(--orb-divider)] overflow-hidden">
                  {sortedRoles.map((role) => {
                    const memberCount = getRoleMemberCount(role, members);
                    const unlockedPrivate = getRoleAccessiblePrivateChannels(
                      role,
                      channels,
                      categories
                    );
                    const permSummary = summarizeRolePermissions(role.permissions);
                    const metaFlags = [
                      role.isDefault ? 'Varsayılan rol' : `Öncelik ${role.position}`,
                      role.hoist ? 'Üye listesinde ayrı' : null,
                      role.mentionable ? '@bahsedilebilir' : null,
                    ]
                      .filter(Boolean)
                      .join(' · ');

                    return (
                      <div key={role.id} className="p-4 space-y-2">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="w-3 h-3 rounded-full shrink-0"
                                style={{ backgroundColor: role.color }}
                                aria-hidden="true"
                              />
                              <h4 className="text-sm font-bold text-[var(--orb-text-primary)] truncate">
                                {role.name}
                              </h4>
                              <span className="text-xs text-[var(--orb-text-muted)] tabular-nums shrink-0">
                                · {memberCount} üye
                              </span>
                            </div>
                            <p className="text-[11px] text-[var(--orb-text-muted)]">{metaFlags}</p>
                          </div>

                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              onClose();
                              onOpenRoleManager(role.id, 'roles');
                            }}
                          >
                            {canManageRoles ? 'Düzenle' : 'İncele'}
                          </Button>
                        </div>

                        <p className="text-xs text-[var(--orb-text-primary)]/90 leading-relaxed">
                          {permSummary}
                        </p>

                        {unlockedPrivate.length > 0 && (
                          <div className="pt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--orb-text-muted)]">
                            <span className="inline-flex items-center gap-1 font-medium">
                              <Icon icon={Lock} size="xs" tone="muted" />
                              <span>Erişilen özel kanallar:</span>
                            </span>
                            {unlockedPrivate.map((ch) => (
                              <button
                                key={ch.id}
                                type="button"
                                onClick={() => {
                                  onSelectChannel(ch.id);
                                  onClose();
                                }}
                                className="font-semibold text-[var(--orb-accent-text)] hover:underline cursor-pointer"
                              >
                                #{ch.name}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </ScrollArea>
      )}
    </Modal>
  );
}
