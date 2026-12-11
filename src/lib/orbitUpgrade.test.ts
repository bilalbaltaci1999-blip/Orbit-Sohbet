import { describe, expect, it } from 'vitest';
import {
  cleanClientEnvString,
  DEFAULT_ORBIT_ICE_SERVERS,
  normalizeOrbitApiBaseUrl,
  resolveOrbitApiUrl,
  sanitizeIceServerList,
} from './orbitApi';
import {
  computeCropRect,
  detectAnimatedImageBytes,
  isAnimatedImageDataUrl,
} from './orbitMediaUtils';
import {
  buildNotificationTargetUrl,
  getNotificationCategoryLabel,
  isNotificationCategoryEnabled,
  parseNotificationDeepLink,
} from './orbitNotifications';
import { createDefaultOrbitSettings } from './orbitTypes';
import {
  validateAttachmentPayload,
  validateGroupChatName,
  validateGroupMemberUids,
  validateWallpaperDataOrUrl,
} from './orbitValidation';
import {
  buildRtcRoomId,
  computeOutputAudioGain,
  isRtcInitiator,
} from './useOrbitRtcCall';
import {
  diffVoiceRoomPeers,
  playOrbitVoiceCue,
  shouldPlayOrbitVoiceCue,
} from './orbitVoiceSounds';

describe('orbitApi centralized config helpers', () => {
  it('cleans quotes and normalizes valid HTTP/HTTPS API base URLs', () => {
    expect(cleanClientEnvString('  "https://api.orbit.example/"  ')).toBe(
      'https://api.orbit.example/'
    );
    expect(normalizeOrbitApiBaseUrl('https://api.orbit.example///')).toBe(
      'https://api.orbit.example'
    );
    expect(normalizeOrbitApiBaseUrl('javascript:alert(1)')).toBe('');
    expect(resolveOrbitApiUrl('api/health', 'https://api.orbit.example/')).toBe(
      'https://api.orbit.example/api/health'
    );
    expect(resolveOrbitApiUrl('/api/system/capabilities', '')).toBe(
      '/api/system/capabilities'
    );
  });

  it('sanitizes STUN/TURN ICE server arrays and falls back safely', () => {
    expect(sanitizeIceServerList(null)).toEqual(DEFAULT_ORBIT_ICE_SERVERS);
    expect(
      sanitizeIceServerList([
        { urls: 'http://invalid.example' },
        { urls: 'turn:turn.orbit.example:3478', username: 'u1', credential: 'p1' },
      ])
    ).toEqual([
      {
        urls: 'turn:turn.orbit.example:3478',
        username: 'u1',
        credential: 'p1',
      },
    ]);
  });
});

describe('orbitMediaUtils animated GIF/WebP detection & crop math', () => {
  it('distinguishes static GIF from animated GIF (NETSCAPE2.0 / multi-frame)', () => {
    // Minimal static GIF89a: header (6) + LSD (7, no GCT) + 1 image descriptor + empty data + trailer
    const staticGif = new Uint8Array([
      0x47, 0x49, 0x46, 0x38, 0x39, 0x61,
      0x01, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00,
      0x2c, 0x00, 0x00, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00,
      0x02, 0x02, 0x4c, 0x01, 0x00,
      0x3b,
    ]);
    expect(detectAnimatedImageBytes(staticGif)).toEqual({ animated: false, format: 'gif' });

    // GIF89a with NETSCAPE2.0 application extension
    const animatedGif = new Uint8Array([
      0x47, 0x49, 0x46, 0x38, 0x39, 0x61,
      0x01, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00,
      0x21, 0xff, 0x0b,
      0x4e, 0x45, 0x54, 0x53, 0x43, 0x41, 0x50, 0x45, 0x32, 0x2e, 0x30,
      0x03, 0x01, 0x00, 0x00, 0x00,
      0x3b,
    ]);
    expect(detectAnimatedImageBytes(animatedGif)).toEqual({ animated: true, format: 'gif' });
  });

  it('distinguishes static WebP from animated WebP (VP8X animation bit / ANIM chunk)', () => {
    // RIFF....WEBP + VP8X with animation flag (bit 0x02 = 0)
    const staticWebp = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0x20, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
      0x56, 0x50, 0x38, 0x58, 0x0a, 0x00, 0x00, 0x00,
      0x00, 0x00, 0x00, 0x00,
    ]);
    expect(detectAnimatedImageBytes(staticWebp)).toEqual({ animated: false, format: 'webp' });

    // RIFF....WEBP + VP8X with animation flag (bit 0x02 = 1)
    const animatedWebp = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0x20, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
      0x56, 0x50, 0x38, 0x58, 0x0a, 0x00, 0x00, 0x00,
      0x02, 0x00, 0x00, 0x00,
    ]);
    expect(detectAnimatedImageBytes(animatedWebp)).toEqual({ animated: true, format: 'webp' });

    expect(isAnimatedImageDataUrl('data:image/gif;base64,R0lGODlh')).toBe(true);
    expect(isAnimatedImageDataUrl('data:image/png;base64,iVBOR')).toBe(false);
  });

  it('computes bounded aspect-ratio crop rectangles across zoom and pan offsets', () => {
    const centerSquare = computeCropRect(1600, 900, 1, 1, 0, 0);
    expect(centerSquare).toEqual({ sx: 350, sy: 0, sw: 900, sh: 900 });

    const zoomedBanner = computeCropRect(1200, 800, 720 / 225, 2, 1, -1);
    expect(zoomedBanner.sw).toBe(600);
    expect(zoomedBanner.sh).toBe(188);
    expect(zoomedBanner.sx).toBeGreaterThanOrEqual(0);
    expect(zoomedBanner.sy).toBeGreaterThanOrEqual(0);
  });
});

