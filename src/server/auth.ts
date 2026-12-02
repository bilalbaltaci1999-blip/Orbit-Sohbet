import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type Database from 'better-sqlite3';
import {
  BADGE_CATALOG,
  BADGE_RARITIES,
  calculateLevelFromXp,
  ORBIT_MEMBER_CAP,
  type ActivityTypeKey,
  type AvatarFrameKey,
  type BadgeCategoryKey,
  type BadgeKey,
  type BadgeRarityKey,
  type BannerPresetKey,
  type BubbleStyleKey,
  type CardFrameStyleKey,
  type ChatThemeKey,
  type CustomBadgeSvgKey,
  type DisplayNameStyleKey,
  type NameplateStyleKey,
  type OrbitBadge,
  type ProfileEffectKey,
} from '../shared/badges.ts';
import type {
  BadgeStatEntry,
  BadgeStatsResponse,
  ListeningActivity,
  PresenceStatus,
  UserProfile,
  UserSettings,
} from '../shared/types.ts';
import { getUserStreakInfo, isUserNitroActive } from './gamification.ts';

export interface AuthenticatedRequest extends Request {
  userId?: string;
  sessionToken?: string;
}

const SESSION_COOKIE_NAME = 'orbit_session';
const SESSION_TTL_DAYS = 14;
export const FOUNDER_EMAIL = 'bilalbaltaci1999@gmail.com';
export const FOUNDER_UNCLAIMED_HASH = '__FOUNDER_UNCLAIMED__';
export const GOOGLE_OAUTH_SENTINEL = '__GOOGLE_OAUTH__';

export function signStateToken(payload: Record<string, unknown>, ttlMs = 10 * 60_000): string {
  const secret = process.env.SESSION_SECRET || 'orbit-dev-fallback-secret-key';
  const body = Buffer.from(
    JSON.stringify({ ...payload, exp: Date.now() + ttlMs }),
    'utf-8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifyStateToken<T extends Record<string, unknown>>(token: string): (T & { exp: number }) | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;
  const secret = process.env.SESSION_SECRET || 'orbit-dev-fallback-secret-key';
  const expectedSig = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf-8')) as T & { exp: number };
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function hashToken(token: string): string {
  const secret = process.env.SESSION_SECRET || 'orbit-dev-fallback-secret-key';
  return crypto.createHmac('sha256', secret).update(token).digest('hex');
}

export function generateOpaqueToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('hex');
}

export function parseCookies(cookieHeader?: string): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    if (key) result[key] = val;
  }
  return result;
}

export function extractTokenFromRequest(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  const cookies = parseCookies(req.headers.cookie);
  if (cookies[SESSION_COOKIE_NAME]) {
    return cookies[SESSION_COOKIE_NAME];
  }
  return null;
}

export function extractFileTokenFromRequest(req: Request): string | null {
  const headerOrCookie = extractTokenFromRequest(req);
  if (headerOrCookie) return headerOrCookie;
  const queryToken = typeof req.query?.token === 'string' ? req.query.token.trim() : '';
  return queryToken || null;
}

export function createSession(
  db: Database.Database,
  userId: string,
  userAgent = '',
  ttlDays = SESSION_TTL_DAYS
): string {
  const rawToken = generateOpaqueToken(32);
  const tokenHash = hashToken(rawToken);
  const id = crypto.randomUUID();
  const safeDays = Math.min(Math.max(ttlDays, 1), 30);
  const expiresAt = new Date(Date.now() + safeDays * 86400 * 1000).toISOString();

  db.prepare(
    `INSERT INTO sessions (id, user_id, token_hash, expires_at, user_agent) VALUES (?, ?, ?, ?, ?)`
  ).run(id, userId, tokenHash, expiresAt, userAgent.slice(0, 250));

  return rawToken;
}

export function setSessionCookie(
  res: Response,
  token: string,
  req?: Request,
  ttlDays = SESSION_TTL_DAYS
): void {
  const isProd = process.env.NODE_ENV === 'production';
  const forwardedProto = String(req?.headers?.['x-forwarded-proto'] || '').toLowerCase();
  const isHttps = isProd || Boolean(req?.secure) || forwardedProto.includes('https');
  const safeDays = Math.min(Math.max(ttlDays, 1), 30);

  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: isHttps ? 'none' : 'lax',
    secure: isHttps,
    maxAge: safeDays * 86400 * 1000,
    path: '/',
  });
}

