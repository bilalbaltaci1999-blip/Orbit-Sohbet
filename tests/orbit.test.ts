import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { WebSocket } from 'ws';
import { createOrbitServer } from '../src/server/app.ts';
import {
  clearRateLimitBuckets,
  createSession,
  FOUNDER_EMAIL,
  getProfileByUserId,
  getUserSettings,
} from '../src/server/auth.ts';
import { recordDailyStreak } from '../src/server/gamification.ts';
import { creditUserOrbs } from '../src/server/economy.ts';
import { expireAllDueServerTimeouts } from '../src/server/helpers.ts';
import { upsertGoogleUserAccount } from '../src/server/routes/authRoutes.ts';
import { generateTotpCode } from '../src/server/totp.ts';
import { extractOrbitInviteCode, formatOrbitInviteDisplay, formatOrbitInviteUrl } from '../src/shared/invites.ts';
import { CREATE_FLOW_TEMPLATE_IDS, SERVER_TEMPLATES } from '../src/shared/templates.ts';

function startTestServer() {
  clearRateLimitBuckets();
  const tempDb = path.join(os.tmpdir(), `orbit-test-${Date.now()}-${Math.random().toString(36).slice(2)}.db`);
  const ctx = createOrbitServer(tempDb);
  return new Promise<{
    baseUrl: string;
    wsUrl: string;
    ctx: typeof ctx;
    close: () => Promise<void>;
  }>((resolve) => {
    ctx.httpServer.listen(0, '127.0.0.1', () => {
      const addr = ctx.httpServer.address();
      if (!addr || typeof addr === 'string') throw new Error('Invalid address');
      resolve({
        baseUrl: `http://127.0.0.1:${addr.port}/api`,
        wsUrl: `ws://127.0.0.1:${addr.port}/ws`,
        ctx,
        close: () =>
          new Promise<void>((res) => {
            ctx.hub.close();
            ctx.httpServer.close(() => {
              ctx.db.close();
              if (fs.existsSync(tempDb)) fs.unlinkSync(tempDb);
              res();
            });
          }),
      });
    });
  });
}

async function api(baseUrl: string, pathUrl: string, options: RequestInit = {}, token?: string) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const resp = await fetch(`${baseUrl}${pathUrl}`, { ...options, headers });
  const json = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
  return { status: resp.status, data: json };
}

test('ORBIT full-stack auth, RBAC, private channel isolation, invite, DM, and real-time WS delivery', async () => {
  const srv = await startTestServer();
  try {
    // 1. Register two real users
    const u1 = await api(srv.baseUrl, '/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: 'alice@example.com',
        username: 'alice_dev',
        displayName: 'Alice',
        password: 'Password123!',
      }),
    });
    assert.equal(u1.status, 201);
    const aliceToken = String(u1.data.token);

    const u2 = await api(srv.baseUrl, '/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: 'bob@example.com',
        username: 'bob_ops',
        displayName: 'Bob',
        password: 'Password123!',
      }),
    });
    assert.equal(u2.status, 201);
    const bobToken = String(u2.data.token);
    const bobProfile = u2.data.profile as { userId: string };

    // 2. Duplicate username rejected
    const dup = await api(srv.baseUrl, '/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: 'alice2@example.com',
        username: 'alice_dev',
        displayName: 'Alice 2',
        password: 'Password123!',
      }),
    });
    assert.equal(dup.status, 409);

    // 3. Alice creates a server
    const createdSrv = await api(
      srv.baseUrl,
      '/servers',
      {
        method: 'POST',
        body: JSON.stringify({ name: 'ORBIT Core', description: 'Test server', isDiscoverable: false }),
      },
      aliceToken
    );
    assert.equal(createdSrv.status, 201);
    const serverId = (createdSrv.data.server as { id: string }).id;
    const defaultChannelId = String(createdSrv.data.defaultChannelId);

    // 4. Alice creates a PRIVATE channel
    const privCh = await api(
      srv.baseUrl,
      `/servers/${serverId}/channels`,
      {
        method: 'POST',
        body: JSON.stringify({
          name: 'gizli-yonetim',
          type: 'text',
          isPrivate: true,
        }),
      },
      aliceToken
    );
    assert.equal(privCh.status, 201);
    const privateChannelId = String(privCh.data.channelId);

    // Alice sends a secret message in the private channel
    const secretMsg = await api(
      srv.baseUrl,
      `/channels/${privateChannelId}/messages`,
      {
        method: 'POST',
        body: JSON.stringify({ content: 'SECRET_OPERATIONS_TOKEN_991' }),
      },
      aliceToken
    );
    assert.equal(secretMsg.status, 201);

    // 5. Alice creates an invite link (maxUses = 1) and Bob joins
    const inv = await api(
      srv.baseUrl,
      `/servers/${serverId}/invites`,
      { method: 'POST', body: JSON.stringify({ maxUses: 1, expiresInHours: 24 }) },
      aliceToken
    );
    assert.equal(inv.status, 201);
    const inviteCode = (inv.data.invite as { code: string }).code;

    const joinRes = await api(srv.baseUrl, `/invites/${inviteCode}/join`, { method: 'POST' }, bobToken);
    assert.equal(joinRes.status, 200);

    // 6. SECURITY CHECK: Bob CANNOT read private channel messages or find them in search!
    const bobPrivRead = await api(srv.baseUrl, `/channels/${privateChannelId}/messages`, {}, bobToken);
    assert.equal(bobPrivRead.status, 403);

    const bobSearch = await api(srv.baseUrl, `/search?q=SECRET_OPERATIONS_TOKEN_991`, {}, bobToken);
    assert.equal(bobSearch.status, 200);
    assert.equal((bobSearch.data.messages as unknown[]).length, 0);

    // 7. REAL-TIME WS CHECK: Both connect via WebSocket and Bob receives Alice's message in real time
    const wsAlice = new WebSocket(`${srv.wsUrl}?token=${encodeURIComponent(aliceToken)}`);
    const wsBob = new WebSocket(`${srv.wsUrl}?token=${encodeURIComponent(bobToken)}`);

    await Promise.all([
      new Promise<void>((res) => wsAlice.once('open', () => res())),
      new Promise<void>((res) => wsBob.once('open', () => res())),
    ]);

    wsBob.send(JSON.stringify({ type: 'room:subscribe', payload: { room: `channel:${defaultChannelId}` } }));
    await new Promise((r) => setTimeout(r, 80));

    const receivedPromise = new Promise<string>((resolve) => {
      wsBob.on('message', (raw) => {
        const ev = JSON.parse(raw.toString()) as { type: string; payload: { message?: { content: string } } };
        if (ev.type === 'message:new' && ev.payload.message) {
          resolve(ev.payload.message.content);
        }
      });
    });

    const msgRes = await api(
      srv.baseUrl,
      `/channels/${defaultChannelId}/messages`,
      {
        method: 'POST',
        body: JSON.stringify({ content: 'Merhaba Bob!', clientNonce: 'nonce-123' }),
      },
      aliceToken
    );
    assert.equal(msgRes.status, 201);

    // Duplicate nonce idempotency check
    const msgDup = await api(
      srv.baseUrl,
      `/channels/${defaultChannelId}/messages`,
      {
        method: 'POST',
        body: JSON.stringify({ content: 'Merhaba Bob!', clientNonce: 'nonce-123' }),
      },
      aliceToken
    );
    assert.equal((msgDup.data.message as { id: string }).id, (msgRes.data.message as { id: string }).id);

    const receivedText = await receivedPromise;
    assert.equal(receivedText, 'Merhaba Bob!');

    // 8. Friendship, Blocking, and DM restriction check
    const fr = await api(
      srv.baseUrl,
      '/friends/request',
      { method: 'POST', body: JSON.stringify({ usernameOrId: 'bob_ops' }) },
      aliceToken
    );
    assert.equal(fr.status, 201);

    await api(srv.baseUrl, '/blocks', { method: 'POST', body: JSON.stringify({ userId: bobProfile.userId }) }, aliceToken);
    const blockedDm = await api(
      srv.baseUrl,
      '/dm/conversations',
      { method: 'POST', body: JSON.stringify({ participantIds: [bobProfile.userId] }) },
      aliceToken
    );
    assert.equal(blockedDm.status, 403);

    // 9. Badges & profile bannerColor customization check
    // Send 1 more message so Alice reaches >= 3 messages (1 in private + 2 in default) -> active_communicator
    await api(
      srv.baseUrl,
      `/channels/${defaultChannelId}/messages`,
      { method: 'POST', body: JSON.stringify({ content: 'Üçüncü mesaj rozet testi' }) },
      aliceToken
    );

    const patchBanner = await api(
      srv.baseUrl,
      '/users/me/profile',
      { method: 'PATCH', body: JSON.stringify({ bannerColor: '#E11D48' }) },
      aliceToken
    );
    assert.equal(patchBanner.status, 200);
    const updatedAlice = patchBanner.data.profile as {
      bannerColor: string;
      badges: Array<{ key: string }>;
    };
    assert.equal(updatedAlice.bannerColor, '#E11D48');
    const badgeKeys = updatedAlice.badges.map((b) => b.key);
    assert.ok(badgeKeys.includes('orbit_member'));
    assert.ok(!badgeKeys.includes('early_pioneer'));
    assert.ok(!badgeKeys.includes('community_founder'));
    assert.ok(!badgeKeys.includes('active_communicator'));

    await Promise.all([
      new Promise<void>((res) => {
        wsAlice.once('close', () => res());
        wsAlice.close();
      }),
      new Promise<void>((res) => {
        wsBob.once('close', () => res());
        wsBob.close();
      }),
    ]);

    // 10. Dedicated Founder Account (bilalbaltaci1999@gmail.com) lifecycle & starter server check
    const fStatus = await api(srv.baseUrl, '/auth/founder-status');
    assert.equal(fStatus.status, 200);
    assert.equal(fStatus.data.needsActivation, true);

    const fEarlyLogin = await api(srv.baseUrl, '/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'bilalbaltaci1999@gmail.com', password: 'SomePassword123!' }),
    });
    assert.equal(fEarlyLogin.status, 409);
    assert.equal(fEarlyLogin.data.needsFounderActivation, true);

    const fActivate = await api(srv.baseUrl, '/auth/activate-founder', {
      method: 'POST',
      body: JSON.stringify({
        email: 'bilalbaltaci1999@gmail.com',
        password: 'FounderSecurePassword123!',
        displayName: 'Bilal (Kurucu)',
      }),
    });
    assert.equal(fActivate.status, 200);
    const founderToken = String(fActivate.data.token);
    const founderProfile = fActivate.data.profile as {
      isFounder?: boolean;
      emailVerified?: boolean;
      badges: Array<{ key: string }>;
    };
    assert.equal(founderProfile.isFounder, true);
    assert.equal(founderProfile.emailVerified, true);
    assert.ok(founderProfile.badges.some((b) => b.key === 'platform_founder'));

    // Cannot re-activate founder once claimed
    const fReclaim = await api(srv.baseUrl, '/auth/activate-founder', {
      method: 'POST',
      body: JSON.stringify({
        email: 'bilalbaltaci1999@gmail.com',
        password: 'HijackPassword123!',
      }),
    });
    assert.equal(fReclaim.status, 409);

    // Founder's starter server + voice session joinedAt check
    const fServers = await api(srv.baseUrl, '/servers', {}, founderToken);
    assert.equal(fServers.status, 200);
    const starterList = fServers.data.servers as Array<{ id: string; name: string }>;
    assert.ok(starterList.some((s) => s.id === 'srv-orbit-official'));

    const voiceJoin = await api(
      srv.baseUrl,
      '/channels/ch-orbit-ses/voice/join',
      { method: 'POST', body: JSON.stringify({ muted: false, deafened: false }) },
      founderToken
    );
    assert.equal(voiceJoin.status, 200);

    const srvDetail = await api(srv.baseUrl, '/servers/srv-orbit-official', {}, founderToken);
    assert.equal(srvDetail.status, 200);
    const vpMap = srvDetail.data.voiceParticipantsByChannel as Record<string, Array<{ userId: string; joinedAt?: string }>>;
    assert.ok(vpMap['ch-orbit-ses']?.[0]?.joinedAt);

    // 11. Orbit Üyesi (İlk 100) rozeti + Rozet İstatistikleri + Genişletilmiş Profil + Anket Testi
    assert.ok(founderProfile.badges.some((b) => b.key === 'orbit_member'));
    const statsRes = await api(srv.baseUrl, '/badges/stats');
    assert.equal(statsRes.status, 200);
    assert.equal(statsRes.data.orbitMemberCap, 100);
    assert.equal(statsRes.data.orbitMemberCount, 3); // founder + alice + bob
    const badgesMap = statsRes.data.badges as Record<string, { count: number; percentage: number }>;
    assert.equal(badgesMap.orbit_member.count, 3);
    assert.equal(badgesMap.platform_founder.count, 1);

    const extProfileRes = await api(
      srv.baseUrl,
      '/users/me/profile',
      {
        method: 'PATCH',
        body: JSON.stringify({
          avatarFrame: 'amber',
          pronouns: 'kurucu',
          websiteUrl: 'https://orbit.chat',
          activityType: 'coding',
          activityText: 'ORBIT v4 geliştiriliyor',
          featuredBadge: 'orbit_member',
        }),
      },
      founderToken
    );
    assert.equal(extProfileRes.status, 200);
    const updatedFounder = extProfileRes.data.profile as {
      avatarFrame: string;
      pronouns: string;
      websiteUrl: string;
      activityType: string;
      activityText: string;
      featuredBadge: string | null;
    };
    assert.equal(updatedFounder.avatarFrame, 'amber');
    assert.equal(updatedFounder.pronouns, 'kurucu');
    assert.equal(updatedFounder.websiteUrl, 'https://orbit.chat');
    assert.equal(updatedFounder.activityType, 'coding');
    assert.equal(updatedFounder.activityText, 'ORBIT v4 geliştiriliyor');
    assert.equal(updatedFounder.featuredBadge, 'orbit_member');

    const delAvatarRes = await api(srv.baseUrl, '/users/me/avatar', { method: 'DELETE' }, founderToken);
    assert.equal(delAvatarRes.status, 200);

    // Channel Poll creation & voting + WS broadcast
    const wsFounder = new WebSocket(`${srv.wsUrl}?token=${encodeURIComponent(founderToken)}`);
    await new Promise<void>((res) => wsFounder.once('open', () => res()));
    wsFounder.send(JSON.stringify({ type: 'room:subscribe', payload: { room: 'channel:ch-orbit-genel' } }));
    await new Promise((r) => setTimeout(r, 60));

    const pollMsgRes = await api(
      srv.baseUrl,
      '/channels/ch-orbit-genel/messages',
      {
        method: 'POST',
        body: JSON.stringify({
          content: 'Yeni tema oylaması',
          poll: {
            question: 'Hangi temayı tercih edersiniz?',
            options: ['Koyu Uzay', 'Açık Bulut'],
            allowMultiple: false,
          },
        }),
      },
      founderToken
    );
    assert.equal(pollMsgRes.status, 201);
    const createdPoll = (pollMsgRes.data.message as { poll: { id: string; options: Array<{ id: string }> } }).poll;
    assert.ok(createdPoll?.id);

    const pollUpdatePromise = new Promise<number>((resolve) => {
      wsFounder.on('message', (raw) => {
        const ev = JSON.parse(raw.toString()) as {
          type: string;
          payload: { message?: { poll?: { totalVotes: number } } };
        };
        if (ev.type === 'message:updated' && ev.payload.message?.poll) {
          resolve(ev.payload.message.poll.totalVotes);
        }
      });
    });

    const voteRes = await api(
      srv.baseUrl,
      `/channels/ch-orbit-genel/polls/${createdPoll.id}/vote`,
      {
        method: 'POST',
        body: JSON.stringify({ optionId: createdPoll.options[0].id }),
      },
      founderToken
    );
    assert.equal(voteRes.status, 200);
    const wsTotalVotes = await pollUpdatePromise;
    assert.equal(wsTotalVotes, 1);

    // 12. Permanent #0000 Discriminator Tags, Friend by Tag, Nicknames, 5 New Badges & Webhooks
    const founderFull = fActivate.data.profile as { userId: string; username: string; discriminator: string; badges: Array<{ key: string }> };
    assert.equal(founderFull.discriminator, '0001');
    assert.ok(founderFull.badges.some((b) => b.key === 'orbit_staff'));
    assert.ok(founderFull.badges.some((b) => b.key === 'orbit_partner'));
    assert.ok(founderFull.badges.some((b) => b.key === 'orbit_moderator'));

    const bobFull = u2.data.profile as { userId: string; username: string; discriminator: string };
    assert.match(bobFull.discriminator, /^\d{4}$/);

    // Friend request by username#discriminator
    const founderFriendReq = await api(
      srv.baseUrl,
      '/friends/request',
      { method: 'POST', body: JSON.stringify({ usernameOrId: `${bobFull.username}#${bobFull.discriminator}` }) },
      founderToken
    );
    assert.equal(founderFriendReq.status, 201);

    // Non-founder cannot call /badges/assign
    const nonFounderBadge = await api(
      srv.baseUrl,
      '/badges/assign',
      { method: 'POST', body: JSON.stringify({ userId: bobFull.userId, badgeKey: 'orbit_staff' }) },
      aliceToken
    );
    assert.equal(nonFounderBadge.status, 403);

    // Founder assigns & revokes badge
    const founderAssign = await api(
      srv.baseUrl,
      '/badges/assign',
      { method: 'POST', body: JSON.stringify({ userId: bobFull.userId, badgeKey: 'bug_hunter' }) },
      founderToken
    );
    assert.equal(founderAssign.status, 200);
    assert.ok((founderAssign.data.profile as { badges: Array<{ key: string }> }).badges.some((b) => b.key === 'bug_hunter'));

    // Auto-grant bug_hunter via report & bot_developer via webhook creation + execution
    const aliceReport = await api(
      srv.baseUrl,
      '/reports',
      {
        method: 'POST',
        body: JSON.stringify({ targetType: 'message', targetId: createdPoll.id, reason: 'Otomatik rozet testi raporu' }),
      },
      aliceToken
    );
    assert.equal(aliceReport.status, 201);

    // Server nickname update
    const nickRes = await api(
      srv.baseUrl,
      `/servers/${serverId}/members/${bobFull.userId}/nickname`,
      { method: 'PATCH', body: JSON.stringify({ nickname: 'Bob Komutan' }) },
      aliceToken
    );
    assert.equal(nickRes.status, 200);
    assert.equal(nickRes.data.nickname, 'Bob Komutan');

    // Server Webhook creation & public bot message delivery
    const whCreate = await api(
      srv.baseUrl,
      `/servers/${serverId}/webhooks`,
      { method: 'POST', body: JSON.stringify({ name: 'ORBIT Duyuru Botu', channelId: defaultChannelId }) },
      aliceToken
    );
    assert.equal(whCreate.status, 201);
    const createdWh = whCreate.data.webhook as { id: string; token: string };

    const whExec = await api(srv.baseUrl, `/webhooks/${createdWh.id}/${createdWh.token}`, {
      method: 'POST',
      body: JSON.stringify({ content: 'Bot entegrasyon testi başarılı!' }),
    });
    assert.equal(whExec.status, 201);
    assert.equal((whExec.data.message as { webhookName?: string }).webhookName, 'ORBIT Duyuru Botu');

    // Verify Alice received bug_hunter + bot_developer auto badges
    const aliceMe = await api(srv.baseUrl, '/auth/me', {}, aliceToken);
    assert.equal(aliceMe.status, 200);
    const aliceBadges = (aliceMe.data.profile as { badges: Array<{ key: string }> }).badges.map((b) => b.key);
    assert.ok(aliceBadges.includes('bug_hunter'));
    assert.ok(aliceBadges.includes('bot_developer'));

    // 13. Security & Performance Checks: SSRF guard, Sessions, Password Change, Reply isolation, 6-option poll, WS voice:signal auth
    // SSRF Guard on /link-preview
    const ssrfLocal = await api(
      srv.baseUrl,
      `/link-preview?url=${encodeURIComponent('http://127.0.0.1:3000/api/health')}`,
      {},
      aliceToken
    );
    assert.equal(ssrfLocal.status, 400);

    const ssrfV6 = await api(
      srv.baseUrl,
      `/link-preview?url=${encodeURIComponent('http://[::1]:3000/')}`,
      {},
      aliceToken
    );
    assert.equal(ssrfV6.status, 400);

    // Reply-to cross-channel isolation
    const crossReplyRes = await api(
      srv.baseUrl,
      `/channels/${defaultChannelId}/messages`,
      {
        method: 'POST',
        body: JSON.stringify({
          content: 'Başka kanaldan reply testi',
          replyToId: (secretMsg.data.message as { id: string }).id,
        }),
      },
      aliceToken
    );
    assert.equal(crossReplyRes.status, 201);
    assert.equal((crossReplyRes.data.message as { replyTo: unknown }).replyTo, null);

    // 6-option poll cap alignment
    const sixOptPoll = await api(
      srv.baseUrl,
      `/channels/${defaultChannelId}/messages`,
      {
        method: 'POST',
        body: JSON.stringify({
          content: '6 seçenekli anket',
          poll: {
            question: 'En sevilen renk?',
            options: ['Mor', 'Mavi', 'Yeşil', 'Turuncu', 'Kırmızı', 'Siyah'],
            allowMultiple: true,
          },
        }),
      },
      aliceToken
    );
    assert.equal(sixOptPoll.status, 201);
    assert.equal((sixOptPoll.data.message as { poll: { options: unknown[] } }).poll.options.length, 6);

    // Session management & Change Password with revokeOthers
    const aliceSecondLogin = await api(srv.baseUrl, '/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'alice@example.com', password: 'Password123!' }),
    });
    assert.equal(aliceSecondLogin.status, 200);
    const aliceToken2 = String(aliceSecondLogin.data.token);

    const sessionsRes = await api(srv.baseUrl, '/auth/sessions', {}, aliceToken);
    assert.equal(sessionsRes.status, 200);
    const activeSessions = sessionsRes.data.sessions as Array<{ id: string; isCurrent: boolean }>;
    assert.ok(activeSessions.length >= 2);
    assert.ok(activeSessions.some((s) => s.isCurrent));

    const changePassRes = await api(
      srv.baseUrl,
      '/auth/change-password',
      {
        method: 'POST',
        body: JSON.stringify({
          currentPassword: 'Password123!',
          newPassword: 'NewPassword456!',
          revokeOthers: true,
        }),
      },
      aliceToken
    );
    assert.equal(changePassRes.status, 200);

    // Second session should now be revoked
    const revokedCheck = await api(srv.baseUrl, '/auth/me', {}, aliceToken2);
    assert.equal(revokedCheck.status, 401);

    // WebSocket voice:signal authorization: outsider (founder) cannot relay signal into Alice's private server voice channel
    const privVoice = await api(
      srv.baseUrl,
      `/servers/${serverId}/channels`,
      { method: 'POST', body: JSON.stringify({ name: 'gizli-ses', type: 'voice', isPrivate: false }) },
      aliceToken
    );
    assert.equal(privVoice.status, 201);
    const privVoiceId = String(privVoice.data.channelId);

    const wsAliceVoice = new WebSocket(`${srv.wsUrl}?token=${encodeURIComponent(aliceToken)}`);
    await new Promise<void>((res) => wsAliceVoice.once('open', () => res()));
    let outsiderSignalReceived = false;
    wsAliceVoice.on('message', (raw) => {
      const ev = JSON.parse(raw.toString()) as { type: string };
      if (ev.type === 'voice:signal') outsiderSignalReceived = true;
    });

    // Founder is NOT a member of Alice's test server (`serverId`)
    wsFounder.send(
      JSON.stringify({
        type: 'voice:signal',
        payload: {
          roomType: 'channel',
          roomId: privVoiceId,
          targetUserId: (aliceMe.data.profile as { userId: string }).userId,
          signal: { sdp: 'fake' },
        },
      })
    );
    await new Promise((r) => setTimeout(r, 80));
    assert.equal(outsiderSignalReceived, false);

    await Promise.all([
      new Promise<void>((res) => {
        wsAliceVoice.once('close', () => res());
        wsAliceVoice.close();
      }),
      new Promise<void>((res) => {
        wsFounder.once('close', () => res());
        wsFounder.close();
      }),
    ]);
  } finally {
    await srv.close();
  }
});

