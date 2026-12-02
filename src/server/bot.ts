import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import type Database from 'better-sqlite3';
import { parseMusicSource } from '../shared/music.ts';
import type {
  BotActivityLog,
  BotCommandMeta,
  BotPermissionKey,
  BotPublicProfile,
  ChannelType,
  ServerBotConfig,
  VoiceMusicState,
  VoiceMusicTrack,
} from '../shared/types.ts';
import { getProfileByUserId } from './auth.ts';
import { enrichMusicMetadata } from './musicMeta.ts';
import {
  hydrateChannelMessage,
  notifyBotModLogChannel,
  sendLeaveMessageIfEnabled,
} from './helpers.ts';
import {
  addModerationLog,
  canModerateTarget,
  canViewChannel,
  hasServerPermission,
  isServerMember,
  isServerOwner,
} from './permissions.ts';
import type { OrbitRealtimeHub } from './ws.ts';

export const OFFICIAL_BOT_ID = 'bot-orbit-official';

export const ALL_BOT_PERMISSIONS: BotPermissionKey[] = [
  'SEND_MESSAGES',
  'DELETE_MESSAGES',
  'MUTE_MEMBERS',
  'KICK_MEMBERS',
  'BAN_MEMBERS',
  'MANAGE_CHANNELS',
  'MANAGE_MEMBERS',
];

export const BOT_COMMANDS_CATALOG: BotCommandMeta[] = [
  { name: 'help', aliases: ['yardim'], usage: '/help', description: 'Komutları ve açıklamalarını gösterir.', category: 'general', requiredPermission: null, requiredBotPermission: 'SEND_MESSAGES' },
  { name: 'ping', aliases: [], usage: '/ping', description: 'Bot yanıt süresini ve veritabanı gecikmesini ölçer.', category: 'general', requiredPermission: null, requiredBotPermission: 'SEND_MESSAGES' },
  { name: 'server', aliases: ['sunucu', 'bilgi'], usage: '/server', description: 'Sunucu istatistiklerini ve özellik durumunu gösterir.', category: 'general', requiredPermission: null, requiredBotPermission: 'SEND_MESSAGES' },
  { name: 'userinfo', aliases: [], usage: '/userinfo [@kullanici]', description: 'Üyenin sunucu profili ve rol bilgilerini gösterir.', category: 'general', requiredPermission: null, requiredBotPermission: 'SEND_MESSAGES' },
  { name: 'avatar', aliases: [], usage: '/avatar [@kullanici]', description: 'Kullanıcının profil görselini paylaşır.', category: 'general', requiredPermission: null, requiredBotPermission: 'SEND_MESSAGES' },
  { name: 'rules', aliases: ['kurallar'], usage: '/rules', description: 'Sunucu topluluk kurallarını gösterir.', category: 'general', requiredPermission: null, requiredBotPermission: 'SEND_MESSAGES' },
  { name: 'report', aliases: [], usage: '/report @kullanici [neden]', description: 'Gizli kimlikle moderasyon ekibine şikâyet oluşturur.', category: 'utility', requiredPermission: null, requiredBotPermission: 'SEND_MESSAGES' },
  { name: 'poll', aliases: ['anket'], usage: '/poll Soru | Seçenek 1 | Seçenek 2', description: 'Canlı kanal anketi başlatır.', category: 'utility', requiredPermission: null, requiredBotPermission: 'SEND_MESSAGES' },
  { name: 'remind', aliases: ['hatirlat'], usage: '/remind [dakika] [not]', description: 'Belirtilen süre sonra hatırlatma bildirimi yollar.', category: 'utility', requiredPermission: null, requiredBotPermission: 'SEND_MESSAGES' },
  { name: 'clear', aliases: ['temizle'], usage: '/clear [adet]', description: 'Kanaldaki son mesajları toplu temizler (1-50).', category: 'moderation', requiredPermission: 'DELETE_MESSAGES', requiredBotPermission: 'DELETE_MESSAGES' },
  { name: 'timeout', aliases: ['sustur'], usage: '/timeout @kullanici [dakika] [neden]', description: 'Üyeye süreli iletişim kısıtlaması uygular.', category: 'moderation', requiredPermission: 'MUTE_MEMBERS', requiredBotPermission: 'MUTE_MEMBERS' },
  { name: 'untimeout', aliases: [], usage: '/untimeout @kullanici', description: 'Üyenin süreli iletişim kısıtlamasını kaldırır.', category: 'moderation', requiredPermission: 'MUTE_MEMBERS', requiredBotPermission: 'MUTE_MEMBERS' },
  { name: 'kick', aliases: [], usage: '/kick @kullanici [neden]', description: 'Üyeyi sunucudan çıkarır.', category: 'moderation', requiredPermission: 'KICK_MEMBERS', requiredBotPermission: 'KICK_MEMBERS' },
  { name: 'ban', aliases: [], usage: '/ban @kullanici [neden]', description: 'Üyeyi yalnızca bu sunucudan yasaklar.', category: 'moderation', requiredPermission: 'BAN_MEMBERS', requiredBotPermission: 'BAN_MEMBERS' },
  { name: 'unban', aliases: [], usage: '/unban [kullanici_adi_veya_id]', description: 'Üyenin bu sunucudaki yasağını kaldırır.', category: 'moderation', requiredPermission: 'BAN_MEMBERS', requiredBotPermission: 'BAN_MEMBERS' },
  { name: 'warn', aliases: [], usage: '/warn @kullanici [neden]', description: 'Üyeye kayıtlı moderasyon uyarısı verir.', category: 'moderation', requiredPermission: 'MUTE_MEMBERS', requiredBotPermission: 'SEND_MESSAGES' },
  { name: 'warnings', aliases: [], usage: '/warnings [@kullanici]', description: 'Üyenin moderasyon uyarılarını listeler.', category: 'moderation', requiredPermission: 'MUTE_MEMBERS', requiredBotPermission: 'SEND_MESSAGES' },
  { name: 'slowmode', aliases: [], usage: '/slowmode [0-120]', description: 'Kanal mesaj gönderme aralığını (saniye) ayarlar.', category: 'moderation', requiredPermission: 'MANAGE_CHANNELS', requiredBotPermission: 'MANAGE_CHANNELS' },
  { name: 'lock', aliases: [], usage: '/lock [neden]', description: 'Kanalı normal üyelerin mesaj gönderimine kapatır.', category: 'moderation', requiredPermission: 'MANAGE_CHANNELS', requiredBotPermission: 'MANAGE_CHANNELS' },
  { name: 'unlock', aliases: [], usage: '/unlock', description: 'Kanal kilidini kaldırır.', category: 'moderation', requiredPermission: 'MANAGE_CHANNELS', requiredBotPermission: 'MANAGE_CHANNELS' },
  { name: 'music', aliases: [], usage: '/music', description: 'Aktif ses odası müzik oynatıcı ve kuyruğunu gösterir.', category: 'music', requiredPermission: null, requiredBotPermission: 'SEND_MESSAGES' },
  { name: 'queue', aliases: [], usage: '/queue', description: 'Ses odası ortak müzik kuyruğunu listeler.', category: 'music', requiredPermission: null, requiredBotPermission: 'SEND_MESSAGES' },
  { name: 'play', aliases: [], usage: '/play [youtube_spotify_veya_ses_url]', description: 'YouTube, Spotify veya doğrudan ses dosyası URL’sini kuyruğa ekler.', category: 'music', requiredPermission: null, requiredBotPermission: 'SEND_MESSAGES' },
  { name: 'ozet', aliases: [], usage: '/ozet', description: 'Kanaldaki son mesajları AI ile özetler.', category: 'utility', requiredPermission: null, requiredBotPermission: 'SEND_MESSAGES' },
  { name: 'ai', aliases: [], usage: '/ai [soru]', description: 'Orbit Bot AI asistanına soru sorar.', category: 'utility', requiredPermission: null, requiredBotPermission: 'SEND_MESSAGES' },
];

const COMMAND_ALIAS_MAP = new Map<string, BotCommandMeta>();
for (const meta of BOT_COMMANDS_CATALOG) {
  COMMAND_ALIAS_MAP.set(meta.name, meta);
  for (const alias of meta.aliases) {
    COMMAND_ALIAS_MAP.set(alias, meta);
  }
}

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function isSupportedDirectAudioUrl(url: string): boolean {
  return parseMusicSource(url).ok;
}