// Per-account brute-force login protection
const LOGIN_WINDOW_MS = 15 * 60_000;
const LOGIN_LOCK_MS = 5 * 60_000;
const MAX_FAILED_LOGINS = 5;
const failedLoginMap = new Map<string, { failures: number[]; lockedUntil: number }>();

export function checkLoginGuard(emailLower: string): { blocked: boolean; retryAfterSeconds: number } {
  const key = emailLower.trim().toLowerCase();
  const entry = failedLoginMap.get(key);
  if (!entry) return { blocked: false, retryAfterSeconds: 0 };
  const now = Date.now();
  if (entry.lockedUntil > now) {
    return { blocked: true, retryAfterSeconds: Math.ceil((entry.lockedUntil - now) / 1000) };
  }
  const recent = entry.failures.filter((ts) => now - ts < LOGIN_WINDOW_MS);
  if (recent.length === 0) {
    failedLoginMap.delete(key);
  } else {
    entry.failures = recent;
    entry.lockedUntil = 0;
  }
  return { blocked: false, retryAfterSeconds: 0 };
}

export function recordFailedLogin(emailLower: string): {
  locked: boolean;
  remainingAttempts: number;
  retryAfterSeconds: number;
} {
  const key = emailLower.trim().toLowerCase();
  const now = Date.now();
  const existing = failedLoginMap.get(key) || { failures: [], lockedUntil: 0 };
  const recent = existing.failures.filter((ts) => now - ts < LOGIN_WINDOW_MS);
  recent.push(now);

  if (recent.length >= MAX_FAILED_LOGINS) {
    const lockedUntil = now + LOGIN_LOCK_MS;
    failedLoginMap.set(key, { failures: recent, lockedUntil });
    return {
      locked: true,
      remainingAttempts: 0,
      retryAfterSeconds: Math.ceil(LOGIN_LOCK_MS / 1000),
    };
  }

  failedLoginMap.set(key, { failures: recent, lockedUntil: 0 });
  return {
    locked: false,
    remainingAttempts: Math.max(0, MAX_FAILED_LOGINS - recent.length),
    retryAfterSeconds: 0,
  };
}

export function clearFailedLogin(emailLower: string): void {
  failedLoginMap.delete(emailLower.trim().toLowerCase());
}

const COMMON_WEAK_PASSWORDS = new Set([
  '12345678',
  '123456789',
  '1234567890',
  'password',
  'password123',
  'qwerty123',
  'qwertyui',
  'admin123',
  'orbit123',
  '11111111',
  '00000000',
  'abcdefgh',
]);

export function isCommonWeakPassword(password: string): boolean {
  const normalized = password.trim().toLowerCase();
  if (COMMON_WEAK_PASSWORDS.has(normalized)) return true;
  if (/^(.)\1{7,}$/.test(normalized)) return true;
  return false;
}

export function clearSessionCookie(res: Response, req?: Request): void {
  const isProd = process.env.NODE_ENV === 'production';
  const forwardedProto = String(req?.headers?.['x-forwarded-proto'] || '').toLowerCase();
  const isHttps = isProd || Boolean(req?.secure) || forwardedProto.includes('https');
  res.clearCookie(SESSION_COOKIE_NAME, {
    path: '/',
    sameSite: isHttps ? 'none' : 'lax',
    secure: isHttps,
  });
}

export function parseUtcMs(ts?: string | null): number {
  if (!ts) return NaN;
  const trimmed = ts.trim();
  if (!trimmed) return NaN;
  const normalized =
    trimmed.endsWith('Z') || /[+-]\d{2}:?\d{2}$/.test(trimmed)
      ? trimmed
      : `${trimmed.replace(' ', 'T')}Z`;
  return new Date(normalized).getTime();
}

const SLIDING_RENEWAL_THRESHOLD_MS = 7 * 86400 * 1000;

export function getUserIdBySessionToken(db: Database.Database, rawToken: string): string | null {
  const tokenHash = hashToken(rawToken);
  const row = db
    .prepare(
      `SELECT s.user_id, s.expires_at, COALESCE(u.is_disabled, 0) as is_disabled, COALESCE(u.deleted, 0) as deleted
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`
    )
    .get(tokenHash) as { user_id: string; expires_at: string; is_disabled: number; deleted: number } | undefined;

  if (!row) return null;
  const expMs = parseUtcMs(row.expires_at);
  const now = Date.now();
  if (row.is_disabled === 1 || row.deleted === 1 || !Number.isFinite(expMs) || expMs <= now) {
    db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).run(tokenHash);
    return null;
  }

  // Sliding session renewal: automatically extend active sessions when under 7 days remaining
  if (expMs - now < SLIDING_RENEWAL_THRESHOLD_MS) {
    const nextExpires = new Date(now + SESSION_TTL_DAYS * 86400 * 1000).toISOString();
    try {
      db.prepare(`UPDATE sessions SET expires_at = ? WHERE token_hash = ?`).run(nextExpires, tokenHash);
    } catch {
      // Ignore concurrent DB write contention during read
    }
  }

  return row.user_id;
}

