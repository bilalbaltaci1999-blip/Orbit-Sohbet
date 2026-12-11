import { describe, expect, it } from 'vitest';
import {
  buildNotificationDedupeId,
  buildNotificationTargetUrl,
  evaluateNotificationDelivery,
  formatRelativeNotificationTime,
  getNotificationCategoryLabel,
  isNotificationCategoryEnabled,
  isWithinQuietHours,
  parseNotificationDeepLink,
} from './orbitNotifications';
import {
  createDefaultOrbitSettings,
  type JoinedServerRef,
  type UserPersonalNote,
} from './orbitTypes';

describe('orbitNotifications core policy & helpers', () => {
  it('builds deterministic Firestore-safe dedupe IDs without collisions for distinct targets', () => {
    const id1 = buildNotificationDedupeId('mention', ['msg-123', 'user-abc']);
    const id2 = buildNotificationDedupeId('mention', ['msg-123', 'user-abc']);
    const id3 = buildNotificationDedupeId('mention', ['msg-124', 'user-abc']);
    const unsafe = buildNotificationDedupeId('dm', ['thread/with spaces?and=chars', 'u:1']);

    expect(id1).toBe(id2);
    expect(id1).not.toBe(id3);
    expect(id1.startsWith('ntf_mention_')).toBe(true);
    expect(id1.length).toBeLessThanOrEqual(120);
    expect(unsafe).toMatch(/^ntf_[a-zA-Z0-9_-]+$/);
  });

  it('round-trips deep-link URLs across DM, channel, and friend notifications', () => {
    const dmUrl = buildNotificationTargetUrl({
      type: 'dm',
      dmThreadId: 'dm_a_b',
      messageId: 'm-9',
    });
    expect(dmUrl).toBe('/?dm=dm_a_b&msg=m-9');
    expect(parseNotificationDeepLink(dmUrl.slice(1))).toEqual({
      dmThreadId: 'dm_a_b',
      serverId: undefined,
      channelId: undefined,
      messageId: 'm-9',
      friendsTab: undefined,
    });

    const channelUrl = buildNotificationTargetUrl({
      type: 'mention',
      serverId: 'srv-1',
      channelId: 'ch-genel',
      messageId: 'm-42',
    });
    expect(channelUrl).toBe('/?server=srv-1&channel=ch-genel&msg=m-42');
    expect(parseNotificationDeepLink(channelUrl.slice(1))).toEqual({
      dmThreadId: undefined,
      serverId: 'srv-1',
      channelId: 'ch-genel',
      messageId: 'm-42',
      friendsTab: undefined,
    });

    const friendAddUrl = buildNotificationTargetUrl({ type: 'friend_add' });
    expect(parseNotificationDeepLink(friendAddUrl.slice(1))).toEqual({
      dmThreadId: undefined,
      serverId: undefined,
      channelId: undefined,
      messageId: undefined,
      friendsTab: 'all',
    });

    const friendAcceptUrl = buildNotificationTargetUrl({ type: 'friend_accept' });
    expect(parseNotificationDeepLink(friendAcceptUrl.slice(1))).toEqual({
      dmThreadId: undefined,
      serverId: undefined,
      channelId: undefined,
      messageId: undefined,
      friendsTab: 'online',
    });

    expect(parseNotificationDeepLink('?foo=bar')).toBeNull();
  });

  it('evaluates quiet hours accurately across midnight and same-day windows', () => {
    const base = createDefaultOrbitSettings('u-1').notifications;
    expect(isWithinQuietHours({ ...base, quietHoursEnabled: false }, new Date(2026, 0, 1, 23, 30))).toBe(
      false
    );

    const overnight = {
      ...base,
      quietHoursEnabled: true,
      quietHoursStart: '23:00',
      quietHoursEnd: '08:00',
    };
    expect(isWithinQuietHours(overnight, new Date(2026, 0, 1, 23, 15))).toBe(true);
    expect(isWithinQuietHours(overnight, new Date(2026, 0, 1, 3, 45))).toBe(true);
    expect(isWithinQuietHours(overnight, new Date(2026, 0, 1, 8, 0))).toBe(false);
    expect(isWithinQuietHours(overnight, new Date(2026, 0, 1, 14, 0))).toBe(false);

    const daytime = {
      ...base,
      quietHoursEnabled: true,
      quietHoursStart: '09:00',
      quietHoursEnd: '17:00',
    };
    expect(isWithinQuietHours(daytime, new Date(2026, 0, 1, 12, 0))).toBe(true);
    expect(isWithinQuietHours(daytime, new Date(2026, 0, 1, 18, 0))).toBe(false);
  });

  it('checks category toggles including reaction modes and allDisabled', () => {
    const prefs = createDefaultOrbitSettings('u-1').notifications;
    expect(isNotificationCategoryEnabled('dm', prefs)).toBe(true);
    expect(isNotificationCategoryEnabled('dm', { ...prefs, dmMessages: false })).toBe(false);
    expect(isNotificationCategoryEnabled('channel_message', { ...prefs, groupMessages: false })).toBe(false);
    expect(isNotificationCategoryEnabled('reply', { ...prefs, replyNotifications: false })).toBe(false);
    expect(isNotificationCategoryEnabled('mention', { ...prefs, mentionNotifications: false })).toBe(false);
    expect(isNotificationCategoryEnabled('friend_add', { ...prefs, friendAlerts: false })).toBe(false);
    expect(isNotificationCategoryEnabled('friend_accept', { ...prefs, friendAlerts: false })).toBe(false);
    expect(isNotificationCategoryEnabled('event', { ...prefs, communityActivityAlerts: false })).toBe(false);
    expect(isNotificationCategoryEnabled('voice_call', { ...prefs, voiceActivityAlerts: false })).toBe(false);
    expect(isNotificationCategoryEnabled('admin_notice', { ...prefs, adminAlerts: false })).toBe(false);

    expect(
      isNotificationCategoryEnabled('reaction', { ...prefs, reactionNotifications: 'never' }, { isDm: true })
    ).toBe(false);
    expect(
      isNotificationCategoryEnabled('reaction', { ...prefs, reactionNotifications: 'dm' }, { isDm: false })
    ).toBe(false);
    expect(
      isNotificationCategoryEnabled('reaction', { ...prefs, reactionNotifications: 'dm' }, { isDm: true })
    ).toBe(true);

    expect(isNotificationCategoryEnabled('mention', { ...prefs, allDisabled: true })).toBe(false);
  });

  it('enforces full delivery suppression matrix (self, blocked, muted, dnd, quiet hours, active view)', () => {
    const settings = createDefaultOrbitSettings('u-viewer');
    const baseNotif = {
      senderUid: 'u-sender',
      type: 'channel_message' as const,
      serverId: 'srv-1',
      channelId: 'ch-1',
    };

    // Self notification suppressed completely
    expect(
      evaluateNotificationDelivery({
        notification: { ...baseNotif, senderUid: 'u-viewer' },
        viewerUid: 'u-viewer',
        settings,
        userStatus: 'online',
      })
    ).toMatchObject({
      showInCenter: false,
      triggerPopup: false,
      suppressedReason: 'self',
    });

    // Blocked or ignored sender suppressed completely
    const blockedNote: UserPersonalNote = {
      ownerUid: 'u-viewer',
      targetUid: 'u-sender',
      note: '',
      ignored: false,
      blocked: true,
      isFriend: false,
    };
    expect(
      evaluateNotificationDelivery({
        notification: baseNotif,
        viewerUid: 'u-viewer',
        settings,
        userStatus: 'online',
        noteForSender: blockedNote,
      })
    ).toMatchObject({
      showInCenter: false,
      suppressedReason: 'blocked_or_ignored',
    });

    // Server muted suppresses regular messages but allows admin_notice alerts
    const mutedServer: JoinedServerRef = {
      uid: 'u-viewer',
      serverId: 'srv-1',
      name: 'Orbit',
      initials: 'OR',
      iconColor: '',
      template: 'community',
      role: 'member',
      muted: true,
    };
    expect(
      evaluateNotificationDelivery({
        notification: baseNotif,
        viewerUid: 'u-viewer',
        settings,
        userStatus: 'online',
        joinedServer: mutedServer,
      })
    ).toMatchObject({
      showInCenter: true,
      triggerPopup: false,
      suppressedReason: 'server_muted',
    });

    expect(
      evaluateNotificationDelivery({
        notification: { ...baseNotif, type: 'admin_notice' },
        viewerUid: 'u-viewer',
        settings,
        userStatus: 'online',
        joinedServer: mutedServer,
      })
    ).toMatchObject({
      showInCenter: true,
      triggerPopup: true,
      triggerSound: true,
      triggerSystem: true,
    });

    // Channel mentions-only suppresses channel_message but delivers mention
    const mentionsOnlyServer: JoinedServerRef = {
      ...mutedServer,
      muted: false,
      channelNotifications: { 'ch-1': 'mentions' },
    };
    expect(
      evaluateNotificationDelivery({
        notification: baseNotif,
        viewerUid: 'u-viewer',
        settings,
        userStatus: 'online',
        joinedServer: mentionsOnlyServer,
      })
    ).toMatchObject({
      suppressedReason: 'channel_mentions_only',
      triggerPopup: false,
    });
    expect(
      evaluateNotificationDelivery({
        notification: { ...baseNotif, type: 'mention' },
        viewerUid: 'u-viewer',
        settings,
        userStatus: 'online',
        joinedServer: mentionsOnlyServer,
      })
    ).toMatchObject({
      triggerPopup: true,
      triggerSound: true,
      triggerSystem: true,
    });

    // DND suppresses active alerts while keeping inbox visibility
    expect(
      evaluateNotificationDelivery({
        notification: { senderUid: 'u-sender', type: 'dm', dmThreadId: 'dm-1' },
        viewerUid: 'u-viewer',
        settings,
        userStatus: 'dnd',
      })
    ).toMatchObject({
      showInCenter: true,
      triggerPopup: false,
      triggerSound: false,
      suppressedReason: 'dnd',
    });

    // Active thread viewing suppresses redundant popups
    expect(
      evaluateNotificationDelivery({
        notification: { senderUid: 'u-sender', type: 'dm', dmThreadId: 'dm-1' },
        viewerUid: 'u-viewer',
        settings,
        userStatus: 'online',
        isViewingSameTarget: true,
      })
    ).toMatchObject({
      showInCenter: true,
      triggerPopup: false,
      suppressedReason: 'viewing_target',
    });

    // Normal delivery honors soundEnabled=false
    const silentSettings = createDefaultOrbitSettings('u-viewer');
    silentSettings.notifications.soundEnabled = false;
    expect(
      evaluateNotificationDelivery({
        notification: { senderUid: 'u-sender', type: 'dm', dmThreadId: 'dm-1' },
        viewerUid: 'u-viewer',
        settings: silentSettings,
        userStatus: 'online',
      })
    ).toEqual({
      enabledForCategory: true,
      showInCenter: true,
      triggerPopup: true,
      triggerSound: false,
      triggerSystem: true,
    });
  });

  it('formats Turkish category labels and relative timestamps cleanly', () => {
    expect(getNotificationCategoryLabel('voice_call')).toBe('Sesli / Görüntülü Arama');
    expect(getNotificationCategoryLabel('admin_notice')).toBe('Yönetici Duyurusu');

    const now = 1_700_000_000_000;
    expect(formatRelativeNotificationTime(null, now)).toBe('Şimdi');
    expect(formatRelativeNotificationTime(now - 10_000, now)).toBe('Az önce');
    expect(formatRelativeNotificationTime(now - 5 * 60_000, now)).toBe('5 dk önce');
    expect(formatRelativeNotificationTime(now - 2 * 3_600_000, now)).toBe('2 sa önce');
    expect(formatRelativeNotificationTime(now - 3 * 86_400_000, now)).toBe('3 gün önce');
  });
});