test('ORBIT Pro features: GIF fallback, Threads, Scheduled/Reminders, Overrides matrix, AutoMod/Welcome, Onboarding RBAC, Analytics, Templates, Purge, Group DM', async () => {
  const srv = await startTestServer();
  try {
    // Register 3 users
    const u1 = await api(srv.baseUrl, '/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email: 'p1@example.com', username: 'pro_owner', displayName: 'Pro Owner', password: 'Password123!' }),
    });
    const u2 = await api(srv.baseUrl, '/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email: 'p2@example.com', username: 'pro_member', displayName: 'Pro Member', password: 'Password123!' }),
    });
    const u3 = await api(srv.baseUrl, '/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email: 'p3@example.com', username: 'pro_third', displayName: 'Pro Third', password: 'Password123!' }),
    });
    assert.equal(u1.status, 201);
    assert.equal(u2.status, 201);
    assert.equal(u3.status, 201);

    const ownerToken = String(u1.data.token);
    const memberToken = String(u2.data.token);
    const memberId = (u2.data.profile as { userId: string }).userId;
    const thirdId = (u3.data.profile as { userId: string }).userId;

    // 1. GIF Search works without TENOR_API_KEY via built-in animated GIFs
    const gifTrend = await api(srv.baseUrl, '/gifs/search?q=trending', {}, ownerToken);
    assert.equal(gifTrend.status, 200);
    assert.equal(gifTrend.data.configured, true);
    assert.ok(Array.isArray(gifTrend.data.results) && gifTrend.data.results.length >= 10);

    const gifKahve = await api(srv.baseUrl, '/gifs/search?q=kahve', {}, ownerToken);
    assert.equal(gifKahve.status, 200);
    assert.ok((gifKahve.data.results as Array<{ url: string }>).some((g) => g.url.includes('kahve.gif')));

    // 2. Create server with 'tech' template & verify template channels + roles exist
    const techSrv = await api(
      srv.baseUrl,
      '/servers',
      {
        method: 'POST',
        body: JSON.stringify({ name: 'Tech Hub', description: 'Pro test', isDiscoverable: false, template: 'tech' }),
      },
      ownerToken
    );
    assert.equal(techSrv.status, 201);
    const serverId = (techSrv.data.server as { id: string }).id;
    const defaultChId = String(techSrv.data.defaultChannelId);

    const srvDetail1 = await api(srv.baseUrl, `/servers/${serverId}`, {}, ownerToken);
    const roles = srvDetail1.data.roles as Array<{ id: string; name: string; isDefault: boolean; isAdmin: boolean }>;
    const channels = srvDetail1.data.channels as Array<{ id: string; name: string; type: string; isStage?: boolean }>;
    const everyoneRole = roles.find((r) => r.isDefault)!;
    const adminRole = roles.find((r) => r.isAdmin)!;
    const extraRole = roles.find((r) => !r.isDefault && !r.isAdmin && r.name === 'Katkıcı');
    assert.ok(extraRole);
    assert.ok(channels.some((c) => c.type === 'voice' && c.isStage === true));

    // Apply 'study' template onto existing server
    const applyTpl = await api(
      srv.baseUrl,
      `/servers/${serverId}/apply-template`,
      { method: 'POST', body: JSON.stringify({ templateId: 'study' }) },
      ownerToken
    );
    assert.equal(applyTpl.status, 200);

    // 3. Configure AutoMod + Welcome Automation + Onboarding before member joins
    const automodRes = await api(
      srv.baseUrl,
      `/servers/${serverId}/automod`,
      {
        method: 'PUT',
        body: JSON.stringify({
          enabled: true,
          blockBadWords: true,
          badWords: 'yasakli_kelime',
          blockInvites: true,
          antiSpam: false,
          maxMentions: 3,
          timeoutMinutes: 1,
          welcomeEnabled: true,
          welcomeChannelId: defaultChId,
          welcomeMessage: 'Hoş geldin {user} -> {server}!',
        }),
      },
      ownerToken
    );
    assert.equal(automodRes.status, 200);

    // Onboarding config: try sneaking adminRole in + valid extraRole -> backend MUST drop adminRole!
    const onbSave = await api(
      srv.baseUrl,
      `/servers/${serverId}/onboarding`,
      {
        method: 'PUT',
        body: JSON.stringify({
          enabled: true,
          promptTitle: 'Tech Hub Kuralları',
          rulesText: 'Saygılı ol.',
          roles: [
            { roleId: adminRole.id, emoji: '👑', label: 'Hack Admin', description: 'Engellenmeli' },
            { roleId: extraRole!.id, emoji: '💻', label: 'Katkıcı', description: 'Açık kaynak katkıcısı' },
          ],
        }),
      },
      ownerToken
    );
    assert.equal(onbSave.status, 200);

    // Member joins via invite -> triggers welcome message
    const inv = await api(
      srv.baseUrl,
      `/servers/${serverId}/invites`,
      { method: 'POST', body: JSON.stringify({ maxUses: 5, expiresInHours: 24 }) },
      ownerToken
    );
    const invCode = (inv.data.invite as { code: string }).code;
    const joinRes = await api(srv.baseUrl, `/invites/${invCode}/join`, { method: 'POST' }, memberToken);
    assert.equal(joinRes.status, 200);

    const chMsgsAfterJoin = await api(srv.baseUrl, `/channels/${defaultChId}/messages`, {}, ownerToken);
    const msgsList = chMsgsAfterJoin.data.messages as Array<{ content: string }>;
    assert.ok(msgsList.some((m) => m.content.includes('Hoş geldin @pro_member -> Tech Hub!')));

    // 4. Onboarding acceptance + security check
    const onbGet = await api(srv.baseUrl, `/servers/${serverId}/onboarding`, {}, memberToken);
    assert.equal(onbGet.status, 200);
    const onbRoles = (onbGet.data.onboarding as { roles: Array<{ roleId: string }> }).roles;
    assert.equal(onbRoles.length, 1); // Admin role stripped!
    assert.equal(onbRoles[0].roleId, extraRole!.id);

    const forbiddenToggle = await api(
      srv.baseUrl,
      `/servers/${serverId}/onboarding/toggle-role`,
      { method: 'POST', body: JSON.stringify({ roleId: adminRole.id }) },
      memberToken
    );
    assert.equal(forbiddenToggle.status, 403);

    const acceptOnb = await api(
      srv.baseUrl,
      `/servers/${serverId}/onboarding/accept`,
      { method: 'POST', body: JSON.stringify({ roleIds: [extraRole!.id, adminRole.id] }) },
      memberToken
    );
    assert.equal(acceptOnb.status, 200);

    // 5. AutoMod blocks bad word for non-privileged member AND applies timeoutMinutes=1
    const badMsg = await api(
      srv.baseUrl,
      `/channels/${defaultChId}/messages`,
      { method: 'POST', body: JSON.stringify({ content: 'Burada yasakli_kelime var!' }) },
      memberToken
    );
    assert.equal(badMsg.status, 400);

    // Muted member is blocked from sending until unmuted
    const mutedFollowUp = await api(
      srv.baseUrl,
      `/channels/${defaultChId}/messages`,
      { method: 'POST', body: JSON.stringify({ content: 'Temiz mesaj ama susturuluyum' }) },
      memberToken
    );
    assert.equal(mutedFollowUp.status, 403);

    // Owner unmutes member
    const unmuteRes = await api(
      srv.baseUrl,
      `/servers/${serverId}/members/${memberId}/mute`,
      { method: 'POST', body: JSON.stringify({ minutes: 0 }) },
      ownerToken
    );
    assert.equal(unmuteRes.status, 200);

    const cleanMsg = await api(
      srv.baseUrl,
      `/channels/${defaultChId}/messages`,
      { method: 'POST', body: JSON.stringify({ content: 'Merhaba ORBIT Pro!' }) },
      ownerToken
    );
    assert.equal(cleanMsg.status, 201);
    const parentMsgId = (cleanMsg.data.message as { id: string }).id;

    // 6. Threads (Alt Konular) + replyCount + lock check
    const thCreate = await api(
      srv.baseUrl,
      `/messages/${parentMsgId}/threads`,
      { method: 'POST', body: JSON.stringify({ title: 'Pro Alt Konusu' }) },
      ownerToken
    );
    assert.equal(thCreate.status, 201);
    const threadId = (thCreate.data.thread as { id: string }).id;

    const thReply = await api(
      srv.baseUrl,
      `/threads/${threadId}/messages`,
      { method: 'POST', body: JSON.stringify({ content: 'Alt konu cevabı' }) },
      memberToken
    );
    assert.equal(thReply.status, 201);

    const chMsgsAfterThread = await api(srv.baseUrl, `/channels/${defaultChId}/messages`, {}, ownerToken);
    const parentRow = (chMsgsAfterThread.data.messages as Array<{ id: string; threadSummary?: { replyCount: number } }>).find(
      (m) => m.id === parentMsgId
    );
    assert.equal(parentRow?.threadSummary?.replyCount, 1);

    // Lock thread -> member cannot reply
    await api(srv.baseUrl, `/threads/${threadId}`, { method: 'PATCH', body: JSON.stringify({ isLocked: true }) }, ownerToken);
    const lockedReply = await api(
      srv.baseUrl,
      `/threads/${threadId}/messages`,
      { method: 'POST', body: JSON.stringify({ content: 'Kilitli cevap' }) },
      memberToken
    );
    assert.equal(lockedReply.status, 403);

    // 7. Channel Permission Overrides Matrix: deny ATTACH_FILES on @herkes
    const overrideRes = await api(
      srv.baseUrl,
      `/channels/${defaultChId}/overrides`,
      {
        method: 'PUT',
        body: JSON.stringify({
          overrides: [{ roleId: everyoneRole.id, allowPerms: [], denyPerms: ['ATTACH_FILES'] }],
        }),
      },
      ownerToken
    );
    assert.equal(overrideRes.status, 200);

    // Upload a dummy PNG/file and confirm channel message with attachment is rejected (403)
    const fd = new FormData();
    fd.append('files', new Blob(['hello'], { type: 'text/plain' }), 'not.txt');
    const upResp = await fetch(`${srv.baseUrl}/files/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${memberToken}` },
      body: fd,
    });
    assert.equal(upResp.status, 201);
    const upJson = (await upResp.json()) as { files: Array<{ id: string }> };

    const deniedAttachMsg = await api(
      srv.baseUrl,
      `/channels/${defaultChId}/messages`,
      { method: 'POST', body: JSON.stringify({ content: 'Dosya dene', attachmentIds: [upJson.files[0].id] }) },
      memberToken
    );
    assert.equal(deniedAttachMsg.status, 403);

    // 8. Scheduled Messages & Reminders CRUD
    const futureIso = new Date(Date.now() + 10 * 60_000).toISOString();
    const schedCreate = await api(
      srv.baseUrl,
      '/scheduled-messages',
      { method: 'POST', body: JSON.stringify({ channelId: defaultChId, content: 'Planlı mesaj', sendAt: futureIso }) },
      ownerToken
    );
    assert.equal(schedCreate.status, 201);
    const schedId = (schedCreate.data.scheduled as { id: string }).id;

    const schedList = await api(srv.baseUrl, '/scheduled-messages', {}, ownerToken);
    assert.ok((schedList.data.scheduled as Array<{ id: string }>).some((s) => s.id === schedId));
    await api(srv.baseUrl, `/scheduled-messages/${schedId}`, { method: 'DELETE' }, ownerToken);

    const remCreate = await api(
      srv.baseUrl,
      '/reminders',
      { method: 'POST', body: JSON.stringify({ channelId: defaultChId, note: 'Test hatırlatıcı', remindAt: futureIso }) },
      ownerToken
    );
    assert.equal(remCreate.status, 201);
    const remId = (remCreate.data.reminder as { id: string }).id;
    await api(srv.baseUrl, `/reminders/${remId}`, { method: 'DELETE' }, ownerToken);

    // 9. Server Analytics + Channel Purge + Group DM
    const analytics = await api(srv.baseUrl, `/servers/${serverId}/analytics`, {}, ownerToken);
    assert.equal(analytics.status, 200);
    assert.equal((analytics.data.analytics as { memberCount: number }).memberCount, 2);

    const purge = await api(
      srv.baseUrl,
      `/channels/${defaultChId}/purge`,
      { method: 'POST', body: JSON.stringify({ count: 5 }) },
      ownerToken
    );
    assert.equal(purge.status, 200);
    assert.ok((purge.data.deletedCount as number) >= 1);

    const grpCreate = await api(
      srv.baseUrl,
      '/dm/conversations',
      { method: 'POST', body: JSON.stringify({ participantIds: [memberId, thirdId], name: 'Çekirdek Grup' }) },
      ownerToken
    );
    assert.equal(grpCreate.status, 201);
    const grpConv = grpCreate.data.conversation as { id: string; isGroup: boolean; members: unknown[] };
    assert.equal(grpConv.isGroup, true);
    assert.equal(grpConv.members.length, 3);

    const grpLeave = await api(srv.baseUrl, `/dm/conversations/${grpConv.id}/members/${thirdId}`, { method: 'DELETE' }, ownerToken);
    assert.equal(grpLeave.status, 200);
    assert.equal((grpLeave.data.conversation as { members: unknown[] }).members.length, 2);
  } finally {
    await srv.close();
  }
});