export function isUserFounder(db: Database.Database, userId: string): boolean {
  if (!userId) return false;
  const row = db
    .prepare(
      `SELECT lower(email) as email_lower, COALESCE(is_disabled, 0) as is_disabled, COALESCE(deleted, 0) as deleted
       FROM users WHERE id = ?`
    )
    .get(userId) as { email_lower: string; is_disabled: number; deleted: number } | undefined;
  return Boolean(row && row.email_lower === FOUNDER_EMAIL && row.is_disabled === 0 && row.deleted === 0);
}

export function requireFounder(db: Database.Database) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.userId || !isUserFounder(db, req.userId)) {
      res.status(403).json({ error: 'Bu alana yalnızca doğrulanmış platform kurucusu erişebilir.' });
      return;
    }
    next();
  };
}

export function hashIpForAudit(ip: string | undefined): string {
  const clean = (ip || '').trim();
  if (!clean) return '';
  return crypto.createHash('sha256').update(`orbit-ip:${clean}`).digest('hex').slice(0, 16);
}

export function recordFounderAuditLog(
  db: Database.Database,
  founderUserId: string,
  action: string,
  targetType: string,
  targetId: string | null,
  details: Record<string, unknown> = {},
  ip?: string
): void {
  try {
    db.prepare(
      `INSERT INTO founder_audit_logs (id, founder_user_id, action, target_type, target_id, details_json, ip_hash)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      crypto.randomUUID(),
      founderUserId,
      action.slice(0, 80),
      targetType.slice(0, 40),
      targetId ? targetId.slice(0, 120) : null,
      JSON.stringify(details).slice(0, 2000),
      hashIpForAudit(ip)
    );
  } catch {
    // Do not block founder action if audit table is unavailable prior to migration
  }
}

export function sanitizeLogMessage(msg: string): string {
  return String(msg || 'Beklenmeyen sunucu hatası')
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [MASKED]')
    .replace(/(password|token|secret|authorization|cookie|card|cvv)\s*[:=]\s*[^\s,;]+/gi, '$1=[MASKED]')
    .slice(0, 320);
}

export function recordSystemErrorLog(
  db: Database.Database,
  route: string,
  method: string,
  statusCode: number,
  message: string,
  userId?: string | null
): void {
  try {
    db.prepare(
      `INSERT INTO system_error_logs (id, route, method, status_code, message, user_id)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(
      crypto.randomUUID(),
      String(route || '/').slice(0, 160),
      String(method || 'GET').slice(0, 12),
      statusCode,
      sanitizeLogMessage(message),
      userId || null
    );
  } catch {
    // Never throw from error logging
  }
}

export function createAuthMiddleware(db: Database.Database) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const token = extractTokenFromRequest(req);
    if (!token) {
      res.status(401).json({ error: 'Oturum gerekli. Lütfen giriş yapın.' });
      return;
    }
    const userId = getUserIdBySessionToken(db, token);
    if (!userId) {
      res.status(401).json({ error: 'Oturum geçersiz veya süresi dolmuş.' });
      return;
    }
    req.userId = userId;
    req.sessionToken = token;
    next();
  };
}

const rateBuckets = new Map<string, number[]>();

export function clearRateLimitBuckets(): void {
  rateBuckets.clear();
}

export function rateLimit(keyPrefix: string, maxRequests: number, windowMs: number) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const identity = req.userId || req.ip || 'anon';
    const key = `${keyPrefix}:${identity}`;
    const now = Date.now();
    const timestamps = (rateBuckets.get(key) || []).filter((ts) => now - ts < windowMs);
    if (timestamps.length >= maxRequests) {
      res.status(429).json({
        error: 'Çok fazla istek gönderildi. Lütfen birkaç saniye bekleyip tekrar deneyin.',
      });
      return;
    }
    timestamps.push(now);
    rateBuckets.set(key, timestamps);
    next();
  };
}

