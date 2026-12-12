import type {
  OrbitPermissionKey,
  OrbitServer,
  ServerCategoryItem,
  ServerChannelItem,
  ServerMemberItem,
  ServerRoleItem,
} from './orbitTypes';

export const ALL_ORBIT_PERMISSIONS: OrbitPermissionKey[] = [
  'administrator',
  'manageServer',
  'manageRoles',
  'manageChannels',
  'manageMessages',
  'kickMembers',
  'mentionEveryone',
  'viewChannel',
  'sendMessages',
  'connectVoice',
  'shareScreen',
  'attachFiles',
  'embedLinks',
  'addReactions',
  'createThreads',
  'pinMessages',
  'deleteMessages',
  'manageEmojis',
  'manageInvites',
];

export const DEFAULT_EVERYONE_PERMISSIONS: OrbitPermissionKey[] = [
  'viewChannel',
  'sendMessages',
  'connectVoice',
  'shareScreen',
  'attachFiles',
  'embedLinks',
  'addReactions',
  'createThreads',
];

export const ORBIT_PERMISSION_META: {
  key: OrbitPermissionKey;
  label: string;
  description: string;
  category: 'server' | 'channel';
}[] = [
  {
    key: 'administrator',
    label: 'Yönetici',
    description: 'Tüm izinleri verir ve kanal kısıtlamalarını atlar.',
    category: 'server',
  },
  {
    key: 'manageServer',
    label: 'Sunucuyu Yönet',
    description: 'Sunucu adını, açıklamasını, ikonunu ve keşfet ayarını düzenler.',
    category: 'server',
  },
  {
    key: 'manageRoles',
    label: 'Rolleri Yönet',
    description: 'Yeni roller oluşturur, düzenler ve üyelere rol atar.',
    category: 'server',
  },
  {
    key: 'manageChannels',
    label: 'Kanalları Yönet',
    description: 'Kanal ve kategori oluşturur, düzenler veya siler.',
    category: 'channel',
  },
  {
    key: 'manageMessages',
    label: 'Mesajları Yönet',
    description: 'Diğer üyelerin mesajlarını sabitleyebilir veya silebilir.',
    category: 'channel',
  },
  {
    key: 'kickMembers',
    label: 'Üyeleri Yönet',
    description: 'Topluluk düzeni için üye işlemlerini yönetebilir.',
    category: 'server',
  },
  {
    key: 'mentionEveryone',
    label: '@everyone Bahsetme',
    description: 'Tüm sunucuya veya role toplu bildirim gönderebilir.',
    category: 'channel',
  },
  {
    key: 'viewChannel',
    label: 'Kanalı Görüntüle',
    description: 'Metin, duyuru, forum, medya ve ses kanallarını görebilir.',
    category: 'channel',
  },
  {
    key: 'sendMessages',
    label: 'Mesaj Gönder',
    description: 'Kanallarda mesaj yazabilir ve yanıtlayabilir.',
    category: 'channel',
  },
  {
    key: 'connectVoice',
    label: 'Sesli Kanala Katıl',
    description: 'Ses odalarına bağlanabilir ve ses panelini kullanabilir.',
    category: 'channel',
  },
  {
    key: 'shareScreen',
    label: 'Ekran Paylaşımı',
    description: 'Ses kanallarında canlı ekran, pencere ve sekme yayını başlatabilir.',
    category: 'channel',
  },
  {
    key: 'attachFiles',
    label: 'Dosya & Medya Ekle',
    description: 'Görsel, GIF ve sesli mesaj ekleri paylaşabilir.',
    category: 'channel',
  },
  {
    key: 'embedLinks',
    label: 'Bağlantı Önizlemesi',
    description: 'Gönderilen URL bağlantılarında zengin önizleme gösterebilir.',
    category: 'channel',
  },
  {
    key: 'addReactions',
    label: 'Tepki Ekle',
    description: 'Mesajlara emoji veya sunucu emojisi tepkisi ekleyebilir.',
    category: 'channel',
  },
  {
    key: 'createThreads',
    label: 'Alt Konu Aç',
    description: 'Mesajlar altında yeni tartışma alt konuları başlatabilir.',
    category: 'channel',
  },
  {
    key: 'pinMessages',
    label: 'Mesaj Sabitle',
    description: 'Önemli mesajları kanal sabitleme listesine ekleyip çıkarabilir.',
    category: 'channel',
  },
  {
    key: 'deleteMessages',
    label: 'Başkasının Mesajını Sil',
    description: 'Moderasyon amacıyla diğer üyelerin mesajlarını silebilir.',
    category: 'channel',
  },
  {
    key: 'manageEmojis',
    label: 'Özel Emojileri Yönet',
    description: 'Sunucuya özel emoji yükleyebilir veya kaldırabilir.',
    category: 'server',
  },
  {
    key: 'manageInvites',
    label: 'Davetleri Yönet',
    description: 'Süreli/limitli davetler oluşturabilir ve aktif davetleri iptal edebilir.',
    category: 'server',
  },
];

