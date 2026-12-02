import crypto from 'node:crypto';
import { Router } from 'express';
import type Database from 'better-sqlite3';
import { z } from 'zod';
import {
  BADGE_CATALOG,
  BADGE_RARITIES,
  calculateLevelFromXp,
  type BadgeCategoryKey,
  type BadgeRarityKey,
  type CustomBadgeSvgKey,
  type OrbitBadge,
} from '../../shared/badges.ts';
import type {
  CustomBadgeDef,
  LeaderboardEntry,
  OrbitMomentItem,
  ProfileVisitItem,
  ServerEventItem,
} from '../../shared/types.ts';
import {
  createAuthMiddleware,
  getProfileByUserId,
  getUserSettings,
  grantBadge,
  type AuthenticatedRequest,
} from '../auth.ts';
import {
  claimQuestReward,
  getQuestsForUser,
  getUserStreakInfo,
  isUserNitroActive,
  recordQuestProgress,
} from '../gamification.ts';
import { recordUserActivity } from '../economy.ts';
import { hasServerPermission, isServerMember, isServerOwner } from '../permissions.ts';
import type { OrbitRealtimeHub } from '../ws.ts';

function isFounderOrStaff(db: Database.Database, userId: string, hub: OrbitRealtimeHub): boolean {
  const profile = getProfileByUserId(db, userId, hub.isUserOnline, true);
  if (!profile) return false;
  return Boolean(profile.isFounder || profile.badges.some((b) => b.key === 'orbit_staff'));
}

const createCustomBadgeSchema = z.object({
  key: z
    .string()
    .trim()
    .min(3, 'Rozet anahtarı en az 3 karakter olmalı.')
    .max(40, 'Rozet anahtarı en fazla 40 karakter olmalı.')
    .regex(/^[a-z0-9_]+$/, 'Rozet anahtarı yalnızca küçük harf, rakam ve alt çizgi içerebilir.'),
  label: z.string().trim().min(2, 'Rozet adı en az 2 karakter olmalı.').max(40),
  description: z.string().trim().min(4, 'Açıklama en az 4 karakter olmalı.').max(200),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#A855F7'),
  rarity: z.enum(['standard', 'uncommon', 'rare', 'epic', 'legendary', 'cosmic']).default('rare'),
  category: z.enum(['identity', 'community', 'achievement', 'event', 'nitro', 'custom']).default('custom'),
  svgKey: z
    .enum(['orbit', 'star', 'shield', 'rocket', 'crown', 'gem', 'flame', 'bolt', 'calendar', 'sparkles'])
    .default('sparkles'),
  simplicity: z.string().trim().max(120).optional().default('Özel Koleksiyon Rozeti'),
  isAssignable: z.boolean().optional().default(true),
});

const createQuestSchema = z.object({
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
  targetCount: z.number().int().min(1).max(500).default(3),
  difficulty: z.enum(['easy', 'medium', 'hard', 'epic']).optional().default('medium'),
  rewardXp: z.number().int().min(0).max(5000).default(75),
  rewardOrbs: z.number().int().min(0).max(5000).optional().default(50),
  rewardBadgeKey: z.string().trim().min(1).max(60).nullable().optional().default(null),
  rewardCosmeticKey: z.string().trim().min(1).max(60).nullable().optional().default(null),
  isSecret: z.boolean().optional().default(false),
  requiresStart: z.boolean().optional().default(false),
  expiresAt: z.string().trim().max(60).nullable().optional().default(null),
});

const createEventSchema = z.object({
  title: z.string().trim().min(3, 'Etkinlik başlığı en az 3 karakter olmalı.').max(80),
  description: z.string().trim().max(600).optional().default(''),
  startsAt: z.string().trim().min(4).max(60),
  endsAt: z.string().trim().max(60).nullable().optional().default(null),
  location: z.string().trim().max(100).optional().default('Ses Sahnesi'),
  rewardBadgeKey: z.string().trim().max(60).nullable().optional().default(null),
});

const createMomentSchema = z.object({
  title: z.string().trim().max(80).optional().default(''),
  content: z.string().trim().min(2, 'Paylaşım içeriği boş olamaz.').max(800),
  badgeKey: z.string().trim().max(60).nullable().optional().default(null),
  visibility: z.enum(['public', 'members']).optional().default('members'),
});

