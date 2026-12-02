import type { ServerOfficialBadgeKey } from './badges.ts';

export const ORBIT_PUBLIC_ORIGIN = 'https://orbitchat.ai.studio';
export const ORBIT_INVITE_HOST = 'orbitchat.ai.studio';

const RESERVED_APP_SEGMENTS = new Set([
  'login',
  'register',
  'reset-password',
  'founder',
  'admin',
  'discover',
  'tasks',
  'wallet',
  'market',
  'leaderboard',
  'channels',
  'invite',
  'api',
  'ws',
  'uploads',
  'assets',
]);

export interface InvitePreviewInfo {
  code: string;
  serverId: string;
  serverName: string;
  serverDescription: string;
  iconUrl: string | null;
  bannerUrl: string | null;
  accentColor: string;
  officialBadgeKey: ServerOfficialBadgeKey;
  isVerified: boolean;
  isDiscoverable: boolean;
  memberCount: number;
  onlineCount: number;
  inviterName: string | null;
  isAlreadyMember: boolean;
}

export function formatOrbitInviteUrl(code: string, origin?: string): string {
  const cleanCode = code.trim().replace(/^\/+|\/+$/g, '');
  const base = (origin || ORBIT_PUBLIC_ORIGIN).replace(/\/+$/, '');
  return `${base}/${cleanCode}`;
}

export function formatOrbitInviteDisplay(code: string): string {
  const cleanCode = code.trim().replace(/^\/+|\/+$/g, '');
  return `${ORBIT_INVITE_HOST}/${cleanCode}`;
}

export function extractOrbitInviteCode(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return '';

  const inviteSegmentMatch = trimmed.match(/(?:^|\/)invite\/([A-Za-z0-9_-]{2,40})/i);
  if (inviteSegmentMatch && inviteSegmentMatch[1]) {
    return inviteSegmentMatch[1].trim();
  }

  if (trimmed.includes('/') || trimmed.includes('.')) {
    try {
      const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
      const parsed = new URL(withProtocol);
      const parts = parsed.pathname.split('/').filter(Boolean);
      const inviteIdx = parts.findIndex((p) => p.toLowerCase() === 'invite');
      if (inviteIdx >= 0 && parts[inviteIdx + 1]) {
        const candidate = parts[inviteIdx + 1].trim();
        return /^[A-Za-z0-9_-]{2,40}$/.test(candidate) ? candidate : '';
      }
      if (parts.length === 1) {
        const candidate = parts[0].trim();
        if (
          !RESERVED_APP_SEGMENTS.has(candidate.toLowerCase()) &&
          /^[A-Za-z0-9_-]{2,40}$/.test(candidate)
        ) {
          return candidate;
        }
      }
      return '';
    } catch {
      return '';
    }
  }

  const cleaned = trimmed.replace(/[?#].*$/, '').replace(/^\/+|\/+$/g, '');
  if (
    !RESERVED_APP_SEGMENTS.has(cleaned.toLowerCase()) &&
    /^[A-Za-z0-9_-]{2,40}$/.test(cleaned)
  ) {
    return cleaned;
  }
  return '';
}