export type OnlineChecker = (userId: string) => boolean;

function safeJsonStringArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

export function isKnownBadgeKey(db: Database.Database, badgeKey: string): boolean {
  if (Object.prototype.hasOwnProperty.call(BADGE_CATALOG, badgeKey)) return true;
  try {
    return Boolean(db.prepare(`SELECT 1 FROM custom_badges WHERE key = ?`).get(badgeKey));
  } catch {
    return false;
  }
}

export function grantBadge(db: Database.Database, userId: string, badgeKey: BadgeKey | string): void {
  if (!isKnownBadgeKey(db, badgeKey)) return;
  db.prepare(`INSERT OR IGNORE INTO user_badges (user_id, badge_key) VALUES (?, ?)`).run(userId, badgeKey);
}

export function revokeBadge(db: Database.Database, userId: string, badgeKey: BadgeKey | string): void {
  db.prepare(`DELETE FROM user_badges WHERE user_id = ? AND badge_key = ?`).run(userId, badgeKey);
  db.prepare(`UPDATE profiles SET featured_badge = NULL WHERE user_id = ? AND featured_badge = ?`).run(userId, badgeKey);
}

export function generateDiscriminator(db: Database.Database, isFounder = false): string {
  if (isFounder) return '0001';
  for (let i = 0; i < 12; i++) {
    const candidate = String(1000 + crypto.randomInt(0, 9000));
    if (candidate === '0001') continue;
    const exists = db.prepare(`SELECT 1 FROM profiles WHERE discriminator = ?`).get(candidate);
    if (!exists) return candidate;
  }
  return String(1000 + crypto.randomInt(0, 9000));
}

export function grantOrbitMemberIfEligible(db: Database.Database, userId: string): boolean {
  const already = db
    .prepare(`SELECT 1 FROM user_badges WHERE user_id = ? AND badge_key = 'orbit_member'`)
    .get(userId);
  if (already) return true;
  const row = db
    .prepare(
      `SELECT COUNT(*) as cnt
       FROM user_badges ub
       LEFT JOIN profiles p ON p.user_id = ub.user_id
       WHERE ub.badge_key = 'orbit_member' AND COALESCE(p.is_bot, 0) = 0`
    )
    .get() as { cnt: number };
  if (row.cnt < ORBIT_MEMBER_CAP) {
    grantBadge(db, userId, 'orbit_member');
    return true;
  }
  return false;
}

export function getBadgeStats(db: Database.Database): BadgeStatsResponse {
  const totalRow = db
    .prepare(
      `SELECT COUNT(*) as cnt
       FROM users u
       LEFT JOIN profiles p ON p.user_id = u.id
       WHERE COALESCE(p.is_bot, 0) = 0 AND COALESCE(u.deleted, 0) = 0`
    )
    .get() as { cnt: number };
  const totalUsers = Math.max(totalRow.cnt, 1);

  const grouped = db
    .prepare(
      `SELECT ub.badge_key, COUNT(*) as cnt
       FROM user_badges ub
       LEFT JOIN profiles p ON p.user_id = ub.user_id
       WHERE COALESCE(p.is_bot, 0) = 0
       GROUP BY ub.badge_key`
    )
    .all() as Array<{ badge_key: BadgeKey; cnt: number }>;

  const countMap = new Map<string, number>();
  for (const r of grouped) countMap.set(r.badge_key, r.cnt);

  const badges: Record<string, BadgeStatEntry> = {};
  for (const key of Object.keys(BADGE_CATALOG) as BadgeKey[]) {
    const def = BADGE_CATALOG[key];
    const count = countMap.get(key) || 0;
    badges[key] = {
      key,
      count,
      percentage: totalRow.cnt > 0 ? Math.round((count / totalUsers) * 100) : 0,
      ...(def.cap ? { cap: def.cap } : {}),
    };
  }

  try {
    const customRows = db.prepare(`SELECT key FROM custom_badges`).all() as Array<{ key: string }>;
    for (const c of customRows) {
      const count = countMap.get(c.key) || 0;
      badges[c.key] = {
        key: c.key,
        count,
        percentage: totalRow.cnt > 0 ? Math.round((count / totalUsers) * 100) : 0,
      };
    }
  } catch {
    // Table may not exist prior to migration 012
  }

  const orbitMemberCount = countMap.get('orbit_member') || 0;
  return {
    totalUsers: totalRow.cnt,
    orbitMemberCap: ORBIT_MEMBER_CAP,
    orbitMemberCount,
    orbitMemberRemaining: Math.max(0, ORBIT_MEMBER_CAP - orbitMemberCount),
    badges,
  };
}

