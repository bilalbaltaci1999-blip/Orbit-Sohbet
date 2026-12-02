import crypto from 'node:crypto';
import type Database from 'better-sqlite3';
import type {
  Attachment,
  ChatMessage,
  DirectConversation,
  MessageReadReceipt,
  NotificationItem,
  ReactionSummary,
} from '../shared/types.ts';
import { getProfileByUserId, parseUtcMs, type OnlineChecker } from './auth.ts';
import { addModerationLog, clearExpiredMemberMute } from './permissions.ts';
import type { OrbitRealtimeHub } from './ws.ts';

function getMessageReadReceipts(
  db: Database.Database,
  targetType: 'channel' | 'dm',
  messageId: string,
  authorId: string
): { readBy: MessageReadReceipt[]; readCount: number } {
  const rows = db
    .prepare(
      `SELECT mrr.user_id, mrr.read_at, p.display_name, p.avatar_url
       FROM message_read_receipts mrr
       JOIN profiles p ON p.user_id = mrr.user_id
       WHERE mrr.target_type = ? AND mrr.message_id = ? AND mrr.user_id != ?
       ORDER BY mrr.read_at DESC`
    )
    .all(targetType, messageId, authorId) as Array<{
    user_id: string;
    read_at: string;
    display_name: string;
    avatar_url: string | null;
  }>;

  return {
    readBy: rows.slice(0, 15).map((r) => ({
      userId: r.user_id,
      displayName: r.display_name,
      avatarUrl: r.avatar_url,
      readAt: r.read_at,
    })),
    readCount: rows.length,
  };
}