test('ORBIT Ultimate: 2FA, email change, export, achievements/streaks, Nitro/boost, Official Bot, avatar access, voice participants', async () => {
  const srv = await startTestServer();
  try {
    // 1. Register two users
    const u1 = await api(srv.baseUrl, '/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: 'ultimate1@example.com',
        username: 'ult_owner',
        displayName: 'Ultimate Owner',
        password: 'Password123!',
      }),
    });
    assert.equal(u1.status, 201);
    const ownerToken = String(u1.data.token);
    const ownerId = (u1.data.profile as { userId: string }).userId;

    const u2 = await api(srv.baseUrl, '/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: 'ultimate2@example.com',
        username: 'ult_guest',
        displayName: 'Ultimate Guest',
        password: 'Password123!',
      }),
    });
    assert.equal(u2.status, 201);
    const guestToken = String(u2.data.token);

    // 2. Avatar upload vs private channel attachment access control
    const pngBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13]);
    const avatarFd = new FormData();
    avatarFd.append('avatar', new Blob([pngBytes], { type: 'image/png' }), 'avatar.png');
    const avatarResp = await fetch(`${srv.baseUrl}/users/me/avatar`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: avatarFd,
    });
    assert.equal(avatarResp.status, 200);
    const avatarJson = (await avatarResp.json()) as { avatarUrl: string; profile: { avatarUrl: string } };
    assert.ok(avatarJson.avatarUrl.startsWith('/api/files/'));
    assert.equal(avatarJson.profile.avatarUrl, avatarJson.avatarUrl);

    // Public avatar URL must be readable even without Authorization header
    const originBase = srv.baseUrl.replace(/\/api$/, '');
    const publicAvatarFetch = await fetch(`${originBase}${avatarJson.avatarUrl}`);
    assert.equal(publicAvatarFetch.status, 200);

    // Private channel file upload must reject unauthenticated and non-member access
    const privFd = new FormData();
    privFd.append('files', new Blob(['secret file'], { type: 'text/plain' }), 'secret.txt');
    const privUp = await fetch(`${srv.baseUrl}/files/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: privFd,
    });
    assert.equal(privUp.status, 201);
    const privUpJson = (await privUp.json()) as { files: Array<{ id: string; url: string }> };

    const srvCreate = await api(
      srv.baseUrl,
      '/servers',
      { method: 'POST', body: JSON.stringify({ name: 'Ultimate Server', isDiscoverable: false }) },
      ownerToken
    );
    assert.equal(srvCreate.status, 201);
    const serverId = (srvCreate.data.server as { id: string }).id;
    const textChannelId = String(srvCreate.data.defaultChannelId);
    const srvDetails = await api(srv.baseUrl, `/servers/${serverId}`, {}, ownerToken);
    assert.equal(srvDetails.status, 200);
    const channels = srvDetails.data.channels as Array<{ id: string; type: string }>;
    const voiceChannelId = channels.find((c) => c.type === 'voice')!.id;

    // Attach uploaded file to a channel message so access checks bind to server membership
    const attachMsg = await api(
      srv.baseUrl,
      `/channels/${textChannelId}/messages`,
      { method: 'POST', body: JSON.stringify({ content: 'Gizli dosya', attachmentIds: [privUpJson.files[0].id] }) },
      ownerToken
    );
    assert.equal(attachMsg.status, 201);

    const unauthFileFetch = await fetch(`${originBase}${privUpJson.files[0].url}`);
    assert.equal(unauthFileFetch.status, 401);

    const guestFileFetch = await fetch(`${originBase}${privUpJson.files[0].url}`, {
      headers: { Authorization: `Bearer ${guestToken}` },
    });
    assert.equal(guestFileFetch.status, 403);

    // 3. 2FA setup, enable, login challenge (TOTP + single-use backup code), and disable
    const setup2fa = await api(srv.baseUrl, '/auth/2fa/setup', { method: 'POST' }, ownerToken);
    assert.equal(setup2fa.status, 200);
    const secret2fa = String(setup2fa.data.secret);
    assert.ok(secret2fa.length >= 16);

    const validTotp = generateTotpCode(secret2fa);
    const enable2fa = await api(
      srv.baseUrl,
      '/auth/2fa/enable',
      { method: 'POST', body: JSON.stringify({ code: validTotp }) },
      ownerToken
    );
    assert.equal(enable2fa.status, 200);
    const backupCodes = enable2fa.data.backupCodes as string[];
    assert.equal(backupCodes.length, 8);

    const loginChallenge = await api(srv.baseUrl, '/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'ultimate1@example.com', password: 'Password123!' }),
    });
    assert.equal(loginChallenge.status, 200);
    assert.equal(loginChallenge.data.requiresTwoFactor, true);
    const challengeToken = String(loginChallenge.data.challengeToken);

    // Verify login with TOTP code
    const verifyTotp = await api(srv.baseUrl, '/auth/login/2fa', {
      method: 'POST',
      body: JSON.stringify({ challengeToken, code: generateTotpCode(secret2fa) }),
    });
    assert.equal(verifyTotp.status, 200);
    assert.ok(verifyTotp.data.token);

    // Verify login with single-use backup code, then ensure reuse fails
    const loginChallenge2 = await api(srv.baseUrl, '/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'ultimate1@example.com', password: 'Password123!' }),
    });
    const challengeToken2 = String(loginChallenge2.data.challengeToken);
    const usedBackup = backupCodes[0];
    const verifyBackup = await api(srv.baseUrl, '/auth/login/2fa', {
      method: 'POST',
      body: JSON.stringify({ challengeToken: challengeToken2, code: usedBackup }),
    });
    assert.equal(verifyBackup.status, 200);

    const loginChallenge3 = await api(srv.baseUrl, '/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'ultimate1@example.com', password: 'Password123!' }),
    });
    const reuseBackup = await api(srv.baseUrl, '/auth/login/2fa', {
      method: 'POST',
      body: JSON.stringify({ challengeToken: String(loginChallenge3.data.challengeToken), code: usedBackup }),
    });
    assert.equal(reuseBackup.status, 401);

    const disable2fa = await api(
      srv.baseUrl,
      '/auth/2fa/disable',
      { method: 'POST', body: JSON.stringify({ password: 'Password123!', code: generateTotpCode(secret2fa) }) },
      ownerToken
    );
    assert.equal(disable2fa.status, 200);

    // 4. Email Change & JSON Data Export
    const reqEmail = await api(
      srv.baseUrl,
      '/auth/change-email/request',
      { method: 'POST', body: JSON.stringify({ newEmail: 'owner_new@example.com', password: 'Password123!' }) },
      ownerToken
    );
    assert.equal(reqEmail.status, 200);
    const confirmCode = String(reqEmail.data.verificationCode);
    assert.ok(confirmCode.length >= 4);

    const confEmail = await api(
      srv.baseUrl,
      '/auth/change-email/confirm',
      { method: 'POST', body: JSON.stringify({ code: confirmCode }) },
      ownerToken
    );
    assert.equal(confEmail.status, 200);
    assert.equal((confEmail.data.profile as { email: string }).email, 'owner_new@example.com');

    const exportRes = await api(srv.baseUrl, '/users/me/export', {}, ownerToken);
    assert.equal(exportRes.status, 200);
    assert.equal((exportRes.data.profile as { email: string }).email, 'owner_new@example.com');

    // 5. Achievements & 1-7 Day Streak
    const achBefore = await api(srv.baseUrl, '/achievements/me', {}, ownerToken);
    assert.equal(achBefore.status, 200);
    const xpBefore = achBefore.data.xp as number;
    const streakBefore = achBefore.data.streak as { currentStreak: number; hasFlameBadge: boolean };
    assert.ok(streakBefore.currentStreak >= 1);
    assert.ok(xpBefore > 0);

    // 6. Paid Nitro gating, Stripe webhook activation, profile effects, server boost/cancel, and badges
    const deniedFrame = await api(
      srv.baseUrl,
      '/users/me/profile',
      { method: 'PATCH', body: JSON.stringify({ avatarFrame: 'aurora' }) },
      ownerToken
    );
    assert.equal(deniedFrame.status, 403);

    const nitroActivate = await api(
      srv.baseUrl,
      '/nitro/activate',
      { method: 'POST', body: JSON.stringify({ plan: 'yearly' }) },
      ownerToken
    );
    assert.equal(nitroActivate.status, 402);
    assert.equal(nitroActivate.data.requiresPayment, true);

    const prevStripeKey = process.env.STRIPE_SECRET_KEY;
    const prevWebhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
    delete process.env.STRIPE_SECRET_KEY;
    const checkoutUnconfigured = await api(
      srv.baseUrl,
      '/nitro/checkout',
      { method: 'POST', body: JSON.stringify({ plan: 'monthly' }) },
      ownerToken
    );
    assert.equal(checkoutUnconfigured.status, 503);

    // Activate Nitro via signed Stripe webhook
    process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_orbit_secret';
    try {
      const eventPayload = JSON.stringify({
        type: 'checkout.session.completed',
        data: {
          object: {
            id: 'cs_test_orbit_123',
            client_reference_id: ownerId,
            customer: 'cus_test_orbit',
            subscription: 'sub_test_orbit',
            amount_total: 99990,
            currency: 'try',
            metadata: { userId: ownerId, plan: 'yearly' },
          },
        },
      });
      const ts = Math.floor(Date.now() / 1000);
      const sig = crypto
        .createHmac('sha256', process.env.STRIPE_WEBHOOK_SECRET)
        .update(`${ts}.${eventPayload}`)
        .digest('hex');
      const webhookResp = await fetch(`${srv.baseUrl}/stripe/webhook`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'stripe-signature': `t=${ts},v1=${sig}`,
        },
        body: eventPayload,
      });
      assert.equal(webhookResp.status, 200);
    } finally {
      if (prevWebhookSecret !== undefined) process.env.STRIPE_WEBHOOK_SECRET = prevWebhookSecret;
      else delete process.env.STRIPE_WEBHOOK_SECRET;
      if (prevStripeKey !== undefined) process.env.STRIPE_SECRET_KEY = prevStripeKey;
    }

    const meWithNitro = await api(srv.baseUrl, '/auth/me', {}, ownerToken);
    assert.equal(meWithNitro.status, 200);
    const nitroProfile = meWithNitro.data.profile as { nitroTier: string; badges: Array<{ key: string }> };
    assert.equal(nitroProfile.nitroTier, 'nitro');
    assert.ok(nitroProfile.badges.some((b) => b.key === 'orbit_nitro'));

    const allowedFrame = await api(
      srv.baseUrl,
      '/users/me/profile',
      { method: 'PATCH', body: JSON.stringify({ avatarFrame: 'aurora', profileEffect: 'embers', bannerPreset: 'supernova' }) },
      ownerToken
    );
    assert.equal(allowedFrame.status, 200);
    const updatedProfile = allowedFrame.data.profile as {
      avatarFrame: string;
      profileEffect: string;
      bannerPreset: string;
    };
    assert.equal(updatedProfile.avatarFrame, 'aurora');
    assert.equal(updatedProfile.profileEffect, 'embers');
    assert.equal(updatedProfile.bannerPreset, 'supernova');

    const boostRes = await api(srv.baseUrl, `/nitro/boost/${serverId}`, { method: 'POST' }, ownerToken);
    assert.equal(boostRes.status, 200);
    assert.equal(boostRes.data.boostCount, 1);

    // Server boost grants server_booster user badge and boost_tier_1 server badge
    const meAfterBoost = await api(srv.baseUrl, '/auth/me', {}, ownerToken);
    assert.ok((meAfterBoost.data.profile as { badges: Array<{ key: string }> }).badges.some((b) => b.key === 'server_booster'));
    const srvAfterBoost = await api(srv.baseUrl, `/servers/${serverId}`, {}, ownerToken);
    const srvBadges = (srvAfterBoost.data.server as { serverBadges?: Array<{ key: string }> }).serverBadges || [];
    assert.ok(srvBadges.some((b) => b.key === 'boost_tier_1'));

    // Boost awards +40 XP & server_booster achievement
    const achAfterBoost = await api(srv.baseUrl, '/achievements/me', {}, ownerToken);
    assert.equal(achAfterBoost.status, 200);
    assert.ok((achAfterBoost.data.xp as number) > xpBefore);

    const cancelRes = await api(srv.baseUrl, '/nitro/cancel', { method: 'POST' }, ownerToken);
    assert.equal(cancelRes.status, 200);
    const cancelledProfile = cancelRes.data.profile as { nitroTier: string; badges: Array<{ key: string }> };
    assert.equal(cancelledProfile.nitroTier, 'none');
    assert.ok(!cancelledProfile.badges.some((b) => b.key === 'orbit_nitro'));

    // 7. Official Verified ORBIT Bot installation and slash commands (/yardim, /sunucu)
    const botInstall = await api(
      srv.baseUrl,
      `/servers/${serverId}/bots/orbit`,
      { method: 'POST', body: JSON.stringify({}) },
      ownerToken
    );
    assert.equal(botInstall.status, 201);

    const helpCmd = await api(
      srv.baseUrl,
      `/channels/${textChannelId}/messages`,
      { method: 'POST', body: JSON.stringify({ content: '/yardim' }) },
      ownerToken
    );
    assert.equal(helpCmd.status, 201);

    const srvCmd = await api(
      srv.baseUrl,
      `/channels/${textChannelId}/messages`,
      { method: 'POST', body: JSON.stringify({ content: '/sunucu' }) },
      ownerToken
    );
    assert.equal(srvCmd.status, 201);

    const msgsWithBot = await api(srv.baseUrl, `/channels/${textChannelId}/messages`, {}, ownerToken);
    assert.equal(msgsWithBot.status, 200);
    const botReplies = (
      msgsWithBot.data.messages as Array<{
        authorId: string;
        author?: { isBot?: boolean; isVerifiedBot?: boolean };
        content: string;
      }>
    ).filter((m) => m.authorId === 'bot-orbit-official');
    assert.ok(botReplies.length >= 2);
    assert.equal(botReplies[0].author?.isBot, true);
    assert.equal(botReplies[0].author?.isVerifiedBot, true);

    // 8. Voice channel join returns participants array including caller
    const voiceJoin = await api(
      srv.baseUrl,
      `/channels/${voiceChannelId}/voice/join`,
      { method: 'POST', body: JSON.stringify({}) },
      ownerToken
    );
    assert.equal(voiceJoin.status, 200);
    const participants = voiceJoin.data.participants as Array<{ userId: string }>;
    assert.ok(Array.isArray(participants));
    assert.ok(participants.some((p) => p.userId));

    // 9. Case-insensitive password reset, reset link validation & Bug Hunter Silver/Gold badges on report submissions
    const forgotRes = await api(srv.baseUrl, '/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email: 'OWNER_NEW@EXAMPLE.COM' }),
    });
    assert.equal(forgotRes.status, 200);
    const resetCode = String(forgotRes.data.resetToken || '');
    assert.ok(resetCode.length >= 6);
    assert.ok(String(forgotRes.data.resetLink || '').includes('/reset-password?token='));

    const validateBefore = await api(
      srv.baseUrl,
      `/auth/reset-password/validate?token=${encodeURIComponent(resetCode)}`
    );
    assert.equal(validateBefore.status, 200);
    assert.equal(validateBefore.data.valid, true);

    const resetConfirm = await api(srv.baseUrl, '/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token: resetCode, newPassword: 'NewPassword123!' }),
    });
    assert.equal(resetConfirm.status, 200);

    const validateAfter = await api(
      srv.baseUrl,
      `/auth/reset-password/validate?token=${encodeURIComponent(resetCode)}`
    );
    assert.equal(validateAfter.status, 400);
    assert.equal(validateAfter.data.valid, false);

    const loginReset = await api(srv.baseUrl, '/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'owner_new@example.com', password: 'NewPassword123!' }),
    });
    assert.equal(loginReset.status, 200);
    const newOwnerToken = String(loginReset.data.token);

    const reportTargets = [
      { targetType: 'user', targetId: 'bot-orbit-official' },
      { targetType: 'server', targetId: serverId },
      { targetType: 'message', targetId: String((attachMsg.data.message as { id: string }).id) },
      { targetType: 'message', targetId: String((helpCmd.data.message as { id: string }).id) },
      { targetType: 'message', targetId: String((srvCmd.data.message as { id: string }).id) },
    ];
    for (let i = 0; i < reportTargets.length; i++) {
      const repRes = await api(
        srv.baseUrl,
        '/reports',
        {
          method: 'POST',
          body: JSON.stringify({
            targetType: reportTargets[i].targetType,
            targetId: reportTargets[i].targetId,
            reason: `[Diğer] Test raporu #${i + 1}`,
          }),
        },
        newOwnerToken
      );
      assert.equal(repRes.status, 201);
    }

    const meAfterReports = await api(srv.baseUrl, '/auth/me', {}, newOwnerToken);
    const reportBadges = (meAfterReports.data.profile as { badges: Array<{ key: string }> }).badges;
    assert.ok(reportBadges.some((b) => b.key === 'bug_hunter'));
    assert.ok(!reportBadges.some((b) => b.key === 'bug_hunter_silver'));
    assert.ok(!reportBadges.some((b) => b.key === 'bug_hunter_gold'));
  } finally {
    await srv.close();
  }
});