export function logBotActivity(
  db: Database.Database,
  params: {
    serverId: string;
    actorId: string | null;
    eventType: string;
    channelId?: string | null;
    commandName?: string | null;
    details?: string;
    status?: 'success' | 'failure';
  }
): void {
  db.prepare(
    `INSERT INTO bot_activity_logs (id, server_id, bot_id, actor_id, event_type, channel_id, command_name, details, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    crypto.randomUUID(),
    params.serverId,
    OFFICIAL_BOT_ID,
    params.actorId,
    params.eventType,
    params.channelId || null,
    params.commandName || null,
    (params.details || '').slice(0, 400),
    params.status || 'success'
  );
}

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.APP_GEMINI_KEY || process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY' || apiKey === 'MY_APP_GEMINI_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export async function generateChannelSummary(
  db: Database.Database,
  channelId: string,
  limit = 25
): Promise<{ ok: true; summary: string } | { ok: false; reason: string; status: number }> {
  const ai = createGeminiClient();
  if (!ai) {
    return {
      ok: false,
      status: 503,
      reason: 'Yapay zekâ özelliği için sunucuda APP_GEMINI_KEY çevre değişkeni yapılandırılmalıdır.',
    };
  }

  const rows = db
    .prepare(
      `SELECT m.content, p.display_name, m.created_at
       FROM messages m
       JOIN profiles p ON p.user_id = m.author_id
       WHERE m.channel_id = ? AND m.deleted_at IS NULL AND length(trim(m.content)) > 0
       ORDER BY m.created_at DESC
       LIMIT ?`
    )
    .all(channelId, Math.min(Math.max(limit, 5), 50)) as Array<{
    content: string;
    display_name: string;
    created_at: string;
  }>;

  if (rows.length === 0) {
    return { ok: false, status: 400, reason: 'Özetlenecek yeterli mesaj bulunmuyor.' };
  }

  const transcript = rows
    .reverse()
    .map((r) => `${r.display_name}: ${r.content.slice(0, 400)}`)
    .join('\n');

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Aşağıdaki topluluk kanalı sohbetini Türkçe olarak net, kısa maddeler halinde özetle. Alınan kararları, öne çıkan soruları ve önemli duyuruları belirt:\n\n${transcript}`,
      config: {
        systemInstruction:
          'Sen Orbit topluluk platformunun yardımcı yapay zekâ asistanısın. Yalnızca verilen mesajlara dayanarak kısa ve doğru Türkçe özet çıkarırsın.',
      },
    });
    const text = (response.text || '').trim();
    if (!text) {
      return { ok: false, status: 502, reason: 'Yapay zekâ boş yanıt döndürdü.' };
    }
    return { ok: true, summary: text };
  } catch (err) {
    return {
      ok: false,
      status: 502,
      reason: err instanceof Error ? `Gemini API hatası: ${err.message}` : 'Yapay zekâ servisine ulaşılamadı.',
    };
  }
}

export async function generateOrbitAssistantReply(prompt: string, serverName: string): Promise<string> {
  const ai = createGeminiClient();
  if (!ai) {
    return 'Yapay zekâ yanıtı üretilemiyor: Sunucuda `APP_GEMINI_KEY` henüz ayarlanmamış. Yönetici `.env` üzerinden `APP_GEMINI_KEY` ekleyerek AI yanıtlarını etkinleştirebilir.';
  }

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt.slice(0, 1500),
      config: {
        systemInstruction: `Sen "${serverName}" sunucusunda çalışan resmî doğrulanmış Orbit Botusun. Kısa, nazik, net ve Türkçe yanıt ver.`,
      },
    });
    return (response.text || 'Şu anda yanıt oluşturamadım.').trim();
  } catch (err) {
    return err instanceof Error ? `Yapay zekâ yanıt hatası: ${err.message}` : 'Yapay zekâ yanıtı alınamadı.';
  }
}

export function getOfficialBotConfig(
  db: Database.Database,
  serverId: string,
  isUserOnline: (userId: string) => boolean
): ServerBotConfig | null {
  const row = db
    .prepare(`SELECT * FROM server_bots WHERE server_id = ? AND bot_id = ?`)
    .get(serverId, OFFICIAL_BOT_ID) as
    | {
        server_id: string;
        bot_id: string;
        enabled: number;
        welcome_enabled: number;
        welcome_channel_id: string | null;
        ai_enabled: number;
        prefix: string;
        allowed_channel_ids_json?: string;
        bot_permissions_json?: string;
        command_permissions_json?: string;
        disabled_commands_json?: string;
        leave_enabled?: number;
        leave_channel_id?: string | null;
        leave_message?: string;
        auto_role_id?: string | null;
        mod_log_channel_id?: string | null;
        automod_enabled?: number;
        spam_protection?: number;
        link_filter_enabled?: number;
        invite_filter_enabled?: number;
        blocked_words?: string;
        warn_threshold?: number;
        warn_action?: string;
        notify_on_mod?: number;
        notify_on_join_leave?: number;
      }
    | undefined;

  if (!row) return null;

  const automodRow = db
    .prepare(`SELECT welcome_message FROM server_automod_rules WHERE server_id = ?`)
    .get(serverId) as { welcome_message: string } | undefined;

  const rawPerms = safeJsonParse<string[]>(row.bot_permissions_json, ALL_BOT_PERMISSIONS);
  const botPermissions = rawPerms.filter((p): p is BotPermissionKey =>
    (ALL_BOT_PERMISSIONS as string[]).includes(p)
  );
  const warnAction = (['none', 'timeout', 'kick', 'ban'].includes(row.warn_action || '')
    ? row.warn_action
    : 'timeout') as ServerBotConfig['warnAction'];

  return {
    serverId: row.server_id,
    botId: row.bot_id,
    enabled: row.enabled === 1,
    welcomeEnabled: row.welcome_enabled === 1,
    welcomeChannelId: row.welcome_channel_id,
    welcomeMessage: automodRow?.welcome_message || 'Hoş geldin {user}! {server} topluluğuna katıldın.',
    leaveEnabled: row.leave_enabled === 1,
    leaveChannelId: row.leave_channel_id ?? null,
    leaveMessage: row.leave_message || '{user} sunucudan ayrıldı. Görüşmek üzere!',
    aiEnabled: row.ai_enabled === 1,
    prefix: row.prefix || '/',
    allowedChannelIds: safeJsonParse<string[]>(row.allowed_channel_ids_json, []),
    botPermissions,
    commandPermissions: safeJsonParse<Record<string, string[]>>(row.command_permissions_json, {}),
    disabledCommands: safeJsonParse<string[]>(row.disabled_commands_json, []),
    autoRoleId: row.auto_role_id ?? null,
    modLogChannelId: row.mod_log_channel_id ?? null,
    automodEnabled: row.automod_enabled === 1,
    spamProtection: row.spam_protection !== 0,
    linkFilterEnabled: row.link_filter_enabled === 1,
    inviteFilterEnabled: row.invite_filter_enabled === 1,
    blockedWords: row.blocked_words || '',
    warnThreshold: Math.max(1, Math.min(20, row.warn_threshold ?? 3)),
    warnAction,
    notifyOnMod: row.notify_on_mod !== 0,
    notifyOnJoinLeave: row.notify_on_join_leave === 1,
    botProfile: getProfileByUserId(db, OFFICIAL_BOT_ID, isUserOnline),
  };
}

export function getBotPublicProfile(
  db: Database.Database,
  viewerUserId: string,
  isUserOnline: (userId: string) => boolean
): BotPublicProfile | null {
  const profile = getProfileByUserId(db, OFFICIAL_BOT_ID, isUserOnline);
  if (!profile) return null;

  const joinedCountRow = db
    .prepare(`SELECT COUNT(*) as cnt FROM server_bots WHERE bot_id = ? AND enabled = 1`)
    .get(OFFICIAL_BOT_ID) as { cnt: number };

  const myServers = db
    .prepare(
      `SELECT s.id, s.name, s.icon_url,
              (SELECT COUNT(*) FROM server_members WHERE server_id = s.id) as member_count,
              sb.enabled as bot_enabled,
              CASE WHEN sb.server_id IS NOT NULL THEN 1 ELSE 0 END as bot_installed
       FROM servers s
       JOIN server_members sm ON sm.server_id = s.id AND sm.user_id = ?
       LEFT JOIN server_bots sb ON sb.server_id = s.id AND sb.bot_id = ?
       ORDER BY s.name ASC`
    )
    .all(viewerUserId, OFFICIAL_BOT_ID) as Array<{
    id: string;
    name: string;
    icon_url: string | null;
    member_count: number;
    bot_enabled: number | null;
    bot_installed: number;
  }>;

  const manageableServers = myServers
    .filter((s) => hasServerPermission(db, s.id, viewerUserId, 'MANAGE_SERVER'))
    .map((s) => {
      const chs = db
        .prepare(
          `SELECT id, name, type FROM channels WHERE server_id = ? AND type IN ('text', 'announcement', 'forum') ORDER BY position ASC`
        )
        .all(s.id) as Array<{ id: string; name: string; type: ChannelType }>;
      return {
        serverId: s.id,
        name: s.name,
        iconUrl: s.icon_url,
        memberCount: s.member_count,
        installed: s.bot_installed === 1,
        enabled: s.bot_enabled === 1,
        channels: chs,
      };
    });

  return {
    botId: OFFICIAL_BOT_ID,
    profile,
    verified: Boolean(profile.isVerifiedBot),
    joinedServerCount: joinedCountRow.cnt,
    statusText: 'Çevrimiçi · Resmî Platform Hizmeti',
    commands: BOT_COMMANDS_CATALOG,
    manageableServers,
  };
}

