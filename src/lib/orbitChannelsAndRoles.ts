import { ORBIT_PERMISSION_META } from './orbitPermissions';
import type {
  OrbitPermissionKey,
  ServerCategoryItem,
  ServerChannelItem,
  ServerMemberItem,
  ServerRoleItem,
} from './orbitTypes';

const PERM_LABEL_MAP = new Map<OrbitPermissionKey, string>(
  ORBIT_PERMISSION_META.map((item) => [item.key, item.label])
);

export type ChannelDirectoryFilter = 'all' | 'favorites' | 'muted';

export function getRoleMemberCount(
  role: ServerRoleItem,
  members: ServerMemberItem[]
): number {
  if (role.isDefault || role.id === 'role-everyone') {
    return members.length;
  }
  return members.filter((m) => m.roleIds?.includes(role.id)).length;
}

export function getRoleAccessiblePrivateChannels(
  role: ServerRoleItem,
  channels: ServerChannelItem[],
  categories: ServerCategoryItem[]
): ServerChannelItem[] {
  const isAdmin = role.permissions.includes('administrator');
  return channels.filter((ch) => {
    if (!ch.isPrivate) return false;
    if (isAdmin) return true;
    const chOverride = ch.permissionOverrides?.[role.id];
    if (chOverride?.allow?.includes('viewChannel')) return true;
    if (chOverride?.deny?.includes('viewChannel')) return false;
    const cat = categories.find((c) => c.id === ch.categoryId);
    const catOverride = cat?.permissionOverrides?.[role.id];
    if (catOverride?.allow?.includes('viewChannel')) return true;
    return false;
  });
}

export function summarizeRolePermissions(
  permissions: OrbitPermissionKey[],
  limit = 4
): string {
  if (permissions.includes('administrator')) {
    return 'Tüm Sunucu İzinleri (Yönetici)';
  }
  if (permissions.length === 0) {
    return 'Özel izin tanımlanmadı';
  }
  const labels = permissions
    .map((key) => PERM_LABEL_MAP.get(key))
    .filter((label): label is string => Boolean(label));
  if (labels.length <= limit) {
    return labels.join(' · ');
  }
  const shown = labels.slice(0, limit).join(' · ');
  return `${shown} · +${labels.length - limit} izin`;
}

export function isChannelMutedForMember(
  channelId: string,
  mutedChannelIds?: string[],
  channelNotifications?: Record<string, 'all' | 'mentions' | 'muted'>
): boolean {
  return Boolean(
    mutedChannelIds?.includes(channelId) || channelNotifications?.[channelId] === 'muted'
  );
}

export function filterChannelsForDirectory(
  channels: ServerChannelItem[],
  categories: ServerCategoryItem[],
  opts: {
    search: string;
    filter: ChannelDirectoryFilter;
    favoriteIds: string[];
    mutedChannelIds?: string[];
    channelNotifications?: Record<string, 'all' | 'mentions' | 'muted'>;
  }
): ServerChannelItem[] {
  const q = opts.search.trim().toLowerCase();
  const favSet = new Set(opts.favoriteIds);
  const categoryNameById = new Map(categories.map((c) => [c.id, c.name.toLowerCase()]));

  return channels.filter((ch) => {
    if (opts.filter === 'favorites' && !favSet.has(ch.id)) return false;
    const isMuted = isChannelMutedForMember(
      ch.id,
      opts.mutedChannelIds,
      opts.channelNotifications
    );
    if (opts.filter === 'muted' && !isMuted) return false;
    if (!q) return true;
    const catName = categoryNameById.get(ch.categoryId) || '';
    return (
      ch.name.toLowerCase().includes(q) ||
      ch.topic.toLowerCase().includes(q) ||
      catName.includes(q)
    );
  });
}