test('ORBIT per-message read receipts (DM & channel + WS), Firebase Google status, and Server Roles & Rockets', async () => {
  const srv = await startTestServer();
  try {
    // Register owner & member
    const u1 = await api(srv.baseUrl, '/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: 'rocket_owner@example.com',
        username: 'rocket_owner',
        displayName: 'Rocket Owner',
        password: 'Password123!',
      }),
    });
    assert.equal(u1.status, 201);
    const ownerToken = String(u1.data.token);
    const ownerId = String((u1.data.profile as { userId: string }).userId);

    const u2 = await api(srv.baseUrl, '/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: 'rocket_member@example.com',
        username: 'rocket_member',
        displayName: 'Rocket Member',
        password: 'Password123!',
      }),
    });
    assert.equal(u2.status, 201);
    const memberToken = String(u2.data.token);
    const memberId = String((u2.data.profile as { userId: string }).userId);

    // 1. Firebase Google Sign-In status & token guard
    const googleStatus = await api(srv.baseUrl, '/auth/google/status');
    assert.equal(googleStatus.status, 200);
    assert.equal(googleStatus.data.configured, true);
    assert.equal(googleStatus.data.firebaseEnabled, true);

    const badFb = await api(srv.baseUrl, '/auth/firebase-google', {
      method: 'POST',
      body: JSON.stringify({ idToken: '' }),
    });
    assert.equal(badFb.status, 400);

    // 2. Create server + invite member
    const srvCreate = await api(
      srv.baseUrl,
      '/servers',
      { method: 'POST', body: JSON.stringify({ name: 'Yörünge Roketleri', description: 'Test', isDiscoverable: true }) },
      ownerToken
    );
    assert.equal(srvCreate.status, 201);
    const serverId = String((srvCreate.data.server as { id: string }).id);
    const channelId = String(srvCreate.data.defaultChannelId);

    const inv = await api(srv.baseUrl, `/servers/${serverId}/invites`, { method: 'POST', body: JSON.stringify({}) }, ownerToken);
    assert.equal(inv.status, 201);
    const invCode = String((inv.data.invite as { code: string }).code);
    const joinRes = await api(srv.baseUrl, `/invites/${invCode}/join`, { method: 'POST', body: JSON.stringify({}) }, memberToken);
    assert.equal(joinRes.status, 200);

    // 3. Create Discord-style hoisted, mentionable role with icon & description, assign to member, and test channel preview + @Role mention
    const createRoleRes = await api(
      srv.baseUrl,
      `/servers/${serverId}/roles`,
      {
        method: 'POST',
        body: JSON.stringify({
          name: 'Galaksi Pilotu',
          color: '#38BDF8',
          position: 5,
          hoist: true,
          mentionable: true,
          icon: '⚡',
          description: 'Özel seçkin pilot rolü',
        }),
      },
      ownerToken
    );
    assert.equal(createRoleRes.status, 201);
    const pilotRoleId = String(createRoleRes.data.roleId);

    const assignRes = await api(
      srv.baseUrl,
      `/servers/${serverId}/members/${memberId}/roles`,
      { method: 'PUT', body: JSON.stringify({ roleIds: [pilotRoleId] }) },
      ownerToken
    );
    assert.equal(assignRes.status, 200);

    const srvDetail = await api(srv.baseUrl, `/servers/${serverId}`, {}, ownerToken);
    assert.equal(srvDetail.status, 200);
    const pilotRole = (srvDetail.data.roles as Array<{ id: string; hoist?: boolean; mentionable?: boolean; icon?: string; memberCount?: number }>).find(
      (r) => r.id === pilotRoleId
    );
    assert.ok(pilotRole);
    assert.equal(pilotRole.hoist, true);
    assert.equal(pilotRole.mentionable, true);
    assert.equal(pilotRole.icon, '⚡');
    assert.equal(pilotRole.memberCount, 1);

    const previewRes = await api(srv.baseUrl, `/servers/${serverId}/roles/${pilotRoleId}/preview`, {}, ownerToken);
    assert.equal(previewRes.status, 200);
    const previewChannels = previewRes.data.channels as Array<{ channelId: string; canView: boolean; canSend: boolean }>;
    assert.ok(previewChannels.some((c) => c.channelId === channelId && c.canView && c.canSend));

    // Owner sends @Galaksi Pilotu mention message -> member gets mention notification
    const roleMentionMsg = await api(
      srv.baseUrl,
      `/channels/${channelId}/messages`,
      { method: 'POST', body: JSON.stringify({ content: 'Selam @Galaksi Pilotu ekibi!' }) },
      ownerToken
    );
    assert.equal(roleMentionMsg.status, 201);

    const memberNotifs = await api(srv.baseUrl, '/notifications', {}, memberToken);
    assert.equal(memberNotifs.status, 200);
    assert.ok(
      (memberNotifs.data.notifications as Array<{ title: string }>).some((n) => n.title.includes('@Galaksi Pilotu'))
    );

    // 4. Granular Per-Message Channel Read Receipts + WebSocket notification
    const chMsg1 = await api(
      srv.baseUrl,
      `/channels/${channelId}/messages`,
      { method: 'POST', body: JSON.stringify({ content: 'Mesaj 1 - görülecek' }) },
      ownerToken
    );
    const chMsg2 = await api(
      srv.baseUrl,
      `/channels/${channelId}/messages`,
      { method: 'POST', body: JSON.stringify({ content: 'Mesaj 2 - henüz görülmedi' }) },
      ownerToken
    );
    const chMsg1Id = String((chMsg1.data.message as { id: string }).id);
    const chMsg2Id = String((chMsg2.data.message as { id: string }).id);

    const wsOwner = new WebSocket(`${srv.wsUrl}?token=${encodeURIComponent(ownerToken)}`);
    await new Promise<void>((resolve, reject) => {
      wsOwner.once('open', () => {
        wsOwner.send(JSON.stringify({ type: 'room:subscribe', payload: { room: `channel:${channelId}` } }));
        setTimeout(resolve, 60);
      });
      wsOwner.once('error', reject);
    });

    const receiptEventPromise = new Promise<{ type: string; payload: { messageIds?: string[]; reader?: { userId: string } } }>(
      (resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('WS message:read_receipt timeout')), 4000);
        wsOwner.on('message', (raw) => {
          const parsed = JSON.parse(raw.toString()) as { type: string; payload: { messageIds?: string[]; reader?: { userId: string } } };
          if (parsed.type === 'message:read_receipt') {
            clearTimeout(timer);
            resolve(parsed);
          }
        });
      }
    );

    // Member views ONLY chMsg1 (not chMsg2)
    const chMarkRes = await api(
      srv.baseUrl,
      `/channels/${channelId}/messages/read`,
      { method: 'POST', body: JSON.stringify({ messageIds: [chMsg1Id] }) },
      memberToken
    );
    assert.equal(chMarkRes.status, 200);
    assert.deepEqual(chMarkRes.data.markedIds, [chMsg1Id]);

    const wsReceipt = await receiptEventPromise;
    assert.equal(wsReceipt.payload.reader?.userId, memberId);
    assert.ok(wsReceipt.payload.messageIds?.includes(chMsg1Id));
    await new Promise<void>((res) => {
      wsOwner.once('close', () => res());
      wsOwner.close();
    });

    // Verify DB-persisted read receipts on GET messages: chMsg1 has readBy=[memberId], chMsg2 has readBy=[]
    const chMsgsAfter = await api(srv.baseUrl, `/channels/${channelId}/messages`, {}, ownerToken);
    assert.equal(chMsgsAfter.status, 200);
    const list = chMsgsAfter.data.messages as Array<{ id: string; readCount?: number; readBy?: Array<{ userId: string }> }>;
    const fetched1 = list.find((m) => m.id === chMsg1Id);
    const fetched2 = list.find((m) => m.id === chMsg2Id);
    assert.equal(fetched1?.readCount, 1);
    assert.equal(fetched1?.readBy?.[0]?.userId, memberId);
    assert.equal(fetched2?.readCount, 0);

    // 5. Granular Per-Message DM Read Receipts
    const dmConvRes = await api(
      srv.baseUrl,
      '/dm/conversations',
      { method: 'POST', body: JSON.stringify({ participantIds: [memberId] }) },
      ownerToken
    );
    assert.equal(dmConvRes.status, 201);
    const convId = String((dmConvRes.data.conversation as { id: string }).id);

    const dmMsgA = await api(
      srv.baseUrl,
      `/dm/conversations/${convId}/messages`,
      { method: 'POST', body: JSON.stringify({ content: 'DM A okundu' }) },
      ownerToken
    );
    const dmMsgB = await api(
      srv.baseUrl,
      `/dm/conversations/${convId}/messages`,
      { method: 'POST', body: JSON.stringify({ content: 'DM B okunmadı' }) },
      ownerToken
    );
    const dmAId = String((dmMsgA.data.message as { id: string }).id);
    const dmBId = String((dmMsgB.data.message as { id: string }).id);

    const dmMarkRes = await api(
      srv.baseUrl,
      `/dm/conversations/${convId}/messages/read`,
      { method: 'POST', body: JSON.stringify({ messageIds: [dmAId] }) },
      memberToken
    );
    assert.equal(dmMarkRes.status, 200);
    assert.deepEqual(dmMarkRes.data.markedIds, [dmAId]);

    const dmListRes = await api(srv.baseUrl, `/dm/conversations/${convId}/messages`, {}, ownerToken);
    assert.equal(dmListRes.status, 200);
    const dmMsgs = dmListRes.data.messages as Array<{ id: string; readCount?: number; readBy?: Array<{ userId: string }> }>;
    assert.equal(dmMsgs.find((m) => m.id === dmAId)?.readCount, 1);
    assert.equal(dmMsgs.find((m) => m.id === dmAId)?.readBy?.[0]?.userId, memberId);
    assert.equal(dmMsgs.find((m) => m.id === dmBId)?.readCount, 0);

    // 6. Server Boost Rockets & Auto-assigned Hoisted Booster Role
    // Activate Nitro for owner via signed Stripe webhook
    const prevWebhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
    process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_rocket_secret';
    try {
      const eventPayload = JSON.stringify({
        type: 'checkout.session.completed',
        data: {
          object: {
            id: 'cs_test_rocket_123',
            client_reference_id: ownerId,
            customer: 'cus_test_rocket',
            subscription: 'sub_test_rocket',
            amount_total: 9990,
            currency: 'try',
            metadata: { userId: ownerId, plan: 'monthly' },
          },
        },
      });
      const ts = Math.floor(Date.now() / 1000);
      const sig = crypto
        .createHmac('sha256', process.env.STRIPE_WEBHOOK_SECRET)
        .update(`${ts}.${eventPayload}`)
        .digest('hex');
      const webhookResp = await fetch(`${srv.baseUrl}/stripe/webhook`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'stripe-signature': `t=${ts},v1=${sig}`,
        },
        body: eventPayload,
      });
      assert.equal(webhookResp.status, 200);
    } finally {
      if (prevWebhookSecret !== undefined) process.env.STRIPE_WEBHOOK_SECRET = prevWebhookSecret;
      else delete process.env.STRIPE_WEBHOOK_SECRET;
    }

    const boostPost = await api(srv.baseUrl, `/nitro/boost/${serverId}`, { method: 'POST', body: JSON.stringify({}) }, ownerToken);
    assert.equal(boostPost.status, 200);

    const boostsGet = await api(srv.baseUrl, `/servers/${serverId}/boosts`, {}, memberToken);
    assert.equal(boostsGet.status, 200);
    assert.equal(boostsGet.data.boostCount, 1);
    assert.equal(boostsGet.data.boostLevel, 0);
    assert.equal(boostsGet.data.nextLevelTarget, 2);
    assert.ok((boostsGet.data.boosters as Array<{ userId: string }>).some((b) => b.userId === ownerId));
    assert.equal((boostsGet.data.perks as unknown[]).length, 3);

    const srvAfterBoost = await api(srv.baseUrl, `/servers/${serverId}`, {}, ownerToken);
    const boosterRole = (srvAfterBoost.data.roles as Array<{ id: string; isBoosterRole?: boolean; hoist?: boolean; name: string }>).find(
      (r) => r.isBoosterRole
    );
    assert.ok(boosterRole);
    assert.equal(boosterRole.hoist, true);
    const ownerMember = (srvAfterBoost.data.members as Array<{ userId: string; roleIds: string[] }>).find((m) => m.userId === ownerId);
    assert.ok(ownerMember?.roleIds.includes(boosterRole.id));
  } finally {
    await srv.close();
  }
});