export function installOfficialBot(
  db: Database.Database,
  hub: OrbitRealtimeHub,
  serverId: string,
  actorUserId: string,
  opts?: {
    allowedChannelIds?: string[];
    botPermissions?: BotPermissionKey[];
  }
): ServerBotConfig | null {
  const firstTextChannel = db
    .prepare(`SELECT id FROM channels WHERE server_id = ? AND type IN ('text', 'announcement') ORDER BY position ASC LIMIT 1`)
    .get(serverId) as { id: string } | undefined;

  const validChannelIds = new Set(
    (
      db.prepare(`SELECT id FROM channels WHERE server_id = ? AND type != 'category'`).all(serverId) as {
        id: string;
      }[]
    ).map((c) => c.id)
  );
  const allowedChannelIds = Array.isArray(opts?.allowedChannelIds)
    ? opts.allowedChannelIds.filter((cid) => validChannelIds.has(cid))
    : [];

  const botPermissions =
    Array.isArray(opts?.botPermissions) && opts.botPermissions.length > 0
      ? opts.botPermissions.filter((p): p is BotPermissionKey =>
          (ALL_BOT_PERMISSIONS as string[]).includes(p)
        )
      : ALL_BOT_PERMISSIONS;

  const tx = db.transaction(() => {
    db.prepare(`INSERT OR IGNORE INTO server_members (server_id, user_id) VALUES (?, ?)`).run(serverId, OFFICIAL_BOT_ID);
    db.prepare(
      `INSERT INTO server_bots (
         server_id, bot_id, enabled, welcome_enabled, welcome_channel_id, ai_enabled, prefix, added_by,
         allowed_channel_ids_json, bot_permissions_json
       )
       VALUES (?, ?, 1, 1, ?, 1, '/', ?, ?, ?)
       ON CONFLICT(server_id, bot_id) DO UPDATE SET
         enabled = 1,
         allowed_channel_ids_json = excluded.allowed_channel_ids_json,
         bot_permissions_json = excluded.bot_permissions_json`
    ).run(
      serverId,
      OFFICIAL_BOT_ID,
      firstTextChannel?.id || null,
      actorUserId,
      JSON.stringify(allowedChannelIds),
      JSON.stringify(botPermissions)
    );
    logBotActivity(db, {
      serverId,
      actorId: actorUserId,
      eventType: 'BOT_ADDED',
      details: `Orbit Bot sunucuya eklendi (${botPermissions.length} izin, ${allowedChannelIds.length === 0 ? 'tüm kanallar' : `${allowedChannelIds.length} kanal`}).`,
    });
    addModerationLog(db, serverId, actorUserId, 'BOT_EKLENDİ', OFFICIAL_BOT_ID, 'Orbit Bot sunucuya eklendi.');
  });
  tx();

  hub.sendToRoom(`server:${serverId}`, { type: 'server:updated', payload: { serverId } });
  hub.sendToRoom(`server:${serverId}`, { type: 'member:updated', payload: { serverId } });
  return getOfficialBotConfig(db, serverId, hub.isUserOnline);
}

export function uninstallOfficialBot(
  db: Database.Database,
  hub: OrbitRealtimeHub,
  serverId: string,
  actorUserId?: string
): void {
  const tx = db.transaction(() => {
    logBotActivity(db, {
      serverId,
      actorId: actorUserId || null,
      eventType: 'BOT_REMOVED',
      details: 'Orbit Bot sunucudan kaldırıldı.',
    });
    if (actorUserId) {
      addModerationLog(db, serverId, actorUserId, 'BOT_KALDIRILDI', OFFICIAL_BOT_ID, 'Orbit Bot sunucudan kaldırıldı.');
    }
    db.prepare(`DELETE FROM server_bots WHERE server_id = ? AND bot_id = ?`).run(serverId, OFFICIAL_BOT_ID);
    db.prepare(`DELETE FROM server_members WHERE server_id = ? AND user_id = ?`).run(serverId, OFFICIAL_BOT_ID);
  });
  tx();

  hub.sendToRoom(`server:${serverId}`, { type: 'server:updated', payload: { serverId } });
  hub.sendToRoom(`server:${serverId}`, { type: 'member:updated', payload: { serverId } });
}

export function getBotActivityLogs(db: Database.Database, serverId: string): BotActivityLog[] {
  const rows = db
    .prepare(
      `SELECT bal.*, p.display_name as actor_name
       FROM bot_activity_logs bal
       LEFT JOIN profiles p ON p.user_id = bal.actor_id
       WHERE bal.server_id = ?
       ORDER BY bal.created_at DESC
       LIMIT 100`
    )
    .all(serverId) as Array<{
    id: string;
    server_id: string;
    bot_id: string;
    actor_id: string | null;
    actor_name: string | null;
    event_type: string;
    channel_id: string | null;
    command_name: string | null;
    details: string;
    status: 'success' | 'failure';
    created_at: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    serverId: r.server_id,
    botId: r.bot_id,
    actorId: r.actor_id,
    actorName: r.actor_name,
    eventType: r.event_type,
    channelId: r.channel_id,
    commandName: r.command_name,
    details: r.details,
    status: r.status,
    createdAt: r.created_at,
  }));
}

export function postBotMessage(
  db: Database.Database,
  hub: OrbitRealtimeHub,
  params: {
    channelId: string;
    content: string;
    poll?: { question: string; options: string[] };
  }
): string {
  const msgId = crypto.randomUUID();
  const tx = db.transaction(() => {
    db.prepare(`INSERT INTO messages (id, channel_id, author_id, content) VALUES (?, ?, ?, ?)`).run(
      msgId,
      params.channelId,
      OFFICIAL_BOT_ID,
      params.content
    );

    if (params.poll) {
      const pollId = crypto.randomUUID();
      db.prepare(`INSERT INTO message_polls (id, message_id, question, allow_multiple) VALUES (?, ?, ?, 0)`).run(
        pollId,
        msgId,
        params.poll.question
      );
      const optStmt = db.prepare(`INSERT INTO message_poll_options (id, poll_id, label, position) VALUES (?, ?, ?, ?)`);
      params.poll.options.forEach((opt, idx) => {
        optStmt.run(crypto.randomUUID(), pollId, opt, idx);
      });
    }
  });
  tx();

  const hydrated = hydrateChannelMessage(db, msgId, OFFICIAL_BOT_ID, hub.isUserOnline);
  if (hydrated) {
    hub.sendToRoom(`channel:${params.channelId}`, {
      type: 'message:new',
      payload: { channelId: params.channelId, message: hydrated },
    });
  }
  return msgId;
}

function resolveMemberTargetInServer(
  db: Database.Database,
  serverId: string,
  token: string | undefined
): { userId: string; username: string; displayName: string; avatarUrl: string | null } | null {
  if (!token) return null;
  const cleaned = token.replace(/^@/, '').trim();
  if (!cleaned) return null;
  const row = db
    .prepare(
      `SELECT p.user_id, p.username, p.display_name, p.avatar_url
       FROM server_members sm
       JOIN profiles p ON p.user_id = sm.user_id
       WHERE sm.server_id = ? AND (lower(p.username) = lower(?) OR p.user_id = ?)
       LIMIT 1`
    )
    .get(serverId, cleaned, cleaned) as
    | { user_id: string; username: string; display_name: string; avatar_url: string | null }
    | undefined;
  if (!row) return null;
  return {
    userId: row.user_id,
    username: row.username,
    displayName: row.display_name,
    avatarUrl: row.avatar_url,
  };
}

export function getMusicTracksForRoom(db: Database.Database, roomId: string): VoiceMusicTrack[] {
  const rows = db
    .prepare(
      `SELECT vmq.*, p.display_name as requester_name
       FROM voice_music_queue vmq
       JOIN profiles p ON p.user_id = vmq.requested_by
       WHERE vmq.room_id = ?
       ORDER BY vmq.created_at ASC`
    )
    .all(roomId) as Array<{
    id: string;
    room_id: string;
    server_id: string | null;
    requested_by: string;
    requester_name: string;
    title: string;
    artist?: string;
    cover_url?: string | null;
    source_url: string;
    provider?: 'youtube' | 'spotify' | 'audio';
    media_kind?: 'video' | 'playlist' | 'track' | 'album' | 'episode' | 'show' | 'audio';
    external_id?: string;
    status: 'playing' | 'queued' | 'played';
    request_status?: 'approved' | 'pending';
    duration_sec?: number;
    created_at: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    roomId: r.room_id,
    serverId: r.server_id,
    requestedBy: r.requested_by,
    requestedByName: r.requester_name,
    title: r.title,
    artist: r.artist || '',
    coverUrl: r.cover_url || null,
    sourceUrl: r.source_url,
    provider: r.provider || 'audio',
    mediaKind: r.media_kind || 'audio',
    externalId: r.external_id || '',
    status: r.status,
    requestStatus: (r.request_status as 'approved' | 'pending') || 'approved',
    durationSec: r.duration_sec || 0,
    createdAt: r.created_at,
  }));
}

