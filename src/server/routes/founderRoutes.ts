import fs from 'node:fs';
import crypto from 'node:crypto';
import { Router } from 'express';
import type Database from 'better-sqlite3';
import { z } from 'zod';
import { checkpointDb, createSafeBackup, getActiveDbPath, listBackups } from '../../db/database.ts';
import { ALL_SERVER_OFFICIAL_BADGE_KEYS, type ServerOfficialBadgeKey } from '../../shared/badges.ts';
import {
  createAuthMiddleware,
  FOUNDER_EMAIL,
  getProfileByUserId,
  grantBadge,
  isKnownBadgeKey,
  recordFounderAuditLog,
  requireFounder,
  revokeBadge,
  type AuthenticatedRequest,
} from '../auth.ts';
import { createNotification } from '../helpers.ts';
import { recoverServerMembershipsFromEvidence } from '../recovery.ts';
import { adminAdjustUserOrbs, getFounderEconomyOverview, listMarketProductsForUser } from '../economy.ts';
import { getUserAchievementsPayload, upsertAchievementProgress } from '../gamification.ts';
import type { OrbitRealtimeHub } from '../ws.ts';
import {
  BUILTIN_RELEASES,
  ORBIT_BUILD_TAG,
  ORBIT_CODE_VERSION,
  compareVersions,
  normalizeHighlightCategory,
} from '../../shared/releases.ts';
import type { PlatformReleaseHighlight, PlatformReleaseNote } from '../../shared/types.ts';

const updatePlatformSettingsSchema = z.object({
  maintenanceMode: z.boolean().optional(),
  maintenanceMessage: z.string().trim().min(5).max(500).optional(),
  appVersion: z.string().trim().min(1).max(32).optional(),
  minSupportedVersion: z.string().trim().min(1).max(32).optional(),
  novaTrialEnabled: z.boolean().optional(),
  novaTrialDays: z.number().int().min(1).max(90).optional(),
  novaMonthlyPriceLabel: z.string().trim().min(1).max(40).optional(),
  novaYearlyPriceLabel: z.string().trim().min(1).max(40).optional(),
  novaCheckoutNote: z.string().trim().max(400).optional(),
});

const createAnnouncementSchema = z.object({
  title: z.string().trim().min(2).max(120),
  body: z.string().trim().min(2).max(800),
  severity: z.enum(['info', 'warning', 'success', 'critical']).default('info'),
  isActive: z.boolean().default(true),
  endsAt: z.string().nullable().optional(),
});

const createCampaignSchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(300).default(''),
  requiredInvites: z.number().int().min(1).max(500),
  rewardType: z.enum(['nova_trial', 'badge', 'xp']),
  rewardValue: z.string().trim().min(1).max(80),
  trialDays: z.number().int().min(0).max(90).default(0),
  isActive: z.boolean().default(true),
});

const createReleaseSchema = z.object({
  version: z.string().trim().min(1).max(32),
  title: z.string().trim().min(2).max(140),
  summary: z.string().trim().min(2).max(600),
  highlights: z
    .array(
      z.object({
        category: z.string().trim().max(24).default('feature'),
        title: z.string().trim().min(1).max(120),
        description: z.string().trim().max(400).default(''),
      })
    )
    .min(1)
    .max(12),
  isActive: z.boolean().default(true),
  bumpAppVersion: z.boolean().default(true),
});

function parseHighlightsJson(raw: string | null | undefined): PlatformReleaseHighlight[] {
  try {
    const arr = JSON.parse(raw || '[]');
    if (!Array.isArray(arr)) return [];
    return arr
      .filter((item) => item && typeof item.title === 'string' && item.title.trim())
      .slice(0, 12)
      .map((item) => ({
        category: normalizeHighlightCategory(String(item.category || 'feature')),
        title: String(item.title).trim().slice(0, 120),
        description: String(item.description || '').trim().slice(0, 400),
      }));
  } catch {
    return [];
  }
}

export function getPlatformStatusPayload(db: Database.Database) {
  const row = db
    .prepare(`SELECT * FROM platform_settings WHERE id = 'default'`)
    .get() as
    | {
        maintenance_mode: number;
        maintenance_message: string;
        app_version: string;
        min_supported_version: string;
        nova_trial_enabled: number;
        nova_trial_days: number;
        nova_monthly_price_label: string;
        nova_yearly_price_label: string;
        nova_checkout_note: string;
        updated_at: string;
      }
    | undefined;

  const announcements = db
    .prepare(
      `SELECT * FROM platform_announcements
       WHERE is_active = 1
         AND (ends_at IS NULL OR ends_at > datetime('now'))
       ORDER BY created_at DESC LIMIT 10`
    )
    .all() as Array<{
    id: string;
    title: string;
    body: string;
    severity: 'info' | 'warning' | 'success' | 'critical';
    is_active: number;
    starts_at: string | null;
    ends_at: string | null;
    created_at: string;
  }>;

  let dbReleaseRows: Array<{
    id: string;
    version: string;
    title: string;
    summary: string;
    highlights_json: string;
    is_active: number;
    created_at: string;
  }> = [];
  try {
    dbReleaseRows = db
      .prepare(
        `SELECT id, version, title, summary, highlights_json, is_active, created_at
         FROM platform_releases
         WHERE is_active = 1
         ORDER BY created_at DESC LIMIT 20`
      )
      .all() as typeof dbReleaseRows;
  } catch {
    dbReleaseRows = [];
  }

  const releaseByVersion = new Map<string, PlatformReleaseNote>();
  for (const r of dbReleaseRows) {
    releaseByVersion.set(r.version, {
      id: r.id,
      version: r.version,
      title: r.title,
      summary: r.summary,
      highlights: parseHighlightsJson(r.highlights_json),
      isActive: r.is_active === 1,
      isBuiltin: false,
      createdAt: r.created_at,
    });
  }
  for (const b of BUILTIN_RELEASES) {
    if (!releaseByVersion.has(b.version)) {
      releaseByVersion.set(b.version, b);
    }
  }

  const releases = Array.from(releaseByVersion.values())
    .sort((a, b) => {
      const cmp = compareVersions(b.version, a.version);
      if (cmp !== 0) return cmp;
      return String(b.createdAt).localeCompare(String(a.createdAt));
    })
    .slice(0, 12);

  const dbVersion = row?.app_version || ORBIT_CODE_VERSION;
  const resolvedAppVersion =
    compareVersions(dbVersion, ORBIT_CODE_VERSION) >= 0 ? dbVersion : ORBIT_CODE_VERSION;

  return {
    maintenanceMode: row?.maintenance_mode === 1,
    maintenanceMessage:
      row?.maintenance_message ||
      'ORBIT şu anda planlı bakım çalışmasından geçiyor. Kısa süre içinde geri döneceğiz.',
    appVersion: resolvedAppVersion,
    buildTag: ORBIT_BUILD_TAG,
    minSupportedVersion: row?.min_supported_version || '2.0.0',
    novaTrialEnabled: (row?.nova_trial_enabled ?? 1) === 1,
    novaTrialDays: row?.nova_trial_days ?? 30,
    novaMonthlyPriceLabel: row?.nova_monthly_price_label || '₺99,90 / ay',
    novaYearlyPriceLabel: row?.nova_yearly_price_label || '₺999,90 / yıl',
    novaCheckoutNote: row?.nova_checkout_note || '',
    updatedAt: row?.updated_at || new Date().toISOString(),
    latestRelease: releases[0] || null,
    releases,
    announcements: announcements.map((a) => ({
      id: a.id,
      title: a.title,
      body: a.body,
      severity: a.severity,
      isActive: a.is_active === 1,
      startsAt: a.starts_at,
      endsAt: a.ends_at,
      createdAt: a.created_at,
    })),
  };
}