export function createEvolutionRoutes(db: Database.Database, hub: OrbitRealtimeHub): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(db);

  // --- COLLECTIONS, BADGES CATALOG & QUESTS ---
  router.get('/collections/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.userId!;
    const profile = getProfileByUserId(db, userId, hub.isUserOnline, true);
    if (!profile) {
      res.status(404).json({ error: 'Kullanıcı bulunamadı.' });
      return;
    }

    const customRows = db.prepare(`SELECT * FROM custom_badges ORDER BY created_at DESC`).all() as Array<{
      key: string;
      label: string;
      description: string;
      color: string;
      rarity: BadgeRarityKey;
      category: BadgeCategoryKey;
      svg_key: CustomBadgeSvgKey;
      simplicity: string;
      is_assignable: number;
      created_by: string | null;
      created_at: string;
    }>;

    const customBadges: CustomBadgeDef[] = customRows.map((c) => ({
      key: c.key,
      label: c.label,
      description: c.description,
      color: c.color,
      rarity: c.rarity,
      category: c.category,
      svgKey: c.svg_key,
      simplicity: c.simplicity,
      isAssignable: c.is_assignable === 1,
      createdBy: c.created_by,
      createdAt: c.created_at,
    }));

    const ownedMap = new Map(profile.badges.map((b) => [b.key, b]));
    const allBadges: OrbitBadge[] = [
      ...Object.values(BADGE_CATALOG).map((def) => ({
        ...def,
        grantedAt: ownedMap.get(def.key)?.grantedAt,
      })),
      ...customBadges.map((c) => ({
        key: c.key,
        label: c.label,
        description: c.description,
        color: c.color,
        rarity: (BADGE_RARITIES[c.rarity] || BADGE_RARITIES.rare).label,
        rarityTier: c.rarity,
        badgeCategory: c.category,
        svgKey: c.svgKey,
        isCustom: true,
        simplicity: c.simplicity,
        grantedAt: ownedMap.get(c.key)?.grantedAt,
      })),
    ];

    const nitroState = isUserNitroActive(db, userId);
    const levelInfo = calculateLevelFromXp(profile.xp || 0);
    const quests = getQuestsForUser(db, userId);

    res.json({
      ownedBadges: profile.badges,
      allBadges,
      customBadges,
      unlockedCosmetics: profile.unlockedCosmetics || [],
      level: levelInfo.level,
      xp: profile.xp || 0,
      isNitro: nitroState.isNitro,
      quests,
    });
  });

  router.get('/quests/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const quests = getQuestsForUser(db, req.userId!);
    res.json({ quests });
  });

  router.post('/quests/:questId/claim', requireAuth, (req: AuthenticatedRequest, res) => {
    const questId = String(req.params.questId);
    const userId = req.userId!;
    const result = claimQuestReward(db, userId, questId, hub);
    if (result.ok === false) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    hub.broadcastPresence(userId);
    const profile = getProfileByUserId(db, userId, hub.isUserOnline, true);
    const quests = getQuestsForUser(db, userId);
    res.json({
      ok: true,
      xpAwarded: result.xpAwarded,
      orbsAwarded: result.orbsAwarded,
      badgeKey: result.badgeKey,
      cosmeticKey: result.cosmeticKey,
      profile,
      quests,
    });
  });

  // --- ADMIN CUSTOM BADGES & QUEST STUDIO (Founder / Orbit Staff) ---
  router.get('/admin/badges', requireAuth, (req: AuthenticatedRequest, res) => {
    const rows = db.prepare(`SELECT * FROM custom_badges ORDER BY created_at DESC`).all() as Array<{
      key: string;
      label: string;
      description: string;
      color: string;
      rarity: BadgeRarityKey;
      category: BadgeCategoryKey;
      svg_key: CustomBadgeSvgKey;
      simplicity: string;
      is_assignable: number;
      created_by: string | null;
      created_at: string;
    }>;
    res.json({
      customBadges: rows.map((c) => ({
        key: c.key,
        label: c.label,
        description: c.description,
        color: c.color,
        rarity: c.rarity,
        category: c.category,
        svgKey: c.svg_key,
        simplicity: c.simplicity,
        isAssignable: c.is_assignable === 1,
        createdBy: c.created_by,
        createdAt: c.created_at,
      })),
    });
  });

  router.post('/admin/badges', requireAuth, (req: AuthenticatedRequest, res) => {
    if (!isFounderOrStaff(db, req.userId!, hub)) {
      res.status(403).json({ error: 'Yalnızca ORBIT kurucusu veya yetkili ekip özel rozet oluşturabilir.' });
      return;
    }
    const parsed = createCustomBadgeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Geçersiz rozet verisi.' });
      return;
    }
    const d = parsed.data;
    if (Object.prototype.hasOwnProperty.call(BADGE_CATALOG, d.key)) {
      res.status(409).json({ error: 'Bu anahtar yerleşik sistem rozeti tarafından kullanılıyor.' });
      return;
    }
    const exists = db.prepare(`SELECT 1 FROM custom_badges WHERE key = ?`).get(d.key);
    if (exists) {
      res.status(409).json({ error: 'Bu anahtara sahip bir özel rozet zaten mevcut.' });
      return;
    }

    db.prepare(
      `INSERT INTO custom_badges (key, label, description, color, rarity, category, svg_key, simplicity, is_assignable, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      d.key,
      d.label,
      d.description,
      d.color,
      d.rarity,
      d.category,
      d.svgKey,
      d.simplicity,
      d.isAssignable ? 1 : 0,
      req.userId!
    );

    const row = db.prepare(`SELECT * FROM custom_badges WHERE key = ?`).get(d.key) as {
      key: string;
      label: string;
      description: string;
      color: string;
      rarity: BadgeRarityKey;
      category: BadgeCategoryKey;
      svg_key: CustomBadgeSvgKey;
      simplicity: string;
      is_assignable: number;
      created_by: string | null;
      created_at: string;
    };

    res.status(201).json({
      badge: {
        key: row.key,
        label: row.label,
        description: row.description,
        color: row.color,
        rarity: row.rarity,
        category: row.category,
        svgKey: row.svg_key,
        simplicity: row.simplicity,
        isAssignable: row.is_assignable === 1,
        createdBy: row.created_by,
        createdAt: row.created_at,
      },
    });
  });

  router.delete('/admin/badges/:key', requireAuth, (req: AuthenticatedRequest, res) => {
    if (!isFounderOrStaff(db, req.userId!, hub)) {
      res.status(403).json({ error: 'Yalnızca ORBIT kurucusu veya yetkili ekip özel rozet silebilir.' });
      return;
    }
    const key = String(req.params.key);
    const exists = db.prepare(`SELECT 1 FROM custom_badges WHERE key = ?`).get(key);
    if (!exists) {
      res.status(404).json({ error: 'Özel rozet bulunamadı.' });
      return;
    }
    const tx = db.transaction(() => {
      db.prepare(`DELETE FROM user_badges WHERE badge_key = ?`).run(key);
      db.prepare(`UPDATE profiles SET featured_badge = NULL WHERE featured_badge = ?`).run(key);
      db.prepare(`DELETE FROM custom_badges WHERE key = ?`).run(key);
    });
    tx();
    res.json({ ok: true });
  });

  router.post('/admin/quests', requireAuth, (req: AuthenticatedRequest, res) => {
    if (!isFounderOrStaff(db, req.userId!, hub)) {
      res.status(403).json({ error: 'Yalnızca ORBIT kurucusu veya yetkili ekip yeni görev tanımlayabilir.' });
      return;
    }
    const parsed = createQuestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Geçersiz görev verisi.' });
      return;
    }
    const d = parsed.data;
    const id = `quest_${crypto.randomUUID().slice(0, 8)}`;
    db.prepare(
      `INSERT INTO quest_definitions
       (id, title, description, quest_type, target_action, target_count, difficulty, reward_xp, reward_orbs, reward_badge_key, reward_cosmetic_key, is_secret, requires_start, expires_at, is_active, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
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
      req.userId!
    );
    res.status(201).json({ id, quests: getQuestsForUser(db, req.userId!) });
  });

  router.delete('/admin/quests/:questId', requireAuth, (req: AuthenticatedRequest, res) => {
    if (!isFounderOrStaff(db, req.userId!, hub)) {
      res.status(403).json({ error: 'Bu işlem için yetkiniz yok.' });
      return;
    }
    const questId = String(req.params.questId);
    db.prepare(`DELETE FROM quest_definitions WHERE id = ?`).run(questId);
    res.json({ ok: true });
  });

  // --- PRIVACY-RESPECTING PROFILE VISITS ---
  router.get('/users/me/visits', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.userId!;
    const mySettings = getUserSettings(db, userId);
    if (!mySettings.profileVisitVisibility) {
      res.json({ enabled: false, visits: [] });
      return;
    }

    const rows = db
      .prepare(
        `SELECT pv.id, pv.visitor_user_id, pv.visited_at
         FROM profile_visits pv
         LEFT JOIN user_settings us ON us.user_id = pv.visitor_user_id
         WHERE pv.profile_user_id = ? AND COALESCE(us.profile_visit_visibility, 1) = 1
         ORDER BY pv.visited_at DESC
         LIMIT 25`
      )
      .all(userId) as Array<{ id: string; visitor_user_id: string; visited_at: string }>;

    const visits: ProfileVisitItem[] = rows
      .map((r) => {
        const visitor = getProfileByUserId(db, r.visitor_user_id, hub.isUserOnline);
        if (!visitor) return null;
        return {
          id: r.id,
          visitedAt: r.visited_at,
          visitor,
        };
      })
      .filter((v): v is ProfileVisitItem => Boolean(v));

    res.json({ enabled: true, visits });
  });

  // --- SERVER LEADERBOARD ---
  router.get('/servers/:serverId/leaderboard', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    const userId = req.userId!;
    if (!isServerMember(db, serverId, userId)) {
      res.status(403).json({ error: 'Bu sunucunun sıralamasını görüntülemek için üye olmalısınız.' });
      return;
    }

    const rows = db
      .prepare(
        `SELECT p.user_id, p.display_name, p.username, p.discriminator, p.avatar_url, p.avatar_frame,
                COALESCE(p.xp, 0) as xp,
                (SELECT COUNT(*) FROM user_badges ub WHERE ub.user_id = p.user_id) as badge_count
         FROM server_members sm
         JOIN profiles p ON p.user_id = sm.user_id
         WHERE sm.server_id = ? AND COALESCE(p.is_bot, 0) = 0
         ORDER BY xp DESC, sm.joined_at ASC
         LIMIT 50`
      )
      .all(serverId) as Array<{
      user_id: string;
      display_name: string;
      username: string;
      discriminator: string;
      avatar_url: string | null;
      avatar_frame: string;
      xp: number;
      badge_count: number;
    }>;

    const leaderboard: LeaderboardEntry[] = rows.map((r, index) => {
      const levelInfo = calculateLevelFromXp(r.xp);
      const streak = getUserStreakInfo(db, r.user_id);
      return {
        rank: index + 1,
        userId: r.user_id,
        displayName: r.display_name,
        username: r.username,
        discriminator: r.discriminator || '0000',
        avatarUrl: r.avatar_url,
        avatarFrame: (r.avatar_frame || 'none') as LeaderboardEntry['avatarFrame'],
        xp: r.xp,
        level: levelInfo.level,
        currentStreak: streak.currentStreak,
        badgeCount: r.badge_count,
      };
    });

    res.json({ leaderboard });
  });

  // --- SERVER EVENTS & RSVPS ---
  function listEventsForServer(serverId: string, viewerId: string): ServerEventItem[] {
    const rows = db
      .prepare(
        `SELECT se.*, p.display_name as creator_name,
                (SELECT COUNT(*) FROM server_event_rsvps r WHERE r.event_id = se.id) as rsvp_count,
                CASE WHEN EXISTS (SELECT 1 FROM server_event_rsvps r WHERE r.event_id = se.id AND r.user_id = ?) THEN 1 ELSE 0 END as my_rsvp
         FROM server_events se
         JOIN profiles p ON p.user_id = se.created_by
         WHERE se.server_id = ?
         ORDER BY CASE WHEN se.status = 'upcoming' THEN 0 ELSE 1 END ASC, se.starts_at ASC`
      )
      .all(viewerId, serverId) as Array<{
      id: string;
      server_id: string;
      title: string;
      description: string;
      starts_at: string;
      ends_at: string | null;
      location: string;
      reward_badge_key: string | null;
      status: 'upcoming' | 'completed' | 'cancelled';
      created_by: string;
      creator_name: string;
      rsvp_count: number;
      my_rsvp: number;
      created_at: string;
    }>;

    return rows.map((r) => ({
      id: r.id,
      serverId: r.server_id,
      title: r.title,
      description: r.description,
      startsAt: r.starts_at,
      endsAt: r.ends_at,
      location: r.location,
      rewardBadgeKey: r.reward_badge_key,
      status: r.status,
      createdBy: r.created_by,
      createdByName: r.creator_name,
      rsvpCount: r.rsvp_count,
      myRsvp: r.my_rsvp === 1,
      createdAt: r.created_at,
    }));
  }

  router.get('/servers/:serverId/events', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    if (!isServerMember(db, serverId, req.userId!)) {
      res.status(403).json({ error: 'Etkinlikleri görüntülemek için sunucu üyesi olmalısınız.' });
      return;
    }
    res.json({ events: listEventsForServer(serverId, req.userId!) });
  });

  router.post('/servers/:serverId/events', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    const userId = req.userId!;
    if (
      !isServerOwner(db, serverId, userId) &&
      !hasServerPermission(db, serverId, userId, 'MANAGE_SERVER') &&
      !hasServerPermission(db, serverId, userId, 'MANAGE_CHANNELS')
    ) {
      res.status(403).json({ error: 'Etkinlik oluşturmak için sunucu veya kanal yönetim yetkisi gereklidir.' });
      return;
    }
    const parsed = createEventSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Geçersiz etkinlik verisi.' });
      return;
    }
    const d = parsed.data;
    const id = crypto.randomUUID();
    db.prepare(
      `INSERT INTO server_events (id, server_id, title, description, starts_at, ends_at, location, reward_badge_key, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, serverId, d.title, d.description, d.startsAt, d.endsAt, d.location, d.rewardBadgeKey, userId);

    const events = listEventsForServer(serverId, userId);
    hub.sendToRoom(`server:${serverId}`, { type: 'server:events_updated', payload: { serverId } });
    res.status(201).json({ eventId: id, events });
  });

  router.post('/servers/:serverId/events/:eventId/rsvp', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    const eventId = String(req.params.eventId);
    const userId = req.userId!;
    if (!isServerMember(db, serverId, userId)) {
      res.status(403).json({ error: 'Etkinliğe katılmak için sunucu üyesi olmalısınız.' });
      return;
    }
    const ev = db
      .prepare(`SELECT id, status FROM server_events WHERE id = ? AND server_id = ?`)
      .get(eventId, serverId) as { id: string; status: string } | undefined;
    if (!ev) {
      res.status(404).json({ error: 'Etkinlik bulunamadı.' });
      return;
    }

    const existing = db
      .prepare(`SELECT 1 FROM server_event_rsvps WHERE event_id = ? AND user_id = ?`)
      .get(eventId, userId);
    if (existing) {
      db.prepare(`DELETE FROM server_event_rsvps WHERE event_id = ? AND user_id = ?`).run(eventId, userId);
    } else {
      db.prepare(`INSERT INTO server_event_rsvps (event_id, user_id, status) VALUES (?, ?, 'going')`).run(
        eventId,
        userId
      );
      recordQuestProgress(db, userId, 'event_rsvp', 1);
    }

    const events = listEventsForServer(serverId, userId);
    hub.sendToRoom(`server:${serverId}`, { type: 'server:events_updated', payload: { serverId } });
    res.json({ going: !existing, events });
  });

  router.post('/servers/:serverId/events/:eventId/complete', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    const eventId = String(req.params.eventId);
    const userId = req.userId!;
    if (
      !isServerOwner(db, serverId, userId) &&
      !hasServerPermission(db, serverId, userId, 'MANAGE_SERVER') &&
      !hasServerPermission(db, serverId, userId, 'MANAGE_CHANNELS')
    ) {
      res.status(403).json({ error: 'Etkinliği tamamlama yetkiniz yok.' });
      return;
    }
    const ev = db
      .prepare(`SELECT id, status, reward_badge_key FROM server_events WHERE id = ? AND server_id = ?`)
      .get(eventId, serverId) as { id: string; status: string; reward_badge_key: string | null } | undefined;
    if (!ev) {
      res.status(404).json({ error: 'Etkinlik bulunamadı.' });
      return;
    }

    const rsvpUsers = db
      .prepare(`SELECT user_id FROM server_event_rsvps WHERE event_id = ?`)
      .all(eventId) as Array<{ user_id: string }>;

    const tx = db.transaction(() => {
      db.prepare(`UPDATE server_events SET status = 'completed' WHERE id = ?`).run(eventId);
      if (ev.reward_badge_key) {
        for (const r of rsvpUsers) {
          grantBadge(db, r.user_id, ev.reward_badge_key);
        }
      }
    });
    tx();

    for (const r of rsvpUsers) {
      hub.broadcastPresence(r.user_id);
    }
    hub.sendToRoom(`server:${serverId}`, { type: 'server:events_updated', payload: { serverId } });
    res.json({ events: listEventsForServer(serverId, userId), rewardedCount: rsvpUsers.length });
  });

  router.delete('/servers/:serverId/events/:eventId', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    const eventId = String(req.params.eventId);
    const userId = req.userId!;
    if (
      !isServerOwner(db, serverId, userId) &&
      !hasServerPermission(db, serverId, userId, 'MANAGE_SERVER') &&
      !hasServerPermission(db, serverId, userId, 'MANAGE_CHANNELS')
    ) {
      res.status(403).json({ error: 'Etkinliği silme yetkiniz yok.' });
      return;
    }
    db.prepare(`DELETE FROM server_events WHERE id = ? AND server_id = ?`).run(eventId, serverId);
    hub.sendToRoom(`server:${serverId}`, { type: 'server:events_updated', payload: { serverId } });
    res.json({ events: listEventsForServer(serverId, userId) });
  });

  // --- ORBIT MOMENTS (COMMUNITY MILESTONES) ---
  function listMomentsForServer(serverId: string): OrbitMomentItem[] {
    const rows = db
      .prepare(`SELECT * FROM orbit_moments WHERE server_id = ? ORDER BY created_at DESC LIMIT 40`)
      .all(serverId) as Array<{
      id: string;
      server_id: string;
      author_id: string;
      title: string;
      content: string;
      badge_key: string | null;
      visibility: 'public' | 'members';
      created_at: string;
    }>;

    return rows
      .map((r) => {
        const author = getProfileByUserId(db, r.author_id, hub.isUserOnline);
        if (!author) return null;
        return {
          id: r.id,
          serverId: r.server_id,
          authorId: r.author_id,
          author,
          title: r.title,
          content: r.content,
          badgeKey: r.badge_key,
          visibility: r.visibility,
          createdAt: r.created_at,
        };
      })
      .filter((m): m is OrbitMomentItem => Boolean(m));
  }

  router.get('/servers/:serverId/moments', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    if (!isServerMember(db, serverId, req.userId!)) {
      res.status(403).json({ error: 'Orbit Anılarını görüntülemek için sunucu üyesi olmalısınız.' });
      return;
    }
    res.json({ moments: listMomentsForServer(serverId) });
  });

  router.post('/servers/:serverId/moments', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    const userId = req.userId!;
    if (!isServerMember(db, serverId, userId)) {
      res.status(403).json({ error: 'Paylaşım yapmak için sunucu üyesi olmalısınız.' });
      return;
    }
    const parsed = createMomentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Geçersiz anı verisi.' });
      return;
    }
    const d = parsed.data;
    const id = crypto.randomUUID();
    db.prepare(
      `INSERT INTO orbit_moments (id, server_id, author_id, title, content, badge_key, visibility)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(id, serverId, userId, d.title, d.content, d.badgeKey, d.visibility);

    recordQuestProgress(db, userId, 'first_post', 1, hub);
    recordUserActivity(db, userId, 'moment', 2, hub);

    const moments = listMomentsForServer(serverId);
    hub.sendToRoom(`server:${serverId}`, { type: 'server:moments_updated', payload: { serverId } });
    res.status(201).json({ momentId: id, moments });
  });

  router.delete('/servers/:serverId/moments/:momentId', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    const momentId = String(req.params.momentId);
    const userId = req.userId!;
    const row = db
      .prepare(`SELECT author_id FROM orbit_moments WHERE id = ? AND server_id = ?`)
      .get(momentId, serverId) as { author_id: string } | undefined;
    if (!row) {
      res.status(404).json({ error: 'Paylaşım bulunamadı.' });
      return;
    }
    const canMod =
      row.author_id === userId ||
      isServerOwner(db, serverId, userId) ||
      hasServerPermission(db, serverId, userId, 'DELETE_MESSAGES') ||
      hasServerPermission(db, serverId, userId, 'MANAGE_SERVER');
    if (!canMod) {
      res.status(403).json({ error: 'Bu paylaşımı silme yetkiniz yok.' });
      return;
    }
    db.prepare(`DELETE FROM orbit_moments WHERE id = ?`).run(momentId);
    hub.sendToRoom(`server:${serverId}`, { type: 'server:moments_updated', payload: { serverId } });
    res.json({ moments: listMomentsForServer(serverId) });
  });

  return router;
}