export function getMusicStateForRoom(db: Database.Database, roomId: string): VoiceMusicState {
  const row = db
    .prepare(`SELECT * FROM voice_music_state WHERE room_id = ?`)
    .get(roomId) as
    | {
        room_id: string;
        current_track_id: string | null;
        is_playing: number;
        position_sec: number;
        updated_at: string;
        repeat_mode: 'off' | 'one' | 'all';
        shuffle: number;
        require_approval: number;
        history_json: string;
      }
    | undefined;

  if (!row) {
    const active = db
      .prepare(
        `SELECT id FROM voice_music_queue
         WHERE room_id = ? AND COALESCE(request_status, 'approved') = 'approved' AND status IN ('playing', 'queued')
         ORDER BY CASE WHEN status = 'playing' THEN 0 ELSE 1 END, created_at ASC LIMIT 1`
      )
      .get(roomId) as { id: string } | undefined;
    return {
      roomId,
      currentTrackId: active?.id || null,
      isPlaying: Boolean(active),
      positionSec: 0,
      updatedAt: new Date().toISOString(),
      repeatMode: 'off',
      shuffle: false,
      requireApproval: false,
      historyIds: [],
    };
  }

  let historyIds: string[] = [];
  try {
    const parsed = JSON.parse(row.history_json || '[]');
    if (Array.isArray(parsed)) historyIds = parsed.filter((v): v is string => typeof v === 'string');
  } catch {
    historyIds = [];
  }

  return {
    roomId: row.room_id,
    currentTrackId: row.current_track_id,
    isPlaying: row.is_playing === 1,
    positionSec: row.position_sec || 0,
    updatedAt: row.updated_at,
    repeatMode: row.repeat_mode || 'off',
    shuffle: row.shuffle === 1,
    requireApproval: row.require_approval === 1,
    historyIds,
  };
}