export function createNotification(
  db: Database.Database,
  hub: OrbitRealtimeHub,
  params: {
    userId: string;
    type: NotificationItem['type'];
    title: string;
    body: string;
    actorId?: string | null;
    link?: string | null;
  }
): void {
  const settings = db
    .prepare(`SELECT in_app_notifications, dnd_mode FROM user_settings WHERE user_id = ?`)
    .get(params.userId) as { in_app_notifications: number; dnd_mode: number } | undefined;

  if (settings && (settings.in_app_notifications === 0 || settings.dnd_mode === 1)) {
    return;
  }

  const id = crypto.randomUUID();
  db.prepare(
    `INSERT INTO notifications (id, user_id, type, title, body, actor_id, link)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(id, params.userId, params.type, params.title, params.body, params.actorId || null, params.link || null);

  const row = db.prepare(`SELECT * FROM notifications WHERE id = ?`).get(id) as {
    id: string;
    type: NotificationItem['type'];
    title: string;
    body: string;
    actor_id: string | null;
    link: string | null;
    is_read: number;
    created_at: string;
  };

  hub.sendToUser(params.userId, {
    type: 'notification:new',
    payload: {
      id: row.id,
      type: row.type,
      title: row.title,
      body: row.body,
      actorId: row.actor_id,
      link: row.link,
      isRead: row.is_read === 1,
      createdAt: row.created_at,
    },
  });
}

export function hydrateChannelMessage(
  db: Database.Database,
  messageId: string,
  viewerUserId: string,
  isUserOnline: OnlineChecker
): ChatMessage | null {
  const row = db
    .prepare(
      `SELECT m.*,
              CASE WHEN p.message_id IS NOT NULL THEN 1 ELSE 0 END as is_pinned
       FROM messages m
       LEFT JOIN pinned_messages p ON p.message_id = m.id
       WHERE m.id = ?`
    )
    .get(messageId) as
    | {
        id: string;
        channel_id: string;
        thread_id?: string | null;
        author_id: string;
        content: string;
        reply_to_id: string | null;
        forwarded_from_json?: string | null;
        client_nonce: string | null;
        is_announcement: number;
        is_pinned: number;
        webhook_name?: string | null;
        edited_at: string | null;
        deleted_at: string | null;
        created_at: string;
      }
    | undefined;

  if (!row) return null;

  const author = getProfileByUserId(db, row.author_id, isUserOnline);
  if (!author) return null;

  let replyTo: ChatMessage['replyTo'] = null;
  if (row.reply_to_id) {
    const replyRow = db
      .prepare(
        `SELECT m.id, m.author_id, m.content, m.deleted_at, p.display_name
         FROM messages m
         JOIN profiles p ON p.user_id = m.author_id
         WHERE m.id = ?`
      )
      .get(row.reply_to_id) as
      | { id: string; author_id: string; content: string; deleted_at: string | null; display_name: string }
      | undefined;
    if (replyRow) {
      replyTo = {
        id: replyRow.id,
        authorId: replyRow.author_id,
        authorName: replyRow.display_name,
        content: replyRow.deleted_at ? 'Silinmiş mesaj' : replyRow.content.slice(0, 140),
      };
    }
  }

  const attachmentsRows = db
    .prepare(`SELECT * FROM message_attachments WHERE message_id = ?`)
    .all(row.id) as Array<{
    id: string;
    message_id: string | null;
    dm_id: string | null;
    uploader_id: string;
    file_name: string;
    mime_type: string;
    size_bytes: number;
    created_at: string;
  }>;

  const attachments: Attachment[] = attachmentsRows.map((a) => ({
    id: a.id,
    messageId: a.message_id,
    dmId: a.dm_id,
    uploaderId: a.uploader_id,
    fileName: a.file_name,
    mimeType: a.mime_type,
    sizeBytes: a.size_bytes,
    url: `/api/files/${a.id}`,
    createdAt: a.created_at,
  }));

  const reactionRows = db
    .prepare(`SELECT emoji, user_id FROM message_reactions WHERE message_id = ?`)
    .all(row.id) as { emoji: string; user_id: string }[];

  const reactionMap = new Map<string, string[]>();
  for (const r of reactionRows) {
    const list = reactionMap.get(r.emoji) || [];
    list.push(r.user_id);
    reactionMap.set(r.emoji, list);
  }
  const reactions: ReactionSummary[] = Array.from(reactionMap.entries()).map(([emoji, userIds]) => ({
    emoji,
    count: userIds.length,
    reactedByMe: userIds.includes(viewerUserId),
    userIds,
  }));

  let poll: ChatMessage['poll'] = null;
  if (!row.deleted_at) {
    const pollRow = db
      .prepare(`SELECT id, question, allow_multiple FROM message_polls WHERE message_id = ?`)
      .get(row.id) as { id: string; question: string; allow_multiple: number } | undefined;
    if (pollRow) {
      const optRows = db
        .prepare(`SELECT id, label FROM message_poll_options WHERE poll_id = ? ORDER BY position ASC`)
        .all(pollRow.id) as Array<{ id: string; label: string }>;
      const voteRows = db
        .prepare(`SELECT option_id, user_id FROM message_poll_votes WHERE poll_id = ?`)
        .all(pollRow.id) as Array<{ option_id: string; user_id: string }>;
      const voterSet = new Set<string>();
      const optCounts = new Map<string, { votes: number; votedByMe: boolean }>();
      for (const v of voteRows) {
        voterSet.add(v.user_id);
        const cur = optCounts.get(v.option_id) || { votes: 0, votedByMe: false };
        cur.votes += 1;
        if (v.user_id === viewerUserId) cur.votedByMe = true;
        optCounts.set(v.option_id, cur);
      }
      poll = {
        id: pollRow.id,
        question: pollRow.question,
        allowMultiple: pollRow.allow_multiple === 1,
        totalVotes: voterSet.size,
        options: optRows.map((o) => {
          const st = optCounts.get(o.id) || { votes: 0, votedByMe: false };
          return {
            id: o.id,
            label: o.label,
            votes: st.votes,
            votedByMe: st.votedByMe,
          };
        }),
      };
    }
  }

  let forwardedFrom: ChatMessage['forwardedFrom'] = null;
  if (!row.deleted_at && row.forwarded_from_json) {
    try {
      forwardedFrom = JSON.parse(row.forwarded_from_json);
    } catch {
      forwardedFrom = null;
    }
  }

  let threadSummary: ChatMessage['threadSummary'] = null;
  if (!row.deleted_at && !row.thread_id) {
    const th = db
      .prepare(
        `SELECT mt.id, mt.title, mt.is_locked,
                (SELECT COUNT(*) FROM messages WHERE thread_id = mt.id AND deleted_at IS NULL) as reply_count
         FROM message_threads mt
         WHERE mt.parent_message_id = ?`
      )
      .get(row.id) as { id: string; title: string; is_locked: number; reply_count: number } | undefined;
    if (th) {
      threadSummary = {
        id: th.id,
        title: th.title,
        replyCount: th.reply_count,
        isLocked: th.is_locked === 1,
      };
    }
  }

  const receiptInfo = row.deleted_at
    ? { readBy: [] as MessageReadReceipt[], readCount: 0 }
    : getMessageReadReceipts(db, 'channel', row.id, row.author_id);

  return {
    id: row.id,
    channelId: row.channel_id,
    threadId: row.thread_id ?? null,
    authorId: row.author_id,
    author,
    content: row.deleted_at ? '' : row.content,
    replyToId: row.reply_to_id,
    replyTo,
    forwardedFrom,
    threadSummary,
    clientNonce: row.client_nonce,
    isAnnouncement: row.is_announcement === 1,
    isPinned: row.is_pinned === 1,
    webhookName: row.webhook_name ?? null,
    editedAt: row.edited_at,
    deletedAt: row.deleted_at,
    createdAt: row.created_at,
    attachments: row.deleted_at ? [] : attachments,
    reactions,
    poll,
    readBy: receiptInfo.readBy,
    readCount: receiptInfo.readCount,
    status: 'sent',
  };
}

export function hydrateDirectMessage(
  db: Database.Database,
  dmId: string,
  viewerUserId: string,
  isUserOnline: OnlineChecker
): ChatMessage | null {
  const row = db
    .prepare(`SELECT * FROM direct_messages WHERE id = ?`)
    .get(dmId) as
    | {
        id: string;
        conversation_id: string;
        author_id: string;
        content: string;
        reply_to_id: string | null;
        forwarded_from_json?: string | null;
        client_nonce: string | null;
        pinned: number;
        edited_at: string | null;
        deleted_at: string | null;
        created_at: string;
      }
    | undefined;

  if (!row) return null;
  const author = getProfileByUserId(db, row.author_id, isUserOnline);
  if (!author) return null;

  let replyTo: ChatMessage['replyTo'] = null;
  if (row.reply_to_id) {
    const replyRow = db
      .prepare(
        `SELECT m.id, m.author_id, m.content, m.deleted_at, p.display_name
         FROM direct_messages m
         JOIN profiles p ON p.user_id = m.author_id
         WHERE m.id = ?`
      )
      .get(row.reply_to_id) as
      | { id: string; author_id: string; content: string; deleted_at: string | null; display_name: string }
      | undefined;
    if (replyRow) {
      replyTo = {
        id: replyRow.id,
        authorId: replyRow.author_id,
        authorName: replyRow.display_name,
        content: replyRow.deleted_at ? 'Silinmiş mesaj' : replyRow.content.slice(0, 140),
      };
    }
  }

  const attachmentsRows = db
    .prepare(`SELECT * FROM message_attachments WHERE dm_id = ?`)
    .all(row.id) as Array<{
    id: string;
    message_id: string | null;
    dm_id: string | null;
    uploader_id: string;
    file_name: string;
    mime_type: string;
    size_bytes: number;
    created_at: string;
  }>;

  const attachments: Attachment[] = attachmentsRows.map((a) => ({
    id: a.id,
    messageId: a.message_id,
    dmId: a.dm_id,
    uploaderId: a.uploader_id,
    fileName: a.file_name,
    mimeType: a.mime_type,
    sizeBytes: a.size_bytes,
    url: `/api/files/${a.id}`,
    createdAt: a.created_at,
  }));

  const reactionRows = db
    .prepare(`SELECT emoji, user_id FROM direct_message_reactions WHERE dm_id = ?`)
    .all(row.id) as { emoji: string; user_id: string }[];

  const reactionMap = new Map<string, string[]>();
  for (const r of reactionRows) {
    const list = reactionMap.get(r.emoji) || [];
    list.push(r.user_id);
    reactionMap.set(r.emoji, list);
  }
  const reactions: ReactionSummary[] = Array.from(reactionMap.entries()).map(([emoji, userIds]) => ({
    emoji,
    count: userIds.length,
    reactedByMe: userIds.includes(viewerUserId),
    userIds,
  }));

  let forwardedFrom: ChatMessage['forwardedFrom'] = null;
  if (!row.deleted_at && row.forwarded_from_json) {
    try {
      forwardedFrom = JSON.parse(row.forwarded_from_json);
    } catch {
      forwardedFrom = null;
    }
  }

  const receiptInfo = row.deleted_at
    ? { readBy: [] as MessageReadReceipt[], readCount: 0 }
    : getMessageReadReceipts(db, 'dm', row.id, row.author_id);

  return {
    id: row.id,
    conversationId: row.conversation_id,
    authorId: row.author_id,
    author,
    content: row.deleted_at ? '' : row.content,
    replyToId: row.reply_to_id,
    replyTo,
    forwardedFrom,
    clientNonce: row.client_nonce,
    isPinned: row.pinned === 1,
    editedAt: row.edited_at,
    deletedAt: row.deleted_at,
    createdAt: row.created_at,
    attachments: row.deleted_at ? [] : attachments,
    reactions,
    readBy: receiptInfo.readBy,
    readCount: receiptInfo.readCount,
    status: 'sent',
  };
}

export function hydrateDirectConversation(
  db: Database.Database,
  conversationId: string,
  viewerUserId: string,
  isUserOnline: OnlineChecker
): DirectConversation | null {
  const conv = db
    .prepare(
      `SELECT dc.*, dcm.archived
       FROM direct_conversations dc
       JOIN direct_conversation_members dcm ON dcm.conversation_id = dc.id
       WHERE dc.id = ? AND dcm.user_id = ?`
    )
    .get(conversationId, viewerUserId) as
    | {
        id: string;
        is_group: number;
        name: string | null;
        avatar_url: string | null;
        owner_id: string | null;
        archived: number;
        updated_at: string;
      }
    | undefined;

  if (!conv) return null;

  const memberRows = db
    .prepare(`SELECT user_id FROM direct_conversation_members WHERE conversation_id = ?`)
    .all(conversationId) as { user_id: string }[];

  const members = memberRows
    .map((m) => getProfileByUserId(db, m.user_id, isUserOnline))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  const lastMsg = db
    .prepare(
      `SELECT dm.content, dm.created_at, dm.deleted_at, p.display_name
       FROM direct_messages dm
       JOIN profiles p ON p.user_id = dm.author_id
       WHERE dm.conversation_id = ?
       ORDER BY dm.created_at DESC
       LIMIT 1`
    )
    .get(conversationId) as
    | { content: string; created_at: string; deleted_at: string | null; display_name: string }
    | undefined;

  const receipt = db
    .prepare(`SELECT last_read_at FROM read_receipts WHERE user_id = ? AND target_type = 'dm' AND target_id = ?`)
    .get(viewerUserId, conversationId) as { last_read_at: string } | undefined;

  const unreadRow = db
    .prepare(
      `SELECT COUNT(*) as cnt FROM direct_messages
       WHERE conversation_id = ? AND author_id != ? AND deleted_at IS NULL AND created_at > ?`
    )
    .get(conversationId, viewerUserId, receipt?.last_read_at || '1970-01-01') as { cnt: number };

  return {
    id: conv.id,
    isGroup: conv.is_group === 1,
    name: conv.name,
    avatarUrl: conv.avatar_url,
    ownerId: conv.owner_id,
    archived: conv.archived === 1,
    unreadCount: unreadRow.cnt,
    updatedAt: conv.updated_at,
    lastMessage: lastMsg
      ? {
          content: lastMsg.deleted_at ? 'Mesaj silindi' : lastMsg.content || 'Ek dosya',
          authorName: lastMsg.display_name,
          createdAt: lastMsg.created_at,
        }
      : null,
    members,
  };
}

function parseJsonArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map((x) => String(x)) : [];
  } catch {
    return [];
  }
}

export function expireAllDueServerTimeouts(db: Database.Database, hub: OrbitRealtimeHub): void {
  const rows = db
    .prepare(`SELECT server_id, user_id, muted_until FROM server_members WHERE muted_until IS NOT NULL`)
    .all() as Array<{ server_id: string; user_id: string; muted_until: string }>;

  const touchedServers = new Set<string>();
  for (const row of rows) {
    if (parseUtcMs(row.muted_until) <= Date.now()) {
      if (clearExpiredMemberMute(db, row.server_id, row.user_id)) {
        touchedServers.add(row.server_id);
      }
    }
  }

  for (const serverId of touchedServers) {
    hub.sendToRoom(`server:${serverId}`, { type: 'member:updated', payload: { serverId } });
    const voiceChs = db
      .prepare(`SELECT id FROM channels WHERE server_id = ? AND type = 'voice'`)
      .all(serverId) as Array<{ id: string }>;
    for (const ch of voiceChs) {
      hub.broadcastVoiceParticipants(ch.id);
    }
  }
}

// Anti-spam, channel slowmode, server AutoMod and Orbit Bot filter checks
export function checkMessageModeration(
  db: Database.Database,
  params: {
    serverId: string;
    channelId: string;
    userId: string;
    content: string;
    isPrivileged: boolean;
  }
): { allowed: boolean; reason?: string } {
  const server = db
    .prepare(
      `SELECT moderation_level, blocked_words, block_links, slowmode_seconds, raid_protection
       FROM servers WHERE id = ?`
    )
    .get(params.serverId) as
    | {
        moderation_level: 'low' | 'medium' | 'high';
        blocked_words: string;
        block_links: number;
        slowmode_seconds: number;
        raid_protection?: number;
      }
    | undefined;

  if (!server) return { allowed: false, reason: 'Sunucu bulunamadı.' };

  const channelRow = db
    .prepare(`SELECT slowmode_seconds FROM channels WHERE id = ?`)
    .get(params.channelId) as { slowmode_seconds?: number } | undefined;
  const effectiveSlowmode = Math.max(server.slowmode_seconds || 0, channelRow?.slowmode_seconds || 0);

  const text = params.content.trim();
  const automod = db
    .prepare(`SELECT * FROM server_automod_rules WHERE server_id = ?`)
    .get(params.serverId) as
    | {
        enabled: number;
        block_bad_words: number;
        bad_words: string;
        block_invites: number;
        anti_spam: number;
        max_mentions: number;
        timeout_minutes: number;
      }
    | undefined;

  const botConfig = db
    .prepare(
      `SELECT enabled, automod_enabled, spam_protection, link_filter_enabled, invite_filter_enabled, blocked_words, allowed_channel_ids_json
       FROM server_bots WHERE server_id = ? AND bot_id = 'bot-orbit-official'`
    )
    .get(params.serverId) as
    | {
        enabled: number;
        automod_enabled: number;
        spam_protection: number;
        link_filter_enabled: number;
        invite_filter_enabled: number;
        blocked_words: string;
        allowed_channel_ids_json: string;
      }
    | undefined;

  const botAllowedHere =
    Boolean(botConfig && botConfig.enabled === 1 && botConfig.automod_enabled === 1) &&
    (() => {
      const allowedChs = parseJsonArray(botConfig?.allowed_channel_ids_json);
      return allowedChs.length === 0 || allowedChs.includes(params.channelId);
    })();

  const applyAutoTimeout = (reason: string) => {
    if (automod && automod.enabled === 1 && automod.timeout_minutes > 0) {
      const until = new Date(Date.now() + automod.timeout_minutes * 60 * 1000).toISOString();
      db.prepare(
        `UPDATE server_members
         SET muted_until = ?, muted_at = datetime('now'), mute_reason = ?, mute_scope = 'all'
         WHERE server_id = ? AND user_id = ?`
      ).run(until, reason, params.serverId, params.userId);
      addModerationLog(
        db,
        params.serverId,
        params.userId,
        'AUTOMOD_SUSTURMA',
        params.userId,
        `${reason} (${automod.timeout_minutes} dk)`,
        { channelId: params.channelId, outcome: 'success' }
      );
    }
  };

  // Blocked words check (classic server list + AutoMod list + Orbit Bot blocked words)
  if (!params.isPrivileged && text.length > 0) {
    const combinedRaw = [
      server.blocked_words,
      automod?.enabled === 1 && automod.block_bad_words === 1 ? automod.bad_words : '',
      botAllowedHere ? botConfig?.blocked_words || '' : '',
    ]
      .filter(Boolean)
      .join(',');
    if (combinedRaw.trim()) {
      const words = combinedRaw
        .split(',')
        .map((w) => w.trim().toLowerCase())
        .filter(Boolean);
      const lower = text.toLowerCase();
      for (const w of words) {
        if (lower.includes(w)) {
          applyAutoTimeout('Yasaklı kelime');
          return { allowed: false, reason: 'Mesajınız sunucunun yasaklı kelime kuralını ihlal ediyor.' };
        }
      }
    }
  }

  // Invite link blocking via AutoMod, Raid Protection or Orbit Bot
  if (
    !params.isPrivileged &&
    (server.raid_protection === 1 ||
      (automod?.enabled === 1 && automod.block_invites === 1) ||
      (botAllowedHere && botConfig?.invite_filter_enabled === 1))
  ) {
    if (
      /(?:discord\.gg|discord\.com\/invite|orbit\.gg\/[A-Za-z0-9_-]{4,}|orbitchat\.ai\.studio\/(?!channels|discover|tasks|wallet|market|leaderboard|login|register|reset-password|founder|admin)[A-Za-z0-9_-]{4,}|\/invite\/[A-Za-z0-9_-]{4,})/i.test(
        text
      )
    ) {
      applyAutoTimeout('Davet bağlantısı engellendi');
      return { allowed: false, reason: 'Moderasyon kuralı gereği davet bağlantısı paylaşımı engellendi.' };
    }
  }

  // Max mentions cap via AutoMod
  if (automod?.enabled === 1 && automod.max_mentions > 0 && !params.isPrivileged) {
    const mentionCount = (text.match(/@[a-zA-Z0-9_.-]{2,32}/g) || []).length;
    if (mentionCount > automod.max_mentions) {
      applyAutoTimeout('Aşırı etiketleme');
      return {
        allowed: false,
        reason: `AutoMod kuralı: Tek mesajda en fazla ${automod.max_mentions} kullanıcı etiketlenebilir.`,
      };
    }
  }

  // Suspicious/blocked links check (server setting OR Orbit Bot link filter)
  if (
    (server.block_links === 1 || server.moderation_level === 'high' || (botAllowedHere && botConfig?.link_filter_enabled === 1)) &&
    !params.isPrivileged
  ) {
    if (/https?:\/\/[^\s]+/i.test(text)) {
      return { allowed: false, reason: 'Bu sunucuda bağlantı paylaşımı moderasyon kuralları gereği kısıtlanmıştır.' };
    }
  }

  // Anti-spam burst + duplicate + channel/server slowmode check
  if (text.length > 0 && !params.isPrivileged) {
    const recent = db
      .prepare(
        `SELECT content, created_at FROM messages
         WHERE channel_id = ? AND author_id = ? AND deleted_at IS NULL
         ORDER BY created_at DESC LIMIT 1`
      )
      .get(params.channelId, params.userId) as { content: string; created_at: string } | undefined;

    if (recent) {
      const elapsedSec = (Date.now() - parseUtcMs(recent.created_at)) / 1000;
      if (effectiveSlowmode > 0 && elapsedSec < effectiveSlowmode) {
        const wait = Math.ceil(effectiveSlowmode - elapsedSec);
        return { allowed: false, reason: `Yavaş mod aktif (${effectiveSlowmode} sn). Lütfen ${wait} saniye bekleyin.` };
      }
      if (recent.content.trim() === text && elapsedSec < 12) {
        return { allowed: false, reason: 'Aynı mesajı art arda tekrarlayamazsınız.' };
      }
    }

    if (
      server.raid_protection === 1 ||
      (automod?.enabled === 1 && automod.anti_spam === 1) ||
      (botAllowedHere && botConfig?.spam_protection === 1)
    ) {
      const tenSecAgo = new Date(Date.now() - 10_000).toISOString().replace('T', ' ').slice(0, 19);
      const burst = db
        .prepare(
          `SELECT COUNT(*) as cnt FROM messages
           WHERE channel_id = ? AND author_id = ? AND deleted_at IS NULL AND created_at >= ?`
        )
        .get(params.channelId, params.userId, tenSecAgo) as { cnt: number };
      if (burst.cnt >= 5) {
        applyAutoTimeout('Spam koruması');
        return { allowed: false, reason: 'Spam koruması tetiklendi. Lütfen biraz bekleyin.' };
      }
    }
  }

  return { allowed: true };
}

function postOrbitBotSystemMessage(
  db: Database.Database,
  hub: OrbitRealtimeHub,
  serverId: string,
  channelId: string,
  content: string,
  eventType: string
): boolean {
  const bot = db
    .prepare(
      `SELECT enabled, allowed_channel_ids_json, bot_permissions_json
       FROM server_bots WHERE server_id = ? AND bot_id = 'bot-orbit-official'`
    )
    .get(serverId) as
    | { enabled: number; allowed_channel_ids_json: string; bot_permissions_json: string }
    | undefined;

  if (!bot || bot.enabled !== 1) return false;
  const perms = parseJsonArray(bot.bot_permissions_json);
  if (!perms.includes('SEND_MESSAGES')) return false;
  const allowedChs = parseJsonArray(bot.allowed_channel_ids_json);
  if (allowedChs.length > 0 && !allowedChs.includes(channelId)) return false;

  const chExists = db.prepare(`SELECT 1 FROM channels WHERE id = ? AND server_id = ?`).get(channelId, serverId);
  if (!chExists) return false;

  const msgId = crypto.randomUUID();
  db.prepare(`INSERT INTO messages (id, channel_id, author_id, content) VALUES (?, ?, 'bot-orbit-official', ?)`).run(
    msgId,
    channelId,
    content
  );
  db.prepare(
    `INSERT INTO bot_activity_logs (id, server_id, bot_id, actor_id, event_type, channel_id, command_name, details, status)
     VALUES (?, ?, 'bot-orbit-official', 'bot-orbit-official', ?, ?, NULL, ?, 'success')`
  ).run(crypto.randomUUID(), serverId, eventType, channelId, content.slice(0, 180));

  const hydrated = hydrateChannelMessage(db, msgId, 'bot-orbit-official', hub.isUserOnline);
  if (hydrated) {
    hub.sendToRoom(`channel:${channelId}`, {
      type: 'message:new',
      payload: { channelId, serverId, message: hydrated },
    });
  }
  return true;
}

export function applyAutoRoleOnJoin(
  db: Database.Database,
  serverId: string,
  joinedUserId: string
): void {
  const bot = db
    .prepare(
      `SELECT enabled, auto_role_id, bot_permissions_json FROM server_bots
       WHERE server_id = ? AND bot_id = 'bot-orbit-official'`
    )
    .get(serverId) as { enabled: number; auto_role_id: string | null; bot_permissions_json: string } | undefined;

  if (!bot || bot.enabled !== 1 || !bot.auto_role_id) return;
  const perms = parseJsonArray(bot.bot_permissions_json);
  if (!perms.includes('MANAGE_MEMBERS')) return;

  const validRole = db
    .prepare(`SELECT id, name FROM roles WHERE id = ? AND server_id = ? AND is_default = 0 AND is_admin = 0`)
    .get(bot.auto_role_id, serverId) as { id: string; name: string } | undefined;
  if (!validRole) return;

  db.prepare(`INSERT OR IGNORE INTO member_roles (server_id, user_id, role_id) VALUES (?, ?, ?)`).run(
    serverId,
    joinedUserId,
    validRole.id
  );
  db.prepare(
    `INSERT INTO bot_activity_logs (id, server_id, bot_id, actor_id, event_type, channel_id, command_name, details, status)
     VALUES (?, ?, 'bot-orbit-official', ?, 'AUTO_ROLE_ASSIGNED', NULL, NULL, ?, 'success')`
  ).run(crypto.randomUUID(), serverId, joinedUserId, `Otomatik rol verildi: ${validRole.name}`);
}

export function sendWelcomeMessageIfEnabled(
  db: Database.Database,
  hub: OrbitRealtimeHub,
  serverId: string,
  joinedUserId: string
): void {
  applyAutoRoleOnJoin(db, serverId, joinedUserId);

  const srv = db.prepare(`SELECT name, owner_id FROM servers WHERE id = ?`).get(serverId) as
    | { name: string; owner_id: string }
    | undefined;
  const userProfile = db.prepare(`SELECT username, display_name FROM profiles WHERE user_id = ?`).get(joinedUserId) as
    | { username: string; display_name: string }
    | undefined;
  if (!srv || !userProfile) return;

  const bot = db
    .prepare(
      `SELECT enabled, welcome_enabled, welcome_channel_id FROM server_bots
       WHERE server_id = ? AND bot_id = 'bot-orbit-official'`
    )
    .get(serverId) as { enabled: number; welcome_enabled: number; welcome_channel_id: string | null } | undefined;

  const rule = db
    .prepare(`SELECT welcome_enabled, welcome_channel_id, welcome_message FROM server_automod_rules WHERE server_id = ?`)
    .get(serverId) as
    | { welcome_enabled: number; welcome_channel_id: string | null; welcome_message: string }
    | undefined;

  const botActiveWelcome = Boolean(bot && bot.enabled === 1 && bot.welcome_enabled === 1);
  const legacyActiveWelcome = Boolean(!bot && rule && rule.welcome_enabled === 1);
  if (!botActiveWelcome && !legacyActiveWelcome) return;

  let targetChannelId = botActiveWelcome ? bot?.welcome_channel_id || rule?.welcome_channel_id : rule?.welcome_channel_id;
  if (!targetChannelId) {
    const firstText = db
      .prepare(`SELECT id FROM channels WHERE server_id = ? AND type = 'text' ORDER BY position ASC LIMIT 1`)
      .get(serverId) as { id: string } | undefined;
    targetChannelId = firstText?.id || null;
  }
  if (!targetChannelId) return;

  const template = rule?.welcome_message || 'Hoş geldin {user}! {server} topluluğuna katıldın.';
  const content = template
    .replace(/\{user\}/g, `@${userProfile.username}`)
    .replace(/\{displayName\}/g, userProfile.display_name)
    .replace(/\{server\}/g, srv.name)
    .slice(0, 1000);

  if (botActiveWelcome) {
    postOrbitBotSystemMessage(db, hub, serverId, targetChannelId, content, 'WELCOME_MESSAGE');
    return;
  }

  const msgId = crypto.randomUUID();
  db.prepare(
    `INSERT INTO messages (id, channel_id, author_id, content, webhook_name)
     VALUES (?, ?, ?, ?, 'Orbit Karşılama')`
  ).run(msgId, targetChannelId, srv.owner_id, content);

  const hydrated = hydrateChannelMessage(db, msgId, srv.owner_id, hub.isUserOnline);
  if (hydrated) {
    hub.sendToRoom(`channel:${targetChannelId}`, {
      type: 'message:new',
      payload: { channelId: targetChannelId, serverId, message: hydrated },
    });
  }
}

export function sendLeaveMessageIfEnabled(
  db: Database.Database,
  hub: OrbitRealtimeHub,
  serverId: string,
  leftUserId: string
): void {
  const bot = db
    .prepare(
      `SELECT enabled, leave_enabled, leave_channel_id, leave_message
       FROM server_bots WHERE server_id = ? AND bot_id = 'bot-orbit-official'`
    )
    .get(serverId) as
    | { enabled: number; leave_enabled: number; leave_channel_id: string | null; leave_message: string }
    | undefined;

  if (!bot || bot.enabled !== 1 || bot.leave_enabled !== 1) return;

  let targetChannelId = bot.leave_channel_id;
  if (!targetChannelId) {
    const firstText = db
      .prepare(`SELECT id FROM channels WHERE server_id = ? AND type = 'text' ORDER BY position ASC LIMIT 1`)
      .get(serverId) as { id: string } | undefined;
    targetChannelId = firstText?.id || null;
  }
  if (!targetChannelId) return;

  const srv = db.prepare(`SELECT name FROM servers WHERE id = ?`).get(serverId) as { name: string } | undefined;
  const userProfile = db.prepare(`SELECT username, display_name FROM profiles WHERE user_id = ?`).get(leftUserId) as
    | { username: string; display_name: string }
    | undefined;
  if (!srv || !userProfile) return;

  const content = (bot.leave_message || '{user} sunucudan ayrıldı. Görüşmek üzere!')
    .replace(/\{user\}/g, `@${userProfile.username}`)
    .replace(/\{displayName\}/g, userProfile.display_name)
    .replace(/\{server\}/g, srv.name)
    .slice(0, 1000);

  postOrbitBotSystemMessage(db, hub, serverId, targetChannelId, content, 'LEAVE_MESSAGE');
}

export function notifyBotModLogChannel(
  db: Database.Database,
  hub: OrbitRealtimeHub,
  serverId: string,
  summaryText: string
): void {
  const bot = db
    .prepare(
      `SELECT enabled, mod_log_channel_id, notify_on_mod
       FROM server_bots WHERE server_id = ? AND bot_id = 'bot-orbit-official'`
    )
    .get(serverId) as { enabled: number; mod_log_channel_id: string | null; notify_on_mod: number } | undefined;

  if (!bot || bot.enabled !== 1 || bot.notify_on_mod !== 1 || !bot.mod_log_channel_id) return;
  postOrbitBotSystemMessage(db, hub, serverId, bot.mod_log_channel_id, summaryText, 'MOD_LOG_NOTICE');
}
