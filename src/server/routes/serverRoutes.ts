import crypto from 'node:crypto';
import { Router } from 'express';
import type Database from 'better-sqlite3';
import { z } from 'zod';
import { checkpointDb } from '../../db/database.ts';
import { createAuthMiddleware, FOUNDER_EMAIL, getProfileByUserId, grantBadge, rateLimit, type AuthenticatedRequest } from '../auth.ts';
import { hydrateChannelMessage, notifyBotModLogChannel, sendLeaveMessageIfEnabled, sendWelcomeMessageIfEnabled } from '../helpers.ts';
import {
  ALL_AVATAR_FRAME_KEYS,
  ALL_CARD_FRAME_STYLE_KEYS,
  ALL_DISPLAY_NAME_STYLE_KEYS,
  ALL_NAMEPLATE_STYLE_KEYS,
  ALL_PROFILE_EFFECT_KEYS,
  ALL_SERVER_OFFICIAL_BADGE_KEYS,
  AVATAR_FRAMES,
  calculateLevelFromXp,
  CARD_FRAME_STYLES,
  DISPLAY_NAME_STYLES,
  NAMEPLATE_STYLES,
  PROFILE_EFFECTS,
  SERVER_BADGE_CATALOG,
  type AvatarFrameKey,
  type CardFrameStyleKey,
  type DisplayNameStyleKey,
  type NameplateStyleKey,
  type ProfileEffectKey,
  type ServerBadgeMeta,
  type ServerOfficialBadgeKey,
} from '../../shared/badges.ts';
import { isUserNitroActive, recordQuestProgress } from '../gamification.ts';
import { debitUserOrbsAtomicInTx, recordUserActivity } from '../economy.ts';
import { SERVER_TEMPLATES, type ServerTemplateId } from '../../shared/templates.ts';
import type { ServerSummary } from '../../shared/types.ts';
import {
  ALL_PERMISSIONS,
  DEFAULT_ADMIN_PERMISSIONS,
  DEFAULT_MEMBER_PERMISSIONS,
  DEFAULT_MODERATOR_PERMISSIONS,
  type Permission,
} from '../../shared/permissions.ts';
import {
  addModerationLog,
  canModerateTarget,
  canViewChannel,
  clearExpiredMemberMute,
  getMemberHighestRolePosition,
  getMemberPermissions,
  hasServerPermission,
  isServerBanned,
  isServerMember,
  isServerOwner,
} from '../permissions.ts';
import { sanitizeFileName, uploadMiddleware } from '../upload.ts';
import { awardActivityXp } from '../gamification.ts';
import type { OrbitRealtimeHub } from '../ws.ts';

const createServerSchema = z.object({
  name: z.string().trim().min(2, 'Sunucu adı en az 2 karakter olmalı.').max(50),
  description: z.string().trim().max(240).optional().default(''),
  isDiscoverable: z.boolean().optional().default(false),
  template: z
    .enum(['blank', 'gaming', 'school_club', 'study', 'friends', 'artists_creators', 'local_community', 'tech'])
    .optional()
    .default('blank'),
});

const createChannelSchema = z.object({
  name: z.string().trim().min(1, 'Kanal adı gerekli.').max(40),
  topic: z.string().trim().max(200).optional().default(''),
  type: z.enum(['category', 'text', 'voice', 'announcement', 'forum']),
  parentId: z.string().nullable().optional(),
  isPrivate: z.boolean().optional().default(false),
  isStage: z.boolean().optional().default(false),
  allowedRoleIds: z.array(z.string()).optional(),
  allowedUserIds: z.array(z.string()).optional(),
});

function buildServerSummary(
  db: Database.Database,
  serverId: string,
  userId: string,
  isUserOnline?: (uid: string) => boolean
) {
  const row = db
    .prepare(
      `SELECT s.*,
              (SELECT COUNT(*) FROM server_members WHERE server_id = s.id) as member_count,
              CASE WHEN sf.user_id IS NOT NULL THEN 1 ELSE 0 END as is_favorite,
              COALESCE(snp.level, 'all') as notification_level,
              COALESCE(snp.show_all_channels, 1) as show_all_channels,
              COALESCE(snp.hide_muted_channels, 0) as hide_muted_channels,
              COALESCE(snp.allow_server_dms, 1) as allow_server_dms,
              COALESCE(snp.allow_message_requests, 1) as allow_message_requests
       FROM servers s
       LEFT JOIN server_favorites sf ON sf.server_id = s.id AND sf.user_id = ?
       LEFT JOIN server_notification_prefs snp ON snp.server_id = s.id AND snp.user_id = ?
       WHERE s.id = ? AND COALESCE(s.deleted, 0) = 0`
    )
    .get(userId, userId, serverId) as
    | {
        id: string;
        name: string;
        description: string;
        icon_url: string | null;
        banner_url?: string | null;
        accent_color?: string;
        theme_preset?: string;
        category?: string;
        custom_badge_label?: string;
        custom_badge_color?: string;
        custom_badge_icon?: string;
        official_badge_key?: ServerOfficialBadgeKey;
        owner_id: string;
        is_discoverable: number;
        moderation_level: 'low' | 'medium' | 'high';
        blocked_words: string;
        block_links: number;
        slowmode_seconds: number;
        invites_paused?: number;
        raid_protection?: number;
        require_verified_email?: number;
        rules_channel_id?: string | null;
        updates_channel_id?: string | null;
        created_at: string;
        member_count: number;
        is_favorite: number;
        notification_level: 'all' | 'mentions' | 'muted';
        show_all_channels: number;
        hide_muted_channels: number;
        allow_server_dms: number;
        allow_message_requests: number;
      }
    | undefined;

  if (!row) return null;

  const chRows = db
    .prepare(`SELECT id FROM channels WHERE server_id = ? AND COALESCE(deleted, 0) = 0 AND type IN ('text', 'announcement')`)
    .all(serverId) as { id: string }[];
  let unreadCount = 0;
  for (const ch of chRows) {
    if (!canViewChannel(db, ch.id, userId)) continue;
    const receipt = db
      .prepare(`SELECT last_read_at FROM read_receipts WHERE user_id = ? AND target_type = 'channel' AND target_id = ?`)
      .get(userId, ch.id) as { last_read_at: string } | undefined;
    const cntRow = db
      .prepare(
        `SELECT COUNT(*) as cnt FROM messages WHERE channel_id = ? AND author_id != ? AND deleted_at IS NULL AND thread_id IS NULL AND created_at > ?`
      )
      .get(ch.id, userId, receipt?.last_read_at || '1970-01-01') as { cnt: number };
    unreadCount += cntRow.cnt;
  }

  const boostCount = (
    db.prepare(`SELECT COUNT(*) as cnt FROM server_boosts WHERE server_id = ?`).get(serverId) as { cnt: number }
  ).cnt;
  const boostLevel = boostCount >= 10 ? 3 : boostCount >= 5 ? 2 : boostCount >= 2 ? 1 : 0;
  const myBoosted = Boolean(
    db.prepare(`SELECT 1 FROM server_boosts WHERE server_id = ? AND user_id = ?`).get(serverId, userId)
  );
  const hasOfficialBot = Boolean(
    db
      .prepare(`SELECT 1 FROM server_bots WHERE server_id = ? AND bot_id = 'bot-orbit-official' AND enabled = 1`)
      .get(serverId)
  );
  const activeVoiceCount = (
    db
      .prepare(
        `SELECT COUNT(*) as cnt
         FROM voice_sessions vs
         JOIN channels c ON c.id = vs.channel_id
         WHERE c.server_id = ?`
      )
      .get(serverId) as { cnt: number }
  ).cnt;

  let onlineCount = 0;
  if (isUserOnline) {
    const srvMembers = db
      .prepare(
        `SELECT sm.user_id, p.preferred_status
         FROM server_members sm
         JOIN profiles p ON p.user_id = sm.user_id
         WHERE sm.server_id = ?`
      )
      .all(serverId) as Array<{ user_id: string; preferred_status: string }>;
    for (const m of srvMembers) {
      if (isUserOnline(m.user_id) && m.preferred_status !== 'offline') {
        onlineCount += 1;
      }
    }
  }

  const ownerEmailRow = db.prepare(`SELECT email FROM users WHERE id = ?`).get(row.owner_id) as
    | { email: string }
    | undefined;
  const serverBadges: ServerBadgeMeta[] = [];
  if (ownerEmailRow?.email?.toLowerCase() === FOUNDER_EMAIL) {
    serverBadges.push(SERVER_BADGE_CATALOG.founder_official);
  }
  if (boostLevel >= 3) {
    serverBadges.push(SERVER_BADGE_CATALOG.boost_tier_3);
  } else if (boostLevel === 2) {
    serverBadges.push(SERVER_BADGE_CATALOG.boost_tier_2);
  } else if (boostLevel === 1 || boostCount >= 1) {
    serverBadges.push(SERVER_BADGE_CATALOG.boost_tier_1);
  }
  if (row.is_discoverable === 1) {
    serverBadges.push(SERVER_BADGE_CATALOG.verified_community);
  }
  if (hasOfficialBot) {
    serverBadges.push(SERVER_BADGE_CATALOG.orbit_bot_powered);
  }

  return {
    id: row.id,
    name: row.name,
    description: row.description,
    iconUrl: row.icon_url,
    bannerUrl: row.banner_url || null,
    accentColor: row.accent_color || '#7C3AED',
    themePreset: (row.theme_preset || 'cosmic') as ServerSummary['themePreset'],
    category: (row.category || 'general') as ServerSummary['category'],
    customBadgeLabel: row.custom_badge_label || '',
    customBadgeColor: row.custom_badge_color || '#A855F7',
    customBadgeIcon: (row.custom_badge_icon || 'sparkles') as ServerSummary['customBadgeIcon'],
    officialBadgeKey: (ALL_SERVER_OFFICIAL_BADGE_KEYS.includes(row.official_badge_key as ServerOfficialBadgeKey)
      ? row.official_badge_key
      : 'none') as ServerOfficialBadgeKey,
    ownerId: row.owner_id,
    isDiscoverable: row.is_discoverable === 1,
    moderationLevel: row.moderation_level,
    blockedWords: row.blocked_words,
    blockLinks: row.block_links === 1,
    slowmodeSeconds: row.slowmode_seconds,
    isFavorite: row.is_favorite === 1,
    notificationLevel: row.notification_level,
    memberPrefs: {
      showAllChannels: row.show_all_channels !== 0,
      hideMutedChannels: row.hide_muted_channels === 1,
      allowServerDms: row.allow_server_dms !== 0,
      allowMessageRequests: row.allow_message_requests !== 0,
    },
    memberCount: row.member_count,
    onlineCount,
    unreadCount,
    activeVoiceCount,
    boostCount,
    boostLevel,
    myBoosted,
    hasOfficialBot,
    invitesPaused: row.invites_paused === 1,
    raidProtection: row.raid_protection === 1,
    requireVerifiedEmail: row.require_verified_email === 1,
    rulesChannelId: row.rules_channel_id || null,
    updatesChannelId: row.updates_channel_id || null,
    serverBadges,
    createdAt: row.created_at,
  };
}