export const ROLE_COLOR_PRESETS = [
  '#99AAB5',
  '#5865F2',
  '#23A55A',
  '#F59E0B',
  '#EC4899',
  '#EF4444',
  '#38BDF8',
  '#A855F7',
  '#14B8A6',
] as const;

export function resolveMemberServerPermissions(
  server: OrbitServer | null | undefined,
  member: ServerMemberItem | null | undefined,
  roles: ServerRoleItem[]
): Set<OrbitPermissionKey> {
  if (!member) return new Set();
  if (server && server.ownerUid === member.uid) {
    return new Set(ALL_ORBIT_PERMISSIONS);
  }
  if (member.role === 'owner') {
    return new Set(ALL_ORBIT_PERMISSIONS);
  }

  const perms = new Set<OrbitPermissionKey>(DEFAULT_EVERYONE_PERMISSIONS);

  const defaultRole = roles.find((r) => r.isDefault || r.id === 'role-everyone');
  if (defaultRole) {
    perms.clear();
    defaultRole.permissions.forEach((p) => perms.add(p));
  }

  const assignedIds = new Set(member.roleIds || []);
  for (const role of roles) {
    if (assignedIds.has(role.id)) {
      role.permissions.forEach((p) => perms.add(p));
    }
  }

  if (member.role === 'admin') {
    perms.add('manageChannels');
    perms.add('manageMessages');
    perms.add('manageRoles');
    perms.add('manageServer');
    perms.add('mentionEveryone');
    perms.add('pinMessages');
    perms.add('deleteMessages');
    perms.add('manageEmojis');
    perms.add('manageInvites');
    perms.add('shareScreen');
  }

  if (perms.has('administrator')) {
    return new Set(ALL_ORBIT_PERMISSIONS);
  }

  return perms;
}

export function resolveMemberChannelPermissions(
  server: OrbitServer | null | undefined,
  member: ServerMemberItem | null | undefined,
  roles: ServerRoleItem[],
  channel: ServerChannelItem | null | undefined,
  category?: ServerCategoryItem | null
): Set<OrbitPermissionKey> {
  const base = resolveMemberServerPermissions(server, member, roles);
  if (!channel || !member) return base;
  if (base.has('administrator')) return new Set(ALL_ORBIT_PERMISSIONS);

  const perms = new Set<OrbitPermissionKey>(base);

  const applyOverridesMap = (overrides?: Record<string, { allow?: OrbitPermissionKey[]; deny?: OrbitPermissionKey[] }>) => {
    if (!overrides) return;
    const everyoneOverride = overrides['role-everyone'];
    if (everyoneOverride) {
      everyoneOverride.deny?.forEach((p) => perms.delete(p));
      everyoneOverride.allow?.forEach((p) => perms.add(p));
    }

    const roleAllow = new Set<OrbitPermissionKey>();
    const roleDeny = new Set<OrbitPermissionKey>();
    for (const roleId of member.roleIds || []) {
      const ov = overrides[roleId];
      if (!ov) continue;
      ov.deny?.forEach((p) => roleDeny.add(p));
      ov.allow?.forEach((p) => roleAllow.add(p));
    }

    roleDeny.forEach((p) => {
      if (!roleAllow.has(p)) {
        perms.delete(p);
      }
    });
    roleAllow.forEach((p) => perms.add(p));
  };

  if (category?.permissionOverrides) {
    applyOverridesMap(category.permissionOverrides);
  }

  // Private channels restrict viewChannel unless a role explicitly allows it
  if (channel.isPrivate) {
    perms.delete('viewChannel');
  }

  applyOverridesMap(channel.permissionOverrides);

  return perms;
}

export function getMemberRoles(
  member: ServerMemberItem | null | undefined,
  roles: ServerRoleItem[]
): ServerRoleItem[] {
  if (!member) return [];
  const assigned = new Set(member.roleIds || []);
  return roles
    .filter((r) => !r.isDefault && assigned.has(r.id))
    .sort((a, b) => b.position - a.position);
}

export function getHighestMemberRole(
  member: ServerMemberItem | null | undefined,
  roles: ServerRoleItem[]
): ServerRoleItem | null {
  const list = getMemberRoles(member, roles);
  return list[0] || null;
}

export function canManageTargetRole(
  actorIsOwner: boolean,
  actorHighestPosition: number,
  targetRole: ServerRoleItem
): boolean {
  if (actorIsOwner) return true;
  if (targetRole.isDefault) return false;
  return actorHighestPosition > targetRole.position;
}
