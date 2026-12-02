import { Router } from 'express';
import type Database from 'better-sqlite3';
import { createAuthMiddleware, getProfileByUserId, type AuthenticatedRequest } from '../auth.ts';
import {
  ALL_BOT_PERMISSIONS,
  BOT_COMMANDS_CATALOG,
  getBotActivityLogs,
  getBotPublicProfile,
  getOfficialBotConfig,
  handleOfficialBotMessage,
  installOfficialBot,
  logBotActivity,
  OFFICIAL_BOT_ID,
  uninstallOfficialBot,
} from '../bot.ts';
import {
  addModerationLog,
  canSendInChannel,
  hasServerPermission,
  isServerMember,
} from '../permissions.ts';
import type { BotPermissionKey } from '../../shared/types.ts';
import type { OrbitRealtimeHub } from '../ws.ts';

export function createBotRoutes(db: Database.Database, hub: OrbitRealtimeHub): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(db);

  // Public verified Orbit Bot profile & manageable servers catalog
  router.get('/bots/orbit', requireAuth, (req: AuthenticatedRequest, res) => {
    const profile = getBotPublicProfile(db, req.userId!, hub.isUserOnline);
    if (!profile) {
      res.status(404).json({ error: 'Orbit Bot profili bulunamadı.' });
      return;
    }
    res.json({ botProfile: profile, permissionsCatalog: ALL_BOT_PERMISSIONS });
  });

  // Get server bot configuration & catalogs
  router.get('/servers/:serverId/bots', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    if (!isServerMember(db, serverId, req.userId!)) {
      res.status(403).json({ error: 'Bu sunucunun üyesi değilsiniz.' });
      return;
    }
    const officialBot = getOfficialBotConfig(db, serverId, hub.isUserOnline);
    const botUserProfile = getProfileByUserId(db, OFFICIAL_BOT_ID, hub.isUserOnline);
    const botProfile = getBotPublicProfile(db, req.userId!, hub.isUserOnline);
    res.json({
      officialBot,
      botProfile: botUserProfile,
      publicBotProfile: botProfile,
      permissionsCatalog: ALL_BOT_PERMISSIONS,
      commandsCatalog: BOT_COMMANDS_CATALOG,
    });
  });

  // Install / activate Orbit Bot on server with explicit permission & channel approval
  router.post('/servers/:serverId/bots/orbit', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    const userId = req.userId!;
    if (!hasServerPermission(db, serverId, userId, 'MANAGE_SERVER')) {
      res.status(403).json({ error: 'Resmî Orbit Botu sunucuya eklemek için Sunucuyu Yönet izni gereklidir.' });
      return;
    }

    const allowedChannelIds = Array.isArray(req.body?.allowedChannelIds)
      ? (req.body.allowedChannelIds as unknown[]).map((x) => String(x))
      : undefined;

    const botPermissions = Array.isArray(req.body?.botPermissions)
      ? (req.body.botPermissions as unknown[])
          .map((x) => String(x))
          .filter((p): p is BotPermissionKey => (ALL_BOT_PERMISSIONS as string[]).includes(p))
      : undefined;

    const config = installOfficialBot(db, hub, serverId, userId, {
      allowedChannelIds,
      botPermissions,
    });
    res.status(201).json({ officialBot: config });
  });

  // Update all 15 sections of Orbit Bot management settings
  router.patch('/servers/:serverId/bots/orbit', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    const userId = req.userId!;
    if (!hasServerPermission(db, serverId, userId, 'MANAGE_SERVER')) {
      res.status(403).json({ error: 'Bot ayarlarını değiştirmek için Sunucuyu Yönet izni gereklidir.' });
      return;
    }

    const existing = getOfficialBotConfig(db, serverId, hub.isUserOnline);
    if (!existing) {
      res.status(404).json({ error: 'Resmî Orbit Bot bu sunucuda kurulu değil.' });
      return;
    }

    const validChannels = new Set(
      (
        db.prepare(`SELECT id FROM channels WHERE server_id = ? AND type != 'category'`).all(serverId) as {
          id: string;
        }[]
      ).map((c) => c.id)
    );
    const validTextChannels = new Set(
      (
        db
          .prepare(`SELECT id FROM channels WHERE server_id = ? AND type IN ('text', 'announcement')`)
          .all(serverId) as { id: string }[]
      ).map((c) => c.id)
    );
    const validRoles = new Set(
      (
        db.prepare(`SELECT id FROM roles WHERE server_id = ?`).all(serverId) as {
          id: string;
        }[]
      ).map((r) => r.id)
    );

    const enabled = typeof req.body?.enabled === 'boolean' ? (req.body.enabled ? 1 : 0) : existing.enabled ? 1 : 0;
    const welcomeEnabled =
      typeof req.body?.welcomeEnabled === 'boolean'
        ? req.body.welcomeEnabled
          ? 1
          : 0
        : existing.welcomeEnabled
        ? 1
        : 0;

    let welcomeChannelId = existing.welcomeChannelId;
    if (req.body?.welcomeChannelId !== undefined) {
      const candidate = req.body.welcomeChannelId ? String(req.body.welcomeChannelId) : null;
      welcomeChannelId = candidate && validTextChannels.has(candidate) ? candidate : null;
    }

    const welcomeMessage =
      typeof req.body?.welcomeMessage === 'string' && req.body.welcomeMessage.trim()
        ? req.body.welcomeMessage.trim().slice(0, 400)
        : existing.welcomeMessage || 'Hoş geldin {user}! {server} topluluğuna katıldın.';

    const leaveEnabled =
      typeof req.body?.leaveEnabled === 'boolean'
        ? req.body.leaveEnabled
          ? 1
          : 0
        : existing.leaveEnabled
        ? 1
        : 0;

    let leaveChannelId = existing.leaveChannelId;
    if (req.body?.leaveChannelId !== undefined) {
      const candidate = req.body.leaveChannelId ? String(req.body.leaveChannelId) : null;
      leaveChannelId = candidate && validTextChannels.has(candidate) ? candidate : null;
    }

    const leaveMessage =
      typeof req.body?.leaveMessage === 'string' && req.body.leaveMessage.trim()
        ? req.body.leaveMessage.trim().slice(0, 400)
        : existing.leaveMessage || '{user} sunucudan ayrıldı. Görüşmek üzere!';

    const aiEnabled =
      typeof req.body?.aiEnabled === 'boolean' ? (req.body.aiEnabled ? 1 : 0) : existing.aiEnabled ? 1 : 0;
    const prefixRaw = typeof req.body?.prefix === 'string' ? req.body.prefix.trim().slice(0, 3) : existing.prefix;
    const prefix = prefixRaw || '/';

    const allowedChannelIds = Array.isArray(req.body?.allowedChannelIds)
      ? (req.body.allowedChannelIds as unknown[]).map((x) => String(x)).filter((cid) => validChannels.has(cid))
      : existing.allowedChannelIds;

    const botPermissions = Array.isArray(req.body?.botPermissions)
      ? (req.body.botPermissions as unknown[])
          .map((x) => String(x))
          .filter((p): p is BotPermissionKey => (ALL_BOT_PERMISSIONS as string[]).includes(p))
      : existing.botPermissions;

    const knownCommandNames = new Set(BOT_COMMANDS_CATALOG.map((c) => c.name));
    let commandPermissions = existing.commandPermissions;
    if (req.body?.commandPermissions && typeof req.body.commandPermissions === 'object') {
      const nextMap: Record<string, string[]> = {};
      for (const [cmdName, roleList] of Object.entries(req.body.commandPermissions as Record<string, unknown>)) {
        if (!knownCommandNames.has(cmdName) || !Array.isArray(roleList)) continue;
        const cleanRoles = roleList.map((r) => String(r)).filter((rid) => validRoles.has(rid));
        if (cleanRoles.length > 0) nextMap[cmdName] = cleanRoles;
      }
      commandPermissions = nextMap;
    }

    const disabledCommands = Array.isArray(req.body?.disabledCommands)
      ? Array.from(
          new Set(
            (req.body.disabledCommands as unknown[])
              .map((x) => String(x).toLowerCase())
              .filter((cmd) => knownCommandNames.has(cmd))
          )
        )
      : existing.disabledCommands;

    let autoRoleId = existing.autoRoleId;
    if (req.body?.autoRoleId !== undefined) {
      if (!req.body.autoRoleId) {
        autoRoleId = null;
      } else {
        const candRole = db
          .prepare(`SELECT id FROM roles WHERE id = ? AND server_id = ? AND is_default = 0 AND is_admin = 0`)
          .get(String(req.body.autoRoleId), serverId) as { id: string } | undefined;
        if (!candRole) {
          res.status(400).json({ error: 'Otomatik rol olarak yalnızca yönetici olmayan geçerli bir sunucu rolü seçilebilir.' });
          return;
        }
        autoRoleId = candRole.id;
      }
    }

    let modLogChannelId = existing.modLogChannelId;
    if (req.body?.modLogChannelId !== undefined) {
      const candidate = req.body.modLogChannelId ? String(req.body.modLogChannelId) : null;
      modLogChannelId = candidate && validTextChannels.has(candidate) ? candidate : null;
    }

    const automodEnabled =
      typeof req.body?.automodEnabled === 'boolean'
        ? req.body.automodEnabled
          ? 1
          : 0
        : existing.automodEnabled
        ? 1
        : 0;
    const spamProtection =
      typeof req.body?.spamProtection === 'boolean'
        ? req.body.spamProtection
          ? 1
          : 0
        : existing.spamProtection
        ? 1
        : 0;
    const linkFilterEnabled =
      typeof req.body?.linkFilterEnabled === 'boolean'
        ? req.body.linkFilterEnabled
          ? 1
          : 0
        : existing.linkFilterEnabled
        ? 1
        : 0;
    const inviteFilterEnabled =
      typeof req.body?.inviteFilterEnabled === 'boolean'
        ? req.body.inviteFilterEnabled
          ? 1
          : 0
        : existing.inviteFilterEnabled
        ? 1
        : 0;
    const blockedWords =
      typeof req.body?.blockedWords === 'string'
        ? req.body.blockedWords.slice(0, 600)
        : existing.blockedWords;

    const warnThreshold =
      typeof req.body?.warnThreshold === 'number' && Number.isFinite(req.body.warnThreshold)
        ? Math.max(1, Math.min(20, Math.round(req.body.warnThreshold)))
        : existing.warnThreshold;
    const warnAction = ['none', 'timeout', 'kick', 'ban'].includes(String(req.body?.warnAction))
      ? String(req.body.warnAction)
      : existing.warnAction;

    const notifyOnMod =
      typeof req.body?.notifyOnMod === 'boolean'
        ? req.body.notifyOnMod
          ? 1
          : 0
        : existing.notifyOnMod
        ? 1
        : 0;
    const notifyOnJoinLeave =
      typeof req.body?.notifyOnJoinLeave === 'boolean'
        ? req.body.notifyOnJoinLeave
          ? 1
          : 0
        : existing.notifyOnJoinLeave
        ? 1
        : 0;

    const tx = db.transaction(() => {
      db.prepare(
        `UPDATE server_bots
         SET enabled = ?,
             welcome_enabled = ?,
             welcome_channel_id = ?,
             leave_enabled = ?,
             leave_channel_id = ?,
             leave_message = ?,
             ai_enabled = ?,
             prefix = ?,
             allowed_channel_ids_json = ?,
             bot_permissions_json = ?,
             command_permissions_json = ?,
             disabled_commands_json = ?,
             auto_role_id = ?,
             mod_log_channel_id = ?,
             automod_enabled = ?,
             spam_protection = ?,
             link_filter_enabled = ?,
             invite_filter_enabled = ?,
             blocked_words = ?,
             warn_threshold = ?,
             warn_action = ?,
             notify_on_mod = ?,
             notify_on_join_leave = ?
         WHERE server_id = ? AND bot_id = ?`
      ).run(
        enabled,
        welcomeEnabled,
        welcomeChannelId,
        leaveEnabled,
        leaveChannelId,
        leaveMessage,
        aiEnabled,
        prefix,
        JSON.stringify(allowedChannelIds),
        JSON.stringify(botPermissions),
        JSON.stringify(commandPermissions),
        JSON.stringify(disabledCommands),
        autoRoleId,
        modLogChannelId,
        automodEnabled,
        spamProtection,
        linkFilterEnabled,
        inviteFilterEnabled,
        blockedWords,
        warnThreshold,
        warnAction,
        notifyOnMod,
        notifyOnJoinLeave,
        serverId,
        OFFICIAL_BOT_ID
      );

      db.prepare(
        `INSERT INTO server_automod_rules (server_id, welcome_enabled, welcome_channel_id, welcome_message)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(server_id) DO UPDATE SET
           welcome_enabled = excluded.welcome_enabled,
           welcome_channel_id = excluded.welcome_channel_id,
           welcome_message = excluded.welcome_message`
      ).run(serverId, welcomeEnabled, welcomeChannelId, welcomeMessage);

      logBotActivity(db, {
        serverId,
        actorId: userId,
        eventType: 'BOT_CONFIG_UPDATED',
        details: `Bot yönetimi güncellendi (${enabled ? 'Etkin' : 'Devre dışı'}, ${botPermissions.length} izin, ${disabledCommands.length} kapalı komut).`,
      });
      addModerationLog(db, serverId, userId, 'BOT_AYARLARI_GÜNCELLENDİ', OFFICIAL_BOT_ID, 'Orbit Bot ayarları kaydedildi.');
    });
    tx();

    hub.sendToRoom(`server:${serverId}`, { type: 'server:updated', payload: { serverId } });
    res.json({ officialBot: getOfficialBotConfig(db, serverId, hub.isUserOnline) });
  });

  // Remove Orbit Bot from server
  router.delete('/servers/:serverId/bots/orbit', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    const userId = req.userId!;
    if (!hasServerPermission(db, serverId, userId, 'MANAGE_SERVER')) {
      res.status(403).json({ error: 'Resmî Orbit Botu kaldırmak için Sunucuyu Yönet izni gereklidir.' });
      return;
    }
    uninstallOfficialBot(db, hub, serverId, userId);
    res.json({ ok: true });
  });

  // Bot activity logs
  router.get('/servers/:serverId/bots/orbit/logs', requireAuth, (req: AuthenticatedRequest, res) => {
    const serverId = String(req.params.serverId);
    const userId = req.userId!;
    if (
      !hasServerPermission(db, serverId, userId, 'MANAGE_SERVER') &&
      !hasServerPermission(db, serverId, userId, 'KICK_MEMBERS')
    ) {
      res.status(403).json({ error: 'Bot etkinlik kayıtlarını görme yetkiniz yok.' });
      return;
    }
    res.json({ logs: getBotActivityLogs(db, serverId) });
  });

  // Execute a command directly via REST (used by interactive command bar / shortcuts)
  router.post('/channels/:channelId/bot-command', requireAuth, async (req: AuthenticatedRequest, res) => {
    const channelId = String(req.params.channelId);
    const userId = req.userId!;
    const perm = canSendInChannel(db, channelId, userId);
    if (!perm.allowed) {
      res.status(403).json({ error: perm.reason || 'Bu kanalda komut kullanma izniniz yok.' });
      return;
    }
    const ch = db.prepare(`SELECT server_id FROM channels WHERE id = ?`).get(channelId) as
      | { server_id: string }
      | undefined;
    if (!ch) {
      res.status(404).json({ error: 'Kanal bulunamadı.' });
      return;
    }
    const content = String(req.body?.content || '').trim();
    if (!content) {
      res.status(400).json({ error: 'Komut içeriği boş olamaz.' });
      return;
    }
    const result = await handleOfficialBotMessage(db, hub, {
      serverId: ch.server_id,
      channelId,
      authorId: userId,
      content,
    });
    res.json(result);
  });

  return router;
}