export function getProfileByUserId(
  db: Database.Database,
  userId: string,
  isUserSocketOnline: OnlineChecker,
  includePrivate = false
): UserProfile | null {
  const row = db
    .prepare(
      `SELECT u.id as user_id, u.email, u.email_verified, COALESCE(u.two_factor_enabled, 0) as two_factor_enabled,
              u.google_id, u.password_hash, u.created_at,
              p.username, COALESCE(p.discriminator, '0000') as discriminator, p.display_name, p.avatar_url,
              p.banner_url,
              COALESCE(p.banner_color, '#4F46E5') as banner_color,
              COALESCE(p.banner_preset, 'none') as banner_preset,
              COALESCE(p.avatar_frame, 'none') as avatar_frame,
              COALESCE(p.profile_effect, 'none') as profile_effect,
              COALESCE(p.display_name_style, 'default') as display_name_style,
              COALESCE(p.nameplate_style, 'none') as nameplate_style,
              COALESCE(p.card_frame_style, 'none') as card_frame_style,
              p.featured_server_id,
              COALESCE(p.is_bot, 0) as is_bot,
              COALESCE(p.is_verified_bot, 0) as is_verified_bot,
              COALESCE(p.xp, 0) as xp,
              COALESCE(p.pronouns, '') as pronouns,
              COALESCE(p.website_url, '') as website_url,
              COALESCE(p.activity_type, '') as activity_type,
              COALESCE(p.activity_text, '') as activity_text,
              p.featured_badge,
              COALESCE(p.showcase_badges_json, '[]') as showcase_badges_json,
              COALESCE(p.showcase_achievements_json, '[]') as showcase_achievements_json,
              COALESCE(p.profile_theme_color, '#7C3AED') as profile_theme_color,
              COALESCE(p.unlocked_cosmetics_json, '[]') as unlocked_cosmetics_json,
              p.listening_json,
              p.bio, p.preferred_status, p.custom_status, p.last_seen_at,
              COALESCE(p.client_updated_at_ms, 0) as client_updated_at_ms,
              COALESCE(p.equipped_title, 'none') as equipped_title,
              COALESCE(p.equipped_chat_effect, 'none') as equipped_chat_effect,
              COALESCE(p.equipped_profile_bg, 'none') as equipped_profile_bg,
              COALESCE(p.equipped_animation, 'none') as equipped_animation,
              COALESCE(p.equipped_server_theme, 'cosmic') as equipped_server_theme,
              COALESCE(uw.orb_balance, 0) as orb_balance,
              s.show_online_status,
              COALESCE(s.activity_visibility, 1) as activity_visibility
       FROM users u
       JOIN profiles p ON p.user_id = u.id
       LEFT JOIN user_settings s ON s.user_id = u.id
       LEFT JOIN user_wallets uw ON uw.user_id = u.id
       WHERE u.id = ? AND COALESCE(u.deleted, 0) = 0`
    )
    .get(userId) as
    | {
        user_id: string;
        email: string;
        email_verified: number;
        two_factor_enabled: number;
        google_id: string | null;
        password_hash: string;
        created_at: string;
        username: string;
        discriminator: string;
        display_name: string;
        avatar_url: string | null;
        banner_url: string | null;
        banner_color: string;
        banner_preset: BannerPresetKey;
        avatar_frame: AvatarFrameKey;
        profile_effect: ProfileEffectKey;
        display_name_style: DisplayNameStyleKey;
        nameplate_style: NameplateStyleKey;
        card_frame_style: CardFrameStyleKey;
        featured_server_id: string | null;
        is_bot: number;
        is_verified_bot: number;
        xp: number;
        pronouns: string;
        website_url: string;
        activity_type: ActivityTypeKey;
        activity_text: string;
        featured_badge: string | null;
        showcase_badges_json: string;
        showcase_achievements_json: string;
        profile_theme_color: string;
        unlocked_cosmetics_json: string;
        listening_json: string | null;
        bio: string;
        preferred_status: PresenceStatus;
        custom_status: string;
        last_seen_at: string;
        client_updated_at_ms: number;
        equipped_title?: string;
        equipped_chat_effect?: string;
        equipped_profile_bg?: string;
        equipped_animation?: string;
        equipped_server_theme?: string;
        orb_balance?: number;
        show_online_status: number | null;
        activity_visibility: number | null;
      }
    | undefined;

  if (!row) return null;

  const nitroState = isUserNitroActive(db, row.user_id);

  const isBot = row.is_bot === 1;
  const connected = isBot || isUserSocketOnline(row.user_id);
  const canShowOnline = isBot || row.show_online_status !== 0 || includePrivate;
  const canShowActivity = isBot || row.activity_visibility !== 0 || includePrivate;

  let effectiveStatus: PresenceStatus = 'offline';
  if (connected && canShowOnline) {
    effectiveStatus = isBot ? 'online' : row.preferred_status === 'offline' ? 'offline' : row.preferred_status;
  }

  const badgeRows = db
    .prepare(`SELECT badge_key, granted_at FROM user_badges WHERE user_id = ? ORDER BY granted_at ASC`)
    .all(row.user_id) as { badge_key: string; granted_at: string }[];

  const customMap = new Map<
    string,
    {
      key: string;
      label: string;
      description: string;
      color: string;
      rarity: BadgeRarityKey;
      category: BadgeCategoryKey;
      svg_key: CustomBadgeSvgKey;
      simplicity: string;
    }
  >();
  try {
    const customRows = db.prepare(`SELECT * FROM custom_badges`).all() as Array<{
      key: string;
      label: string;
      description: string;
      color: string;
      rarity: BadgeRarityKey;
      category: BadgeCategoryKey;
      svg_key: CustomBadgeSvgKey;
      simplicity: string;
    }>;
    for (const c of customRows) customMap.set(c.key, c);
  } catch {
    // Fallback cleanly if custom_badges does not exist yet
  }

  const badges: OrbitBadge[] = [];
  for (const b of badgeRows) {
    const builtinDef = BADGE_CATALOG[b.badge_key as BadgeKey];
    if (builtinDef) {
      badges.push({ ...builtinDef, grantedAt: b.granted_at });
      continue;
    }
    const customDef = customMap.get(b.badge_key);
    if (customDef) {
      const rarityMeta = BADGE_RARITIES[customDef.rarity] || BADGE_RARITIES.rare;
      badges.push({
        key: customDef.key,
        label: customDef.label,
        description: customDef.description,
        color: customDef.color || rarityMeta.color,
        rarity: rarityMeta.label,
        rarityTier: customDef.rarity,
        badgeCategory: customDef.category,
        svgKey: customDef.svg_key,
        isCustom: true,
        simplicity: customDef.simplicity || 'Özel Koleksiyon Rozeti',
        grantedAt: b.granted_at,
      });
    }
  }

  const isFounder =
    row.email.toLowerCase() === FOUNDER_EMAIL || badges.some((b) => b.key === 'platform_founder');

  const validFeatured =
    row.featured_badge && badges.some((b) => b.key === row.featured_badge) ? row.featured_badge : null;

  const ownedBadgeKeys = new Set(badges.map((b) => b.key));
  const showcaseBadges = safeJsonStringArray(row.showcase_badges_json)
    .filter((k) => ownedBadgeKeys.has(k))
    .slice(0, 4);
  const showcaseAchievements = safeJsonStringArray(row.showcase_achievements_json).slice(0, 4);
  const unlockedCosmetics = safeJsonStringArray(row.unlocked_cosmetics_json);

  const streak = getUserStreakInfo(db, row.user_id);
  const levelInfo = calculateLevelFromXp(row.xp || 0);

  let parsedListening: ListeningActivity | null = null;
  if (canShowActivity && row.listening_json) {
    try {
      const candidate = JSON.parse(row.listening_json) as ListeningActivity;
      if (candidate && typeof candidate.title === 'string' && typeof candidate.provider === 'string') {
        parsedListening = candidate;
      }
    } catch {
      parsedListening = null;
    }
  }

  let featuredServerBadge: UserProfile['featuredServerBadge'] = null;
  if (row.featured_server_id) {
    try {
      const srvRow = db
        .prepare(
          `SELECT s.id, s.name, s.icon_url, COALESCE(s.custom_badge_label, '') as badge_label, COALESCE(s.custom_badge_color, '#7C3AED') as badge_color
           FROM servers s
           JOIN server_members sm ON sm.server_id = s.id
           WHERE s.id = ? AND sm.user_id = ? AND COALESCE(s.deleted, 0) = 0`
        )
        .get(row.featured_server_id, row.user_id) as
        | { id: string; name: string; icon_url: string | null; badge_label: string; badge_color: string }
        | undefined;
      if (srvRow && srvRow.badge_label.trim()) {
        featuredServerBadge = {
          serverId: srvRow.id,
          serverName: srvRow.name,
          label: srvRow.badge_label.trim(),
          color: srvRow.badge_color || '#7C3AED',
          iconUrl: srvRow.icon_url || null,
        };
      }
    } catch {
      featuredServerBadge = null;
    }
  }

  const profile: UserProfile = {
    userId: row.user_id,
    username: row.username,
    discriminator: row.discriminator || '0000',
    displayName: row.display_name,
    avatarUrl: row.avatar_url,
    bannerUrl: row.banner_url || null,
    bannerColor: row.banner_color || '#4F46E5',
    bannerPreset: row.banner_preset || 'none',
    avatarFrame: row.avatar_frame || 'none',
    profileEffect: row.profile_effect || 'none',
    displayNameStyle: row.display_name_style || 'default',
    nameplateStyle: row.nameplate_style || 'none',
    cardFrameStyle: row.card_frame_style || 'none',
    featuredServerId: row.featured_server_id || null,
    featuredServerBadge,
    pronouns: row.pronouns || '',
    websiteUrl: row.website_url || '',
    activityType: canShowActivity ? row.activity_type || '' : '',
    activityText: canShowActivity ? row.activity_text || '' : '',
    listening: parsedListening,
    featuredBadge: validFeatured,
    showcaseBadges,
    showcaseAchievements,
    profileThemeColor: row.profile_theme_color || '#7C3AED',
    unlockedCosmetics,
    bio: row.bio,
    status: effectiveStatus,
    preferredStatus: row.preferred_status,
    customStatus: row.custom_status,
    lastSeenAt: row.last_seen_at,
    createdAt: row.created_at,
    isOnline: effectiveStatus !== 'offline',
    isFounder,
    isBot,
    isVerifiedBot: row.is_verified_bot === 1,
    nitroTier: nitroState.nitroTier,
    nitroExpiresAt: nitroState.nitroExpiresAt,
    xp: row.xp || 0,
    level: levelInfo.level,
    orbBalance: row.orb_balance ?? 0,
    equippedTitle: row.equipped_title || 'none',
    equippedChatEffect: row.equipped_chat_effect || 'none',
    equippedProfileBg: row.equipped_profile_bg || 'none',
    equippedAnimation: row.equipped_animation || 'none',
    equippedServerTheme: row.equipped_server_theme || 'cosmic',
    streak,
    clientUpdatedAtMs: row.client_updated_at_ms || 0,
    badges,
  };

  if (includePrivate) {
    profile.email = row.email;
    profile.emailVerified = row.email_verified === 1;
    profile.twoFactorEnabled = row.two_factor_enabled === 1;
    profile.isGoogleLinked = Boolean(row.google_id);
    profile.hasPassword = Boolean(
      row.password_hash &&
        row.password_hash !== GOOGLE_OAUTH_SENTINEL &&
        row.password_hash !== FOUNDER_UNCLAIMED_HASH &&
        row.password_hash !== '__BOT_ACCOUNT__'
    );
  }

  return profile;
}

