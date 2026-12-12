import { describe, expect, it } from 'vitest';
import {
  executeOrbitBotCommand,
  isKnownOrbitBotCommand,
  parseOrbitBotCommand,
} from './orbitBot';
import type { OrbitServer } from './orbitTypes';

const MOCK_SERVER: OrbitServer = {
  id: 'orbit-resmi',
  name: 'Orbit Resmi Topluluğu',
  initials: 'OR',
  iconColor: 'from-indigo-500 to-violet-600',
  template: 'community',
  ownerUid: 'owner-1',
  isDiscoverable: true,
  isVerified: true,
  boostLevel: 3,
  memberCount: 142,
  onlineCount: 28,
  description: 'Resmi Orbit topluluğu',
  inviteCode: 'ORBITRESMI',
};

describe('orbitBot command parser & executor', () => {
  it('parses slash commands and normalizes Turkish characters', () => {
    expect(parseOrbitBotCommand('/yardım')).toEqual({
      command: 'yardim',
      argsRaw: '',
    });
    expect(parseOrbitBotCommand('  /DURUM   genel  ')).toEqual({
      command: 'durum',
      argsRaw: 'genel',
    });
    expect(parseOrbitBotCommand('merhaba /yardim')).toBeNull();
    expect(isKnownOrbitBotCommand('anket')).toBe(true);
    expect(isKnownOrbitBotCommand('bilinmeyen')).toBe(false);
  });

  it('lists help guide on /yardim and rules on /kurallar', () => {
    const helpRes = executeOrbitBotCommand({
      rawText: '/yardım',
      callerDisplayName: 'Emre',
      callerUsername: 'emre',
      canManageMessages: false,
      server: MOCK_SERVER,
    });
    expect(helpRes.matched).toBe(true);
    expect(helpRes.handled).toBe(true);
    expect(helpRes.replyContent).toContain('/anket');
    expect(helpRes.replyContent).toContain('/duyuru');

    const rulesRes = executeOrbitBotCommand({
      rawText: '/kurallar',
      callerDisplayName: 'Emre',
      callerUsername: 'emre',
      canManageMessages: false,
      server: MOCK_SERVER,
    });
    expect(rulesRes.handled).toBe(true);
    expect(rulesRes.replyContent).toContain('Orbit Resmi Topluluğu');
  });

  it('reports live server summary and invite link on /durum and /davet', () => {
    const statusRes = executeOrbitBotCommand({
      rawText: '/durum',
      callerDisplayName: 'Emre',
      callerUsername: 'emre',
      canManageMessages: false,
      server: MOCK_SERVER,
      channelName: 'genel-sohbet',
      activeVoiceUsersCount: 5,
    });
    expect(statusRes.handled).toBe(true);
    expect(statusRes.replyContent).toContain('Onaylı Resmi Sunucu');
    expect(statusRes.replyContent).toContain('#genel-sohbet');
    expect(statusRes.replyContent).toContain('5');

    const inviteRes = executeOrbitBotCommand({
      rawText: '/davet',
      callerDisplayName: 'Emre',
      callerUsername: 'emre',
      canManageMessages: false,
      server: MOCK_SERVER,
    });
    expect(inviteRes.handled).toBe(true);
    expect(inviteRes.replyContent).toContain('ORBITRESMI');
    expect(inviteRes.replyContent).toContain('https://orbitsohbet.com/davet/ORBITRESMI');
  });

  it('creates multi-option and yes/no polls with /anket', () => {
    const emptyPoll = executeOrbitBotCommand({
      rawText: '/anket',
      callerDisplayName: 'Emre',
      callerUsername: 'emre',
      canManageMessages: false,
    });
    expect(emptyPoll.matched).toBe(true);
    expect(emptyPoll.handled).toBe(false);
    expect(emptyPoll.error).toBeTruthy();

    const yesNoPoll = executeOrbitBotCommand({
      rawText: '/anket Gece sesli sohbet açalım mı?',
      callerDisplayName: 'Emre',
      callerUsername: 'emre',
      canManageMessages: false,
    });
    expect(yesNoPoll.handled).toBe(true);
    expect(yesNoPoll.initialReactions).toEqual({ '👍': 0, '👎': 0 });

    const multiPoll = executeOrbitBotCommand({
      rawText: '/anket En iyi özellik? | Ses Odaları | Orbit Bot | Profil Temaları',
      callerDisplayName: 'Emre',
      callerUsername: 'emre',
      canManageMessages: false,
    });
    expect(multiPoll.handled).toBe(true);
    expect(multiPoll.initialReactions).toEqual({ '1️⃣': 0, '2️⃣': 0, '3️⃣': 0 });
    expect(multiPoll.replyContent).toContain('1️⃣ Ses Odaları');
  });

  it('rolls dice deterministically and guards /duyuru for non-admins', () => {
    const rollRes = executeOrbitBotCommand({
      rawText: '/zar 20',
      callerDisplayName: 'Emre',
      callerUsername: 'emre',
      canManageMessages: false,
      rollFn: () => 0.5,
    });
    expect(rollRes.handled).toBe(true);
    expect(rollRes.replyContent).toContain('(1–20)');
    expect(rollRes.replyContent).toContain('**11**');

    const deniedNotice = executeOrbitBotCommand({
      rawText: '/duyuru Bakım başlıyor',
      callerDisplayName: 'Emre',
      callerUsername: 'emre',
      canManageMessages: false,
    });
    expect(deniedNotice.matched).toBe(true);
    expect(deniedNotice.handled).toBe(false);
    expect(deniedNotice.error).toContain('yönetici');

    const allowedNotice = executeOrbitBotCommand({
      rawText: '/duyuru Yeni Orbit v2.1 yayında!',
      callerDisplayName: 'Kurucu',
      callerUsername: 'kurucu',
      canManageMessages: true,
    });
    expect(allowedNotice.handled).toBe(true);
    expect(allowedNotice.isAdminNotice).toBe(true);
    expect(allowedNotice.initialReactions).toEqual({ '📢': 1 });
    expect(allowedNotice.replyContent).toContain('Yeni Orbit v2.1 yayında!');
  });
});