describe('orbitValidation & orbitNotifications group chat & wallpaper rules', () => {
  it('validates group chat names, member limits, wallpapers, and animated webp GIFs', () => {
    expect(validateGroupChatName('A')).toBeTruthy();
    expect(validateGroupChatName('Gece Tayfası')).toBeNull();

    expect(validateGroupMemberUids(['u-1'])).toBeTruthy();
    expect(validateGroupMemberUids(['u-1', 'u-1'])).toBeTruthy();
    expect(validateGroupMemberUids(['u-1', 'u-2'])).toBeNull();
    const tooMany = Array.from({ length: 26 }, (_, i) => `u-${i}`);
    expect(validateGroupMemberUids(tooMany)).toBeTruthy();

    expect(validateWallpaperDataOrUrl('https://cdn.orbit.test/bg.webp')).toBeNull();
    expect(validateWallpaperDataOrUrl('http://insecure.test/bg.png')).toBeTruthy();

    expect(
      validateAttachmentPayload({
        type: 'gif',
        url: 'data:image/webp;base64,UklGRg==',
      })
    ).toBeNull();
  });

  it('supports group deep links and notification category labels', () => {
    const url = buildNotificationTargetUrl({
      type: 'group_message',
      groupId: 'grp_123',
      messageId: 'm_99',
    });
    expect(url).toBe('/?group=grp_123&msg=m_99');
    expect(parseNotificationDeepLink(url.slice(1))).toMatchObject({
      groupId: 'grp_123',
      messageId: 'm_99',
    });
    const prefs = createDefaultOrbitSettings('u-1').notifications;
    expect(isNotificationCategoryEnabled('group_message', prefs)).toBe(true);
    expect(
      isNotificationCategoryEnabled('group_message', { ...prefs, groupMessages: false })
    ).toBe(false);
    expect(getNotificationCategoryLabel('group_message')).toBe('Grup Sohbeti');
  });
});

describe('useOrbitRtcCall deterministic signaling & audio mixing helpers', () => {
  it('builds scoped room IDs and guarantees asymmetric peer initiation', () => {
    expect(
      buildRtcRoomId({ roomType: 'voice_channel', serverId: 's1', channelId: 'c1' })
    ).toBe('srv-s1-c1');
    expect(buildRtcRoomId({ roomType: 'group_call', groupId: 'g1' })).toBe('grp-g1');
    expect(buildRtcRoomId({ roomType: 'dm_call', dmThreadId: 'dm1' })).toBe('dm-dm1');

    expect(isRtcInitiator('uid_a', 'uid_b')).toBe(true);
    expect(isRtcInitiator('uid_b', 'uid_a')).toBe(false);
  });

  it('computes output gain honoring deafen, outputVolume, and streamDucking', () => {
    expect(computeOutputAudioGain(80, true, true, true, true)).toBe(0);
    expect(computeOutputAudioGain(100, false, false, true, false)).toBe(1);
    expect(computeOutputAudioGain(50, false, true, true, false)).toBe(0.5);
    expect(computeOutputAudioGain(100, false, true, true, true)).toBe(0.32);
  });
});

describe('orbitVoiceSounds join/leave cue gating & peer diffs', () => {
  it('enforces user preference toggle, volume=0, and deafen suppression rules', () => {
    expect(shouldPlayOrbitVoiceCue('join', { enabled: true, outputVolume: 72 })).toBe(true);
    expect(shouldPlayOrbitVoiceCue('join', { enabled: false, outputVolume: 72 })).toBe(false);
    expect(shouldPlayOrbitVoiceCue('leave', { enabled: true, outputVolume: 0 })).toBe(false);

    // Deafened suppresses peer join/leave chimes, while still confirming local user actions
    expect(shouldPlayOrbitVoiceCue('peer_join', { enabled: true, deafened: true })).toBe(false);
    expect(shouldPlayOrbitVoiceCue('peer_leave', { enabled: true, deafened: true })).toBe(false);
    expect(shouldPlayOrbitVoiceCue('leave', { enabled: true, deafened: true })).toBe(true);
    expect(shouldPlayOrbitVoiceCue('undeafen', { enabled: true, deafened: true })).toBe(true);
  });

  it('diffs room participant lists into newly joined and departed peer UIDs without selfUid', () => {
    const initial = diffVoiceRoomPeers(new Set(), ['self', 'alice', 'bob'], 'self');
    expect(Array.from(initial.nextPeerUids)).toEqual(['alice', 'bob']);
    expect(initial.joinedUids).toEqual(['alice', 'bob']);
    expect(initial.leftUids).toEqual([]);

    const step2 = diffVoiceRoomPeers(initial.nextPeerUids, ['self', 'bob', 'carol'], 'self');
    expect(Array.from(step2.nextPeerUids)).toEqual(['bob', 'carol']);
    expect(step2.joinedUids).toEqual(['carol']);
    expect(step2.leftUids).toEqual(['alice']);
  });

  it('returns false safely when disabled or running without Web Audio window context', () => {
    expect(playOrbitVoiceCue('join', { enabled: false })).toBe(false);
    expect(playOrbitVoiceCue('leave', { enabled: true, outputVolume: 80 })).toBe(false);
  });
});