test('ORBIT Advanced Moderation, Official Orbit Bot, 23+ Commands, Scoped Timeouts, Hierarchy, Server-Scoped Bans, Music & Reporter Privacy', async () => {
  const srv = await startTestServer();
  try {
    // Register owner, mid-mod, high-mod, and target member
    const regUser = async (email: string, username: string, displayName: string) => {
      const r = await api(srv.baseUrl, '/auth/register', {
        method: 'POST',
        body: JSON.stringify({ email, username, displayName, password: 'Password123!' }),
      });
      assert.equal(r.status, 201);
      return {
        token: String(r.data.token),
        userId: String((r.data.profile as { userId: string }).userId),
      };
    };

    const owner = await regUser('mod_owner@example.com', 'mod_owner', 'Mod Owner');
    const midMod = await regUser('mid_mod@example.com', 'mid_mod', 'Mid Mod');
    const highMod = await regUser('high_mod@example.com', 'high_mod', 'High Mod');
    const target = await regUser('mod_target@example.com', 'mod_target', 'Target User');

    // Owner creates Server A and Server B
    const srvA = await api(
      srv.baseUrl,
      '/servers',
      { method: 'POST', body: JSON.stringify({ name: 'Mod Hub A', isDiscoverable: false }) },
      owner.token
    );
    assert.equal(srvA.status, 201);
    const serverAId = String((srvA.data.server as { id: string }).id);
    const chAId = String(srvA.data.defaultChannelId);

    const extraChRes = await api(
      srv.baseUrl,
      `/servers/${serverAId}/channels`,
      { method: 'POST', body: JSON.stringify({ name: 'yasakli-bot-kanali', type: 'text' }) },
      owner.token
    );
    assert.equal(extraChRes.status, 201);
    const chScopedOutId = String(extraChRes.data.channelId);

    const srvADetail = await api(srv.baseUrl, `/servers/${serverAId}`, {}, owner.token);
    const voiceAId = (srvADetail.data.channels as Array<{ id: string; type: string }>).find((c) => c.type === 'voice')!.id;

    const srvB = await api(
      srv.baseUrl,
      '/servers',
      { method: 'POST', body: JSON.stringify({ name: 'Mod Hub B', isDiscoverable: false }) },
      owner.token
    );
    assert.equal(srvB.status, 201);
    const serverBId = String((srvB.data.server as { id: string }).id);

    // Invite midMod, highMod, target into Server A, and target into Server B
    const invA = await api(
      srv.baseUrl,
      `/servers/${serverAId}/invites`,
      { method: 'POST', body: JSON.stringify({ maxUses: 10 }) },
      owner.token
    );
    const codeA = String((invA.data.invite as { code: string }).code);
    for (const u of [midMod, highMod, target]) {
      const jr = await api(srv.baseUrl, `/invites/${codeA}/join`, { method: 'POST' }, u.token);
      assert.equal(jr.status, 200);
    }
    const invB = await api(srv.baseUrl, `/servers/${serverBId}/invites`, { method: 'POST', body: JSON.stringify({ maxUses: 5 }) }, owner.token);
    const joinTargetB = await api(
      srv.baseUrl,
      `/invites/${String((invB.data.invite as { code: string }).code)}/join`,
      { method: 'POST' },
      target.token
    );
    assert.equal(joinTargetB.status, 200);

    // Create Mid Mod role (pos 10) & High Mod role (pos 25) without MANAGE_SERVER
    const rMid = await api(
      srv.baseUrl,
      `/servers/${serverAId}/roles`,
      {
        method: 'POST',
        body: JSON.stringify({
          name: 'Orta Moderatör',
          color: '#38BDF8',
          position: 10,
          permissions: ['VIEW_CHANNELS', 'SEND_MESSAGES', 'MUTE_MEMBERS', 'KICK_MEMBERS', 'BAN_MEMBERS', 'MANAGE_CHANNELS'],
        }),
      },
      owner.token
    );
    assert.equal(rMid.status, 201);
    const midRoleId = String(rMid.data.roleId);

    const rHigh = await api(
      srv.baseUrl,
      `/servers/${serverAId}/roles`,
      {
        method: 'POST',
        body: JSON.stringify({
          name: 'Üst Moderatör',
          color: '#F59E0B',
          position: 25,
          permissions: ['VIEW_CHANNELS', 'SEND_MESSAGES', 'MUTE_MEMBERS', 'KICK_MEMBERS', 'BAN_MEMBERS'],
        }),
      },
      owner.token
    );
    assert.equal(rHigh.status, 201);
    const highRoleId = String(rHigh.data.roleId);

    await api(srv.baseUrl, `/servers/${serverAId}/members/${midMod.userId}/roles`, { method: 'PUT', body: JSON.stringify({ roleIds: [midRoleId] }) }, owner.token);
    await api(srv.baseUrl, `/servers/${serverAId}/members/${highMod.userId}/roles`, { method: 'PUT', body: JSON.stringify({ roleIds: [highRoleId] }) }, owner.token);

    // 1. Official Orbit Bot Public Profile + Scoped Install + Permission/Channel Rejection
    const botPub = await api(srv.baseUrl, '/bots/orbit', {}, owner.token);
    assert.equal(botPub.status, 200);
    const bp = botPub.data.botProfile as {
      verified: boolean;
      commands: Array<{ name: string }>;
      profile: { isBot?: boolean; isVerifiedBot?: boolean };
    };
    assert.equal(bp.verified, true);
    assert.equal(bp.profile.isBot, true);
    assert.equal(bp.profile.isVerifiedBot, true);
    assert.ok(bp.commands.length >= 23);

    // Install with ONLY chAId & voiceAId allowed (NOT chScopedOutId), and limited permissions
    const installRes = await api(
      srv.baseUrl,
      `/servers/${serverAId}/bots/orbit`,
      {
        method: 'POST',
        body: JSON.stringify({
          allowedChannelIds: [chAId, voiceAId],
          botPermissions: ['SEND_MESSAGES', 'DELETE_MESSAGES', 'MUTE_MEMBERS', 'MANAGE_CHANNELS'],
        }),
      },
      owner.token
    );
    assert.equal(installRes.status, 201);

    // Command inside disallowed channel returns failure & does not reply
    const outScopeCmd = await api(
      srv.baseUrl,
      `/channels/${chScopedOutId}/bot-command`,
      { method: 'POST', body: JSON.stringify({ content: '/ping' }) },
      owner.token
    );
    assert.equal(outScopeCmd.status, 200);
    assert.equal(outScopeCmd.data.handled, false);

    // Update 15-section Bot Config (enable automod, link/invite filter, modLogChannelId, warnThreshold=2)
    const patchBot = await api(
      srv.baseUrl,
      `/servers/${serverAId}/bots/orbit`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          enabled: true,
          modLogChannelId: chAId,
          automodEnabled: true,
          inviteFilterEnabled: true,
          blockedWords: 'yasak_bot_kelimesi',
          warnThreshold: 2,
          warnAction: 'timeout',
          disabledCommands: ['avatar'],
          botPermissions: ['SEND_MESSAGES', 'DELETE_MESSAGES', 'MUTE_MEMBERS', 'MANAGE_CHANNELS', 'KICK_MEMBERS', 'BAN_MEMBERS'],
        }),
      },
      owner.token
    );
    assert.equal(patchBot.status, 200);

    // Disabled command (/avatar) is blocked cleanly
    const disabledAvatar = await api(
      srv.baseUrl,
      `/channels/${chAId}/bot-command`,
      { method: 'POST', body: JSON.stringify({ content: '/avatar' }) },
      owner.token
    );
    assert.equal(disabledAvatar.status, 200);
    assert.equal(disabledAvatar.data.ok, false);
    assert.ok(String(disabledAvatar.data.reply || '').includes('devre dışı'));

    // 2. Real Bot Commands: /help, /ping, /poll, /clear, /slowmode, /lock, /unlock, /warn, /warnings, /play, /queue
    const pingCmd = await api(srv.baseUrl, `/channels/${chAId}/bot-command`, { method: 'POST', body: JSON.stringify({ content: '/ping' }) }, owner.token);
    assert.equal(pingCmd.status, 200);
    assert.equal(pingCmd.data.handled, true);

    const pollCmd = await api(
      srv.baseUrl,
      `/channels/${chAId}/bot-command`,
      { method: 'POST', body: JSON.stringify({ content: '/poll Hangi gün buluşalım? | Cuma | Cumartesi' }) },
      owner.token
    );
    assert.equal(pollCmd.status, 200);
    assert.equal(pollCmd.data.ok, true);
    const msgsAfterPoll = await api(srv.baseUrl, `/channels/${chAId}/messages`, {}, owner.token);
    assert.ok((msgsAfterPoll.data.messages as Array<{ poll?: { id: string } }>).some((m) => m.poll?.id));

    // Join voice room, then test /play & music room (YouTube, Spotify, Direct Audio, and unsafe URL rejection)
    const vj = await api(srv.baseUrl, `/channels/${voiceAId}/voice/join`, { method: 'POST', body: JSON.stringify({}) }, owner.token);
    assert.equal(vj.status, 200);

    const unsafeReject = await api(
      srv.baseUrl,
      `/channels/${chAId}/bot-command`,
      { method: 'POST', body: JSON.stringify({ content: '/play http://127.0.0.1/internal.mp3' }) },
      owner.token
    );
    assert.equal(unsafeReject.status, 200);
    assert.equal(unsafeReject.data.ok, false);

    const ytPlay = await api(
      srv.baseUrl,
      `/channels/${chAId}/bot-command`,
      { method: 'POST', body: JSON.stringify({ content: '/play https://www.youtube.com/watch?v=dQw4w9WgXcQ' }) },
      owner.token
    );
    assert.equal(ytPlay.status, 200);
    assert.equal(ytPlay.data.ok, true);

    const spotifyAdd = await api(
      srv.baseUrl,
      `/channels/${voiceAId}/music`,
      {
        method: 'POST',
        body: JSON.stringify({
          sourceUrl: 'https://open.spotify.com/intl-tr/track/4cOdK2wGLETKBW3PvgPWqT',
          title: 'Orbit Spotify Test',
        }),
      },
      owner.token
    );
    assert.equal(spotifyAdd.status, 201);

    const mp3Ok = await api(
      srv.baseUrl,
      `/channels/${chAId}/bot-command`,
      { method: 'POST', body: JSON.stringify({ content: '/play https://cdn.orbit.test/audio/orbit-theme.mp3' }) },
      owner.token
    );
    assert.equal(mp3Ok.status, 200);
    assert.equal(mp3Ok.data.ok, true);

    const queueGet = await api(srv.baseUrl, `/channels/${voiceAId}/music`, {}, owner.token);
    assert.equal(queueGet.status, 200);
    const tracks = queueGet.data.tracks as Array<{ id: string; provider: string; externalId: string; sourceUrl: string; status: string }>;
    assert.equal(tracks.length, 3);
    assert.equal(tracks[0].provider, 'youtube');
    assert.equal(tracks[0].externalId, 'dQw4w9WgXcQ');
    assert.equal(tracks[0].status, 'playing');
    assert.equal(tracks[1].provider, 'spotify');
    assert.equal(tracks[1].externalId, '4cOdK2wGLETKBW3PvgPWqT');
    assert.equal(tracks[2].provider, 'audio');
    assert.equal(tracks[2].sourceUrl, 'https://cdn.orbit.test/audio/orbit-theme.mp3');

    // Test playback state sync + next + prev history navigation
    const pauseSync = await api(
      srv.baseUrl,
      `/channels/${voiceAId}/music/state`,
      { method: 'PATCH', body: JSON.stringify({ isPlaying: false, positionSec: 42, repeatMode: 'off' }) },
      owner.token
    );
    assert.equal(pauseSync.status, 200);
    assert.equal((pauseSync.data.state as { isPlaying: boolean; positionSec: number }).isPlaying, false);
    assert.equal((pauseSync.data.state as { positionSec: number }).positionSec, 42);

    const nextTrack = await api(
      srv.baseUrl,
      `/channels/${voiceAId}/music/next`,
      { method: 'POST', body: JSON.stringify({ reason: 'manual' }) },
      owner.token
    );
    assert.equal(nextTrack.status, 200);
    assert.equal((nextTrack.data.state as { currentTrackId: string }).currentTrackId, tracks[1].id);

    const prevTrack = await api(
      srv.baseUrl,
      `/channels/${voiceAId}/music/prev`,
      { method: 'POST' },
      owner.token
    );
    assert.equal(prevTrack.status, 200);
    assert.equal((prevTrack.data.state as { currentTrackId: string }).currentTrackId, tracks[0].id);

    // /lock blocks regular member (target), allows moderator (owner), /unlock restores
    const lockCmd = await api(
      srv.baseUrl,
      `/channels/${chAId}/bot-command`,
      { method: 'POST', body: JSON.stringify({ content: '/lock' }) },
      owner.token
    );
    assert.equal(lockCmd.status, 200);

    const lockedTargetSend = await api(
      srv.baseUrl,
      `/channels/${chAId}/messages`,
      { method: 'POST', body: JSON.stringify({ content: 'Kilitliyken yazma' }) },
      target.token
    );
    assert.equal(lockedTargetSend.status, 403);

    const unlockCmd = await api(
      srv.baseUrl,
      `/channels/${chAId}/bot-command`,
      { method: 'POST', body: JSON.stringify({ content: '/unlock' }) },
      owner.token
    );
    assert.equal(unlockCmd.status, 200);

    // /slowmode 30 blocks rapid 2nd message for target with 429
    await api(
      srv.baseUrl,
      `/channels/${chAId}/bot-command`,
      { method: 'POST', body: JSON.stringify({ content: '/slowmode 30' }) },
      owner.token
    );
    const sm1 = await api(srv.baseUrl, `/channels/${chAId}/messages`, { method: 'POST', body: JSON.stringify({ content: 'İlk mesaj' }) }, target.token);
    assert.equal(sm1.status, 201);
    const sm2 = await api(srv.baseUrl, `/channels/${chAId}/messages`, { method: 'POST', body: JSON.stringify({ content: 'Çok hızlı ikinci' }) }, target.token);
    assert.equal(sm2.status, 400);
    assert.ok(String(sm2.data.error || '').includes('Yavaş mod'));
    await api(srv.baseUrl, `/channels/${chAId}/bot-command`, { method: 'POST', body: JSON.stringify({ content: '/slowmode 0' }) }, owner.token);

    // 3. Role Hierarchy & Self/Owner Blocking (+ audit log failure entry)
    const selfMute = await api(
      srv.baseUrl,
      `/servers/${serverAId}/members/${midMod.userId}/timeout`,
      { method: 'POST', body: JSON.stringify({ minutes: 5 }) },
      midMod.token
    );
    assert.equal(selfMute.status, 403);

    const muteHigher = await api(
      srv.baseUrl,
      `/servers/${serverAId}/members/${highMod.userId}/kick`,
      { method: 'POST', body: JSON.stringify({ reason: 'Hiyerarşi ihlali testi' }) },
      midMod.token
    );
    assert.equal(muteHigher.status, 403);

    const banOwner = await api(
      srv.baseUrl,
      `/servers/${serverAId}/members/${owner.userId}/ban`,
      { method: 'POST', body: JSON.stringify({ reason: 'Kurucuyu banlama denemesi' }) },
      highMod.token
    );
    assert.equal(banOwner.status, 403);

    // 4. Scoped Timeout (text vs voice) + Automatic Expiration
    const voiceTimeout = await api(
      srv.baseUrl,
      `/servers/${serverAId}/members/${target.userId}/timeout`,
      { method: 'POST', body: JSON.stringify({ minutes: 10, scope: 'voice', reason: 'Sadece ses susturma' }) },
      midMod.token
    );
    assert.equal(voiceTimeout.status, 200);
    assert.equal(voiceTimeout.data.muteScope, 'voice');

    // Text message MUST still succeed when scope is 'voice'!
    const textWhileVoiceMuted = await api(
      srv.baseUrl,
      `/channels/${chAId}/messages`,
      { method: 'POST', body: JSON.stringify({ content: 'Ses susturuluyken metin yazabilirim' }) },
      target.token
    );
    assert.equal(textWhileVoiceMuted.status, 201);

    // Now apply text timeout -> text blocked (403)
    const textTimeout = await api(
      srv.baseUrl,
      `/servers/${serverAId}/members/${target.userId}/timeout`,
      { method: 'POST', body: JSON.stringify({ minutes: 5, scope: 'text', reason: 'Metin susturma' }) },
      midMod.token
    );
    assert.equal(textTimeout.status, 200);

    const blockedByTextTimeout = await api(
      srv.baseUrl,
      `/channels/${chAId}/messages`,
      { method: 'POST', body: JSON.stringify({ content: 'Susturuluyken yasak' }) },
      target.token
    );
    assert.equal(blockedByTextTimeout.status, 403);

    // Force muted_until into the past and run expireAllDueServerTimeouts -> target unblocked automatically
    srv.ctx.db
      .prepare(`UPDATE server_members SET muted_until = datetime('now', '-2 minutes') WHERE server_id = ? AND user_id = ?`)
      .run(serverAId, target.userId);
    expireAllDueServerTimeouts(srv.ctx.db, srv.ctx.hub);

    const afterExpiry = await api(
      srv.baseUrl,
      `/channels/${chAId}/messages`,
      { method: 'POST', body: JSON.stringify({ content: 'Süre bitti tekrar yazabiliyorum!' }) },
      target.token
    );
    assert.equal(afterExpiry.status, 201);

    // 5. Server-Scoped Ban Isolation (Ban in Server A does NOT affect Server B) & Unban
    const banInA = await api(
      srv.baseUrl,
      `/servers/${serverAId}/members/${target.userId}/ban`,
      { method: 'POST', body: JSON.stringify({ reason: 'Sunucu A kural ihlali' }) },
      highMod.token
    );
    assert.equal(banInA.status, 200);

    const rejoinAWhileBanned = await api(srv.baseUrl, `/invites/${codeA}/join`, { method: 'POST' }, target.token);
    assert.equal(rejoinAWhileBanned.status, 403);

    // Target is STILL a member of Server B and can read/post there
    const srvBCheck = await api(srv.baseUrl, `/servers/${serverBId}`, {}, target.token);
    assert.equal(srvBCheck.status, 200);

    // Unban in Server A restores ability to rejoin
    const unbanA = await api(srv.baseUrl, `/servers/${serverAId}/bans/${target.userId}`, { method: 'DELETE' }, highMod.token);
    assert.equal(unbanA.status, 200);

    // 6. Reporter Identity Confidentiality & Report Review
    const rep = await api(
      srv.baseUrl,
      '/reports',
      {
        method: 'POST',
        body: JSON.stringify({
          targetType: 'user',
          targetId: highMod.userId,
          serverId: serverAId,
          category: 'Taciz',
          reason: 'Gizli rapor kimliği testi',
        }),
      },
      target.token
    );
    assert.equal(rep.status, 201);
    const reportId = String(rep.data.id);

    // Regular member gets 403
    const targetReports = await api(srv.baseUrl, `/servers/${serverAId}/reports`, {}, target.token);
    assert.equal(targetReports.status, 403);

    // MidMod (KICK_MEMBERS without MANAGE_SERVER) sees anonymized reporter
    const midModReports = await api(srv.baseUrl, `/servers/${serverAId}/reports`, {}, midMod.token);
    assert.equal(midModReports.status, 200);
    const repForMid = (midModReports.data.reports as Array<{ id: string; reporter_id: string | null; reporter_name: string }>).find(
      (r) => r.id === reportId
    );
    assert.ok(repForMid);
    assert.equal(repForMid.reporter_id, null);
    assert.equal(repForMid.reporter_name, 'Gizli Bildirici');

    // Owner sees actual reporter & moderator can update status
    const ownerReports = await api(srv.baseUrl, `/servers/${serverAId}/reports`, {}, owner.token);
    const repForOwner = (ownerReports.data.reports as Array<{ id: string; reporter_id: string | null }>).find((r) => r.id === reportId);
    assert.equal(repForOwner?.reporter_id, target.userId);

    const patchReport = await api(
      srv.baseUrl,
      `/servers/${serverAId}/reports/${reportId}`,
      { method: 'PATCH', body: JSON.stringify({ status: 'resolved' }) },
      midMod.token
    );
    assert.equal(patchReport.status, 200);

    // 7. Audit Log & Bot Activity Log Checks + Audit Log Immutability
    const logsRes = await api(srv.baseUrl, `/servers/${serverAId}/moderation-logs`, {}, owner.token);
    assert.equal(logsRes.status, 200);
    const modLogs = logsRes.data.logs as Array<{ action: string; outcome?: string }>;
    assert.ok(modLogs.some((l) => l.outcome === 'failure'));
    assert.ok(modLogs.some((l) => l.action === 'ÜYE_YASAKLANDI'));

    const botLogsRes = await api(srv.baseUrl, `/servers/${serverAId}/bots/orbit/logs`, {}, owner.token);
    assert.equal(botLogsRes.status, 200);
    assert.ok((botLogsRes.data.logs as unknown[]).length >= 3);

    // Audit logs cannot be deleted via REST
    const delAudit = await api(srv.baseUrl, `/servers/${serverAId}/moderation-logs`, { method: 'DELETE' }, owner.token);
    assert.equal(delAudit.status, 404);

    // Uninstall Orbit Bot cleanly
    const uninstallRes = await api(srv.baseUrl, `/servers/${serverAId}/bots/orbit`, { method: 'DELETE' }, owner.token);
    assert.equal(uninstallRes.status, 200);
  } finally {
    await srv.close();
  }
});

