import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import type Database from 'better-sqlite3';
import { z } from 'zod';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth as getFirebaseAdminAuthSdk } from 'firebase-admin/auth';
import { checkpointDb } from '../../db/database.ts';
import {
  ALL_AVATAR_FRAME_KEYS,
  ALL_BANNER_PRESET_KEYS,
  ALL_BUBBLE_STYLE_KEYS,
  ALL_CARD_FRAME_STYLE_KEYS,
  ALL_DISPLAY_NAME_STYLE_KEYS,
  ALL_NAMEPLATE_STYLE_KEYS,
  ALL_PROFILE_EFFECT_KEYS,
  ALL_SERVER_OFFICIAL_BADGE_KEYS,
  AVATAR_FRAMES,
  BANNER_PRESETS,
  BUBBLE_STYLES,
  calculateLevelFromXp,
  CARD_FRAME_STYLES,
  DISPLAY_NAME_STYLES,
  NAMEPLATE_STYLES,
  PROFILE_EFFECTS,
  type BannerPresetKey,
  type ServerOfficialBadgeKey,
} from '../../shared/badges.ts';
import { ALL_PERMISSIONS, DEFAULT_ADMIN_PERMISSIONS, DEFAULT_MEMBER_PERMISSIONS, type Permission } from '../../shared/permissions.ts';
import { evaluateDisplayNameRules, evaluateUsernameRules } from '../../shared/nameRules.ts';
import {
  checkLoginGuard,
  clearFailedLogin,
  clearSessionCookie,
  createAuthMiddleware,
  createSession,
  extractTokenFromRequest,
  FOUNDER_EMAIL,
  FOUNDER_UNCLAIMED_HASH,
  generateDiscriminator,
  generateOpaqueToken,
  getBadgeStats,
  getProfileByUserId,
  getUserIdBySessionToken,
  getUserSettings,
  GOOGLE_OAUTH_SENTINEL,
  grantBadge,
  grantOrbitMemberIfEligible,
  hashIpForAudit,
  hashPassword,
  hashToken,
  isCommonWeakPassword,
  isKnownBadgeKey,
  parseUtcMs,
  rateLimit,
  recordFailedLogin,
  recordSystemErrorLog,
  revokeBadge,
  sanitizeLogMessage,
  setSessionCookie,
  signStateToken,
  verifyPassword,
  verifyStateToken,
  type AuthenticatedRequest,
} from '../auth.ts';
import {
  getUserAchievementsPayload,
  isUserNitroActive,
  recordDailyStreak,
  recordQuestProgress,
  upsertAchievementProgress,
} from '../gamification.ts';
import {
  buildOtpAuthUri,
  createTwoFactorChallengeToken,
  decryptBackupCodes,
  encryptBackupCodes,
  generateBackupCodes,
  generateBase32Secret,
  hashBackupCode,
  verifyTotpCode,
  verifyTwoFactorChallengeToken,
} from '../totp.ts';
import {
  isSmtpConfigured,
  sendAccountVerificationEmail,
  sendCurrentEmailVerificationCode,
  sendEmailChangeVerification,
  sendPasswordResetEmail,
} from '../mailer.ts';
import { enforceUserUploadLimit, sanitizeFileName, uploadMiddleware } from '../upload.ts';
import { hasServerHistoricalEvidence, recoverSingleUserMembershipsFromEvidence } from '../recovery.ts';
import type { OrbitRealtimeHub } from '../ws.ts';

function getAppBaseUrl(req: import('express').Request): string {
  const configured = process.env.APP_URL?.trim().replace(/\/+$/, '');
  if (configured) return configured;
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'http')
    .split(',')[0]
    .trim();
  const host = String(req.headers['x-forwarded-host'] || req.get('host') || 'localhost:3000')
    .split(',')[0]
    .trim();
  return `${proto}://${host}`;
}

function getFirebaseProjectConfig(): { projectId?: string } | null {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return null;
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as { projectId?: string };
    if (!raw?.projectId || raw.projectId === 'remixed-project-id') return null;
    return raw;
  } catch {
    return null;
  }
}

function getFirebaseAdminAuth() {
  const cfg = getFirebaseProjectConfig();
  if (!cfg?.projectId) return null;
  const existing = getApps().find((a) => a.name === 'orbit-firebase-admin');
  const app = existing || initializeApp({ projectId: cfg.projectId }, 'orbit-firebase-admin');
  return getFirebaseAdminAuthSdk(app);
}

function ensureFounderAccountIntegrity(db: Database.Database, userId: string, email: string): void {
  if (email.trim().toLowerCase() !== FOUNDER_EMAIL) return;
  db.prepare(`UPDATE users SET email_verified = 1, is_disabled = 0, disabled_at = NULL WHERE id = ?`).run(userId);
  db.prepare(
    `UPDATE profiles
     SET discriminator = '0001',
         nitro_tier = 'nitro',
         nitro_expires_at = COALESCE(nitro_expires_at, '2099-12-31T23:59:59.000Z')
     WHERE user_id = ?`
  ).run(userId);
  grantBadge(db, userId, 'platform_founder');
  grantBadge(db, userId, 'orbit_staff');
  grantBadge(db, userId, 'orbit_nitro');
  grantBadge(db, userId, 'verified_account');
}

function generateAvailableGoogleUsername(db: Database.Database, emailLower: string): string {
  const rawLocal = (emailLower.split('@')[0] || 'orbit_user')
    .replace(/[^a-zA-Z0-9_.]/g, '')
    .replace(/^[_.]+|[_.]+$/g, '');
  const hasAlnum = /[a-zA-Z0-9]/.test(rawLocal);
  const baseHandle = hasAlnum && rawLocal.length >= 3 ? rawLocal.slice(0, 18) : `orbit_${crypto.randomInt(1000, 9999)}`;

  let candidate = baseHandle;
  let attempt = 0;
  while (
    db.prepare(`SELECT 1 FROM profiles WHERE lower(username) = lower(?)`).get(candidate) &&
    attempt < 20
  ) {
    attempt += 1;
    candidate = `${baseHandle.slice(0, 16)}_${crypto.randomInt(100, 9999)}`;
  }
  if (db.prepare(`SELECT 1 FROM profiles WHERE lower(username) = lower(?)`).get(candidate)) {
    candidate = `orbit_${crypto.randomBytes(4).toString('hex')}`;
  }
  return candidate;
}

const SYNC_RESTORED_UNCLAIMED_HASH = '__SYNC_RESTORED_UNCLAIMED__';

function hashEmailForSync(email: string): string {
  return crypto.createHash('sha256').update(email.trim().toLowerCase()).digest('hex');
}

function sanitizeSyncAvatarUrl(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 500) return null;
  if (/^https:\/\//i.test(trimmed) || trimmed.startsWith('/uploads/')) {
    return trimmed;
  }
  return null;
}