export async function handleOfficialBotMessage(
  db: Database.Database,
  hub: OrbitRealtimeHub,
  params: {
    serverId: string;
    channelId: string;
    authorId: string;
    content: string;
  }
): Promise<{ handled: boolean; ok: boolean; reply?: string }> {
  if (params.authorId === OFFICIAL_BOT_ID) return { handled: false, ok: false };

  const config = getOfficialBotConfig(db, params.serverId, hub.isUserOnline);
  if (!config || !config.enabled) {
    return { handled: false, ok: false };
  }

  const trimmed = params.content.trim();
  if (!trimmed) return { handled: false, ok: false };

  const prefix = config.prefix || '/';
  const isOrbitMention = /^@orbitbot\b|^@orbit\b/i.test(trimmed);
  const hasPrefix = trimmed.startsWith(prefix);
  if (!hasPrefix && !isOrbitMention) return { handled: false, ok: false };

  // Enforce channel scope restriction: Bot must not execute in unauthorized channels
  if (config.allowedChannelIds.length > 0 && !config.allowedChannelIds.includes(params.channelId)) {
    return { handled: false, ok: false };
  }

  if (!config.botPermissions.includes('SEND_MESSAGES')) {
    logBotActivity(db, {
      serverId: params.serverId,
      actorId: params.authorId,
      eventType: 'PERMISSION_DENIED',
      channelId: params.channelId,
      details: 'Orbit Bot bu sunucuda SEND_MESSAGES iznine sahip değil.',
      status: 'failure',
    });
    return { handled: true, ok: false };
  }

  const serverRow = db.prepare(`SELECT name FROM servers WHERE id = ?`).get(params.serverId) as
    | { name: string }
    | undefined;
  const serverName = serverRow?.name || 'Sunucu';

  if (isOrbitMention) {
    const query = trimmed.replace(/^@orbitbot\b|^@orbit\b/i, '').trim();
    if (!query) {
      const msg = 'Merhaba! Ben **Orbit Bot** (Doğrulanmış Resmî Bot). Komutlar için `/help` yazabilirsiniz.';
      postBotMessage(db, hub, { channelId: params.channelId, content: msg });
      return { handled: true, ok: true, reply: msg };
    }
    if (!config.aiEnabled) {
      const msg = 'Bu sunucuda yapay zekâ bot yanıtları Bot Yönetim Panelinden kapatılmış.';
      postBotMessage(db, hub, { channelId: params.channelId, content: msg });
      return { handled: true, ok: false, reply: msg };
    }
    const reply = await generateOrbitAssistantReply(query, serverName);
    postBotMessage(db, hub, { channelId: params.channelId, content: reply });
    logBotActivity(db, {
      serverId: params.serverId,
      actorId: params.authorId,
      eventType: 'COMMAND_EXECUTED',
      channelId: params.channelId,
      commandName: 'ai',
      details: '@orbitbot sorusu yanıtlandı.',
    });
    return { handled: true, ok: true, reply };
  }

  const rawCmd = trimmed.slice(prefix.length).trim();
  const [cmdWord, ...restParts] = rawCmd.split(/\s+/);
  const rawCmdLower = (cmdWord || '').toLowerCase();
  const cmdMeta = COMMAND_ALIAS_MAP.get(rawCmdLower);
  if (!cmdMeta) {
    return { handled: false, ok: false };
  }

  const cmd = cmdMeta.name;
  const rest = restParts.join(' ').trim();

  const replyFail = (text: string, logFailure = true) => {
    postBotMessage(db, hub, { channelId: params.channelId, content: text });
    if (logFailure) {
      logBotActivity(db, {
        serverId: params.serverId,
        actorId: params.authorId,
        eventType: 'COMMAND_REJECTED',
        channelId: params.channelId,
        commandName: cmd,
        details: text,
        status: 'failure',
      });
    }
    return { handled: true, ok: false, reply: text };
  };

  // 1. Check command enabled toggle
  if (config.disabledCommands.includes(cmd)) {
    return replyFail(`⛔ \`${prefix}${cmd}\` komutu bu sunucuda yönetici tarafından devre dışı bırakılmış.`);
  }

  // 2. Check custom role restriction for command if configured
  const allowedRoleIds = config.commandPermissions[cmd] || [];
  if (
    allowedRoleIds.length > 0 &&
    !isServerOwner(db, params.serverId, params.authorId) &&
    !hasServerPermission(db, params.serverId, params.authorId, 'MANAGE_SERVER')
  ) {
    const userRoleRows = db
      .prepare(`SELECT role_id FROM member_roles WHERE server_id = ? AND user_id = ?`)
      .all(params.serverId, params.authorId) as { role_id: string }[];
    const hasAllowedRole = userRoleRows.some((r) => allowedRoleIds.includes(r.role_id));
    if (!hasAllowedRole) {
      return replyFail(`⛔ \`${prefix}${cmd}\` komutunu kullanmak için gereken bot komut rolüne sahip değilsiniz.`);
    }
  }

  // 3. Check bot's own granted permission
  if (cmdMeta.requiredBotPermission && !config.botPermissions.includes(cmdMeta.requiredBotPermission)) {
    return replyFail(
      `⚠️ Orbit Bot bu sunucuda \`${cmdMeta.requiredBotPermission}\` iznine sahip değil. Bot Yönetim Panelinden bu izni açabilirsiniz.`
    );
  }

  // 4. Check caller's server permission
  if (cmdMeta.requiredPermission && !hasServerPermission(db, params.serverId, params.authorId, cmdMeta.requiredPermission)) {
    addModerationLog(
      db,
      params.serverId,
      params.authorId,
      'BOT_KOMUT_YETKİSİZ',
      null,
      `/${cmd} komutu yetkisiz deneme`,
      { channelId: params.channelId, outcome: 'failure' }
    );
    return replyFail(`⛔ \`${prefix}${cmd}\` komutu için **${cmdMeta.requiredPermission}** yetkisine sahip olmalısınız.`);
  }

  // --- EXECUTE REAL COMMANDS ---
  if (cmd === 'help') {
    const visible = BOT_COMMANDS_CATALOG.filter((c) => !config.disabledCommands.includes(c.name));
    const lines = [
      `**Orbit Bot · Komut Rehberi** (Ön ek: \`${prefix}\`)`,
      ...visible.map((c) => `• \`${c.usage.replace(/^\//, prefix)}\` — ${c.description}`),
    ];
    const msg = lines.join('\n');
    postBotMessage(db, hub, { channelId: params.channelId, content: msg });
    logBotActivity(db, { serverId: params.serverId, actorId: params.authorId, eventType: 'COMMAND_EXECUTED', channelId: params.channelId, commandName: cmd, details: 'Komut listesi gösterildi.' });
    return { handled: true, ok: true, reply: msg };
  }

  if (cmd === 'ping') {
    const start = process.hrtime.bigint();
    db.prepare('SELECT 1').get();
    const dbMs = Number(process.hrtime.bigint() - start) / 1_000_000;
    const msg = `🏓 **Pong!** Orbit Bot aktif · Veritabanı yanıt süresi: **${dbMs.toFixed(2)} ms**`;
    postBotMessage(db, hub, { channelId: params.channelId, content: msg });
    logBotActivity(db, { serverId: params.serverId, actorId: params.authorId, eventType: 'COMMAND_EXECUTED', channelId: params.channelId, commandName: cmd, details: `DB gecikmesi ${dbMs.toFixed(2)} ms` });
    return { handled: true, ok: true, reply: msg };
  }

  if (cmd === 'server') {
    const members = (
      db.prepare(`SELECT COUNT(*) as cnt FROM server_members WHERE server_id = ?`).get(params.serverId) as { cnt: number }
    ).cnt;
    const channels = (
      db
        .prepare(`SELECT COUNT(*) as cnt FROM channels WHERE server_id = ? AND type != 'category'`)
        .get(params.serverId) as { cnt: number }
    ).cnt;
    const boosts = (
      db.prepare(`SELECT COUNT(*) as cnt FROM server_boosts WHERE server_id = ?`).get(params.serverId) as { cnt: number }
    ).cnt;
    const boostLevel = boosts >= 10 ? 3 : boosts >= 5 ? 2 : boosts >= 2 ? 1 : 0;
    const msg = [
      `**${serverName} · Sunucu Bilgisi**`,
      `• Toplam Üye: **${members}**`,
      `• Kanal Sayısı: **${channels}**`,
      `• Roket Takviyesi: **${boosts}** (Seviye ${boostLevel})`,
      `• Orbit Bot Durumu: **Doğrulanmış & Aktif**`,
    ].join('\n');
    postBotMessage(db, hub, { channelId: params.channelId, content: msg });
    logBotActivity(db, { serverId: params.serverId, actorId: params.authorId, eventType: 'COMMAND_EXECUTED', channelId: params.channelId, commandName: cmd, details: 'Sunucu bilgisi gösterildi.' });
    return { handled: true, ok: true, reply: msg };
  }

  if (cmd === 'userinfo') {
    const targetToken = restParts[0] || params.authorId;
    const target = resolveMemberTargetInServer(db, params.serverId, targetToken);
    if (!target) {
      return replyFail(`Kullanıcı bu sunucuda bulunamadı. Kullanım: \`${prefix}userinfo @kullanici\``);
    }
    const profile = getProfileByUserId(db, target.userId, hub.isUserOnline);
    const memberMeta = db
      .prepare(`SELECT nickname, joined_at, muted_until FROM server_members WHERE server_id = ? AND user_id = ?`)
      .get(params.serverId, target.userId) as
      | { nickname: string | null; joined_at: string; muted_until: string | null }
      | undefined;
    const roles = db
      .prepare(
        `SELECT r.name FROM member_roles mr JOIN roles r ON r.id = mr.role_id
         WHERE mr.server_id = ? AND mr.user_id = ? ORDER BY r.position DESC`
      )
      .all(params.serverId, target.userId) as { name: string }[];

    const lines = [
      `**Üye Bilgisi · ${target.displayName}** (\`@${target.username}#${profile?.discriminator || '0000'}\`)`,
      memberMeta?.nickname ? `• Sunucu Takma Adı: **${memberMeta.nickname}**` : null,
      `• Durum: **${profile?.isOnline ? 'Çevrimiçi' : 'Çevrimdışı'}**${profile?.isVerifiedBot ? ' · Doğrulanmış Resmî Bot' : ''}`,
      `• Sunucuya Katılım: **${memberMeta?.joined_at?.slice(0, 10) || '-'}**`,
      `• Roller: ${roles.length > 0 ? roles.map((r) => `\`${r.name}\``).join(', ') : '@herkes'}`,
      memberMeta?.muted_until && new Date(memberMeta.muted_until).getTime() > Date.now()
        ? `• İletişim Kısıtlaması: **Aktif** (${memberMeta.muted_until.slice(0, 16).replace('T', ' ')})`
        : null,
    ].filter(Boolean);
    const msg = lines.join('\n');
    postBotMessage(db, hub, { channelId: params.channelId, content: msg });
    logBotActivity(db, { serverId: params.serverId, actorId: params.authorId, eventType: 'COMMAND_EXECUTED', channelId: params.channelId, commandName: cmd, details: `Hedef: ${target.username}` });
    return { handled: true, ok: true, reply: msg };
  }

  if (cmd === 'avatar') {
    const targetToken = restParts[0] || params.authorId;
    const target = resolveMemberTargetInServer(db, params.serverId, targetToken);
    if (!target) {
      return replyFail(`Kullanıcı bu sunucuda bulunamadı. Kullanım: \`${prefix}avatar @kullanici\``);
    }
    const msg = target.avatarUrl
      ? `🖼️ **${target.displayName}** profil görseli: ${target.avatarUrl}`
      : `🖼️ **${target.displayName}** özel bir profil görseli yüklememiş (varsayılan Orbit monogramı kullanılıyor).`;
    postBotMessage(db, hub, { channelId: params.channelId, content: msg });
    logBotActivity(db, { serverId: params.serverId, actorId: params.authorId, eventType: 'COMMAND_EXECUTED', channelId: params.channelId, commandName: cmd, details: `Hedef: ${target.username}` });
    return { handled: true, ok: true, reply: msg };
  }

  if (cmd === 'rules') {
    const cfg = db
      .prepare(`SELECT prompt_title, rules_text FROM server_onboarding_config WHERE server_id = ?`)
      .get(params.serverId) as { prompt_title: string; rules_text: string } | undefined;
    const rulesText =
      cfg?.rules_text?.trim() ||
      '1. Tüm üyelere saygılı olun.\n2. Spam, taciz ve izinsiz reklam paylaşmayın.\n3. Kanal konularına uygun içerik paylaşın.';
    const msg = `📜 **${serverName} · ${cfg?.prompt_title || 'Topluluk Kuralları'}**\n${rulesText}`;
    postBotMessage(db, hub, { channelId: params.channelId, content: msg });
    logBotActivity(db, { serverId: params.serverId, actorId: params.authorId, eventType: 'COMMAND_EXECUTED', channelId: params.channelId, commandName: cmd, details: 'Kurallar gösterildi.' });
    return { handled: true, ok: true, reply: msg };
  }

  if (cmd === 'report') {
    const target = resolveMemberTargetInServer(db, params.serverId, restParts[0]);
    const reason = target ? restParts.slice(1).join(' ').trim() : rest;
    if (!reason || reason.length < 3) {
      return replyFail(`Kullanım: \`${prefix}report @kullanici [en az 3 karakter neden]\``);
    }
    if (target && target.userId === params.authorId) {
      return replyFail('Kendi hesabınızı şikâyet edemezsiniz.');
    }
    const targetType = target ? 'user' : 'server';
    const targetId = target ? target.userId : params.serverId;
    db.prepare(
      `INSERT INTO user_reports (id, reporter_id, target_type, target_id, server_id, reason)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(crypto.randomUUID(), params.authorId, targetType, targetId, params.serverId, `[Bot Raporu] ${reason.slice(0, 400)}`);
    addModerationLog(db, params.serverId, params.authorId, 'ŞİKÂYET_OLUŞTURULDU', target?.userId || null, reason.slice(0, 120), {
      channelId: params.channelId,
    });
    const msg = '🛡️ Bildiriminiz gizli kimlikle sunucu moderasyon ekibine iletildi.';
    postBotMessage(db, hub, { channelId: params.channelId, content: msg });
    logBotActivity(db, { serverId: params.serverId, actorId: params.authorId, eventType: 'COMMAND_EXECUTED', channelId: params.channelId, commandName: cmd, details: 'Şikâyet kaydedildi.' });
    return { handled: true, ok: true, reply: msg };
  }

  if (cmd === 'poll') {
    const segments = rest
      .split('|')
      .map((s) => s.trim())
      .filter(Boolean);
    if (segments.length < 3) {
      return replyFail(`Kullanım: \`${prefix}poll Soru | Seçenek 1 | Seçenek 2\``);
    }
    const [question, ...options] = segments;
    postBotMessage(db, hub, {
      channelId: params.channelId,
      content: '📊 **Topluluk Anketi**',
      poll: {
        question: question.slice(0, 160),
        options: options.slice(0, 6).map((o) => o.slice(0, 80)),
      },
    });
    logBotActivity(db, { serverId: params.serverId, actorId: params.authorId, eventType: 'COMMAND_EXECUTED', channelId: params.channelId, commandName: cmd, details: question.slice(0, 80) });
    return { handled: true, ok: true, reply: 'Anket oluşturuldu.' };
  }

  if (cmd === 'remind') {
    const minutes = Number(restParts[0]);
    const note = restParts.slice(1).join(' ').trim();
    if (!Number.isFinite(minutes) || minutes < 1 || minutes > 43200 || !note) {
      return replyFail(`Kullanım: \`${prefix}remind [dakika (1-43200)] [hatırlatma notu]\``);
    }
    const remindAt = new Date(Date.now() + Math.round(minutes) * 60_000)
      .toISOString()
      .replace('T', ' ')
      .slice(0, 19);
    db.prepare(
      `INSERT INTO message_reminders (id, user_id, channel_id, note, remind_at) VALUES (?, ?, ?, ?, ?)`
    ).run(crypto.randomUUID(), params.authorId, params.channelId, note.slice(0, 300), remindAt);
    const msg = `⏰ **${Math.round(minutes)} dakika** sonra size hatırlatılacak: "${note.slice(0, 120)}"`;
    postBotMessage(db, hub, { channelId: params.channelId, content: msg });
    logBotActivity(db, { serverId: params.serverId, actorId: params.authorId, eventType: 'COMMAND_EXECUTED', channelId: params.channelId, commandName: cmd, details: `${Math.round(minutes)} dk hatırlatma` });
    return { handled: true, ok: true, reply: msg };
  }

  if (cmd === 'clear') {
    const count = Math.min(Math.max(Number(restParts[0]) || 5, 1), 50);
    const toDelete = db
      .prepare(
        `SELECT id FROM messages WHERE channel_id = ? AND deleted_at IS NULL AND thread_id IS NULL ORDER BY created_at DESC LIMIT ?`
      )
      .all(params.channelId, count) as Array<{ id: string }>;

    const tx = db.transaction(() => {
      for (const row of toDelete) {
        db.prepare(`UPDATE messages SET deleted = 1, deleted_at = datetime('now'), deleted_by = ?, content = '' WHERE id = ?`).run(
          params.authorId,
          row.id
        );
        db.prepare(`DELETE FROM pinned_messages WHERE message_id = ?`).run(row.id);
      }
      addModerationLog(db, params.serverId, params.authorId, 'MESAJ_TEMİZLENDİ', null, `${toDelete.length} mesaj /clear ile silindi`, {
        channelId: params.channelId,
      });
    });
    tx();
    for (const row of toDelete) {
      hub.sendToRoom(`channel:${params.channelId}`, {
        type: 'message:deleted',
        payload: { channelId: params.channelId, messageId: row.id },
      });
    }
    const msg = `🧹 Son **${toDelete.length}** mesaj moderasyon kapsamında temizlendi.`;
    postBotMessage(db, hub, { channelId: params.channelId, content: msg });
    logBotActivity(db, { serverId: params.serverId, actorId: params.authorId, eventType: 'COMMAND_EXECUTED', channelId: params.channelId, commandName: cmd, details: `${toDelete.length} mesaj temizlendi.` });
    return { handled: true, ok: true, reply: msg };
  }

  if (cmd === 'timeout') {
    const target = resolveMemberTargetInServer(db, params.serverId, restParts[0]);
    if (!target) return replyFail(`Kullanım: \`${prefix}timeout @kullanici [dakika] [neden]\``);
    const modPerm = canModerateTarget(db, params.serverId, params.authorId, target.userId);
    if (!modPerm.allowed) {
      addModerationLog(db, params.serverId, params.authorId, 'ÜYE_SUSTURMA_REDDEDİLDİ', target.userId, modPerm.reason || '', {
        channelId: params.channelId,
        outcome: 'failure',
      });
      return replyFail(`⛔ ${modPerm.reason}`);
    }
    const minutes = Math.min(Math.max(Number(restParts[1]) || 10, 1), 10080);
    const reason = restParts.slice(2).join(' ').trim().slice(0, 200) || 'Moderatör zaman aşımı';
    const until = new Date(Date.now() + minutes * 60_000).toISOString();
    db.prepare(
      `UPDATE server_members SET muted_until = ?, muted_at = datetime('now'), mute_reason = ?, mute_scope = 'all'
       WHERE server_id = ? AND user_id = ?`
    ).run(until, reason, params.serverId, target.userId);
    addModerationLog(db, params.serverId, params.authorId, 'ÜYE_SUSTURULDU', target.userId, `${minutes} dk · ${reason}`, {
      channelId: params.channelId,
    });
    hub.sendToRoom(`server:${params.serverId}`, { type: 'member:updated', payload: { serverId: params.serverId } });
    const msg = `⏳ **${target.displayName}** üyesine **${minutes} dakika** süreyle iletişim kısıtlaması uygulandı. (${reason})`;
    postBotMessage(db, hub, { channelId: params.channelId, content: msg });
    notifyBotModLogChannel(db, hub, params.serverId, `🛡️ ${msg}`);
    logBotActivity(db, { serverId: params.serverId, actorId: params.authorId, eventType: 'COMMAND_EXECUTED', channelId: params.channelId, commandName: cmd, details: `${target.username} ${minutes} dk susturuldu.` });
    return { handled: true, ok: true, reply: msg };
  }

  if (cmd === 'untimeout') {
    const target = resolveMemberTargetInServer(db, params.serverId, restParts[0]);
    if (!target) return replyFail(`Kullanım: \`${prefix}untimeout @kullanici\``);
    const modPerm = canModerateTarget(db, params.serverId, params.authorId, target.userId);
    if (!modPerm.allowed) return replyFail(`⛔ ${modPerm.reason}`);
    db.prepare(
      `UPDATE server_members SET muted_until = NULL, muted_at = NULL, mute_reason = '', mute_scope = 'all'
       WHERE server_id = ? AND user_id = ?`
    ).run(params.serverId, target.userId);
    db.prepare(
      `UPDATE voice_sessions SET server_muted = 0 WHERE user_id = ? AND channel_id IN (SELECT id FROM channels WHERE server_id = ?)`
    ).run(target.userId, params.serverId);
    addModerationLog(db, params.serverId, params.authorId, 'SUSTURMA_KALDIRILDI', target.userId, '/untimeout ile kaldırıldı', {
      channelId: params.channelId,
    });
    hub.sendToRoom(`server:${params.serverId}`, { type: 'member:updated', payload: { serverId: params.serverId } });
    const msg = `🔊 **${target.displayName}** üyesinin süreli iletişim kısıtlaması kaldırıldı.`;
    postBotMessage(db, hub, { channelId: params.channelId, content: msg });
    logBotActivity(db, { serverId: params.serverId, actorId: params.authorId, eventType: 'COMMAND_EXECUTED', channelId: params.channelId, commandName: cmd, details: `${target.username} kısıtlaması kaldırıldı.` });
    return { handled: true, ok: true, reply: msg };
  }

  if (cmd === 'kick') {
    const target = resolveMemberTargetInServer(db, params.serverId, restParts[0]);
    if (!target) return replyFail(`Kullanım: \`${prefix}kick @kullanici [neden]\``);
    const modPerm = canModerateTarget(db, params.serverId, params.authorId, target.userId);
    if (!modPerm.allowed) {
      addModerationLog(db, params.serverId, params.authorId, 'ÜYE_ÇIKARMA_REDDEDİLDİ', target.userId, modPerm.reason || '', {
        channelId: params.channelId,
        outcome: 'failure',
      });
      return replyFail(`⛔ ${modPerm.reason}`);
    }
    const reason = restParts.slice(1).join(' ').trim().slice(0, 200) || 'Sunucu kuralları ihlali';
    db.prepare(`DELETE FROM member_roles WHERE server_id = ? AND user_id = ?`).run(params.serverId, target.userId);
    db.prepare(`DELETE FROM server_members WHERE server_id = ? AND user_id = ?`).run(params.serverId, target.userId);
    addModerationLog(db, params.serverId, params.authorId, 'ÜYE_ÇIKARILDI', target.userId, reason, {
      channelId: params.channelId,
    });
    hub.sendToRoom(`server:${params.serverId}`, { type: 'member:updated', payload: { serverId: params.serverId } });
    hub.sendToUser(target.userId, { type: 'server:kicked', payload: { serverId: params.serverId } });
    sendLeaveMessageIfEnabled(db, hub, params.serverId, target.userId);
    const msg = `👢 **${target.displayName}** sunucudan çıkarıldı. (${reason})`;
    postBotMessage(db, hub, { channelId: params.channelId, content: msg });
    notifyBotModLogChannel(db, hub, params.serverId, `🛡️ ${msg}`);
    logBotActivity(db, { serverId: params.serverId, actorId: params.authorId, eventType: 'COMMAND_EXECUTED', channelId: params.channelId, commandName: cmd, details: `${target.username} çıkarıldı.` });
    return { handled: true, ok: true, reply: msg };
  }

  if (cmd === 'ban') {
    const target = resolveMemberTargetInServer(db, params.serverId, restParts[0]);
    if (!target) return replyFail(`Kullanım: \`${prefix}ban @kullanici [neden]\``);
    const modPerm = canModerateTarget(db, params.serverId, params.authorId, target.userId);
    if (!modPerm.allowed) {
      addModerationLog(db, params.serverId, params.authorId, 'ÜYE_YASAKLAMA_REDDEDİLDİ', target.userId, modPerm.reason || '', {
        channelId: params.channelId,
        outcome: 'failure',
      });
      return replyFail(`⛔ ${modPerm.reason}`);
    }
    const reason = restParts.slice(1).join(' ').trim().slice(0, 200) || 'Moderatör kararı';
    const tx = db.transaction(() => {
      db.prepare(`INSERT OR REPLACE INTO server_bans (server_id, user_id, banned_by, reason) VALUES (?, ?, ?, ?)`).run(
        params.serverId,
        target.userId,
        params.authorId,
        reason
      );
      db.prepare(`DELETE FROM member_roles WHERE server_id = ? AND user_id = ?`).run(params.serverId, target.userId);
      db.prepare(`DELETE FROM server_members WHERE server_id = ? AND user_id = ?`).run(params.serverId, target.userId);
      addModerationLog(db, params.serverId, params.authorId, 'ÜYE_YASAKLANDI', target.userId, reason, {
        channelId: params.channelId,
      });
    });
    tx();
    hub.sendToRoom(`server:${params.serverId}`, { type: 'member:updated', payload: { serverId: params.serverId } });
    hub.sendToUser(target.userId, { type: 'server:kicked', payload: { serverId: params.serverId } });
    const msg = `🔨 **${target.displayName}** yalnızca **${serverName}** sunucusundan yasaklandı. (${reason})`;
    postBotMessage(db, hub, { channelId: params.channelId, content: msg });
    notifyBotModLogChannel(db, hub, params.serverId, `🛡️ ${msg}`);
    logBotActivity(db, { serverId: params.serverId, actorId: params.authorId, eventType: 'COMMAND_EXECUTED', channelId: params.channelId, commandName: cmd, details: `${target.username} yasaklandı.` });
    return { handled: true, ok: true, reply: msg };
  }

  if (cmd === 'unban') {
    const query = (restParts[0] || '').replace(/^@/, '').trim();
    if (!query) return replyFail(`Kullanım: \`${prefix}unban [kullanici_adi_veya_id]\``);
    const bannedRow = db
      .prepare(
        `SELECT sb.user_id, p.username, p.display_name
         FROM server_bans sb
         JOIN profiles p ON p.user_id = sb.user_id
         WHERE sb.server_id = ? AND (lower(p.username) = lower(?) OR sb.user_id = ?)
         LIMIT 1`
      )
      .get(params.serverId, query, query) as { user_id: string; username: string; display_name: string } | undefined;

    if (!bannedRow) {
      return replyFail(`"${query}" için bu sunucuda aktif bir yasak kaydı bulunamadı.`);
    }
    db.prepare(`DELETE FROM server_bans WHERE server_id = ? AND user_id = ?`).run(params.serverId, bannedRow.user_id);
    addModerationLog(db, params.serverId, params.authorId, 'YASAK_KALDIRILDI', bannedRow.user_id, `/unban (${bannedRow.username})`, {
      channelId: params.channelId,
    });
    const msg = `✅ **${bannedRow.display_name}** (\`@${bannedRow.username}\`) üyesinin bu sunucudaki yasağı kaldırıldı.`;
    postBotMessage(db, hub, { channelId: params.channelId, content: msg });
    notifyBotModLogChannel(db, hub, params.serverId, `🛡️ ${msg}`);
    logBotActivity(db, { serverId: params.serverId, actorId: params.authorId, eventType: 'COMMAND_EXECUTED', channelId: params.channelId, commandName: cmd, details: `${bannedRow.username} yasağı kaldırıldı.` });
    return { handled: true, ok: true, reply: msg };
  }

  if (cmd === 'warn') {
    const target = resolveMemberTargetInServer(db, params.serverId, restParts[0]);
    const reason = restParts.slice(1).join(' ').trim().slice(0, 240);
    if (!target || reason.length < 2) {
      return replyFail(`Kullanım: \`${prefix}warn @kullanici [en az 2 karakter uyarı nedeni]\``);
    }
    const modPerm = canModerateTarget(db, params.serverId, params.authorId, target.userId);
    if (!modPerm.allowed) return replyFail(`⛔ ${modPerm.reason}`);

    db.prepare(
      `INSERT INTO member_warnings (id, server_id, user_id, moderator_id, reason) VALUES (?, ?, ?, ?, ?)`
    ).run(crypto.randomUUID(), params.serverId, target.userId, params.authorId, reason);
    const activeCount = (
      db
        .prepare(`SELECT COUNT(*) as cnt FROM member_warnings WHERE server_id = ? AND user_id = ? AND revoked_at IS NULL`)
        .get(params.serverId, target.userId) as { cnt: number }
    ).cnt;
    addModerationLog(db, params.serverId, params.authorId, 'ÜYE_UYARILDI', target.userId, `${reason} (Toplam: ${activeCount})`, {
      channelId: params.channelId,
    });

    let escalationText = '';
    if (activeCount >= config.warnThreshold && config.warnAction !== 'none') {
      if (config.warnAction === 'timeout' && config.botPermissions.includes('MUTE_MEMBERS')) {
        const until = new Date(Date.now() + 15 * 60_000).toISOString();
        db.prepare(
          `UPDATE server_members SET muted_until = ?, muted_at = datetime('now'), mute_reason = 'Uyarı eşiği aşıldı', mute_scope = 'all'
           WHERE server_id = ? AND user_id = ?`
        ).run(until, params.serverId, target.userId);
        escalationText = ' · Uyarı eşiği aşıldığı için otomatik **15 dk susturma** uygulandı.';
      } else if (config.warnAction === 'kick' && config.botPermissions.includes('KICK_MEMBERS')) {
        db.prepare(`DELETE FROM member_roles WHERE server_id = ? AND user_id = ?`).run(params.serverId, target.userId);
        db.prepare(`DELETE FROM server_members WHERE server_id = ? AND user_id = ?`).run(params.serverId, target.userId);
        hub.sendToUser(target.userId, { type: 'server:kicked', payload: { serverId: params.serverId } });
        escalationText = ' · Uyarı eşiği aşıldığı için üye **sunucudan çıkarıldı**.';
      } else if (config.warnAction === 'ban' && config.botPermissions.includes('BAN_MEMBERS')) {
        db.prepare(`INSERT OR REPLACE INTO server_bans (server_id, user_id, banned_by, reason) VALUES (?, ?, ?, 'Uyarı eşiği aşıldı')`).run(
          params.serverId,
          target.userId,
          params.authorId
        );
        db.prepare(`DELETE FROM member_roles WHERE server_id = ? AND user_id = ?`).run(params.serverId, target.userId);
        db.prepare(`DELETE FROM server_members WHERE server_id = ? AND user_id = ?`).run(params.serverId, target.userId);
        hub.sendToUser(target.userId, { type: 'server:kicked', payload: { serverId: params.serverId } });
        escalationText = ' · Uyarı eşiği aşıldığı için üye **bu sunucudan yasaklandı**.';
      }
      hub.sendToRoom(`server:${params.serverId}`, { type: 'member:updated', payload: { serverId: params.serverId } });
    }

    const msg = `⚠️ **${target.displayName}** uyarıldı (${activeCount}/${config.warnThreshold}). Neden: ${reason}${escalationText}`;
    postBotMessage(db, hub, { channelId: params.channelId, content: msg });
    notifyBotModLogChannel(db, hub, params.serverId, `🛡️ ${msg}`);
    logBotActivity(db, { serverId: params.serverId, actorId: params.authorId, eventType: 'COMMAND_EXECUTED', channelId: params.channelId, commandName: cmd, details: `${target.username} uyarıldı.` });
    return { handled: true, ok: true, reply: msg };
  }

  if (cmd === 'warnings') {
    const targetToken = restParts[0] || params.authorId;
    const target = resolveMemberTargetInServer(db, params.serverId, targetToken);
    if (!target) return replyFail(`Kullanım: \`${prefix}warnings @kullanici\``);
    const rows = db
      .prepare(
        `SELECT mw.reason, mw.created_at, p.display_name as mod_name
         FROM member_warnings mw
         JOIN profiles p ON p.user_id = mw.moderator_id
         WHERE mw.server_id = ? AND mw.user_id = ? AND mw.revoked_at IS NULL
         ORDER BY mw.created_at DESC
         LIMIT 15`
      )
      .all(params.serverId, target.userId) as Array<{ reason: string; created_at: string; mod_name: string }>;

    const msg =
      rows.length === 0
        ? `✅ **${target.displayName}** için aktif moderasyon uyarısı bulunmuyor.`
        : [
            `📋 **${target.displayName} · Aktif Uyarılar (${rows.length})**`,
            ...rows.map((r, i) => `${i + 1}. ${r.reason} — *${r.mod_name}* (${r.created_at.slice(0, 10)})`),
          ].join('\n');
    postBotMessage(db, hub, { channelId: params.channelId, content: msg });
    logBotActivity(db, { serverId: params.serverId, actorId: params.authorId, eventType: 'COMMAND_EXECUTED', channelId: params.channelId, commandName: cmd, details: `${target.username} uyarıları görüntülendi.` });
    return { handled: true, ok: true, reply: msg };
  }

  if (cmd === 'slowmode') {
    const sec = Number(restParts[0]);
    if (!Number.isFinite(sec) || sec < 0 || sec > 120) {
      return replyFail(`Kullanım: \`${prefix}slowmode [0-120 saniye]\``);
    }
    const cleanSec = Math.floor(sec);
    db.prepare(`UPDATE channels SET slowmode_seconds = ? WHERE id = ?`).run(cleanSec, params.channelId);
    addModerationLog(db, params.serverId, params.authorId, 'KANAL_YAVAŞ_MOD', null, `${cleanSec} saniye`, {
      channelId: params.channelId,
    });
    hub.sendToRoom(`server:${params.serverId}`, { type: 'channel:updated', payload: { serverId: params.serverId, channelId: params.channelId } });
    const msg =
      cleanSec === 0
        ? '🐇 Bu kanaldaki yavaş mod kapatıldı.'
        : `🐢 Bu kanalda yavaş mod **${cleanSec} saniye** olarak ayarlandı.`;
    postBotMessage(db, hub, { channelId: params.channelId, content: msg });
    logBotActivity(db, { serverId: params.serverId, actorId: params.authorId, eventType: 'COMMAND_EXECUTED', channelId: params.channelId, commandName: cmd, details: `Slowmode ${cleanSec}s` });
    return { handled: true, ok: true, reply: msg };
  }

  if (cmd === 'lock') {
    db.prepare(`UPDATE channels SET is_locked = 1 WHERE id = ?`).run(params.channelId);
    const reason = rest ? ` (${rest.slice(0, 120)})` : '';
    addModerationLog(db, params.serverId, params.authorId, 'KANAL_KİLİTLENDİ', null, `Kanal kilitlendi${reason}`, {
      channelId: params.channelId,
    });
    hub.sendToRoom(`server:${params.serverId}`, { type: 'channel:updated', payload: { serverId: params.serverId, channelId: params.channelId } });
    const msg = `🔒 Bu kanal moderasyon tarafından mesaj gönderimine kapatıldı${reason}.`;
    postBotMessage(db, hub, { channelId: params.channelId, content: msg });
    notifyBotModLogChannel(db, hub, params.serverId, `🛡️ <#${params.channelId}> kanalı kilitlendi${reason}.`);
    logBotActivity(db, { serverId: params.serverId, actorId: params.authorId, eventType: 'COMMAND_EXECUTED', channelId: params.channelId, commandName: cmd, details: `Kanal kilitlendi${reason}` });
    return { handled: true, ok: true, reply: msg };
  }

  if (cmd === 'unlock') {
    db.prepare(`UPDATE channels SET is_locked = 0 WHERE id = ?`).run(params.channelId);
    addModerationLog(db, params.serverId, params.authorId, 'KANAL_KİLİDİ_AÇILDI', null, 'Kanal kilidi kaldırıldı', {
      channelId: params.channelId,
    });
    hub.sendToRoom(`server:${params.serverId}`, { type: 'channel:updated', payload: { serverId: params.serverId, channelId: params.channelId } });
    const msg = '🔓 Kanal kilidi kaldırıldı. Üyeler yeniden mesaj gönderebilir.';
    postBotMessage(db, hub, { channelId: params.channelId, content: msg });
    logBotActivity(db, { serverId: params.serverId, actorId: params.authorId, eventType: 'COMMAND_EXECUTED', channelId: params.channelId, commandName: cmd, details: 'Kanal kilidi açıldı.' });
    return { handled: true, ok: true, reply: msg };
  }

  if (cmd === 'music' || cmd === 'queue') {
    const activeVoice = db
      .prepare(
        `SELECT vs.channel_id, c.name
         FROM voice_sessions vs
         JOIN channels c ON c.id = vs.channel_id
         WHERE vs.user_id = ? AND c.server_id = ?
         LIMIT 1`
      )
      .get(params.authorId, params.serverId) as { channel_id: string; name: string } | undefined;
    const targetVoice =
      activeVoice ||
      (db
        .prepare(`SELECT id as channel_id, name FROM channels WHERE server_id = ? AND type = 'voice' ORDER BY position ASC LIMIT 1`)
        .get(params.serverId) as { channel_id: string; name: string } | undefined);

    if (!targetVoice) {
      return replyFail('Bu sunucuda ses kanalı bulunamadı.');
    }
    const tracks = getMusicTracksForRoom(db, targetVoice.channel_id).filter((t) => t.status !== 'played');
    const msg =
      tracks.length === 0
        ? `🎵 **${targetVoice.name}** odasında müzik kuyruğu boş. YouTube, Spotify veya doğrudan ses dosyası URL’si ile \`${prefix}play <url>\` kullanabilirsiniz.`
        : [
            `🎵 **${targetVoice.name} · Ortak Müzik Kuyruğu (${tracks.length})**`,
            ...tracks.slice(0, 10).map((t, i) => `${i === 0 ? '▶️' : `${i + 1}.`} **${t.title}** (${t.provider === 'youtube' ? 'YouTube' : t.provider === 'spotify' ? 'Spotify' : 'Ses'}) — *${t.requestedByName}*`),
          ].join('\n');
    postBotMessage(db, hub, { channelId: params.channelId, content: msg });
    logBotActivity(db, { serverId: params.serverId, actorId: params.authorId, eventType: 'COMMAND_EXECUTED', channelId: params.channelId, commandName: cmd, details: `${tracks.length} parça listelendi.` });
    return { handled: true, ok: true, reply: msg };
  }

  if (cmd === 'play') {
    if (!rest) {
      return replyFail(`Kullanım: \`${prefix}play https://www.youtube.com/watch?v=...\` veya \`${prefix}play https://open.spotify.com/track/...\``);
    }
    const activeVoice = db
      .prepare(
        `SELECT vs.channel_id, c.name
         FROM voice_sessions vs
         JOIN channels c ON c.id = vs.channel_id
         WHERE vs.user_id = ? AND c.server_id = ?
         LIMIT 1`
      )
      .get(params.authorId, params.serverId) as { channel_id: string; name: string } | undefined;

    if (!activeVoice) {
      return replyFail('Müzik kuyruğuna parça eklemek için önce bu sunucudaki bir ses kanalına katılmalısınız.');
    }
    const candidateUrl = restParts[0] || '';
    const parsedSource = parseMusicSource(candidateUrl);
    if (!parsedSource.ok) {
      return replyFail(`⚠️ ${parsedSource.error}`);
    }
    if (!canViewChannel(db, activeVoice.channel_id, params.authorId)) {
      return replyFail('Bu ses kanalına erişim izniniz yok.');
    }

    const customTitle = restParts.slice(1).join(' ').trim();
    const meta = await enrichMusicMetadata(parsedSource, customTitle);
    const currentState = getMusicStateForRoom(db, activeVoice.channel_id);
    const activePlaying = db
      .prepare(
        `SELECT id FROM voice_music_queue
         WHERE room_id = ? AND COALESCE(request_status, 'approved') = 'approved' AND status = 'playing'
         LIMIT 1`
      )
      .get(activeVoice.channel_id) as { id: string } | undefined;

    const trackId = crypto.randomUUID();
    const status = !activePlaying ? 'playing' : 'queued';
    db.prepare(
      `INSERT INTO voice_music_queue (id, room_id, server_id, requested_by, title, artist, cover_url, source_url, provider, media_kind, external_id, status, request_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'approved')`
    ).run(
      trackId,
      activeVoice.channel_id,
      params.serverId,
      params.authorId,
      meta.title,
      meta.artist,
      meta.coverUrl,
      parsedSource.canonicalUrl,
      parsedSource.provider,
      parsedSource.mediaKind,
      parsedSource.externalId,
      status
    );

    if (status === 'playing') {
      const nowIso = new Date().toISOString();
      db.prepare(
        `INSERT INTO voice_music_state (room_id, current_track_id, is_playing, position_sec, updated_at, repeat_mode, shuffle, require_approval, history_json)
         VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(room_id) DO UPDATE SET
           current_track_id = excluded.current_track_id,
           is_playing = excluded.is_playing,
           position_sec = excluded.position_sec,
           updated_at = excluded.updated_at`
      ).run(
        activeVoice.channel_id,
        trackId,
        parsedSource.startSec,
        nowIso,
        currentState.repeatMode,
        currentState.shuffle ? 1 : 0,
        currentState.requireApproval ? 1 : 0,
        JSON.stringify(currentState.historyIds.slice(-30))
      );
    }

    const tracks = getMusicTracksForRoom(db, activeVoice.channel_id);
    const state = getMusicStateForRoom(db, activeVoice.channel_id);
    hub.sendToRoom(`voice:${activeVoice.channel_id}`, {
      type: 'voice:music_updated',
      payload: { roomId: activeVoice.channel_id, tracks, state },
    });
    hub.sendToRoom(`voice:${activeVoice.channel_id}`, {
      type: 'voice:music_state',
      payload: { roomId: activeVoice.channel_id, state },
    });
    const providerBadge = parsedSource.provider === 'youtube' ? 'YouTube' : parsedSource.provider === 'spotify' ? 'Spotify' : 'Ses';
    const activeCount = tracks.filter((t) => t.status !== 'played').length;
    const msg = `🎶 **${meta.title}** (${providerBadge}) · **${activeVoice.name}** odası müzik kuyruğuna eklendi (${status === 'playing' ? 'Şimdi çalıyor' : `Sıra #${activeCount}`}).`;
    postBotMessage(db, hub, { channelId: params.channelId, content: msg });
    logBotActivity(db, { serverId: params.serverId, actorId: params.authorId, eventType: 'COMMAND_EXECUTED', channelId: params.channelId, commandName: cmd, details: `${meta.title} kuyruğa eklendi.` });
    return { handled: true, ok: true, reply: msg };
  }

  if (cmd === 'ozet') {
    if (!config.aiEnabled) {
      return replyFail('Bu sunucuda AI özetleme özelliği Bot Yönetim Panelinden kapatılmış.');
    }
    const limit = Number(rest) || 25;
    const result = await generateChannelSummary(db, params.channelId, limit);
    if (result.ok === false) {
      return replyFail(result.reason);
    }
    const msg = `**Kanal Özeti**\n${result.summary}`;
    postBotMessage(db, hub, { channelId: params.channelId, content: msg });
    logBotActivity(db, { serverId: params.serverId, actorId: params.authorId, eventType: 'COMMAND_EXECUTED', channelId: params.channelId, commandName: cmd, details: 'Kanal özeti oluşturuldu.' });
    return { handled: true, ok: true, reply: msg };
  }

  if (cmd === 'ai') {
    if (!config.aiEnabled) {
      return replyFail('Bu sunucuda yapay zekâ bot yanıtları kapalı.');
    }
    if (!rest) {
      return replyFail(`Kullanım: \`${prefix}ai <sorunuz>\``);
    }
    const reply = await generateOrbitAssistantReply(rest, serverName);
    postBotMessage(db, hub, { channelId: params.channelId, content: reply });
    logBotActivity(db, { serverId: params.serverId, actorId: params.authorId, eventType: 'COMMAND_EXECUTED', channelId: params.channelId, commandName: cmd, details: 'AI sorusu yanıtlandı.' });
    return { handled: true, ok: true, reply };
  }

  return { handled: false, ok: false };
}