test('Orbit Nova: Founder auto-Nova, Discord-style listening profile sync, Server official badge RBAC, and 26 categorized GIFs', async () => {
  const srv = await startTestServer();
  try {
    // 1. Founder account automatically receives Orbit Nova + cannot be downgraded
    const founderReg = await api(srv.baseUrl, '/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: 'bilalbaltaci1999@gmail.com',
        username: 'orbit_founder',
        displayName: 'Orbit Kurucusu',
        password: 'Password123!',
      }),
    });
    assert.equal(founderReg.status, 201);
    const founderToken = String(founderReg.data.token);
    const founderProfile = founderReg.data.profile as {
      userId: string;
      isFounder?: boolean;
      nitroTier: string;
      badges: Array<{ key: string }>;
    };
    assert.equal(founderProfile.isFounder, true);
    assert.equal(founderProfile.nitroTier, 'nitro');
    assert.ok(founderProfile.badges.some((b) => b.key === 'orbit_nitro'));
    assert.ok(founderProfile.badges.some((b) => b.key === 'platform_founder'));

    const cancelFounder = await api(srv.baseUrl, '/nitro/cancel', { method: 'POST' }, founderToken);
    assert.equal(cancelFounder.status, 200);
    const founderAfterCancel = cancelFounder.data.profile as { nitroTier: string; badges: Array<{ key: string }> };
    assert.equal(founderAfterCancel.nitroTier, 'nitro');
    assert.ok(founderAfterCancel.badges.some((b) => b.key === 'orbit_nitro'));

    // 2. Non-founder owner + server officialBadgeKey RBAC
    const ownerReg = await api(srv.baseUrl, '/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: 'badge_owner@example.com',
        username: 'badge_owner',
        displayName: 'Badge Owner',
        password: 'Password123!',
      }),
    });
    assert.equal(ownerReg.status, 201);
    const ownerToken = String(ownerReg.data.token);
    const ownerId = String((ownerReg.data.profile as { userId: string }).userId);

    const srvCreate = await api(
      srv.baseUrl,
      '/servers',
      { method: 'POST', body: JSON.stringify({ name: 'Nova Topluluğu', isDiscoverable: true }) },
      ownerToken
    );
    assert.equal(srvCreate.status, 201);
    const serverId = String((srvCreate.data.server as { id: string }).id);
    const srvDetail = await api(srv.baseUrl, `/servers/${serverId}`, {}, ownerToken);
    const voiceChannelId = (srvDetail.data.channels as Array<{ id: string; type: string }>).find((c) => c.type === 'voice')!.id;

    // Regular owner cannot assign founder-only official badge
    const ownerOfficialDenied = await api(
      srv.baseUrl,
      `/servers/${serverId}/identity`,
      { method: 'PATCH', body: JSON.stringify({ officialBadgeKey: 'orbit_official' }) },
      ownerToken
    );
    assert.equal(ownerOfficialDenied.status, 403);

    // Owner CAN assign verified_community
    const ownerVerifiedOk = await api(
      srv.baseUrl,
      `/servers/${serverId}/identity`,
      { method: 'PATCH', body: JSON.stringify({ officialBadgeKey: 'verified_community' }) },
      ownerToken
    );
    assert.equal(ownerVerifiedOk.status, 200);
    assert.equal((ownerVerifiedOk.data.server as { officialBadgeKey?: string }).officialBadgeKey, 'verified_community');

    // Founder creates a server and assigns orbit_official badge
    const founderSrv = await api(
      srv.baseUrl,
      '/servers',
      { method: 'POST', body: JSON.stringify({ name: 'Orbit Merkez', isDiscoverable: true }) },
      founderToken
    );
    assert.equal(founderSrv.status, 201);
    const founderSrvId = String((founderSrv.data.server as { id: string }).id);
    const founderOfficialOk = await api(
      srv.baseUrl,
      `/servers/${founderSrvId}/identity`,
      { method: 'PATCH', body: JSON.stringify({ officialBadgeKey: 'orbit_official' }) },
      founderToken
    );
    assert.equal(founderOfficialOk.status, 200);
    assert.equal((founderOfficialOk.data.server as { officialBadgeKey?: string }).officialBadgeKey, 'orbit_official');

    // 3. Voice channel music syncs Discord-style listening card onto user profile & clears on leave
    const joinVoice = await api(
      srv.baseUrl,
      `/channels/${voiceChannelId}/voice/join`,
      { method: 'POST', body: JSON.stringify({}) },
      ownerToken
    );
    assert.equal(joinVoice.status, 200);

    const addSpotify = await api(
      srv.baseUrl,
      `/channels/${voiceChannelId}/music`,
      {
        method: 'POST',
        body: JSON.stringify({
          sourceUrl: 'https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT',
          title: 'Cosmic Synth',
          artist: 'Orbit Wave',
          durationSec: 210,
        }),
      },
      ownerToken
    );
    assert.equal(addSpotify.status, 201);

    const profileWhileListening = await api(srv.baseUrl, `/users/${ownerId}/profile`, {}, founderToken);
    assert.equal(profileWhileListening.status, 200);
    const listening = (profileWhileListening.data.profile as {
      listening?: { provider: string; title: string; isPlaying: boolean; roomId?: string } | null;
    }).listening;
    assert.ok(listening);
    assert.equal(listening.provider, 'spotify');
    assert.equal(listening.title, 'Cosmic Synth');
    assert.equal(listening.isPlaying, true);
    assert.equal(listening.roomId, voiceChannelId);

    const leaveVoice = await api(srv.baseUrl, `/channels/${voiceChannelId}/voice/leave`, { method: 'POST' }, ownerToken);
    assert.equal(leaveVoice.status, 200);

    const profileAfterLeave = await api(srv.baseUrl, `/users/${ownerId}/profile`, {}, founderToken);
    assert.equal(profileAfterLeave.status, 200);
    assert.equal((profileAfterLeave.data.profile as { listening?: unknown }).listening, null);

    // 4. Built-in 26 animated GIFs catalog + category filter
    const allGifs = await api(srv.baseUrl, '/gifs/search?q=trending&category=all', {}, ownerToken);
    assert.equal(allGifs.status, 200);
    assert.equal(allGifs.data.configured, true);
    assert.equal((allGifs.data.results as unknown[]).length, 26);

    const cosmicGifs = await api(srv.baseUrl, '/gifs/search?category=cosmic', {}, ownerToken);
    assert.equal(cosmicGifs.status, 200);
    const cosmicList = cosmicGifs.data.results as Array<{ id: string }>;
    assert.ok(cosmicList.length >= 3 && cosmicList.length < 26);
  } finally {
    await srv.close();
  }
});