function claimRestoredDormantAccounts(
  db: Database.Database,
  realUserId: string,
  emailLower: string
): number {
  const emailHash = hashEmailForSync(emailLower);
  let claimedCount = 0;

  const claimTx = db.transaction(() => {
    db.prepare(`UPDATE users SET sync_email_hash = ? WHERE id = ?`).run(emailHash, realUserId);

    const stubs = db
      .prepare(
        `SELECT id FROM users
         WHERE id != ?
           AND password_hash = ?
           AND (sync_email_hash = ? OR lower(email) = ?)`
      )
      .all(realUserId, SYNC_RESTORED_UNCLAIMED_HASH, emailHash, emailLower) as Array<{ id: string }>;

    if (stubs.length === 0) return;

    for (const stub of stubs) {
      const stubId = stub.id;
      const memberships = db
        .prepare(
          `SELECT server_id, nickname, joined_at,
                  COALESCE(server_pronouns, '') as server_pronouns,
                  COALESCE(server_bio, '') as server_bio,
                  COALESCE(server_avatar_frame, 'inherit') as server_avatar_frame,
                  COALESCE(server_profile_effect, 'inherit') as server_profile_effect,
                  COALESCE(server_nameplate_style, 'inherit') as server_nameplate_style,
                  COALESCE(server_display_name_style, 'inherit') as server_display_name_style,
                  COALESCE(server_card_frame_style, 'inherit') as server_card_frame_style
           FROM server_members WHERE user_id = ?`
        )
        .all(stubId) as Array<{
        server_id: string;
        nickname: string | null;
        joined_at: string;
        server_pronouns: string;
        server_bio: string;
        server_avatar_frame: string;
        server_profile_effect: string;
        server_nameplate_style: string;
        server_display_name_style: string;
        server_card_frame_style: string;
      }>;

      for (const sm of memberships) {
        const banned = db
          .prepare(`SELECT 1 FROM server_bans WHERE server_id = ? AND user_id = ?`)
          .get(sm.server_id, realUserId);
        if (banned) continue;

        const ins = db
          .prepare(
            `INSERT OR IGNORE INTO server_members (
              server_id, user_id, nickname, joined_at,
              server_pronouns, server_bio, server_avatar_frame, server_profile_effect,
              server_nameplate_style, server_display_name_style, server_card_frame_style
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            sm.server_id,
            realUserId,
            sm.nickname,
            sm.joined_at,
            sm.server_pronouns,
            sm.server_bio,
            sm.server_avatar_frame,
            sm.server_profile_effect,
            sm.server_nameplate_style,
            sm.server_display_name_style,
            sm.server_card_frame_style
          );
        if (ins.changes > 0) claimedCount += 1;

        const roles = db
          .prepare(`SELECT role_id FROM member_roles WHERE server_id = ? AND user_id = ?`)
          .all(sm.server_id, stubId) as Array<{ role_id: string }>;
        for (const r of roles) {
          db.prepare(`INSERT OR IGNORE INTO member_roles (server_id, user_id, role_id) VALUES (?, ?, ?)`).run(
            sm.server_id,
            realUserId,
            r.role_id
          );
        }
      }

      const favs = db
        .prepare(`SELECT server_id FROM server_favorites WHERE user_id = ?`)
        .all(stubId) as Array<{ server_id: string }>;
      for (const f of favs) {
        const banned = db
          .prepare(`SELECT 1 FROM server_bans WHERE server_id = ? AND user_id = ?`)
          .get(f.server_id, realUserId);
        if (!banned) {
          db.prepare(`INSERT OR IGNORE INTO server_favorites (user_id, server_id) VALUES (?, ?)`).run(
            realUserId,
            f.server_id
          );
        }
      }

      const prefs = db
        .prepare(`SELECT server_id, level FROM server_notification_prefs WHERE user_id = ?`)
        .all(stubId) as Array<{ server_id: string; level: string }>;
      for (const p of prefs) {
        db.prepare(`INSERT OR IGNORE INTO server_notification_prefs (user_id, server_id, level) VALUES (?, ?, ?)`).run(
          realUserId,
          p.server_id,
          p.level
        );
      }

      try {
        db.prepare(`UPDATE messages SET author_id = ? WHERE author_id = ?`).run(realUserId, stubId);
        db.prepare(`UPDATE pinned_messages SET pinned_by = ? WHERE pinned_by = ?`).run(realUserId, stubId);
        db.prepare(`UPDATE OR IGNORE server_boosts SET user_id = ? WHERE user_id = ?`).run(realUserId, stubId);
        db.prepare(`UPDATE OR IGNORE channel_members SET user_id = ? WHERE user_id = ?`).run(realUserId, stubId);
        db.prepare(`UPDATE OR IGNORE server_event_rsvps SET user_id = ? WHERE user_id = ?`).run(realUserId, stubId);
      } catch {
        // Ignore optional table migrations
      }

      db.prepare(`UPDATE invitations SET creator_id = ? WHERE creator_id = ?`).run(realUserId, stubId);
      db.prepare(`DELETE FROM member_roles WHERE user_id = ?`).run(stubId);
      db.prepare(`DELETE FROM server_members WHERE user_id = ?`).run(stubId);
      db.prepare(`DELETE FROM server_favorites WHERE user_id = ?`).run(stubId);
      db.prepare(`DELETE FROM server_notification_prefs WHERE user_id = ?`).run(stubId);
      db.prepare(
        `UPDATE users
         SET deleted = 1,
             deleted_at = datetime('now'),
             deleted_by = ?,
             is_disabled = 1,
             sync_email_hash = NULL,
             email = ?
         WHERE id = ?`
      ).run(realUserId, `claimed+${stubId}@archived.orbit.local`, stubId);
    }
  });

  claimTx();
  return claimedCount;
}

export function upsertGoogleUserAccount(
  db: Database.Database,
  googleUser: {
    sub: string;
    email: string;
    emailVerified: boolean;
    name?: string | null;
    picture?: string | null;
  }
): { userId: string; reactivated: boolean } | null {
  const googleSub = googleUser.sub.trim();
  const emailLower = googleUser.email.trim().toLowerCase();
  if (!googleSub || !emailLower) return null;

  const safePicture =
    googleUser.picture && /^https:\/\//i.test(googleUser.picture.trim()) ? googleUser.picture.trim() : null;

  let targetUserId: string | null = null;
  let reactivated = false;

  const byGoogle = db
    .prepare(`SELECT id, is_disabled FROM users WHERE google_id = ? AND COALESCE(deleted, 0) = 0`)
    .get(googleSub) as { id: string; is_disabled: number } | undefined;

  const ensureExistingProfileAndSettings = (
    userId: string,
    fallbackName?: string | null,
    avatarUrl?: string | null
  ) => {
    const hasProfile = db.prepare(`SELECT 1 FROM profiles WHERE user_id = ?`).get(userId);
    if (!hasProfile) {
      const isFounderEmail = emailLower === FOUNDER_EMAIL;
      const discriminator = generateDiscriminator(db, isFounderEmail);
      const username = generateAvailableGoogleUsername(db, emailLower);
      const displayName = (fallbackName || username).trim().slice(0, 40) || username;
      db.prepare(
        `INSERT INTO profiles (user_id, username, discriminator, display_name, avatar_url, banner_color)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(userId, username, discriminator, displayName, avatarUrl, isFounderEmail ? '#D97706' : '#4F46E5');
    } else if (avatarUrl) {
      db.prepare(`UPDATE profiles SET avatar_url = COALESCE(avatar_url, ?) WHERE user_id = ?`).run(
        avatarUrl,
        userId
      );
    }
    db.prepare(`INSERT OR IGNORE INTO user_settings (user_id) VALUES (?)`).run(userId);
  };

  const emailHash = hashEmailForSync(emailLower);

  if (byGoogle) {
    targetUserId = byGoogle.id;
    reactivated = byGoogle.is_disabled === 1;
    const tx = db.transaction(() => {
      db.prepare(`UPDATE users SET email_verified = 1, is_disabled = 0, disabled_at = NULL, sync_email_hash = ? WHERE id = ?`).run(
        emailHash,
        targetUserId
      );
      ensureExistingProfileAndSettings(targetUserId!, googleUser.name, safePicture);
      if (googleUser.emailVerified) {
        grantBadge(db, targetUserId!, 'verified_account');
        claimRestoredDormantAccounts(db, targetUserId!, emailLower);
      }
      grantOrbitMemberIfEligible(db, targetUserId!);
      ensureFounderAccountIntegrity(db, targetUserId!, emailLower);
    });
    tx();
  } else {
    const byEmail = db
      .prepare(`SELECT id, password_hash, is_disabled FROM users WHERE lower(email) = ? AND COALESCE(deleted, 0) = 0`)
      .get(emailLower) as { id: string; password_hash: string; is_disabled: number } | undefined;

    if (byEmail) {
      targetUserId = byEmail.id;
      reactivated = byEmail.is_disabled === 1;
      const nextHash =
        byEmail.password_hash === FOUNDER_UNCLAIMED_HASH || byEmail.password_hash === SYNC_RESTORED_UNCLAIMED_HASH
          ? GOOGLE_OAUTH_SENTINEL
          : byEmail.password_hash;
      const tx = db.transaction(() => {
        db.prepare(
          `UPDATE users SET google_id = ?, password_hash = ?, email_verified = 1, verification_token = NULL, is_disabled = 0, disabled_at = NULL, sync_email_hash = ? WHERE id = ?`
        ).run(googleSub, nextHash, emailHash, byEmail.id);
        ensureExistingProfileAndSettings(byEmail.id, googleUser.name, safePicture);
        if (emailLower === FOUNDER_EMAIL) {
          ensureFounderAccountIntegrity(db, byEmail.id, emailLower);
        } else if (googleUser.emailVerified) {
          grantBadge(db, byEmail.id, 'verified_account');
        }
        if (googleUser.emailVerified) {
          claimRestoredDormantAccounts(db, byEmail.id, emailLower);
        }
        grantOrbitMemberIfEligible(db, byEmail.id);
      });
      tx();
    } else {
      const newUserId = crypto.randomUUID();
      const isFounderEmail = emailLower === FOUNDER_EMAIL;
      const discriminator = generateDiscriminator(db, isFounderEmail);
      const username = generateAvailableGoogleUsername(db, emailLower);
      const displayName = (googleUser.name || username).trim().slice(0, 40) || username;

      const tx = db.transaction(() => {
        db.prepare(
          `INSERT INTO users (id, email, password_hash, email_verified, google_id, sync_email_hash)
           VALUES (?, ?, ?, 1, ?, ?)`
        ).run(newUserId, emailLower, GOOGLE_OAUTH_SENTINEL, googleSub, emailHash);

        db.prepare(
          `INSERT INTO profiles (user_id, username, discriminator, display_name, avatar_url, banner_color)
           VALUES (?, ?, ?, ?, ?, ?)`
        ).run(newUserId, username, discriminator, displayName, safePicture, isFounderEmail ? '#D97706' : '#4F46E5');

        db.prepare(`INSERT INTO user_settings (user_id) VALUES (?)`).run(newUserId);
        if (googleUser.emailVerified) {
          grantBadge(db, newUserId, 'verified_account');
          claimRestoredDormantAccounts(db, newUserId, emailLower);
        }
        grantOrbitMemberIfEligible(db, newUserId);
        if (isFounderEmail) {
          ensureFounderAccountIntegrity(db, newUserId, emailLower);
        }
      });
      tx();
      targetUserId = newUserId;
    }
  }

  checkpointDb(db, 'TRUNCATE');
  return targetUserId ? { userId: targetUserId, reactivated } : null;
}

function renderGooglePopupHtml(payload: Record<string, unknown>, messageText: string, isError = false): string {
  const safePayload = JSON.stringify(payload).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
  const safeMsg = messageText.replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `<!doctype html>
<html lang="tr">
<head>
  <meta charset="utf-8" />
  <title>ORBIT · Google Doğrulama</title>
  <style>
    body { margin:0; font-family: system-ui, -apple-system, sans-serif; background:#0B0B12; color:#F8FAFC; display:flex; align-items:center; justify-content:center; min-height:100vh; padding:24px; text-align:center; }
    .card { background:#151522; border:1px solid #29293D; border-radius:16px; padding:28px; max-width:400px; box-shadow: 0 20px 50px rgba(0,0,0,0.45); }
    .badge { display:inline-block; padding:4px 10px; border-radius:8px; font-size:12px; font-weight:700; margin-bottom:12px; background:${isError ? 'rgba(239,68,68,0.18)' : 'rgba(124,58,237,0.22)'}; color:${isError ? '#FCA5A5' : '#C084FC'}; }
    p { color:#A1A1B5; font-size:14px; line-height:1.5; margin:8px 0 0; }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">ORBIT</div>
    <h2 style="margin:0;font-size:18px;">${isError ? 'Doğrulama Tamamlanamadı' : 'Google Doğrulama Başarılı'}</h2>
    <p>${safeMsg}</p>
  </div>
  <script>
    (function () {
      var data = ${safePayload};
      try {
        if (window.opener && !window.opener.closed) {
          window.opener.postMessage(data, '*');
          setTimeout(function () { window.close(); }, 350);
          return;
        }
      } catch (e) {}
      if (data && data.type === 'ORBIT_GOOGLE_AUTH_SUCCESS' && data.token) {
        try { localStorage.setItem('orbit_auth_token', data.token); } catch (e) {}
        setTimeout(function () { window.location.href = '/'; }, 600);
      }
    })();
  </script>
</body>
</html>`;
}

function recordInviteReferralIfPresent(
  db: Database.Database,
  invitedUserId: string,
  inviteCodeRaw: unknown,
  ipAddress?: string
): void {
  const code = typeof inviteCodeRaw === 'string' ? inviteCodeRaw.trim().slice(0, 40) : '';
  if (!code) return;
  try {
    const alreadyRedeemed = db
      .prepare(`SELECT 1 FROM referral_redemptions WHERE invited_user_id = ?`)
      .get(invitedUserId);
    if (alreadyRedeemed) return;

    const personal = db
      .prepare(`SELECT code, inviter_id, max_uses, uses, expires_at FROM personal_invites WHERE code = ?`)
      .get(code) as
      | { code: string; inviter_id: string; max_uses: number | null; uses: number; expires_at: string | null }
      | undefined;

    let inviterId: string | null = null;
    let serverId: string | null = null;
    if (personal) {
      if (personal.expires_at && parseUtcMs(personal.expires_at) <= Date.now()) return;
      if (personal.max_uses && personal.uses >= personal.max_uses) return;
      inviterId = personal.inviter_id;
    } else {
      const serverInv = db
        .prepare(`SELECT creator_id, server_id, expires_at FROM invitations WHERE code = ?`)
        .get(code) as { creator_id: string; server_id: string; expires_at: string | null } | undefined;
      if (!serverInv) return;
      if (serverInv.expires_at && parseUtcMs(serverInv.expires_at) <= Date.now()) return;
      inviterId = serverInv.creator_id;
      serverId = serverInv.server_id;
    }

    if (!inviterId || inviterId === invitedUserId) return;

    const ipHash = hashIpForAudit(ipAddress);
    let status: 'verified' | 'rejected' = 'verified';
    if (ipHash) {
      const sameIpCount = (
        db
          .prepare(
            `SELECT COUNT(*) as cnt FROM referral_redemptions
             WHERE inviter_id = ? AND ip_hash = ? AND created_at >= datetime('now', '-24 hours')`
          )
          .get(inviterId, ipHash) as { cnt: number }
      ).cnt;
      if (sameIpCount >= 1) {
        status = 'rejected';
      }
    }

    db.prepare(
      `INSERT OR IGNORE INTO referral_redemptions (id, invite_code, inviter_id, invited_user_id, server_id, ip_hash, status)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(crypto.randomUUID(), code, inviterId, invitedUserId, serverId, ipHash, status);

    if (personal && status === 'verified') {
      db.prepare(`UPDATE personal_invites SET uses = uses + 1 WHERE code = ?`).run(personal.code);
    }
    if (status === 'verified') {
      recordQuestProgress(db, inviterId, 'invite', 1);
    }
  } catch {
    // Ignore referral errors if tables are missing
  }
}

const registerSchema = z.object({
  email: z.string().trim().email('Geçerli bir e-posta adresi girin.').max(180, 'E-posta adresi çok uzun.'),
  username: z
    .string()
    .trim()
    .min(3, 'Kullanıcı adı en az 3 karakter olmalı.')
    .max(24, 'Kullanıcı adı en fazla 24 karakter olmalı.')
    .regex(/^[a-zA-Z0-9_.]+$/, 'Lütfen yalnızca sayı, harf, alt çizgi _ veya . kullan.'),
  displayName: z
    .string()
    .trim()
    .min(2, 'Görünen ad en az 2 karakter olmalı.')
    .max(40, 'Görünen ad en fazla 40 karakter olmalı.'),
  password: z
    .string()
    .min(8, 'Şifre en az 8 karakter olmalı.')
    .max(128, 'Şifre en fazla 128 karakter olmalı.'),
  inviteCode: z.string().trim().max(40).optional(),
  _hp: z.string().optional(),
});

const loginSchema = z.object({
  email: z.string().trim().email('Geçerli bir e-posta adresi girin.'),
  password: z.string().min(1, 'Şifre boş bırakılamaz.'),
  rememberMe: z.boolean().optional(),
});

const activateFounderSchema = z.object({
  email: z.string().trim().email('Geçerli bir e-posta adresi girin.'),
  password: z.string().min(8, 'Şifre en az 8 karakter olmalı.').max(128, 'Şifre en fazla 128 karakter olmalı.'),
  displayName: z.string().trim().min(2, 'Görünen ad en az 2 karakter olmalı.').max(40).optional(),
});

const updateProfileSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'Kullanıcı adı en az 3 karakter olmalı.')
    .max(24, 'Kullanıcı adı en fazla 24 karakter olmalı.')
    .regex(/^[a-zA-Z0-9_.]+$/, 'Lütfen yalnızca sayı, harf, alt çizgi _ veya . kullan.')
    .optional(),
  displayName: z
    .string()
    .trim()
    .min(2, 'Görünen ad en az 2 karakter olmalı.')
    .max(40, 'Görünen ad en fazla 40 karakter olmalı.')
    .optional(),
  bio: z.string().max(300, 'Biyografi en fazla 300 karakter olabilir.').optional(),
  preferredStatus: z.enum(['online', 'idle', 'dnd', 'offline']).optional(),
  customStatus: z.string().max(80, 'Özel durum en fazla 80 karakter olabilir.').optional(),
  bannerColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Geçerli bir renk kodu seçin.').optional(),
  bannerPreset: z.enum(ALL_BANNER_PRESET_KEYS).optional(),
  avatarFrame: z.enum(ALL_AVATAR_FRAME_KEYS).optional(),
  profileEffect: z.enum(ALL_PROFILE_EFFECT_KEYS).optional(),
  displayNameStyle: z.enum(ALL_DISPLAY_NAME_STYLE_KEYS).optional(),
  nameplateStyle: z.enum(ALL_NAMEPLATE_STYLE_KEYS).optional(),
  cardFrameStyle: z.enum(ALL_CARD_FRAME_STYLE_KEYS).optional(),
  featuredServerId: z.string().trim().min(1).max(128).regex(/^[a-zA-Z0-9_\-]+$/).nullable().optional(),
  pronouns: z.string().trim().max(30, 'Ünvan en fazla 30 karakter olabilir.').optional(),
  websiteUrl: z
    .string()
    .trim()
    .max(180, 'Bağlantı adresi çok uzun.')
    .refine((v) => v === '' || /^https?:\/\//i.test(v), 'Bağlantı http:// veya https:// ile başlamalıdır.')
    .optional(),
  activityType: z.enum(['', 'playing', 'listening', 'coding', 'watching']).optional(),
  activityText: z.string().trim().max(60, 'Aktivite metni en fazla 60 karakter olabilir.').optional(),
  featuredBadge: z.string().trim().min(1).max(60).nullable().optional(),
  showcaseBadges: z.array(z.string().trim().min(1).max(60)).max(4).optional(),
  showcaseAchievements: z.array(z.string().trim().min(1).max(60)).max(4).optional(),
  profileThemeColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Geçerli bir tema rengi seçin.').optional(),
  equippedTitle: z.string().trim().max(60).optional(),
  equippedChatEffect: z.string().trim().max(60).optional(),
  equippedProfileBg: z.string().trim().max(60).optional(),
  equippedAnimation: z.string().trim().max(60).optional(),
  equippedServerTheme: z.string().trim().max(60).optional(),
});

const updateSettingsSchema = z.object({
  theme: z.enum(['dark', 'light', 'system']).optional(),
  chatTheme: z
    .enum(['minimal', 'cosmic', 'neon', 'aurora', 'glass', 'pastel', 'terminal', 'classic', 'high_contrast', 'eclipse'])
    .optional(),
  bubbleStyle: z.enum(ALL_BUBBLE_STYLE_KEYS).optional(),
  fontSize: z.enum(['sm', 'md', 'lg']).optional(),
  messageDensity: z.enum(['compact', 'cozy']).optional(),
  inAppNotifications: z.boolean().optional(),
  pushNotifications: z.boolean().optional(),
  soundEnabled: z.boolean().optional(),
  dndMode: z.boolean().optional(),
  showOnlineStatus: z.boolean().optional(),
  dmPermission: z.enum(['everyone', 'friends', 'server_members']).optional(),
  friendRequestsAllowed: z.boolean().optional(),
  reducedMotion: z.boolean().optional(),
  autoplayAnimations: z.boolean().optional(),
  keyboardNavHints: z.boolean().optional(),
  profileVisitVisibility: z.boolean().optional(),
  activityVisibility: z.boolean().optional(),
  sensitiveMediaFilter: z.enum(['blur', 'show', 'block']).optional(),
  linkPreviewsEnabled: z.boolean().optional(),
  messageRequestsEnabled: z.boolean().optional(),
  analyticsOptIn: z.boolean().optional(),
  personalizeExperience: z.boolean().optional(),
  pinnedFriendIds: z.array(z.string().trim().min(1)).max(30).optional(),
  syncAppearanceAcrossSessions: z.boolean().optional(),
  dmListPreviewMode: z.enum(['all', 'unread_only', 'none']).optional(),
  showGamesInAutocomplete: z.boolean().optional(),
  showFavoritesServer: z.boolean().optional(),
  dmListActivityCards: z.boolean().optional(),
  showEmbedImages: z.boolean().optional(),
  showUploadedMedia: z.boolean().optional(),
  showMediaAltText: z.boolean().optional(),
  saveCameraUploadsToDevice: z.boolean().optional(),
  videoUploadQuality: z.enum(['best', 'standard', 'data_saver']).optional(),
  dataSaverMode: z.boolean().optional(),
  showReactions: z.boolean().optional(),
  convertEmoticons: z.boolean().optional(),
  emojiAutocomplete: z.boolean().optional(),
  spoilerDisplayMode: z.enum(['on_click', 'always', 'moderated']).optional(),
  stickersInAutocomplete: z.boolean().optional(),
  swipeRightToReply: z.boolean().optional(),
  doubleTapToReact: z.boolean().optional(),
  doubleTapEmoji: z.string().trim().min(1).max(16).optional(),
  syncChatAcrossSessions: z.boolean().optional(),
  clientUpdatedAtMs: z.number().int().min(0).optional(),
});

const restoreProfileSchema = z.object({
  displayName: z.string().trim().min(2).max(40).optional(),
  bio: z.string().max(300).optional(),
  preferredStatus: z.enum(['online', 'idle', 'dnd', 'offline']).optional(),
  customStatus: z.string().max(80).optional(),
  bannerColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  bannerPreset: z.enum(ALL_BANNER_PRESET_KEYS).optional(),
  avatarFrame: z.enum(ALL_AVATAR_FRAME_KEYS).optional(),
  profileEffect: z.enum(ALL_PROFILE_EFFECT_KEYS).optional(),
  displayNameStyle: z.enum(ALL_DISPLAY_NAME_STYLE_KEYS).optional(),
  nameplateStyle: z.enum(ALL_NAMEPLATE_STYLE_KEYS).optional(),
  cardFrameStyle: z.enum(ALL_CARD_FRAME_STYLE_KEYS).optional(),
  featuredServerId: z.string().trim().min(1).max(128).regex(/^[a-zA-Z0-9_\-]+$/).nullable().optional(),
  pronouns: z.string().trim().max(30).optional(),
  websiteUrl: z
    .string()
    .trim()
    .max(180)
    .refine((v) => v === '' || /^https?:\/\//i.test(v))
    .optional(),
  activityType: z.enum(['', 'playing', 'listening', 'coding', 'watching']).optional(),
  activityText: z.string().trim().max(60).optional(),
  featuredBadge: z.string().trim().min(1).max(60).nullable().optional(),
  showcaseBadges: z.array(z.string().trim().min(1).max(60)).max(4).optional(),
  showcaseAchievements: z.array(z.string().trim().min(1).max(60)).max(4).optional(),
  profileThemeColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  clientUpdatedAtMs: z.number().int().min(0).optional(),
});

const restoreChannelSchema = z.object({
  id: z.string().trim().min(1).max(128).regex(/^[a-zA-Z0-9_\-]+$/),
  parentId: z.string().trim().min(1).max(128).nullable().optional(),
  name: z.string().trim().min(1).max(40),
  topic: z.string().max(200).optional().default(''),
  type: z.enum(['category', 'text', 'voice', 'announcement', 'forum']).catch('text'),
  position: z.number().int().min(0).max(5000).catch(0).optional().default(0),
  isPrivate: z.boolean().catch(false).optional().default(false),
  isStage: z.boolean().catch(false).optional().default(false),
  isLocked: z.boolean().catch(false).optional().default(false),
  slowmodeSeconds: z.number().int().min(0).max(86400).catch(0).optional().default(0),
  deleted: z.boolean().optional(),
  deletedBy: z.string().max(128).optional(),
});

const restoreRoleSchema = z.object({
  id: z.string().trim().min(1).max(128).regex(/^[a-zA-Z0-9_\-]+$/),
  name: z.string().trim().min(1).max(40),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).catch('#94A3B8').optional().default('#94A3B8'),
  position: z.number().int().min(0).max(1000).catch(0).optional().default(0),
  isDefault: z.boolean().catch(false).optional().default(false),
  isAdmin: z.boolean().catch(false).optional().default(false),
  hoist: z.boolean().catch(false).optional().default(false),
  mentionable: z.boolean().catch(false).optional().default(false),
  icon: z.string().max(16).catch('').optional().default(''),
  description: z.string().max(200).catch('').optional().default(''),
  isBoosterRole: z.boolean().catch(false).optional().default(false),
  permissions: z.array(z.string().trim().min(1).max(64)).max(50).catch([]).optional().default([]),
});

const restoreMemberSchema = z.object({
  userId: z.string().trim().min(1).max(128).regex(/^[a-zA-Z0-9_\-]+$/),
  emailHash: z.string().trim().regex(/^[a-f0-9]{64}$/i).optional().catch(undefined),
  username: z.string().trim().min(1).max(40).catch('uye'),
  discriminator: z.string().trim().min(1).max(12).catch('0000').optional().default('0000'),
  displayName: z.string().trim().min(1).max(40).catch('ORBIT Üyesi'),
  avatarUrl: z.string().max(500).nullable().optional().catch(null),
  bannerColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).catch('#4F46E5').optional().default('#4F46E5'),
  bio: z.string().max(300).catch('').optional().default(''),
  nickname: z.string().max(40).nullable().optional().catch(null),
  serverPronouns: z.string().max(30).catch('').optional().default(''),
  serverBio: z.string().max(300).catch('').optional().default(''),
  serverAvatarFrame: z.string().max(40).catch('inherit').optional().default('inherit'),
  serverProfileEffect: z.string().max(40).catch('inherit').optional().default('inherit'),
  serverNameplateStyle: z.string().max(40).catch('inherit').optional().default('inherit'),
  serverDisplayNameStyle: z.string().max(40).catch('inherit').optional().default('inherit'),
  serverCardFrameStyle: z.string().max(40).catch('inherit').optional().default('inherit'),
  roleIds: z.array(z.string().trim().min(1).max(128)).max(30).catch([]).optional().default([]),
  isBot: z.boolean().catch(false).optional().default(false),
  joinedAt: z.string().max(64).optional().catch(undefined),
});

const restoreInviteSchema = z.object({
  code: z.string().trim().min(1).max(40).regex(/^[a-zA-Z0-9_\-]+$/),
  maxUses: z.number().int().min(1).max(100000).nullable().optional().catch(null),
  uses: z.number().int().min(0).max(100000).catch(0).optional().default(0),
  expiresAt: z.string().max(64).nullable().optional().catch(null),
  createdAt: z.string().max(64).optional().catch(undefined),
});

const restoreJoinedServerSchema = z.object({
  id: z.string().trim().min(1).max(128).regex(/^[a-zA-Z0-9_\-]+$/),
  isFavorite: z.boolean().catch(false).optional().default(false),
  notificationLevel: z.enum(['all', 'mentions', 'muted']).catch('all').optional().default('all'),
});

const restoreServerSchema = z.object({
  id: z.string().trim().min(1).max(128).regex(/^[a-zA-Z0-9_\-]+$/),
  name: z.string().trim().min(2).max(50),
  description: z.string().max(240).catch('').optional().default(''),
  iconUrl: z.string().max(500).nullable().optional().catch(null),
  bannerUrl: z.string().max(500).nullable().optional().catch(null),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).catch('#7C3AED').optional().default('#7C3AED'),
  themePreset: z.string().trim().max(32).catch('cosmic').optional().default('cosmic'),
  category: z.string().trim().max(32).catch('general').optional().default('general'),
  customBadgeLabel: z.string().max(40).catch('').optional().default(''),
  customBadgeColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).catch('#A855F7').optional().default('#A855F7'),
  customBadgeIcon: z.string().trim().max(32).catch('sparkles').optional().default('sparkles'),
  officialBadgeKey: z.enum(ALL_SERVER_OFFICIAL_BADGE_KEYS).catch('none').optional().default('none'),
  isDiscoverable: z.boolean().catch(false).optional().default(false),
  moderationLevel: z.enum(['low', 'medium', 'high']).catch('low').optional().default('low'),
  blockedWords: z.string().max(1000).catch('').optional().default(''),
  blockLinks: z.boolean().catch(false).optional().default(false),
  slowmodeSeconds: z.number().int().min(0).max(86400).catch(0).optional().default(0),
  isFavorite: z.boolean().catch(false).optional().default(false),
  notificationLevel: z.enum(['all', 'mentions', 'muted']).catch('all').optional().default('all'),
  invitesPaused: z.boolean().catch(false).optional().default(false),
  raidProtection: z.boolean().catch(false).optional().default(false),
  requireVerifiedEmail: z.boolean().catch(false).optional().default(false),
  rulesChannelId: z.string().max(128).nullable().optional().catch(null),
  updatesChannelId: z.string().max(128).nullable().optional().catch(null),
  channels: z.array(z.unknown()).max(100).catch([]).optional().default([]),
  roles: z.array(z.unknown()).max(50).catch([]).optional().default([]),
  myRoleIds: z.array(z.string().trim().min(1).max(128)).max(50).catch([]).optional().default([]),
  members: z.array(z.unknown()).max(500).catch([]).optional().default([]),
  invitations: z.array(z.unknown()).max(25).catch([]).optional().default([]),
  deleted: z.boolean().catch(false).optional().default(false),
});

const restoreConnectedAppSchema = z.object({
  appKey: z.string().trim().min(2).max(64).regex(/^[a-z0-9._-]+$/i),
  appName: z.string().trim().min(2).max(80),
  appType: z.enum(['orbit_integration', 'oauth_app', 'api_client']).default('oauth_app'),
  description: z.string().trim().max(240).default(''),
  scopes: z.array(z.string().trim().min(1).max(80)).min(1).max(8),
});

export function createAuthRoutes(db: Database.Database, hub: OrbitRealtimeHub): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(db);

  router.get('/users/check-username', (req, res) => {
    const username = String(req.query.username || '').trim();
    const token = extractTokenFromRequest(req);
    const requesterId = token ? getUserIdBySessionToken(db, token) : null;
    const currentRow = requesterId
      ? (db.prepare(`SELECT username FROM profiles WHERE user_id = ?`).get(requesterId) as
          | { username: string }
          | undefined)
      : undefined;

    const rules = evaluateUsernameRules(username, {
      allowExistingNormalized: currentRow?.username || null,
    });
    if (!rules.valid) {
      res.json({ available: false, reason: rules.error || 'Geçersiz kullanıcı adı.' });
      return;
    }

    const existing = requesterId
      ? db
          .prepare(`SELECT 1 FROM profiles WHERE lower(username) = lower(?) AND user_id != ?`)
          .get(rules.normalized, requesterId)
      : db.prepare(`SELECT 1 FROM profiles WHERE lower(username) = lower(?)`).get(rules.normalized);

    const isCurrent = Boolean(
      currentRow && currentRow.username.toLowerCase() === rules.normalized.toLowerCase()
    );
    res.json({
      available: !existing,
      isCurrent,
      reason: existing ? 'Bu kullanıcı adı başka bir kullanıcı tarafından kullanılıyor.' : undefined,
    });
  });

  router.get('/badges/stats', (_req, res) => {
    res.json(getBadgeStats(db));
  });

  router.get('/auth/founder-status', (_req, res) => {
    const row = db
      .prepare(`SELECT password_hash FROM users WHERE lower(email) = ?`)
      .get(FOUNDER_EMAIL) as { password_hash: string } | undefined;
    res.json({
      emailHint: FOUNDER_EMAIL,
      needsActivation: Boolean(row && row.password_hash === FOUNDER_UNCLAIMED_HASH),
    });
  });

  // --- GOOGLE OAUTH & FIREBASE GOOGLE SIGN-IN ---
  router.get('/auth/google/status', (_req, res) => {
    const oauthConfigured = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
    const firebaseEnabled = Boolean(getFirebaseProjectConfig());
    res.json({
      configured: oauthConfigured || firebaseEnabled,
      firebaseEnabled,
      oauthConfigured,
      mode: firebaseEnabled ? 'firebase' : oauthConfigured ? 'oauth' : 'none',
    });
  });

  router.post('/auth/firebase-google', rateLimit('firebase-google-auth', 20, 60_000), async (req, res) => {
    const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
    if (!idToken || idToken.length < 20) {
      res.status(400).json({ error: 'Geçersiz Google kimlik belirteci.' });
      return;
    }

    const adminAuth = getFirebaseAdminAuth();
    if (!adminAuth) {
      res.status(503).json({ error: 'Firebase Google kimlik doğrulama yapılandırması bulunamadı.' });
      return;
    }

    let decoded: Awaited<ReturnType<typeof adminAuth.verifyIdToken>>;
    try {
      decoded = await adminAuth.verifyIdToken(idToken);
    } catch (verifyErr: unknown) {
      const code = (verifyErr as { code?: string })?.code || '';
      const rawMsg = verifyErr instanceof Error ? verifyErr.message : String(verifyErr);
      recordSystemErrorLog(db, '/api/auth/firebase-google', 'POST', 401, `Firebase verifyIdToken failed (${code || 'unknown'}): ${rawMsg}`);
      let errorMsg = 'Google kimlik doğrulama belirteci geçersiz veya süresi dolmuş.';
      if (code === 'auth/id-token-expired') {
        errorMsg = 'Google oturum anahtarının süresi doldu. Lütfen tekrar giriş yapın.';
      } else if (code === 'auth/id-token-revoked') {
        errorMsg = 'Google oturumunuz iptal edilmiş. Lütfen yeniden giriş yapın.';
      } else if (code === 'auth/argument-error') {
        errorMsg = 'Google kimlik doğrulama belirteci doğrulanamadı. Lütfen yeniden deneyin.';
      }
      res.status(401).json({ error: errorMsg, code: code || undefined });
      return;
    }

    const email = String(decoded.email || '').trim().toLowerCase();
    const uid = String(decoded.uid || '').trim();
    if (!uid || !email) {
      res.status(400).json({ error: 'Google hesabınızda e-posta bilgisi bulunamadı.' });
      return;
    }
    if (!decoded.email_verified) {
      res.status(403).json({ error: 'Güvenlik gereği doğrulanmış bir Google e-posta adresi gereklidir.' });
      return;
    }

    try {
      const upsertRes = upsertGoogleUserAccount(db, {
        sub: uid,
        email,
        emailVerified: Boolean(decoded.email_verified),
        name: typeof decoded.name === 'string' ? decoded.name : null,
        picture: typeof decoded.picture === 'string' ? decoded.picture : null,
      });

      if (!upsertRes?.userId) {
        res.status(500).json({ error: 'Google hesabı oluşturulamadı.' });
        return;
      }

      const targetUserId = upsertRes.userId;
      recordInviteReferralIfPresent(db, targetUserId, req.body?.inviteCode, req.ip);
      recordDailyStreak(db, targetUserId);
      const sessionToken = createSession(db, targetUserId, req.headers['user-agent'] || '');
      setSessionCookie(res, sessionToken, req);
      checkpointDb(db, 'TRUNCATE');

      const profile = getProfileByUserId(db, targetUserId, hub.isUserOnline, true);
      if (!profile) {
        recordSystemErrorLog(db, '/api/auth/firebase-google', 'POST', 500, 'Google account profile missing after upsert', targetUserId);
        res.status(500).json({ error: 'Google hesabınız için profil yüklenemedi. Lütfen tekrar deneyin.' });
        return;
      }
      const settings = getUserSettings(db, targetUserId);
      res.json({
        token: sessionToken,
        profile,
        settings,
        accountReactivated: upsertRes.reactivated,
      });
    } catch (dbErr) {
      const msg = dbErr instanceof Error ? dbErr.message : String(dbErr);
      console.error('[ORBIT AUTH] /api/auth/firebase-google error:', sanitizeLogMessage(msg));
      recordSystemErrorLog(db, '/api/auth/firebase-google', 'POST', 500, `Google account sync failed: ${msg}`);
      res.status(500).json({ error: 'Google hesabıyla oturum açılırken bir sunucu hatası oluştu. Lütfen tekrar deneyin.' });
    }
  });

  router.get('/auth/google/url', rateLimit('google-url', 20, 60_000), (req, res) => {
    const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
    if (!clientId || !clientSecret) {
      res.status(503).json({
        error:
          'Google ile giriş henüz yapılandırılmadı. Yönetici .env dosyasına GOOGLE_CLIENT_ID ve GOOGLE_CLIENT_SECRET değişkenlerini eklemelidir.',
        missingEnvVars: ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'],
      });
      return;
    }

    const baseUrl = getAppBaseUrl(req);
    const redirectUri = `${baseUrl}/api/auth/google/callback`;
    const state = signStateToken({
      nonce: generateOpaqueToken(12),
      origin: typeof req.query.origin === 'string' ? req.query.origin.slice(0, 200) : baseUrl,
    });

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      prompt: 'select_account',
      access_type: 'online',
    });

    res.json({
      url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
      redirectUri,
    });
  });

  router.get(['/auth/google/callback', '/auth/google/callback/'], async (req, res) => {
    const errParam = typeof req.query.error === 'string' ? req.query.error : '';
    if (errParam) {
      res
        .status(400)
        .send(
          renderGooglePopupHtml(
            { type: 'ORBIT_GOOGLE_AUTH_ERROR', error: 'Google yetkilendirmesi iptal edildi.' },
            'Google yetkilendirmesi iptal edildi veya reddedildi.',
            true
          )
        );
      return;
    }

    const code = typeof req.query.code === 'string' ? req.query.code.trim() : '';
    const state = typeof req.query.state === 'string' ? req.query.state.trim() : '';
    const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();

    if (!code || !state || !clientId || !clientSecret) {
      res
        .status(400)
        .send(
          renderGooglePopupHtml(
            { type: 'ORBIT_GOOGLE_AUTH_ERROR', error: 'Eksik Google OAuth parametresi veya yapılandırması.' },
            'Google OAuth parametreleri eksik veya sunucu yapılandırması tamamlanmamış.',
            true
          )
        );
      return;
    }

    const verifiedState = verifyStateToken<{ nonce: string; origin?: string }>(state);
    if (!verifiedState) {
      res
        .status(400)
        .send(
          renderGooglePopupHtml(
            { type: 'ORBIT_GOOGLE_AUTH_ERROR', error: 'Güvenlik doğrulaması başarısız veya süresi dolmuş.' },
            'Oturum doğrulama anahtarının süresi doldu. Lütfen tekrar deneyin.',
            true
          )
        );
      return;
    }

    try {
      const baseUrl = getAppBaseUrl(req);
      const redirectUri = `${baseUrl}/api/auth/google/callback`;

      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
        }),
      });

      if (!tokenRes.ok) {
        const errText = await tokenRes.text().catch(() => '');
        res
          .status(401)
          .send(
            renderGooglePopupHtml(
              { type: 'ORBIT_GOOGLE_AUTH_ERROR', error: 'Google token değişimi başarısız oldu.', detail: errText.slice(0, 120) },
              'Google erişim anahtarı alınamadı. Redirect URI ayarlarınızı kontrol edin.',
              true
            )
          );
        return;
      }

      const tokenData = (await tokenRes.json()) as { access_token?: string };
      if (!tokenData.access_token) {
        res
          .status(401)
          .send(
            renderGooglePopupHtml(
              { type: 'ORBIT_GOOGLE_AUTH_ERROR', error: 'Google erişim belirteci eksik.' },
              'Google erişim belirteci döndürmedi.',
              true
            )
          );
        return;
      }

      const userInfoRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });

      if (!userInfoRes.ok) {
        res
          .status(401)
          .send(
            renderGooglePopupHtml(
              { type: 'ORBIT_GOOGLE_AUTH_ERROR', error: 'Google kullanıcı profili alınamadı.' },
              'Google hesap bilgileriniz okunamadı.',
              true
            )
          );
        return;
      }

      const googleUser = (await userInfoRes.json()) as {
        sub?: string;
        email?: string;
        email_verified?: boolean;
        name?: string;
        picture?: string;
      };

      const googleSub = String(googleUser.sub || '').trim();
      const emailLower = String(googleUser.email || '').trim().toLowerCase();
      if (!googleSub || !emailLower) {
        res
          .status(400)
          .send(
            renderGooglePopupHtml(
              { type: 'ORBIT_GOOGLE_AUTH_ERROR', error: 'Google hesabında doğrulanmış e-posta bulunamadı.' },
              'Google hesabınızdan e-posta bilgisi alınamadı.',
              true
            )
          );
        return;
      }

      const upsertRes = upsertGoogleUserAccount(db, {
        sub: googleSub,
        email: emailLower,
        emailVerified: Boolean(googleUser.email_verified),
        name: typeof googleUser.name === 'string' ? googleUser.name : null,
        picture: typeof googleUser.picture === 'string' ? googleUser.picture : null,
      });
      const targetUserId = upsertRes?.userId || null;

      if (!targetUserId) {
        res
          .status(500)
          .send(
            renderGooglePopupHtml(
              { type: 'ORBIT_GOOGLE_AUTH_ERROR', error: 'Kullanıcı hesabı oluşturulamadı.' },
              'Google oturumu açılamadı.',
              true
            )
          );
        return;
      }

      recordDailyStreak(db, targetUserId);
      const sessionToken = createSession(db, targetUserId, req.headers['user-agent'] || '');
      setSessionCookie(res, sessionToken, req);

      res.send(
        renderGooglePopupHtml(
          { type: 'ORBIT_GOOGLE_AUTH_SUCCESS', token: sessionToken },
          'Giriş tamamlandı! Bu pencere otomatik olarak kapanacaktır.'
        )
      );
    } catch (oauthErr) {
      const msg = oauthErr instanceof Error ? oauthErr.message : String(oauthErr);
      console.error('[ORBIT AUTH] /api/auth/google/callback error:', sanitizeLogMessage(msg));
      recordSystemErrorLog(db, '/api/auth/google/callback', 'GET', 500, `Google OAuth callback failed: ${msg}`);
      res
        .status(500)
        .send(
          renderGooglePopupHtml(
            { type: 'ORBIT_GOOGLE_AUTH_ERROR', error: 'Google ile bağlantı sırasında sunucu hatası oluştu.' },
            'Google sunucularıyla iletişim kurulurken beklenmeyen bir hata oluştu.',
            true
          )
        );
    }
  });

  router.post('/auth/activate-founder', rateLimit('auth-founder', 10, 60_000), (req, res) => {
    const parsed = activateFounderSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Geçersiz aktivasyon bilgisi.' });
      return;
    }

    const emailLower = parsed.data.email.toLowerCase();
    if (emailLower !== FOUNDER_EMAIL) {
      res.status(403).json({ error: 'Bu işlem yalnızca yetkili kurucu e-postası için geçerlidir.' });
      return;
    }

    const founder = db
      .prepare(`SELECT id, password_hash FROM users WHERE lower(email) = ?`)
      .get(FOUNDER_EMAIL) as { id: string; password_hash: string } | undefined;

    if (!founder) {
      res.status(404).json({ error: 'Kurucu hesabı bulunamadı.' });
      return;
    }

    if (founder.password_hash !== FOUNDER_UNCLAIMED_HASH) {
      res.status(409).json({ error: 'Kurucu hesabı zaten aktif edilmiş. Lütfen şifrenizle giriş yapın.' });
      return;
    }

    const passwordHash = hashPassword(parsed.data.password);
    const tx = db.transaction(() => {
      db.prepare(
        `UPDATE users SET password_hash = ?, email_verified = 1, verification_token = NULL, sync_email_hash = ? WHERE id = ?`
      ).run(passwordHash, hashEmailForSync(FOUNDER_EMAIL), founder.id);
      if (parsed.data.displayName) {
        db.prepare(`UPDATE profiles SET display_name = ? WHERE user_id = ?`).run(
          parsed.data.displayName,
          founder.id
        );
      }
      ensureFounderAccountIntegrity(db, founder.id, FOUNDER_EMAIL);
      claimRestoredDormantAccounts(db, founder.id, FOUNDER_EMAIL);
      grantOrbitMemberIfEligible(db, founder.id);
    });
    tx();

    recordDailyStreak(db, founder.id);
    const sessionToken = createSession(db, founder.id, req.headers['user-agent'] || '');
    setSessionCookie(res, sessionToken, req);

    const profile = getProfileByUserId(db, founder.id, hub.isUserOnline, true);
    const settings = getUserSettings(db, founder.id);
    res.json({ token: sessionToken, profile, settings });
  });

  router.post('/auth/register', rateLimit('auth-register', 10, 60_000), async (req, res) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Geçersiz kayıt bilgisi.' });
      return;
    }

    if (parsed.data._hp && parsed.data._hp.trim().length > 0) {
      res.status(400).json({ error: 'Güvenlik doğrulaması başarısız.' });
      return;
    }

    const { email, username, displayName, password } = parsed.data;
    if (isCommonWeakPassword(password)) {
      res.status(400).json({
        error: 'Seçtiğiniz şifre çok yaygın veya tahmin edilebilir. Lütfen daha güçlü bir şifre belirleyin.',
      });
      return;
    }

    const emailLower = email.toLowerCase();
    const existingEmail = db
      .prepare(`SELECT id, password_hash FROM users WHERE lower(email) = ?`)
      .get(emailLower) as { id: string; password_hash: string } | undefined;

    if (existingEmail) {
      // Allow claiming the pre-created unclaimed founder account directly via Register
      if (emailLower === FOUNDER_EMAIL && existingEmail.password_hash === FOUNDER_UNCLAIMED_HASH) {
        const conflictUsername = db
          .prepare(`SELECT 1 FROM profiles WHERE lower(username) = lower(?) AND user_id != ?`)
          .get(username, existingEmail.id);
        if (conflictUsername) {
          res.status(409).json({ error: 'Bu kullanıcı adı başka bir üyede kayıtlı.' });
          return;
        }
        const passwordHash = hashPassword(password);
        const tx = db.transaction(() => {
          db.prepare(
            `UPDATE users SET password_hash = ?, email_verified = 1, verification_token = NULL, sync_email_hash = ? WHERE id = ?`
          ).run(passwordHash, hashEmailForSync(FOUNDER_EMAIL), existingEmail.id);
          db.prepare(`UPDATE profiles SET username = ?, display_name = ? WHERE user_id = ?`).run(
            username,
            displayName,
            existingEmail.id
          );
          ensureFounderAccountIntegrity(db, existingEmail.id, FOUNDER_EMAIL);
          claimRestoredDormantAccounts(db, existingEmail.id, FOUNDER_EMAIL);
          grantOrbitMemberIfEligible(db, existingEmail.id);
        });
        tx();

        recordDailyStreak(db, existingEmail.id);
        const sessionToken = createSession(db, existingEmail.id, req.headers['user-agent'] || '');
        setSessionCookie(res, sessionToken, req);
        const profile = getProfileByUserId(db, existingEmail.id, hub.isUserOnline, true);
        const settings = getUserSettings(db, existingEmail.id);
        res.status(201).json({
          token: sessionToken,
          profile,
          settings,
          verificationToken: null,
          smtpConfigured: isSmtpConfigured(),
        });
        return;
      }

      res.status(409).json({ error: 'Bu e-posta adresi zaten kayıtlı. Giriş yapmayı deneyin.' });
      return;
    }

    const uRules = evaluateUsernameRules(username);
    if (!uRules.valid) {
      res.status(400).json({ error: uRules.error || 'Geçersiz kullanıcı adı.' });
      return;
    }
    const dRules = evaluateDisplayNameRules(displayName);
    if (!dRules.valid) {
      res.status(400).json({ error: dRules.error || 'Geçersiz görünen ad.' });
      return;
    }

    const existingUsername = db.prepare(`SELECT 1 FROM profiles WHERE lower(username) = lower(?)`).get(username);
    if (existingUsername) {
      res.status(409).json({ error: 'Bu kullanıcı adı zaten alınmış. Farklı bir kullanıcı adı seçin.' });
      return;
    }

    const userId = crypto.randomUUID();
    const passwordHash = hashPassword(password);
    const isFounderEmail = emailLower === FOUNDER_EMAIL;
    const verificationToken = isFounderEmail ? null : generateOpaqueToken(16);
    const discriminator = generateDiscriminator(db, isFounderEmail);

    const tx = db.transaction(() => {
      db.prepare(
        `INSERT INTO users (id, email, password_hash, email_verified, verification_token, sync_email_hash)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(userId, emailLower, passwordHash, isFounderEmail ? 1 : 0, verificationToken, hashEmailForSync(emailLower));

      db.prepare(
        `INSERT INTO profiles (user_id, username, discriminator, display_name, banner_color)
         VALUES (?, ?, ?, ?, ?)`
      ).run(userId, username, discriminator, displayName, isFounderEmail ? '#D97706' : '#4F46E5');

      db.prepare(`INSERT INTO user_settings (user_id) VALUES (?)`).run(userId);
      grantOrbitMemberIfEligible(db, userId);
      if (isFounderEmail) {
        ensureFounderAccountIntegrity(db, userId, emailLower);
        claimRestoredDormantAccounts(db, userId, emailLower);
      }
    });
    tx();

    let emailDispatched = false;
    if (verificationToken && isSmtpConfigured()) {
      const mailRes = await sendAccountVerificationEmail({
        to: emailLower,
        displayName,
        verifyCode: verificationToken,
      });
      emailDispatched = mailRes.sent;
    }

    recordInviteReferralIfPresent(db, userId, parsed.data.inviteCode, req.ip);
    recordDailyStreak(db, userId, hub);
    recordQuestProgress(db, userId, 'login', 1, hub);
    const sessionToken = createSession(db, userId, req.headers['user-agent'] || '');
    setSessionCookie(res, sessionToken, req);

    const profile = getProfileByUserId(db, userId, hub.isUserOnline, true);
    const settings = getUserSettings(db, userId);

    res.status(201).json({
      token: sessionToken,
      profile,
      settings,
      verificationToken: emailDispatched ? null : verificationToken,
      smtpConfigured: isSmtpConfigured(),
    });
  });

  router.post('/auth/login', rateLimit('auth-login', 15, 60_000), (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Geçersiz giriş bilgisi.' });
      return;
    }

    const { email, password, rememberMe } = parsed.data;
    const emailLower = email.toLowerCase();
    const guard = checkLoginGuard(emailLower);
    if (guard.blocked) {
      const mins = Math.floor(guard.retryAfterSeconds / 60);
      const secs = guard.retryAfterSeconds % 60;
      res.status(429).json({
        error: `Çok fazla başarısız deneme nedeniyle bu hesap geçici olarak kilitlendi (${mins > 0 ? `${mins} dk ` : ''}${secs} sn bekleyin).`,
        retryAfterSeconds: guard.retryAfterSeconds,
      });
      return;
    }

    const user = db
      .prepare(
        `SELECT id, password_hash, email_verified, COALESCE(two_factor_enabled, 0) as two_factor_enabled, two_factor_secret, COALESCE(is_disabled, 0) as is_disabled, COALESCE(deleted, 0) as deleted
         FROM users WHERE lower(email) = ?`
      )
      .get(emailLower) as
      | {
          id: string;
          password_hash: string;
          email_verified: number;
          two_factor_enabled: number;
          two_factor_secret: string | null;
          is_disabled: number;
          deleted: number;
        }
      | undefined;

    if (user && user.deleted === 1) {
      res.status(403).json({
        error: 'Bu hesap kullanıcı talebiyle silinmiştir.',
      });
      return;
    }

    if (user && user.password_hash === FOUNDER_UNCLAIMED_HASH) {
      res.status(409).json({
        error: 'Kurucu hesabınız hazır! İlk giriş için şifrenizi belirleyin.',
        needsFounderActivation: true,
      });
      return;
    }

    if (user && user.password_hash === GOOGLE_OAUTH_SENTINEL) {
      res.status(401).json({
        error: 'Bu hesap Google ile bağlı. Lütfen "Google ile Devam Et" butonunu kullanın veya güvenlik ayarlarından bir şifre belirleyin.',
      });
      return;
    }

    if (
      !user ||
      user.password_hash === '__BOT_ACCOUNT__' ||
      user.password_hash === SYNC_RESTORED_UNCLAIMED_HASH ||
      !verifyPassword(password, user.password_hash)
    ) {
      const attempt = recordFailedLogin(emailLower);
      if (attempt.locked) {
        res.status(429).json({
          error: 'Art arda 5 başarısız deneme yapıldı. Güvenliğiniz için giriş 5 dakika süreyle kilitlendi.',
          retryAfterSeconds: attempt.retryAfterSeconds,
          remainingAttempts: 0,
        });
        return;
      }
      res.status(401).json({
        error:
          attempt.remainingAttempts <= 2
            ? `E-posta adresi veya şifre hatalı. Kalan deneme hakkı: ${attempt.remainingAttempts}.`
            : 'E-posta adresi veya şifre hatalı.',
        remainingAttempts: attempt.remainingAttempts,
      });
      return;
    }

    clearFailedLogin(emailLower);

    if (user.two_factor_enabled === 1 && user.two_factor_secret) {
      res.json({
        requiresTwoFactor: true,
        challengeToken: createTwoFactorChallengeToken(user.id),
      });
      return;
    }

    const accountReactivated = user.is_disabled === 1;
    if (accountReactivated) {
      db.prepare(`UPDATE users SET is_disabled = 0, disabled_at = NULL WHERE id = ?`).run(user.id);
    }

    if (user.email_verified === 1) {
      claimRestoredDormantAccounts(db, user.id, emailLower);
    }

    const ttlDays = rememberMe === false ? 1 : 14;
    ensureFounderAccountIntegrity(db, user.id, emailLower);
    recordDailyStreak(db, user.id, hub);
    recordQuestProgress(db, user.id, 'login', 1, hub);
    const sessionToken = createSession(db, user.id, req.headers['user-agent'] || '', ttlDays);
    setSessionCookie(res, sessionToken, req, ttlDays);

    const profile = getProfileByUserId(db, user.id, hub.isUserOnline, true);
    const settings = getUserSettings(db, user.id);

    res.json({ token: sessionToken, profile, settings, accountReactivated });
  });

  router.post('/auth/login/2fa', rateLimit('auth-login-2fa', 15, 60_000), (req, res) => {
    const challengeToken = String(req.body?.challengeToken || '').trim();
    const code = String(req.body?.code || '').trim();
    const rememberMe = req.body?.rememberMe !== false;
    const userId = verifyTwoFactorChallengeToken(challengeToken);
    if (!userId) {
      res.status(401).json({ error: 'İki adımlı doğrulama oturumunun süresi dolmuş. Lütfen tekrar giriş yapın.' });
      return;
    }

    const user = db
      .prepare(
        `SELECT email, two_factor_enabled, two_factor_secret, two_factor_backup_codes_json, two_factor_backup_codes_encrypted, COALESCE(is_disabled, 0) as is_disabled
         FROM users WHERE id = ?`
      )
      .get(userId) as
      | {
          email: string;
          two_factor_enabled: number;
          two_factor_secret: string | null;
          two_factor_backup_codes_json: string | null;
          two_factor_backup_codes_encrypted: string | null;
          is_disabled: number;
        }
      | undefined;

    if (!user || user.two_factor_enabled !== 1 || !user.two_factor_secret) {
      res.status(400).json({ error: 'Bu hesap için iki adımlı doğrulama etkin değil.' });
      return;
    }

    let verified = verifyTotpCode(user.two_factor_secret, code);
    if (!verified && user.two_factor_backup_codes_json) {
      try {
        const storedHashes = JSON.parse(user.two_factor_backup_codes_json) as string[];
        const candHash = hashBackupCode(code);
        const matchIdx = storedHashes.findIndex((h) => h === candHash);
        if (matchIdx !== -1) {
          verified = true;
          storedHashes.splice(matchIdx, 1);
          let nextEncrypted = user.two_factor_backup_codes_encrypted;
          if (nextEncrypted) {
            const decrypted = decryptBackupCodes(nextEncrypted);
            if (decrypted) {
              const remainingHashSet = new Set(storedHashes);
              const filtered = decrypted.filter((c) => remainingHashSet.has(hashBackupCode(c)));
              nextEncrypted = encryptBackupCodes(filtered);
            }
          }
          db.prepare(
            `UPDATE users SET two_factor_backup_codes_json = ?, two_factor_backup_codes_encrypted = ? WHERE id = ?`
          ).run(JSON.stringify(storedHashes), nextEncrypted, userId);
        }
      } catch {
        verified = false;
      }
    }

    if (!verified) {
      res.status(401).json({ error: 'Doğrulama kodu veya yedek kurtarma kodu hatalı.' });
      return;
    }

    const accountReactivated = user.is_disabled === 1;
    if (accountReactivated) {
      db.prepare(`UPDATE users SET is_disabled = 0, disabled_at = NULL WHERE id = ?`).run(userId);
    }

    clearFailedLogin(user.email);
    const ttlDays = rememberMe ? 14 : 1;
    claimRestoredDormantAccounts(db, userId, user.email.toLowerCase());
    ensureFounderAccountIntegrity(db, userId, user.email);
    recordDailyStreak(db, userId, hub);
    recordQuestProgress(db, userId, 'login', 1, hub);
    const sessionToken = createSession(db, userId, req.headers['user-agent'] || '', ttlDays);
    setSessionCookie(res, sessionToken, req, ttlDays);

    const profile = getProfileByUserId(db, userId, hub.isUserOnline, true);
    const settings = getUserSettings(db, userId);
    res.json({ token: sessionToken, profile, settings, accountReactivated });
  });

  router.post('/auth/logout', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.sessionToken) {
      db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).run(hashToken(req.sessionToken));
    }
    clearSessionCookie(res, req);
    res.json({ ok: true });
  });

  router.get('/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.userId!;
    const userRow = db
      .prepare(`SELECT email, verification_token, email_verified, pending_email FROM users WHERE id = ?`)
      .get(userId) as
      | { email: string; verification_token: string | null; email_verified: number; pending_email: string | null }
      | undefined;
    if (userRow?.email) {
      ensureFounderAccountIntegrity(db, userId, userRow.email);
      if (userRow.email_verified === 1) {
        claimRestoredDormantAccounts(db, userId, userRow.email);
      }
    }
    recordDailyStreak(db, userId, hub);
    recordQuestProgress(db, userId, 'login', 1, hub);
    const profile = getProfileByUserId(db, userId, hub.isUserOnline, true);
    if (!profile) {
      res.status(404).json({ error: 'Kullanıcı profili bulunamadı.' });
      return;
    }
    const settings = getUserSettings(db, userId);

    res.json({
      profile,
      settings,
      pendingVerificationToken: userRow?.email_verified === 0 ? userRow.verification_token : null,
      pendingEmailChange: userRow?.pending_email || null,
    });
  });

  router.post('/auth/verify-email', rateLimit('verify-email', 10, 60_000), (req, res) => {
    const token = String(req.body?.token || '').trim();
    if (!token) {
      res.status(400).json({ error: 'Doğrulama kodu gerekli.' });
      return;
    }
    const user = db
      .prepare(`SELECT id, email FROM users WHERE verification_token = ?`)
      .get(token) as { id: string; email: string } | undefined;
    if (!user) {
      res.status(400).json({ error: 'Doğrulama kodu geçersiz veya süresi dolmuş.' });
      return;
    }
    const tx = db.transaction(() => {
      db.prepare(`UPDATE users SET email_verified = 1, verification_token = NULL, sync_email_hash = ? WHERE id = ?`).run(
        hashEmailForSync(user.email),
        user.id
      );
      grantBadge(db, user.id, 'verified_account');
      claimRestoredDormantAccounts(db, user.id, user.email);
    });
    tx();
    res.json({ ok: true });
  });

  router.post('/auth/resend-verification', requireAuth, rateLimit('resend-verify', 5, 60_000), (req: AuthenticatedRequest, res) => {
    const token = generateOpaqueToken(16);
    db.prepare(`UPDATE users SET verification_token = ? WHERE id = ? AND email_verified = 0`).run(
      token,
      req.userId!
    );
    res.json({ verificationToken: token, smtpConfigured: false });
  });

  router.get('/auth/sessions', requireAuth, (req: AuthenticatedRequest, res) => {
    const currentHash = req.sessionToken ? hashToken(req.sessionToken) : '';
    const rows = db
      .prepare(
        `SELECT id, token_hash, user_agent, created_at, expires_at
         FROM sessions
         WHERE user_id = ?
         ORDER BY created_at DESC`
      )
      .all(req.userId!) as Array<{
      id: string;
      token_hash: string;
      user_agent: string;
      created_at: string;
      expires_at: string;
    }>;

    const now = Date.now();
    const sessions = rows
      .filter((r) => parseUtcMs(r.expires_at) > now)
      .map((r) => ({
        id: r.id,
        userAgent: r.user_agent || 'Bilinmeyen Cihaz',
        createdAt: r.created_at,
        expiresAt: r.expires_at,
        isCurrent: r.token_hash === currentHash,
      }));

    res.json({ sessions });
  });

  router.delete('/auth/sessions/:sessionId', requireAuth, (req: AuthenticatedRequest, res) => {
    const sessionId = String(req.params.sessionId);
    const row = db
      .prepare(`SELECT id, token_hash FROM sessions WHERE id = ? AND user_id = ?`)
      .get(sessionId, req.userId!) as { id: string; token_hash: string } | undefined;
    if (!row) {
      res.status(404).json({ error: 'Oturum bulunamadı.' });
      return;
    }
    const currentHash = req.sessionToken ? hashToken(req.sessionToken) : '';
    if (row.token_hash === currentHash) {
      res.status(400).json({ error: 'Aktif mevcut oturumunuzu bu alandan sonlandıramazsınız; çıkış yapmayı kullanın.' });
      return;
    }
    db.prepare(`DELETE FROM sessions WHERE id = ? AND user_id = ?`).run(sessionId, req.userId!);
    res.json({ ok: true });
  });

  router.delete('/auth/sessions', requireAuth, (req: AuthenticatedRequest, res) => {
    const currentHash = req.sessionToken ? hashToken(req.sessionToken) : '';
    const result = db
      .prepare(`DELETE FROM sessions WHERE user_id = ? AND token_hash != ?`)
      .run(req.userId!, currentHash);
    res.json({ ok: true, revokedCount: result.changes });
  });

  router.post('/auth/change-password', requireAuth, rateLimit('change-pass', 8, 60_000), (req: AuthenticatedRequest, res) => {
    const currentPassword = String(req.body?.currentPassword || '');
    const newPassword = String(req.body?.newPassword || '');
    const revokeOthers = Boolean(req.body?.revokeOthers);

    if (newPassword.length < 8 || newPassword.length > 128) {
      res.status(400).json({ error: 'Yeni şifreniz en az 8, en fazla 128 karakter olmalıdır.' });
      return;
    }
    if (isCommonWeakPassword(newPassword)) {
      res.status(400).json({ error: 'Bu şifre çok yaygın veya tahmin edilmesi kolay. Daha güçlü bir şifre seçin.' });
      return;
    }

    const user = db.prepare(`SELECT password_hash FROM users WHERE id = ?`).get(req.userId!) as
      | { password_hash: string }
      | undefined;
    if (!user) {
      res.status(404).json({ error: 'Kullanıcı bulunamadı.' });
      return;
    }

    if (user.password_hash !== GOOGLE_OAUTH_SENTINEL) {
      if (!currentPassword || !verifyPassword(currentPassword, user.password_hash)) {
        res.status(403).json({ error: 'Parola eşleşmiyor.' });
        return;
      }
    }

    const newHash = hashPassword(newPassword);
    db.prepare(`UPDATE users SET password_hash = ? WHERE id = ?`).run(newHash, req.userId!);

    if (revokeOthers && req.sessionToken) {
      const currentHash = hashToken(req.sessionToken);
      db.prepare(`DELETE FROM sessions WHERE user_id = ? AND token_hash != ?`).run(req.userId!, currentHash);
    }

    const profile = getProfileByUserId(db, req.userId!, hub.isUserOnline, true);
    res.json({ ok: true, profile });
  });

  // --- TWO-FACTOR AUTHENTICATION (2FA TOTP) ---
  router.post('/auth/2fa/setup', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.userId!;
    const user = db
      .prepare(`SELECT email, two_factor_enabled FROM users WHERE id = ?`)
      .get(userId) as { email: string; two_factor_enabled: number } | undefined;
    if (!user) {
      res.status(404).json({ error: 'Kullanıcı bulunamadı.' });
      return;
    }
    if (user.two_factor_enabled === 1) {
      res.status(409).json({ error: 'İki adımlı doğrulama zaten etkin.' });
      return;
    }
    const secret = generateBase32Secret(20);
    db.prepare(`UPDATE users SET two_factor_secret = ? WHERE id = ?`).run(secret, userId);
    const otpAuthUri = buildOtpAuthUri(user.email, secret);
    res.json({ secret, otpAuthUri, otpauthUri: otpAuthUri });
  });

  router.post('/auth/2fa/enable', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.userId!;
    const code = String(req.body?.code || '').trim();
    const user = db
      .prepare(`SELECT two_factor_secret FROM users WHERE id = ?`)
      .get(userId) as { two_factor_secret: string | null } | undefined;

    if (!user?.two_factor_secret) {
      res.status(400).json({ error: 'Önce 2FA kurulumunu başlatın.' });
      return;
    }
    if (!verifyTotpCode(user.two_factor_secret, code)) {
      res.status(400).json({ error: 'Girilen 6 haneli doğrulama kodu geçersiz.' });
      return;
    }

    const backupCodes = generateBackupCodes(8);
    const hashedCodes = backupCodes.map((c) => hashBackupCode(c));
    const encryptedCodes = encryptBackupCodes(backupCodes);
    db.prepare(
      `UPDATE users SET two_factor_enabled = 1, two_factor_backup_codes_json = ?, two_factor_backup_codes_encrypted = ? WHERE id = ?`
    ).run(JSON.stringify(hashedCodes), encryptedCodes, userId);

    const profile = getProfileByUserId(db, userId, hub.isUserOnline, true);
    res.json({ ok: true, backupCodes, profile });
  });

  router.post('/auth/2fa/disable', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.userId!;
    const password = String(req.body?.password || '');
    const code = String(req.body?.code || '').trim();
    const user = db
      .prepare(`SELECT password_hash, two_factor_secret FROM users WHERE id = ?`)
      .get(userId) as { password_hash: string; two_factor_secret: string | null } | undefined;

    if (!user) {
      res.status(404).json({ error: 'Kullanıcı bulunamadı.' });
      return;
    }

    if (user.password_hash === GOOGLE_OAUTH_SENTINEL) {
      if (!user.two_factor_secret || !verifyTotpCode(user.two_factor_secret, code || password)) {
        res.status(403).json({ error: '2FA korumasını kapatmak için geçerli doğrulama kodunu girin.' });
        return;
      }
    } else if (!verifyPassword(password, user.password_hash)) {
      res.status(403).json({ error: '2FA korumasını kapatmak için mevcut şifrenizi doğrulayın.' });
      return;
    }

    db.prepare(
      `UPDATE users SET two_factor_enabled = 0, two_factor_secret = NULL, two_factor_backup_codes_json = NULL, two_factor_backup_codes_encrypted = NULL WHERE id = ?`
    ).run(userId);
    const profile = getProfileByUserId(db, userId, hub.isUserOnline, true);
    res.json({ ok: true, profile });
  });

  router.get('/auth/2fa/backup-codes/status', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = db
      .prepare(`SELECT two_factor_enabled, two_factor_backup_codes_json FROM users WHERE id = ?`)
      .get(req.userId!) as { two_factor_enabled: number; two_factor_backup_codes_json: string | null } | undefined;
    if (!user) {
      res.status(404).json({ error: 'Kullanıcı bulunamadı.' });
      return;
    }
    let remaining = 0;
    if (user.two_factor_enabled === 1 && user.two_factor_backup_codes_json) {
      try {
        const parsed = JSON.parse(user.two_factor_backup_codes_json);
        if (Array.isArray(parsed)) remaining = parsed.length;
      } catch {
        remaining = 0;
      }
    }
    res.json({ enabled: user.two_factor_enabled === 1, remaining });
  });

  router.post(
    '/auth/2fa/backup-codes/view',
    requireAuth,
    rateLimit('2fa-view-codes', 10, 60_000),
    (req: AuthenticatedRequest, res) => {
      const userId = req.userId!;
      const password = String(req.body?.password || '');
      const code = String(req.body?.code || '').trim();
      const user = db
        .prepare(
          `SELECT password_hash, two_factor_enabled, two_factor_secret, two_factor_backup_codes_json, two_factor_backup_codes_encrypted
           FROM users WHERE id = ?`
        )
        .get(userId) as
        | {
            password_hash: string;
            two_factor_enabled: number;
            two_factor_secret: string | null;
            two_factor_backup_codes_json: string | null;
            two_factor_backup_codes_encrypted: string | null;
          }
        | undefined;

      if (!user) {
        res.status(404).json({ error: 'Kullanıcı bulunamadı.' });
        return;
      }
      if (user.two_factor_enabled !== 1) {
        res.status(400).json({ error: 'Yedek kodları görüntülemek için önce iki adımlı doğrulamayı etkinleştirin.' });
        return;
      }

      if (user.password_hash !== GOOGLE_OAUTH_SENTINEL) {
        if (!password) {
          res.status(400).json({ error: 'Yedek kodları görüntülemek için hesap şifrenizi girin.' });
          return;
        }
        if (!verifyPassword(password, user.password_hash)) {
          res.status(403).json({ error: 'Hesap şifreniz hatalı.' });
          return;
        }
      } else if (user.two_factor_secret && (!code || !verifyTotpCode(user.two_factor_secret, code))) {
        res.status(403).json({ error: 'Doğrulayıcı uygulamadaki 6 haneli kodu girin.' });
        return;
      }

      let storedHashes: string[] = [];
      if (user.two_factor_backup_codes_json) {
        try {
          const parsed = JSON.parse(user.two_factor_backup_codes_json);
          if (Array.isArray(parsed)) storedHashes = parsed.filter((h): h is string => typeof h === 'string');
        } catch {
          storedHashes = [];
        }
      }
      const hashSet = new Set(storedHashes);

      let backupCodes: string[] = [];
      let legacyUnrecoverable = false;
      if (user.two_factor_backup_codes_encrypted) {
        const decrypted = decryptBackupCodes(user.two_factor_backup_codes_encrypted);
        if (decrypted) {
          backupCodes = decrypted.filter((c) => hashSet.has(hashBackupCode(c)));
        } else {
          legacyUnrecoverable = storedHashes.length > 0;
        }
      } else if (storedHashes.length > 0) {
        legacyUnrecoverable = true;
      }

      res.json({
        ok: true,
        backupCodes,
        remaining: storedHashes.length,
        legacyUnrecoverable,
      });
    }
  );

  router.post(
    '/auth/2fa/backup-codes/regenerate',
    requireAuth,
    rateLimit('2fa-regen-codes', 5, 60_000),
    (req: AuthenticatedRequest, res) => {
      const userId = req.userId!;
      const password = String(req.body?.password || '');
      const code = String(req.body?.code || '').trim();
      const user = db
        .prepare(`SELECT password_hash, two_factor_enabled, two_factor_secret FROM users WHERE id = ?`)
        .get(userId) as
        | { password_hash: string; two_factor_enabled: number; two_factor_secret: string | null }
        | undefined;

      if (!user) {
        res.status(404).json({ error: 'Kullanıcı bulunamadı.' });
        return;
      }
      if (user.two_factor_enabled !== 1 || !user.two_factor_secret) {
        res.status(400).json({ error: 'Yedek kod oluşturmak için önce iki adımlı doğrulamayı etkinleştirin.' });
        return;
      }
      if (user.password_hash !== GOOGLE_OAUTH_SENTINEL) {
        if (!password || !verifyPassword(password, user.password_hash)) {
          res.status(403).json({ error: 'Mevcut şifreniz hatalı.' });
          return;
        }
      }
      if (!code || !verifyTotpCode(user.two_factor_secret, code)) {
        res.status(400).json({ error: 'Doğrulayıcı uygulamadaki 6 haneli kod geçersiz.' });
        return;
      }

      const backupCodes = generateBackupCodes(8);
      const hashedCodes = backupCodes.map((c) => hashBackupCode(c));
      const encryptedCodes = encryptBackupCodes(backupCodes);
      db.prepare(`UPDATE users SET two_factor_backup_codes_json = ?, two_factor_backup_codes_encrypted = ? WHERE id = ?`).run(
        JSON.stringify(hashedCodes),
        encryptedCodes,
        userId
      );

      res.json({ ok: true, backupCodes, remaining: backupCodes.length });
    }
  );

  // --- EMAIL CHANGE ---
  router.post(
    '/auth/change-email/verify-current/request',
    requireAuth,
    rateLimit('verify-current-email', 5, 60_000),
    async (req: AuthenticatedRequest, res) => {
      const userId = req.userId!;
      const user = db
        .prepare(
          `SELECT u.email, p.display_name
           FROM users u
           LEFT JOIN profiles p ON p.user_id = u.id
           WHERE u.id = ?`
        )
        .get(userId) as { email: string; display_name: string | null } | undefined;

      if (!user?.email) {
        res.status(404).json({ error: 'Kayıtlı e-posta adresi bulunamadı.' });
        return;
      }

      const code = crypto.randomBytes(3).toString('hex').toUpperCase();
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
      db.prepare(
        `UPDATE users
         SET email_verify_gate_code = ?, email_verify_gate_expires_at = ?, email_verify_gate_verified_until = NULL
         WHERE id = ?`
      ).run(code, expiresAt, userId);

      const smtpActive = isSmtpConfigured();
      let emailDispatched = false;
      if (smtpActive) {
        const mailResult = await sendCurrentEmailVerificationCode({
          to: user.email,
          displayName: user.display_name || 'ORBIT Kullanıcısı',
          code,
        });
        emailDispatched = mailResult.sent;
      }

      res.json({
        ok: true,
        email: user.email,
        expiresAt,
        expiresInSeconds: 900,
        verificationCode: emailDispatched ? null : code,
        smtpConfigured: emailDispatched,
      });
    }
  );

  router.post(
    '/auth/change-email/verify-current/confirm',
    requireAuth,
    rateLimit('verify-current-email-confirm', 10, 60_000),
    (req: AuthenticatedRequest, res) => {
      const userId = req.userId!;
      const code = String(req.body?.code || '').trim().toUpperCase();
      if (!code) {
        res.status(400).json({ error: 'Doğrulama kodu boş bırakılamaz.' });
        return;
      }

      const row = db
        .prepare(`SELECT email_verify_gate_code, email_verify_gate_expires_at FROM users WHERE id = ?`)
        .get(userId) as
        | { email_verify_gate_code: string | null; email_verify_gate_expires_at: string | null }
        | undefined;

      if (!row?.email_verify_gate_code || row.email_verify_gate_code !== code) {
        res.status(400).json({ error: 'Doğrulama kodu hatalı.' });
        return;
      }
      if (!row.email_verify_gate_expires_at || new Date(row.email_verify_gate_expires_at).getTime() < Date.now()) {
        res.status(400).json({ error: 'Doğrulama kodunun süresi dolmuş. Lütfen yeni kod isteyin.' });
        return;
      }

      const verifiedUntil = new Date(Date.now() + 15 * 60 * 1000).toISOString();
      db.prepare(
        `UPDATE users
         SET email_verify_gate_code = NULL, email_verify_gate_expires_at = NULL, email_verify_gate_verified_until = ?, email_verified = 1
         WHERE id = ?`
      ).run(verifiedUntil, userId);

      res.json({ ok: true, verifiedUntil });
    }
  );

  router.post('/auth/change-email/request', requireAuth, rateLimit('change-email', 5, 60_000), async (req: AuthenticatedRequest, res) => {
    const userId = req.userId!;
    const password = String(req.body?.password || '');
    const newEmailRaw = String(req.body?.newEmail || '').trim().toLowerCase();

    const parsedEmail = z.string().email().max(180).safeParse(newEmailRaw);
    if (!parsedEmail.success) {
      res.status(400).json({ error: 'Geçerli bir yeni e-posta adresi girin.' });
      return;
    }

    const user = db
      .prepare(
        `SELECT u.email, u.password_hash, u.email_verify_gate_verified_until, p.display_name
         FROM users u
         LEFT JOIN profiles p ON p.user_id = u.id
         WHERE u.id = ?`
      )
      .get(userId) as
      | {
          email: string;
          password_hash: string;
          email_verify_gate_verified_until: string | null;
          display_name: string | null;
        }
      | undefined;
    if (!user) {
      res.status(404).json({ error: 'Kullanıcı bulunamadı.' });
      return;
    }

    const gateVerified = Boolean(
      user.email_verify_gate_verified_until &&
        new Date(user.email_verify_gate_verified_until).getTime() > Date.now()
    );

    if (!gateVerified) {
      if (user.password_hash === GOOGLE_OAUTH_SENTINEL) {
        res.status(400).json({ error: 'Devam etmek için önce mevcut e-posta adresinizi doğrulayın.' });
        return;
      }
      if (!verifyPassword(password, user.password_hash)) {
        res.status(403).json({ error: 'Mevcut şifreniz hatalı.' });
        return;
      }
    }

    if (user.email.toLowerCase() === newEmailRaw) {
      res.status(400).json({ error: 'Yeni e-posta adresi mevcut adresinizle aynı olamaz.' });
      return;
    }

    const conflict = db.prepare(`SELECT 1 FROM users WHERE lower(email) = ? AND id != ?`).get(newEmailRaw, userId);
    if (conflict) {
      res.status(409).json({ error: 'Bu e-posta adresi başka bir hesap tarafından kullanılıyor.' });
      return;
    }

    const code = crypto.randomBytes(3).toString('hex').toUpperCase();
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    db.prepare(
      `UPDATE users SET pending_email = ?, email_change_code = ?, email_change_expires_at = ? WHERE id = ?`
    ).run(newEmailRaw, code, expiresAt, userId);

    const smtpActive = isSmtpConfigured();
    let emailDispatched = false;
    if (smtpActive) {
      const mailResult = await sendEmailChangeVerification({
        to: newEmailRaw,
        displayName: user.display_name || 'ORBIT Kullanıcısı',
        code,
      });
      emailDispatched = mailResult.sent;
    }

    res.json({
      ok: true,
      pendingEmail: newEmailRaw,
      expiresAt,
      expiresInSeconds: 900,
      verificationCode: emailDispatched ? null : code,
      smtpConfigured: emailDispatched,
    });
  });

  router.post('/auth/change-email/confirm', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.userId!;
    const code = String(req.body?.code || '').trim().toUpperCase();
    const row = db
      .prepare(`SELECT pending_email, email_change_code, email_change_expires_at FROM users WHERE id = ?`)
      .get(userId) as
      | { pending_email: string | null; email_change_code: string | null; email_change_expires_at: string | null }
      | undefined;

    if (!row?.pending_email || !row.email_change_code || row.email_change_code !== code) {
      res.status(400).json({ error: 'Doğrulama kodu geçersiz.' });
      return;
    }
    if (!row.email_change_expires_at || new Date(row.email_change_expires_at).getTime() < Date.now()) {
      res.status(400).json({ error: 'Doğrulama kodunun süresi dolmuş. Lütfen yeni kod talep edin.' });
      return;
    }

    db.prepare(
      `UPDATE users
       SET email = ?, email_verified = 1, pending_email = NULL, email_change_code = NULL, email_change_expires_at = NULL,
           email_verify_gate_code = NULL, email_verify_gate_expires_at = NULL, email_verify_gate_verified_until = NULL
       WHERE id = ?`
    ).run(row.pending_email, userId);

    const profile = getProfileByUserId(db, userId, hub.isUserOnline, true);
    res.json({ ok: true, email: row.pending_email, profile });
  });

  router.post('/auth/forgot-password', rateLimit('auth-reset', 5, 60_000), async (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email || !z.string().email().safeParse(email).success) {
      res.status(400).json({ error: 'Geçerli bir e-posta adresi girin.' });
      return;
    }

    const user = db
      .prepare(
        `SELECT u.id, u.email, p.display_name
         FROM users u
         LEFT JOIN profiles p ON p.user_id = u.id
         WHERE lower(u.email) = ?`
      )
      .get(email) as { id: string; email: string; display_name: string | null } | undefined;

    const smtpActive = isSmtpConfigured();
    let resetToken: string | null = null;
    let resetLink: string | null = null;
    let emailSent = false;

    if (user) {
      resetToken = generateOpaqueToken(16);
      const expiresAt = new Date(Date.now() + 3600 * 1000).toISOString();
      db.prepare(`UPDATE users SET reset_token = ?, reset_expires_at = ? WHERE id = ?`).run(
        resetToken,
        expiresAt,
        user.id
      );

      const baseUrl = getAppBaseUrl(req);
      resetLink = `${baseUrl}/reset-password?token=${encodeURIComponent(resetToken)}`;

      if (smtpActive) {
        const mailRes = await sendPasswordResetEmail({
          to: user.email,
          displayName: user.display_name || 'ORBIT Kullanıcısı',
          resetUrl: resetLink,
          resetCode: resetToken,
        });
        if (!mailRes.sent) {
          res.status(502).json({
            error: mailRes.error
              ? `Şifre sıfırlama e-postası gönderilemedi: ${mailRes.error}`
              : 'Şifre sıfırlama e-postası gönderilemedi. SMTP ayarlarını kontrol edin.',
          });
          return;
        }
        emailSent = true;
      }
    }

    res.json({
      ok: true,
      message: smtpActive
        ? 'Bu e-posta adresine kayıtlı bir hesap varsa şifre sıfırlama bağlantısı gönderildi.'
        : user
        ? 'SMTP ayarlanmadığı için şifre sıfırlama bağlantısı oluşturuldu.'
        : 'Hesap mevcutsa şifre sıfırlama bağlantısı oluşturuldu.',
      emailSent,
      smtpConfigured: smtpActive,
      resetToken: smtpActive ? null : resetToken,
      resetLink: smtpActive ? null : resetLink,
    });
  });

  router.get('/auth/reset-password/validate', (req, res) => {
    const token = String(req.query.token || '').trim();
    if (!token) {
      res.status(400).json({ valid: false, error: 'Sıfırlama bağlantısı eksik.' });
      return;
    }
    const row = db
      .prepare(`SELECT email, reset_expires_at FROM users WHERE reset_token = ?`)
      .get(token) as { email: string; reset_expires_at: string | null } | undefined;

    if (!row || !row.reset_expires_at || new Date(row.reset_expires_at).getTime() < Date.now()) {
      res.status(400).json({ valid: false, error: 'Şifre sıfırlama bağlantısı geçersiz veya süresi dolmuş.' });
      return;
    }

    const parts = row.email.split('@');
    const local = parts[0] || '';
    const maskedLocal = local.length <= 2 ? `${local[0] || '*'}*` : `${local.slice(0, 2)}***${local.slice(-1)}`;
    res.json({
      valid: true,
      emailHint: `${maskedLocal}@${parts[1] || ''}`,
      expiresAt: row.reset_expires_at,
    });
  });

  router.post('/auth/reset-password', (req, res) => {
    const token = String(req.body?.token || req.body?.code || '').trim();
    const newPassword = String(req.body?.newPassword || '');
    if (!token || newPassword.length < 8) {
      res.status(400).json({ error: 'Geçerli kod ve en az 8 karakterlik yeni şifre girin.' });
      return;
    }
    const user = db
      .prepare(`SELECT id, reset_expires_at FROM users WHERE reset_token = ?`)
      .get(token) as { id: string; reset_expires_at: string | null } | undefined;

    if (!user || !user.reset_expires_at || new Date(user.reset_expires_at).getTime() < Date.now()) {
      res.status(400).json({ error: 'Şifre sıfırlama bağlantısı/kodu geçersiz veya süresi dolmuş.' });
      return;
    }
    const passwordHash = hashPassword(newPassword);
    db.prepare(
      `UPDATE users SET password_hash = ?, reset_token = NULL, reset_expires_at = NULL WHERE id = ?`
    ).run(passwordHash, user.id);
    db.prepare(`DELETE FROM sessions WHERE user_id = ?`).run(user.id);
    res.json({ ok: true });
  });

  router.post('/badges/assign', requireAuth, (req: AuthenticatedRequest, res) => {
    const actor = getProfileByUserId(db, req.userId!, hub.isUserOnline, true);
    if (!actor?.isFounder) {
      res.status(403).json({ error: 'Yalnızca ORBIT kurucusu kullanıcılara resmi rozet tanımlayabilir.' });
      return;
    }
    const targetUserId = String(req.body?.userId || '').trim();
    const badgeKey = String(req.body?.badgeKey || '').trim();
    if (!targetUserId || !badgeKey || !isKnownBadgeKey(db, badgeKey)) {
      res.status(400).json({ error: 'Geçersiz kullanıcı veya rozet anahtarı.' });
      return;
    }
    const targetExists = db.prepare(`SELECT 1 FROM users WHERE id = ?`).get(targetUserId);
    if (!targetExists) {
      res.status(404).json({ error: 'Hedef kullanıcı bulunamadı.' });
      return;
    }
    grantBadge(db, targetUserId, badgeKey);
    hub.broadcastPresence(targetUserId);
    const updated = getProfileByUserId(db, targetUserId, hub.isUserOnline, targetUserId === req.userId);
    res.json({ profile: updated, stats: getBadgeStats(db) });
  });

  router.delete('/badges/assign', requireAuth, (req: AuthenticatedRequest, res) => {
    const actor = getProfileByUserId(db, req.userId!, hub.isUserOnline, true);
    if (!actor?.isFounder) {
      res.status(403).json({ error: 'Yalnızca ORBIT kurucusu rozet kaldırabilir.' });
      return;
    }
    const targetUserId = String(req.body?.userId || '').trim();
    const badgeKey = String(req.body?.badgeKey || '').trim();
    if (!targetUserId || !badgeKey || !isKnownBadgeKey(db, badgeKey)) {
      res.status(400).json({ error: 'Geçersiz kullanıcı veya rozet anahtarı.' });
      return;
    }
    if (badgeKey === 'platform_founder' && targetUserId === req.userId) {
      res.status(400).json({ error: 'Kurucu rozeti kendinizden kaldırılamaz.' });
      return;
    }
    revokeBadge(db, targetUserId, badgeKey);
    hub.broadcastPresence(targetUserId);
    const updated = getProfileByUserId(db, targetUserId, hub.isUserOnline, targetUserId === req.userId);
    res.json({ profile: updated, stats: getBadgeStats(db) });
  });

  router.get('/users/search', requireAuth, (req: AuthenticatedRequest, res) => {
    const q = String(req.query.q || '').trim();
    if (!q) {
      res.json({ users: [] });
      return;
    }
    const cleanTag = q.startsWith('#') ? q.slice(1) : q;
    const rows = db
      .prepare(
        `SELECT user_id FROM profiles
         WHERE user_id != ?
           AND (username LIKE ? OR display_name LIKE ? OR (username || '#' || discriminator) LIKE ? OR discriminator = ?)
         LIMIT 20`
      )
      .all(req.userId!, `%${q}%`, `%${q}%`, `%${q}%`, cleanTag) as { user_id: string }[];

    const users = rows
      .map((r) => getProfileByUserId(db, r.user_id, hub.isUserOnline))
      .filter(Boolean);

    res.json({ users });
  });

  router.get('/users/:userId/profile', requireAuth, (req: AuthenticatedRequest, res) => {
    const targetId = String(req.params.userId);
    const profile = getProfileByUserId(db, targetId, hub.isUserOnline, targetId === req.userId);
    if (!profile) {
      res.status(404).json({ error: 'Kullanıcı bulunamadı.' });
      return;
    }

    const isBlockedByMe = Boolean(
      db
        .prepare(`SELECT 1 FROM blocked_users WHERE blocker_id = ? AND blocked_id = ?`)
        .get(req.userId!, targetId)
    );
    const hasBlockedMe = Boolean(
      db
        .prepare(`SELECT 1 FROM blocked_users WHERE blocker_id = ? AND blocked_id = ?`)
        .get(targetId, req.userId!)
    );

    // Privacy-respecting profile visit log (only if neither party opted out, non-self, non-bot, non-blocked, 15m dedupe)
    if (targetId !== req.userId && !profile.isBot && !isBlockedByMe && !hasBlockedMe) {
      const targetSettings = getUserSettings(db, targetId);
      const viewerSettings = getUserSettings(db, req.userId!);
      if (targetSettings.profileVisitVisibility && viewerSettings.profileVisitVisibility) {
        const recent = db
          .prepare(
            `SELECT visited_at FROM profile_visits
             WHERE profile_user_id = ? AND visitor_user_id = ?
             ORDER BY visited_at DESC LIMIT 1`
          )
          .get(targetId, req.userId!) as { visited_at: string } | undefined;
        const recentMs = recent ? parseUtcMs(recent.visited_at) : 0;
        if (!recent || Date.now() - recentMs > 15 * 60_000) {
          db.prepare(
            `INSERT INTO profile_visits (id, profile_user_id, visitor_user_id) VALUES (?, ?, ?)`
          ).run(crypto.randomUUID(), targetId, req.userId!);
        }
      }
    }

    const mutualServers = db
      .prepare(
        `SELECT s.id, s.name, s.icon_url
         FROM servers s
         JOIN server_members m1 ON m1.server_id = s.id AND m1.user_id = ?
         JOIN server_members m2 ON m2.server_id = s.id AND m2.user_id = ?`
      )
      .all(req.userId!, targetId) as Array<{ id: string; name: string; icon_url: string | null }>;

    res.json({
      profile: {
        ...profile,
        isBlockedByMe,
        hasBlockedMe,
      },
      mutualServers: mutualServers.map((s) => ({
        id: s.id,
        name: s.name,
        iconUrl: s.icon_url,
      })),
    });
  });

  router.patch('/users/me/profile', requireAuth, (req: AuthenticatedRequest, res) => {
    const parsed = updateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Geçersiz profil verisi.' });
      return;
    }

    const userId = req.userId!;
    const data = parsed.data;

    const current = db.prepare(`SELECT * FROM profiles WHERE user_id = ?`).get(userId) as {
      username: string;
      display_name: string;
      bio: string;
      preferred_status: string;
      custom_status: string;
      banner_color: string;
      banner_preset: string | null;
      avatar_frame: string;
      profile_effect: string | null;
      display_name_style: string | null;
      nameplate_style: string | null;
      card_frame_style: string | null;
      featured_server_id: string | null;
      pronouns: string;
      website_url: string;
      activity_type: string;
      activity_text: string;
      featured_badge: string | null;
      xp: number;
      showcase_badges_json: string;
      showcase_achievements_json: string;
      profile_theme_color: string;
      unlocked_cosmetics_json: string;
      equipped_title?: string;
      equipped_chat_effect?: string;
      equipped_profile_bg?: string;
      equipped_animation?: string;
      equipped_server_theme?: string;
    };

    if (data.username !== undefined) {
      const uRules = evaluateUsernameRules(data.username, { allowExistingNormalized: current.username });
      if (!uRules.valid) {
        res.status(400).json({ error: uRules.error || 'Geçersiz kullanıcı adı.' });
        return;
      }
      const conflict = db
        .prepare(`SELECT 1 FROM profiles WHERE lower(username) = lower(?) AND user_id != ?`)
        .get(uRules.normalized, userId);
      if (conflict) {
        res.status(409).json({ error: 'Bu kullanıcı adı başka bir kullanıcı tarafından kullanılıyor.' });
        return;
      }
    }

    if (data.displayName !== undefined) {
      const dRules = evaluateDisplayNameRules(data.displayName);
      if (!dRules.valid) {
        res.status(400).json({ error: dRules.error || 'Geçersiz görünen ad.' });
        return;
      }
    }

    const nitroState = isUserNitroActive(db, userId);
    const userLevel = calculateLevelFromXp(current.xp || 0).level;
    let unlockedCosmetics: string[] = [];
    try {
      const p = JSON.parse(current.unlocked_cosmetics_json || '[]');
      if (Array.isArray(p)) unlockedCosmetics = p;
    } catch {
      unlockedCosmetics = [];
    }

    const ownsMarketCosmetic = (slotAliases: string[], value: string): boolean => {
      if (unlockedCosmetics.some((k) => slotAliases.some((s) => k === `${s}:${value}`))) return true;
      try {
        const ph = slotAliases.map(() => '?').join(', ');
        const row = db
          .prepare(
            `SELECT 1 FROM user_inventory ui
             JOIN market_products mp ON mp.id = ui.product_id
             WHERE ui.user_id = ? AND mp.equip_slot IN (${ph}) AND mp.equip_value = ?`
          )
          .get(userId, ...slotAliases, value);
        return Boolean(row);
      } catch {
        return false;
      }
    };

    if (data.avatarFrame) {
      const frameMeta = AVATAR_FRAMES.find((f) => f.key === data.avatarFrame);
      const ownedInMarket = ownsMarketCosmetic(['avatar_frame'], data.avatarFrame);
      if (!ownedInMarket) {
        if (frameMeta?.unlockType === 'nitro' && !nitroState.isNitro) {
          res.status(403).json({ error: 'Bu özel avatar çerçevesi Orbit Nova veya Market kilidi gerektirir.' });
          return;
        }
        if (frameMeta?.unlockType === 'level' && frameMeta.requiredLevel && userLevel < frameMeta.requiredLevel) {
          res.status(403).json({ error: `Bu çerçeve Seviye ${frameMeta.requiredLevel} ile açılır.` });
          return;
        }
        if (frameMeta?.unlockType === 'quest' && frameMeta.questCosmeticKey && !unlockedCosmetics.includes(frameMeta.questCosmeticKey)) {
          res.status(403).json({ error: frameMeta.unlockHint || 'Bu çerçeveyi önce Görev Merkezi veya Market üzerinden açmalısınız.' });
          return;
        }
      }
    }
    if (data.bannerPreset) {
      const presetMeta = BANNER_PRESETS.find((b) => b.key === data.bannerPreset);
      if (presetMeta?.nitroOnly && !nitroState.isNitro && !ownsMarketCosmetic(['banner_preset'], data.bannerPreset)) {
        res.status(403).json({ error: 'Bu hareketli banner teması Orbit Nova gerektirir.' });
        return;
      }
    }
    if (data.profileEffect && data.profileEffect !== 'none') {
      const effMeta = PROFILE_EFFECTS.find((e) => e.key === data.profileEffect);
      if (effMeta?.nitroOnly && !nitroState.isNitro && !ownsMarketCosmetic(['profile_effect'], data.profileEffect)) {
        res.status(403).json({ error: 'Özel profil efektleri Orbit Nova gerektirir.' });
        return;
      }
    }
    if (data.displayNameStyle && data.displayNameStyle !== 'default') {
      const dnMeta = DISPLAY_NAME_STYLES.find((d) => d.key === data.displayNameStyle);
      if (dnMeta?.nitroOnly && !nitroState.isNitro && !ownsMarketCosmetic(['display_name_style'], data.displayNameStyle)) {
        res.status(403).json({ error: 'Bu hareketli görünen ad stili Orbit Nova gerektirir.' });
        return;
      }
    }
    if (data.nameplateStyle && data.nameplateStyle !== 'none') {
      const npMeta = NAMEPLATE_STYLES.find((n) => n.key === data.nameplateStyle);
      if (npMeta?.nitroOnly && !nitroState.isNitro && !ownsMarketCosmetic(['nameplate', 'nameplate_style'], data.nameplateStyle)) {
        res.status(403).json({ error: 'Bu özel isim plakası Orbit Nova gerektirir.' });
        return;
      }
    }
    if (data.cardFrameStyle && data.cardFrameStyle !== 'none') {
      const cfMeta = CARD_FRAME_STYLES.find((c) => c.key === data.cardFrameStyle);
      if (cfMeta?.nitroOnly && !nitroState.isNitro && !ownsMarketCosmetic(['card_frame', 'card_frame_style'], data.cardFrameStyle)) {
        res.status(403).json({ error: 'Bu profil kartı çerçevesi Orbit Nova gerektirir.' });
        return;
      }
    }
    if (data.equippedTitle && data.equippedTitle !== 'none' && !ownsMarketCosmetic(['title'], data.equippedTitle)) {
      res.status(403).json({ error: 'Bu unvanı kullanmak için önce ORBIT Market üzerinden satın almalısınız.' });
      return;
    }
    if (data.equippedChatEffect && data.equippedChatEffect !== 'none' && !ownsMarketCosmetic(['chat_effect'], data.equippedChatEffect)) {
      res.status(403).json({ error: 'Bu sohbet efektini kullanmak için önce ORBIT Market üzerinden satın almalısınız.' });
      return;
    }
    if (data.equippedProfileBg && data.equippedProfileBg !== 'none' && !ownsMarketCosmetic(['profile_bg'], data.equippedProfileBg)) {
      res.status(403).json({ error: 'Bu profil arka planını kullanmak için önce ORBIT Market üzerinden satın almalısınız.' });
      return;
    }
    if (data.equippedAnimation && data.equippedAnimation !== 'none' && !ownsMarketCosmetic(['animation'], data.equippedAnimation)) {
      res.status(403).json({ error: 'Bu profil animasyonunu kullanmak için önce ORBIT Market üzerinden satın almalısınız.' });
      return;
    }
    if (
      data.equippedServerTheme &&
      data.equippedServerTheme !== 'cosmic' &&
      data.equippedServerTheme !== 'none' &&
      !ownsMarketCosmetic(['server_theme'], data.equippedServerTheme)
    ) {
      res.status(403).json({ error: 'Bu sunucu temasını kullanmak için önce ORBIT Market üzerinden satın almalısınız.' });
      return;
    }

    let nextFeaturedServerId = current.featured_server_id ?? null;
    if (data.featuredServerId !== undefined) {
      if (data.featuredServerId === null) {
        nextFeaturedServerId = null;
      } else {
        const isMember = db
          .prepare(`SELECT 1 FROM server_members WHERE server_id = ? AND user_id = ?`)
          .get(data.featuredServerId, userId);
        if (!isMember) {
          res.status(403).json({ error: 'Sunucu etiketi seçmek için bu sunucunun üyesi olmalısınız.' });
          return;
        }
        nextFeaturedServerId = data.featuredServerId;
      }
    }

    let nextFeatured = current.featured_badge;
    if (data.featuredBadge !== undefined) {
      if (data.featuredBadge === null) {
        nextFeatured = null;
      } else {
        const ownsBadge = db
          .prepare(`SELECT 1 FROM user_badges WHERE user_id = ? AND badge_key = ?`)
          .get(userId, data.featuredBadge);
        nextFeatured = ownsBadge ? data.featuredBadge : current.featured_badge;
      }
    }

    let nextShowcaseBadges = current.showcase_badges_json || '[]';
    if (data.showcaseBadges !== undefined) {
      const ownedRows = db
        .prepare(`SELECT badge_key FROM user_badges WHERE user_id = ?`)
        .all(userId) as Array<{ badge_key: string }>;
      const ownedSet = new Set(ownedRows.map((r) => r.badge_key));
      const filtered = Array.from(new Set(data.showcaseBadges.filter((k) => ownedSet.has(k)))).slice(0, 4);
      nextShowcaseBadges = JSON.stringify(filtered);
    }

    let nextShowcaseAchievements = current.showcase_achievements_json || '[]';
    if (data.showcaseAchievements !== undefined) {
      const unlockedAch = db
        .prepare(`SELECT achievement_key FROM user_achievements WHERE user_id = ? AND unlocked_at IS NOT NULL`)
        .all(userId) as Array<{ achievement_key: string }>;
      const achSet = new Set(unlockedAch.map((r) => r.achievement_key));
      const filtered = Array.from(new Set(data.showcaseAchievements.filter((k) => achSet.has(k)))).slice(0, 4);
      nextShowcaseAchievements = JSON.stringify(filtered);
    }

    db.prepare(
      `UPDATE profiles
       SET username = ?, display_name = ?, bio = ?, preferred_status = ?, custom_status = ?, banner_color = ?, banner_preset = ?,
           avatar_frame = ?, profile_effect = ?, display_name_style = ?, nameplate_style = ?, card_frame_style = ?, featured_server_id = ?,
           pronouns = ?, website_url = ?, activity_type = ?, activity_text = ?, featured_badge = ?,
           showcase_badges_json = ?, showcase_achievements_json = ?, profile_theme_color = ?,
           equipped_title = ?, equipped_chat_effect = ?, equipped_profile_bg = ?, equipped_animation = ?, equipped_server_theme = ?,
           client_updated_at_ms = ?, updated_at = datetime('now')
       WHERE user_id = ?`
    ).run(
      data.username ?? current.username,
      data.displayName ?? current.display_name,
      data.bio ?? current.bio,
      data.preferredStatus ?? current.preferred_status,
      data.customStatus ?? current.custom_status,
      data.bannerColor ?? current.banner_color ?? '#4F46E5',
      data.bannerPreset ?? (current.banner_preset as BannerPresetKey) ?? 'none',
      data.avatarFrame ?? current.avatar_frame ?? 'none',
      data.profileEffect ?? current.profile_effect ?? 'none',
      data.displayNameStyle ?? current.display_name_style ?? 'default',
      data.nameplateStyle ?? current.nameplate_style ?? 'none',
      data.cardFrameStyle ?? current.card_frame_style ?? 'none',
      nextFeaturedServerId,
      data.pronouns ?? current.pronouns ?? '',
      data.websiteUrl ?? current.website_url ?? '',
      data.activityType ?? current.activity_type ?? '',
      data.activityText ?? current.activity_text ?? '',
      nextFeatured,
      nextShowcaseBadges,
      nextShowcaseAchievements,
      data.profileThemeColor ?? current.profile_theme_color ?? '#7C3AED',
      data.equippedTitle !== undefined ? (data.equippedTitle || 'none') : current.equipped_title ?? 'none',
      data.equippedChatEffect !== undefined ? (data.equippedChatEffect || 'none') : current.equipped_chat_effect ?? 'none',
      data.equippedProfileBg !== undefined ? (data.equippedProfileBg || 'none') : current.equipped_profile_bg ?? 'none',
      data.equippedAnimation !== undefined ? (data.equippedAnimation || 'none') : current.equipped_animation ?? 'none',
      data.equippedServerTheme !== undefined ? (data.equippedServerTheme || 'cosmic') : current.equipped_server_theme ?? 'cosmic',
      Date.now(),
      userId
    );
    const nextBioVal = (data.bio ?? current.bio ?? '').trim();
    const nextDisplayVal = (data.displayName ?? current.display_name ?? '').trim();
    if (nextBioVal.length > 0 && nextDisplayVal.length >= 2) {
      upsertAchievementProgress(db, userId, 'first_step', 1, hub);
      recordQuestProgress(db, userId, 'profile_complete', 1, hub);
    }

    checkpointDb(db, 'TRUNCATE');

    hub.broadcastPresence(userId);
    const profile = getProfileByUserId(db, userId, hub.isUserOnline, true);
    res.json({ profile });
  });

  router.post(
    '/users/me/avatar',
    requireAuth,
    uploadMiddleware.single('avatar'),
    (req: AuthenticatedRequest, res) => {
      const file = req.file;
      if (!file || !file.mimetype.startsWith('image/')) {
        res.status(400).json({ error: 'Lütfen geçerli bir görsel dosyası seçin.' });
        return;
      }
      const sizeCheck = enforceUserUploadLimit(db, req.userId!, [file]);
      if (sizeCheck.ok === false) {
        res.status(413).json({
          error: `Profil fotoğrafı boyut sınırı (${sizeCheck.maxMb} MB) aşıldı. Orbit Nova ile 50 MB’a kadar yükleyebilirsiniz.`,
        });
        return;
      }
      const attachmentId = crypto.randomUUID();
      db.prepare(
        `INSERT INTO message_attachments (id, uploader_id, file_name, mime_type, size_bytes, storage_path)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(
        attachmentId,
        req.userId!,
        sanitizeFileName(file.originalname),
        file.mimetype.split(';')[0].trim().toLowerCase(),
        file.size,
        file.filename
      );

      const avatarUrl = `/api/files/${attachmentId}`;
      db.prepare(`UPDATE profiles SET avatar_url = ?, updated_at = datetime('now') WHERE user_id = ?`).run(
        avatarUrl,
        req.userId!
      );

      hub.broadcastPresence(req.userId!);
      const profile = getProfileByUserId(db, req.userId!, hub.isUserOnline, true);
      res.json({ profile, avatarUrl });
    }
  );

  router.delete('/users/me/avatar', requireAuth, (req: AuthenticatedRequest, res) => {
    db.prepare(`UPDATE profiles SET avatar_url = NULL, updated_at = datetime('now') WHERE user_id = ?`).run(req.userId!);
    hub.broadcastPresence(req.userId!);
    const profile = getProfileByUserId(db, req.userId!, hub.isUserOnline, true);
    res.json({ profile });
  });

  router.post(
    '/users/me/banner',
    requireAuth,
    uploadMiddleware.single('banner'),
    (req: AuthenticatedRequest, res) => {
      const file = req.file;
      if (!file || !file.mimetype.startsWith('image/')) {
        res.status(400).json({ error: 'Lütfen geçerli bir görsel dosyası seçin.' });
        return;
      }
      const sizeCheck = enforceUserUploadLimit(db, req.userId!, [file]);
      if (sizeCheck.ok === false) {
        res.status(413).json({
          error: `Banner boyut sınırı (${sizeCheck.maxMb} MB) aşıldı. Orbit Nova ile 50 MB’a kadar yükleyebilirsiniz.`,
        });
        return;
      }
      const attachmentId = crypto.randomUUID();
      db.prepare(
        `INSERT INTO message_attachments (id, uploader_id, file_name, mime_type, size_bytes, storage_path)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(
        attachmentId,
        req.userId!,
        sanitizeFileName(file.originalname),
        file.mimetype.split(';')[0].trim().toLowerCase(),
        file.size,
        file.filename
      );

      const bannerUrl = `/api/files/${attachmentId}`;
      db.prepare(`UPDATE profiles SET banner_url = ?, updated_at = datetime('now') WHERE user_id = ?`).run(
        bannerUrl,
        req.userId!
      );

      hub.broadcastPresence(req.userId!);
      const profile = getProfileByUserId(db, req.userId!, hub.isUserOnline, true);
      res.json({ profile, bannerUrl });
    }
  );

  router.delete('/users/me/banner', requireAuth, (req: AuthenticatedRequest, res) => {
    db.prepare(`UPDATE profiles SET banner_url = NULL, updated_at = datetime('now') WHERE user_id = ?`).run(req.userId!);
    hub.broadcastPresence(req.userId!);
    const profile = getProfileByUserId(db, req.userId!, hub.isUserOnline, true);
    res.json({ profile });
  });

  router.get('/users/me/export', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.userId!;
    const profile = getProfileByUserId(db, userId, hub.isUserOnline, true);
    const settings = getUserSettings(db, userId);
    const achievements = getUserAchievementsPayload(db, userId);
    const servers = db
      .prepare(
        `SELECT s.id, s.name, sm.joined_at
         FROM server_members sm
         JOIN servers s ON s.id = sm.server_id
         WHERE sm.user_id = ?`
      )
      .all(userId);
    const messageCount = (
      db.prepare(`SELECT COUNT(*) as cnt FROM messages WHERE author_id = ?`).get(userId) as { cnt: number }
    ).cnt;

    res.setHeader('Content-Disposition', 'attachment; filename="orbit-hesap-verileri.json"');
    res.json({
      exportedAt: new Date().toISOString(),
      profile,
      settings,
      achievements,
      servers,
      messageCount,
    });
  });

  router.patch('/users/me/settings', requireAuth, (req: AuthenticatedRequest, res) => {
    const parsed = updateSettingsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Geçersiz ayar verisi.' });
      return;
    }

    const userId = req.userId!;
    if (parsed.data.bubbleStyle) {
      const bubbleMeta = BUBBLE_STYLES.find((b) => b.key === parsed.data.bubbleStyle);
      if (bubbleMeta?.nitroOnly && !isUserNitroActive(db, userId).isNitro) {
        res.status(403).json({ error: 'Bu hareketli sohbet balonu Orbit Nova üyelerine özeldir.' });
        return;
      }
    }
    const current = getUserSettings(db, userId);
    const next = { ...current, ...parsed.data };

    const nextUpdatedMs = Date.now();
    db.prepare(
      `UPDATE user_settings SET
        theme = ?, chat_theme = ?, bubble_style = ?, font_size = ?, message_density = ?,
        in_app_notifications = ?, push_notifications = ?, sound_enabled = ?, dnd_mode = ?,
        show_online_status = ?, dm_permission = ?, friend_requests_allowed = ?,
        reduced_motion = ?, autoplay_animations = ?, keyboard_nav_hints = ?,
        profile_visit_visibility = ?, activity_visibility = ?,
        sensitive_media_filter = ?, link_previews_enabled = ?, message_requests_enabled = ?,
        analytics_opt_in = ?, personalize_experience = ?, pinned_friend_ids_json = ?,
        sync_appearance_across_sessions = ?, dm_list_preview_mode = ?, show_games_in_autocomplete = ?,
        show_favorites_server = ?, dm_list_activity_cards = ?, show_embed_images = ?,
        show_uploaded_media = ?, show_media_alt_text = ?, save_camera_uploads_to_device = ?,
        video_upload_quality = ?, data_saver_mode = ?, show_reactions = ?,
        convert_emoticons = ?, emoji_autocomplete = ?, spoiler_display_mode = ?,
        stickers_in_autocomplete = ?, swipe_right_to_reply = ?, double_tap_to_react = ?,
        double_tap_emoji = ?, sync_chat_across_sessions = ?,
        client_updated_at_ms = ?
       WHERE user_id = ?`
    ).run(
      next.theme,
      next.chatTheme,
      next.bubbleStyle,
      next.fontSize,
      next.messageDensity,
      next.inAppNotifications ? 1 : 0,
      next.pushNotifications ? 1 : 0,
      next.soundEnabled ? 1 : 0,
      next.dndMode ? 1 : 0,
      next.showOnlineStatus ? 1 : 0,
      next.dmPermission,
      next.friendRequestsAllowed ? 1 : 0,
      next.reducedMotion ? 1 : 0,
      next.autoplayAnimations ? 1 : 0,
      next.keyboardNavHints ? 1 : 0,
      next.profileVisitVisibility ? 1 : 0,
      next.activityVisibility ? 1 : 0,
      next.sensitiveMediaFilter || 'blur',
      next.linkPreviewsEnabled !== false ? 1 : 0,
      next.messageRequestsEnabled !== false ? 1 : 0,
      next.analyticsOptIn !== false ? 1 : 0,
      next.personalizeExperience !== false ? 1 : 0,
      JSON.stringify(next.pinnedFriendIds || []),
      next.syncAppearanceAcrossSessions !== false ? 1 : 0,
      next.dmListPreviewMode || 'all',
      next.showGamesInAutocomplete !== false ? 1 : 0,
      next.showFavoritesServer !== false ? 1 : 0,
      next.dmListActivityCards !== false ? 1 : 0,
      next.showEmbedImages !== false ? 1 : 0,
      next.showUploadedMedia !== false ? 1 : 0,
      next.showMediaAltText !== false ? 1 : 0,
      next.saveCameraUploadsToDevice ? 1 : 0,
      next.videoUploadQuality || 'standard',
      next.dataSaverMode ? 1 : 0,
      next.showReactions !== false ? 1 : 0,
      next.convertEmoticons !== false ? 1 : 0,
      next.emojiAutocomplete !== false ? 1 : 0,
      next.spoilerDisplayMode || 'on_click',
      next.stickersInAutocomplete !== false ? 1 : 0,
      next.swipeRightToReply !== false ? 1 : 0,
      next.doubleTapToReact !== false ? 1 : 0,
      next.doubleTapEmoji || '❤️',
      next.syncChatAcrossSessions !== false ? 1 : 0,
      nextUpdatedMs,
      userId
    );
    checkpointDb(db, 'TRUNCATE');

    hub.broadcastPresence(userId);
    res.json({ settings: { ...next, clientUpdatedAtMs: nextUpdatedMs } });
  });

  router.post('/users/me/disable', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.userId!;
    const password = String(req.body?.password || '');
    const confirmText = String(req.body?.confirmText || '').trim().toUpperCase();
    const user = db
      .prepare(`SELECT password_hash FROM users WHERE id = ?`)
      .get(userId) as { password_hash: string } | undefined;

    if (!user) {
      res.status(404).json({ error: 'Kullanıcı bulunamadı.' });
      return;
    }

    if (user.password_hash === GOOGLE_OAUTH_SENTINEL) {
      if (confirmText !== 'DEVRE DISI BIRAK') {
        res.status(403).json({
          error: 'Google ile bağlı hesabı devre dışı bırakmak için onay alanına DEVRE DISI BIRAK yazın.',
        });
        return;
      }
    } else if (!verifyPassword(password, user.password_hash)) {
      res.status(403).json({ error: 'Hesabı devre dışı bırakmak için mevcut şifrenizi doğrulayın.' });
      return;
    }

    const tx = db.transaction(() => {
      db.prepare(`UPDATE users SET is_disabled = 1, disabled_at = datetime('now') WHERE id = ?`).run(userId);
      db.prepare(`DELETE FROM sessions WHERE user_id = ?`).run(userId);
    });
    tx();

    clearSessionCookie(res, req);
    hub.broadcastPresence(userId);
    res.json({ ok: true });
  });

  router.delete('/users/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.userId!;
    const password = String(req.body?.password || '');
    const confirmText = String(req.body?.confirmText || '').trim().toUpperCase();
    const user = db
      .prepare(`SELECT password_hash FROM users WHERE id = ? AND COALESCE(deleted, 0) = 0`)
      .get(userId) as { password_hash: string } | undefined;

    if (!user) {
      res.status(404).json({ error: 'Kullanıcı bulunamadı.' });
      return;
    }

    if (user.password_hash === GOOGLE_OAUTH_SENTINEL) {
      if (confirmText !== 'HESABI SIL') {
        res.status(403).json({ error: 'Google ile bağlı hesabı silmek için onay alanına HESABI SIL yazın.' });
        return;
      }
    } else if (!verifyPassword(password, user.password_hash)) {
      res.status(403).json({ error: 'Hesabı silmek için mevcut şifrenizi doğrulayın.' });
      return;
    }

    const tx = db.transaction(() => {
      db.prepare(
        `UPDATE users
         SET deleted = 1,
             deleted_at = datetime('now'),
             deleted_by = ?,
             is_disabled = 1,
             disabled_at = COALESCE(disabled_at, datetime('now'))
         WHERE id = ?`
      ).run(userId, userId);
      db.prepare(`DELETE FROM sessions WHERE user_id = ?`).run(userId);
    });
    tx();
    clearSessionCookie(res, req);
    hub.broadcastPresence(userId);
    res.json({ ok: true });
  });

  // --- ACCOUNT STANDING & SECURITY READINESS ---
  router.get('/users/me/account-status', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.userId!;
    const userRow = db
      .prepare(
        `SELECT email_verified, two_factor_enabled, COALESCE(is_disabled, 0) as is_disabled, created_at
         FROM users WHERE id = ?`
      )
      .get(userId) as
      | { email_verified: number; two_factor_enabled: number; is_disabled: number; created_at: string }
      | undefined;

    if (!userRow) {
      res.status(404).json({ error: 'Kullanıcı bulunamadı.' });
      return;
    }

    const securityKeysCount = (
      db.prepare(`SELECT COUNT(*) as cnt FROM user_security_keys WHERE user_id = ?`).get(userId) as { cnt: number }
    ).cnt;

    const activeWarnings = db
      .prepare(
        `SELECT mw.id, mw.reason, mw.created_at, s.name as server_name
         FROM member_warnings mw
         LEFT JOIN servers s ON s.id = mw.server_id
         WHERE mw.user_id = ? AND mw.revoked_at IS NULL
         ORDER BY mw.created_at DESC
         LIMIT 10`
      )
      .all(userId) as Array<{ id: string; reason: string; created_at: string; server_name: string | null }>;

    const activeWarningCount = (
      db
        .prepare(`SELECT COUNT(*) as cnt FROM member_warnings WHERE user_id = ? AND revoked_at IS NULL`)
        .get(userId) as { cnt: number }
    ).cnt;

    const activeTimeoutCount = (
      db
        .prepare(
          `SELECT COUNT(*) as cnt FROM server_members
           WHERE user_id = ? AND muted_until IS NOT NULL AND muted_until > datetime('now')`
        )
        .get(userId) as { cnt: number }
    ).cnt;

    const activeBanCount = (
      db.prepare(`SELECT COUNT(*) as cnt FROM server_bans WHERE user_id = ?`).get(userId) as { cnt: number }
    ).cnt;

    const isRestricted = userRow.is_disabled === 1 || activeTimeoutCount > 0;
    const hasWarnings = activeWarningCount > 0 || activeBanCount > 0;
    const standing: 'good' | 'warning' | 'restricted' = isRestricted
      ? 'restricted'
      : hasWarnings
      ? 'warning'
      : 'good';

    const standingLabel =
      standing === 'restricted'
        ? 'Kısıtlı'
        : standing === 'warning'
        ? 'Uyarı Mevcut'
        : 'İyi Durumda';

    const standingDescription =
      standing === 'restricted'
        ? 'Hesabında aktif bir susturma veya devre dışı bırakma durumu bulunuyor.'
        : standing === 'warning'
        ? 'Hesabında dikkat etmen gereken aktif sunucu uyarıları veya kısıtlamalar bulunuyor.'
        : "Orbit'in Hizmet Koşullarına ve Topluluk Kurallarına uyduğun için teşekkür ederiz. Kuralları ihlal edip etmediğini buradan görebilirsin.";

    res.json({
      standing,
      standingLabel,
      standingDescription,
      emailVerified: userRow.email_verified === 1,
      twoFactorEnabled: userRow.two_factor_enabled === 1,
      isDisabled: userRow.is_disabled === 1,
      securityKeysCount,
      activeWarningCount,
      activeTimeoutCount,
      activeBanCount,
      recentWarnings: activeWarnings.map((w) => ({
        id: w.id,
        reason: w.reason,
        serverName: w.server_name || 'Sunucu',
        createdAt: w.created_at,
      })),
      createdAt: userRow.created_at,
    });
  });

  // --- VERIFIED WORKSPACE SNAPSHOT & IDEMPOTENT MERGE-RESTORE ---
  router.get('/sync/snapshot', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.userId!;
    const profile = getProfileByUserId(db, userId, hub.isUserOnline, true);
    const settings = getUserSettings(db, userId);
    if (!profile) {
      res.status(404).json({ error: 'Kullanıcı profili bulunamadı.' });
      return;
    }

    const joinedServers = db
      .prepare(
        `SELECT s.id, s.name, s.icon_url, s.owner_id,
                CASE WHEN sf.user_id IS NOT NULL THEN 1 ELSE 0 END as is_favorite,
                COALESCE(snp.level, 'all') as notification_level
         FROM server_members sm
         JOIN servers s ON s.id = sm.server_id
         LEFT JOIN server_favorites sf ON sf.server_id = s.id AND sf.user_id = sm.user_id
         LEFT JOIN server_notification_prefs snp ON snp.server_id = s.id AND snp.user_id = sm.user_id
         WHERE sm.user_id = ? AND COALESCE(s.deleted, 0) = 0
         ORDER BY sf.created_at DESC, s.created_at ASC`
      )
      .all(userId) as Array<{
      id: string;
      name: string;
      icon_url: string | null;
      owner_id: string;
      is_favorite: number;
      notification_level: 'all' | 'mentions' | 'muted';
    }>;

    const ownedServerRows = db
      .prepare(
        `SELECT s.*,
                CASE WHEN sf.user_id IS NOT NULL THEN 1 ELSE 0 END as is_favorite,
                COALESCE(snp.level, 'all') as notification_level
         FROM servers s
         LEFT JOIN server_favorites sf ON sf.server_id = s.id AND sf.user_id = ?
         LEFT JOIN server_notification_prefs snp ON snp.server_id = s.id AND snp.user_id = ?
         WHERE s.owner_id = ? AND COALESCE(s.deleted, 0) = 0
         ORDER BY s.created_at ASC
         LIMIT 25`
      )
      .all(userId, userId, userId) as Array<{
      id: string;
      name: string;
      description: string;
      icon_url: string | null;
      banner_url: string | null;
      accent_color: string | null;
      theme_preset: string | null;
      category: string | null;
      custom_badge_label: string | null;
      custom_badge_color: string | null;
      custom_badge_icon: string | null;
      official_badge_key: string | null;
      is_discoverable: number;
      moderation_level: 'low' | 'medium' | 'high';
      blocked_words: string;
      block_links: number;
      slowmode_seconds: number;
      invites_paused: number | null;
      raid_protection: number | null;
      require_verified_email: number | null;
      rules_channel_id: string | null;
      updates_channel_id: string | null;
      created_at: string;
      is_favorite: number;
      notification_level: 'all' | 'mentions' | 'muted';
    }>;

    const ownedServers = ownedServerRows.map((srv) => {
      const chRows = db
        .prepare(
          `SELECT id, parent_id, name, topic, type, position, is_private, COALESCE(is_stage, 0) as is_stage,
                  COALESCE(is_locked, 0) as is_locked, COALESCE(slowmode_seconds, 0) as slowmode_seconds
           FROM channels WHERE server_id = ? AND COALESCE(deleted, 0) = 0 ORDER BY position ASC, created_at ASC LIMIT 100`
        )
        .all(srv.id) as Array<{
        id: string;
        parent_id: string | null;
        name: string;
        topic: string;
        type: 'category' | 'text' | 'voice' | 'announcement' | 'forum';
        position: number;
        is_private: number;
        is_stage: number;
        is_locked: number;
        slowmode_seconds: number;
      }>;

      const roleRows = db
        .prepare(
          `SELECT id, name, color, position, is_default, is_admin, COALESCE(hoist, 0) as hoist,
                  COALESCE(mentionable, 0) as mentionable, COALESCE(icon, '') as icon,
                  COALESCE(description, '') as description, COALESCE(is_booster_role, 0) as is_booster_role
           FROM roles WHERE server_id = ? ORDER BY position ASC, created_at ASC LIMIT 50`
        )
        .all(srv.id) as Array<{
        id: string;
        name: string;
        color: string;
        position: number;
        is_default: number;
        is_admin: number;
        hoist: number;
        mentionable: number;
        icon: string;
        description: string;
        is_booster_role: number;
      }>;

      const memberRows = db
        .prepare(
          `SELECT sm.user_id, sm.nickname, sm.joined_at,
                  COALESCE(sm.server_pronouns, '') as server_pronouns,
                  COALESCE(sm.server_bio, '') as server_bio,
                  COALESCE(sm.server_avatar_frame, 'inherit') as server_avatar_frame,
                  COALESCE(sm.server_profile_effect, 'inherit') as server_profile_effect,
                  COALESCE(sm.server_nameplate_style, 'inherit') as server_nameplate_style,
                  COALESCE(sm.server_display_name_style, 'inherit') as server_display_name_style,
                  COALESCE(sm.server_card_frame_style, 'inherit') as server_card_frame_style,
                  p.username, p.discriminator, p.display_name, p.avatar_url, p.banner_color, p.bio,
                  COALESCE(p.is_bot, 0) as is_bot,
                  u.email, u.sync_email_hash
           FROM server_members sm
           JOIN profiles p ON p.user_id = sm.user_id
           JOIN users u ON u.id = sm.user_id
           LEFT JOIN server_bans sb ON sb.server_id = sm.server_id AND sb.user_id = sm.user_id
           WHERE sm.server_id = ? AND sb.user_id IS NULL
           ORDER BY sm.joined_at ASC
           LIMIT 500`
        )
        .all(srv.id) as Array<{
        user_id: string;
        nickname: string | null;
        joined_at: string;
        server_pronouns: string;
        server_bio: string;
        server_avatar_frame: string;
        server_profile_effect: string;
        server_nameplate_style: string;
        server_display_name_style: string;
        server_card_frame_style: string;
        username: string;
        discriminator: string;
        display_name: string;
        avatar_url: string | null;
        banner_color: string;
        bio: string;
        is_bot: number;
        email: string;
        sync_email_hash: string | null;
      }>;

      const memberRoleRows = db
        .prepare(`SELECT user_id, role_id FROM member_roles WHERE server_id = ?`)
        .all(srv.id) as Array<{ user_id: string; role_id: string }>;
      const memberRolesByUser = new Map<string, string[]>();
      for (const mr of memberRoleRows) {
        const list = memberRolesByUser.get(mr.user_id) || [];
        list.push(mr.role_id);
        memberRolesByUser.set(mr.user_id, list);
      }

      const inviteRows = db
        .prepare(
          `SELECT code, max_uses, uses, expires_at, created_at
           FROM invitations
           WHERE server_id = ? AND (expires_at IS NULL OR expires_at > datetime('now'))
           ORDER BY created_at DESC
           LIMIT 25`
        )
        .all(srv.id) as Array<{
        code: string;
        max_uses: number | null;
        uses: number;
        expires_at: string | null;
        created_at: string;
      }>;

      return {
        id: srv.id,
        name: srv.name,
        description: srv.description || '',
        iconUrl: srv.icon_url || null,
        bannerUrl: srv.banner_url || null,
        accentColor: srv.accent_color || '#7C3AED',
        themePreset: srv.theme_preset || 'cosmic',
        category: srv.category || 'general',
        customBadgeLabel: srv.custom_badge_label || '',
        customBadgeColor: srv.custom_badge_color || '#A855F7',
        customBadgeIcon: srv.custom_badge_icon || 'sparkles',
        officialBadgeKey: (ALL_SERVER_OFFICIAL_BADGE_KEYS.includes(srv.official_badge_key as ServerOfficialBadgeKey)
          ? srv.official_badge_key
          : 'none') as ServerOfficialBadgeKey,
        isDiscoverable: srv.is_discoverable === 1,
        moderationLevel: srv.moderation_level || 'low',
        blockedWords: srv.blocked_words || '',
        blockLinks: srv.block_links === 1,
        slowmodeSeconds: srv.slowmode_seconds || 0,
        isFavorite: srv.is_favorite === 1,
        notificationLevel: srv.notification_level || 'all',
        invitesPaused: srv.invites_paused === 1,
        raidProtection: srv.raid_protection === 1,
        requireVerifiedEmail: srv.require_verified_email === 1,
        rulesChannelId: srv.rules_channel_id || null,
        updatesChannelId: srv.updates_channel_id || null,
        channels: chRows.map((c) => ({
          id: c.id,
          parentId: c.parent_id,
          name: c.name,
          topic: c.topic || '',
          type: c.type,
          position: c.position,
          isPrivate: c.is_private === 1,
          isStage: c.is_stage === 1,
          isLocked: c.is_locked === 1,
          slowmodeSeconds: c.slowmode_seconds || 0,
        })),
        roles: roleRows.map((r) => {
          const perms = (
            db.prepare(`SELECT permission FROM role_permissions WHERE role_id = ?`).all(r.id) as Array<{
              permission: Permission;
            }>
          ).map((p) => p.permission);
          return {
            id: r.id,
            name: r.name,
            color: r.color || '#94A3B8',
            position: r.position,
            isDefault: r.is_default === 1,
            isAdmin: r.is_admin === 1,
            hoist: r.hoist === 1,
            mentionable: r.mentionable === 1,
            icon: r.icon || '',
            description: r.description || '',
            isBoosterRole: r.is_booster_role === 1,
            permissions: perms,
          };
        }),
        myRoleIds: (memberRolesByUser.get(userId) || []).slice(0, 30),
        members: memberRows.map((m) => ({
          userId: m.user_id,
          emailHash:
            m.sync_email_hash ||
            (m.email && !m.email.endsWith('@sync.orbit.local') && !m.email.endsWith('@orbit.local')
              ? hashEmailForSync(m.email)
              : undefined),
          username: m.username,
          discriminator: m.discriminator || '0000',
          displayName: m.display_name,
          avatarUrl: sanitizeSyncAvatarUrl(m.avatar_url),
          bannerColor: m.banner_color || '#4F46E5',
          bio: (m.bio || '').slice(0, 200),
          nickname: m.nickname || null,
          serverPronouns: m.server_pronouns || '',
          serverBio: m.server_bio || '',
          serverAvatarFrame: m.server_avatar_frame || 'inherit',
          serverProfileEffect: m.server_profile_effect || 'inherit',
          serverNameplateStyle: m.server_nameplate_style || 'inherit',
          serverDisplayNameStyle: m.server_display_name_style || 'inherit',
          serverCardFrameStyle: m.server_card_frame_style || 'inherit',
          roleIds: (memberRolesByUser.get(m.user_id) || []).slice(0, 30),
          isBot: m.is_bot === 1,
          joinedAt: m.joined_at,
        })),
        bannedUserIds: (
          db.prepare(`SELECT user_id FROM server_bans WHERE server_id = ? LIMIT 500`).all(srv.id) as Array<{
            user_id: string;
          }>
        ).map((b) => b.user_id),
        invitations: inviteRows.map((inv) => ({
          code: inv.code,
          maxUses: inv.max_uses,
          uses: inv.uses,
          expiresAt: inv.expires_at,
          createdAt: inv.created_at,
        })),
        createdAt: srv.created_at,
      };
    });

    const connectedApps = (
      db
        .prepare(
          `SELECT app_key, app_name, app_type, description, scopes_json
           FROM user_authorized_apps WHERE user_id = ? ORDER BY authorized_at DESC LIMIT 25`
        )
        .all(userId) as Array<{
        app_key: string;
        app_name: string;
        app_type: 'orbit_integration' | 'oauth_app' | 'api_client';
        description: string;
        scopes_json: string;
      }>
    ).map((a) => {
      let scopes: string[] = [];
      try {
        const parsed = JSON.parse(a.scopes_json || '[]');
        if (Array.isArray(parsed)) scopes = parsed.filter((s): s is string => typeof s === 'string');
      } catch {
        scopes = [];
      }
      return {
        appKey: a.app_key,
        appName: a.app_name,
        appType: a.app_type,
        description: a.description || '',
        scopes,
      };
    });

    res.json({
      snapshotAt: new Date().toISOString(),
      profile,
      settings,
      ownedServers,
      servers: joinedServers.map((s) => ({
        id: s.id,
        name: s.name,
        iconUrl: s.icon_url,
        isOwner: s.owner_id === userId,
        isFavorite: s.is_favorite === 1,
        notificationLevel: s.notification_level || 'all',
      })),
      joinedServers: joinedServers.map((s) => ({
        id: s.id,
        name: s.name,
        iconUrl: s.icon_url,
        isOwner: s.owner_id === userId,
        isFavorite: s.is_favorite === 1,
        notificationLevel: s.notification_level || 'all',
      })),
      connectedApps,
    });
  });

  router.post('/sync/restore', requireAuth, rateLimit('sync-restore', 20, 60_000), (req: AuthenticatedRequest, res) => {
    const userId = req.userId!;
    const forceSettings = req.body?.forceSettings === true;
    const forceProfile = req.body?.forceProfile === true;

    let settingsRestored = false;
    let profileRestored = false;
    let serversCreated = 0;
    let channelsCreated = 0;
    let rolesCreated = 0;
    let membersRestored = 0;
    let joinedServersRestored = 0;
    let appsCreated = 0;

    const validPermissionSet = new Set<string>(ALL_PERMISSIONS);

    const tx = db.transaction(() => {
      // 1. Restore user settings if newer (or forced)
      const rawSettings = req.body?.settings;
      if (rawSettings && typeof rawSettings === 'object') {
        const parsed = updateSettingsSchema.safeParse(rawSettings);
        if (parsed.success) {
          const current = getUserSettings(db, userId);
          const incomingMs = Number(parsed.data.clientUpdatedAtMs || 0);
          const currentMs = Number(current.clientUpdatedAtMs || 0);
          if (forceSettings || incomingMs > currentMs) {
            const next = { ...current, ...parsed.data };
            const bubbleMeta = BUBBLE_STYLES.find((b) => b.key === next.bubbleStyle);
            const safeBubbleStyle =
              bubbleMeta?.nitroOnly && !isUserNitroActive(db, userId).isNitro ? current.bubbleStyle : next.bubbleStyle;
            const appliedMs = Math.max(incomingMs, currentMs, Date.now());

            db.prepare(
              `UPDATE user_settings SET
                theme = ?, chat_theme = ?, bubble_style = ?, font_size = ?, message_density = ?,
                in_app_notifications = ?, push_notifications = ?, sound_enabled = ?, dnd_mode = ?,
                show_online_status = ?, dm_permission = ?, friend_requests_allowed = ?,
                reduced_motion = ?, autoplay_animations = ?, keyboard_nav_hints = ?,
                profile_visit_visibility = ?, activity_visibility = ?,
                sensitive_media_filter = ?, link_previews_enabled = ?, message_requests_enabled = ?,
                analytics_opt_in = ?, personalize_experience = ?, pinned_friend_ids_json = ?,
                sync_appearance_across_sessions = ?, dm_list_preview_mode = ?, show_games_in_autocomplete = ?,
                show_favorites_server = ?, dm_list_activity_cards = ?, show_embed_images = ?,
                show_uploaded_media = ?, show_media_alt_text = ?, save_camera_uploads_to_device = ?,
                video_upload_quality = ?, data_saver_mode = ?, show_reactions = ?,
                convert_emoticons = ?, emoji_autocomplete = ?, spoiler_display_mode = ?,
                stickers_in_autocomplete = ?, swipe_right_to_reply = ?, double_tap_to_react = ?,
                double_tap_emoji = ?, sync_chat_across_sessions = ?,
                client_updated_at_ms = ?
               WHERE user_id = ?`
            ).run(
              next.theme,
              next.chatTheme,
              safeBubbleStyle,
              next.fontSize,
              next.messageDensity,
              next.inAppNotifications ? 1 : 0,
              next.pushNotifications ? 1 : 0,
              next.soundEnabled ? 1 : 0,
              next.dndMode ? 1 : 0,
              next.showOnlineStatus ? 1 : 0,
              next.dmPermission,
              next.friendRequestsAllowed ? 1 : 0,
              next.reducedMotion ? 1 : 0,
              next.autoplayAnimations ? 1 : 0,
              next.keyboardNavHints ? 1 : 0,
              next.profileVisitVisibility ? 1 : 0,
              next.activityVisibility ? 1 : 0,
              next.sensitiveMediaFilter || 'blur',
              next.linkPreviewsEnabled !== false ? 1 : 0,
              next.messageRequestsEnabled !== false ? 1 : 0,
              next.analyticsOptIn !== false ? 1 : 0,
              next.personalizeExperience !== false ? 1 : 0,
              JSON.stringify(next.pinnedFriendIds || []),
              next.syncAppearanceAcrossSessions !== false ? 1 : 0,
              next.dmListPreviewMode || 'all',
              next.showGamesInAutocomplete !== false ? 1 : 0,
              next.showFavoritesServer !== false ? 1 : 0,
              next.dmListActivityCards !== false ? 1 : 0,
              next.showEmbedImages !== false ? 1 : 0,
              next.showUploadedMedia !== false ? 1 : 0,
              next.showMediaAltText !== false ? 1 : 0,
              next.saveCameraUploadsToDevice ? 1 : 0,
              next.videoUploadQuality || 'standard',
              next.dataSaverMode ? 1 : 0,
              next.showReactions !== false ? 1 : 0,
              next.convertEmoticons !== false ? 1 : 0,
              next.emojiAutocomplete !== false ? 1 : 0,
              next.spoilerDisplayMode || 'on_click',
              next.stickersInAutocomplete !== false ? 1 : 0,
              next.swipeRightToReply !== false ? 1 : 0,
              next.doubleTapToReact !== false ? 1 : 0,
              next.doubleTapEmoji || '❤️',
              next.syncChatAcrossSessions !== false ? 1 : 0,
              appliedMs,
              userId
            );
            settingsRestored = true;
          }
        }
      }

      // 2. Restore profile cosmetics & customization if newer (or forced)
      const rawProfile = req.body?.profile;
      if (rawProfile && typeof rawProfile === 'object') {
        const parsedProfile = restoreProfileSchema.safeParse(rawProfile);
        if (parsedProfile.success) {
          const curRow = db.prepare(`SELECT * FROM profiles WHERE user_id = ?`).get(userId) as
            | {
                display_name: string;
                bio: string;
                preferred_status: string;
                custom_status: string;
                banner_color: string;
                banner_preset: string | null;
                avatar_frame: string;
                profile_effect: string | null;
                display_name_style?: string | null;
                nameplate_style?: string | null;
                card_frame_style?: string | null;
                featured_server_id?: string | null;
                pronouns: string;
                website_url: string;
                activity_type: string;
                activity_text: string;
                featured_badge: string | null;
                xp: number;
                showcase_badges_json: string;
                showcase_achievements_json: string;
                profile_theme_color: string;
                unlocked_cosmetics_json: string;
                client_updated_at_ms?: number;
              }
            | undefined;

          if (curRow) {
            const incomingMs = Number(parsedProfile.data.clientUpdatedAtMs || 0);
            const currentMs = Number(curRow.client_updated_at_ms || 0);
            if (forceProfile || incomingMs > currentMs) {
              const p = parsedProfile.data;
              const nitroActive = isUserNitroActive(db, userId).isNitro;
              const userLevel = calculateLevelFromXp(curRow.xp || 0).level;
              let unlockedCosmetics: string[] = [];
              try {
                const uc = JSON.parse(curRow.unlocked_cosmetics_json || '[]');
                if (Array.isArray(uc)) unlockedCosmetics = uc;
              } catch {
                unlockedCosmetics = [];
              }

              let safeFrame = curRow.avatar_frame || 'none';
              if (p.avatarFrame) {
                const frameMeta = AVATAR_FRAMES.find((f) => f.key === p.avatarFrame);
                const allowed =
                  frameMeta &&
                  !(frameMeta.unlockType === 'nitro' && !nitroActive) &&
                  !(frameMeta.unlockType === 'level' && frameMeta.requiredLevel && userLevel < frameMeta.requiredLevel) &&
                  !(frameMeta.unlockType === 'quest' && frameMeta.questCosmeticKey && !unlockedCosmetics.includes(frameMeta.questCosmeticKey));
                if (allowed) safeFrame = p.avatarFrame;
              }

              let safeBannerPreset = curRow.banner_preset || 'none';
              if (p.bannerPreset) {
                const presetMeta = BANNER_PRESETS.find((b) => b.key === p.bannerPreset);
                if (presetMeta && (!presetMeta.nitroOnly || nitroActive)) {
                  safeBannerPreset = p.bannerPreset;
                }
              }

              let safeEffect = curRow.profile_effect || 'none';
              if (p.profileEffect) {
                if (p.profileEffect === 'none') {
                  safeEffect = 'none';
                } else {
                  const effMeta = PROFILE_EFFECTS.find((e) => e.key === p.profileEffect);
                  if (effMeta && (!effMeta.nitroOnly || nitroActive)) {
                    safeEffect = p.profileEffect;
                  }
                }
              }

              let safeDisplayNameStyle = curRow.display_name_style || 'default';
              if (p.displayNameStyle) {
                const dnMeta = DISPLAY_NAME_STYLES.find((d) => d.key === p.displayNameStyle);
                if (dnMeta && (!dnMeta.nitroOnly || nitroActive)) {
                  safeDisplayNameStyle = p.displayNameStyle;
                }
              }

              let safeNameplateStyle = curRow.nameplate_style || 'none';
              if (p.nameplateStyle) {
                const npMeta = NAMEPLATE_STYLES.find((n) => n.key === p.nameplateStyle);
                if (npMeta && (!npMeta.nitroOnly || nitroActive)) {
                  safeNameplateStyle = p.nameplateStyle;
                }
              }

              let safeCardFrameStyle = curRow.card_frame_style || 'none';
              if (p.cardFrameStyle) {
                const cfMeta = CARD_FRAME_STYLES.find((c) => c.key === p.cardFrameStyle);
                if (cfMeta && (!cfMeta.nitroOnly || nitroActive)) {
                  safeCardFrameStyle = p.cardFrameStyle;
                }
              }

              let safeFeaturedServerId = curRow.featured_server_id ?? null;
              if (p.featuredServerId === null) {
                safeFeaturedServerId = null;
              } else if (p.featuredServerId) {
                const mem = db
                  .prepare(`SELECT 1 FROM server_members WHERE server_id = ? AND user_id = ?`)
                  .get(p.featuredServerId, userId);
                if (mem) safeFeaturedServerId = p.featuredServerId;
              }

              const ownedBadges = new Set(
                (db.prepare(`SELECT badge_key FROM user_badges WHERE user_id = ?`).all(userId) as Array<{ badge_key: string }>).map(
                  (r) => r.badge_key
                )
              );
              const safeFeatured =
                p.featuredBadge === null
                  ? null
                  : p.featuredBadge && ownedBadges.has(p.featuredBadge)
                  ? p.featuredBadge
                  : curRow.featured_badge;

              const safeShowcaseBadges = p.showcaseBadges
                ? JSON.stringify(Array.from(new Set(p.showcaseBadges.filter((k) => ownedBadges.has(k)))).slice(0, 4))
                : curRow.showcase_badges_json;

              const safeDisplayName =
                p.displayName && evaluateDisplayNameRules(p.displayName).valid ? p.displayName : curRow.display_name;

              const appliedMs = Math.max(incomingMs, currentMs, Date.now());
              db.prepare(
                `UPDATE profiles
                 SET display_name = ?, bio = ?, preferred_status = ?, custom_status = ?,
                     banner_color = ?, banner_preset = ?, avatar_frame = ?, profile_effect = ?,
                     display_name_style = ?, nameplate_style = ?, card_frame_style = ?, featured_server_id = ?,
                     pronouns = ?, website_url = ?, activity_type = ?, activity_text = ?,
                     featured_badge = ?, showcase_badges_json = ?, profile_theme_color = ?,
                     client_updated_at_ms = ?, updated_at = datetime('now')
                 WHERE user_id = ?`
              ).run(
                safeDisplayName,
                p.bio ?? curRow.bio,
                p.preferredStatus ?? curRow.preferred_status,
                p.customStatus ?? curRow.custom_status,
                p.bannerColor ?? curRow.banner_color ?? '#4F46E5',
                safeBannerPreset,
                safeFrame,
                safeEffect,
                safeDisplayNameStyle,
                safeNameplateStyle,
                safeCardFrameStyle,
                safeFeaturedServerId,
                p.pronouns ?? curRow.pronouns ?? '',
                p.websiteUrl ?? curRow.website_url ?? '',
                p.activityType ?? curRow.activity_type ?? '',
                p.activityText ?? curRow.activity_text ?? '',
                safeFeatured,
                safeShowcaseBadges,
                p.profileThemeColor ?? curRow.profile_theme_color ?? '#7C3AED',
                appliedMs,
                userId
              );
              profileRestored = true;
            }
          }
        }
      }

      // 3. Idempotent merge-restore of owned servers, channels, and roles
      const rawServers = Array.isArray(req.body?.ownedServers) ? req.body.ownedServers.slice(0, 25) : [];
      for (const rawSrv of rawServers) {
        const parsedSrv = restoreServerSchema.safeParse(rawSrv);
        if (!parsedSrv.success) continue;
        const srv = parsedSrv.data;
        if (srv.deleted) continue;

        const existingServer = db
          .prepare(`SELECT id, owner_id, COALESCE(deleted, 0) as deleted FROM servers WHERE id = ?`)
          .get(srv.id) as { id: string; owner_id: string; deleted: number } | undefined;

        if (existingServer && (existingServer.owner_id !== userId || existingServer.deleted === 1)) {
          // Never hijack another user's server ID or resurrect an explicitly soft-deleted server
          continue;
        }

        if (!existingServer) {
          const safeIconUrl = srv.iconUrl && /^https:\/\//i.test(srv.iconUrl) ? srv.iconUrl : null;
          const safeBannerUrl = srv.bannerUrl && /^https:\/\//i.test(srv.bannerUrl) ? srv.bannerUrl : null;

          db.prepare(
            `INSERT INTO servers (
              id, name, description, icon_url, banner_url, accent_color, theme_preset, category,
              custom_badge_label, custom_badge_color, custom_badge_icon, official_badge_key,
              owner_id, is_discoverable, moderation_level, blocked_words, block_links, slowmode_seconds,
              invites_paused, raid_protection, require_verified_email, rules_channel_id, updates_channel_id
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).run(
            srv.id,
            srv.name,
            srv.description,
            safeIconUrl,
            safeBannerUrl,
            srv.accentColor,
            srv.themePreset,
            srv.category,
            srv.customBadgeLabel,
            srv.customBadgeColor,
            srv.customBadgeIcon,
            srv.officialBadgeKey,
            userId,
            srv.isDiscoverable ? 1 : 0,
            srv.moderationLevel,
            srv.blockedWords,
            srv.blockLinks ? 1 : 0,
            srv.slowmodeSeconds,
            srv.invitesPaused ? 1 : 0,
            srv.raidProtection ? 1 : 0,
            srv.requireVerifiedEmail ? 1 : 0,
            srv.rulesChannelId || null,
            srv.updatesChannelId || null
          );

          db.prepare(`INSERT OR IGNORE INTO server_members (server_id, user_id) VALUES (?, ?)`).run(srv.id, userId);

          if (srv.isFavorite) {
            db.prepare(`INSERT OR IGNORE INTO server_favorites (user_id, server_id) VALUES (?, ?)`).run(userId, srv.id);
          }
          if (srv.notificationLevel !== 'all') {
            db.prepare(
              `INSERT OR IGNORE INTO server_notification_prefs (user_id, server_id, level) VALUES (?, ?, ?)`
            ).run(userId, srv.id, srv.notificationLevel);
          }
          serversCreated++;
        } else {
          db.prepare(`INSERT OR IGNORE INTO server_members (server_id, user_id) VALUES (?, ?)`).run(srv.id, userId);
        }

        // Restore missing roles (validated per-item so one malformed item never drops the whole server)
        const parsedRoles = srv.roles
          .map((rawRole) => restoreRoleSchema.safeParse(rawRole))
          .filter((r): r is { success: true; data: z.infer<typeof restoreRoleSchema> } => r.success)
          .map((r) => r.data);

        let adminRoleId: string | null = null;
        const roleIdSet = new Set<string>();
        for (const r of parsedRoles) {
          if (r.isAdmin && !adminRoleId) adminRoleId = r.id;
          roleIdSet.add(r.id);
          const roleExists = db
            .prepare(`SELECT id FROM roles WHERE id = ? AND server_id = ?`)
            .get(r.id, srv.id);
          if (!roleExists) {
            db.prepare(
              `INSERT OR IGNORE INTO roles (id, server_id, name, color, position, is_default, is_admin, hoist, mentionable, icon, description, is_booster_role)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
            ).run(
              r.id,
              srv.id,
              r.name,
              r.color,
              r.position,
              r.isDefault ? 1 : 0,
              r.isAdmin ? 1 : 0,
              r.hoist ? 1 : 0,
              r.mentionable ? 1 : 0,
              r.icon,
              r.description,
              r.isBoosterRole ? 1 : 0
            );
            const permStmt = db.prepare(`INSERT OR IGNORE INTO role_permissions (role_id, permission) VALUES (?, ?)`);
            const safePerms = r.permissions.filter((perm) => validPermissionSet.has(perm));
            for (const perm of safePerms) {
              permStmt.run(r.id, perm);
            }
            rolesCreated++;
          }
        }

        // Guarantee baseline @herkes + Yönetici roles if snapshot had no roles
        if (parsedRoles.length === 0 && !existingServer) {
          const evId = crypto.randomUUID();
          const admId = crypto.randomUUID();
          adminRoleId = admId;
          roleIdSet.add(evId);
          roleIdSet.add(admId);
          db.prepare(
            `INSERT INTO roles (id, server_id, name, color, position, is_default, is_admin) VALUES (?, ?, '@herkes', '#94A3B8', 0, 1, 0)`
          ).run(evId, srv.id);
          db.prepare(
            `INSERT INTO roles (id, server_id, name, color, position, is_default, is_admin) VALUES (?, ?, 'Yönetici', '#8B5CF6', 20, 0, 1)`
          ).run(admId, srv.id);
          const permStmt = db.prepare(`INSERT OR IGNORE INTO role_permissions (role_id, permission) VALUES (?, ?)`);
          for (const p of DEFAULT_MEMBER_PERMISSIONS) permStmt.run(evId, p);
          for (const p of DEFAULT_ADMIN_PERMISSIONS) permStmt.run(admId, p);
          rolesCreated += 2;
        }

        const assignedRoles = srv.myRoleIds.filter((rid) => roleIdSet.has(rid));
        if (assignedRoles.length === 0 && adminRoleId) assignedRoles.push(adminRoleId);
        for (const rid of assignedRoles) {
          db.prepare(`INSERT OR IGNORE INTO member_roles (server_id, user_id, role_id) VALUES (?, ?, ?)`).run(
            srv.id,
            userId,
            rid
          );
        }

        // Restore missing channels (categories first so parent_id foreign keys succeed)
        const parsedChannels = srv.channels
          .map((rawCh) => restoreChannelSchema.safeParse(rawCh))
          .filter((c): c is { success: true; data: z.infer<typeof restoreChannelSchema> } => c.success)
          .map((c) => c.data);

        const sortedChannels = [...parsedChannels].sort((a, b) => {
          if (a.type === 'category' && b.type !== 'category') return -1;
          if (a.type !== 'category' && b.type === 'category') return 1;
          return a.position - b.position;
        });
        const validChannelIds = new Set<string>(
          (db.prepare(`SELECT id FROM channels WHERE server_id = ?`).all(srv.id) as Array<{ id: string }>).map(
            (c) => c.id
          )
        );
        for (const ch of sortedChannels) {
          if (ch.deleted) continue;
          if (validChannelIds.has(ch.id)) continue;
          const safeParentId = ch.parentId && validChannelIds.has(ch.parentId) ? ch.parentId : null;
          db.prepare(
            `INSERT OR IGNORE INTO channels (id, server_id, parent_id, name, topic, type, position, is_private, is_stage, is_locked, slowmode_seconds)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).run(
            ch.id,
            srv.id,
            safeParentId,
            ch.name,
            ch.topic,
            ch.type,
            ch.position,
            ch.isPrivate ? 1 : 0,
            ch.isStage ? 1 : 0,
            ch.isLocked ? 1 : 0,
            ch.slowmodeSeconds
          );
          validChannelIds.add(ch.id);
          channelsCreated++;
        }

        // Restore server members, per-server profiles, and member_roles (validated item-by-item so 1 bad entry never drops others)
        const existingRoleRows = db
          .prepare(`SELECT id FROM roles WHERE server_id = ?`)
          .all(srv.id) as Array<{ id: string }>;
        for (const er of existingRoleRows) roleIdSet.add(er.id);

        const parsedMembers = srv.members
          .slice(0, 500)
          .map((rawMem) => restoreMemberSchema.safeParse(rawMem))
          .filter((m): m is { success: true; data: z.infer<typeof restoreMemberSchema> } => m.success)
          .map((m) => m.data);

        for (const m of parsedMembers) {
          if (!m.userId || m.userId === userId) continue;

          // Resolve target user safely: exact ID -> verified/dormant sync_email_hash -> create dormant stub
          let resolvedUserId: string | null = null;
          const byId = db.prepare(`SELECT id FROM users WHERE id = ?`).get(m.userId) as { id: string } | undefined;
          if (byId) {
            resolvedUserId = byId.id;
          } else if (m.emailHash) {
            const byHash = db
              .prepare(
                `SELECT id, email_verified, password_hash FROM users
                 WHERE sync_email_hash = ?
                 ORDER BY CASE WHEN password_hash = ? THEN 1 ELSE 0 END ASC
                 LIMIT 1`
              )
              .get(m.emailHash, SYNC_RESTORED_UNCLAIMED_HASH) as
              | { id: string; email_verified: number; password_hash: string }
              | undefined;
            if (byHash && (byHash.email_verified === 1 || byHash.password_hash === SYNC_RESTORED_UNCLAIMED_HASH)) {
              resolvedUserId = byHash.id;
            }
          }

          if (!resolvedUserId) {
            const stubId = db.prepare(`SELECT 1 FROM users WHERE id = ?`).get(m.userId)
              ? crypto.randomUUID()
              : m.userId;
            const stubEmail = `restored+${stubId}@sync.orbit.local`;
            const safeUsername = generateAvailableGoogleUsername(db, m.username || `member_${stubId.slice(0, 6)}`);
            const safeDisplay = (m.displayName || safeUsername).trim().slice(0, 40) || safeUsername;
            const safeAvatar = sanitizeSyncAvatarUrl(m.avatarUrl);
            const safeDiscriminator = /^\d{4}$/.test(m.discriminator || '') ? m.discriminator : generateDiscriminator(db, false);

            db.prepare(
              `INSERT INTO users (id, email, password_hash, email_verified, sync_email_hash)
               VALUES (?, ?, ?, 0, ?)`
            ).run(stubId, stubEmail, SYNC_RESTORED_UNCLAIMED_HASH, m.emailHash || null);

            db.prepare(
              `INSERT INTO profiles (user_id, username, discriminator, display_name, avatar_url, banner_color, bio, is_bot)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
            ).run(
              stubId,
              safeUsername,
              safeDiscriminator,
              safeDisplay,
              safeAvatar,
              m.bannerColor || '#4F46E5',
              (m.bio || '').slice(0, 300),
              m.isBot ? 1 : 0
            );
            db.prepare(`INSERT OR IGNORE INTO user_settings (user_id) VALUES (?)`).run(stubId);
            resolvedUserId = stubId;
          }

          const banned = db
            .prepare(`SELECT 1 FROM server_bans WHERE server_id = ? AND user_id = ?`)
            .get(srv.id, resolvedUserId);
          if (banned) continue;

          const memIns = db
            .prepare(
              `INSERT OR IGNORE INTO server_members (
                server_id, user_id, nickname, joined_at,
                server_pronouns, server_bio, server_avatar_frame, server_profile_effect,
                server_nameplate_style, server_display_name_style, server_card_frame_style
              ) VALUES (?, ?, ?, COALESCE(?, datetime('now')), ?, ?, ?, ?, ?, ?, ?)`
            )
            .run(
              srv.id,
              resolvedUserId,
              m.nickname ? m.nickname.slice(0, 40) : null,
              m.joinedAt || null,
              m.serverPronouns || '',
              m.serverBio || '',
              m.serverAvatarFrame || 'inherit',
              m.serverProfileEffect || 'inherit',
              m.serverNameplateStyle || 'inherit',
              m.serverDisplayNameStyle || 'inherit',
              m.serverCardFrameStyle || 'inherit'
            );
          if (memIns.changes > 0) membersRestored++;

          for (const rid of m.roleIds || []) {
            if (!roleIdSet.has(rid)) continue;
            db.prepare(`INSERT OR IGNORE INTO member_roles (server_id, user_id, role_id) VALUES (?, ?, ?)`).run(
              srv.id,
              resolvedUserId,
              rid
            );
          }
        }

        // Restore active server invitations
        const parsedInvites = srv.invitations
          .map((rawInv) => restoreInviteSchema.safeParse(rawInv))
          .filter((i): i is { success: true; data: z.infer<typeof restoreInviteSchema> } => i.success)
          .map((i) => i.data);

        for (const inv of parsedInvites) {
          db.prepare(
            `INSERT OR IGNORE INTO invitations (code, server_id, creator_id, max_uses, uses, expires_at, created_at)
             VALUES (?, ?, ?, ?, ?, ?, COALESCE(?, datetime('now')))`
          ).run(
            inv.code,
            srv.id,
            userId,
            inv.maxUses ?? null,
            Math.max(0, Number(inv.uses || 0)),
            inv.expiresAt ?? null,
            inv.createdAt || null
          );
        }
      }

      // 4. Returning member joinedServers restoration (strict ban & discoverable/verified/historical evidence gate)
      const meAuthRow = db
        .prepare(`SELECT email_verified FROM users WHERE id = ?`)
        .get(userId) as { email_verified: number } | undefined;
      const isMyEmailVerified = meAuthRow?.email_verified === 1;

      const rawJoined = Array.isArray(req.body?.joinedServers)
        ? req.body.joinedServers.slice(0, 50)
        : Array.isArray(req.body?.joinedServerIds)
        ? (req.body.joinedServerIds as unknown[])
            .filter((id): id is string => typeof id === 'string')
            .slice(0, 50)
            .map((id) => ({ id }))
        : [];

      for (const rawJs of rawJoined) {
        const parsedJs = restoreJoinedServerSchema.safeParse(rawJs);
        if (!parsedJs.success) continue;
        const js = parsedJs.data;

        const targetSrv = db
          .prepare(
            `SELECT id, owner_id, is_discoverable, COALESCE(is_suspended, 0) as is_suspended, COALESCE(require_verified_email, 0) as require_verified_email, COALESCE(deleted, 0) as deleted
             FROM servers WHERE id = ?`
          )
          .get(js.id) as
          | {
              id: string;
              owner_id: string;
              is_discoverable: number;
              is_suspended: number;
              require_verified_email: number;
              deleted: number;
            }
          | undefined;
        if (!targetSrv || targetSrv.is_suspended === 1 || targetSrv.deleted === 1) continue;

        const banned = db
          .prepare(`SELECT 1 FROM server_bans WHERE server_id = ? AND user_id = ?`)
          .get(targetSrv.id, userId);
        if (banned) continue;

        const alreadyMember = Boolean(
          db.prepare(`SELECT 1 FROM server_members WHERE server_id = ? AND user_id = ?`).get(targetSrv.id, userId)
        );
        if (!alreadyMember) {
          const canRejoin =
            targetSrv.owner_id === userId ||
            (targetSrv.is_discoverable === 1 &&
              (targetSrv.require_verified_email === 0 || isMyEmailVerified)) ||
            hasServerHistoricalEvidence(db, targetSrv.id, userId);
          if (!canRejoin) continue;

          const ins = db
            .prepare(`INSERT OR IGNORE INTO server_members (server_id, user_id) VALUES (?, ?)`)
            .run(targetSrv.id, userId);
          if (ins.changes > 0) joinedServersRestored++;
        }

        if (js.isFavorite) {
          db.prepare(`INSERT OR IGNORE INTO server_favorites (user_id, server_id) VALUES (?, ?)`).run(
            userId,
            targetSrv.id
          );
        }
        if (js.notificationLevel && js.notificationLevel !== 'all') {
          db.prepare(
            `INSERT OR IGNORE INTO server_notification_prefs (user_id, server_id, level) VALUES (?, ?, ?)`
          ).run(userId, targetSrv.id, js.notificationLevel);
        }
      }

      // 5. Restore missing authorized connected apps
      const rawApps = Array.isArray(req.body?.connectedApps) ? req.body.connectedApps.slice(0, 25) : [];
      for (const rawApp of rawApps) {
        const parsedApp = restoreConnectedAppSchema.safeParse(rawApp);
        if (!parsedApp.success) continue;
        const app = parsedApp.data;
        const normalizedKey = app.appKey.toLowerCase();
        const exists = db
          .prepare(`SELECT 1 FROM user_authorized_apps WHERE user_id = ? AND app_key = ?`)
          .get(userId, normalizedKey);
        if (!exists) {
          db.prepare(
            `INSERT OR IGNORE INTO user_authorized_apps (id, user_id, app_key, app_name, app_type, description, scopes_json, last_used_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))`
          ).run(
            `app-${crypto.randomUUID()}`,
            userId,
            normalizedKey,
            app.appName,
            app.appType,
            app.description,
            JSON.stringify(app.scopes)
          );
          appsCreated++;
        }
      }
    });

    tx();
    checkpointDb(db, 'TRUNCATE');

    if (settingsRestored || profileRestored) {
      hub.broadcastPresence(userId);
    }

    const profile = getProfileByUserId(db, userId, hub.isUserOnline, true);
    const settings = getUserSettings(db, userId);
    res.json({
      ok: true,
      restored: {
        settingsRestored,
        profileRestored,
        serversCreated,
        channelsCreated,
        rolesCreated,
        membersRestored,
        joinedServersRestored,
        appsCreated,
      },
      profile,
      settings,
    });
  });

  router.post('/sync/recover-self', requireAuth, rateLimit('sync-recover-self', 20, 60_000), (req: AuthenticatedRequest, res) => {
    const userId = req.userId!;
    const userRow = db
      .prepare(`SELECT email, email_verified FROM users WHERE id = ?`)
      .get(userId) as { email: string; email_verified: number } | undefined;

    let claimedCount = 0;
    if (userRow?.email && userRow.email_verified === 1) {
      claimedCount = claimRestoredDormantAccounts(db, userId, userRow.email.toLowerCase());
    }
    const evidenceRecovered = recoverSingleUserMembershipsFromEvidence(db, userId, {
      includeOfficialCommunity: Boolean(userRow && userRow.email_verified === 1) || userRow?.email?.toLowerCase() === FOUNDER_EMAIL,
    });
    checkpointDb(db, 'TRUNCATE');

    res.json({
      ok: true,
      claimedCount,
      evidenceRecovered,
    });
  });

  // --- SECURITY KEYS & PASSKEYS ---
  const securityKeyChallenges = new Map<string, { challenge: string; expiresAt: number }>();

  const formatSecurityKeyRow = (row: {
    id: string;
    name: string;
    key_type: string;
    credential_id: string;
    transports_json: string;
    last_used_at: string | null;
    created_at: string;
  }) => {
    let transports: string[] = [];
    try {
      const parsed = JSON.parse(row.transports_json || '[]');
      if (Array.isArray(parsed)) transports = parsed.filter((t): t is string => typeof t === 'string');
    } catch {
      transports = [];
    }
    const cid = row.credential_id || '';
    const credentialIdPreview =
      cid.length > 14 ? `${cid.slice(0, 6)}...${cid.slice(-6)}` : cid;
    return {
      id: row.id,
      name: row.name,
      keyType: (row.key_type === 'hardware_key' ? 'hardware_key' : 'passkey') as 'passkey' | 'hardware_key',
      credentialIdPreview,
      transports,
      lastUsedAt: row.last_used_at,
      createdAt: row.created_at,
    };
  };

  router.get('/auth/security-keys', requireAuth, (req: AuthenticatedRequest, res) => {
    const rows = db
      .prepare(
        `SELECT id, name, key_type, credential_id, transports_json, last_used_at, created_at
         FROM user_security_keys
         WHERE user_id = ?
         ORDER BY created_at DESC`
      )
      .all(req.userId!) as Array<{
      id: string;
      name: string;
      key_type: string;
      credential_id: string;
      transports_json: string;
      last_used_at: string | null;
      created_at: string;
    }>;

    res.json({ keys: rows.map(formatSecurityKeyRow) });
  });

  router.post('/auth/security-keys/challenge', requireAuth, rateLimit('security-key-challenge', 15, 60_000), (req: AuthenticatedRequest, res) => {
    const userId = req.userId!;
    const user = db
      .prepare(
        `SELECT u.email, p.username, p.display_name
         FROM users u
         LEFT JOIN profiles p ON p.user_id = u.id
         WHERE u.id = ?`
      )
      .get(userId) as { email: string; username: string | null; display_name: string | null } | undefined;

    if (!user) {
      res.status(404).json({ error: 'Kullanıcı bulunamadı.' });
      return;
    }

    const challenge = crypto.randomBytes(32).toString('base64url');
    securityKeyChallenges.set(userId, { challenge, expiresAt: Date.now() + 5 * 60_000 });

    const existingIds = (
      db
        .prepare(`SELECT credential_id FROM user_security_keys WHERE user_id = ?`)
        .all(userId) as Array<{ credential_id: string }>
    ).map((r) => r.credential_id);

    const hostHeader = String(req.headers['x-forwarded-host'] || req.get('host') || 'localhost').split(',')[0].trim();
    const rpId = hostHeader.split(':')[0] || 'localhost';

    res.json({
      challenge,
      rpId,
      rpName: 'ORBIT',
      user: {
        id: Buffer.from(userId, 'utf8').toString('base64url'),
        name: user.username || user.email,
        displayName: user.display_name || user.username || 'ORBIT Kullanıcısı',
      },
      excludeCredentialIds: existingIds,
    });
  });

  router.post('/auth/security-keys', requireAuth, rateLimit('security-key-create', 10, 60_000), (req: AuthenticatedRequest, res) => {
    const userId = req.userId!;
    const name = String(req.body?.name || '').trim();
    const keyType = req.body?.keyType === 'hardware_key' ? 'hardware_key' : 'passkey';
    const credentialId = String(req.body?.credentialId || '').trim();
    const publicKey = String(req.body?.publicKey || '').trim();
    const challenge = String(req.body?.challenge || '').trim();
    const rawTransports = Array.isArray(req.body?.transports) ? req.body.transports : [];
    const transports = rawTransports
      .filter((t: unknown): t is string => typeof t === 'string' && t.trim().length > 0)
      .slice(0, 6);

    if (name.length < 2 || name.length > 48) {
      res.status(400).json({ error: 'Anahtar adı 2 ile 48 karakter arasında olmalıdır.' });
      return;
    }
    if (!credentialId || credentialId.length < 8 || credentialId.length > 512) {
      res.status(400).json({ error: 'Geçerli bir kimlik bilgisi oluşturulamadı.' });
      return;
    }
    if (!publicKey || publicKey.length < 16 || publicKey.length > 4096) {
      res.status(400).json({ error: 'Geçerli bir açık anahtar verisi gerekli.' });
      return;
    }

    const pending = securityKeyChallenges.get(userId);
    if (!pending || pending.expiresAt < Date.now() || (challenge && pending.challenge !== challenge)) {
      res.status(400).json({ error: 'Güvenlik doğrulama oturumu süresi dolmuş. Lütfen tekrar deneyin.' });
      return;
    }
    securityKeyChallenges.delete(userId);

    const existingCountRow = db
      .prepare(`SELECT COUNT(*) as cnt FROM user_security_keys WHERE user_id = ?`)
      .get(userId) as { cnt: number };
    if (existingCountRow.cnt >= 10) {
      res.status(400).json({ error: 'En fazla 10 güvenlik veya geçiş anahtarı ekleyebilirsiniz.' });
      return;
    }

    const duplicate = db
      .prepare(`SELECT 1 FROM user_security_keys WHERE credential_id = ?`)
      .get(credentialId);
    if (duplicate) {
      res.status(409).json({ error: 'Bu güvenlik anahtarı zaten kayıtlı.' });
      return;
    }

    const id = crypto.randomUUID();
    db.prepare(
      `INSERT INTO user_security_keys (id, user_id, name, key_type, credential_id, public_key, transports_json)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(id, userId, name, keyType, credentialId, publicKey, JSON.stringify(transports));

    const inserted = db
      .prepare(
        `SELECT id, name, key_type, credential_id, transports_json, last_used_at, created_at
         FROM user_security_keys
         WHERE id = ?`
      )
      .get(id) as {
      id: string;
      name: string;
      key_type: string;
      credential_id: string;
      transports_json: string;
      last_used_at: string | null;
      created_at: string;
    };

    res.status(201).json({ key: formatSecurityKeyRow(inserted) });
  });

  router.patch('/auth/security-keys/:keyId', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.userId!;
    const keyId = String(req.params.keyId || '').trim();
    const name = String(req.body?.name || '').trim();
    if (name.length < 2 || name.length > 48) {
      res.status(400).json({ error: 'Anahtar adı 2 ile 48 karakter arasında olmalıdır.' });
      return;
    }
    const result = db
      .prepare(`UPDATE user_security_keys SET name = ? WHERE id = ? AND user_id = ?`)
      .run(name, keyId, userId);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Güvenlik anahtarı bulunamadı.' });
      return;
    }
    const updated = db
      .prepare(
        `SELECT id, name, key_type, credential_id, transports_json, last_used_at, created_at
         FROM user_security_keys
         WHERE id = ?`
      )
      .get(keyId) as {
      id: string;
      name: string;
      key_type: string;
      credential_id: string;
      transports_json: string;
      last_used_at: string | null;
      created_at: string;
    };
    res.json({ key: formatSecurityKeyRow(updated) });
  });

  router.delete('/auth/security-keys/:keyId', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.userId!;
    const keyId = String(req.params.keyId || '').trim();
    const result = db
      .prepare(`DELETE FROM user_security_keys WHERE id = ? AND user_id = ?`)
      .run(keyId, userId);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Güvenlik anahtarı bulunamadı.' });
      return;
    }
    res.json({ ok: true });
  });

  // --- CONNECTED APPS & INTEGRATIONS (BAĞLI UYGULAMALAR) ---
  const parseScopesJson = (raw: string): string[] => {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  };

  const authorizeAppSchema = z.object({
    appKey: z
      .string()
      .trim()
      .min(2)
      .max(64)
      .regex(/^[a-z0-9._-]+$/i, 'Geçersiz uygulama anahtarı.'),
    appName: z.string().trim().min(2).max(80),
    appType: z.enum(['orbit_integration', 'oauth_app', 'api_client']).default('oauth_app'),
    description: z.string().trim().max(240).default(''),
    scopes: z.array(z.string().trim().min(1).max(80)).min(1).max(8),
  });

  router.get('/users/me/connected-apps', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.userId!;
    const userRow = db
      .prepare(`SELECT email, google_id, password_hash FROM users WHERE id = ?`)
      .get(userId) as { email: string; google_id: string | null; password_hash: string } | undefined;

    if (!userRow) {
      res.status(404).json({ error: 'Kullanıcı bulunamadı.' });
      return;
    }

    const hasPassword = Boolean(
      userRow.password_hash &&
        userRow.password_hash !== GOOGLE_OAUTH_SENTINEL &&
        userRow.password_hash !== FOUNDER_UNCLAIMED_HASH
    );

    const appRows = db
      .prepare(
        `SELECT id, app_key, app_name, app_type, description, scopes_json, last_used_at, authorized_at
         FROM user_authorized_apps
         WHERE user_id = ?
         ORDER BY authorized_at DESC`
      )
      .all(userId) as Array<{
      id: string;
      app_key: string;
      app_name: string;
      app_type: string;
      description: string;
      scopes_json: string;
      last_used_at: string | null;
      authorized_at: string;
    }>;

    const webhookRows = db
      .prepare(
        `SELECT w.id, w.name, w.server_id, w.channel_id, w.created_at,
                s.name as server_name, c.name as channel_name
         FROM server_webhooks w
         JOIN servers s ON s.id = w.server_id
         JOIN channels c ON c.id = w.channel_id
         WHERE w.created_by = ?
         ORDER BY w.created_at DESC`
      )
      .all(userId) as Array<{
      id: string;
      name: string;
      server_id: string;
      channel_id: string;
      created_at: string;
      server_name: string;
      channel_name: string;
    }>;

    const botRows = db
      .prepare(
        `SELECT sb.server_id, sb.bot_id, sb.enabled, sb.prefix, sb.created_at,
                s.name as server_name, p.display_name as bot_name, p.username as bot_username,
                p.is_verified_bot
         FROM server_bots sb
         JOIN servers s ON s.id = sb.server_id
         JOIN profiles p ON p.user_id = sb.bot_id
         WHERE s.owner_id = ? AND sb.enabled = 1
         ORDER BY sb.created_at DESC`
      )
      .all(userId) as Array<{
      server_id: string;
      bot_id: string;
      enabled: number;
      prefix: string;
      created_at: string;
      server_name: string;
      bot_name: string;
      bot_username: string;
      is_verified_bot: number;
    }>;

    res.json({
      googleAuth: {
        connected: Boolean(userRow.google_id),
        email: userRow.email,
        hasPassword,
      },
      authorizedApps: appRows.map((row) => ({
        id: row.id,
        appKey: row.app_key,
        appName: row.app_name,
        appType: row.app_type,
        description: row.description,
        scopes: parseScopesJson(row.scopes_json),
        lastUsedAt: row.last_used_at,
        authorizedAt: row.authorized_at,
      })),
      webhooks: webhookRows.map((w) => ({
        id: w.id,
        name: w.name,
        serverId: w.server_id,
        serverName: w.server_name,
        channelId: w.channel_id,
        channelName: w.channel_name,
        createdAt: w.created_at,
      })),
      serverBots: botRows.map((b) => ({
        serverId: b.server_id,
        serverName: b.server_name,
        botId: b.bot_id,
        botName: b.bot_name,
        botUsername: b.bot_username,
        isVerified: b.is_verified_bot === 1,
        prefix: b.prefix,
        createdAt: b.created_at,
      })),
    });
  });

  router.post('/users/me/connected-apps', requireAuth, rateLimit('connected-app-auth', 15, 60_000), (req: AuthenticatedRequest, res) => {
    const parsed = authorizeAppSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Geçersiz uygulama bilgisi.' });
      return;
    }
    const userId = req.userId!;
    const { appKey, appName, appType, description, scopes } = parsed.data;
    const normalizedKey = appKey.toLowerCase();

    const existing = db
      .prepare(`SELECT id FROM user_authorized_apps WHERE user_id = ? AND app_key = ?`)
      .get(userId, normalizedKey) as { id: string } | undefined;

    const appId = existing?.id || `app-${crypto.randomUUID()}`;
    db.prepare(
      `INSERT INTO user_authorized_apps (id, user_id, app_key, app_name, app_type, description, scopes_json, last_used_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT(user_id, app_key) DO UPDATE SET
         app_name = excluded.app_name,
         app_type = excluded.app_type,
         description = excluded.description,
         scopes_json = excluded.scopes_json,
         last_used_at = datetime('now')`
    ).run(appId, userId, normalizedKey, appName, appType, description, JSON.stringify(scopes));
    checkpointDb(db, 'TRUNCATE');

    const saved = db
      .prepare(
        `SELECT id, app_key, app_name, app_type, description, scopes_json, last_used_at, authorized_at
         FROM user_authorized_apps
         WHERE id = ?`
      )
      .get(appId) as {
      id: string;
      app_key: string;
      app_name: string;
      app_type: string;
      description: string;
      scopes_json: string;
      last_used_at: string | null;
      authorized_at: string;
    };

    res.status(existing ? 200 : 201).json({
      app: {
        id: saved.id,
        appKey: saved.app_key,
        appName: saved.app_name,
        appType: saved.app_type,
        description: saved.description,
        scopes: parseScopesJson(saved.scopes_json),
        lastUsedAt: saved.last_used_at,
        authorizedAt: saved.authorized_at,
      },
    });
  });

  router.delete('/users/me/connected-apps/google', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.userId!;
    const userRow = db
      .prepare(`SELECT google_id, password_hash FROM users WHERE id = ?`)
      .get(userId) as { google_id: string | null; password_hash: string } | undefined;

    if (!userRow) {
      res.status(404).json({ error: 'Kullanıcı bulunamadı.' });
      return;
    }
    if (!userRow.google_id) {
      res.status(400).json({ error: 'Bağlı bir Google hesabı bulunmuyor.' });
      return;
    }
    const hasPassword = Boolean(
      userRow.password_hash &&
        userRow.password_hash !== GOOGLE_OAUTH_SENTINEL &&
        userRow.password_hash !== FOUNDER_UNCLAIMED_HASH
    );
    if (!hasPassword) {
      res.status(400).json({
        error: 'Hesabına erişimi kaybetmemek için Google bağlantısını kaldırmadan önce bir şifre oluşturmalısın.',
      });
      return;
    }

    db.prepare(`UPDATE users SET google_id = NULL WHERE id = ?`).run(userId);
    checkpointDb(db, 'TRUNCATE');
    res.json({ ok: true });
  });

  router.delete('/users/me/connected-apps/webhooks/:webhookId', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.userId!;
    const webhookId = String(req.params.webhookId || '').trim();
    const result = db
      .prepare(`DELETE FROM server_webhooks WHERE id = ? AND created_by = ?`)
      .run(webhookId, userId);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Webhook entegrasyonu bulunamadı.' });
      return;
    }
    checkpointDb(db, 'TRUNCATE');
    res.json({ ok: true });
  });

  router.delete('/users/me/connected-apps/:appId', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.userId!;
    const appId = String(req.params.appId || '').trim();
    const result = db
      .prepare(`DELETE FROM user_authorized_apps WHERE id = ? AND user_id = ?`)
      .run(appId, userId);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Yetkili uygulama bulunamadı.' });
      return;
    }
    checkpointDb(db, 'TRUNCATE');
    res.json({ ok: true });
  });

  return router;
}