export function getUserSettings(db: Database.Database, userId: string): UserSettings {
  const row = db
    .prepare(`SELECT * FROM user_settings WHERE user_id = ?`)
    .get(userId) as
    | {
        user_id: string;
        theme: 'dark' | 'light' | 'system';
        chat_theme?: ChatThemeKey;
        bubble_style?: BubbleStyleKey;
        font_size: 'sm' | 'md' | 'lg';
        message_density: 'compact' | 'cozy';
        in_app_notifications: number;
        push_notifications: number;
        sound_enabled: number;
        dnd_mode: number;
        show_online_status: number;
        dm_permission: 'everyone' | 'friends' | 'server_members';
        friend_requests_allowed: number;
        reduced_motion: number;
        autoplay_animations?: number;
        keyboard_nav_hints: number;
        profile_visit_visibility?: number;
        activity_visibility?: number;
        sensitive_media_filter?: 'blur' | 'show' | 'block';
        link_previews_enabled?: number;
        message_requests_enabled?: number;
        analytics_opt_in?: number;
        personalize_experience?: number;
        pinned_friend_ids_json?: string;
        sync_appearance_across_sessions?: number;
        dm_list_preview_mode?: 'all' | 'unread_only' | 'none';
        show_games_in_autocomplete?: number;
        show_favorites_server?: number;
        dm_list_activity_cards?: number;
        show_embed_images?: number;
        show_uploaded_media?: number;
        show_media_alt_text?: number;
        save_camera_uploads_to_device?: number;
        video_upload_quality?: 'best' | 'standard' | 'data_saver';
        data_saver_mode?: number;
        show_reactions?: number;
        convert_emoticons?: number;
        emoji_autocomplete?: number;
        spoiler_display_mode?: 'on_click' | 'always' | 'moderated';
        stickers_in_autocomplete?: number;
        swipe_right_to_reply?: number;
        double_tap_to_react?: number;
        double_tap_emoji?: string;
        sync_chat_across_sessions?: number;
        client_updated_at_ms?: number;
      }
    | undefined;

  if (!row) {
    db.prepare(`INSERT OR IGNORE INTO user_settings (user_id) VALUES (?)`).run(userId);
    return getUserSettings(db, userId);
  }

  return {
    userId: row.user_id,
    theme: row.theme,
    chatTheme: row.chat_theme || 'cosmic',
    bubbleStyle: row.bubble_style || 'modern',
    fontSize: row.font_size,
    messageDensity: row.message_density,
    inAppNotifications: row.in_app_notifications === 1,
    pushNotifications: row.push_notifications === 1,
    soundEnabled: row.sound_enabled === 1,
    dndMode: row.dnd_mode === 1,
    showOnlineStatus: row.show_online_status === 1,
    dmPermission: row.dm_permission,
    friendRequestsAllowed: row.friend_requests_allowed === 1,
    reducedMotion: row.reduced_motion === 1,
    autoplayAnimations: (row.autoplay_animations ?? 1) === 1,
    keyboardNavHints: row.keyboard_nav_hints === 1,
    profileVisitVisibility: (row.profile_visit_visibility ?? 1) === 1,
    activityVisibility: (row.activity_visibility ?? 1) === 1,
    sensitiveMediaFilter: row.sensitive_media_filter || 'blur',
    linkPreviewsEnabled: (row.link_previews_enabled ?? 1) === 1,
    messageRequestsEnabled: (row.message_requests_enabled ?? 1) === 1,
    analyticsOptIn: (row.analytics_opt_in ?? 1) === 1,
    personalizeExperience: (row.personalize_experience ?? 1) === 1,
    pinnedFriendIds: safeJsonStringArray(row.pinned_friend_ids_json),
    syncAppearanceAcrossSessions: (row.sync_appearance_across_sessions ?? 1) === 1,
    dmListPreviewMode:
      row.dm_list_preview_mode === 'unread_only' || row.dm_list_preview_mode === 'none'
        ? row.dm_list_preview_mode
        : 'all',
    showGamesInAutocomplete: (row.show_games_in_autocomplete ?? 1) === 1,
    showFavoritesServer: (row.show_favorites_server ?? 1) === 1,
    dmListActivityCards: (row.dm_list_activity_cards ?? 1) === 1,
    showEmbedImages: (row.show_embed_images ?? 1) === 1,
    showUploadedMedia: (row.show_uploaded_media ?? 1) === 1,
    showMediaAltText: (row.show_media_alt_text ?? 1) === 1,
    saveCameraUploadsToDevice: (row.save_camera_uploads_to_device ?? 0) === 1,
    videoUploadQuality:
      row.video_upload_quality === 'best' || row.video_upload_quality === 'data_saver'
        ? row.video_upload_quality
        : 'standard',
    dataSaverMode: (row.data_saver_mode ?? 0) === 1,
    showReactions: (row.show_reactions ?? 1) === 1,
    convertEmoticons: (row.convert_emoticons ?? 1) === 1,
    emojiAutocomplete: (row.emoji_autocomplete ?? 1) === 1,
    spoilerDisplayMode:
      row.spoiler_display_mode === 'always' || row.spoiler_display_mode === 'moderated'
        ? row.spoiler_display_mode
        : 'on_click',
    stickersInAutocomplete: (row.stickers_in_autocomplete ?? 1) === 1,
    swipeRightToReply: (row.swipe_right_to_reply ?? 1) === 1,
    doubleTapToReact: (row.double_tap_to_react ?? 1) === 1,
    doubleTapEmoji: row.double_tap_emoji || '❤️',
    syncChatAcrossSessions: (row.sync_chat_across_sessions ?? 1) === 1,
    clientUpdatedAtMs: row.client_updated_at_ms || 0,
  };
}
