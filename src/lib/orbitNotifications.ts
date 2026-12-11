import type {
  JoinedServerRef,
  OrbitNotificationItem,
  OrbitNotificationType,
  OrbitPresenceStatus,
  OrbitUserSettings,
  UserPersonalNote,
} from './orbitTypes';

export interface NotificationDeliveryDecision {
  enabledForCategory: boolean;
  showInCenter: boolean;
  triggerPopup: boolean;
  triggerSound: boolean;
  triggerSystem: boolean;
  suppressedReason?:
    | 'self'
    | 'blocked_or_ignored'
    | 'all_disabled'
    | 'category_disabled'
    | 'server_muted'
    | 'channel_muted'
    | 'channel_mentions_only'
    | 'dnd'
    | 'quiet_hours'
    | 'viewing_target';
}

export interface NotificationDeepLinkTarget {
  dmThreadId?: string;
  groupId?: string;
  serverId?: string;
  channelId?: string;
  messageId?: string;
  friendsTab?: 'online' | 'all';
}

function fnv1aHashHex(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(36)}${(h2 >>> 0).toString(36)}`;
}

export function sanitizeNotificationIdFragment(raw: string, maxLen = 40): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').replace(/_+/g, '_');
  return cleaned.slice(0, maxLen) || 'item';
}

export function buildNotificationDedupeId(
  type: OrbitNotificationType,
  parts: Array<string | undefined | null>
): string {
  const rawKey = `${type}:${parts.filter(Boolean).join(':')}`;
  const hash = fnv1aHashHex(rawKey);
  const typePrefix = sanitizeNotificationIdFragment(type, 16);
  const firstPart = parts[0] ? sanitizeNotificationIdFragment(parts[0], 28) : 'evt';
  return `ntf_${typePrefix}_${firstPart}_${hash}`.slice(0, 120);
}

export function buildNotificationTargetUrl(input: {
  type: OrbitNotificationType;
  dmThreadId?: string;
  groupId?: string;
  serverId?: string;
  channelId?: string;
  messageId?: string;
}): string {
  const params = new URLSearchParams();
  if (input.groupId) {
    params.set('group', input.groupId);
    if (input.messageId) params.set('msg', input.messageId);
  } else if (input.dmThreadId) {
    params.set('dm', input.dmThreadId);
    if (input.messageId) params.set('msg', input.messageId);
  } else if (input.type === 'friend_add' || input.type === 'friend_accept') {
    params.set('friends', input.type === 'friend_accept' ? 'online' : 'all');
  } else if (input.serverId) {
    params.set('server', input.serverId);
    if (input.channelId) params.set('channel', input.channelId);
    if (input.messageId) params.set('msg', input.messageId);
  }
  const qs = params.toString();
  return qs ? `/?${qs}` : '/';
}

export function parseNotificationDeepLink(search: string): NotificationDeepLinkTarget | null {
  try {
    const raw = search.startsWith('?') ? search.slice(1) : search;
    const params = new URLSearchParams(raw);
    const dmThreadId = params.get('dm')?.trim() || undefined;
    const groupId = params.get('group')?.trim() || undefined;
    const serverId = params.get('server')?.trim() || undefined;
    const channelId = params.get('channel')?.trim() || undefined;
    const messageId = params.get('msg')?.trim() || undefined;
    const friendsRaw = params.get('friends')?.trim();
    const friendsTab =
      friendsRaw === 'online' || friendsRaw === 'all' ? friendsRaw : undefined;
    if (!dmThreadId && !groupId && !serverId && !friendsTab) return null;
    return { dmThreadId, groupId, serverId, channelId, messageId, friendsTab };
  } catch {
    return null;
  }
}

export function parseClockMinutes(hhmm: string | undefined, fallbackMinutes: number): number {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return fallbackMinutes;
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return fallbackMinutes;
  }
  return h * 60 + m;
}

export function isWithinQuietHours(
  notifSettings: OrbitUserSettings['notifications'],
  nowDate: Date = new Date()
): boolean {
  if (!notifSettings.quietHoursEnabled) return false;
  const startMin = parseClockMinutes(notifSettings.quietHoursStart, 23 * 60);
  const endMin = parseClockMinutes(notifSettings.quietHoursEnd, 8 * 60);
  if (startMin === endMin) return false;
  const currentMin = nowDate.getHours() * 60 + nowDate.getMinutes();
  if (startMin < endMin) {
    return currentMin >= startMin && currentMin < endMin;
  }
  return currentMin >= startMin || currentMin < endMin;
}

export function isNotificationCategoryEnabled(
  type: OrbitNotificationType,
  notifSettings: OrbitUserSettings['notifications'],
  context?: { isDm?: boolean }
): boolean {
  if (notifSettings.allDisabled) return false;
  switch (type) {
    case 'dm':
      return notifSettings.dmMessages !== false;
    case 'group_message':
    case 'channel_message':
      return notifSettings.groupMessages !== false;
    case 'reply':
      return notifSettings.replyNotifications !== false;
    case 'mention':
      return notifSettings.mentionNotifications !== false;
    case 'reaction': {
      const mode = notifSettings.reactionNotifications || 'all';
      if (mode === 'never') return false;
      if (mode === 'dm') return Boolean(context?.isDm);
      return true;
    }
    case 'friend_add':
    case 'friend_accept':
      return notifSettings.friendAlerts !== false;
    case 'announcement':
    case 'event':
      return notifSettings.communityActivityAlerts !== false;
    case 'voice_call':
      return notifSettings.voiceActivityAlerts !== false;
    case 'admin_notice':
      return notifSettings.adminAlerts !== false;
    default:
      return true;
  }
}

export function evaluateNotificationDelivery(input: {
  notification: Pick<
    OrbitNotificationItem,
    'senderUid' | 'type' | 'serverId' | 'channelId' | 'groupId' | 'dmThreadId'
  >;
  viewerUid: string;
  settings: OrbitUserSettings;
  userStatus: OrbitPresenceStatus;
  noteForSender?: UserPersonalNote | null;
  joinedServer?: JoinedServerRef | null;
  isViewingSameTarget?: boolean;
  nowDate?: Date;
}): NotificationDeliveryDecision {
  const { notification, viewerUid, settings, userStatus, noteForSender, joinedServer } = input;
  const notifPrefs = settings.notifications;

  if (notification.senderUid === viewerUid) {
    return {
      enabledForCategory: false,
      showInCenter: false,
      triggerPopup: false,
      triggerSound: false,
      triggerSystem: false,
      suppressedReason: 'self',
    };
  }

  if (noteForSender?.blocked || noteForSender?.ignored) {
    return {
      enabledForCategory: false,
      showInCenter: false,
      triggerPopup: false,
      triggerSound: false,
      triggerSystem: false,
      suppressedReason: 'blocked_or_ignored',
    };
  }

  if (notifPrefs.allDisabled) {
    return {
      enabledForCategory: false,
      showInCenter: true,
      triggerPopup: false,
      triggerSound: false,
      triggerSystem: false,
      suppressedReason: 'all_disabled',
    };
  }

  const enabledForCategory = isNotificationCategoryEnabled(notification.type, notifPrefs, {
    isDm: Boolean(notification.dmThreadId),
  });
  if (!enabledForCategory) {
    return {
      enabledForCategory: false,
      showInCenter: false,
      triggerPopup: false,
      triggerSound: false,
      triggerSystem: false,
      suppressedReason: 'category_disabled',
    };
  }

  if (notification.serverId && joinedServer) {
    if (joinedServer.muted && notification.type !== 'admin_notice') {
      return {
        enabledForCategory: true,
        showInCenter: true,
        triggerPopup: false,
        triggerSound: false,
        triggerSystem: false,
        suppressedReason: 'server_muted',
      };
    }

    if (notification.channelId) {
      const chMode =
        joinedServer.channelNotifications?.[notification.channelId] ||
        (joinedServer.mutedChannelIds?.includes(notification.channelId) ? 'muted' : undefined);
      if (chMode === 'muted' && notification.type !== 'admin_notice') {
        return {
          enabledForCategory: true,
          showInCenter: true,
          triggerPopup: false,
          triggerSound: false,
          triggerSystem: false,
          suppressedReason: 'channel_muted',
        };
      }
      if (chMode === 'mentions' && notification.type === 'channel_message') {
        return {
          enabledForCategory: true,
          showInCenter: true,
          triggerPopup: false,
          triggerSound: false,
          triggerSystem: false,
          suppressedReason: 'channel_mentions_only',
        };
      }
    }
  }

  if (userStatus === 'dnd') {
    return {
      enabledForCategory: true,
      showInCenter: true,
      triggerPopup: false,
      triggerSound: false,
      triggerSystem: false,
      suppressedReason: 'dnd',
    };
  }

  if (isWithinQuietHours(notifPrefs, input.nowDate)) {
    return {
      enabledForCategory: true,
      showInCenter: true,
      triggerPopup: false,
      triggerSound: false,
      triggerSystem: false,
      suppressedReason: 'quiet_hours',
    };
  }

  if (input.isViewingSameTarget) {
    return {
      enabledForCategory: true,
      showInCenter: true,
      triggerPopup: false,
      triggerSound: false,
      triggerSystem: false,
      suppressedReason: 'viewing_target',
    };
  }

  return {
    enabledForCategory: true,
    showInCenter: true,
    triggerPopup: notifPrefs.inAppNotifications !== false,
    triggerSound: notifPrefs.soundEnabled !== false,
    triggerSystem: notifPrefs.systemNotifications !== false,
  };
}

export function getNotificationCategoryLabel(type: OrbitNotificationType): string {
  switch (type) {
    case 'dm':
      return 'Özel Mesaj';
    case 'group_message':
      return 'Grup Sohbeti';
    case 'channel_message':
      return 'Grup / Kanal';
    case 'reply':
      return 'Yanıt';
    case 'reaction':
      return 'Tepki';
    case 'friend_add':
      return 'Arkadaşlık';
    case 'friend_accept':
      return 'Arkadaş Kabulü';
    case 'mention':
      return 'Bahsetme';
    case 'announcement':
      return 'Duyuru';
    case 'event':
      return 'Etkinlik';
    case 'voice_call':
      return 'Sesli / Görüntülü Arama';
    case 'admin_notice':
      return 'Yönetici Duyurusu';
    default:
      return 'Bildirim';
  }
}

export function formatRelativeNotificationTime(ms: number | null | undefined, nowMs = Date.now()): string {
  if (!ms || !Number.isFinite(ms)) return 'Şimdi';
  const diffSec = Math.max(0, Math.floor((nowMs - ms) / 1000));
  if (diffSec < 45) return 'Az önce';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} dk önce`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} sa önce`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 7) return `${diffDay} gün önce`;
  return new Date(ms).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
}

let cachedAudioCtx: AudioContext | null = null;

export function playOrbitNotificationSound(type: OrbitNotificationType): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!cachedAudioCtx || cachedAudioCtx.state === 'closed') {
      cachedAudioCtx = new AudioCtx();
    }
    const ctx = cachedAudioCtx;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined);
    }

    const now = ctx.currentTime;
    const notes =
      type === 'voice_call'
        ? [
            { freq: 659.25, offset: 0, dur: 0.14 },
            { freq: 880, offset: 0.16, dur: 0.18 },
            { freq: 659.25, offset: 0.38, dur: 0.14 },
            { freq: 880, offset: 0.54, dur: 0.22 },
          ]
        : type === 'mention' || type === 'dm'
          ? [
              { freq: 587.33, offset: 0, dur: 0.11 },
              { freq: 880, offset: 0.11, dur: 0.16 },
            ]
          : [
              { freq: 523.25, offset: 0, dur: 0.09 },
              { freq: 659.25, offset: 0.09, dur: 0.13 },
            ];

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type === 'voice_call' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(note.freq, now + note.offset);
      gain.gain.setValueAtTime(0.0001, now + note.offset);
      gain.gain.exponentialRampToValueAtTime(0.075, now + note.offset + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + note.offset + note.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + note.offset);
      osc.stop(now + note.offset + note.dur + 0.02);
    }
  } catch {
    // Autoplay policies or unsupported browsers are ignored gracefully.
  }
}