export function createFounderRoutes(db: Database.Database, hub: OrbitRealtimeHub): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(db);
  const founderOnly = requireFounder(db);

  router.use('/founder', requireAuth, founderOnly);

  // --- OVERVIEW & LOGS ---
  router.get('/founder/overview', (_req: AuthenticatedRequest, res) => {
    const totalUsers = (
      db.prepare(`SELECT COUNT(*) as cnt FROM users WHERE COALESCE(deleted, 0) = 0`).get() as { cnt: number }
    ).cnt;
    const activeSessions = (
      db.prepare(`SELECT COUNT(*) as cnt FROM sessions WHERE expires_at > datetime('now')`).get() as { cnt: number }
    ).cnt;
    const totalServers = (
      db.prepare(`SELECT COUNT(*) as cnt FROM servers WHERE COALESCE(deleted, 0) = 0`).get() as { cnt: number }
    ).cnt;
    const totalMessages = (
      db.prepare(`SELECT COUNT(*) as cnt FROM messages WHERE deleted_at IS NULL`).get() as { cnt: number }
    ).cnt;
    const totalDirectMessages = (
      db.prepare(`SELECT COUNT(*) as cnt FROM direct_messages WHERE deleted_at IS NULL`).get() as { cnt: number }
    ).cnt;
    const activeVoiceSessions = (db.prepare(`SELECT COUNT(*) as cnt FROM voice_sessions`).get() as { cnt: number }).cnt;
    const activeNovaUsers = (
      db
        .prepare(
          `SELECT COUNT(*) as cnt FROM profiles
           WHERE nitro_tier = 'nitro' AND (nitro_expires_at IS NULL OR nitro_expires_at > datetime('now'))`
        )
        .get() as { cnt: number }
    ).cnt;
    const openReports = (
      db.prepare(`SELECT COUNT(*) as cnt FROM user_reports WHERE status IN ('open', 'pending')`).get() as { cnt: number }
    ).cnt;
    const openTickets = (
      db.prepare(`SELECT COUNT(*) as cnt FROM support_tickets WHERE status IN ('open', 'in_review')`).get() as {
        cnt: number;
      }
    ).cnt;
    const recentErrorsCount = (
      db
        .prepare(`SELECT COUNT(*) as cnt FROM system_error_logs WHERE created_at >= datetime('now', '-24 hours')`)
        .get() as { cnt: number }
    ).cnt;
    const verifiedReferrals = (
      db.prepare(`SELECT COUNT(*) as cnt FROM referral_redemptions WHERE status = 'verified'`).get() as { cnt: number }
    ).cnt;

    const auditRows = db
      .prepare(
        `SELECT l.*, COALESCE(p.display_name, 'Kurucu') as founder_name
         FROM founder_audit_logs l
         LEFT JOIN profiles p ON p.user_id = l.founder_user_id
         ORDER BY l.created_at DESC LIMIT 40`
      )
      .all() as Array<{
      id: string;
      founder_user_id: string;
      founder_name: string;
      action: string;
      target_type: string;
      target_id: string | null;
      details_json: string;
      created_at: string;
    }>;

    const errorRows = db
      .prepare(`SELECT * FROM system_error_logs ORDER BY created_at DESC LIMIT 40`)
      .all() as Array<{
      id: string;
      route: string;
      method: string;
      status_code: number;
      message: string;
      user_id: string | null;
      created_at: string;
    }>;

    res.json({
      totalUsers,
      activeSessions,
      totalServers,
      totalMessages,
      totalDirectMessages,
      activeVoiceSessions,
      activeNovaUsers,
      openReports,
      openTickets,
      recentErrorsCount,
      verifiedReferrals,
      settings: getPlatformStatusPayload(db),
      recentAuditLogs: auditRows.map((a) => {
        let details: Record<string, unknown> = {};
        try {
          details = JSON.parse(a.details_json || '{}');
        } catch {
          details = {};
        }
        return {
          id: a.id,
          founderUserId: a.founder_user_id,
          founderName: a.founder_name,
          action: a.action,
          targetType: a.target_type,
          targetId: a.target_id,
          details,
          createdAt: a.created_at,
        };
      }),
      recentErrors: errorRows.map((e) => ({
        id: e.id,
        route: e.route,
        method: e.method,
        statusCode: e.status_code,
        message: e.message,
        userId: e.user_id,
        createdAt: e.created_at,
      })),
    });
  });

  // --- PLATFORM SETTINGS & MAINTENANCE ---
  router.get('/founder/settings', (_req, res) => {
    res.json({ settings: getPlatformStatusPayload(db) });
  });

  router.patch('/founder/settings', (req: AuthenticatedRequest, res) => {
    const parsed = updatePlatformSettingsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Geçersiz platform ayarı.' });
      return;
    }

    const current = getPlatformStatusPayload(db);
    const d = parsed.data;

    db.prepare(
      `UPDATE platform_settings SET
        maintenance_mode = ?,
        maintenance_message = ?,
        app_version = ?,
        min_supported_version = ?,
        nova_trial_enabled = ?,
        nova_trial_days = ?,
        nova_monthly_price_label = ?,
        nova_yearly_price_label = ?,
        nova_checkout_note = ?,
        updated_at = datetime('now')
       WHERE id = 'default'`
    ).run(
      (d.maintenanceMode ?? current.maintenanceMode) ? 1 : 0,
      d.maintenanceMessage ?? current.maintenanceMessage,
      d.appVersion ?? current.appVersion,
      d.minSupportedVersion ?? current.minSupportedVersion,
      (d.novaTrialEnabled ?? current.novaTrialEnabled) ? 1 : 0,
      d.novaTrialDays ?? current.novaTrialDays,
      d.novaMonthlyPriceLabel ?? current.novaMonthlyPriceLabel,
      d.novaYearlyPriceLabel ?? current.novaYearlyPriceLabel,
      d.novaCheckoutNote ?? current.novaCheckoutNote
    );

    const next = getPlatformStatusPayload(db);
    recordFounderAuditLog(db, req.userId!, 'PLATFORM_SETTINGS_UPDATED', 'platform_settings', 'default', d, req.ip);
    hub.broadcastAll({ type: 'platform:updated', payload: next });
    res.json({ settings: next });
  });

  // --- ANNOUNCEMENTS ---
  router.get('/founder/announcements', (_req, res) => {
    const rows = db
      .prepare(`SELECT * FROM platform_announcements ORDER BY created_at DESC LIMIT 50`)
      .all() as Array<{
      id: string;
      title: string;
      body: string;
      severity: 'info' | 'warning' | 'success' | 'critical';
      is_active: number;
      starts_at: string | null;
      ends_at: string | null;
      created_at: string;
    }>;

    res.json({
      announcements: rows.map((a) => ({
        id: a.id,
        title: a.title,
        body: a.body,
        severity: a.severity,
        isActive: a.is_active === 1,
        startsAt: a.starts_at,
        endsAt: a.ends_at,
        createdAt: a.created_at,
      })),
    });
  });

  router.post('/founder/announcements', (req: AuthenticatedRequest, res) => {
    const parsed = createAnnouncementSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Geçersiz duyuru verisi.' });
      return;
    }

    const id = crypto.randomUUID();
    db.prepare(
      `INSERT INTO platform_announcements (id, title, body, severity, is_active, ends_at, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      parsed.data.title,
      parsed.data.body,
      parsed.data.severity,
      parsed.data.isActive ? 1 : 0,
      parsed.data.endsAt || null,
      req.userId!
    );

    recordFounderAuditLog(db, req.userId!, 'ANNOUNCEMENT_CREATED', 'announcement', id, { title: parsed.data.title }, req.ip);
    hub.broadcastAll({ type: 'platform:updated', payload: getPlatformStatusPayload(db) });
    res.status(201).json({ ok: true, id });
  });

  router.patch('/founder/announcements/:id', (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id);
    const isActive = req.body?.isActive !== undefined ? (req.body.isActive ? 1 : 0) : null;
    if (isActive !== null) {
      db.prepare(`UPDATE platform_announcements SET is_active = ? WHERE id = ?`).run(isActive, id);
    }
    recordFounderAuditLog(db, req.userId!, 'ANNOUNCEMENT_UPDATED', 'announcement', id, { isActive }, req.ip);
    hub.broadcastAll({ type: 'platform:updated', payload: getPlatformStatusPayload(db) });
    res.json({ ok: true });
  });

  router.delete('/founder/announcements/:id', (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id);
    db.prepare(`DELETE FROM platform_announcements WHERE id = ?`).run(id);
    recordFounderAuditLog(db, req.userId!, 'ANNOUNCEMENT_DELETED', 'announcement', id, {}, req.ip);
    hub.broadcastAll({ type: 'platform:updated', payload: getPlatformStatusPayload(db) });
    res.json({ ok: true });
  });

  // --- RELEASES & CHANGELOG ---
  router.get('/founder/releases', (_req, res) => {
    const dbRows = db
      .prepare(`SELECT id, version, title, summary, highlights_json, is_active, created_at FROM platform_releases ORDER BY created_at DESC LIMIT 40`)
      .all() as Array<{
      id: string;
      version: string;
      title: string;
      summary: string;
      highlights_json: string;
      is_active: number;
      created_at: string;
    }>;

    const status = getPlatformStatusPayload(db);
    res.json({
      dbReleases: dbRows.map((r) => ({
        id: r.id,
        version: r.version,
        title: r.title,
        summary: r.summary,
        highlights: parseHighlightsJson(r.highlights_json),
        isActive: r.is_active === 1,
        isBuiltin: false,
        createdAt: r.created_at,
      })),
      releases: status.releases,
      appVersion: status.appVersion,
      buildTag: status.buildTag,
    });
  });

  router.post('/founder/releases', (req: AuthenticatedRequest, res) => {
    const parsed = createReleaseSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Geçersiz sürüm notu verisi.' });
      return;
    }

    const d = parsed.data;
    const id = `rel-${crypto.randomUUID().slice(0, 8)}`;
    const normalizedHighlights: PlatformReleaseHighlight[] = d.highlights.map((h) => ({
      category: normalizeHighlightCategory(h.category),
      title: h.title,
      description: h.description,
    }));

    const tx = db.transaction(() => {
      db.prepare(
        `INSERT INTO platform_releases (id, version, title, summary, highlights_json, is_active, published_by)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        d.version,
        d.title,
        d.summary,
        JSON.stringify(normalizedHighlights),
        d.isActive ? 1 : 0,
        req.userId!
      );

      if (d.bumpAppVersion) {
        db.prepare(
          `UPDATE platform_settings SET app_version = ?, updated_at = datetime('now') WHERE id = 'default'`
        ).run(d.version);
      }
    });
    tx();

    const next = getPlatformStatusPayload(db);
    recordFounderAuditLog(
      db,
      req.userId!,
      'PLATFORM_RELEASE_PUBLISHED',
      'platform_release',
      id,
      { version: d.version, title: d.title, bumpAppVersion: d.bumpAppVersion },
      req.ip
    );
    hub.broadcastAll({ type: 'platform:updated', payload: next });
    res.status(201).json({ ok: true, id, settings: next });
  });

  router.delete('/founder/releases/:id', (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id);
    const existing = db.prepare(`SELECT id, version FROM platform_releases WHERE id = ?`).get(id) as
      | { id: string; version: string }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Sürüm kaydı bulunamadı.' });
      return;
    }
    db.prepare(`DELETE FROM platform_releases WHERE id = ?`).run(id);
    const next = getPlatformStatusPayload(db);
    recordFounderAuditLog(
      db,
      req.userId!,
      'PLATFORM_RELEASE_DELETED',
      'platform_release',
      id,
      { version: existing.version },
      req.ip
    );
    hub.broadcastAll({ type: 'platform:updated', payload: next });
    res.json({ ok: true, settings: next });
  });

  // --- USER MANAGEMENT ---
  router.get('/founder/users', (req, res) => {
    const q = String(req.query.q || '').trim();
    const rows = db
      .prepare(
        `SELECT u.id, u.email, u.email_verified, COALESCE(u.is_disabled, 0) as is_disabled, u.created_at,
                p.username, p.discriminator, p.display_name, p.avatar_url, p.nitro_tier, p.nitro_expires_at, p.xp, COALESCE(p.is_bot, 0) as is_bot
         FROM users u
         JOIN profiles p ON p.user_id = u.id
         WHERE COALESCE(u.deleted, 0) = 0 AND (? = '' OR u.email LIKE ? OR p.username LIKE ? OR p.display_name LIKE ? OR u.id = ?)
         ORDER BY u.created_at DESC
         LIMIT 60`
      )
      .all(q, `%${q}%`, `%${q}%`, `%${q}%`, q) as Array<{
      id: string;
      email: string;
      email_verified: number;
      is_disabled: number;
      created_at: string;
      username: string;
      discriminator: string;
      display_name: string;
      avatar_url: string | null;
      nitro_tier: 'none' | 'nitro';
      nitro_expires_at: string | null;
      xp: number;
      is_bot: number;
    }>;

    res.json({
      users: rows.map((u) => {
        const badgeRows = db
          .prepare(`SELECT badge_key FROM user_badges WHERE user_id = ?`)
          .all(u.id) as Array<{ badge_key: string }>;
        return {
          userId: u.id,
          email: u.email,
          emailVerified: u.email_verified === 1,
          isDisabled: u.is_disabled === 1,
          isFounder: u.email.toLowerCase() === FOUNDER_EMAIL,
          isBot: u.is_bot === 1,
          username: u.username,
          discriminator: u.discriminator,
          displayName: u.display_name,
          avatarUrl: u.avatar_url,
          nitroTier: u.nitro_tier,
          nitroExpiresAt: u.nitro_expires_at,
          xp: u.xp || 0,
          badges: badgeRows.map((b) => b.badge_key),
          createdAt: u.created_at,
        };
      }),
    });
  });

  router.post('/founder/users/:id/disable', (req: AuthenticatedRequest, res) => {
    const targetId = String(req.params.id);
    const target = db.prepare(`SELECT email FROM users WHERE id = ?`).get(targetId) as { email: string } | undefined;
    if (!target) {
      res.status(404).json({ error: 'Kullanıcı bulunamadı.' });
      return;
    }
    if (target.email.toLowerCase() === FOUNDER_EMAIL || targetId === req.userId) {
      res.status(400).json({ error: 'Kurucu hesabı devre dışı bırakılamaz.' });
      return;
    }

    const tx = db.transaction(() => {
      db.prepare(`UPDATE users SET is_disabled = 1, disabled_at = datetime('now') WHERE id = ?`).run(targetId);
      db.prepare(`DELETE FROM sessions WHERE user_id = ?`).run(targetId);
    });
    tx();
    recordFounderAuditLog(db, req.userId!, 'USER_DISABLED', 'user', targetId, { email: target.email }, req.ip);
    hub.broadcastPresence(targetId);
    res.json({ ok: true });
  });

  router.post('/founder/users/:id/enable', (req: AuthenticatedRequest, res) => {
    const targetId = String(req.params.id);
    db.prepare(`UPDATE users SET is_disabled = 0, disabled_at = NULL WHERE id = ?`).run(targetId);
    recordFounderAuditLog(db, req.userId!, 'USER_ENABLED', 'user', targetId, {}, req.ip);
    hub.broadcastPresence(targetId);
    res.json({ ok: true });
  });

  router.post('/founder/users/:id/nova', (req: AuthenticatedRequest, res) => {
    const targetId = String(req.params.id);
    const action = req.body?.action === 'revoke' ? 'revoke' : 'grant';
    const days = Math.min(Math.max(Number(req.body?.days) || 30, 1), 3650);

    const target = db.prepare(`SELECT email FROM users WHERE id = ?`).get(targetId) as { email: string } | undefined;
    if (!target) {
      res.status(404).json({ error: 'Kullanıcı bulunamadı.' });
      return;
    }

    if (action === 'revoke') {
      if (target.email.toLowerCase() === FOUNDER_EMAIL) {
        res.status(400).json({ error: 'Kurucu Orbit Nova erişimi kaldırılamaz.' });
        return;
      }
      db.prepare(`UPDATE profiles SET nitro_tier = 'none', nitro_expires_at = NULL WHERE user_id = ?`).run(targetId);
      revokeBadge(db, targetId, 'orbit_nitro');
      recordFounderAuditLog(db, req.userId!, 'NOVA_REVOKED', 'user', targetId, {}, req.ip);
    } else {
      const expiresAt = new Date(Date.now() + days * 86_400_000).toISOString();
      db.prepare(`UPDATE profiles SET nitro_tier = 'nitro', nitro_expires_at = ? WHERE user_id = ?`).run(
        expiresAt,
        targetId
      );
      grantBadge(db, targetId, 'orbit_nitro');
      recordFounderAuditLog(db, req.userId!, 'NOVA_GRANTED', 'user', targetId, { days, expiresAt }, req.ip);
    }

    hub.broadcastPresence(targetId);
    res.json({ ok: true, profile: getProfileByUserId(db, targetId, hub.isUserOnline, false) });
  });

  router.post('/founder/users/:id/badges', (req: AuthenticatedRequest, res) => {
    const targetId = String(req.params.id);
    const badgeKey = String(req.body?.badgeKey || '').trim();
    const action = req.body?.action === 'revoke' ? 'revoke' : 'grant';
    if (!badgeKey || !isKnownBadgeKey(db, badgeKey)) {
      res.status(400).json({ error: 'Geçersiz rozet anahtarı.' });
      return;
    }
    if (action === 'revoke') {
      if (badgeKey === 'platform_founder' && targetId === req.userId) {
        res.status(400).json({ error: 'Kurucu rozeti kaldırılamaz.' });
        return;
      }
      revokeBadge(db, targetId, badgeKey);
    } else {
      grantBadge(db, targetId, badgeKey);
    }
    recordFounderAuditLog(db, req.userId!, `BADGE_${action.toUpperCase()}`, 'user', targetId, { badgeKey }, req.ip);
    hub.broadcastPresence(targetId);
    res.json({ ok: true });
  });

  // --- SERVER MANAGEMENT ---
  router.get('/founder/servers', (req, res) => {
    const q = String(req.query.q || '').trim();
    const rows = db
      .prepare(
        `SELECT s.id, s.name, s.description, s.icon_url, s.owner_id, s.is_discoverable,
                COALESCE(s.official_badge_key, 'none') as official_badge_key,
                COALESCE(s.is_suspended, 0) as is_suspended,
                s.suspended_reason, s.created_at,
                p.display_name as owner_name, p.username as owner_username,
                (SELECT COUNT(*) FROM server_members WHERE server_id = s.id) as member_count,
                (SELECT COUNT(*) FROM server_boosts WHERE server_id = s.id) as boost_count
         FROM servers s
         LEFT JOIN profiles p ON p.user_id = s.owner_id
         WHERE COALESCE(s.deleted, 0) = 0 AND (? = '' OR s.name LIKE ? OR s.id = ?)
         ORDER BY s.created_at DESC
         LIMIT 60`
      )
      .all(q, `%${q}%`, q) as Array<{
      id: string;
      name: string;
      description: string;
      icon_url: string | null;
      owner_id: string;
      owner_name: string | null;
      owner_username: string | null;
      is_discoverable: number;
      official_badge_key: ServerOfficialBadgeKey;
      is_suspended: number;
      suspended_reason: string | null;
      member_count: number;
      boost_count: number;
      created_at: string;
    }>;

    res.json({
      servers: rows.map((s) => ({
        id: s.id,
        name: s.name,
        description: s.description,
        iconUrl: s.icon_url,
        ownerId: s.owner_id,
        ownerName: s.owner_name || 'Bilinmiyor',
        ownerUsername: s.owner_username || '',
        isDiscoverable: s.is_discoverable === 1,
        officialBadgeKey: s.official_badge_key,
        isSuspended: s.is_suspended === 1,
        suspendedReason: s.suspended_reason || '',
        memberCount: s.member_count,
        boostCount: s.boost_count,
        createdAt: s.created_at,
      })),
    });
  });

  router.patch('/founder/servers/:id', (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.id);
    const exists = db.prepare(`SELECT id FROM servers WHERE id = ? AND COALESCE(deleted, 0) = 0`).get(serverId);
    if (!exists) {
      res.status(404).json({ error: 'Sunucu bulunamadı.' });
      return;
    }

    const updates: string[] = [];
    const params: unknown[] = [];

    if (typeof req.body?.officialBadgeKey === 'string') {
      const badgeKey = req.body.officialBadgeKey as ServerOfficialBadgeKey;
      if (!ALL_SERVER_OFFICIAL_BADGE_KEYS.includes(badgeKey)) {
        res.status(400).json({ error: 'Geçersiz resmi sunucu rozeti.' });
        return;
      }
      updates.push('official_badge_key = ?');
      params.push(badgeKey);
    }

    if (typeof req.body?.isDiscoverable === 'boolean') {
      updates.push('is_discoverable = ?');
      params.push(req.body.isDiscoverable ? 1 : 0);
    }

    if (typeof req.body?.isSuspended === 'boolean') {
      updates.push('is_suspended = ?');
      params.push(req.body.isSuspended ? 1 : 0);
      updates.push('suspended_reason = ?');
      params.push(req.body.isSuspended ? String(req.body?.suspendedReason || 'Platform kuralları ihlali').slice(0, 240) : null);
    }

    if (updates.length > 0) {
      db.prepare(`UPDATE servers SET ${updates.join(', ')} WHERE id = ?`).run(...params, serverId);
      recordFounderAuditLog(db, req.userId!, 'SERVER_UPDATED', 'server', serverId, req.body || {}, req.ip);
      hub.sendToRoom(`server:${serverId}`, { type: 'server:updated', payload: { serverId } });
    }

    res.json({ ok: true });
  });

  router.delete('/founder/servers/:id', (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.id);
    const row = db
      .prepare(`SELECT name FROM servers WHERE id = ? AND COALESCE(deleted, 0) = 0`)
      .get(serverId) as { name: string } | undefined;
    if (!row) {
      res.status(404).json({ error: 'Sunucu bulunamadı.' });
      return;
    }
    const tx = db.transaction(() => {
      db.prepare(
        `UPDATE servers SET deleted = 1, deleted_at = datetime('now'), deleted_by = ? WHERE id = ?`
      ).run(req.userId!, serverId);
      db.prepare(
        `UPDATE channels
         SET deleted = 1, deleted_at = COALESCE(deleted_at, datetime('now')), deleted_by = COALESCE(deleted_by, ?)
         WHERE server_id = ? AND COALESCE(deleted, 0) = 0`
      ).run(req.userId!, serverId);
    });
    tx();
    recordFounderAuditLog(db, req.userId!, 'SERVER_DELETED', 'server', serverId, { name: row.name }, req.ip);
    hub.sendToRoom(`server:${serverId}`, { type: 'server:deleted', payload: { serverId } });
    res.json({ ok: true });
  });

  router.post('/founder/servers/:id/recover-members', (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.id);
    const srv = db
      .prepare(`SELECT id, owner_id, name FROM servers WHERE id = ? AND COALESCE(deleted, 0) = 0`)
      .get(serverId) as { id: string; owner_id: string; name: string } | undefined;
    if (!srv) {
      res.status(404).json({ error: 'Sunucu bulunamadı.' });
      return;
    }

    const includeAllActiveUsers =
      typeof req.body?.includeAllActiveUsers === 'boolean'
        ? req.body.includeAllActiveUsers
        : serverId === 'srv-orbit-official';

    const result = recoverServerMembershipsFromEvidence(db, {
      targetServerId: serverId,
      includeAllActiveUsersInOfficial: includeAllActiveUsers,
    });
    const recoveredCount = result.recoveredCount;
    const totalMembers = (
      db.prepare(`SELECT COUNT(*) as cnt FROM server_members WHERE server_id = ?`).get(serverId) as { cnt: number }
    ).cnt;

    checkpointDb(db, 'TRUNCATE');
    recordFounderAuditLog(
      db,
      req.userId!,
      'SERVER_MEMBERS_RECOVERED',
      'server',
      serverId,
      { serverName: srv.name, recoveredCount, totalMembers, includeAllActiveUsers },
      req.ip
    );
    hub.sendToRoom(`server:${serverId}`, { type: 'server:updated', payload: { serverId } });
    hub.sendToRoom(`server:${serverId}`, { type: 'member:updated', payload: { serverId } });
    res.json({ ok: true, recoveredCount, totalMembers });
  });

  router.post('/founder/recover-all', (req: AuthenticatedRequest, res) => {
    const result = recoverServerMembershipsFromEvidence(db, {
      includeAllActiveUsersInOfficial: true,
    });
    checkpointDb(db, 'TRUNCATE');
    recordFounderAuditLog(
      db,
      req.userId!,
      'ALL_SERVER_MEMBERS_RECOVERED',
      'platform',
      'all_servers',
      { recoveredCount: result.recoveredCount, serversChecked: result.serversChecked },
      req.ip
    );
    const allServers = db.prepare(`SELECT id FROM servers WHERE COALESCE(deleted, 0) = 0`).all() as Array<{ id: string }>;
    for (const s of allServers) {
      hub.sendToRoom(`server:${s.id}`, { type: 'server:updated', payload: { serverId: s.id } });
      hub.sendToRoom(`server:${s.id}`, { type: 'member:updated', payload: { serverId: s.id } });
    }
    res.json({ ok: true, recoveredCount: result.recoveredCount, serversChecked: result.serversChecked });
  });

  // --- MODERATION REPORTS ---
  router.get('/founder/reports', (_req, res) => {
    const rows = db
      .prepare(
        `SELECT r.*, p.display_name as reporter_name, s.name as server_name
         FROM user_reports r
         LEFT JOIN profiles p ON p.user_id = r.reporter_id
         LEFT JOIN servers s ON s.id = r.server_id
         ORDER BY r.created_at DESC LIMIT 80`
      )
      .all() as Array<{
      id: string;
      reporter_id: string;
      reporter_name: string | null;
      target_type: string;
      target_id: string;
      server_id: string | null;
      server_name: string | null;
      reason: string;
      status: string;
      created_at: string;
    }>;

    res.json({
      reports: rows.map((r) => ({
        id: r.id,
        reporterId: r.reporter_id,
        reporterName: r.reporter_name || 'Bilinmiyor',
        targetType: r.target_type,
        targetId: r.target_id,
        serverId: r.server_id,
        serverName: r.server_name,
        reason: r.reason,
        status: r.status,
        createdAt: r.created_at,
      })),
    });
  });

  router.patch('/founder/reports/:id', (req: AuthenticatedRequest, res) => {
    const reportId = String(req.params.id);
    const status = String(req.body?.status || '').trim();
    if (!['open', 'reviewed', 'resolved', 'dismissed'].includes(status)) {
      res.status(400).json({ error: 'Geçersiz rapor durumu.' });
      return;
    }
    db.prepare(`UPDATE user_reports SET status = ? WHERE id = ?`).run(status, reportId);
    recordFounderAuditLog(db, req.userId!, 'REPORT_STATUS_UPDATED', 'user_report', reportId, { status }, req.ip);
    res.json({ ok: true, status });
  });

  // --- SUPPORT TICKETS INBOX ---
  router.get('/founder/support', (req, res) => {
    const statusFilter = String(req.query.status || '').trim();
    const rows = db
      .prepare(
        `SELECT t.*, p.display_name as author_name, p.username as author_username, u.email as author_email
         FROM support_tickets t
         JOIN profiles p ON p.user_id = t.user_id
         JOIN users u ON u.id = t.user_id
         WHERE (? = '' OR t.status = ?)
         ORDER BY CASE t.status WHEN 'open' THEN 0 WHEN 'in_review' THEN 1 WHEN 'resolved' THEN 2 ELSE 3 END, t.updated_at DESC
         LIMIT 80`
      )
      .all(statusFilter, statusFilter) as Array<{
      id: string;
      ticket_code: string;
      user_id: string;
      author_name: string;
      author_username: string;
      author_email: string;
      category: string;
      subject: string;
      description: string;
      attachment_url: string | null;
      app_version: string;
      device_info: string;
      status: string;
      priority: string;
      created_at: string;
      updated_at: string;
    }>;

    res.json({
      tickets: rows.map((t) => ({
        id: t.id,
        ticketCode: t.ticket_code,
        userId: t.user_id,
        authorName: t.author_name,
        authorUsername: t.author_username,
        authorEmail: t.author_email,
        category: t.category,
        subject: t.subject,
        description: t.description,
        attachmentUrl: t.attachment_url,
        appVersion: t.app_version,
        deviceInfo: t.device_info,
        status: t.status,
        priority: t.priority,
        createdAt: t.created_at,
        updatedAt: t.updated_at,
      })),
    });
  });

  router.patch('/founder/support/:id', (req: AuthenticatedRequest, res) => {
    const ticketId = String(req.params.id);
    const status = typeof req.body?.status === 'string' ? req.body.status.trim() : null;
    const priority = typeof req.body?.priority === 'string' ? req.body.priority.trim() : null;
    if (status && !['open', 'in_review', 'resolved', 'closed'].includes(status)) {
      res.status(400).json({ error: 'Geçersiz talep durumu.' });
      return;
    }
    if (priority && !['low', 'normal', 'high', 'urgent'].includes(priority)) {
      res.status(400).json({ error: 'Geçersiz öncelik değeri.' });
      return;
    }

    const row = db
      .prepare(`SELECT user_id, ticket_code FROM support_tickets WHERE id = ?`)
      .get(ticketId) as { user_id: string; ticket_code: string } | undefined;
    if (!row) {
      res.status(404).json({ error: 'Destek talebi bulunamadı.' });
      return;
    }

    db.prepare(
      `UPDATE support_tickets
       SET status = COALESCE(?, status),
           priority = COALESCE(?, priority),
           assigned_to = ?,
           updated_at = datetime('now')
       WHERE id = ?`
    ).run(status, priority, req.userId!, ticketId);

    recordFounderAuditLog(db, req.userId!, 'SUPPORT_TICKET_UPDATED', 'support_ticket', ticketId, { status, priority }, req.ip);
    if (status) {
      createNotification(db, hub, {
        userId: row.user_id,
        type: 'reminder',
        title: `Destek Talebi Güncellendi · ${row.ticket_code}`,
        body: `Talebinizin durumu "${status}" olarak güncellendi.`,
        actorId: req.userId!,
        link: '/channels/@me',
      });
    }
    res.json({ ok: true });
  });

  router.post('/founder/support/:id/reply', (req: AuthenticatedRequest, res) => {
    const ticketId = String(req.params.id);
    const body = String(req.body?.body || '').trim();
    if (!body || body.length > 2500) {
      res.status(400).json({ error: 'Yanıt 1 ile 2500 karakter arasında olmalıdır.' });
      return;
    }
    const ticket = db
      .prepare(`SELECT user_id, ticket_code FROM support_tickets WHERE id = ?`)
      .get(ticketId) as { user_id: string; ticket_code: string } | undefined;
    if (!ticket) {
      res.status(404).json({ error: 'Destek talebi bulunamadı.' });
      return;
    }

    const replyId = crypto.randomUUID();
    const nextStatus = typeof req.body?.status === 'string' && ['in_review', 'resolved', 'closed'].includes(req.body.status)
      ? req.body.status
      : 'in_review';

    const tx = db.transaction(() => {
      db.prepare(
        `INSERT INTO support_ticket_replies (id, ticket_id, author_id, is_staff, body)
         VALUES (?, ?, ?, 1, ?)`
      ).run(replyId, ticketId, req.userId!, body);
      db.prepare(`UPDATE support_tickets SET status = ?, assigned_to = ?, updated_at = datetime('now') WHERE id = ?`).run(
        nextStatus,
        req.userId!,
        ticketId
      );
    });
    tx();

    recordFounderAuditLog(db, req.userId!, 'SUPPORT_TICKET_REPLIED', 'support_ticket', ticketId, { nextStatus }, req.ip);
    createNotification(db, hub, {
      userId: ticket.user_id,
      type: 'reply',
      title: `Destek Yanıtı · ${ticket.ticket_code}`,
      body: body.slice(0, 120),
      actorId: req.userId!,
      link: '/channels/@me',
    });
    res.status(201).json({ ok: true, replyId, status: nextStatus });
  });

  // --- INVITE CAMPAIGNS & REFERRAL FRAUD STATS ---
  router.get('/founder/invites/stats', (_req, res) => {
    const campaigns = db
      .prepare(`SELECT * FROM invite_campaigns ORDER BY required_invites ASC, created_at DESC`)
      .all() as Array<{
      id: string;
      name: string;
      description: string;
      required_invites: number;
      reward_type: 'nova_trial' | 'badge' | 'xp';
      reward_value: string;
      trial_days: number;
      is_active: number;
      created_at: string;
    }>;

    const topInviters = db
      .prepare(
        `SELECT rr.inviter_id, p.display_name, p.username,
                SUM(CASE WHEN rr.status = 'verified' THEN 1 ELSE 0 END) as verified_count,
                SUM(CASE WHEN rr.status = 'rejected' THEN 1 ELSE 0 END) as rejected_count
         FROM referral_redemptions rr
         JOIN profiles p ON p.user_id = rr.inviter_id
         GROUP BY rr.inviter_id
         ORDER BY verified_count DESC
         LIMIT 25`
      )
      .all() as Array<{
      inviter_id: string;
      display_name: string;
      username: string;
      verified_count: number;
      rejected_count: number;
    }>;

    res.json({
      campaigns: campaigns.map((c) => ({
        id: c.id,
        name: c.name,
        description: c.description,
        requiredInvites: c.required_invites,
        rewardType: c.reward_type,
        rewardValue: c.reward_value,
        trialDays: c.trial_days,
        isActive: c.is_active === 1,
        createdAt: c.created_at,
      })),
      topInviters: topInviters.map((i) => ({
        inviterId: i.inviter_id,
        displayName: i.display_name,
        username: i.username,
        verifiedCount: i.verified_count,
        rejectedCount: i.rejected_count,
      })),
    });
  });

  router.post('/founder/invites/campaigns', (req: AuthenticatedRequest, res) => {
    const parsed = createCampaignSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Geçersiz kampanya verisi.' });
      return;
    }
    const id = `camp-${crypto.randomUUID().slice(0, 8)}`;
    db.prepare(
      `INSERT INTO invite_campaigns (id, name, description, required_invites, reward_type, reward_value, trial_days, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      parsed.data.name,
      parsed.data.description,
      parsed.data.requiredInvites,
      parsed.data.rewardType,
      parsed.data.rewardValue,
      parsed.data.trialDays,
      parsed.data.isActive ? 1 : 0
    );
    recordFounderAuditLog(db, req.userId!, 'INVITE_CAMPAIGN_CREATED', 'invite_campaign', id, parsed.data, req.ip);
    res.status(201).json({ ok: true, id });
  });

  router.patch('/founder/invites/campaigns/:id', (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id);
    if (typeof req.body?.isActive === 'boolean') {
      db.prepare(`UPDATE invite_campaigns SET is_active = ? WHERE id = ?`).run(req.body.isActive ? 1 : 0, id);
      recordFounderAuditLog(db, req.userId!, 'INVITE_CAMPAIGN_TOGGLED', 'invite_campaign', id, { isActive: req.body.isActive }, req.ip);
    }
    res.json({ ok: true });
  });

  // --- PAYMENTS & NOVA EVENTS ---
  router.get('/founder/payments', (_req, res) => {
    const rows = db
      .prepare(
        `SELECT pe.*, u.email as user_email, p.display_name
         FROM payment_events pe
         LEFT JOIN users u ON u.id = pe.user_id
         LEFT JOIN profiles p ON p.user_id = pe.user_id
         ORDER BY pe.created_at DESC
         LIMIT 60`
      )
      .all() as Array<{
      id: string;
      user_id: string | null;
      user_email: string | null;
      display_name: string | null;
      provider: string;
      event_type: string;
      external_id: string | null;
      amount_kurus: number;
      currency: string;
      status: string;
      metadata_json: string;
      created_at: string;
    }>;

    res.json({
      stripeConfigured: Boolean(process.env.STRIPE_SECRET_KEY?.trim()),
      stripePriceConfigured: Boolean(process.env.STRIPE_NITRO_PRICE_ID?.trim() || process.env.STRIPE_NITRO_YEARLY_PRICE_ID?.trim()),
      events: rows.map((r) => {
        let metadata: Record<string, unknown> = {};
        try {
          metadata = JSON.parse(r.metadata_json || '{}');
        } catch {
          metadata = {};
        }
        return {
          id: r.id,
          userId: r.user_id,
          userEmail: r.user_email,
          displayName: r.display_name,
          provider: r.provider,
          eventType: r.event_type,
          externalId: r.external_id,
          amountKurus: r.amount_kurus,
          currency: r.currency,
          status: r.status,
          metadata,
          createdAt: r.created_at,
        };
      }),
    });
  });

  // --- DATABASE BACKUPS (NON-DESTRUCTIVE HOT SNAPSHOTS) ---
  router.get('/founder/backups', (_req, res) => {
    const dbPath = getActiveDbPath() || (!db.memory ? db.name : null);
    let walSizeBytes = 0;
    let dbSizeBytes = 0;
    if (dbPath && dbPath !== ':memory:') {
      try {
        if (fs.existsSync(dbPath)) dbSizeBytes = fs.statSync(dbPath).size;
        const walPath = `${dbPath}-wal`;
        if (fs.existsSync(walPath)) walSizeBytes = fs.statSync(walPath).size;
      } catch {
        // ignore stat errors
      }
    }
    res.json({
      dbPath,
      dbSizeBytes,
      walSizeBytes,
      backups: listBackups().map((b) => ({
        fileName: b.fileName,
        sizeBytes: b.sizeBytes,
        createdAt: b.createdAt,
      })),
    });
  });

  router.post('/founder/backups', async (req: AuthenticatedRequest, res) => {
    try {
      checkpointDb(db, 'TRUNCATE');
      const result = await createSafeBackup(db);
      recordFounderAuditLog(
        db,
        req.userId!,
        'DATABASE_BACKUP_CREATED',
        'database',
        result.fileName,
        { integrityOk: result.integrityOk, counts: result.counts },
        req.ip
      );
      res.status(201).json({
        ok: true,
        backup: {
          fileName: result.fileName,
          sizeBytes: result.sizeBytes,
          integrityOk: result.integrityOk,
          counts: result.counts,
          createdAt: result.createdAt,
        },
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Veritabanı yedeği oluşturulamadı.' });
    }
  });

  // --- FOUNDER ORBS ECONOMY, TASKS, MARKET & ACHIEVEMENTS STUDIO ---
  const founderOrbGrantSchema = z.object({
    userId: z.string().trim().min(1),
    amountDelta: z.number().int().min(-100000).max(100000),
    reason: z.string().trim().min(2).max(160),
  });

  const founderTaskSchema = z.object({
    title: z.string().trim().min(3).max(80),
    description: z.string().trim().min(5).max(240),
    questType: z
      .enum(['daily', 'weekly', 'monthly', 'event', 'starter', 'social', 'community', 'achievement', 'challenge', 'secret'])
      .default('community'),
    targetAction: z
      .enum([
        'message',
        'reaction',
        'voice',
        'friend',
        'event_rsvp',
        'login',
        'profile_complete',
        'first_post',
        'join_server',
        'invite',
        'market_purchase',
        'achievement_milestone',
        'level_milestone',
      ])
      .default('message'),
    targetCount: z.number().int().min(1).max(1000).default(3),
    difficulty: z.enum(['easy', 'medium', 'hard', 'epic']).default('medium'),
    rewardXp: z.number().int().min(0).max(5000).default(60),
    rewardOrbs: z.number().int().min(0).max(5000).default(50),
    rewardBadgeKey: z.string().trim().max(60).nullable().optional().default(null),
    rewardCosmeticKey: z.string().trim().max(60).nullable().optional().default(null),
    isSecret: z.boolean().default(false),
    requiresStart: z.boolean().default(false),
    expiresAt: z.string().trim().max(60).nullable().optional().default(null),
    isActive: z.boolean().default(true),
  });

  const founderProductSchema = z.object({
    slug: z
      .string()
      .trim()
      .min(3)
      .max(60)
      .regex(/^[a-z0-9-]+$/, 'Slug yalnızca küçük harf, rakam ve tire içerebilir.'),
    title: z.string().trim().min(2).max(80),
    description: z.string().trim().min(4).max(240),
    category: z.enum([
      'avatar_frame',
      'profile_effect',
      'nameplate',
      'display_name_style',
      'card_frame',
      'badge',
      'title',
      'emoji_pack',
      'chat_effect',
      'chat_theme',
      'profile_bg',
      'animation',
      'server_theme',
      'limited_event',
    ]),
    rarity: z.enum(['standard', 'uncommon', 'rare', 'epic', 'legendary', 'cosmic']).default('rare'),
    priceOrbs: z.number().int().min(1).max(100000),
    discountPercent: z.number().int().min(0).max(90).default(0),
    equipSlot: z.string().trim().min(2).max(40),
    equipValue: z.string().trim().min(1).max(60),
    previewColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#7C3AED'),
    isFeatured: z.boolean().default(false),
    isNew: z.boolean().default(true),
    isLimited: z.boolean().default(false),
    isConsumable: z.boolean().default(false),
    stockTotal: z.number().int().min(1).max(100000).nullable().optional().default(null),
    availableUntil: z.string().trim().max(60).nullable().optional().default(null),
    isActive: z.boolean().default(true),
  });

  const founderAchievementSchema = z.object({
    key: z
      .string()
      .trim()
      .min(3)
      .max(48)
      .regex(/^[a-z0-9_]+$/),
    title: z.string().trim().min(2).max(80),
    description: z.string().trim().min(4).max(240),
    category: z.enum(['streak', 'social', 'community', 'nitro']).default('community'),
    rarity: z.enum(['standard', 'uncommon', 'rare', 'epic', 'legendary', 'cosmic']).default('epic'),
    target: z.number().int().min(1).max(1000).default(1),
    xpReward: z.number().int().min(0).max(5000).default(100),
    rewardOrbs: z.number().int().min(0).max(5000).default(60),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#7C3AED'),
  });

  router.get('/founder/economy/overview', (_req, res) => {
    res.json(getFounderEconomyOverview(db));
  });

  router.post('/founder/economy/grant', (req: AuthenticatedRequest, res) => {
    const parsed = founderOrbGrantSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Geçersiz ORBS işlemi.' });
      return;
    }
    const { userId, amountDelta, reason } = parsed.data;
    const result = adminAdjustUserOrbs(db, hub, {
      targetUserId: userId,
      amountDelta,
      reason,
      actorUserId: req.userId!,
    });
    if (result.ok === false) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    recordFounderAuditLog(
      db,
      req.userId!,
      amountDelta > 0 ? 'ORBS_GRANTED' : 'ORBS_REVOKED',
      'wallet',
      userId,
      { amountDelta, reason, balanceAfter: result.wallet.orbBalance },
      req.ip
    );
    res.json({ ok: true, wallet: result.wallet, transaction: result.transaction });
  });

  router.get('/founder/tasks', (_req, res) => {
    const rows = db
      .prepare(`SELECT * FROM quest_definitions ORDER BY COALESCE(sort_order, 100) ASC, created_at DESC`)
      .all() as Array<{
      id: string;
      title: string;
      description: string;
      quest_type: string;
      target_action: string;
      target_count: number;
      difficulty: string;
      reward_xp: number;
      reward_orbs: number;
      reward_badge_key: string | null;
      reward_cosmetic_key: string | null;
      is_secret: number;
      requires_start: number;
      expires_at: string | null;
      is_active: number;
      created_at: string;
    }>;

    res.json({
      tasks: rows.map((r) => ({
        id: r.id,
        title: r.title,
        description: r.description,
        questType: r.quest_type,
        targetAction: r.target_action,
        targetCount: r.target_count,
        difficulty: r.difficulty || 'easy',
        rewardXp: r.reward_xp,
        rewardOrbs: r.reward_orbs ?? 25,
        rewardBadgeKey: r.reward_badge_key,
        rewardCosmeticKey: r.reward_cosmetic_key,
        isSecret: r.is_secret === 1,
        requiresStart: r.requires_start === 1,
        expiresAt: r.expires_at,
        isActive: r.is_active === 1,
        createdAt: r.created_at,
      })),
    });
  });

  router.post('/founder/tasks', (req: AuthenticatedRequest, res) => {
    const parsed = founderTaskSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Geçersiz görev verisi.' });
      return;
    }
    const d = parsed.data;
    const id = `task_${crypto.randomUUID().slice(0, 10)}`;
    db.prepare(
      `INSERT INTO quest_definitions
       (id, title, description, quest_type, target_action, target_count, difficulty, reward_xp, reward_orbs, reward_badge_key, reward_cosmetic_key, is_secret, requires_start, expires_at, is_active, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      d.title,
      d.description,
      d.questType,
      d.targetAction,
      d.targetCount,
      d.difficulty,
      d.rewardXp,
      d.rewardOrbs,
      d.rewardBadgeKey || null,
      d.rewardCosmeticKey || null,
      d.isSecret ? 1 : 0,
      d.requiresStart ? 1 : 0,
      d.expiresAt || null,
      d.isActive ? 1 : 0,
      req.userId!
    );
    recordFounderAuditLog(db, req.userId!, 'TASK_CREATED', 'task', id, { title: d.title, rewardOrbs: d.rewardOrbs }, req.ip);
    res.status(201).json({ ok: true, id });
  });

  router.patch('/founder/tasks/:taskId', (req: AuthenticatedRequest, res) => {
    const taskId = String(req.params.taskId);
    const existing = db.prepare(`SELECT id FROM quest_definitions WHERE id = ?`).get(taskId);
    if (!existing) {
      res.status(404).json({ error: 'Görev bulunamadı.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    if (typeof body.isActive === 'boolean') {
      db.prepare(`UPDATE quest_definitions SET is_active = ? WHERE id = ?`).run(body.isActive ? 1 : 0, taskId);
    }
    if (typeof body.rewardOrbs === 'number' && body.rewardOrbs >= 0) {
      db.prepare(`UPDATE quest_definitions SET reward_orbs = ? WHERE id = ?`).run(Math.floor(body.rewardOrbs), taskId);
    }
    if (typeof body.rewardXp === 'number' && body.rewardXp >= 0) {
      db.prepare(`UPDATE quest_definitions SET reward_xp = ? WHERE id = ?`).run(Math.floor(body.rewardXp), taskId);
    }
    if (typeof body.title === 'string' && body.title.trim().length >= 3) {
      db.prepare(`UPDATE quest_definitions SET title = ? WHERE id = ?`).run(body.title.trim().slice(0, 80), taskId);
    }
    recordFounderAuditLog(db, req.userId!, 'TASK_UPDATED', 'task', taskId, body, req.ip);
    res.json({ ok: true });
  });

  router.delete('/founder/tasks/:taskId', (req: AuthenticatedRequest, res) => {
    const taskId = String(req.params.taskId);
    const del = db.prepare(`DELETE FROM quest_definitions WHERE id = ?`).run(taskId);
    if (del.changes === 0) {
      res.status(404).json({ error: 'Görev bulunamadı.' });
      return;
    }
    recordFounderAuditLog(db, req.userId!, 'TASK_DELETED', 'task', taskId, {}, req.ip);
    res.json({ ok: true });
  });

  router.get('/founder/market/products', (req: AuthenticatedRequest, res) => {
    res.json({
      products: listMarketProductsForUser(db, req.userId!, { includeInactive: true }),
    });
  });

  router.post('/founder/market/products', (req: AuthenticatedRequest, res) => {
    const parsed = founderProductSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Geçersiz market ürünü verisi.' });
      return;
    }
    const d = parsed.data;
    const conflict = db.prepare(`SELECT 1 FROM market_products WHERE slug = ?`).get(d.slug);
    if (conflict) {
      res.status(409).json({ error: 'Bu slug değerine sahip bir ürün zaten var.' });
      return;
    }
    const id = `mkt_${crypto.randomUUID().slice(0, 10)}`;
    db.prepare(
      `INSERT INTO market_products
       (id, slug, title, description, category, rarity, price_orbs, discount_percent, equip_slot, equip_value, preview_color, is_featured, is_new, is_limited, is_consumable, stock_total, stock_remaining, available_until, is_active, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      d.slug,
      d.title,
      d.description,
      d.category,
      d.rarity,
      d.priceOrbs,
      d.discountPercent,
      d.equipSlot,
      d.equipValue,
      d.previewColor,
      d.isFeatured ? 1 : 0,
      d.isNew ? 1 : 0,
      d.isLimited ? 1 : 0,
      d.isConsumable ? 1 : 0,
      d.stockTotal,
      d.stockTotal,
      d.availableUntil || null,
      d.isActive ? 1 : 0,
      req.userId!
    );
    recordFounderAuditLog(db, req.userId!, 'MARKET_PRODUCT_CREATED', 'market_product', id, { slug: d.slug, priceOrbs: d.priceOrbs }, req.ip);
    res.status(201).json({ ok: true, id });
  });

  router.patch('/founder/market/products/:productId', (req: AuthenticatedRequest, res) => {
    const productId = String(req.params.productId);
    const existing = db.prepare(`SELECT id FROM market_products WHERE id = ?`).get(productId);
    if (!existing) {
      res.status(404).json({ error: 'Market ürünü bulunamadı.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    if (typeof body.isActive === 'boolean') {
      db.prepare(`UPDATE market_products SET is_active = ? WHERE id = ?`).run(body.isActive ? 1 : 0, productId);
    }
    if (typeof body.isFeatured === 'boolean') {
      db.prepare(`UPDATE market_products SET is_featured = ? WHERE id = ?`).run(body.isFeatured ? 1 : 0, productId);
    }
    if (typeof body.priceOrbs === 'number' && body.priceOrbs >= 1) {
      db.prepare(`UPDATE market_products SET price_orbs = ? WHERE id = ?`).run(Math.floor(body.priceOrbs), productId);
    }
    if (typeof body.discountPercent === 'number' && body.discountPercent >= 0 && body.discountPercent <= 90) {
      db.prepare(`UPDATE market_products SET discount_percent = ? WHERE id = ?`).run(
        Math.floor(body.discountPercent),
        productId
      );
    }
    recordFounderAuditLog(db, req.userId!, 'MARKET_PRODUCT_UPDATED', 'market_product', productId, body, req.ip);
    res.json({ ok: true });
  });

  router.delete('/founder/market/products/:productId', (req: AuthenticatedRequest, res) => {
    const productId = String(req.params.productId);
    const ownedCount = (
      db.prepare(`SELECT COUNT(*) as cnt FROM user_inventory WHERE product_id = ?`).get(productId) as { cnt: number }
    ).cnt;
    if (ownedCount > 0) {
      db.prepare(`UPDATE market_products SET is_active = 0 WHERE id = ?`).run(productId);
    } else {
      db.prepare(`DELETE FROM market_products WHERE id = ?`).run(productId);
    }
    recordFounderAuditLog(db, req.userId!, 'MARKET_PRODUCT_REMOVED', 'market_product', productId, { ownedCount }, req.ip);
    res.json({ ok: true });
  });

  router.get('/founder/achievements', (req: AuthenticatedRequest, res) => {
    res.json(getUserAchievementsPayload(db, req.userId!));
  });

  router.post('/founder/achievements', (req: AuthenticatedRequest, res) => {
    const parsed = founderAchievementSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Geçersiz başarı verisi.' });
      return;
    }
    const d = parsed.data;
    const exists = db.prepare(`SELECT 1 FROM custom_achievements WHERE key = ?`).get(d.key);
    if (exists) {
      res.status(409).json({ error: 'Bu anahtara sahip bir başarı zaten mevcut.' });
      return;
    }
    db.prepare(
      `INSERT INTO custom_achievements (key, title, description, category, rarity, target, xp_reward, reward_orbs, color, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(d.key, d.title, d.description, d.category, d.rarity, d.target, d.xpReward, d.rewardOrbs, d.color, req.userId!);
    recordFounderAuditLog(db, req.userId!, 'ACHIEVEMENT_CREATED', 'achievement', d.key, { title: d.title }, req.ip);
    res.status(201).json({ ok: true, key: d.key });
  });

  router.post('/founder/achievements/grant', (req: AuthenticatedRequest, res) => {
    const userId = String(req.body?.userId || '').trim();
    const achievementKey = String(req.body?.achievementKey || '').trim();
    if (!userId || !achievementKey) {
      res.status(400).json({ error: 'Kullanıcı ve başarı anahtarı zorunludur.' });
      return;
    }
    const payload = getUserAchievementsPayload(db, userId);
    const ach = payload.achievements.find((a) => a.key === achievementKey);
    if (!ach) {
      res.status(404).json({ error: 'Başarı tanımı bulunamadı.' });
      return;
    }
    const unlocked = upsertAchievementProgress(db, userId, achievementKey, ach.target, hub);
    recordFounderAuditLog(db, req.userId!, 'ACHIEVEMENT_GRANTED', 'achievement', achievementKey, { userId, unlocked }, req.ip);
    res.json({ ok: true, newlyUnlocked: unlocked });
  });

  return router;
}