export function createServerRoutes(db: Database.Database, hub: OrbitRealtimeHub): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(db);

  // List user's joined servers
  router.get('/servers', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.userId!;
    const rows = db
      .prepare(
        `SELECT s.id
         FROM servers s
         JOIN server_members sm ON sm.server_id = s.id
         LEFT JOIN server_favorites sf ON sf.server_id = s.id AND sf.user_id = ?
         WHERE sm.user_id = ? AND COALESCE(s.deleted, 0) = 0
         ORDER BY sf.created_at DESC, s.created_at ASC`
      )
      .all(userId, userId) as { id: string }[];

    const servers = rows.map((r) => buildServerSummary(db, r.id, userId, hub.isUserOnline)).filter(Boolean);
    res.json({ servers });
  });

  // Discover public servers
  router.get('/servers/discover', requireAuth, (req: AuthenticatedRequest, res) => {
    const q = String(req.query.q || '').trim();
    const category = String(req.query.category || '').trim();
    const userId = req.userId!;

    const conditions = ['is_discoverable = 1', 'COALESCE(is_suspended, 0) = 0', 'COALESCE(deleted, 0) = 0'];
    const params: unknown[] = [];
    if (q) {
      conditions.push('(name LIKE ? OR description LIKE ?)');
      params.push(`%${q}%`, `%${q}%`);
    }
    if (category && category !== 'all') {
      conditions.push("COALESCE(category, 'general') = ?");
      params.push(category);
    }

    const rows = db
      .prepare(`SELECT id FROM servers WHERE ${conditions.join(' AND ')} ORDER BY created_at DESC LIMIT 40`)
      .all(...params) as { id: string }[];

    const joinedSet = new Set(
      (db.prepare(`SELECT server_id FROM server_members WHERE user_id = ?`).all(userId) as { server_id: string }[]).map(
        (r) => r.server_id
      )
    );

    const servers = rows
      .map((r) => {
        const s = buildServerSummary(db, r.id, userId, hub.isUserOnline);
        if (!s) return null;
        return { ...s, isJoined: joinedSet.has(s.id) };
      })
      .filter(Boolean);

    res.json({ servers });
  });

  // Create server with default roles & channels
  router.post('/servers', requireAuth, (req: AuthenticatedRequest, res) => {
    const parsed = createServerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Geçersiz sunucu verisi.' });
      return;
    }

    const userId = req.userId!;
    const serverId = crypto.randomUUID();
    const everyoneRoleId = crypto.randomUUID();
    const modRoleId = crypto.randomUUID();
    const adminRoleId = crypto.randomUUID();
    const tpl = SERVER_TEMPLATES[parsed.data.template as ServerTemplateId] || SERVER_TEMPLATES.blank;
    let firstTextChannelId = '';

    const tx = db.transaction(() => {
      db.prepare(
        `INSERT INTO servers (id, name, description, owner_id, is_discoverable)
         VALUES (?, ?, ?, ?, ?)`
      ).run(serverId, parsed.data.name, parsed.data.description, userId, parsed.data.isDiscoverable ? 1 : 0);

      db.prepare(`INSERT INTO server_members (server_id, user_id) VALUES (?, ?)`).run(serverId, userId);

      // Roles
      db.prepare(
        `INSERT INTO roles (id, server_id, name, color, position, is_default, is_admin, hoist, mentionable, icon, description) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(everyoneRoleId, serverId, '@herkes', '#94A3B8', 0, 1, 0, 0, 0, '', 'Sunucudaki tüm üyeler için temel izinler.');
      db.prepare(
        `INSERT INTO roles (id, server_id, name, color, position, is_default, is_admin, hoist, mentionable, icon, description) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(modRoleId, serverId, 'Moderatör', '#3B82F6', 10, 0, 0, 1, 1, '🛡️', 'Topluluk düzenini ve kurallarını koruyan yetkili.');
      db.prepare(
        `INSERT INTO roles (id, server_id, name, color, position, is_default, is_admin, hoist, mentionable, icon, description) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(adminRoleId, serverId, 'Yönetici', '#8B5CF6', 20, 0, 1, 1, 0, '👑', 'Tüm kanallara ve sunucu yönetimine tam erişim.');

      const permStmt = db.prepare(`INSERT INTO role_permissions (role_id, permission) VALUES (?, ?)`);
      for (const p of DEFAULT_MEMBER_PERMISSIONS) permStmt.run(everyoneRoleId, p);
      for (const p of DEFAULT_MODERATOR_PERMISSIONS) permStmt.run(modRoleId, p);
      for (const p of DEFAULT_ADMIN_PERMISSIONS) permStmt.run(adminRoleId, p);

      for (const extraRole of tpl.defaultRoles) {
        const erId = crypto.randomUUID();
        db.prepare(
          `INSERT INTO roles (id, server_id, name, color, position, is_default, is_admin) VALUES (?, ?, ?, ?, ?, 0, 0)`
        ).run(erId, serverId, extraRole.name, extraRole.color, extraRole.position);
        for (const p of DEFAULT_MEMBER_PERMISSIONS) permStmt.run(erId, p);
      }

      db.prepare(`INSERT INTO member_roles (server_id, user_id, role_id) VALUES (?, ?, ?)`).run(
        serverId,
        userId,
        adminRoleId
      );

      // Template categories & channels
      let pos = 0;
      let fallbackChannelId = '';
      for (const cat of tpl.categories) {
        const catId = crypto.randomUUID();
        db.prepare(
          `INSERT INTO channels (id, server_id, parent_id, name, topic, type, position) VALUES (?, ?, NULL, ?, '', 'category', ?)`
        ).run(catId, serverId, cat.name, pos++);
        for (const ch of cat.channels) {
          const cid = crypto.randomUUID();
          if (!firstTextChannelId && ch.type === 'text') {
            firstTextChannelId = cid;
          } else if (!fallbackChannelId && ch.type === 'announcement') {
            fallbackChannelId = cid;
          }
          db.prepare(
            `INSERT INTO channels (id, server_id, parent_id, name, topic, type, position, is_stage)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
          ).run(cid, serverId, catId, ch.name, ch.topic, ch.type, pos++, ch.isStage ? 1 : 0);
        }
      }
      if (!firstTextChannelId) firstTextChannelId = fallbackChannelId;
    });
    tx();
    checkpointDb(db, 'TRUNCATE');

    awardActivityXp(db, userId, 'server');
    const server = buildServerSummary(db, serverId, userId, hub.isUserOnline);
    res.status(201).json({ server, defaultChannelId: firstTextChannelId });
  });

  // Get full server details (channels filtered strictly by user permission!)
  router.get('/servers/:serverId', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    const userId = req.userId!;

    if (!isServerMember(db, serverId, userId)) {
      res.status(403).json({ error: 'Bu sunucunun üyesi değilsiniz.' });
      return;
    }

    const server = buildServerSummary(db, serverId, userId, hub.isUserOnline);
    if (!server) {
      res.status(404).json({ error: 'Sunucu bulunamadı.' });
      return;
    }

    const myPermissions = Array.from(getMemberPermissions(db, serverId, userId));

    const allChannels = db
      .prepare(`SELECT * FROM channels WHERE server_id = ? AND COALESCE(deleted, 0) = 0 ORDER BY position ASC, created_at ASC`)
      .all(serverId) as Array<{
      id: string;
      server_id: string;
      parent_id: string | null;
      name: string;
      topic: string;
      type: 'category' | 'text' | 'voice' | 'announcement' | 'forum';
      position: number;
      is_private: number;
      is_stage?: number;
      is_locked?: number;
      slowmode_seconds?: number;
      created_at: string;
    }>;

    const voiceCounts = new Map<string, number>();
    const vcRows = db
      .prepare(`SELECT channel_id, COUNT(*) as cnt FROM voice_sessions GROUP BY channel_id`)
      .all() as { channel_id: string; cnt: number }[];
    for (const r of vcRows) voiceCounts.set(r.channel_id, r.cnt);

    const prefMap = new Map<string, { isFavorite: boolean; isPinned: boolean; isMuted: boolean }>();
    const prefRows = db
      .prepare(
        `SELECT ucp.channel_id, ucp.is_favorite, ucp.is_pinned, ucp.is_muted
         FROM user_channel_preferences ucp
         JOIN channels c ON c.id = ucp.channel_id
         WHERE ucp.user_id = ? AND c.server_id = ?`
      )
      .all(userId, serverId) as Array<{
      channel_id: string;
      is_favorite: number;
      is_pinned: number;
      is_muted: number;
    }>;
    for (const pr of prefRows) {
      prefMap.set(pr.channel_id, {
        isFavorite: pr.is_favorite === 1,
        isPinned: pr.is_pinned === 1,
        isMuted: pr.is_muted === 1,
      });
    }

    const roleAccessMap = new Map<string, string[]>();
    const roleAccessRows = db
      .prepare(
        `SELECT cra.channel_id, cra.role_id
         FROM channel_role_access cra
         JOIN channels c ON c.id = cra.channel_id
         WHERE c.server_id = ? AND cra.can_view = 1`
      )
      .all(serverId) as Array<{ channel_id: string; role_id: string }>;
    for (const rar of roleAccessRows) {
      const list = roleAccessMap.get(rar.channel_id) || [];
      list.push(rar.role_id);
      roleAccessMap.set(rar.channel_id, list);
    }

    const visibleChannels = allChannels
      .filter((ch) => ch.type === 'category' || canViewChannel(db, ch.id, userId))
      .map((ch) => {
        const receipt = db
          .prepare(`SELECT last_read_at FROM read_receipts WHERE user_id = ? AND target_type = 'channel' AND target_id = ?`)
          .get(userId, ch.id) as { last_read_at: string } | undefined;
        let unreadCount = 0;
        if (ch.type === 'text' || ch.type === 'announcement') {
          const unreadRow = db
            .prepare(
              `SELECT COUNT(*) as cnt FROM messages WHERE channel_id = ? AND author_id != ? AND deleted_at IS NULL AND thread_id IS NULL AND created_at > ?`
            )
            .get(ch.id, userId, receipt?.last_read_at || '1970-01-01') as { cnt: number };
          unreadCount = unreadRow.cnt;
        }
        const pref = prefMap.get(ch.id);
        return {
          id: ch.id,
          serverId: ch.server_id,
          parentId: ch.parent_id,
          name: ch.name,
          topic: ch.topic,
          type: ch.type,
          position: ch.position,
          isPrivate: ch.is_private === 1,
          isStage: ch.is_stage === 1,
          isLocked: ch.is_locked === 1,
          slowmodeSeconds: ch.slowmode_seconds ?? 0,
          unreadCount,
          voiceParticipantCount: voiceCounts.get(ch.id) || 0,
          isFavorite: pref?.isFavorite ?? false,
          isPinned: pref?.isPinned ?? false,
          isMuted: pref?.isMuted ?? false,
          allowedRoleIds: roleAccessMap.get(ch.id) || [],
          createdAt: ch.created_at,
        };
      });

    const roleRows = db
      .prepare(`SELECT * FROM roles WHERE server_id = ? ORDER BY position DESC, created_at ASC`)
      .all(serverId) as Array<{
      id: string;
      server_id: string;
      name: string;
      color: string;
      position: number;
      is_default: number;
      is_admin: number;
      hoist?: number;
      mentionable?: number;
      icon?: string;
      description?: string;
      is_booster_role?: number;
    }>;

    const totalMembersCount = (
      db.prepare(`SELECT COUNT(*) as cnt FROM server_members WHERE server_id = ?`).get(serverId) as { cnt: number }
    ).cnt;

    const roles = roleRows.map((r) => {
      const perms = db
        .prepare(`SELECT permission FROM role_permissions WHERE role_id = ?`)
        .all(r.id) as { permission: Permission }[];
      const memberCount =
        r.is_default === 1
          ? totalMembersCount
          : (
              db
                .prepare(`SELECT COUNT(*) as cnt FROM member_roles WHERE server_id = ? AND role_id = ?`)
                .get(serverId, r.id) as { cnt: number }
            ).cnt;
      return {
        id: r.id,
        serverId: r.server_id,
        name: r.name,
        color: r.color,
        position: r.position,
        isDefault: r.is_default === 1,
        isAdmin: r.is_admin === 1,
        hoist: r.hoist === 1,
        mentionable: r.mentionable === 1,
        icon: r.icon || '',
        description: r.description || '',
        isBoosterRole: r.is_booster_role === 1,
        memberCount,
        permissions: perms.map((p) => p.permission),
      };
    });

    const mutedMembers = db
      .prepare(`SELECT user_id FROM server_members WHERE server_id = ? AND muted_until IS NOT NULL`)
      .all(serverId) as Array<{ user_id: string }>;
    for (const mm of mutedMembers) {
      clearExpiredMemberMute(db, serverId, mm.user_id);
    }

    const memberRows = db
      .prepare(`SELECT * FROM server_members WHERE server_id = ? ORDER BY joined_at ASC`)
      .all(serverId) as Array<{
      server_id: string;
      user_id: string;
      nickname: string | null;
      server_pronouns?: string;
      server_bio?: string;
      server_avatar_frame?: string;
      server_profile_effect?: string;
      server_nameplate_style?: string;
      server_display_name_style?: string;
      server_card_frame_style?: string;
      muted_until: string | null;
      muted_at?: string | null;
      mute_reason?: string | null;
      mute_scope?: 'all' | 'text' | 'voice' | null;
      joined_at: string;
    }>;

    const members = memberRows
      .map((m) => {
        const profile = getProfileByUserId(db, m.user_id, hub.isUserOnline);
        if (!profile) return null;
        const mRoles = db
          .prepare(`SELECT role_id FROM member_roles WHERE server_id = ? AND user_id = ?`)
          .all(serverId, m.user_id) as { role_id: string }[];
        return {
          serverId: m.server_id,
          userId: m.user_id,
          nickname: m.nickname,
          serverPronouns: m.server_pronouns || '',
          serverBio: m.server_bio || '',
          serverAvatarFrame: (m.server_avatar_frame || 'inherit') as AvatarFrameKey | 'inherit',
          serverProfileEffect: (m.server_profile_effect || 'inherit') as ProfileEffectKey | 'inherit',
          serverNameplateStyle: (m.server_nameplate_style || 'inherit') as NameplateStyleKey | 'inherit',
          serverDisplayNameStyle: (m.server_display_name_style || 'inherit') as DisplayNameStyleKey | 'inherit',
          serverCardFrameStyle: (m.server_card_frame_style || 'inherit') as CardFrameStyleKey | 'inherit',
          mutedUntil: m.muted_until,
          mutedAt: m.muted_at ?? null,
          muteReason: m.mute_reason ?? '',
          muteScope: (m.mute_scope as 'all' | 'text' | 'voice') || 'all',
          joinedAt: m.joined_at,
          profile,
          roleIds: mRoles.map((r) => r.role_id),
          highestRolePosition: getMemberHighestRolePosition(db, serverId, m.user_id),
        };
      })
      .filter(Boolean);

    const bans = myPermissions.includes('BAN_MEMBERS')
      ? (
          db
            .prepare(`SELECT user_id, reason, created_at FROM server_bans WHERE server_id = ?`)
            .all(serverId) as { user_id: string; reason: string; created_at: string }[]
        ).map((b) => ({
          userId: b.user_id,
          reason: b.reason,
          createdAt: b.created_at,
          profile: getProfileByUserId(db, b.user_id, hub.isUserOnline),
        }))
      : [];

    // Also include active voice sessions for visible voice channels
    const voiceParticipantsByChannel: Record<string, unknown[]> = {};
    for (const ch of visibleChannels) {
      if (ch.type !== 'voice') continue;
      const vsRows = db
        .prepare(`SELECT * FROM voice_sessions WHERE channel_id = ? ORDER BY joined_at ASC`)
        .all(ch.id) as Array<{
        user_id: string;
        channel_id: string;
        muted: number;
        deafened: number;
        server_muted: number;
        video_enabled: number;
        screen_sharing: number;
        hand_raised?: number;
        is_speaker?: number;
        joined_at: string;
      }>;
      voiceParticipantsByChannel[ch.id] = vsRows
        .map((r) => {
          const profile = getProfileByUserId(db, r.user_id, hub.isUserOnline);
          if (!profile) return null;
          return {
            userId: r.user_id,
            channelId: r.channel_id,
            profile,
            muted: r.muted === 1,
            deafened: r.deafened === 1,
            serverMuted: r.server_muted === 1,
            videoEnabled: r.video_enabled === 1,
            screenSharing: r.screen_sharing === 1,
            handRaised: r.hand_raised === 1,
            isSpeaker: r.is_speaker !== 0,
            speaking: false,
            joinedAt: r.joined_at,
          };
        })
        .filter(Boolean);
    }

    res.json({
      server,
      channels: visibleChannels,
      roles,
      members,
      myPermissions,
      bans,
      voiceParticipantsByChannel,
    });
  });

  // Update server settings
  router.patch('/servers/:serverId', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    const userId = req.userId!;

    if (!hasServerPermission(db, serverId, userId, 'MANAGE_SERVER')) {
      res.status(403).json({ error: 'Sunucu ayarlarını düzenleme yetkiniz yok.' });
      return;
    }

    const current = db.prepare(`SELECT * FROM servers WHERE id = ?`).get(serverId) as
      | {
          name: string;
          description: string;
          is_discoverable: number;
          moderation_level: string;
          blocked_words: string;
          block_links: number;
          slowmode_seconds: number;
          invites_paused?: number;
          raid_protection?: number;
          require_verified_email?: number;
          rules_channel_id?: string | null;
          updates_channel_id?: string | null;
        }
      | undefined;

    if (!current) {
      res.status(404).json({ error: 'Sunucu bulunamadı.' });
      return;
    }

    let name = current.name;
    if (req.body?.name !== undefined) {
      if (typeof req.body.name !== 'string' || req.body.name.trim().length < 2 || req.body.name.trim().length > 50) {
        res.status(400).json({ error: 'Sunucu adı 2 ile 50 karakter arasında olmalıdır.' });
        return;
      }
      name = req.body.name.trim().slice(0, 50);
    }

    let description = current.description;
    if (req.body?.description !== undefined) {
      if (typeof req.body.description !== 'string') {
        res.status(400).json({ error: 'Sunucu açıklaması metin olmalıdır.' });
        return;
      }
      description = req.body.description.trim().slice(0, 240);
    }

    const isDiscoverable = typeof req.body?.isDiscoverable === 'boolean' ? (req.body.isDiscoverable ? 1 : 0) : current.is_discoverable;

    let moderationLevel = current.moderation_level;
    if (req.body?.moderationLevel !== undefined) {
      if (!['low', 'medium', 'high'].includes(String(req.body.moderationLevel))) {
        res.status(400).json({ error: 'Geçersiz moderasyon düzeyi.' });
        return;
      }
      moderationLevel = String(req.body.moderationLevel);
    }

    const blockedWords = typeof req.body?.blockedWords === 'string' ? req.body.blockedWords.slice(0, 500) : current.blocked_words;
    const blockLinks = typeof req.body?.blockLinks === 'boolean' ? (req.body.blockLinks ? 1 : 0) : current.block_links;

    let slowmodeSeconds = current.slowmode_seconds;
    if (req.body?.slowmodeSeconds !== undefined) {
      if (typeof req.body.slowmodeSeconds !== 'number' || !Number.isFinite(req.body.slowmodeSeconds) || req.body.slowmodeSeconds < 0) {
        res.status(400).json({ error: 'Yavaş mod süresi 0 veya pozitif bir sayı olmalıdır.' });
        return;
      }
      slowmodeSeconds = Math.max(0, Math.min(21600, Math.floor(req.body.slowmodeSeconds)));
    }

    const invitesPaused = typeof req.body?.invitesPaused === 'boolean' ? (req.body.invitesPaused ? 1 : 0) : (current.invites_paused ?? 0);
    const raidProtection = typeof req.body?.raidProtection === 'boolean' ? (req.body.raidProtection ? 1 : 0) : (current.raid_protection ?? 0);
    const requireVerifiedEmail = typeof req.body?.requireVerifiedEmail === 'boolean' ? (req.body.requireVerifiedEmail ? 1 : 0) : (current.require_verified_email ?? 0);

    let rulesChannelId = current.rules_channel_id ?? null;
    if (req.body?.rulesChannelId !== undefined) {
      if (!req.body.rulesChannelId) {
        rulesChannelId = null;
      } else {
        const ch = db.prepare(`SELECT id FROM channels WHERE id = ? AND server_id = ?`).get(String(req.body.rulesChannelId), serverId) as { id: string } | undefined;
        if (!ch) {
          res.status(400).json({ error: 'Geçersiz kurallar kanalı seçimi.' });
          return;
        }
        rulesChannelId = ch.id;
      }
    }
    let updatesChannelId = current.updates_channel_id ?? null;
    if (req.body?.updatesChannelId !== undefined) {
      if (!req.body.updatesChannelId) {
        updatesChannelId = null;
      } else {
        const ch = db.prepare(`SELECT id FROM channels WHERE id = ? AND server_id = ?`).get(String(req.body.updatesChannelId), serverId) as { id: string } | undefined;
        if (!ch) {
          res.status(400).json({ error: 'Geçersiz güncelleme kanalı seçimi.' });
          return;
        }
        updatesChannelId = ch.id;
      }
    }

    const tx = db.transaction(() => {
      db.prepare(
        `UPDATE servers
         SET name = ?, description = ?, is_discoverable = ?, moderation_level = ?, blocked_words = ?, block_links = ?, slowmode_seconds = ?,
             invites_paused = ?, raid_protection = ?, require_verified_email = ?, rules_channel_id = ?, updates_channel_id = ?
         WHERE id = ?`
      ).run(
        name,
        description,
        isDiscoverable,
        moderationLevel,
        blockedWords,
        blockLinks,
        slowmodeSeconds,
        invitesPaused,
        raidProtection,
        requireVerifiedEmail,
        rulesChannelId,
        updatesChannelId,
        serverId
      );

      if (isDiscoverable === 1) {
        const chCount = db
          .prepare(`SELECT COUNT(*) as cnt FROM channels WHERE server_id = ? AND type != 'category'`)
          .get(serverId) as { cnt: number };
        const srvRow = db.prepare(`SELECT owner_id FROM servers WHERE id = ?`).get(serverId) as
          | { owner_id: string }
          | undefined;
        if (chCount.cnt >= 2 && srvRow) {
          grantBadge(db, srvRow.owner_id, 'orbit_partner');
          hub.broadcastPresence(srvRow.owner_id);
        }
      }

      addModerationLog(db, serverId, userId, 'SUNUCU_GÜNCELLENDİ', null, `Sunucu ayarları güncellendi: ${name}`);
    });
    tx();
    checkpointDb(db, 'TRUNCATE');

    hub.sendToRoom(`server:${serverId}`, { type: 'server:updated', payload: { serverId } });
    res.json({ server: buildServerSummary(db, serverId, userId, hub.isUserOnline) });
  });

  // Emergency channel lockdown toggle + template export
  router.post('/servers/:serverId/security/lockdown', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    const userId = req.userId!;
    if (!hasServerPermission(db, serverId, userId, 'MANAGE_SERVER')) {
      res.status(403).json({ error: 'Acil güvenlik kilidi için Sunucuyu Yönet yetkisi gereklidir.' });
      return;
    }
    const locked = Boolean(req.body?.locked);
    const result = db
      .prepare(`UPDATE channels SET is_locked = ? WHERE server_id = ? AND type IN ('text', 'announcement', 'forum')`)
      .run(locked ? 1 : 0, serverId);
    addModerationLog(
      db,
      serverId,
      userId,
      locked ? 'ACİL_KİLİT_ETKİN' : 'ACİL_KİLİT_KALDIRILDI',
      null,
      `${result.changes} kanal ${locked ? 'kilitlendi' : 'açıldı'}`
    );
    hub.sendToRoom(`server:${serverId}`, { type: 'server:updated', payload: { serverId } });
    res.json({ ok: true, locked, affectedChannels: result.changes });
  });

  router.get('/servers/:serverId/template-export', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    const userId = req.userId!;
    if (!hasServerPermission(db, serverId, userId, 'MANAGE_SERVER')) {
      res.status(403).json({ error: 'Şablon dışa aktarma yetkiniz yok.' });
      return;
    }
    const srv = db.prepare(`SELECT name, description, moderation_level, category FROM servers WHERE id = ?`).get(serverId) as
      | { name: string; description: string; moderation_level: string; category?: string }
      | undefined;
    if (!srv) {
      res.status(404).json({ error: 'Sunucu bulunamadı.' });
      return;
    }
    const chRows = db
      .prepare(`SELECT id, parent_id, name, topic, type, is_stage, is_private FROM channels WHERE server_id = ? ORDER BY position ASC`)
      .all(serverId) as Array<{
      id: string;
      parent_id: string | null;
      name: string;
      topic: string;
      type: string;
      is_stage?: number;
      is_private: number;
    }>;
    const roleRows = db
      .prepare(`SELECT name, color, position, is_default, is_admin, hoist, mentionable, icon, description FROM roles WHERE server_id = ? ORDER BY position DESC`)
      .all(serverId) as Array<{
      name: string;
      color: string;
      position: number;
      is_default: number;
      is_admin: number;
      hoist?: number;
      mentionable?: number;
      icon?: string;
      description?: string;
    }>;

    const categories = chRows
      .filter((c) => c.type === 'category')
      .map((cat) => ({
        name: cat.name,
        channels: chRows
          .filter((c) => c.parent_id === cat.id && c.type !== 'category')
          .map((c) => ({
            name: c.name,
            type: c.type,
            topic: c.topic,
            isStage: c.is_stage === 1,
            isPrivate: c.is_private === 1,
          })),
      }));
    const uncategorized = chRows
      .filter((c) => !c.parent_id && c.type !== 'category')
      .map((c) => ({
        name: c.name,
        type: c.type,
        topic: c.topic,
        isStage: c.is_stage === 1,
        isPrivate: c.is_private === 1,
      }));

    res.json({
      template: {
        orbitTemplateVersion: 1,
        name: srv.name,
        description: srv.description,
        category: srv.category || 'general',
        moderationLevel: srv.moderation_level,
        exportedAt: new Date().toISOString(),
        roles: roleRows.map((r) => ({
          name: r.name,
          color: r.color,
          position: r.position,
          isDefault: r.is_default === 1,
          isAdmin: r.is_admin === 1,
          hoist: r.hoist === 1,
          mentionable: r.mentionable === 1,
          icon: r.icon || '',
          description: r.description || '',
        })),
        categories,
        uncategorizedChannels: uncategorized,
      },
    });
  });

  // Upload server icon
  router.post(
    '/servers/:serverId/icon',
    requireAuth,
    uploadMiddleware.single('icon'),
    (req: AuthenticatedRequest, res) => {
      const serverId = String(req.params.serverId);
      if (!hasServerPermission(db, serverId, req.userId!, 'MANAGE_SERVER')) {
        res.status(403).json({ error: 'Sunucu simgesini değiştirme yetkiniz yok.' });
        return;
      }
      const file = req.file;
      if (!file || !file.mimetype.startsWith('image/')) {
        res.status(400).json({ error: 'Geçerli bir görsel seçin.' });
        return;
      }
      const attachmentId = crypto.randomUUID();
      db.prepare(
        `INSERT INTO message_attachments (id, uploader_id, file_name, mime_type, size_bytes, storage_path)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(attachmentId, req.userId!, sanitizeFileName(file.originalname), file.mimetype, file.size, file.filename);
      const iconUrl = `/api/files/${attachmentId}`;
      db.prepare(`UPDATE servers SET icon_url = ? WHERE id = ?`).run(iconUrl, serverId);
      hub.sendToRoom(`server:${serverId}`, { type: 'server:updated', payload: { serverId } });
      res.json({ iconUrl, server: buildServerSummary(db, serverId, req.userId!, hub.isUserOnline) });
    }
  );

  // Customize server visual identity (accent color, theme preset, category, custom badge, banner)
  router.patch('/servers/:serverId/identity', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    const userId = req.userId!;
    if (!isServerOwner(db, serverId, userId) && !hasServerPermission(db, serverId, userId, 'MANAGE_SERVER')) {
      res.status(403).json({ error: 'Sunucu görsel kimliğini düzenlemek için yetkiniz yok.' });
      return;
    }

    const current = db.prepare(`SELECT * FROM servers WHERE id = ?`).get(serverId) as
      | {
          accent_color?: string;
          theme_preset?: string;
          category?: string;
          custom_badge_label?: string;
          custom_badge_color?: string;
          custom_badge_icon?: string;
          official_badge_key?: ServerOfficialBadgeKey;
        }
      | undefined;
    if (!current) {
      res.status(404).json({ error: 'Sunucu bulunamadı.' });
      return;
    }

    const validCategories = ['general', 'gaming', 'tech', 'creative', 'study', 'music', 'community'];
    const validThemes = ['cosmic', 'aurora', 'ember', 'cyber', 'emerald', 'obsidian'];
    const validIcons = ['orbit', 'star', 'shield', 'rocket', 'crown', 'gem', 'flame', 'bolt', 'calendar', 'sparkles'];

    const actorRow = db.prepare(`SELECT email FROM users WHERE id = ?`).get(userId) as { email?: string } | undefined;
    const isFounder =
      actorRow?.email?.toLowerCase() === FOUNDER_EMAIL ||
      Boolean(db.prepare(`SELECT 1 FROM user_badges WHERE user_id = ? AND badge_key = 'platform_founder'`).get(userId));

    let nextOfficialBadge: ServerOfficialBadgeKey = current.official_badge_key || 'none';
    if (typeof req.body?.officialBadgeKey === 'string') {
      const requested = req.body.officialBadgeKey as ServerOfficialBadgeKey;
      if (!ALL_SERVER_OFFICIAL_BADGE_KEYS.includes(requested)) {
        res.status(400).json({ error: 'Geçersiz sunucu rozeti seçimi.' });
        return;
      }
      if ((requested === 'orbit_official' || requested === 'orbit_partner') && !isFounder) {
        res.status(403).json({
          error: 'Orbit Resmî Sunucusu ve Orbit Partneri rozetlerini yalnızca platform kurucusu tanımlayabilir.',
        });
        return;
      }
      nextOfficialBadge = requested;
    }

    const accentColor =
      typeof req.body?.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(req.body.accentColor)
        ? req.body.accentColor
        : current.accent_color || '#7C3AED';
    const themePreset = validThemes.includes(req.body?.themePreset)
      ? req.body.themePreset
      : current.theme_preset || 'cosmic';
    const category = validCategories.includes(req.body?.category)
      ? req.body.category
      : current.category || 'general';
    const customBadgeLabel =
      typeof req.body?.customBadgeLabel === 'string'
        ? req.body.customBadgeLabel.trim().slice(0, 28)
        : current.custom_badge_label || '';
    const customBadgeColor =
      typeof req.body?.customBadgeColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(req.body.customBadgeColor)
        ? req.body.customBadgeColor
        : current.custom_badge_color || '#A855F7';
    const customBadgeIcon = validIcons.includes(req.body?.customBadgeIcon)
      ? req.body.customBadgeIcon
      : current.custom_badge_icon || 'sparkles';

    db.prepare(
      `UPDATE servers
       SET accent_color = ?, theme_preset = ?, category = ?, custom_badge_label = ?, custom_badge_color = ?, custom_badge_icon = ?, official_badge_key = ?
       WHERE id = ?`
    ).run(
      accentColor,
      themePreset,
      category,
      customBadgeLabel,
      customBadgeColor,
      customBadgeIcon,
      nextOfficialBadge,
      serverId
    );

    addModerationLog(
      db,
      serverId,
      userId,
      'SUNUCU_KİMLİK_GÜNCELLENDİ',
      null,
      `Tema: ${themePreset} · Kategori: ${category} · Rozet: ${nextOfficialBadge}`
    );
    checkpointDb(db, 'TRUNCATE');
    hub.sendToRoom(`server:${serverId}`, { type: 'server:updated', payload: { serverId } });
    res.json({ server: buildServerSummary(db, serverId, userId, hub.isUserOnline) });
  });

  router.post(
    '/servers/:serverId/banner',
    requireAuth,
    uploadMiddleware.single('banner'),
    (req: AuthenticatedRequest, res) => {
      const serverId = String(req.params.serverId);
      if (!isServerOwner(db, serverId, req.userId!) && !hasServerPermission(db, serverId, req.userId!, 'MANAGE_SERVER')) {
        res.status(403).json({ error: 'Sunucu banner görselini değiştirme yetkiniz yok.' });
        return;
      }
      const file = req.file;
      if (!file || !file.mimetype.startsWith('image/')) {
        res.status(400).json({ error: 'Geçerli bir görsel seçin.' });
        return;
      }
      const attachmentId = crypto.randomUUID();
      db.prepare(
        `INSERT INTO message_attachments (id, uploader_id, file_name, mime_type, size_bytes, storage_path)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(attachmentId, req.userId!, sanitizeFileName(file.originalname), file.mimetype, file.size, file.filename);
      const bannerUrl = `/api/files/${attachmentId}`;
      db.prepare(`UPDATE servers SET banner_url = ? WHERE id = ?`).run(bannerUrl, serverId);
      hub.sendToRoom(`server:${serverId}`, { type: 'server:updated', payload: { serverId } });
      res.json({ bannerUrl, server: buildServerSummary(db, serverId, req.userId!, hub.isUserOnline) });
    }
  );

  router.delete('/servers/:serverId/banner', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    if (!isServerOwner(db, serverId, req.userId!) && !hasServerPermission(db, serverId, req.userId!, 'MANAGE_SERVER')) {
      res.status(403).json({ error: 'Sunucu banner görselini kaldırma yetkiniz yok.' });
      return;
    }
    db.prepare(`UPDATE servers SET banner_url = NULL WHERE id = ?`).run(serverId);
    hub.sendToRoom(`server:${serverId}`, { type: 'server:updated', payload: { serverId } });
    res.json({ server: buildServerSummary(db, serverId, req.userId!, hub.isUserOnline) });
  });

  // Favorite & notification preferences
  router.post('/servers/:serverId/favorite', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    const userId = req.userId!;
    if (!isServerMember(db, serverId, userId)) {
      res.status(403).json({ error: 'Üye değilsiniz.' });
      return;
    }
    const existing = db
      .prepare(`SELECT 1 FROM server_favorites WHERE user_id = ? AND server_id = ?`)
      .get(userId, serverId);
    if (existing) {
      db.prepare(`DELETE FROM server_favorites WHERE user_id = ? AND server_id = ?`).run(userId, serverId);
    } else {
      db.prepare(`INSERT INTO server_favorites (user_id, server_id) VALUES (?, ?)`).run(userId, serverId);
    }
    res.json({ isFavorite: !existing });
  });

  router.patch('/servers/:serverId/notifications', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    const userId = req.userId!;
    if (!isServerMember(db, serverId, userId)) {
      res.status(403).json({ error: 'Bu sunucunun üyesi değilsiniz.' });
      return;
    }
    const level = req.body?.level;
    if (!['all', 'mentions', 'muted'].includes(level)) {
      res.status(400).json({ error: 'Geçersiz bildirim düzeyi.' });
      return;
    }
    db.prepare(
      `INSERT INTO server_notification_prefs (user_id, server_id, level) VALUES (?, ?, ?)
       ON CONFLICT(user_id, server_id) DO UPDATE SET level = ?`
    ).run(userId, serverId, level, level);
    res.json({ level, server: buildServerSummary(db, serverId, userId, hub.isUserOnline) });
  });

  // Per-server member menu toggles (showAllChannels, hideMutedChannels, allowServerDms, allowMessageRequests)
  router.patch('/servers/:serverId/member-preferences', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    const userId = req.userId!;
    if (!isServerMember(db, serverId, userId)) {
      res.status(403).json({ error: 'Bu sunucunun üyesi değilsiniz.' });
      return;
    }

    db.prepare(
      `INSERT OR IGNORE INTO server_notification_prefs (user_id, server_id, level) VALUES (?, ?, 'all')`
    ).run(userId, serverId);

    const existing = db
      .prepare(
        `SELECT show_all_channels, hide_muted_channels, allow_server_dms, allow_message_requests
         FROM server_notification_prefs WHERE user_id = ? AND server_id = ?`
      )
      .get(userId, serverId) as
      | {
          show_all_channels: number;
          hide_muted_channels: number;
          allow_server_dms: number;
          allow_message_requests: number;
        }
      | undefined;

    const showAllChannels =
      typeof req.body?.showAllChannels === 'boolean'
        ? req.body.showAllChannels
        : (existing?.show_all_channels ?? 1) !== 0;
    const hideMutedChannels =
      typeof req.body?.hideMutedChannels === 'boolean'
        ? req.body.hideMutedChannels
        : (existing?.hide_muted_channels ?? 0) === 1;
    const allowServerDms =
      typeof req.body?.allowServerDms === 'boolean'
        ? req.body.allowServerDms
        : (existing?.allow_server_dms ?? 1) !== 0;
    const allowMessageRequests =
      typeof req.body?.allowMessageRequests === 'boolean'
        ? req.body.allowMessageRequests
        : (existing?.allow_message_requests ?? 1) !== 0;

    db.prepare(
      `UPDATE server_notification_prefs
       SET show_all_channels = ?, hide_muted_channels = ?, allow_server_dms = ?, allow_message_requests = ?
       WHERE user_id = ? AND server_id = ?`
    ).run(
      showAllChannels ? 1 : 0,
      hideMutedChannels ? 1 : 0,
      allowServerDms ? 1 : 0,
      allowMessageRequests ? 1 : 0,
      userId,
      serverId
    );

    res.json({
      memberPrefs: { showAllChannels, hideMutedChannels, allowServerDms, allowMessageRequests },
      server: buildServerSummary(db, serverId, userId, hub.isUserOnline),
    });
  });

  // Mark all readable channels in a server as read
  router.post('/servers/:serverId/read', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    const userId = req.userId!;
    if (!isServerMember(db, serverId, userId)) {
      res.status(403).json({ error: 'Bu sunucunun üyesi değilsiniz.' });
      return;
    }

    const chRows = db
      .prepare(`SELECT id FROM channels WHERE server_id = ? AND type IN ('text', 'announcement', 'forum')`)
      .all(serverId) as Array<{ id: string }>;

    const readableIds = chRows.filter((ch) => canViewChannel(db, ch.id, userId)).map((ch) => ch.id);
    const upsertReceipt = db.prepare(
      `INSERT INTO read_receipts (user_id, target_type, target_id, last_read_at, last_read_message_id)
       VALUES (?, 'channel', ?, datetime('now'), ?)
       ON CONFLICT(user_id, target_type, target_id) DO UPDATE SET
         last_read_at = datetime('now'),
         last_read_message_id = COALESCE(excluded.last_read_message_id, read_receipts.last_read_message_id)`
    );
    const latestMsgStmt = db.prepare(
      `SELECT id FROM messages WHERE channel_id = ? AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 1`
    );

    const tx = db.transaction(() => {
      for (const chId of readableIds) {
        const latest = latestMsgStmt.get(chId) as { id: string } | undefined;
        upsertReceipt.run(userId, chId, latest?.id || null);
      }
      db.prepare(`UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0 AND link LIKE ?`).run(
        userId,
        `/channels/${serverId}/%`
      );
    });
    tx();

    res.json({
      ok: true,
      markedCount: readableIds.length,
      server: buildServerSummary(db, serverId, userId, hub.isUserOnline),
    });
  });

  // Boost server using Orbit's ORBS reward economy
  router.post('/servers/:serverId/boost-orbs', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    const userId = req.userId!;
    const ORBS_BOOST_COST = 250;

    if (!isServerMember(db, serverId, userId)) {
      res.status(403).json({ error: 'Takviye yapmak için bu sunucunun üyesi olmalısınız.' });
      return;
    }

    const srvRow = db.prepare(`SELECT id, name FROM servers WHERE id = ?`).get(serverId) as
      | { id: string; name: string }
      | undefined;
    if (!srvRow) {
      res.status(404).json({ error: 'Sunucu bulunamadı.' });
      return;
    }

    const alreadyBoosted = db
      .prepare(`SELECT 1 FROM server_boosts WHERE server_id = ? AND user_id = ?`)
      .get(serverId, userId);
    if (alreadyBoosted) {
      res.status(409).json({ error: 'Bu sunucuya zaten aktif bir takviyeniz var.' });
      return;
    }

    let orbBalance = 0;
    let boosterRoleId = '';

    try {
      const tx = db.transaction(() => {
        const debitRes = debitUserOrbsAtomicInTx(db, {
          userId,
          amount: ORBS_BOOST_COST,
          txType: 'server_boost',
          referenceId: serverId,
          description: `${srvRow.name} sunucusuna ORBS Takviyesi`,
          metadata: { serverId, serverName: srvRow.name },
        });
        orbBalance = debitRes.wallet.orbBalance;

        db.prepare(`INSERT INTO server_boosts (id, server_id, user_id) VALUES (?, ?, ?)`).run(
          crypto.randomUUID(),
          serverId,
          userId
        );

        let boosterRole = db
          .prepare(`SELECT id FROM roles WHERE server_id = ? AND is_booster_role = 1 LIMIT 1`)
          .get(serverId) as { id: string } | undefined;
        if (!boosterRole) {
          const newRoleId = crypto.randomUUID();
          db.prepare(
            `INSERT INTO roles (id, server_id, name, color, position, is_default, is_admin, hoist, mentionable, icon, description, is_booster_role)
             VALUES (?, ?, 'Yörünge Koruyucusu', '#F472B6', 15, 0, 0, 1, 1, '🛡️', 'Bu sunucuya Orbit ORBS veya Nova ile takviye sağlayan destekçiler.', 1)`
          ).run(newRoleId, serverId);
          const permStmt = db.prepare(`INSERT INTO role_permissions (role_id, permission) VALUES (?, ?)`);
          for (const p of DEFAULT_MEMBER_PERMISSIONS) permStmt.run(newRoleId, p);
          boosterRole = { id: newRoleId };
        }
        boosterRoleId = boosterRole.id;
        db.prepare(`INSERT OR IGNORE INTO member_roles (server_id, user_id, role_id) VALUES (?, ?, ?)`).run(
          serverId,
          userId,
          boosterRole.id
        );
      });
      tx();
    } catch (err) {
      const status = (err as { status?: number })?.status || 400;
      const msg = err instanceof Error ? err.message : 'ORBS takviyesi tamamlanamadı.';
      res.status(status).json({ error: msg });
      return;
    }

    awardActivityXp(db, userId, 'boost');
    grantBadge(db, userId, 'server_booster');
    checkpointDb(db, 'TRUNCATE');

    hub.sendToUser(userId, {
      type: 'economy:updated',
      payload: {
        orbBalance,
        delta: -ORBS_BOOST_COST,
        reason: `${srvRow.name} sunucusuna ORBS takviyesi`,
      },
    });
    hub.broadcastPresence(userId);
    hub.sendToRoom(`server:${serverId}`, { type: 'member:updated', payload: { serverId } });
    hub.sendToRoom(`server:${serverId}`, { type: 'server:updated', payload: { serverId } });

    const server = buildServerSummary(db, serverId, userId, hub.isUserOnline);
    res.json({
      ok: true,
      orbBalance,
      boostCost: ORBS_BOOST_COST,
      boostCount: server?.boostCount ?? 1,
      boostLevel: server?.boostLevel ?? 0,
      boosterRoleId,
      server,
    });
  });

  // Join discoverable server
  router.post('/servers/:serverId/join', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    const userId = req.userId!;
    const srv = db
      .prepare(`SELECT is_discoverable, invites_paused, require_verified_email, COALESCE(is_suspended, 0) as is_suspended FROM servers WHERE id = ?`)
      .get(serverId) as
      | { is_discoverable: number; invites_paused?: number; require_verified_email?: number; is_suspended?: number }
      | undefined;
    if (srv?.is_suspended === 1) {
      res.status(403).json({ error: 'Bu sunucu platform kuralları gereği geçici olarak askıya alınmıştır.' });
      return;
    }
    if (!srv || srv.is_discoverable !== 1) {
      res.status(403).json({ error: 'Bu sunucu herkese açık keşfe kapalı. Davet bağlantısı ile katılabilirsiniz.' });
      return;
    }
    if (srv.invites_paused === 1) {
      res.status(403).json({ error: 'Bu sunucuda yeni katılımlar güvenlik nedeniyle geçici olarak duraklatıldı.' });
      return;
    }
    if (isServerBanned(db, serverId, userId)) {
      res.status(403).json({ error: 'Bu sunucudan yasaklandınız.' });
      return;
    }
    const already = isServerMember(db, serverId, userId);
    if (!already && srv.require_verified_email === 1) {
      const uRow = db.prepare(`SELECT email_verified FROM users WHERE id = ?`).get(userId) as
        | { email_verified: number }
        | undefined;
      if (!uRow || uRow.email_verified !== 1) {
        res.status(403).json({ error: 'Bu sunucuya katılmak için doğrulanmış e-posta adresi gereklidir.' });
        return;
      }
    }
    db.prepare(`INSERT OR IGNORE INTO server_members (server_id, user_id) VALUES (?, ?)`).run(serverId, userId);
    if (!already) {
      sendWelcomeMessageIfEnabled(db, hub, serverId, userId);
      recordQuestProgress(db, userId, 'join_server', 1, hub);
      recordUserActivity(db, userId, 'join_server', 2, hub);
    }
    hub.sendToRoom(`server:${serverId}`, { type: 'member:updated', payload: { serverId } });
    res.json({ server: buildServerSummary(db, serverId, userId, hub.isUserOnline) });
  });

  // Leave server
  router.post('/servers/:serverId/leave', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    const userId = req.userId!;
    if (isServerOwner(db, serverId, userId)) {
      res.status(400).json({ error: 'Sunucu sahibi ayrılmadan önce sahipliği devretmeli veya sunucuyu silmelidir.' });
      return;
    }
    sendLeaveMessageIfEnabled(db, hub, serverId, userId);
    const leaveTx = db.transaction(() => {
      db.prepare(`DELETE FROM member_roles WHERE server_id = ? AND user_id = ?`).run(serverId, userId);
      db.prepare(`DELETE FROM server_members WHERE server_id = ? AND user_id = ?`).run(serverId, userId);
    });
    leaveTx();
    hub.sendToRoom(`server:${serverId}`, { type: 'member:updated', payload: { serverId } });
    res.json({ ok: true });
  });

  // Transfer ownership
  router.post('/servers/:serverId/transfer-ownership', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    const userId = req.userId!;
    const newOwnerId = String(req.body?.newOwnerId || '');
    if (!isServerOwner(db, serverId, userId)) {
      res.status(403).json({ error: 'Yalnızca sunucu sahibi sahipliği devredebilir.' });
      return;
    }
    if (!isServerMember(db, serverId, newOwnerId) || newOwnerId === userId) {
      res.status(400).json({ error: 'Hedef kullanıcı sunucu üyesi olmalıdır.' });
      return;
    }
    db.prepare(`UPDATE servers SET owner_id = ? WHERE id = ?`).run(newOwnerId, serverId);
    addModerationLog(db, serverId, userId, 'SAHİPLİK_DEVREDİLDİ', newOwnerId, 'Sunucu sahipliği devredildi.');
    checkpointDb(db, 'TRUNCATE');
    hub.sendToRoom(`server:${serverId}`, { type: 'server:updated', payload: { serverId } });
    res.json({ ok: true });
  });

  // Soft delete server (preserves data for recovery & audit trail)
  router.delete('/servers/:serverId', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    const userId = req.userId!;
    if (!isServerOwner(db, serverId, userId)) {
      res.status(403).json({ error: 'Yalnızca sunucu sahibi sunucuyu silebilir.' });
      return;
    }
    const tx = db.transaction(() => {
      db.prepare(
        `UPDATE servers SET deleted = 1, deleted_at = datetime('now'), deleted_by = ? WHERE id = ?`
      ).run(userId, serverId);
      db.prepare(
        `UPDATE channels
         SET deleted = 1, deleted_at = COALESCE(deleted_at, datetime('now')), deleted_by = COALESCE(deleted_by, ?)
         WHERE server_id = ? AND COALESCE(deleted, 0) = 0`
      ).run(userId, serverId);
    });
    tx();
    checkpointDb(db, 'TRUNCATE');
    hub.sendToRoom(`server:${serverId}`, { type: 'server:deleted', payload: { serverId } });
    res.json({ ok: true });
  });

  // --- INVITATIONS ---
  router.get('/servers/:serverId/invites', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    if (!hasServerPermission(db, serverId, req.userId!, 'CREATE_INVITES')) {
      res.status(403).json({ error: 'Davetleri görüntüleme yetkiniz yok.' });
      return;
    }
    const rows = db
      .prepare(
        `SELECT i.*, p.display_name as creator_name
         FROM invitations i
         JOIN profiles p ON p.user_id = i.creator_id
         WHERE i.server_id = ?
         ORDER BY i.created_at DESC`
      )
      .all(serverId) as Array<{
      code: string;
      server_id: string;
      creator_id: string;
      creator_name: string;
      max_uses: number | null;
      uses: number;
      expires_at: string | null;
      created_at: string;
    }>;

    res.json({
      invites: rows.map((r) => ({
        code: r.code,
        serverId: r.server_id,
        creatorId: r.creator_id,
        creatorName: r.creator_name,
        maxUses: r.max_uses,
        uses: r.uses,
        expiresAt: r.expires_at,
        createdAt: r.created_at,
      })),
    });
  });

  router.post('/servers/:serverId/invites', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    if (!hasServerPermission(db, serverId, req.userId!, 'CREATE_INVITES')) {
      res.status(403).json({ error: 'Davet oluşturma yetkiniz yok.' });
      return;
    }
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
    let code = '';
    for (let attempt = 0; attempt < 8; attempt++) {
      let candidate = '';
      for (let i = 0; i < 7; i++) {
        candidate += alphabet[crypto.randomInt(alphabet.length)];
      }
      if (!db.prepare(`SELECT 1 FROM invitations WHERE code = ?`).get(candidate)) {
        code = candidate;
        break;
      }
    }
    if (!code) {
      code = crypto.randomBytes(5).toString('hex').slice(0, 7);
    }
    const maxUses = typeof req.body?.maxUses === 'number' && req.body.maxUses > 0 ? Math.floor(req.body.maxUses) : null;
    const expiresHours =
      typeof req.body?.expiresInHours === 'number' && req.body.expiresInHours > 0
        ? req.body.expiresInHours
        : null;
    const expiresAt = expiresHours ? new Date(Date.now() + expiresHours * 3600 * 1000).toISOString() : null;

    db.prepare(
      `INSERT INTO invitations (code, server_id, creator_id, max_uses, expires_at) VALUES (?, ?, ?, ?, ?)`
    ).run(code, serverId, req.userId!, maxUses, expiresAt);

    res.status(201).json({
      invite: {
        code,
        serverId,
        creatorId: req.userId!,
        maxUses,
        uses: 0,
        expiresAt,
        createdAt: new Date().toISOString(),
      },
    });
  });

  router.delete('/invites/:code', requireAuth, (req: AuthenticatedRequest, res) => {
    const invite = db.prepare(`SELECT server_id, creator_id FROM invitations WHERE code = ?`).get(req.params.code) as
      | { server_id: string; creator_id: string }
      | undefined;
    if (!invite) {
      res.status(404).json({ error: 'Davet bulunamadı.' });
      return;
    }
    if (invite.creator_id !== req.userId! && !hasServerPermission(db, invite.server_id, req.userId!, 'MANAGE_SERVER')) {
      res.status(403).json({ error: 'Bu daveti silme yetkiniz yok.' });
      return;
    }
    db.prepare(`DELETE FROM invitations WHERE code = ?`).run(req.params.code);
    res.json({ ok: true });
  });

  router.get('/invites/:code', requireAuth, (req: AuthenticatedRequest, res) => {
    const code = String(req.params.code || '').trim();
    const invite = db
      .prepare(
        `SELECT i.*, s.name as server_name, s.description as server_description, s.icon_url, s.banner_url,
                s.accent_color, COALESCE(s.official_badge_key, 'none') as official_badge_key,
                s.is_discoverable, COALESCE(s.is_suspended, 0) as is_suspended, s.invites_paused,
                COALESCE(p.display_name, p.username, '') as inviter_name,
                (SELECT COUNT(*) FROM server_members WHERE server_id = s.id) as member_count
         FROM invitations i
         JOIN servers s ON s.id = i.server_id
         LEFT JOIN profiles p ON p.user_id = i.creator_id
         WHERE i.code = ? AND COALESCE(s.deleted, 0) = 0`
      )
      .get(code) as
      | {
          code: string;
          server_id: string;
          max_uses: number | null;
          uses: number;
          expires_at: string | null;
          server_name: string;
          server_description: string;
          icon_url: string | null;
          banner_url: string | null;
          accent_color: string | null;
          official_badge_key: ServerOfficialBadgeKey;
          is_discoverable: number;
          is_suspended: number;
          invites_paused: number | null;
          inviter_name: string;
          member_count: number;
        }
      | undefined;

    if (!invite) {
      res.status(404).json({ error: 'Davet bağlantısı geçersiz veya bulunamadı.' });
      return;
    }
    if (invite.is_suspended === 1) {
      res.status(403).json({ error: 'Bu sunucu platform kuralları gereği geçici olarak askıya alınmıştır.' });
      return;
    }
    if (invite.expires_at && new Date(invite.expires_at).getTime() < Date.now()) {
      res.status(410).json({ error: 'Bu davet bağlantısının süresi dolmuş.' });
      return;
    }
    if (invite.max_uses !== null && invite.uses >= invite.max_uses) {
      res.status(410).json({ error: 'Bu davet bağlantısı maksimum kullanım sınırına ulaşmış.' });
      return;
    }
    if (invite.invites_paused === 1) {
      res.status(403).json({ error: 'Bu sunucuda davet bağlantıları güvenlik nedeniyle geçici olarak duraklatıldı.' });
      return;
    }

    const memberRows = db.prepare(`SELECT user_id FROM server_members WHERE server_id = ?`).all(invite.server_id) as Array<{
      user_id: string;
    }>;
    let onlineCount = 0;
    for (const m of memberRows) {
      if (hub.isUserOnline(m.user_id)) onlineCount += 1;
    }
    const officialBadgeKey: ServerOfficialBadgeKey = ALL_SERVER_OFFICIAL_BADGE_KEYS.includes(
      invite.official_badge_key
    )
      ? invite.official_badge_key
      : 'none';

    res.json({
      invite: {
        code: invite.code,
        serverId: invite.server_id,
        serverName: invite.server_name,
        serverDescription: invite.server_description,
        iconUrl: invite.icon_url,
        bannerUrl: invite.banner_url || null,
        accentColor: invite.accent_color || '#7C3AED',
        officialBadgeKey,
        isVerified: officialBadgeKey !== 'none' || invite.is_discoverable === 1,
        isDiscoverable: invite.is_discoverable === 1,
        memberCount: invite.member_count,
        onlineCount,
        inviterName: invite.inviter_name || null,
        isAlreadyMember: isServerMember(db, invite.server_id, req.userId!),
      },
    });
  });

  router.post('/invites/:code/join', requireAuth, (req: AuthenticatedRequest, res) => {
    const code = String(req.params.code).trim();
    const userId = req.userId!;

    const result = db.transaction(() => {
      const invite = db.prepare(`SELECT * FROM invitations WHERE code = ?`).get(code) as
        | { code: string; server_id: string; max_uses: number | null; uses: number; expires_at: string | null }
        | undefined;
      if (!invite) return { error: 'Geçersiz davet kodu.', status: 404 };
      if (invite.expires_at && new Date(invite.expires_at).getTime() < Date.now()) {
        return { error: 'Bu davetin süresi dolmuş.', status: 410 };
      }
      if (invite.max_uses !== null && invite.uses >= invite.max_uses) {
        return { error: 'Bu davetin kullanım limiti dolmuş.', status: 410 };
      }
      if (isServerBanned(db, invite.server_id, userId)) {
        return { error: 'Bu sunucudan yasaklandınız.', status: 403 };
      }

      const srvSecurity = db
        .prepare(
          `SELECT invites_paused, require_verified_email, COALESCE(is_suspended, 0) as is_suspended, COALESCE(deleted, 0) as deleted
           FROM servers WHERE id = ?`
        )
        .get(invite.server_id) as
        | { invites_paused?: number; require_verified_email?: number; is_suspended?: number; deleted?: number }
        | undefined;
      if (!srvSecurity || srvSecurity.deleted === 1) {
        return { error: 'Bu sunucu artık mevcut değil.', status: 404 };
      }
      if (srvSecurity.is_suspended === 1) {
        return { error: 'Bu sunucu platform kuralları gereği geçici olarak askıya alınmıştır.', status: 403 };
      }
      if (srvSecurity?.invites_paused === 1) {
        return { error: 'Bu sunucuda davet bağlantıları güvenlik nedeniyle geçici olarak duraklatıldı.', status: 403 };
      }

      const alreadyMember = isServerMember(db, invite.server_id, userId);
      if (!alreadyMember && srvSecurity?.require_verified_email === 1) {
        const uRow = db.prepare(`SELECT email_verified FROM users WHERE id = ?`).get(userId) as
          | { email_verified: number }
          | undefined;
        if (!uRow || uRow.email_verified !== 1) {
          return { error: 'Bu sunucuya katılmak için doğrulanmış e-posta adresi gereklidir.', status: 403 };
        }
      }
      if (!alreadyMember) {
        db.prepare(`INSERT INTO server_members (server_id, user_id) VALUES (?, ?)`).run(invite.server_id, userId);
        db.prepare(`UPDATE invitations SET uses = uses + 1 WHERE code = ?`).run(code);
      }

      return { serverId: invite.server_id, status: 200, newlyJoined: !alreadyMember };
    })();

    if ('error' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    if (result.newlyJoined) {
      sendWelcomeMessageIfEnabled(db, hub, result.serverId, userId);
      recordQuestProgress(db, userId, 'join_server', 1, hub);
      recordUserActivity(db, userId, 'join_server', 2, hub);
    }
    const defaultChannelRow = db
      .prepare(
        `SELECT id FROM channels WHERE server_id = ? AND type IN ('text', 'announcement', 'forum') ORDER BY position ASC LIMIT 1`
      )
      .get(result.serverId) as { id: string } | undefined;

    hub.sendToRoom(`server:${result.serverId}`, { type: 'member:updated', payload: { serverId: result.serverId } });
    res.json({
      server: buildServerSummary(db, result.serverId, userId, hub.isUserOnline),
      defaultChannelId: defaultChannelRow?.id || null,
    });
  });

  // --- CHANNELS ---
  router.post('/servers/:serverId/channels', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    const userId = req.userId!;
    if (!hasServerPermission(db, serverId, userId, 'MANAGE_CHANNELS')) {
      res.status(403).json({ error: 'Kanal oluşturma yetkiniz yok.' });
      return;
    }

    const parsed = createChannelSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Geçersiz kanal bilgisi.' });
      return;
    }

    const maxPos = db
      .prepare(`SELECT COALESCE(MAX(position), 0) as max_pos FROM channels WHERE server_id = ?`)
      .get(serverId) as { max_pos: number };

    const channelId = crypto.randomUUID();
    const { name, topic, type, parentId, isPrivate, isStage, allowedRoleIds, allowedUserIds } = parsed.data;
    const cleanName = type === 'category' ? name : name.toLowerCase().replace(/\s+/g, '-').slice(0, 40);

    const tx = db.transaction(() => {
      db.prepare(
        `INSERT INTO channels (id, server_id, parent_id, name, topic, type, position, is_private, is_stage)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        channelId,
        serverId,
        parentId || null,
        cleanName,
        topic,
        type,
        maxPos.max_pos + 1,
        isPrivate ? 1 : 0,
        type === 'voice' && isStage ? 1 : 0
      );

      if (isPrivate) {
        db.prepare(`INSERT OR IGNORE INTO channel_members (channel_id, user_id, can_view, can_send) VALUES (?, ?, 1, 1)`).run(
          channelId,
          userId
        );
        if (allowedRoleIds?.length) {
          const stmt = db.prepare(
            `INSERT OR IGNORE INTO channel_role_access (channel_id, role_id, can_view, can_send) VALUES (?, ?, 1, 1)`
          );
          for (const rid of allowedRoleIds) stmt.run(channelId, rid);
        }
        if (allowedUserIds?.length) {
          const stmt = db.prepare(
            `INSERT OR IGNORE INTO channel_members (channel_id, user_id, can_view, can_send) VALUES (?, ?, 1, 1)`
          );
          for (const uid of allowedUserIds) stmt.run(channelId, uid);
        }
      }
    });
    tx();
    checkpointDb(db, 'TRUNCATE');

    addModerationLog(db, serverId, userId, 'KANAL_OLUŞTURULDU', null, `#${cleanName} (${type})`);
    hub.sendToRoom(`server:${serverId}`, { type: 'channel:updated', payload: { serverId, channelId } });
    res.status(201).json({ channelId });
  });

  router.patch('/channels/:channelId', requireAuth, (req: AuthenticatedRequest, res) => {
    const channelId = String(req.params.channelId);
    const ch = db.prepare(`SELECT * FROM channels WHERE id = ?`).get(channelId) as
      | {
          id: string;
          server_id: string;
          name: string;
          topic: string;
          type: string;
          parent_id: string | null;
          is_private: number;
          is_stage?: number;
          is_locked?: number;
          slowmode_seconds?: number;
        }
      | undefined;
    if (!ch) {
      res.status(404).json({ error: 'Kanal bulunamadı.' });
      return;
    }
    if (!hasServerPermission(db, ch.server_id, req.userId!, 'MANAGE_CHANNELS')) {
      res.status(403).json({ error: 'Kanalı düzenleme yetkiniz yok.' });
      return;
    }

    const name =
      typeof req.body?.name === 'string' && req.body.name.trim()
        ? ch.type === 'category'
          ? req.body.name.trim().slice(0, 40)
          : req.body.name.trim().toLowerCase().replace(/\s+/g, '-').slice(0, 40)
        : ch.name;
    const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim().slice(0, 200) : ch.topic;
    const isPrivate = typeof req.body?.isPrivate === 'boolean' ? (req.body.isPrivate ? 1 : 0) : ch.is_private;
    const isStage =
      ch.type === 'voice' && typeof req.body?.isStage === 'boolean'
        ? req.body.isStage
          ? 1
          : 0
        : ch.is_stage || 0;
    const isLocked = typeof req.body?.isLocked === 'boolean' ? (req.body.isLocked ? 1 : 0) : ch.is_locked || 0;
    const slowmodeSeconds =
      typeof req.body?.slowmodeSeconds === 'number' && Number.isFinite(req.body.slowmodeSeconds)
        ? Math.max(0, Math.min(21600, Math.round(req.body.slowmodeSeconds)))
        : ch.slowmode_seconds ?? 0;

    let parentId = ch.parent_id;
    if (req.body?.parentId !== undefined) {
      if (req.body.parentId === null || req.body.parentId === '') {
        parentId = null;
      } else if (typeof req.body.parentId === 'string') {
        const cat = db
          .prepare(`SELECT id FROM channels WHERE id = ? AND server_id = ? AND type = 'category'`)
          .get(req.body.parentId, ch.server_id) as { id: string } | undefined;
        if (cat) parentId = cat.id;
      }
    }

    const tx = db.transaction(() => {
      db.prepare(
        `UPDATE channels
         SET name = ?, topic = ?, is_private = ?, is_stage = ?, is_locked = ?, slowmode_seconds = ?, parent_id = ?
         WHERE id = ?`
      ).run(name, topic, isPrivate, isStage, isLocked, slowmodeSeconds, parentId, channelId);

      if (Array.isArray(req.body?.allowedRoleIds)) {
        db.prepare(`DELETE FROM channel_role_access WHERE channel_id = ?`).run(channelId);
        const stmt = db.prepare(
          `INSERT OR IGNORE INTO channel_role_access (channel_id, role_id, can_view, can_send) VALUES (?, ?, 1, 1)`
        );
        for (const rid of req.body.allowedRoleIds as string[]) stmt.run(channelId, rid);
      }

      if (Array.isArray(req.body?.allowedUserIds)) {
        db.prepare(`DELETE FROM channel_members WHERE channel_id = ?`).run(channelId);
        const stmt = db.prepare(
          `INSERT OR IGNORE INTO channel_members (channel_id, user_id, can_view, can_send) VALUES (?, ?, 1, 1)`
        );
        stmt.run(channelId, req.userId!);
        for (const uid of req.body.allowedUserIds as string[]) stmt.run(channelId, uid);
      }
    });
    tx();
    checkpointDb(db, 'TRUNCATE');

    if (isLocked !== (ch.is_locked || 0)) {
      addModerationLog(
        db,
        ch.server_id,
        req.userId!,
        isLocked === 1 ? 'KANAL_KİLİTLENDİ' : 'KANAL_KİLİDİ_AÇILDI',
        null,
        `#${name}`,
        { channelId }
      );
    }
    if (slowmodeSeconds !== (ch.slowmode_seconds ?? 0)) {
      addModerationLog(db, ch.server_id, req.userId!, 'KANAL_YAVAŞ_MOD', null, `#${name}: ${slowmodeSeconds} sn`, {
        channelId,
      });
    }

    hub.sendToRoom(`server:${ch.server_id}`, { type: 'channel:updated', payload: { serverId: ch.server_id, channelId } });
    res.json({ ok: true });
  });

  router.patch('/channels/:channelId/preferences', requireAuth, (req: AuthenticatedRequest, res) => {
    const channelId = String(req.params.channelId);
    const userId = req.userId!;
    const ch = db
      .prepare(`SELECT id, server_id, type FROM channels WHERE id = ?`)
      .get(channelId) as { id: string; server_id: string; type: string } | undefined;
    if (!ch) {
      res.status(404).json({ error: 'Kanal bulunamadı.' });
      return;
    }
    if (!isServerMember(db, ch.server_id, userId) || (ch.type !== 'category' && !canViewChannel(db, channelId, userId))) {
      res.status(403).json({ error: 'Bu kanala erişim izniniz yok.' });
      return;
    }

    const existing = db
      .prepare(`SELECT is_favorite, is_pinned, is_muted FROM user_channel_preferences WHERE user_id = ? AND channel_id = ?`)
      .get(userId, channelId) as { is_favorite: number; is_pinned: number; is_muted: number } | undefined;

    const isFavorite =
      typeof req.body?.isFavorite === 'boolean' ? (req.body.isFavorite ? 1 : 0) : existing?.is_favorite ?? 0;
    const isPinned =
      typeof req.body?.isPinned === 'boolean' ? (req.body.isPinned ? 1 : 0) : existing?.is_pinned ?? 0;
    const isMuted =
      typeof req.body?.isMuted === 'boolean' ? (req.body.isMuted ? 1 : 0) : existing?.is_muted ?? 0;

    db.prepare(
      `INSERT INTO user_channel_preferences (user_id, channel_id, is_favorite, is_pinned, is_muted, updated_at)
       VALUES (?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT(user_id, channel_id) DO UPDATE SET
         is_favorite = excluded.is_favorite,
         is_pinned = excluded.is_pinned,
         is_muted = excluded.is_muted,
         updated_at = datetime('now')`
    ).run(userId, channelId, isFavorite, isPinned, isMuted);

    res.json({
      ok: true,
      preferences: {
        isFavorite: isFavorite === 1,
        isPinned: isPinned === 1,
        isMuted: isMuted === 1,
      },
    });
  });

  router.post('/channels/:channelId/duplicate', requireAuth, (req: AuthenticatedRequest, res) => {
    const channelId = String(req.params.channelId);
    const userId = req.userId!;
    const ch = db.prepare(`SELECT * FROM channels WHERE id = ?`).get(channelId) as
      | {
          id: string;
          server_id: string;
          parent_id: string | null;
          name: string;
          topic: string;
          type: string;
          position: number;
          is_private: number;
          is_stage?: number;
          is_locked?: number;
          slowmode_seconds?: number;
        }
      | undefined;
    if (!ch) {
      res.status(404).json({ error: 'Kanal bulunamadı.' });
      return;
    }
    if (!hasServerPermission(db, ch.server_id, userId, 'MANAGE_CHANNELS')) {
      res.status(403).json({ error: 'Kanal çoğaltma yetkiniz yok.' });
      return;
    }

    const newChannelId = crypto.randomUUID();
    const copyName = ch.type === 'category'
      ? `${ch.name} Kopya`.slice(0, 40)
      : `${ch.name}-kopya`.slice(0, 40);

    const maxPos = db
      .prepare(`SELECT COALESCE(MAX(position), 0) as max_pos FROM channels WHERE server_id = ?`)
      .get(ch.server_id) as { max_pos: number };

    const tx = db.transaction(() => {
      db.prepare(
        `INSERT INTO channels (id, server_id, parent_id, name, topic, type, position, is_private, is_stage, is_locked, slowmode_seconds)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        newChannelId,
        ch.server_id,
        ch.parent_id,
        copyName,
        ch.topic || '',
        ch.type,
        maxPos.max_pos + 1,
        ch.is_private,
        ch.is_stage || 0,
        ch.is_locked || 0,
        ch.slowmode_seconds || 0
      );

      db.prepare(
        `INSERT OR IGNORE INTO channel_role_access (channel_id, role_id, can_view, can_send)
         SELECT ?, role_id, can_view, can_send FROM channel_role_access WHERE channel_id = ?`
      ).run(newChannelId, ch.id);

      db.prepare(
        `INSERT OR IGNORE INTO channel_permission_overrides (channel_id, role_id, allow_perms, deny_perms)
         SELECT ?, role_id, allow_perms, deny_perms FROM channel_permission_overrides WHERE channel_id = ?`
      ).run(newChannelId, ch.id);
    });
    tx();

    addModerationLog(db, ch.server_id, userId, 'KANAL_ÇOĞALTILDI', null, `#${ch.name} -> #${copyName}`, {
      channelId: newChannelId,
    });
    hub.sendToRoom(`server:${ch.server_id}`, {
      type: 'channel:updated',
      payload: { serverId: ch.server_id, channelId: newChannelId },
    });
    res.status(201).json({ channelId: newChannelId });
  });

  router.post('/servers/:serverId/channels/reorder', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    if (!hasServerPermission(db, serverId, req.userId!, 'MANAGE_CHANNELS')) {
      res.status(403).json({ error: 'Kanal sıralamasını değiştirme yetkiniz yok.' });
      return;
    }
    const items = Array.isArray(req.body?.orderedIds) ? (req.body.orderedIds as string[]) : [];
    const stmt = db.prepare(`UPDATE channels SET position = ? WHERE id = ? AND server_id = ?`);
    const tx = db.transaction(() => {
      items.forEach((cid, idx) => stmt.run(idx, cid, serverId));
    });
    tx();
    hub.sendToRoom(`server:${serverId}`, { type: 'channel:updated', payload: { serverId } });
    res.json({ ok: true });
  });

  router.delete('/channels/:channelId', requireAuth, (req: AuthenticatedRequest, res) => {
    const channelId = String(req.params.channelId);
    const userId = req.userId!;
    const ch = db
      .prepare(`SELECT server_id, name FROM channels WHERE id = ? AND COALESCE(deleted, 0) = 0`)
      .get(channelId) as { server_id: string; name: string } | undefined;
    if (!ch) {
      res.status(404).json({ error: 'Kanal bulunamadı.' });
      return;
    }
    if (!hasServerPermission(db, ch.server_id, userId, 'MANAGE_CHANNELS')) {
      res.status(403).json({ error: 'Kanal silme yetkiniz yok.' });
      return;
    }
    const tx = db.transaction(() => {
      db.prepare(`UPDATE channels SET parent_id = NULL WHERE parent_id = ?`).run(channelId);
      db.prepare(
        `UPDATE channels SET deleted = 1, deleted_at = datetime('now'), deleted_by = ? WHERE id = ?`
      ).run(userId, channelId);
    });
    tx();
    addModerationLog(db, ch.server_id, userId, 'KANAL_SİLİNDİ', null, `#${ch.name}`);
    hub.sendToRoom(`server:${ch.server_id}`, { type: 'channel:updated', payload: { serverId: ch.server_id } });
    res.json({ ok: true });
  });

  // Follow announcement channel into target text channel
  router.post('/channels/:channelId/follow-announcements', requireAuth, (req: AuthenticatedRequest, res) => {
    const sourceChannelId = String(req.params.channelId);
    const targetChannelId = String(req.body?.targetChannelId || '');
    const source = db.prepare(`SELECT type FROM channels WHERE id = ?`).get(sourceChannelId) as { type: string } | undefined;
    const target = db.prepare(`SELECT server_id, type FROM channels WHERE id = ?`).get(targetChannelId) as
      | { server_id: string; type: string }
      | undefined;

    if (!source || source.type !== 'announcement' || !target || target.type !== 'text') {
      res.status(400).json({ error: 'Geçerli bir duyuru kanalı ve hedef metin kanalı seçin.' });
      return;
    }
    if (!canViewChannel(db, sourceChannelId, req.userId!)) {
      res.status(403).json({ error: 'Kaynak duyuru kanalını görme izniniz yok.' });
      return;
    }
    if (!hasServerPermission(db, target.server_id, req.userId!, 'MANAGE_CHANNELS')) {
      res.status(403).json({ error: 'Hedef kanalda bu entegrasyonu yönetme yetkiniz yok.' });
      return;
    }

    db.prepare(
      `INSERT OR IGNORE INTO announcement_subscriptions (source_channel_id, target_channel_id, created_by)
       VALUES (?, ?, ?)`
    ).run(sourceChannelId, targetChannelId, req.userId!);
    res.json({ ok: true });
  });

  // --- ROLES & PERMISSIONS (WITH ROLE HIERARCHY!) ---
  router.post('/servers/:serverId/roles', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    const userId = req.userId!;
    if (!hasServerPermission(db, serverId, userId, 'MANAGE_ROLES')) {
      res.status(403).json({ error: 'Rol oluşturma yetkiniz yok.' });
      return;
    }

    const myTopPos = getMemberHighestRolePosition(db, serverId, userId);
    const name = String(req.body?.name || 'Yeni Rol').trim().slice(0, 32);
    const color = /^#[0-9a-fA-F]{6}$/.test(String(req.body?.color || '')) ? String(req.body.color) : '#6366F1';
    const requestedPos = Number(req.body?.position ?? 1);
    const position = isServerOwner(db, serverId, userId) ? requestedPos : Math.min(requestedPos, Math.max(1, myTopPos - 1));
    const hoist = req.body?.hoist ? 1 : 0;
    const mentionable = req.body?.mentionable ? 1 : 0;
    const icon = typeof req.body?.icon === 'string' ? req.body.icon.trim().slice(0, 8) : '';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 140) : '';
    const permissions = Array.isArray(req.body?.permissions)
      ? (req.body.permissions as Permission[]).filter((p) => ALL_PERMISSIONS.includes(p))
      : DEFAULT_MEMBER_PERMISSIONS;

    const roleId = crypto.randomUUID();
    const tx = db.transaction(() => {
      db.prepare(
        `INSERT INTO roles (id, server_id, name, color, position, is_default, is_admin, hoist, mentionable, icon, description)
         VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)`
      ).run(
        roleId,
        serverId,
        name,
        color,
        position,
        req.body?.isAdmin && isServerOwner(db, serverId, userId) ? 1 : 0,
        hoist,
        mentionable,
        icon,
        description
      );
      const stmt = db.prepare(`INSERT INTO role_permissions (role_id, permission) VALUES (?, ?)`);
      for (const p of permissions) stmt.run(roleId, p);
    });
    tx();
    checkpointDb(db, 'TRUNCATE');

    addModerationLog(db, serverId, userId, 'ROL_OLUŞTURULDU', null, name);
    hub.sendToRoom(`server:${serverId}`, { type: 'server:updated', payload: { serverId } });
    res.status(201).json({ roleId });
  });

  router.patch('/roles/:roleId', requireAuth, (req: AuthenticatedRequest, res) => {
    const roleId = String(req.params.roleId);
    const userId = req.userId!;
    const role = db.prepare(`SELECT * FROM roles WHERE id = ?`).get(roleId) as
      | {
          id: string;
          server_id: string;
          name: string;
          color: string;
          position: number;
          is_default: number;
          is_admin: number;
          hoist?: number;
          mentionable?: number;
          icon?: string;
          description?: string;
        }
      | undefined;
    if (!role) {
      res.status(404).json({ error: 'Rol bulunamadı.' });
      return;
    }
    if (!hasServerPermission(db, role.server_id, userId, 'MANAGE_ROLES')) {
      res.status(403).json({ error: 'Rol düzenleme yetkiniz yok.' });
      return;
    }

    const myTopPos = getMemberHighestRolePosition(db, role.server_id, userId);
    if (!isServerOwner(db, role.server_id, userId) && role.position >= myTopPos) {
      res.status(403).json({ error: 'Kendi yetkinizin üzerindeki veya eşit seviyedeki rolleri düzenleyemezsiniz.' });
      return;
    }

    const name =
      role.is_default === 1
        ? role.name
        : typeof req.body?.name === 'string' && req.body.name.trim()
        ? req.body.name.trim().slice(0, 32)
        : role.name;
    const color = /^#[0-9a-fA-F]{6}$/.test(String(req.body?.color || '')) ? String(req.body.color) : role.color;
    const hoist = role.is_default === 1 ? 0 : typeof req.body?.hoist === 'boolean' ? (req.body.hoist ? 1 : 0) : role.hoist ?? 0;
    const mentionable =
      typeof req.body?.mentionable === 'boolean' ? (req.body.mentionable ? 1 : 0) : role.mentionable ?? 0;
    const icon = typeof req.body?.icon === 'string' ? req.body.icon.trim().slice(0, 8) : role.icon || '';
    const description =
      typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 140) : role.description || '';
    let position = role.position;
    if (role.is_default !== 1 && typeof req.body?.position === 'number' && Number.isFinite(req.body.position)) {
      const requestedPos = Math.max(1, Math.min(999, Math.round(req.body.position)));
      position = isServerOwner(db, role.server_id, userId) ? requestedPos : Math.min(requestedPos, Math.max(1, myTopPos - 1));
    }

    const tx = db.transaction(() => {
      db.prepare(
        `UPDATE roles SET name = ?, color = ?, position = ?, hoist = ?, mentionable = ?, icon = ?, description = ? WHERE id = ?`
      ).run(name, color, position, hoist, mentionable, icon, description, roleId);
      if (Array.isArray(req.body?.permissions)) {
        db.prepare(`DELETE FROM role_permissions WHERE role_id = ?`).run(roleId);
        const stmt = db.prepare(`INSERT INTO role_permissions (role_id, permission) VALUES (?, ?)`);
        for (const p of req.body.permissions as Permission[]) {
          if (ALL_PERMISSIONS.includes(p)) stmt.run(roleId, p);
        }
      }
    });
    tx();
    checkpointDb(db, 'TRUNCATE');

    addModerationLog(db, role.server_id, userId, 'ROL_GÜNCELLENDİ', null, name);
    hub.sendToRoom(`server:${role.server_id}`, { type: 'server:updated', payload: { serverId: role.server_id } });
    res.json({ ok: true });
  });

  router.get('/servers/:serverId/roles/:roleId/preview', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    const roleId = String(req.params.roleId);
    const userId = req.userId!;
    if (!hasServerPermission(db, serverId, userId, 'MANAGE_ROLES')) {
      res.status(403).json({ error: 'Rol önizlemesi için Rolleri Yönet yetkisi gereklidir.' });
      return;
    }

    const role = db
      .prepare(`SELECT id, name, is_admin, is_default FROM roles WHERE id = ? AND server_id = ?`)
      .get(roleId, serverId) as { id: string; name: string; is_admin: number; is_default: number } | undefined;
    if (!role) {
      res.status(404).json({ error: 'Rol bulunamadı.' });
      return;
    }

    const everyoneRole = db
      .prepare(`SELECT id FROM roles WHERE server_id = ? AND is_default = 1 LIMIT 1`)
      .get(serverId) as { id: string } | undefined;
    const permIds = [role.id, ...(everyoneRole && everyoneRole.id !== role.id ? [everyoneRole.id] : [])];
    const rolePerms = new Set<string>(
      role.is_admin === 1
        ? ALL_PERMISSIONS
        : (
            db
              .prepare(
                `SELECT DISTINCT permission FROM role_permissions WHERE role_id IN (${permIds.map(() => '?').join(',')})`
              )
              .all(...permIds) as { permission: string }[]
          ).map((r) => r.permission)
    );

    const channels = db
      .prepare(`SELECT id, name, type, is_private FROM channels WHERE server_id = ? AND type != 'category' ORDER BY position ASC`)
      .all(serverId) as Array<{ id: string; name: string; type: string; is_private: number }>;

    const preview = channels.map((ch) => {
      if (role.is_admin === 1 || rolePerms.has('MANAGE_SERVER')) {
        return { channelId: ch.id, name: ch.name, type: ch.type, isPrivate: ch.is_private === 1, canView: true, canSend: true, canConnect: true };
      }
      const override = db
        .prepare(`SELECT allow_perms, deny_perms FROM channel_permission_overrides WHERE channel_id = ? AND role_id = ?`)
        .get(ch.id, role.id) as { allow_perms: string; deny_perms: string } | undefined;
      const allowSet = new Set((override?.allow_perms || '').split(',').filter(Boolean));
      const denySet = new Set((override?.deny_perms || '').split(',').filter(Boolean));
      const privateGrant = db
        .prepare(`SELECT can_view, can_send FROM channel_role_access WHERE channel_id = ? AND role_id = ?`)
        .get(ch.id, role.id) as { can_view: number; can_send: number } | undefined;

      const baseView = denySet.has('VIEW_CHANNEL')
        ? false
        : allowSet.has('VIEW_CHANNEL') || rolePerms.has('VIEW_CHANNEL');
      const canView = ch.is_private === 1 ? (rolePerms.has('MANAGE_CHANNELS') || privateGrant?.can_view === 1 || allowSet.has('VIEW_CHANNEL')) && !denySet.has('VIEW_CHANNEL') : baseView;
      const canSend = canView && !denySet.has('SEND_MESSAGES') && (allowSet.has('SEND_MESSAGES') || rolePerms.has('SEND_MESSAGES')) && (ch.type !== 'announcement' || rolePerms.has('SEND_ANNOUNCEMENTS'));
      const canConnect = canView && ch.type === 'voice' && !denySet.has('CONNECT_VOICE') && (allowSet.has('CONNECT_VOICE') || rolePerms.has('CONNECT_VOICE'));
      return { channelId: ch.id, name: ch.name, type: ch.type, isPrivate: ch.is_private === 1, canView, canSend, canConnect };
    });

    res.json({ roleId: role.id, roleName: role.name, channels: preview });
  });

  router.get('/servers/:serverId/boosts', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    const userId = req.userId!;
    if (!isServerMember(db, serverId, userId)) {
      res.status(403).json({ error: 'Bu sunucunun üyesi değilsiniz.' });
      return;
    }

    const boostRows = db
      .prepare(`SELECT user_id, created_at FROM server_boosts WHERE server_id = ? ORDER BY created_at DESC`)
      .all(serverId) as Array<{ user_id: string; created_at: string }>;

    const boostCount = boostRows.length;
    const boostLevel = boostCount >= 10 ? 3 : boostCount >= 5 ? 2 : boostCount >= 2 ? 1 : 0;
    const nextLevelTarget = boostLevel === 0 ? 2 : boostLevel === 1 ? 5 : boostLevel === 2 ? 10 : null;
    const myBoosted = boostRows.some((b) => b.user_id === userId);

    const boosters = boostRows
      .map((b) => {
        const profile = getProfileByUserId(db, b.user_id, hub.isUserOnline);
        if (!profile) return null;
        return { userId: b.user_id, boostedAt: b.created_at, profile };
      })
      .filter(Boolean);

    res.json({
      serverId,
      boostCount,
      boostLevel,
      nextLevelTarget,
      myBoosted,
      boosters,
      perks: [
        {
          level: 1,
          requiredBoosts: 2,
          title: 'Roket Seviye 1 · Özel Sunucu İkonu & Gelişmiş Ses',
          description: '128 kbps kristal ses kalitesi, 🚀 Roket Takviyecisi rolü ve Seviye 1 sunucu rozeti.',
          unlocked: boostLevel >= 1,
        },
        {
          level: 2,
          requiredBoosts: 5,
          title: 'Roket Seviye 2 · HD Yayın & 50 Özel Emoji Slotu',
          description: 'Ses kanallarında yüksek akıcılıkta 1080p yayın ve genişletilmiş özel emoji kapasitesi.',
          unlocked: boostLevel >= 2,
        },
        {
          level: 3,
          requiredBoosts: 10,
          title: 'Roket Seviye 3 · Maksimum Yörünge & Efsanevi Rozet',
          description: 'En yüksek sunucu prestiji, öncelikli sahne akışı ve Efsanevi Takviye Seviye 3 rozeti.',
          unlocked: boostLevel >= 3,
        },
      ],
    });
  });

  router.delete('/roles/:roleId', requireAuth, (req: AuthenticatedRequest, res) => {
    const roleId = String(req.params.roleId);
    const userId = req.userId!;
    const role = db.prepare(`SELECT * FROM roles WHERE id = ?`).get(roleId) as
      | { id: string; server_id: string; name: string; position: number; is_default: number }
      | undefined;
    if (!role || role.is_default === 1) {
      res.status(400).json({ error: 'Varsayılan rol silinemez.' });
      return;
    }
    if (!hasServerPermission(db, role.server_id, userId, 'MANAGE_ROLES')) {
      res.status(403).json({ error: 'Rol silme yetkiniz yok.' });
      return;
    }
    const myTopPos = getMemberHighestRolePosition(db, role.server_id, userId);
    if (!isServerOwner(db, role.server_id, userId) && role.position >= myTopPos) {
      res.status(403).json({ error: 'Kendi yetkinizin üzerindeki rolleri silemezsiniz.' });
      return;
    }
    db.prepare(`DELETE FROM roles WHERE id = ?`).run(roleId);
    addModerationLog(db, role.server_id, userId, 'ROL_SİLİNDİ', null, role.name);
    hub.sendToRoom(`server:${role.server_id}`, { type: 'server:updated', payload: { serverId: role.server_id } });
    res.json({ ok: true });
  });

  router.put('/servers/:serverId/members/:targetUserId/roles', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    const targetUserId = String(req.params.targetUserId);
    const userId = req.userId!;

    if (!hasServerPermission(db, serverId, userId, 'MANAGE_MEMBERS')) {
      res.status(403).json({ error: 'Üye rollerini yönetme yetkiniz yok.' });
      return;
    }

    const myTopPos = getMemberHighestRolePosition(db, serverId, userId);
    const targetTopPos = getMemberHighestRolePosition(db, serverId, targetUserId);
    if (!isServerOwner(db, serverId, userId) && targetTopPos >= myTopPos && targetUserId !== userId) {
      res.status(403).json({ error: 'Sizden yüksek veya eşit role sahip bir üyenin rollerini değiştiremezsiniz.' });
      return;
    }

    const roleIds = Array.isArray(req.body?.roleIds) ? (req.body.roleIds as string[]) : [];
    const validRoles = db
      .prepare(`SELECT id, position FROM roles WHERE server_id = ? AND is_default = 0`)
      .all(serverId) as { id: string; position: number }[];
    const validRoleMap = new Map(validRoles.map((r) => [r.id, r.position]));

    for (const rid of roleIds) {
      const pos = validRoleMap.get(rid);
      if (pos === undefined) {
        res.status(400).json({ error: 'Geçersiz rol ID.' });
        return;
      }
      if (!isServerOwner(db, serverId, userId) && pos >= myTopPos) {
        res.status(403).json({ error: 'Kendi rolünüzden yüksek veya eşit bir rolü atayamazsınız.' });
        return;
      }
    }

    const tx = db.transaction(() => {
      db.prepare(`DELETE FROM member_roles WHERE server_id = ? AND user_id = ?`).run(serverId, targetUserId);
      const stmt = db.prepare(`INSERT INTO member_roles (server_id, user_id, role_id) VALUES (?, ?, ?)`);
      for (const rid of roleIds) stmt.run(serverId, targetUserId, rid);
    });
    tx();

    addModerationLog(db, serverId, userId, 'ÜYE_ROLLERİ_GÜNCELLENDİ', targetUserId, `Rol sayısı: ${roleIds.length}`);
    hub.sendToRoom(`server:${serverId}`, { type: 'member:updated', payload: { serverId } });
    res.json({ ok: true });
  });

  // --- MODERATION: TIMEOUT/MUTE, KICK, BAN, UNBAN, WARNINGS, HISTORY, PERMISSIONS, LOGS, REPORTS ---
  const handleTimeoutMember = (req: AuthenticatedRequest, res: import('express').Response) => {
    const serverId = String(req.params.serverId);
    const targetUserId = String(req.params.targetUserId);
    const userId = req.userId!;

    if (!hasServerPermission(db, serverId, userId, 'MUTE_MEMBERS')) {
      addModerationLog(db, serverId, userId, 'SUSTURMA_REDDEDİLDİ', targetUserId, 'MUTE_MEMBERS izni eksik', {
        outcome: 'failure',
      });
      res.status(403).json({ error: 'Üye susturma yetkiniz yok.' });
      return;
    }
    if (!isServerMember(db, serverId, targetUserId)) {
      res.status(404).json({ error: 'Üye bu sunucuda bulunamadı.' });
      return;
    }
    const check = canModerateTarget(db, serverId, userId, targetUserId);
    if (!check.allowed) {
      addModerationLog(db, serverId, userId, 'SUSTURMA_REDDEDİLDİ', targetUserId, check.reason || 'Yetki yetersiz', {
        outcome: 'failure',
      });
      res.status(403).json({ error: check.reason || 'Bu üyeye işlem yapma yetkiniz yok.' });
      return;
    }

    const rawMinutes = Number(req.body?.minutes ?? 10);
    const minutes = Number.isFinite(rawMinutes) ? Math.max(0, Math.min(10080, Math.round(rawMinutes))) : 10;
    const scope: 'all' | 'text' | 'voice' = ['all', 'text', 'voice'].includes(String(req.body?.scope))
      ? (String(req.body.scope) as 'all' | 'text' | 'voice')
      : 'all';
    const reason = String(req.body?.reason || '').trim().slice(0, 200);

    const mutedUntil = minutes > 0 ? new Date(Date.now() + minutes * 60 * 1000).toISOString() : null;
    const mutedAt = minutes > 0 ? new Date().toISOString() : null;

    db.prepare(
      `UPDATE server_members
       SET muted_until = ?, muted_at = ?, mute_reason = ?, mute_scope = ?
       WHERE server_id = ? AND user_id = ?`
    ).run(mutedUntil, mutedAt, minutes > 0 ? reason : '', minutes > 0 ? scope : 'all', serverId, targetUserId);

    const serverVoiceChannels = db
      .prepare(`SELECT id FROM channels WHERE server_id = ? AND type = 'voice'`)
      .all(serverId) as Array<{ id: string }>;

    if (minutes > 0 && (scope === 'all' || scope === 'voice')) {
      db.prepare(
        `UPDATE voice_sessions SET server_muted = 1, muted = 1
         WHERE user_id = ? AND channel_id IN (SELECT id FROM channels WHERE server_id = ?)`
      ).run(targetUserId, serverId);
    } else if (minutes === 0) {
      db.prepare(
        `UPDATE voice_sessions SET server_muted = 0
         WHERE user_id = ? AND channel_id IN (SELECT id FROM channels WHERE server_id = ?)`
      ).run(targetUserId, serverId);
    }
    for (const vc of serverVoiceChannels) {
      hub.broadcastVoiceParticipants(vc.id);
    }

    const details = mutedUntil
      ? `${minutes} dakika (${scope === 'all' ? 'Metin+Ses' : scope === 'text' ? 'Yalnızca Metin' : 'Yalnızca Ses'})${reason ? ` · ${reason}` : ''}`
      : 'İletişim kısıtlaması kaldırıldı';
    addModerationLog(db, serverId, userId, mutedUntil ? 'ÜYE_SUSTURULDU' : 'SUSTURMA_KALDIRILDI', targetUserId, details);
    notifyBotModLogChannel(
      db,
      hub,
      serverId,
      mutedUntil
        ? `⏳ <@${targetUserId}> süreli susturuldu (${details}).`
        : `🔊 <@${targetUserId}> kullanıcısının susturması kaldırıldı.`
    );
    grantBadge(db, userId, 'orbit_moderator');
    hub.broadcastPresence(userId);
    hub.sendToRoom(`server:${serverId}`, { type: 'member:updated', payload: { serverId } });
    res.json({ mutedUntil, mutedAt, muteScope: minutes > 0 ? scope : 'all', muteReason: minutes > 0 ? reason : '' });
  };

  router.post('/servers/:serverId/members/:targetUserId/mute', requireAuth, handleTimeoutMember);
  router.post('/servers/:serverId/members/:targetUserId/timeout', requireAuth, handleTimeoutMember);

  router.patch('/servers/:serverId/members/:targetUserId/nickname', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    const targetUserId = String(req.params.targetUserId);
    const userId = req.userId!;

    if (!isServerMember(db, serverId, targetUserId)) {
      res.status(404).json({ error: 'Üye bulunamadı.' });
      return;
    }
    if (targetUserId !== userId && !hasServerPermission(db, serverId, userId, 'MANAGE_MEMBERS')) {
      res.status(403).json({ error: 'Diğer üyelerin sunucu takma adını değiştirme yetkiniz yok.' });
      return;
    }
    const rawNick = typeof req.body?.nickname === 'string' ? req.body.nickname.trim().slice(0, 36) : '';
    const nickname = rawNick.length > 0 ? rawNick : null;
    db.prepare(`UPDATE server_members SET nickname = ? WHERE server_id = ? AND user_id = ?`).run(
      nickname,
      serverId,
      targetUserId
    );
    checkpointDb(db, 'TRUNCATE');
    hub.sendToRoom(`server:${serverId}`, { type: 'member:updated', payload: { serverId } });
    res.json({ nickname });
  });

  const perServerProfileSchema = z.object({
    nickname: z.string().trim().max(36, 'Takma ad en fazla 36 karakter olabilir.').nullable().optional(),
    serverPronouns: z.string().trim().max(30, 'Hitap en fazla 30 karakter olabilir.').optional(),
    serverBio: z.string().max(300, 'Biyografi en fazla 300 karakter olabilir.').optional(),
    serverAvatarFrame: z.enum(['inherit', ...ALL_AVATAR_FRAME_KEYS]).optional(),
    serverProfileEffect: z.enum(['inherit', ...ALL_PROFILE_EFFECT_KEYS]).optional(),
    serverNameplateStyle: z.enum(['inherit', ...ALL_NAMEPLATE_STYLE_KEYS]).optional(),
    serverDisplayNameStyle: z.enum(['inherit', ...ALL_DISPLAY_NAME_STYLE_KEYS]).optional(),
    serverCardFrameStyle: z.enum(['inherit', ...ALL_CARD_FRAME_STYLE_KEYS]).optional(),
  });

  router.get('/users/me/server-profiles', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.userId!;
    const rows = db
      .prepare(
        `SELECT s.id as server_id, s.name as server_name, s.icon_url,
                COALESCE(s.custom_badge_label, '') as badge_label,
                COALESCE(s.custom_badge_color, '#7C3AED') as badge_color,
                sm.nickname, sm.joined_at,
                COALESCE(sm.server_pronouns, '') as server_pronouns,
                COALESCE(sm.server_bio, '') as server_bio,
                COALESCE(sm.server_avatar_frame, 'inherit') as server_avatar_frame,
                COALESCE(sm.server_profile_effect, 'inherit') as server_profile_effect,
                COALESCE(sm.server_nameplate_style, 'inherit') as server_nameplate_style,
                COALESCE(sm.server_display_name_style, 'inherit') as server_display_name_style,
                COALESCE(sm.server_card_frame_style, 'inherit') as server_card_frame_style
         FROM server_members sm
         JOIN servers s ON s.id = sm.server_id
         WHERE sm.user_id = ?
         ORDER BY s.name ASC`
      )
      .all(userId) as Array<{
      server_id: string;
      server_name: string;
      icon_url: string | null;
      badge_label: string;
      badge_color: string;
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

    res.json({
      serverProfiles: rows.map((r) => ({
        serverId: r.server_id,
        serverName: r.server_name,
        iconUrl: r.icon_url || null,
        badgeLabel: r.badge_label || '',
        badgeColor: r.badge_color || '#7C3AED',
        nickname: r.nickname,
        joinedAt: r.joined_at,
        serverPronouns: r.server_pronouns || '',
        serverBio: r.server_bio || '',
        serverAvatarFrame: r.server_avatar_frame || 'inherit',
        serverProfileEffect: r.server_profile_effect || 'inherit',
        serverNameplateStyle: r.server_nameplate_style || 'inherit',
        serverDisplayNameStyle: r.server_display_name_style || 'inherit',
        serverCardFrameStyle: r.server_card_frame_style || 'inherit',
      })),
    });
  });

  router.patch('/servers/:serverId/members/me/profile', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    const userId = req.userId!;

    if (!isServerMember(db, serverId, userId)) {
      res.status(404).json({ error: 'Bu sunucuda üyelik bulunamadı.' });
      return;
    }

    const parsed = perServerProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Geçersiz sunucu profili verisi.' });
      return;
    }

    const data = parsed.data;
    const nitroState = isUserNitroActive(db, userId);
    const curProf = db
      .prepare(`SELECT COALESCE(xp, 0) as xp, COALESCE(unlocked_cosmetics_json, '[]') as unlocked_cosmetics_json FROM profiles WHERE user_id = ?`)
      .get(userId) as { xp: number; unlocked_cosmetics_json: string } | undefined;
    const userLevel = calculateLevelFromXp(curProf?.xp || 0).level;
    let unlockedCosmetics: string[] = [];
    try {
      const uc = JSON.parse(curProf?.unlocked_cosmetics_json || '[]');
      if (Array.isArray(uc)) unlockedCosmetics = uc;
    } catch {
      unlockedCosmetics = [];
    }

    if (data.serverAvatarFrame && data.serverAvatarFrame !== 'inherit') {
      const frameMeta = AVATAR_FRAMES.find((f) => f.key === data.serverAvatarFrame);
      if (frameMeta?.unlockType === 'nitro' && !nitroState.isNitro) {
        res.status(403).json({ error: 'Bu özel avatar çerçevesi Orbit Nova gerektirir.' });
        return;
      }
      if (frameMeta?.unlockType === 'level' && frameMeta.requiredLevel && userLevel < frameMeta.requiredLevel) {
        res.status(403).json({ error: `Bu çerçeve Seviye ${frameMeta.requiredLevel} ile açılır.` });
        return;
      }
      if (frameMeta?.unlockType === 'quest' && frameMeta.questCosmeticKey && !unlockedCosmetics.includes(frameMeta.questCosmeticKey)) {
        res.status(403).json({ error: frameMeta.unlockHint || 'Bu çerçeveyi önce Görev Merkezi üzerinden açmalısınız.' });
        return;
      }
    }

    if (data.serverProfileEffect && data.serverProfileEffect !== 'inherit' && data.serverProfileEffect !== 'none') {
      const effMeta = PROFILE_EFFECTS.find((e) => e.key === data.serverProfileEffect);
      if (effMeta?.nitroOnly && !nitroState.isNitro) {
        res.status(403).json({ error: 'Özel profil efektleri Orbit Nova gerektirir.' });
        return;
      }
    }

    if (data.serverNameplateStyle && data.serverNameplateStyle !== 'inherit' && data.serverNameplateStyle !== 'none') {
      const npMeta = NAMEPLATE_STYLES.find((n) => n.key === data.serverNameplateStyle);
      if (npMeta?.nitroOnly && !nitroState.isNitro) {
        res.status(403).json({ error: 'Bu özel isim plakası Orbit Nova gerektirir.' });
        return;
      }
    }

    if (data.serverDisplayNameStyle && data.serverDisplayNameStyle !== 'inherit' && data.serverDisplayNameStyle !== 'default') {
      const dnMeta = DISPLAY_NAME_STYLES.find((d) => d.key === data.serverDisplayNameStyle);
      if (dnMeta?.nitroOnly && !nitroState.isNitro) {
        res.status(403).json({ error: 'Bu hareketli görünen ad stili Orbit Nova gerektirir.' });
        return;
      }
    }

    if (data.serverCardFrameStyle && data.serverCardFrameStyle !== 'inherit' && data.serverCardFrameStyle !== 'none') {
      const cfMeta = CARD_FRAME_STYLES.find((c) => c.key === data.serverCardFrameStyle);
      if (cfMeta?.nitroOnly && !nitroState.isNitro) {
        res.status(403).json({ error: 'Bu profil kartı çerçevesi Orbit Nova gerektirir.' });
        return;
      }
    }

    const currentMember = db
      .prepare(
        `SELECT nickname, COALESCE(server_pronouns, '') as server_pronouns, COALESCE(server_bio, '') as server_bio,
                COALESCE(server_avatar_frame, 'inherit') as server_avatar_frame,
                COALESCE(server_profile_effect, 'inherit') as server_profile_effect,
                COALESCE(server_nameplate_style, 'inherit') as server_nameplate_style,
                COALESCE(server_display_name_style, 'inherit') as server_display_name_style,
                COALESCE(server_card_frame_style, 'inherit') as server_card_frame_style
         FROM server_members WHERE server_id = ? AND user_id = ?`
      )
      .get(serverId, userId) as {
      nickname: string | null;
      server_pronouns: string;
      server_bio: string;
      server_avatar_frame: string;
      server_profile_effect: string;
      server_nameplate_style: string;
      server_display_name_style: string;
      server_card_frame_style: string;
    };

    const nextNick =
      data.nickname === undefined
        ? currentMember.nickname
        : data.nickname && data.nickname.trim().length > 0
        ? data.nickname.trim().slice(0, 36)
        : null;

    db.prepare(
      `UPDATE server_members
       SET nickname = ?, server_pronouns = ?, server_bio = ?, server_avatar_frame = ?,
           server_profile_effect = ?, server_nameplate_style = ?, server_display_name_style = ?,
           server_card_frame_style = ?
       WHERE server_id = ? AND user_id = ?`
    ).run(
      nextNick,
      data.serverPronouns ?? currentMember.server_pronouns,
      data.serverBio ?? currentMember.server_bio,
      data.serverAvatarFrame ?? currentMember.server_avatar_frame,
      data.serverProfileEffect ?? currentMember.server_profile_effect,
      data.serverNameplateStyle ?? currentMember.server_nameplate_style,
      data.serverDisplayNameStyle ?? currentMember.server_display_name_style,
      data.serverCardFrameStyle ?? currentMember.server_card_frame_style,
      serverId,
      userId
    );
    checkpointDb(db, 'TRUNCATE');
    hub.sendToRoom(`server:${serverId}`, { type: 'member:updated', payload: { serverId } });
    res.json({
      serverProfile: {
        serverId,
        nickname: nextNick,
        serverPronouns: data.serverPronouns ?? currentMember.server_pronouns,
        serverBio: data.serverBio ?? currentMember.server_bio,
        serverAvatarFrame: data.serverAvatarFrame ?? currentMember.server_avatar_frame,
        serverProfileEffect: data.serverProfileEffect ?? currentMember.server_profile_effect,
        serverNameplateStyle: data.serverNameplateStyle ?? currentMember.server_nameplate_style,
        serverDisplayNameStyle: data.serverDisplayNameStyle ?? currentMember.server_display_name_style,
        serverCardFrameStyle: data.serverCardFrameStyle ?? currentMember.server_card_frame_style,
      },
    });
  });

  router.post('/servers/:serverId/members/:targetUserId/kick', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    const targetUserId = String(req.params.targetUserId);
    const userId = req.userId!;

    if (!hasServerPermission(db, serverId, userId, 'KICK_MEMBERS')) {
      addModerationLog(db, serverId, userId, 'ÇIKARMA_REDDEDİLDİ', targetUserId, 'KICK_MEMBERS izni eksik', {
        outcome: 'failure',
      });
      res.status(403).json({ error: 'Üye çıkarma yetkiniz yok.' });
      return;
    }
    if (!isServerMember(db, serverId, targetUserId)) {
      res.status(404).json({ error: 'Üye bu sunucuda bulunamadı.' });
      return;
    }
    const check = canModerateTarget(db, serverId, userId, targetUserId);
    if (!check.allowed) {
      addModerationLog(db, serverId, userId, 'ÇIKARMA_REDDEDİLDİ', targetUserId, check.reason || 'Yetki yetersiz', {
        outcome: 'failure',
      });
      res.status(403).json({ error: check.reason || 'Bu üyeyi çıkarma yetkiniz yok.' });
      return;
    }

    const reason = String(req.body?.reason || '').trim().slice(0, 200);
    sendLeaveMessageIfEnabled(db, hub, serverId, targetUserId);
    db.prepare(`DELETE FROM voice_sessions WHERE user_id = ? AND channel_id IN (SELECT id FROM channels WHERE server_id = ?)`).run(
      targetUserId,
      serverId
    );
    db.prepare(`DELETE FROM member_roles WHERE server_id = ? AND user_id = ?`).run(serverId, targetUserId);
    db.prepare(`DELETE FROM server_members WHERE server_id = ? AND user_id = ?`).run(serverId, targetUserId);
    addModerationLog(db, serverId, userId, 'ÜYE_ÇIKARILDI', targetUserId, reason);
    notifyBotModLogChannel(db, hub, serverId, `👢 <@${targetUserId}> sunucudan çıkarıldı${reason ? ` (${reason})` : ''}.`);
    grantBadge(db, userId, 'orbit_moderator');
    hub.broadcastPresence(userId);
    hub.sendToRoom(`server:${serverId}`, { type: 'member:updated', payload: { serverId } });
    hub.sendToUser(targetUserId, { type: 'server:kicked', payload: { serverId } });
    res.json({ ok: true });
  });

  router.post('/servers/:serverId/members/:targetUserId/ban', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    const targetUserId = String(req.params.targetUserId);
    const userId = req.userId!;

    if (!hasServerPermission(db, serverId, userId, 'BAN_MEMBERS')) {
      addModerationLog(db, serverId, userId, 'YASAKLAMA_REDDEDİLDİ', targetUserId, 'BAN_MEMBERS izni eksik', {
        outcome: 'failure',
      });
      res.status(403).json({ error: 'Üye yasaklama yetkiniz yok.' });
      return;
    }
    const targetExists = db.prepare(`SELECT 1 FROM users WHERE id = ?`).get(targetUserId);
    if (!targetExists) {
      res.status(404).json({ error: 'Hedef kullanıcı bulunamadı.' });
      return;
    }
    const check = canModerateTarget(db, serverId, userId, targetUserId);
    if (!check.allowed) {
      addModerationLog(db, serverId, userId, 'YASAKLAMA_REDDEDİLDİ', targetUserId, check.reason || 'Yetki yetersiz', {
        outcome: 'failure',
      });
      res.status(403).json({ error: check.reason || 'Bu üyeyi yasaklama yetkiniz yok.' });
      return;
    }

    const reason = String(req.body?.reason || '').trim().slice(0, 200);
    const tx = db.transaction(() => {
      db.prepare(`INSERT OR REPLACE INTO server_bans (server_id, user_id, banned_by, reason) VALUES (?, ?, ?, ?)`).run(
        serverId,
        targetUserId,
        userId,
        reason
      );
      db.prepare(
        `DELETE FROM voice_sessions WHERE user_id = ? AND channel_id IN (SELECT id FROM channels WHERE server_id = ?)`
      ).run(targetUserId, serverId);
      db.prepare(`DELETE FROM member_roles WHERE server_id = ? AND user_id = ?`).run(serverId, targetUserId);
      db.prepare(`DELETE FROM server_members WHERE server_id = ? AND user_id = ?`).run(serverId, targetUserId);
    });
    tx();

    addModerationLog(db, serverId, userId, 'ÜYE_YASAKLANDI', targetUserId, reason);
    notifyBotModLogChannel(db, hub, serverId, `🔨 <@${targetUserId}> bu sunucudan yasaklandı${reason ? ` (${reason})` : ''}.`);
    grantBadge(db, userId, 'orbit_moderator');
    hub.broadcastPresence(userId);
    hub.sendToRoom(`server:${serverId}`, { type: 'member:updated', payload: { serverId } });
    hub.sendToUser(targetUserId, { type: 'server:kicked', payload: { serverId } });
    res.json({ ok: true });
  });

  router.delete('/servers/:serverId/bans/:targetUserId', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    const targetUserId = String(req.params.targetUserId);
    if (!hasServerPermission(db, serverId, req.userId!, 'BAN_MEMBERS')) {
      addModerationLog(db, serverId, req.userId!, 'YASAK_KALDIRMA_REDDEDİLDİ', targetUserId, 'BAN_MEMBERS izni eksik', {
        outcome: 'failure',
      });
      res.status(403).json({ error: 'Yasak kaldırma yetkiniz yok.' });
      return;
    }
    db.prepare(`DELETE FROM server_bans WHERE server_id = ? AND user_id = ?`).run(serverId, targetUserId);
    addModerationLog(db, serverId, req.userId!, 'YASAK_KALDIRILDI', targetUserId, '');
    notifyBotModLogChannel(db, hub, serverId, `🕊️ <@${targetUserId}> kullanıcısının sunucu yasağı kaldırıldı.`);
    res.json({ ok: true });
  });

  // Member warnings (create, list, revoke)
  router.post('/servers/:serverId/members/:targetUserId/warn', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    const targetUserId = String(req.params.targetUserId);
    const userId = req.userId!;

    if (!hasServerPermission(db, serverId, userId, 'MUTE_MEMBERS') && !hasServerPermission(db, serverId, userId, 'KICK_MEMBERS')) {
      addModerationLog(db, serverId, userId, 'UYARI_REDDEDİLDİ', targetUserId, 'Moderasyon izni eksik', {
        outcome: 'failure',
      });
      res.status(403).json({ error: 'Üyelere uyarı verme yetkiniz yok.' });
      return;
    }
    if (!isServerMember(db, serverId, targetUserId)) {
      res.status(404).json({ error: 'Üye bu sunucuda bulunamadı.' });
      return;
    }
    const check = canModerateTarget(db, serverId, userId, targetUserId);
    if (!check.allowed) {
      addModerationLog(db, serverId, userId, 'UYARI_REDDEDİLDİ', targetUserId, check.reason || 'Yetki yetersiz', {
        outcome: 'failure',
      });
      res.status(403).json({ error: check.reason || 'Bu üyeye uyarı veremezsiniz.' });
      return;
    }

    const reason = String(req.body?.reason || '').trim().slice(0, 300);
    if (reason.length < 2) {
      res.status(400).json({ error: 'Uyarı nedeni en az 2 karakter olmalıdır.' });
      return;
    }

    const warningId = crypto.randomUUID();
    db.prepare(
      `INSERT INTO member_warnings (id, server_id, user_id, moderator_id, reason)
       VALUES (?, ?, ?, ?, ?)`
    ).run(warningId, serverId, targetUserId, userId, reason);

    const activeCount = (
      db
        .prepare(`SELECT COUNT(*) as cnt FROM member_warnings WHERE server_id = ? AND user_id = ? AND revoked_at IS NULL`)
        .get(serverId, targetUserId) as { cnt: number }
    ).cnt;

    addModerationLog(db, serverId, userId, 'ÜYE_UYARILDI', targetUserId, `${reason} (Aktif uyarı #${activeCount})`);
    notifyBotModLogChannel(db, hub, serverId, `⚠️ <@${targetUserId}> uyarıldı (#${activeCount}): ${reason}`);

    // Apply Orbit Bot warn escalation if configured and active
    const botCfg = db
      .prepare(`SELECT enabled, warn_threshold, warn_action FROM server_bots WHERE server_id = ? AND bot_id = 'bot-orbit-official'`)
      .get(serverId) as { enabled: number; warn_threshold: number; warn_action: string } | undefined;

    let escalation: string | null = null;
    if (botCfg && botCfg.enabled === 1 && botCfg.warn_action !== 'none' && activeCount >= (botCfg.warn_threshold || 3)) {
      if (botCfg.warn_action === 'timeout') {
        const until = new Date(Date.now() + 15 * 60_000).toISOString();
        db.prepare(
          `UPDATE server_members SET muted_until = ?, muted_at = datetime('now'), mute_reason = 'Otomatik uyarı eşiği', mute_scope = 'all'
           WHERE server_id = ? AND user_id = ?`
        ).run(until, serverId, targetUserId);
        addModerationLog(db, serverId, userId, 'UYARI_ESKALASYON_SUSTURMA', targetUserId, `${activeCount} uyarı -> 15 dk susturma`);
        escalation = 'timeout';
      } else if (botCfg.warn_action === 'kick') {
        sendLeaveMessageIfEnabled(db, hub, serverId, targetUserId);
        db.prepare(`DELETE FROM member_roles WHERE server_id = ? AND user_id = ?`).run(serverId, targetUserId);
        db.prepare(`DELETE FROM server_members WHERE server_id = ? AND user_id = ?`).run(serverId, targetUserId);
        addModerationLog(db, serverId, userId, 'UYARI_ESKALASYON_ÇIKARMA', targetUserId, `${activeCount} uyarı -> çıkarıldı`);
        hub.sendToUser(targetUserId, { type: 'server:kicked', payload: { serverId } });
        escalation = 'kick';
      } else if (botCfg.warn_action === 'ban') {
        db.prepare(`INSERT OR REPLACE INTO server_bans (server_id, user_id, banned_by, reason) VALUES (?, ?, ?, ?)`).run(
          serverId,
          targetUserId,
          userId,
          'Otomatik uyarı eşiği'
        );
        db.prepare(`DELETE FROM member_roles WHERE server_id = ? AND user_id = ?`).run(serverId, targetUserId);
        db.prepare(`DELETE FROM server_members WHERE server_id = ? AND user_id = ?`).run(serverId, targetUserId);
        addModerationLog(db, serverId, userId, 'UYARI_ESKALASYON_YASAKLAMA', targetUserId, `${activeCount} uyarı -> yasaklandı`);
        hub.sendToUser(targetUserId, { type: 'server:kicked', payload: { serverId } });
        escalation = 'ban';
      }
    }

    grantBadge(db, userId, 'orbit_moderator');
    hub.broadcastPresence(userId);
    hub.sendToRoom(`server:${serverId}`, { type: 'member:updated', payload: { serverId } });
    res.status(201).json({ warningId, activeCount, escalation });
  });

  router.get('/servers/:serverId/members/:targetUserId/warnings', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    const targetUserId = String(req.params.targetUserId);
    const userId = req.userId!;

    const allowed =
      targetUserId === userId ||
      hasServerPermission(db, serverId, userId, 'MUTE_MEMBERS') ||
      hasServerPermission(db, serverId, userId, 'KICK_MEMBERS') ||
      hasServerPermission(db, serverId, userId, 'MANAGE_SERVER');

    if (!allowed) {
      res.status(403).json({ error: 'Uyarı kayıtlarını görüntüleme yetkiniz yok.' });
      return;
    }

    const rows = db
      .prepare(
        `SELECT mw.*, mp.display_name as moderator_name, rp.display_name as revoked_by_name
         FROM member_warnings mw
         JOIN profiles mp ON mp.user_id = mw.moderator_id
         LEFT JOIN profiles rp ON rp.user_id = mw.revoked_by
         WHERE mw.server_id = ? AND mw.user_id = ?
         ORDER BY mw.created_at DESC
         LIMIT 50`
      )
      .all(serverId, targetUserId) as Array<{
      id: string;
      server_id: string;
      user_id: string;
      moderator_id: string;
      moderator_name: string;
      reason: string;
      created_at: string;
      revoked_at: string | null;
      revoked_by: string | null;
      revoked_by_name: string | null;
    }>;

    res.json({
      warnings: rows.map((r) => ({
        id: r.id,
        serverId: r.server_id,
        userId: r.user_id,
        moderatorId: r.moderator_id,
        moderatorName: r.moderator_name,
        reason: r.reason,
        createdAt: r.created_at,
        revokedAt: r.revoked_at,
        revokedBy: r.revoked_by,
        revokedByName: r.revoked_by_name,
      })),
    });
  });

  router.delete('/servers/:serverId/warnings/:warningId', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    const warningId = String(req.params.warningId);
    const userId = req.userId!;

    if (
      !hasServerPermission(db, serverId, userId, 'MUTE_MEMBERS') &&
      !hasServerPermission(db, serverId, userId, 'KICK_MEMBERS') &&
      !hasServerPermission(db, serverId, userId, 'MANAGE_SERVER')
    ) {
      res.status(403).json({ error: 'Uyarı kaldırma yetkiniz yok.' });
      return;
    }

    const warn = db
      .prepare(`SELECT id, user_id, reason FROM member_warnings WHERE id = ? AND server_id = ? AND revoked_at IS NULL`)
      .get(warningId, serverId) as { id: string; user_id: string; reason: string } | undefined;
    if (!warn) {
      res.status(404).json({ error: 'Aktif uyarı bulunamadı.' });
      return;
    }

    db.prepare(`UPDATE member_warnings SET revoked_at = datetime('now'), revoked_by = ? WHERE id = ?`).run(
      userId,
      warningId
    );
    addModerationLog(db, serverId, userId, 'UYARI_KALDIRILDI', warn.user_id, warn.reason);
    hub.sendToRoom(`server:${serverId}`, { type: 'member:updated', payload: { serverId } });
    res.json({ ok: true });
  });

  router.get('/servers/:serverId/members/:targetUserId/moderation-history', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    const targetUserId = String(req.params.targetUserId);
    const userId = req.userId!;

    if (
      !hasServerPermission(db, serverId, userId, 'MUTE_MEMBERS') &&
      !hasServerPermission(db, serverId, userId, 'KICK_MEMBERS') &&
      !hasServerPermission(db, serverId, userId, 'BAN_MEMBERS') &&
      !hasServerPermission(db, serverId, userId, 'MANAGE_SERVER')
    ) {
      res.status(403).json({ error: 'Üye moderasyon geçmişini görme yetkiniz yok.' });
      return;
    }

    const logRows = db
      .prepare(
        `SELECT ml.*, ap.display_name as actor_name, tp.display_name as target_name
         FROM moderation_logs ml
         JOIN profiles ap ON ap.user_id = ml.actor_id
         LEFT JOIN profiles tp ON tp.user_id = ml.target_user_id
         WHERE ml.server_id = ? AND ml.target_user_id = ?
         ORDER BY ml.created_at DESC
         LIMIT 50`
      )
      .all(serverId, targetUserId) as Array<{
      id: string;
      server_id: string;
      actor_id: string;
      actor_name: string;
      action: string;
      target_user_id: string | null;
      target_name: string | null;
      channel_id?: string | null;
      outcome?: 'success' | 'failure';
      details: string;
      created_at: string;
    }>;

    const warnRows = db
      .prepare(
        `SELECT mw.*, mp.display_name as moderator_name, rp.display_name as revoked_by_name
         FROM member_warnings mw
         JOIN profiles mp ON mp.user_id = mw.moderator_id
         LEFT JOIN profiles rp ON rp.user_id = mw.revoked_by
         WHERE mw.server_id = ? AND mw.user_id = ?
         ORDER BY mw.created_at DESC
         LIMIT 50`
      )
      .all(serverId, targetUserId) as Array<{
      id: string;
      server_id: string;
      user_id: string;
      moderator_id: string;
      moderator_name: string;
      reason: string;
      created_at: string;
      revoked_at: string | null;
      revoked_by: string | null;
      revoked_by_name: string | null;
    }>;

    const banRow = db
      .prepare(`SELECT reason, created_at, banned_by FROM server_bans WHERE server_id = ? AND user_id = ?`)
      .get(serverId, targetUserId) as { reason: string; created_at: string; banned_by: string } | undefined;

    res.json({
      logs: logRows.map((r) => ({
        id: r.id,
        serverId: r.server_id,
        actorId: r.actor_id,
        actorName: r.actor_name,
        action: r.action,
        targetUserId: r.target_user_id,
        targetName: r.target_name,
        channelId: r.channel_id ?? null,
        outcome: r.outcome || 'success',
        details: r.details,
        createdAt: r.created_at,
      })),
      warnings: warnRows.map((r) => ({
        id: r.id,
        serverId: r.server_id,
        userId: r.user_id,
        moderatorId: r.moderator_id,
        moderatorName: r.moderator_name,
        reason: r.reason,
        createdAt: r.created_at,
        revokedAt: r.revoked_at,
        revokedBy: r.revoked_by,
        revokedByName: r.revoked_by_name,
      })),
      isBanned: Boolean(banRow),
      ban: banRow || null,
    });
  });

  router.get('/servers/:serverId/members/:targetUserId/permissions', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    const targetUserId = String(req.params.targetUserId);
    const userId = req.userId!;

    if (!isServerMember(db, serverId, userId) || !isServerMember(db, serverId, targetUserId)) {
      res.status(403).json({ error: 'Üye izinleri görüntülenemiyor.' });
      return;
    }

    const perms = Array.from(getMemberPermissions(db, serverId, targetUserId));
    const roles = db
      .prepare(
        `SELECT r.id, r.name, r.color, r.position, r.is_admin, r.is_default
         FROM roles r
         LEFT JOIN member_roles mr ON mr.role_id = r.id AND mr.server_id = r.server_id AND mr.user_id = ?
         WHERE r.server_id = ? AND (r.is_default = 1 OR mr.user_id IS NOT NULL)
         ORDER BY r.position DESC`
      )
      .all(targetUserId, serverId) as Array<{
      id: string;
      name: string;
      color: string;
      position: number;
      is_admin: number;
      is_default: number;
    }>;

    res.json({
      userId: targetUserId,
      isOwner: isServerOwner(db, serverId, targetUserId),
      highestRolePosition: getMemberHighestRolePosition(db, serverId, targetUserId),
      permissions: perms,
      roles: roles.map((r) => ({
        id: r.id,
        name: r.name,
        color: r.color,
        position: r.position,
        isAdmin: r.is_admin === 1,
        isDefault: r.is_default === 1,
      })),
    });
  });

  router.get('/servers/:serverId/moderation-logs', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    if (
      !hasServerPermission(db, serverId, req.userId!, 'MANAGE_SERVER') &&
      !hasServerPermission(db, serverId, req.userId!, 'KICK_MEMBERS')
    ) {
      res.status(403).json({ error: 'Moderasyon kayıtlarını görme yetkiniz yok.' });
      return;
    }

    const rows = db
      .prepare(
        `SELECT ml.*, ap.display_name as actor_name, tp.display_name as target_name
         FROM moderation_logs ml
         JOIN profiles ap ON ap.user_id = ml.actor_id
         LEFT JOIN profiles tp ON tp.user_id = ml.target_user_id
         WHERE ml.server_id = ?
         ORDER BY ml.created_at DESC
         LIMIT 150`
      )
      .all(serverId) as Array<{
      id: string;
      server_id: string;
      actor_id: string;
      actor_name: string;
      action: string;
      target_user_id: string | null;
      target_name: string | null;
      channel_id?: string | null;
      outcome?: 'success' | 'failure';
      details: string;
      created_at: string;
    }>;

    res.json({
      logs: rows.map((r) => ({
        id: r.id,
        serverId: r.server_id,
        actorId: r.actor_id,
        actorName: r.actor_name,
        action: r.action,
        targetUserId: r.target_user_id,
        targetName: r.target_name,
        channelId: r.channel_id ?? null,
        outcome: r.outcome || 'success',
        details: r.details,
        createdAt: r.created_at,
      })),
    });
  });

  router.post('/reports', requireAuth, rateLimit('reports', 8, 60_000), (req: AuthenticatedRequest, res) => {
    const targetType = req.body?.targetType;
    const targetId = String(req.body?.targetId || '').trim();
    const category = req.body?.category ? String(req.body.category).trim().slice(0, 40) : '';
    let serverId = req.body?.serverId ? String(req.body.serverId).trim() : null;
    const rawReason = String(req.body?.reason || '').trim().slice(0, 400);

    if (!['user', 'message', 'server'].includes(targetType) || !targetId || rawReason.length < 3) {
      res.status(400).json({ error: 'Şikâyet türü, hedefi ve en az 3 karakterlik açıklama gerekli.' });
      return;
    }

    if (targetType === 'user' && targetId === req.userId!) {
      res.status(400).json({ error: 'Kendi hesabınızı şikâyet edemezsiniz.' });
      return;
    }

    if (targetType === 'message' && !serverId) {
      const msgServer = db
        .prepare(
          `SELECT c.server_id
           FROM messages m
           JOIN channels c ON c.id = m.channel_id
           WHERE m.id = ?`
        )
        .get(targetId) as { server_id: string } | undefined;
      if (msgServer?.server_id) {
        serverId = msgServer.server_id;
      }
    }

    if (targetType === 'server' && !serverId) {
      serverId = targetId;
    }

    if (serverId) {
      const serverExists = db.prepare(`SELECT 1 FROM servers WHERE id = ?`).get(serverId);
      if (!serverExists) serverId = null;
    }

    const recentDup = db
      .prepare(
        `SELECT id FROM user_reports
         WHERE reporter_id = ? AND target_type = ? AND target_id = ?
           AND created_at >= datetime('now', '-60 seconds')
         LIMIT 1`
      )
      .get(req.userId!, targetType, targetId) as { id: string } | undefined;

    if (recentDup) {
      res.status(429).json({ error: 'Bu içerik için kısa süre önce zaten bir şikâyet gönderdiniz.' });
      return;
    }

    const reason = category ? `[${category}] ${rawReason}` : rawReason;
    const id = crypto.randomUUID();
    db.prepare(
      `INSERT INTO user_reports (id, reporter_id, target_type, target_id, server_id, reason)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(id, req.userId!, targetType, targetId, serverId, reason.slice(0, 450));

    if (serverId) {
      addModerationLog(db, serverId, req.userId!, 'ŞİKÂYET_OLUŞTURULDU', null, `${targetType}: ${reason.slice(0, 80)}`);
      notifyBotModLogChannel(db, hub, serverId, `🚩 Yeni gizli şikâyet kaydı (${targetType}) moderasyon incelemesine iletildi.`);
    }
    grantBadge(db, req.userId!, 'bug_hunter');
    hub.broadcastPresence(req.userId!);

    res.status(201).json({ id });
  });

  router.get('/servers/:serverId/reports', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    const userId = req.userId!;
    const canSeeReports =
      hasServerPermission(db, serverId, userId, 'MANAGE_SERVER') ||
      hasServerPermission(db, serverId, userId, 'KICK_MEMBERS') ||
      hasServerPermission(db, serverId, userId, 'BAN_MEMBERS');

    if (!canSeeReports) {
      res.status(403).json({ error: 'Şikâyetleri görüntüleme yetkiniz yok.' });
      return;
    }

    const canSeeReporterIdentity =
      isServerOwner(db, serverId, userId) || hasServerPermission(db, serverId, userId, 'MANAGE_SERVER');

    const rows = db
      .prepare(
        `SELECT r.*, p.display_name as reporter_name
         FROM user_reports r
         JOIN profiles p ON p.user_id = r.reporter_id
         WHERE r.server_id = ?
         ORDER BY r.created_at DESC LIMIT 80`
      )
      .all(serverId) as Array<{
      id: string;
      reporter_id: string;
      reporter_name: string;
      target_type: string;
      target_id: string;
      server_id: string;
      reason: string;
      status: string;
      created_at: string;
    }>;

    res.json({
      reports: rows.map((r) => ({
        id: r.id,
        reporter_id: canSeeReporterIdentity ? r.reporter_id : null,
        reporter_name: canSeeReporterIdentity ? r.reporter_name : 'Gizli Bildirici',
        target_type: r.target_type,
        target_id: r.target_id,
        server_id: r.server_id,
        reason: r.reason,
        status: r.status || 'pending',
        created_at: r.created_at,
      })),
    });
  });

  router.patch('/servers/:serverId/reports/:reportId', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    const reportId = String(req.params.reportId);
    const userId = req.userId!;

    const canReview =
      hasServerPermission(db, serverId, userId, 'MANAGE_SERVER') ||
      hasServerPermission(db, serverId, userId, 'KICK_MEMBERS') ||
      hasServerPermission(db, serverId, userId, 'BAN_MEMBERS');
    if (!canReview) {
      res.status(403).json({ error: 'Şikâyet durumunu güncelleme yetkiniz yok.' });
      return;
    }

    const status = String(req.body?.status || '').trim();
    if (!['pending', 'reviewed', 'resolved', 'dismissed'].includes(status)) {
      res.status(400).json({ error: 'Geçersiz şikâyet durumu.' });
      return;
    }

    const existing = db
      .prepare(`SELECT id FROM user_reports WHERE id = ? AND server_id = ?`)
      .get(reportId, serverId) as { id: string } | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Şikâyet kaydı bulunamadı.' });
      return;
    }

    db.prepare(`UPDATE user_reports SET status = ? WHERE id = ?`).run(status, reportId);
    addModerationLog(db, serverId, userId, 'ŞİKÂYET_GÜNCELLENDİ', null, `Rapor ${reportId.slice(0, 8)} -> ${status}`);
    res.json({ ok: true, status });
  });

  // --- SERVER WEBHOOKS & BOT INTEGRATIONS ---
  router.get('/servers/:serverId/webhooks', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    if (
      !hasServerPermission(db, serverId, req.userId!, 'MANAGE_SERVER') &&
      !hasServerPermission(db, serverId, req.userId!, 'MANAGE_CHANNELS')
    ) {
      res.status(403).json({ error: 'Webhook ve bot entegrasyonlarını görme yetkiniz yok.' });
      return;
    }
    const rows = db
      .prepare(
        `SELECT w.*, c.name as channel_name, p.display_name as created_by_name
         FROM server_webhooks w
         JOIN channels c ON c.id = w.channel_id
         JOIN profiles p ON p.user_id = w.created_by
         WHERE w.server_id = ?
         ORDER BY w.created_at DESC`
      )
      .all(serverId) as Array<{
      id: string;
      server_id: string;
      channel_id: string;
      channel_name: string;
      name: string;
      token: string;
      created_by: string;
      created_by_name: string;
      created_at: string;
    }>;

    res.json({
      webhooks: rows.map((w) => ({
        id: w.id,
        serverId: w.server_id,
        channelId: w.channel_id,
        channelName: w.channel_name,
        name: w.name,
        token: w.token,
        createdBy: w.created_by,
        createdByName: w.created_by_name,
        createdAt: w.created_at,
      })),
    });
  });

  router.post('/servers/:serverId/webhooks', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    const userId = req.userId!;
    if (
      !hasServerPermission(db, serverId, userId, 'MANAGE_SERVER') &&
      !hasServerPermission(db, serverId, userId, 'MANAGE_CHANNELS')
    ) {
      res.status(403).json({ error: 'Webhook / Bot oluşturma yetkiniz yok.' });
      return;
    }

    const name = String(req.body?.name || '').trim().slice(0, 40);
    const channelId = String(req.body?.channelId || '').trim();
    if (name.length < 2 || !channelId) {
      res.status(400).json({ error: 'Bot adı (en az 2 karakter) ve hedef metin kanalı seçin.' });
      return;
    }

    const ch = db
      .prepare(`SELECT id, name, type FROM channels WHERE id = ? AND server_id = ?`)
      .get(channelId, serverId) as { id: string; name: string; type: string } | undefined;
    if (!ch || !['text', 'announcement'].includes(ch.type)) {
      res.status(400).json({ error: 'Geçerli bir metin veya duyuru kanalı seçin.' });
      return;
    }

    const webhookId = crypto.randomUUID();
    const token = crypto.randomBytes(24).toString('base64url');
    db.prepare(
      `INSERT INTO server_webhooks (id, server_id, channel_id, name, token, created_by)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(webhookId, serverId, channelId, name, token, userId);

    grantBadge(db, userId, 'bot_developer');
    hub.broadcastPresence(userId);
    addModerationLog(db, serverId, userId, 'WEBHOOK_OLUŞTURULDU', null, `${name} → #${ch.name}`);

    const creator = getProfileByUserId(db, userId, hub.isUserOnline);
    res.status(201).json({
      webhook: {
        id: webhookId,
        serverId,
        channelId,
        channelName: ch.name,
        name,
        token,
        createdBy: userId,
        createdByName: creator?.displayName || 'Üye',
        createdAt: new Date().toISOString(),
      },
    });
  });

  router.delete('/webhooks/:webhookId', requireAuth, (req: AuthenticatedRequest, res) => {
    const webhookId = String(req.params.webhookId);
    const wh = db.prepare(`SELECT server_id, created_by, name FROM server_webhooks WHERE id = ?`).get(webhookId) as
      | { server_id: string; created_by: string; name: string }
      | undefined;
    if (!wh) {
      res.status(404).json({ error: 'Webhook bulunamadı.' });
      return;
    }
    if (
      wh.created_by !== req.userId! &&
      !hasServerPermission(db, wh.server_id, req.userId!, 'MANAGE_SERVER') &&
      !hasServerPermission(db, wh.server_id, req.userId!, 'MANAGE_CHANNELS')
    ) {
      res.status(403).json({ error: 'Bu webhooku silme yetkiniz yok.' });
      return;
    }
    db.prepare(`DELETE FROM server_webhooks WHERE id = ?`).run(webhookId);
    addModerationLog(db, wh.server_id, req.userId!, 'WEBHOOK_SİLİNDİ', null, wh.name);
    res.json({ ok: true });
  });

  // Incoming webhook execution (real Discord-style bot message delivery!)
  router.post('/webhooks/:webhookId/:token', (req, res) => {
    const webhookId = String(req.params.webhookId);
    const token = String(req.params.token);
    const wh = db
      .prepare(`SELECT * FROM server_webhooks WHERE id = ? AND token = ?`)
      .get(webhookId, token) as
      | { id: string; server_id: string; channel_id: string; name: string; created_by: string }
      | undefined;

    if (!wh) {
      res.status(401).json({ error: 'Geçersiz webhook kimliği veya belirteci.' });
      return;
    }

    const content = String(req.body?.content || '').trim().slice(0, 2000);
    if (!content) {
      res.status(400).json({ error: 'Mesaj içeriği boş olamaz.' });
      return;
    }

    const botLabel = String(req.body?.username || wh.name).trim().slice(0, 40) || wh.name;
    const messageId = crypto.randomUUID();
    db.prepare(
      `INSERT INTO messages (id, channel_id, author_id, content, webhook_name)
       VALUES (?, ?, ?, ?, ?)`
    ).run(messageId, wh.channel_id, wh.created_by, content, botLabel);

    const message = hydrateChannelMessage(db, messageId, wh.created_by, hub.isUserOnline);
    if (message) {
      hub.sendToRoom(`channel:${wh.channel_id}`, {
        type: 'message:new',
        payload: { channelId: wh.channel_id, message },
      });
    }
    res.status(201).json({ message });
  });

  return router;
}
