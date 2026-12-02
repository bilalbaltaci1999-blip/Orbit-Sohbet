import crypto from 'node:crypto';
import { Router } from 'express';
import type Database from 'better-sqlite3';
import { z } from 'zod';
import {
  createAuthMiddleware,
  FOUNDER_EMAIL,
  grantBadge,
  isUserFounder,
  rateLimit,
  type AuthenticatedRequest,
} from '../auth.ts';
import { createNotification } from '../helpers.ts';
import { enforceUserUploadLimit, sanitizeFileName, uploadMiddleware } from '../upload.ts';
import type { OrbitRealtimeHub } from '../ws.ts';

const createTicketSchema = z.object({
  category: z.enum(['bug', 'account', 'payment', 'abuse', 'feature', 'other']).default('bug'),
  subject: z.string().trim().min(3, 'Konu en az 3 karakter olmalı.').max(120),
  description: z.string().trim().min(10, 'Açıklama en az 10 karakter olmalı.').max(3000),
  appVersion: z.string().trim().max(32).optional(),
  deviceInfo: z.string().trim().max(240).optional(),
});

const replyTicketSchema = z.object({
  body: z.string().trim().min(1, 'Yanıt boş olamaz.').max(2500),
});

function generateTicketCode(): string {
  return `ORB-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

export function createSupportRoutes(db: Database.Database, hub: OrbitRealtimeHub): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(db);

  // --- SUPPORT TICKETS ---
  router.get('/support/tickets', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.userId!;
    const rows = db
      .prepare(
        `SELECT * FROM support_tickets
         WHERE user_id = ?
         ORDER BY updated_at DESC
         LIMIT 50`
      )
      .all(userId) as Array<{
      id: string;
      ticket_code: string;
      user_id: string;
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

  router.post(
    '/support/tickets',
    requireAuth,
    rateLimit('support-ticket', 6, 60_000),
    uploadMiddleware.single('attachment'),
    (req: AuthenticatedRequest, res) => {
      const userId = req.userId!;
      const parsed = createTicketSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Geçersiz destek talebi verisi.' });
        return;
      }

      let attachmentUrl: string | null = null;
      const file = req.file;
      if (file) {
        if (!file.mimetype.startsWith('image/')) {
          res.status(400).json({ error: 'Ek dosya yalnızca görsel (PNG, JPG, WEBP, GIF) olabilir.' });
          return;
        }
        const sizeCheck = enforceUserUploadLimit(db, userId, [file]);
        if (sizeCheck.ok === false) {
          res.status(413).json({ error: `Ek görsel boyutu ${sizeCheck.maxMb} MB sınırını aşamaz.` });
          return;
        }
        const attachmentId = crypto.randomUUID();
        db.prepare(
          `INSERT INTO message_attachments (id, uploader_id, file_name, mime_type, size_bytes, storage_path)
           VALUES (?, ?, ?, ?, ?, ?)`
        ).run(
          attachmentId,
          userId,
          sanitizeFileName(file.originalname),
          file.mimetype.split(';')[0].trim().toLowerCase(),
          file.size,
          file.filename
        );
        attachmentUrl = `/api/files/${attachmentId}`;
      }

      const id = crypto.randomUUID();
      const ticketCode = generateTicketCode();
      const settingsRow = db
        .prepare(`SELECT app_version FROM platform_settings WHERE id = 'default'`)
        .get() as { app_version?: string } | undefined;

      db.prepare(
        `INSERT INTO support_tickets (
          id, ticket_code, user_id, category, subject, description, attachment_url, app_version, device_info
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        ticketCode,
        userId,
        parsed.data.category,
        parsed.data.subject,
        parsed.data.description,
        attachmentUrl,
        parsed.data.appVersion || settingsRow?.app_version || '2.5.0',
        parsed.data.deviceInfo || String(req.headers['user-agent'] || '').slice(0, 200)
      );

      if (parsed.data.category === 'bug') {
        grantBadge(db, userId, 'bug_hunter');
      }

      const founder = db
        .prepare(`SELECT id FROM users WHERE lower(email) = ?`)
        .get(FOUNDER_EMAIL) as { id: string } | undefined;
      if (founder && founder.id !== userId) {
        createNotification(db, hub, {
          userId: founder.id,
          type: 'reminder',
          title: `Yeni Destek Talebi · ${ticketCode}`,
          body: parsed.data.subject,
          actorId: userId,
          link: '/founder',
        });
      }

      const created = db.prepare(`SELECT * FROM support_tickets WHERE id = ?`).get(id) as {
        id: string;
        ticket_code: string;
        user_id: string;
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
      };

      res.status(201).json({
        ticket: {
          id: created.id,
          ticketCode: created.ticket_code,
          userId: created.user_id,
          category: created.category,
          subject: created.subject,
          description: created.description,
          attachmentUrl: created.attachment_url,
          appVersion: created.app_version,
          deviceInfo: created.device_info,
          status: created.status,
          priority: created.priority,
          createdAt: created.created_at,
          updatedAt: created.updated_at,
          replies: [],
        },
      });
    }
  );

  router.get('/support/tickets/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const ticketId = String(req.params.id);
    const userId = req.userId!;
    const row = db.prepare(`SELECT * FROM support_tickets WHERE id = ?`).get(ticketId) as
      | {
          id: string;
          ticket_code: string;
          user_id: string;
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
        }
      | undefined;

    if (!row) {
      res.status(404).json({ error: 'Destek talebi bulunamadı.' });
      return;
    }

    if (row.user_id !== userId && !isUserFounder(db, userId)) {
      res.status(403).json({ error: 'Bu destek talebini görüntüleme yetkiniz yok.' });
      return;
    }

    const replyRows = db
      .prepare(
        `SELECT r.*, p.display_name, p.avatar_url
         FROM support_ticket_replies r
         JOIN profiles p ON p.user_id = r.author_id
         WHERE r.ticket_id = ?
         ORDER BY r.created_at ASC`
      )
      .all(ticketId) as Array<{
      id: string;
      ticket_id: string;
      author_id: string;
      display_name: string;
      avatar_url: string | null;
      is_staff: number;
      body: string;
      created_at: string;
    }>;

    res.json({
      ticket: {
        id: row.id,
        ticketCode: row.ticket_code,
        userId: row.user_id,
        category: row.category,
        subject: row.subject,
        description: row.description,
        attachmentUrl: row.attachment_url,
        appVersion: row.app_version,
        deviceInfo: row.device_info,
        status: row.status,
        priority: row.priority,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        replies: replyRows.map((r) => ({
          id: r.id,
          ticketId: r.ticket_id,
          authorId: r.author_id,
          authorName: r.display_name,
          authorAvatarUrl: r.avatar_url,
          isStaff: r.is_staff === 1,
          body: r.body,
          createdAt: r.created_at,
        })),
      },
    });
  });

  router.post('/support/tickets/:id/reply', requireAuth, (req: AuthenticatedRequest, res) => {
    const ticketId = String(req.params.id);
    const userId = req.userId!;
    const parsed = replyTicketSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Yanıt metni geçersiz.' });
      return;
    }

    const ticket = db
      .prepare(`SELECT id, user_id, ticket_code, status FROM support_tickets WHERE id = ?`)
      .get(ticketId) as { id: string; user_id: string; ticket_code: string; status: string } | undefined;
    if (!ticket) {
      res.status(404).json({ error: 'Destek talebi bulunamadı.' });
      return;
    }

    const isFounder = isUserFounder(db, userId);
    if (ticket.user_id !== userId && !isFounder) {
      res.status(403).json({ error: 'Bu destek talebine yanıt yazma yetkiniz yok.' });
      return;
    }

    if (ticket.status === 'closed' && !isFounder) {
      res.status(400).json({ error: 'Kapatılmış bir destek talebine yanıt eklenemez.' });
      return;
    }

    const replyId = crypto.randomUUID();
    const nextStatus = isFounder ? 'in_review' : ticket.status === 'resolved' ? 'open' : ticket.status;
    const tx = db.transaction(() => {
      db.prepare(
        `INSERT INTO support_ticket_replies (id, ticket_id, author_id, is_staff, body)
         VALUES (?, ?, ?, ?, ?)`
      ).run(replyId, ticketId, userId, isFounder ? 1 : 0, parsed.data.body);

      db.prepare(`UPDATE support_tickets SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(
        nextStatus,
        ticketId
      );
    });
    tx();

    if (isFounder && ticket.user_id !== userId) {
      createNotification(db, hub, {
        userId: ticket.user_id,
        type: 'reply',
        title: `Destek Yanıtı · ${ticket.ticket_code}`,
        body: parsed.data.body.slice(0, 120),
        actorId: userId,
        link: '/channels/@me',
      });
    }

    const replyRow = db
      .prepare(
        `SELECT r.*, p.display_name, p.avatar_url
         FROM support_ticket_replies r
         JOIN profiles p ON p.user_id = r.author_id
         WHERE r.id = ?`
      )
      .get(replyId) as {
      id: string;
      ticket_id: string;
      author_id: string;
      display_name: string;
      avatar_url: string | null;
      is_staff: number;
      body: string;
      created_at: string;
    };

    res.status(201).json({
      reply: {
        id: replyRow.id,
        ticketId: replyRow.ticket_id,
        authorId: replyRow.author_id,
        authorName: replyRow.display_name,
        authorAvatarUrl: replyRow.avatar_url,
        isStaff: replyRow.is_staff === 1,
        body: replyRow.body,
        createdAt: replyRow.created_at,
      },
      status: nextStatus,
    });
  });

  router.patch('/support/tickets/:id/status', requireAuth, (req: AuthenticatedRequest, res) => {
    const ticketId = String(req.params.id);
    const userId = req.userId!;
    const status = String(req.body?.status || '').trim();
    if (status !== 'closed') {
      res.status(400).json({ error: 'Kullanıcılar yalnızca taleplerini kapatabilir.' });
      return;
    }

    const ticket = db.prepare(`SELECT user_id FROM support_tickets WHERE id = ?`).get(ticketId) as
      | { user_id: string }
      | undefined;
    if (!ticket || (ticket.user_id !== userId && !isUserFounder(db, userId))) {
      res.status(403).json({ error: 'Bu talebi kapatma yetkiniz yok.' });
      return;
    }

    db.prepare(`UPDATE support_tickets SET status = 'closed', updated_at = datetime('now') WHERE id = ?`).run(ticketId);
    res.json({ ok: true, status: 'closed' });
  });

  // --- PERSONAL INVITES & REFERRAL REWARDS ---
  router.get('/invites/stats', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.userId!;

    let personalInvites = db
      .prepare(`SELECT * FROM personal_invites WHERE inviter_id = ? ORDER BY created_at DESC LIMIT 10`)
      .all(userId) as Array<{
      code: string;
      inviter_id: string;
      max_uses: number | null;
      uses: number;
      expires_at: string | null;
      created_at: string;
    }>;

    if (personalInvites.length === 0) {
      const code = `ORB${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      db.prepare(`INSERT INTO personal_invites (code, inviter_id) VALUES (?, ?)`).run(code, userId);
      personalInvites = db
        .prepare(`SELECT * FROM personal_invites WHERE inviter_id = ? ORDER BY created_at DESC`)
        .all(userId) as typeof personalInvites;
    }

    const counts = db
      .prepare(
        `SELECT
           SUM(CASE WHEN status = 'verified' THEN 1 ELSE 0 END) as verified_cnt,
           SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending_cnt,
           SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) as rejected_cnt
         FROM referral_redemptions
         WHERE inviter_id = ?`
      )
      .get(userId) as { verified_cnt: number | null; pending_cnt: number | null; rejected_cnt: number | null };

    const verifiedReferralCount = counts?.verified_cnt || 0;
    const pendingReferralCount = counts?.pending_cnt || 0;
    const rejectedReferralCount = counts?.rejected_cnt || 0;

    const campaignsRows = db
      .prepare(`SELECT * FROM invite_campaigns WHERE is_active = 1 ORDER BY required_invites ASC, created_at ASC`)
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

    const claimRows = db
      .prepare(`SELECT campaign_id, claimed_at FROM invite_reward_claims WHERE user_id = ?`)
      .all(userId) as Array<{ campaign_id: string; claimed_at: string }>;
    const claimMap = new Map(claimRows.map((c) => [c.campaign_id, c.claimed_at]));

    const recentReferrals = db
      .prepare(
        `SELECT rr.id, rr.status, rr.created_at, p.display_name, p.username
         FROM referral_redemptions rr
         JOIN profiles p ON p.user_id = rr.invited_user_id
         WHERE rr.inviter_id = ?
         ORDER BY rr.created_at DESC
         LIMIT 20`
      )
      .all(userId) as Array<{
      id: string;
      status: 'pending' | 'verified' | 'rejected';
      created_at: string;
      display_name: string;
      username: string;
    }>;

    res.json({
      personalInvites: personalInvites.map((i) => ({
        code: i.code,
        inviterId: i.inviter_id,
        maxUses: i.max_uses,
        uses: i.uses,
        expiresAt: i.expires_at,
        createdAt: i.created_at,
      })),
      verifiedReferralCount,
      pendingReferralCount,
      rejectedReferralCount,
      campaigns: campaignsRows.map((c) => {
        const claimedAt = claimMap.get(c.id) || null;
        return {
          id: c.id,
          name: c.name,
          description: c.description,
          requiredInvites: c.required_invites,
          rewardType: c.reward_type,
          rewardValue: c.reward_value,
          trialDays: c.trial_days,
          isActive: c.is_active === 1,
          claimed: Boolean(claimedAt),
          claimedAt,
          eligible: !claimedAt && verifiedReferralCount >= c.required_invites,
          createdAt: c.created_at,
        };
      }),
      recentReferrals: recentReferrals.map((r) => ({
        id: r.id,
        invitedDisplayName: r.display_name,
        invitedUsername: r.username,
        status: r.status,
        createdAt: r.created_at,
      })),
    });
  });

  router.post('/invites/personal', requireAuth, rateLimit('personal-invite-create', 8, 60_000), (req: AuthenticatedRequest, res) => {
    const userId = req.userId!;
    const maxUsesRaw = req.body?.maxUses ? Number(req.body.maxUses) : null;
    const expiresDaysRaw = req.body?.expiresInDays ? Number(req.body.expiresInDays) : null;
    const maxUses = maxUsesRaw && Number.isFinite(maxUsesRaw) ? Math.min(Math.max(Math.round(maxUsesRaw), 1), 1000) : null;
    const expiresAt =
      expiresDaysRaw && Number.isFinite(expiresDaysRaw)
        ? new Date(Date.now() + Math.min(Math.max(expiresDaysRaw, 1), 365) * 86_400_000).toISOString()
        : null;

    const code = `ORB${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    db.prepare(`INSERT INTO personal_invites (code, inviter_id, max_uses, expires_at) VALUES (?, ?, ?, ?)`).run(
      code,
      userId,
      maxUses,
      expiresAt
    );
    const created = db.prepare(`SELECT * FROM personal_invites WHERE code = ?`).get(code) as {
      code: string;
      inviter_id: string;
      max_uses: number | null;
      uses: number;
      expires_at: string | null;
      created_at: string;
    };
    res.status(201).json({
      invite: {
        code: created.code,
        inviterId: created.inviter_id,
        maxUses: created.max_uses,
        uses: created.uses,
        expiresAt: created.expires_at,
        createdAt: created.created_at,
      },
    });
  });

  router.post('/invites/campaigns/:campaignId/claim', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.userId!;
    const campaignId = String(req.params.campaignId);

    const campaign = db
      .prepare(`SELECT * FROM invite_campaigns WHERE id = ? AND is_active = 1`)
      .get(campaignId) as
      | {
          id: string;
          name: string;
          required_invites: number;
          reward_type: 'nova_trial' | 'badge' | 'xp';
          reward_value: string;
          trial_days: number;
        }
      | undefined;

    if (!campaign) {
      res.status(404).json({ error: 'Davet kampanyası bulunamadı veya aktif değil.' });
      return;
    }

    const alreadyClaimed = db
      .prepare(`SELECT id FROM invite_reward_claims WHERE user_id = ? AND campaign_id = ?`)
      .get(userId, campaignId);
    if (alreadyClaimed) {
      res.status(409).json({ error: 'Bu kampanya ödülü daha önce alınmış.' });
      return;
    }

    const verifiedCount = (
      db
        .prepare(`SELECT COUNT(*) as cnt FROM referral_redemptions WHERE inviter_id = ? AND status = 'verified'`)
        .get(userId) as { cnt: number }
    ).cnt;

    if (verifiedCount < campaign.required_invites) {
      res.status(400).json({
        error: `Bu ödülü almak için en az ${campaign.required_invites} doğrulanmış davet gerekiyor (Mevcut: ${verifiedCount}).`,
      });
      return;
    }

    const claimId = crypto.randomUUID();
    const tx = db.transaction(() => {
      db.prepare(
        `INSERT INTO invite_reward_claims (id, user_id, campaign_id, reward_type, reward_value)
         VALUES (?, ?, ?, ?, ?)`
      ).run(claimId, userId, campaignId, campaign.reward_type, campaign.reward_value);

      if (campaign.reward_type === 'nova_trial') {
        const days = Math.max(campaign.trial_days || 7, 1);
        const prof = db
          .prepare(`SELECT nitro_tier, nitro_expires_at FROM profiles WHERE user_id = ?`)
          .get(userId) as { nitro_tier: string; nitro_expires_at: string | null } | undefined;
        const baseMs =
          prof?.nitro_tier === 'nitro' && prof?.nitro_expires_at
            ? Math.max(Date.now(), new Date(prof.nitro_expires_at).getTime())
            : Date.now();
        const nextExpires = new Date(baseMs + days * 86_400_000).toISOString();
        db.prepare(`UPDATE profiles SET nitro_tier = 'nitro', nitro_expires_at = ?, updated_at = datetime('now') WHERE user_id = ?`).run(
          nextExpires,
          userId
        );
        grantBadge(db, userId, 'orbit_nitro');
      } else if (campaign.reward_type === 'badge') {
        grantBadge(db, userId, campaign.reward_value);
      } else if (campaign.reward_type === 'xp') {
        const xpGain = Math.min(Math.max(parseInt(campaign.reward_value, 10) || 250, 10), 10_000);
        db.prepare(`UPDATE profiles SET xp = COALESCE(xp, 0) + ? WHERE user_id = ?`).run(xpGain, userId);
      }
    });
    tx();

    hub.broadcastPresence(userId);
    res.json({
      ok: true,
      rewardType: campaign.reward_type,
      rewardValue: campaign.reward_value,
      trialDays: campaign.trial_days,
    });
  });

  return router;
}
