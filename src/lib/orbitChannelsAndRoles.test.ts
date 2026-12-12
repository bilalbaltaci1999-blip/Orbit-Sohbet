import { describe, expect, it } from 'vitest';
import {
  filterChannelsForDirectory,
  getRoleAccessiblePrivateChannels,
  getRoleMemberCount,
  isChannelMutedForMember,
  summarizeRolePermissions,
} from './orbitChannelsAndRoles';
import { getVoiceCueNotes, VOICE_SOUND_THEMES } from './orbitVoiceSounds';
import type { ServerCategoryItem, ServerChannelItem, ServerMemberItem, ServerRoleItem } from './orbitTypes';

const makeRole = (overrides: Partial<ServerRoleItem> = {}): ServerRoleItem =>
  ({
    id: 'role-mod',
    serverId: 'srv-1',
    name: 'Moderatör',
    color: '#5865F2',
    position: 5,
    permissions: ['viewChannel', 'sendMessages', 'manageMessages'],
    mentionable: true,
    hoist: true,
    isDefault: false,
    ...overrides,
  }) as ServerRoleItem;

const makeChannel = (overrides: Partial<ServerChannelItem> = {}): ServerChannelItem =>
  ({
    id: 'ch-1',
    serverId: 'srv-1',
    categoryId: 'cat-1',
    name: 'genel',
    topic: 'Genel sohbet',
    type: 'text',
    position: 0,
    isPrivate: false,
    createdBy: 'u1',
    ...overrides,
  }) as ServerChannelItem;

const makeCategory = (overrides: Partial<ServerCategoryItem> = {}): ServerCategoryItem =>
  ({
    id: 'cat-1',
    serverId: 'srv-1',
    name: 'Topluluk',
    position: 0,
    ...overrides,
  }) as ServerCategoryItem;

const makeMember = (uid: string, roleIds: string[] = []): ServerMemberItem =>
  ({
    uid,
    serverId: 'srv-1',
    displayName: `User ${uid}`,
    username: `user_${uid}`,
    avatarId: 'eclipse',
    status: 'online',
    role: 'member',
    roleIds,
  }) as ServerMemberItem;

describe('orbitChannelsAndRoles helpers', () => {
  it('computes member counts accurately for @herkes and custom roles', () => {
    const everyone = makeRole({ id: 'role-everyone', name: '@herkes', isDefault: true, position: 0 });
    const mod = makeRole({ id: 'role-mod' });
    const members = [
      makeMember('u1', ['role-mod']),
      makeMember('u2', []),
      makeMember('u3', ['role-mod', 'role-vip']),
    ];

    expect(getRoleMemberCount(everyone, members)).toBe(3);
    expect(getRoleMemberCount(mod, members)).toBe(2);
  });

  it('finds private channels unlocked directly or via category overrides or administrator', () => {
    const categories = [
      makeCategory({
        id: 'cat-staff',
        name: 'Yönetim',
        permissionOverrides: {
          'role-mod': { allow: ['viewChannel'], deny: [] },
        },
      }),
      makeCategory({ id: 'cat-pub', name: 'Genel' }),
    ];
    const channels = [
      makeChannel({ id: 'ch-open', categoryId: 'cat-pub', isPrivate: false }),
      makeChannel({
        id: 'ch-vip',
        name: 'vip-lounge',
        categoryId: 'cat-pub',
        isPrivate: true,
        permissionOverrides: {
          'role-vip': { allow: ['viewChannel'], deny: [] },
        },
      }),
      makeChannel({
        id: 'ch-mod-cat',
        name: 'mod-odasi',
        categoryId: 'cat-staff',
        isPrivate: true,
      }),
    ];

    const vipRole = makeRole({ id: 'role-vip', name: 'VIP' });
    const modRole = makeRole({ id: 'role-mod', name: 'Mod' });
    const adminRole = makeRole({ id: 'role-admin', name: 'Admin', permissions: ['administrator'] });

    expect(getRoleAccessiblePrivateChannels(vipRole, channels, categories).map((c) => c.id)).toEqual([
      'ch-vip',
    ]);
    expect(getRoleAccessiblePrivateChannels(modRole, channels, categories).map((c) => c.id)).toEqual([
      'ch-mod-cat',
    ]);
    expect(getRoleAccessiblePrivateChannels(adminRole, channels, categories).map((c) => c.id)).toEqual([
      'ch-vip',
      'ch-mod-cat',
    ]);
  });

  it('filters channel directory by search across name, topic, category and filter mode', () => {
    const categories = [
      makeCategory({ id: 'cat-1', name: 'Topluluk' }),
      makeCategory({ id: 'cat-2', name: 'Ses Odaları' }),
    ];
    const channels = [
      makeChannel({ id: 'ch-1', name: 'sohbet', categoryId: 'cat-1', topic: 'Günlük konular' }),
      makeChannel({ id: 'ch-2', name: 'duyurular', categoryId: 'cat-1', topic: 'Resmi haberler' }),
      makeChannel({ id: 'ch-3', name: 'oyun-ses', categoryId: 'cat-2', type: 'voice', topic: '' }),
    ];

    expect(
      filterChannelsForDirectory(channels, categories, {
        search: 'ses odaları',
        filter: 'all',
        favoriteIds: [],
      }).map((c) => c.id)
    ).toEqual(['ch-3']);

    expect(
      filterChannelsForDirectory(channels, categories, {
        search: '',
        filter: 'favorites',
        favoriteIds: ['ch-2'],
      }).map((c) => c.id)
    ).toEqual(['ch-2']);

    expect(
      filterChannelsForDirectory(channels, categories, {
        search: '',
        filter: 'muted',
        favoriteIds: [],
        mutedChannelIds: ['ch-1'],
        channelNotifications: { 'ch-3': 'muted' },
      }).map((c) => c.id)
    ).toEqual(['ch-1', 'ch-3']);

    expect(isChannelMutedForMember('ch-3', [], { 'ch-3': 'muted' })).toBe(true);
  });

  it('summarizes permissions concisely', () => {
    expect(summarizeRolePermissions(['administrator', 'manageChannels'])).toBe(
      'Tüm Sunucu İzinleri (Yönetici)'
    );
    expect(summarizeRolePermissions([])).toBe('Özel izin tanımlanmadı');
    expect(
      summarizeRolePermissions([
        'viewChannel',
        'sendMessages',
        'attachFiles',
        'addReactions',
        'pinMessages',
      ])
    ).toContain('+1 izin');
  });
});

describe('orbitVoiceSounds cues & themes', () => {
  it('provides distinct ascending join notes and descending leave notes across all themes', () => {
    for (const theme of VOICE_SOUND_THEMES) {
      const joinNotes = getVoiceCueNotes('voice_join', theme.value);
      const leaveNotes = getVoiceCueNotes('voice_leave', theme.value);

      expect(joinNotes.length).toBeGreaterThanOrEqual(2);
      expect(leaveNotes.length).toBeGreaterThanOrEqual(2);
      expect(joinNotes[joinNotes.length - 1].freq).toBeGreaterThan(joinNotes[0].freq);
      expect(leaveNotes[leaveNotes.length - 1].freq).toBeLessThan(leaveNotes[0].freq);
    }
  });

  it('provides subtle distinct peer join/leave cues', () => {
    const peerJoin = getVoiceCueNotes('peer_join');
    const peerLeave = getVoiceCueNotes('peer_leave');
    expect(peerJoin[peerJoin.length - 1].freq).toBeGreaterThan(peerJoin[0].freq);
    expect(peerLeave[peerLeave.length - 1].freq).toBeLessThan(peerLeave[0].freq);
  });
});