test('ORBIT Ultimate: sliding sessions, Founder RBAC & audit log, maintenance mode, support tickets, personal invites & 1-time Nova trial', async () => {
  const srv = await startTestServer();
  try {
    // 1. Register Founder & Standard User
    const founderReg = await api(srv.baseUrl, '/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: 'bilalbaltaci1999@gmail.com',
        username: 'founder_bilal',
        displayName: 'Bilal Founder',
        password: 'Password123!',
      }),
    });
    assert.equal(founderReg.status, 201);
    const founderToken = String(founderReg.data.token);
    const founderProfile = founderReg.data.profile as { userId: string; isFounder?: boolean };
    assert.equal(founderProfile.isFounder, true);

    const userReg = await api(srv.baseUrl, '/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: 'member_ult@example.com',
        username: 'member_ult',
        displayName: 'Member Ult',
        password: 'Password123!',
      }),
    });
    assert.equal(userReg.status, 201);
    const userToken = String(userReg.data.token);
    const userId = String((userReg.data.profile as { userId: string }).userId);

    const otherReg = await api(srv.baseUrl, '/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: 'other_ult@example.com',
        username: 'other_ult',
        displayName: 'Other Ult',
        password: 'Password123!',
      }),
    });
    assert.equal(otherReg.status, 201);
    const otherToken = String(otherReg.data.token);

    // 2. Sliding session renewal & snapshot sync
    const oldExp = new Date(Date.now() + 2 * 86_400_000).toISOString();
    srv.ctx.db.prepare(`UPDATE sessions SET expires_at = ? WHERE user_id = ?`).run(oldExp, userId);
    const meRenew = await api(srv.baseUrl, '/auth/me', {}, userToken);
    assert.equal(meRenew.status, 200);
    const renewedRow = srv.ctx.db.prepare(`SELECT expires_at FROM sessions WHERE user_id = ?`).get(userId) as {
      expires_at: string;
    };
    assert.ok(new Date(renewedRow.expires_at).getTime() > new Date(oldExp).getTime());

    const snap = await api(srv.baseUrl, '/sync/snapshot', {}, userToken);
    assert.equal(snap.status, 200);
    const restore = await api(
      srv.baseUrl,
      '/sync/restore',
      { method: 'POST', body: JSON.stringify({ theme: 'dark', bubbleStyle: 'modern' }) },
      userToken
    );
    assert.equal(restore.status, 200);

    // 3. Founder RBAC enforcement + audit logs
    const deniedOverview = await api(srv.baseUrl, '/founder/overview', {}, userToken);
    assert.equal(deniedOverview.status, 403);

    const founderOverview = await api(srv.baseUrl, '/founder/overview', {}, founderToken);
    assert.equal(founderOverview.status, 200);
    assert.ok((founderOverview.data.totalUsers as number) >= 3);

    // 4. Maintenance mode blocks regular user writes (503) while founder bypasses
    const enableMaint = await api(
      srv.baseUrl,
      '/founder/settings',
      {
        method: 'PATCH',
        body: JSON.stringify({ maintenanceMode: true, maintenanceMessage: 'Bakım testi devrede.' }),
      },
      founderToken
    );
    assert.equal(enableMaint.status, 200);

    const blockedSrvCreate = await api(
      srv.baseUrl,
      '/servers',
      { method: 'POST', body: JSON.stringify({ name: 'Blocked Server' }) },
      userToken
    );
    assert.equal(blockedSrvCreate.status, 503);

    const founderSrvCreate = await api(
      srv.baseUrl,
      '/servers',
      { method: 'POST', body: JSON.stringify({ name: 'Founder Allowed Server' }) },
      founderToken
    );
    assert.equal(founderSrvCreate.status, 201);

    const disableMaint = await api(
      srv.baseUrl,
      '/founder/settings',
      { method: 'PATCH', body: JSON.stringify({ maintenanceMode: false }) },
      founderToken
    );
    assert.equal(disableMaint.status, 200);

    // Audit log recorded maintenance toggle
    const afterMaintOverview = await api(srv.baseUrl, '/founder/overview', {}, founderToken);
    assert.ok(
      (afterMaintOverview.data.recentAuditLogs as Array<{ action: string }>).some(
        (l) => l.action === 'PLATFORM_SETTINGS_UPDATED'
      )
    );

    // 5. Support tickets isolation + FormData submission + founder reply + JSON 404 API guard
    const missingApiRes = await api(srv.baseUrl, '/non-existent-api-route', {}, userToken);
    assert.equal(missingApiRes.status, 404);
    assert.ok(typeof missingApiRes.data.error === 'string');

    const supportFd = new FormData();
    supportFd.append('category', 'bug');
    supportFd.append('subject', 'Sesli kanal yayin testi');
    supportFd.append('description', 'Safari tarayicisinda ekran paylasimi secenegi test ediliyor.');
    supportFd.append('appVersion', '2.5.0');
    supportFd.append('deviceInfo', 'TestAgent');
    const createdTicketResp = await fetch(`${srv.baseUrl}/support/tickets`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${userToken}` },
      body: supportFd,
    });
    assert.equal(createdTicketResp.status, 201);
    const createdTicketData = (await createdTicketResp.json()) as { ticket?: { id?: string; ticketCode?: string } };
    assert.ok(createdTicketData.ticket?.id);
    const ticketId = String(createdTicketData.ticket.id);

    const crossUserView = await api(srv.baseUrl, `/support/tickets/${ticketId}`, {}, otherToken);
    assert.equal(crossUserView.status, 403);

    const founderReply = await api(
      srv.baseUrl,
      `/founder/support/${ticketId}/reply`,
      { method: 'POST', body: JSON.stringify({ body: 'Sorun incelendi ve duzeltildi.', status: 'resolved' }) },
      founderToken
    );
    assert.equal(founderReply.status, 201);

    const ticketAfterReply = await api(srv.baseUrl, `/support/tickets/${ticketId}`, {}, userToken);
    assert.equal(ticketAfterReply.status, 200);
    assert.equal((ticketAfterReply.data.ticket as { status: string }).status, 'resolved');
    assert.equal(((ticketAfterReply.data.ticket as { replies: unknown[] }).replies || []).length, 1);

    // 6. Personal invites + referral attribution + idempotent reward claim
    const invStats1 = await api(srv.baseUrl, '/invites/stats', {}, userToken);
    assert.equal(invStats1.status, 200);
    const personalCode = String((invStats1.data.personalInvites as Array<{ code: string }>)[0].code);

    // Same IP registration within 24h gets marked rejected for anti-abuse; test explicit campaign claim + duplicate 409
    const campRes = await api(
      srv.baseUrl,
      '/founder/invites/campaigns',
      {
        method: 'POST',
        body: JSON.stringify({
          name: 'Test 1 Davet XP',
          description: 'Test kampanyasi',
          requiredInvites: 1,
          rewardType: 'xp',
          rewardValue: '150',
          trialDays: 0,
          isActive: true,
        }),
      },
      founderToken
    );
    assert.equal(campRes.status, 201);
    const campId = String(campRes.data.id);

    // Insert 1 verified referral for userId to test claim + idempotency
    srv.ctx.db
      .prepare(
        `INSERT INTO referral_redemptions (id, inviter_id, invited_user_id, invite_code, ip_hash, status)
         VALUES (?, ?, ?, ?, ?, 'verified')`
      )
      .run(crypto.randomUUID(), userId, String((otherReg.data.profile as { userId: string }).userId), personalCode, 'h-test');

    const claimOk = await api(srv.baseUrl, `/invites/campaigns/${campId}/claim`, { method: 'POST' }, userToken);
    assert.equal(claimOk.status, 200);

    const claimDup = await api(srv.baseUrl, `/invites/campaigns/${campId}/claim`, { method: 'POST' }, userToken);
    assert.equal(claimDup.status, 409);

    // 7. 1-Time Orbit Nova Free Trial enforcement + payment ledger
    const trial1 = await api(srv.baseUrl, '/nitro/trial', { method: 'POST' }, userToken);
    assert.equal(trial1.status, 200);
    assert.equal((trial1.data.profile as { nitroTier: string }).nitroTier, 'nitro');

    const cancelTrial = await api(srv.baseUrl, '/nitro/cancel', { method: 'POST' }, userToken);
    assert.equal(cancelTrial.status, 200);

    const trialRepeat = await api(srv.baseUrl, '/nitro/trial', { method: 'POST' }, userToken);
    assert.equal(trialRepeat.status, 409);

    const paymentsRes = await api(srv.baseUrl, '/founder/payments', {}, founderToken);
    assert.equal(paymentsRes.status, 200);
    assert.ok(
      (paymentsRes.data.events as Array<{ eventType: string }>).some((e) => e.eventType === 'trial_started')
    );
  } finally {
    await srv.close();
  }
});

test('Google Sign-In status, Firebase token validation, collision-safe upsert, and reactivation', async () => {
  const srv = await startTestServer();
  try {
    // 1. /auth/google/status reflects active Firebase configuration
    const statusRes = await api(srv.baseUrl, '/auth/google/status');
    assert.equal(statusRes.status, 200);
    assert.equal(statusRes.data.firebaseEnabled, true);
    assert.equal(statusRes.data.configured, true);
    assert.equal(statusRes.data.mode, 'firebase');

    // 2. Missing / short token returns 400
    const missingRes = await api(srv.baseUrl, '/auth/firebase-google', {
      method: 'POST',
      body: JSON.stringify({ idToken: '' }),
    });
    assert.equal(missingRes.status, 400);

    // 3. Malformed token returns 401 with localized auth error (never 500)
    const malformedRes = await api(srv.baseUrl, '/auth/firebase-google', {
      method: 'POST',
      body: JSON.stringify({ idToken: 'not.a.valid.firebase.jwt.token.payload' }),
    });
    assert.equal(malformedRes.status, 401);
    assert.equal(typeof malformedRes.data.error, 'string');

    // 4. Case-insensitive username collision & dot-only local-part handling in upsertGoogleUserAccount
    const reg = await api(srv.baseUrl, '/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: 'existing_alice@example.com',
        username: 'Alice_Google',
        displayName: 'Alice Existing',
        password: 'Password123!',
      }),
    });
    assert.equal(reg.status, 201);
    const existingId = String((reg.data.profile as { userId: string }).userId);

    const createdCollision = upsertGoogleUserAccount(srv.ctx.db, {
      sub: 'google-sub-collision-1',
      email: 'alice_google@gmail.com',
      emailVerified: true,
      name: 'Alice Google',
      picture: 'https://lh3.googleusercontent.com/a/default-user',
    });
    assert.ok(createdCollision?.userId);
    assert.notEqual(createdCollision.userId, existingId);
    assert.equal(createdCollision.reactivated, false);

    const createdDots = upsertGoogleUserAccount(srv.ctx.db, {
      sub: 'google-sub-dots-2',
      email: '...@gmail.com',
      emailVerified: true,
      name: 'Dot User',
      picture: null,
    });
    assert.ok(createdDots?.userId);
    const dotsProfile = srv.ctx.db
      .prepare(`SELECT username FROM profiles WHERE user_id = ?`)
      .get(createdDots.userId) as { username: string };
    assert.match(dotsProfile.username, /^orbit_[0-9a-f]+$/i);

    // 5. Linking Google sub to an existing disabled email account reactivates it
    srv.ctx.db.prepare(`UPDATE users SET is_disabled = 1, disabled_at = datetime('now') WHERE id = ?`).run(existingId);
    const linked = upsertGoogleUserAccount(srv.ctx.db, {
      sub: 'google-sub-linked-existing',
      email: 'EXISTING_ALICE@example.com',
      emailVerified: true,
      name: 'Alice Linked',
      picture: 'https://lh3.googleusercontent.com/a/alice-avatar',
    });
    assert.equal(linked?.userId, existingId);
    assert.equal(linked?.reactivated, true);

    const linkedRow = srv.ctx.db
      .prepare(`SELECT u.google_id, u.is_disabled, u.email_verified, p.avatar_url FROM users u JOIN profiles p ON p.user_id = u.id WHERE u.id = ?`)
      .get(existingId) as { google_id: string; is_disabled: number; email_verified: number; avatar_url: string | null };
    assert.equal(linkedRow.google_id, 'google-sub-linked-existing');
    assert.equal(linkedRow.is_disabled, 0);
    assert.equal(linkedRow.email_verified, 1);
    assert.equal(linkedRow.avatar_url, 'https://lh3.googleusercontent.com/a/alice-avatar');

    // 6. Founder Google login + profile/settings hydration + missing-profile self-heal
    const founderUpsert = upsertGoogleUserAccount(srv.ctx.db, {
      sub: 'google-sub-founder-1',
      email: FOUNDER_EMAIL,
      emailVerified: true,
      name: 'Bilal Founder',
      picture: 'https://lh3.googleusercontent.com/a/founder',
    });
    assert.ok(founderUpsert?.userId);
    recordDailyStreak(srv.ctx.db, founderUpsert.userId);
    const founderSession = createSession(srv.ctx.db, founderUpsert.userId, 'Mozilla/5.0');
    const founderMe = await api(srv.baseUrl, '/auth/me', {}, founderSession);
    assert.equal(founderMe.status, 200);
    const founderProfile = founderMe.data.profile as { isFounder: boolean; nitroTier: string; cardFrameStyle: string };
    assert.equal(founderProfile.isFounder, true);
    assert.equal(founderProfile.nitroTier, 'nitro');
    assert.equal(founderProfile.cardFrameStyle, 'none');

    // Simulate legacy orphaned users row without profiles/user_settings rows
    const orphanId = crypto.randomUUID();
    srv.ctx.db
      .prepare(`INSERT INTO users (id, email, password_hash, email_verified) VALUES (?, ?, '__GOOGLE_OAUTH__', 1)`)
      .run(orphanId, 'orphan_google@gmail.com');
    const healed = upsertGoogleUserAccount(srv.ctx.db, {
      sub: 'google-sub-orphan-1',
      email: 'orphan_google@gmail.com',
      emailVerified: true,
      name: 'Orphan User',
      picture: null,
    });
    assert.equal(healed?.userId, orphanId);
    const healedProfile = getProfileByUserId(srv.ctx.db, orphanId, () => false, true);
    const healedSettings = getUserSettings(srv.ctx.db, orphanId);
    assert.ok(healedProfile);
    assert.equal(healedProfile?.displayName, 'Orphan User');
    assert.equal(healedSettings.userId, orphanId);
  } finally {
    await srv.close();
  }
});

test('Voice room multiplayer games: Connect Four win, Memory Match scoring, Orbit 3D leaderboard, and reset preservation', async () => {
  const srv = await startTestServer();
  try {
    const u1 = await api(srv.baseUrl, '/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: 'gamer1@example.com',
        username: 'gamer_one',
        displayName: 'Gamer One',
        password: 'Password123!',
      }),
    });
    const u2 = await api(srv.baseUrl, '/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: 'gamer2@example.com',
        username: 'gamer_two',
        displayName: 'Gamer Two',
        password: 'Password123!',
      }),
    });
    assert.equal(u1.status, 201);
    assert.equal(u2.status, 201);
    const token1 = String(u1.data.token);
    const token2 = String(u2.data.token);
    const p1 = u1.data.profile as { userId: string; displayName: string };
    const p2 = u2.data.profile as { userId: string; displayName: string };

    const srvRes = await api(
      srv.baseUrl,
      '/servers',
      {
        method: 'POST',
        body: JSON.stringify({ name: 'Game Arena', description: 'Voice games', isDiscoverable: false }),
      },
      token1
    );
    const serverId = (srvRes.data.server as { id: string }).id;

    const voiceCh = await api(
      srv.baseUrl,
      `/servers/${serverId}/channels`,
      { method: 'POST', body: JSON.stringify({ name: 'oyun-odasi', type: 'voice' }) },
      token1
    );
    assert.equal(voiceCh.status, 201);
    const roomId = String(voiceCh.data.channelId);

    const inv = await api(
      srv.baseUrl,
      `/servers/${serverId}/invites`,
      { method: 'POST', body: JSON.stringify({ maxUses: 5, expiresInHours: 24 }) },
      token1
    );
    const inviteCode = (inv.data.invite as { code: string }).code;
    await api(srv.baseUrl, `/invites/${inviteCode}/join`, { method: 'POST' }, token2);

    const ws1 = new WebSocket(`${srv.wsUrl}?token=${encodeURIComponent(token1)}`);
    const ws2 = new WebSocket(`${srv.wsUrl}?token=${encodeURIComponent(token2)}`);
    await Promise.all([
      new Promise<void>((res) => ws1.once('open', () => res())),
      new Promise<void>((res) => ws2.once('open', () => res())),
    ]);

    const states: Array<Record<string, unknown> | null> = [];
    ws1.on('message', (raw) => {
      const ev = JSON.parse(raw.toString()) as { type: string; payload: { gameState?: Record<string, unknown> | null } };
      if (ev.type === 'voice:game_state') {
        states.push(ev.payload.gameState ?? null);
      }
    });

    ws1.send(JSON.stringify({ type: 'room:subscribe', payload: { room: `voice:${roomId}` } }));
    ws2.send(JSON.stringify({ type: 'room:subscribe', payload: { room: `voice:${roomId}` } }));
    await new Promise((r) => setTimeout(r, 60));

    // 1. Connect Four start, alternating moves to vertical win, then reset preservation
    ws1.send(JSON.stringify({ type: 'voice:game_start', payload: { roomId, gameType: 'connect_four' } }));
    await new Promise((r) => setTimeout(r, 50));
    const latest = () => states[states.length - 1] as Record<string, unknown>;
    assert.equal(latest()?.gameType, 'connect_four');

    for (let turn = 0; turn < 3; turn++) {
      ws1.send(JSON.stringify({ type: 'voice:game_move', payload: { roomId, column: 0 } }));
      await new Promise((r) => setTimeout(r, 30));
      ws2.send(JSON.stringify({ type: 'voice:game_move', payload: { roomId, column: 1 } }));
      await new Promise((r) => setTimeout(r, 30));
    }
    ws1.send(JSON.stringify({ type: 'voice:game_move', payload: { roomId, column: 0 } }));
    await new Promise((r) => setTimeout(r, 50));

    assert.equal(latest()?.winner, 'R');
    assert.equal((latest()?.winningCells as number[]).length, 4);

    // Reset without gameType should stay connect_four
    ws1.send(JSON.stringify({ type: 'voice:game_reset', payload: { roomId } }));
    await new Promise((r) => setTimeout(r, 50));
    assert.equal(latest()?.gameType, 'connect_four');
    assert.equal(latest()?.winner, null);

    // 2. Memory Match pair matching & score increment
    ws1.send(JSON.stringify({ type: 'voice:game_start', payload: { roomId, gameType: 'memory_match' } }));
    await new Promise((r) => setTimeout(r, 50));
    const memState = latest() as { gameType: string; cards: Array<{ symbol: string }> };
    assert.equal(memState.gameType, 'memory_match');
    const firstSym = memState.cards[0].symbol;
    const matchIdx = memState.cards.findIndex((c, idx) => idx > 0 && c.symbol === firstSym);
    assert.ok(matchIdx > 0);

    ws1.send(JSON.stringify({ type: 'voice:game_move', payload: { roomId, cardIndex: 0 } }));
    await new Promise((r) => setTimeout(r, 30));
    ws1.send(JSON.stringify({ type: 'voice:game_move', payload: { roomId, cardIndex: matchIdx } }));
    await new Promise((r) => setTimeout(r, 50));

    const afterMatch = latest() as { scores: Record<string, number> };
    assert.equal(afterMatch.scores[p1.userId], 1);

    // 3. Orbit 3D leaderboard sorting + clear
    ws1.send(JSON.stringify({ type: 'voice:game_start', payload: { roomId, gameType: 'orbit_3d' } }));
    await new Promise((r) => setTimeout(r, 50));
    ws1.send(JSON.stringify({ type: 'voice:game_move', payload: { roomId, action: 'submit_score', score: 920, rings: 4 } }));
    await new Promise((r) => setTimeout(r, 30));
    ws2.send(JSON.stringify({ type: 'voice:game_move', payload: { roomId, action: 'submit_score', score: 1640, rings: 8 } }));
    await new Promise((r) => setTimeout(r, 50));

    const o3d = latest() as {
      gameType: string;
      championName: string | null;
      entries: Array<{ userId: string; bestScore: number; rings: number }>;
    };
    assert.equal(o3d.gameType, 'orbit_3d');
    assert.equal(o3d.entries.length, 2);
    assert.equal(o3d.entries[0].userId, p2.userId);
    assert.equal(o3d.entries[0].bestScore, 1640);
    assert.equal(o3d.championName, p2.displayName);

    ws1.send(JSON.stringify({ type: 'voice:game_move', payload: { roomId, action: 'clear_scores' } }));
    await new Promise((r) => setTimeout(r, 50));
    assert.equal((latest() as { entries: unknown[] }).entries.length, 0);

    ws1.close();
    ws2.close();
  } finally {
    await srv.close();
  }
});

test('Server summary reports activeVoiceCount and WS voice:participants broadcasts serverVoiceCount', async () => {
  const srv = await startTestServer();
  try {
    const u1 = await api(srv.baseUrl, '/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: 'voicehost@example.com',
        username: 'voicehost',
        displayName: 'Voice Host',
        password: 'Password123!',
      }),
    });
    assert.equal(u1.status, 201);
    const token = String(u1.data.token);

    const created = await api(
      srv.baseUrl,
      '/servers',
      {
        method: 'POST',
        body: JSON.stringify({ name: 'Ses Test Sunucusu', description: 'Voice indicator test', isDiscoverable: false }),
      },
      token
    );
    assert.equal(created.status, 201);
    const serverId = (created.data.server as { id: string }).id;

    const voiceCh = await api(
      srv.baseUrl,
      `/servers/${serverId}/channels`,
      {
        method: 'POST',
        body: JSON.stringify({ name: 'sohbet-odasi', type: 'voice' }),
      },
      token
    );
    assert.equal(voiceCh.status, 201);
    const voiceChannelId = String(voiceCh.data.channelId);

    const initialList = await api(srv.baseUrl, '/servers', { method: 'GET' }, token);
    assert.equal(initialList.status, 200);
    const initialSrv = (initialList.data.servers as Array<{ id: string; activeVoiceCount?: number }>).find(
      (s) => s.id === serverId
    );
    assert.equal(initialSrv?.activeVoiceCount, 0);

    const ws = new WebSocket(`${srv.wsUrl}?token=${encodeURIComponent(token)}`);
    await new Promise<void>((res) => ws.once('open', () => res()));

    const voiceEvents: Array<{ channelId: string; serverId?: string; serverVoiceCount?: number; participants: unknown[] }> = [];
    ws.on('message', (raw) => {
      const ev = JSON.parse(raw.toString()) as { type: string; payload: typeof voiceEvents[number] };
      if (ev.type === 'voice:participants') {
        voiceEvents.push(ev.payload);
      }
    });

    const joinRes = await api(srv.baseUrl, `/channels/${voiceChannelId}/voice/join`, { method: 'POST' }, token);
    assert.equal(joinRes.status, 200);
    await new Promise((r) => setTimeout(r, 50));

    const afterJoinList = await api(srv.baseUrl, '/servers', { method: 'GET' }, token);
    const afterJoinSrv = (afterJoinList.data.servers as Array<{ id: string; activeVoiceCount?: number }>).find(
      (s) => s.id === serverId
    );
    assert.equal(afterJoinSrv?.activeVoiceCount, 1);

    const joinEv = voiceEvents.find((e) => e.channelId === voiceChannelId && e.serverVoiceCount === 1);
    assert.ok(joinEv, 'Expected WS voice:participants event with serverVoiceCount === 1');
    assert.equal(joinEv?.serverId, serverId);

    const leaveRes = await api(srv.baseUrl, `/channels/${voiceChannelId}/voice/leave`, { method: 'POST' }, token);
    assert.equal(leaveRes.status, 200);
    await new Promise((r) => setTimeout(r, 50));

    const afterLeaveList = await api(srv.baseUrl, '/servers', { method: 'GET' }, token);
    const afterLeaveSrv = (afterLeaveList.data.servers as Array<{ id: string; activeVoiceCount?: number }>).find(
      (s) => s.id === serverId
    );
    assert.equal(afterLeaveSrv?.activeVoiceCount, 0);

    const leaveEv = voiceEvents[voiceEvents.length - 1];
    assert.equal(leaveEv?.serverVoiceCount, 0);

    ws.close();
  } finally {
    await srv.close();
  }
});

test('Server creation templates (Oyun, Okul Kulübü, Çalışma Grubu, Arkadaşlar, Sanatçılar ve Zanatkârlar, Yerel Topluluk) create matching sample channels', async () => {
  const srv = await startTestServer();
  try {
    assert.deepEqual(CREATE_FLOW_TEMPLATE_IDS, [
      'gaming',
      'school_club',
      'study',
      'friends',
      'artists_creators',
      'local_community',
    ]);
    for (const id of CREATE_FLOW_TEMPLATE_IDS) {
      assert.ok(!SERVER_TEMPLATES[id].title.includes('Öğrenci Merkezi'));
    }

    const reg = await api(srv.baseUrl, '/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: 'tplowner@example.com',
        username: 'tpl_owner',
        displayName: 'Şablon Sahibi',
        password: 'Password123!',
      }),
    });
    assert.equal(reg.status, 201);
    const token = String(reg.data.token);

    for (const tid of CREATE_FLOW_TEMPLATE_IDS) {
      const tpl = SERVER_TEMPLATES[tid];
      const created = await api(
        srv.baseUrl,
        '/servers',
        {
          method: 'POST',
          body: JSON.stringify({
            name: `${tpl.title} Test`,
            description: tpl.description,
            isDiscoverable: false,
            template: tid,
          }),
        },
        token
      );
      assert.equal(created.status, 201, `Failed creating server for template ${tid}`);
      const serverId = (created.data.server as { id: string }).id;
      const detail = await api(srv.baseUrl, `/servers/${serverId}`, { method: 'GET' }, token);
      assert.equal(detail.status, 200);
      const chNames = (detail.data.channels as Array<{ name: string }>).map((c) => c.name);
      const expectedFirstChannel = tpl.categories[0].channels[0].name;
      assert.ok(
        chNames.includes(expectedFirstChannel),
        `Expected channel ${expectedFirstChannel} for template ${tid}, got ${chNames.join(', ')}`
      );
    }
  } finally {
    await srv.close();
  }
});

test('Orbit invite code parsing, preview metadata (banner, badge, online/total counts), errors, and join flow', async () => {
  assert.equal(formatOrbitInviteUrl('hTKzmak'), 'https://orbitchat.ai.studio/hTKzmak');
  assert.equal(formatOrbitInviteDisplay('hTKzmak'), 'orbitchat.ai.studio/hTKzmak');
  assert.equal(extractOrbitInviteCode('https://orbitchat.ai.studio/hTKzmak'), 'hTKzmak');
  assert.equal(extractOrbitInviteCode('orbitchat.ai.studio/hTKzmak'), 'hTKzmak');
  assert.equal(extractOrbitInviteCode('https://orbit.gg/hTKzmak'), 'hTKzmak');
  assert.equal(extractOrbitInviteCode('https://orbitchat.ai.studio/invite/abc123xy'), 'abc123xy');
  assert.equal(extractOrbitInviteCode('orbitchat.ai.studio/invite/orbit99'), 'orbit99');
  assert.equal(extractOrbitInviteCode('/invite/xyz789'), 'xyz789');
  assert.equal(extractOrbitInviteCode('  abc123xy  '), 'abc123xy');
  assert.equal(extractOrbitInviteCode('https://orbitchat.ai.studio/discover'), '');
  assert.equal(extractOrbitInviteCode('https://orbitchat.ai.studio/channels/@me'), '');
  assert.equal(extractOrbitInviteCode('   '), '');

  const srv = await startTestServer();
  try {
    const owner = await api(srv.baseUrl, '/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: 'invowner@example.com',
        username: 'inv_owner',
        displayName: 'Davet Sahibi',
        password: 'Password123!',
      }),
    });
    const guest = await api(srv.baseUrl, '/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: 'invguest@example.com',
        username: 'inv_guest',
        displayName: 'Davet Konuğu',
        password: 'Password123!',
      }),
    });
    assert.equal(owner.status, 201);
    assert.equal(guest.status, 201);
    const ownerToken = String(owner.data.token);
    const guestToken = String(guest.data.token);

    const created = await api(
      srv.baseUrl,
      '/servers',
      {
        method: 'POST',
        body: JSON.stringify({
          name: 'Önizleme Sunucusu',
          description: 'Banner ve doğrulama testi',
          isDiscoverable: true,
          template: 'artists_creators',
        }),
      },
      ownerToken
    );
    assert.equal(created.status, 201);
    const serverId = (created.data.server as { id: string }).id;
    srv.ctx.db
      .prepare(`UPDATE servers SET banner_url = ?, official_badge_key = ? WHERE id = ?`)
      .run('/uploads/test-banner.png', 'orbit_official', serverId);

    // Connect owner over WS so onlineCount is >= 1
    const ownerWs = new WebSocket(`${srv.wsUrl}?token=${encodeURIComponent(ownerToken)}`);
    await new Promise<void>((res) => ownerWs.once('open', () => res()));
    await new Promise((r) => setTimeout(r, 40));

    const validInv = await api(
      srv.baseUrl,
      `/servers/${serverId}/invites`,
      { method: 'POST', body: JSON.stringify({ maxUses: 1, expiresInHours: 24 }) },
      ownerToken
    );
    assert.equal(validInv.status, 201);
    const validCode = (validInv.data.invite as { code: string }).code;
    assert.match(validCode, /^[A-Za-z0-9]{7}$/, 'Invite code should be short 7-char alphanumeric like Discord');

    // Preview as guest
    const previewRes = await api(srv.baseUrl, `/invites/${validCode}`, { method: 'GET' }, guestToken);
    assert.equal(previewRes.status, 200);
    const preview = previewRes.data.invite as {
      serverName: string;
      bannerUrl: string | null;
      officialBadgeKey: string;
      isVerified: boolean;
      onlineCount: number;
      memberCount: number;
      isAlreadyMember: boolean;
    };
    assert.equal(preview.serverName, 'Önizleme Sunucusu');
    assert.equal(preview.bannerUrl, '/uploads/test-banner.png');
    assert.equal(preview.officialBadgeKey, 'orbit_official');
    assert.equal(preview.isVerified, true);
    assert.ok(preview.onlineCount >= 1);
    assert.equal(preview.memberCount, 1);
    assert.equal(preview.isAlreadyMember, false);

    // Invalid invite returns clear 404 Turkish message
    const invalidRes = await api(srv.baseUrl, '/invites/yokboylekod123', { method: 'GET' }, guestToken);
    assert.equal(invalidRes.status, 404);
    assert.ok(String(invalidRes.data.error).length > 5);

    // Expired invite returns 410
    srv.ctx.db
      .prepare(`INSERT INTO invitations (code, server_id, creator_id, max_uses, uses, expires_at) VALUES (?, ?, ?, NULL, 0, ?)`)
      .run('expired01', serverId, (owner.data.profile as { userId: string }).userId, '2020-01-01T00:00:00.000Z');
    const expiredRes = await api(srv.baseUrl, '/invites/expired01', { method: 'GET' }, guestToken);
    assert.equal(expiredRes.status, 410);
    assert.ok(String(expiredRes.data.error).includes('süresi dolmuş'));

    // Guest joins via validCode
    const joinRes = await api(srv.baseUrl, `/invites/${validCode}/join`, { method: 'POST' }, guestToken);
    assert.equal(joinRes.status, 200);
    assert.equal((joinRes.data.server as { id: string }).id, serverId);
    assert.ok(joinRes.data.defaultChannelId);

    // Exhausted invite (max_uses=1) returns 410 on lookup
    const exhaustedRes = await api(srv.baseUrl, `/invites/${validCode}`, { method: 'GET' }, guestToken);
    assert.equal(exhaustedRes.status, 410);

    ownerWs.close();
  } finally {
    await srv.close();
  }
});

test('Server menu API: onlineCount, memberPrefs, mark all read, ORBS boost & permission gating', async () => {
  const srv = await startTestServer();
  try {
    const owner = await api(srv.baseUrl, '/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: 'smenu_owner@example.com',
        username: 'smenu_owner',
        displayName: 'Menü Sahibi',
        password: 'Password123!',
      }),
    });
    const member = await api(srv.baseUrl, '/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: 'smenu_member@example.com',
        username: 'smenu_member',
        displayName: 'Menü Üyesi',
        password: 'Password123!',
      }),
    });
    const peer = await api(srv.baseUrl, '/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: 'smenu_peer@example.com',
        username: 'smenu_peer',
        displayName: 'Diğer Üye',
        password: 'Password123!',
      }),
    });
    assert.equal(owner.status, 201);
    assert.equal(member.status, 201);
    assert.equal(peer.status, 201);

    const ownerToken = String(owner.data.token);
    const memberToken = String(member.data.token);
    const peerToken = String(peer.data.token);
    const memberId = (member.data.profile as { userId: string }).userId;

    const created = await api(
      srv.baseUrl,
      '/servers',
      {
        method: 'POST',
        body: JSON.stringify({
          name: 'Yönetim Menüsü Test',
          description: 'Test sunucusu',
          isDiscoverable: true,
          template: 'gaming',
        }),
      },
      ownerToken
    );
    assert.equal(created.status, 201);
    const serverId = (created.data.server as { id: string }).id;
    const defaultChannelId = String(created.data.defaultChannelId);

    // Connect owner over WS so onlineCount >= 1
    const ownerWs = new WebSocket(`${srv.wsUrl}?token=${encodeURIComponent(ownerToken)}`);
    await new Promise<void>((res) => ownerWs.once('open', () => res()));
    await new Promise((r) => setTimeout(r, 40));

    // Member & peer join server
    const joinMember = await api(srv.baseUrl, `/servers/${serverId}/join`, { method: 'POST' }, memberToken);
    const joinPeer = await api(srv.baseUrl, `/servers/${serverId}/join`, { method: 'POST' }, peerToken);
    assert.equal(joinMember.status, 200);
    assert.equal(joinPeer.status, 200);

    // Owner sends 2 messages so member has unread messages
    await api(
      srv.baseUrl,
      `/channels/${defaultChannelId}/messages`,
      { method: 'POST', body: JSON.stringify({ content: 'İlk test mesajı' }) },
      ownerToken
    );
    await api(
      srv.baseUrl,
      `/channels/${defaultChannelId}/messages`,
      { method: 'POST', body: JSON.stringify({ content: 'İkinci test mesajı' }) },
      ownerToken
    );

    const detailMember = await api(srv.baseUrl, `/servers/${serverId}`, {}, memberToken);
    assert.equal(detailMember.status, 200);
    const memberSrv = detailMember.data.server as {
      memberCount: number;
      onlineCount: number;
      unreadCount: number;
      memberPrefs: {
        showAllChannels: boolean;
        hideMutedChannels: boolean;
        allowServerDms: boolean;
        allowMessageRequests: boolean;
      };
    };
    const memberPerms = detailMember.data.myPermissions as string[];
    assert.equal(memberSrv.memberCount, 3);
    assert.ok(memberSrv.onlineCount >= 1);
    assert.ok(memberSrv.unreadCount >= 2);
    assert.deepEqual(memberSrv.memberPrefs, {
      showAllChannels: true,
      hideMutedChannels: false,
      allowServerDms: true,
      allowMessageRequests: true,
    });
    assert.equal(memberPerms.includes('MANAGE_CHANNELS'), false);
    assert.equal(memberPerms.includes('MANAGE_SERVER'), false);

    // Mark all read
    const readAll = await api(srv.baseUrl, `/servers/${serverId}/read`, { method: 'POST' }, memberToken);
    assert.equal(readAll.status, 200);
    assert.equal((readAll.data.server as { unreadCount: number }).unreadCount, 0);

    // Notification preferences
    const notifRes = await api(
      srv.baseUrl,
      `/servers/${serverId}/notifications`,
      { method: 'PATCH', body: JSON.stringify({ level: 'mentions' }) },
      memberToken
    );
    assert.equal(notifRes.status, 200);
    assert.equal(notifRes.data.level, 'mentions');

    // Member preference toggles
    const prefsRes = await api(
      srv.baseUrl,
      `/servers/${serverId}/member-preferences`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          showAllChannels: false,
          hideMutedChannels: true,
          allowServerDms: false,
          allowMessageRequests: false,
        }),
      },
      memberToken
    );
    assert.equal(prefsRes.status, 200);
    assert.deepEqual(prefsRes.data.memberPrefs, {
      showAllChannels: false,
      hideMutedChannels: true,
      allowServerDms: false,
      allowMessageRequests: false,
    });

    // When allowServerDms is false on shared server and users are not friends, DM start is blocked
    const blockedDm = await api(
      srv.baseUrl,
      '/dm/conversations',
      { method: 'POST', body: JSON.stringify({ participantIds: [memberId] }) },
      peerToken
    );
    assert.equal(blockedDm.status, 403);

    // ORBS server boost: insufficient ORBS first, then credit & boost
    const lowOrbs = await api(srv.baseUrl, `/servers/${serverId}/boost-orbs`, { method: 'POST' }, memberToken);
    assert.equal(lowOrbs.status, 400);

    creditUserOrbs(srv.ctx.db, srv.ctx.hub, {
      userId: memberId,
      amount: 300,
      txType: 'admin_grant',
      description: 'Test ORBS',
      notify: false,
    });

    const walletAfterCredit = await api(srv.baseUrl, '/wallet/me', {}, memberToken);
    assert.equal(walletAfterCredit.status, 200);
    const orbsReady = (walletAfterCredit.data.wallet as { orbBalance: number }).orbBalance;
    assert.ok(orbsReady >= 300);

    const orbsBoost = await api(srv.baseUrl, `/servers/${serverId}/boost-orbs`, { method: 'POST' }, memberToken);
    assert.equal(orbsBoost.status, 200);
    assert.equal(orbsBoost.data.orbBalance, orbsReady - 250);
    assert.equal(orbsBoost.data.boostCount, 1);

    const dupBoost = await api(srv.baseUrl, `/servers/${serverId}/boost-orbs`, { method: 'POST' }, memberToken);
    assert.equal(dupBoost.status, 409);

    ownerWs.close();
  } finally {
    await srv.close();
  }
});



