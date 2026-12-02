import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createOrbitServer } from '../src/server/app.ts';
import { clearRateLimitBuckets, FOUNDER_EMAIL } from '../src/server/auth.ts';

function startTestServer() {
  clearRateLimitBuckets();
  const tempDb = path.join(os.tmpdir(), `orbit-econ-test-${Date.now()}-${Math.random().toString(36).slice(2)}.db`);
  const ctx = createOrbitServer(tempDb);
  return new Promise<{
    baseUrl: string;
    ctx: typeof ctx;
    close: () => Promise<void>;
  }>((resolve) => {
    ctx.httpServer.listen(0, '127.0.0.1', () => {
      const addr = ctx.httpServer.address();
      if (!addr || typeof addr === 'string') throw new Error('Invalid address');
      resolve({
        baseUrl: `http://127.0.0.1:${addr.port}/api`,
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

test('ORBIT Tasks, ORBS Wallet, Market Atomic Concurrency, Equip Auth, Leaderboard, Notification Delete & Founder RBAC', async () => {
  const srv = await startTestServer();
  try {
    // Register Alice & Bob
    const u1 = await api(srv.baseUrl, '/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: 'alice_econ@example.com',
        username: 'alice_econ',
        displayName: 'Alice Econ',
        password: 'Password123!',
      }),
    });
    assert.equal(u1.status, 201);
    const aliceToken = String(u1.data.token);
    const aliceId = (u1.data.profile as { userId: string }).userId;

    const u2 = await api(srv.baseUrl, '/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: 'bob_econ@example.com',
        username: 'bob_econ',
        displayName: 'Bob Econ',
        password: 'Password123!',
      }),
    });
    assert.equal(u2.status, 201);
    const bobToken = String(u2.data.token);
    const bobId = (u2.data.profile as { userId: string }).userId;

    // 1. Founder RBAC checks (Alice is regular user -> 403)
    const nonFounderOverview = await api(srv.baseUrl, '/founder/economy/overview', {}, aliceToken);
    assert.equal(nonFounderOverview.status, 403);
    const nonFounderGrant = await api(
      srv.baseUrl,
      '/founder/economy/grant',
      { method: 'POST', body: JSON.stringify({ userId: aliceId, amountDelta: 500, reason: 'hack' }) },
      aliceToken
    );
    assert.equal(nonFounderGrant.status, 403);

    // Bootstrap Founder account & session via /auth/activate-founder
    const fActivate = await api(srv.baseUrl, '/auth/activate-founder', {
      method: 'POST',
      body: JSON.stringify({
        email: FOUNDER_EMAIL,
        password: 'FounderSecurePassword123!',
        displayName: 'Bilal (Kurucu)',
      }),
    });
    assert.equal(fActivate.status, 200);
    const founderToken = String(fActivate.data.token);

    // 2. Tasks system: GET /tasks/me returns seeded multi-category tasks
    const tasksRes = await api(srv.baseUrl, '/tasks/me', {}, aliceToken);
    assert.equal(tasksRes.status, 200);
    const tasks = tasksRes.data.tasks as Array<{
      id: string;
      questType: string;
      requiresStart: boolean;
      started: boolean;
      completed: boolean;
      claimed: boolean;
      rewardXp: number;
      rewardOrbs: number;
    }>;
    assert.ok(tasks.length >= 10, 'Expected seeded tasks across categories');
    const categories = new Set(tasks.map((t) => t.questType));
    assert.ok(categories.has('daily') && categories.has('weekly') && categories.has('starter'));

    // Find an incomplete task requiring start or create a custom Founder task
    const createdTaskRes = await api(
      srv.baseUrl,
      '/founder/tasks',
      {
        method: 'POST',
        body: JSON.stringify({
          title: 'İlk Kanal Mesajını At',
          description: 'Topluluk kanalına 1 mesaj gönder',
          questType: 'community',
          targetAction: 'message',
          targetCount: 1,
          difficulty: 'easy',
          rewardXp: 40,
          rewardOrbs: 75,
          requiresStart: true,
          isActive: true,
        }),
      },
      founderToken
    );
    assert.equal(createdTaskRes.status, 201);
    const customTaskId = String(createdTaskRes.data.id);

    // Incomplete claim fails with 400
    const prematureClaim = await api(srv.baseUrl, `/tasks/${customTaskId}/claim`, { method: 'POST' }, aliceToken);
    assert.equal(prematureClaim.status, 400);

    // Start task -> send message -> claim task
    const startRes = await api(srv.baseUrl, `/tasks/${customTaskId}/start`, { method: 'POST' }, aliceToken);
    assert.equal(startRes.status, 200);

    const serverCreate = await api(
      srv.baseUrl,
      '/servers',
      { method: 'POST', body: JSON.stringify({ name: 'Ekonomi Test Sunucusu', description: 'Test', isDiscoverable: true }) },
      aliceToken
    );
    assert.equal(serverCreate.status, 201);
    const serverId = (serverCreate.data.server as { id: string }).id;
    const channelId = String(serverCreate.data.defaultChannelId);

    const msgRes = await api(
      srv.baseUrl,
      `/channels/${channelId}/messages`,
      { method: 'POST', body: JSON.stringify({ content: 'Merhaba ORBIT ekonomisi!' }) },
      aliceToken
    );
    assert.equal(msgRes.status, 201);

    const beforeClaimMe = await api(srv.baseUrl, '/auth/me', {}, aliceToken);
    const beforeClaimWallet = await api(srv.baseUrl, '/wallet/me', {}, aliceToken);
    const orbsBefore = (beforeClaimWallet.data.wallet as { orbBalance: number }).orbBalance;
    const xpBefore = (beforeClaimMe.data.profile as { xp?: number }).xp || 0;

    const claimRes = await api(srv.baseUrl, `/tasks/${customTaskId}/claim`, { method: 'POST' }, aliceToken);
    assert.equal(claimRes.status, 200);
    assert.equal(claimRes.data.xpAwarded, 40);
    assert.equal(claimRes.data.orbsAwarded, 75);

    const afterClaimProfile = claimRes.data.profile as { xp: number; orbBalance: number };
    assert.ok(afterClaimProfile.xp >= xpBefore + 40, 'XP must increase by at least task reward');
    assert.ok(afterClaimProfile.orbBalance >= orbsBefore + 75, 'ORBS balance must increase by at least task reward');
    const afterClaimWallet = await api(srv.baseUrl, '/wallet/me?filter=earned', {}, aliceToken);
    const txs = afterClaimWallet.data.transactions as Array<{ txType: string; amount: number; referenceId: string | null }>;
    assert.ok(txs.some((t) => t.txType === 'task_reward' && t.amount === 75 && t.referenceId === customTaskId));

    // Double claim rejected with 409
    const doubleClaim = await api(srv.baseUrl, `/tasks/${customTaskId}/claim`, { method: 'POST' }, aliceToken);
    assert.equal(doubleClaim.status, 409);

    // 3. Wallet filters & Founder ORBS grant
    const grantAlice = await api(
      srv.baseUrl,
      '/founder/economy/grant',
      { method: 'POST', body: JSON.stringify({ userId: aliceId, amountDelta: 500, reason: 'Test bütçesi' }) },
      founderToken
    );
    assert.equal(grantAlice.status, 200);

    const grantBob = await api(
      srv.baseUrl,
      '/founder/economy/grant',
      { method: 'POST', body: JSON.stringify({ userId: bobId, amountDelta: 500, reason: 'Test bütçesi' }) },
      founderToken
    );
    assert.equal(grantBob.status, 200);

    const earnedWallet = await api(srv.baseUrl, '/wallet/me?filter=earned', {}, aliceToken);
    assert.equal(earnedWallet.status, 200);
    const earnedTxs = earnedWallet.data.transactions as Array<{ amount: number }>;
    assert.ok(earnedTxs.every((tx) => tx.amount > 0));

    // 4. Market product creation, insufficient balance check, concurrent limited stock race, equip/unequip
    const limitedProdRes = await api(
      srv.baseUrl,
      '/founder/market/products',
      {
        method: 'POST',
        body: JSON.stringify({
          slug: 'sinirli-yildiz-efekti',
          title: 'Sınırlı Yıldız Efekti',
          description: 'Tek stoklu sınırlı sohbet efekti',
          category: 'chat_effect',
          rarity: 'cosmic',
          priceOrbs: 300,
          discountPercent: 0,
          equipSlot: 'chat_effect',
          equipValue: 'starlight',
          previewColor: '#A855F7',
          isFeatured: true,
          isNew: true,
          isLimited: true,
          stockTotal: 1,
          isActive: true,
        }),
      },
      founderToken
    );
    assert.equal(limitedProdRes.status, 201);
    const limitedProductId = String(limitedProdRes.data.id);

    // Expensive item Alice cannot afford
    const priceyProdRes = await api(
      srv.baseUrl,
      '/founder/market/products',
      {
        method: 'POST',
        body: JSON.stringify({
          slug: 'ultra-pahali-unvan',
          title: 'Ultra Pahalı Unvan',
          description: 'Yetersiz bakiye testi',
          category: 'title',
          rarity: 'legendary',
          priceOrbs: 9000,
          discountPercent: 0,
          equipSlot: 'title',
          equipValue: 'İmparator',
          previewColor: '#F59E0B',
          isActive: true,
        }),
      },
      founderToken
    );
    assert.equal(priceyProdRes.status, 201);
    const tooExpensive = await api(
      srv.baseUrl,
      `/market/products/${String(priceyProdRes.data.id)}/buy`,
      { method: 'POST' },
      aliceToken
    );
    assert.equal(tooExpensive.status, 400);

    // Concurrent race: Alice & Bob buy 1-stock limited item simultaneously -> strictly 1 winner
    const [raceAlice, raceBob] = await Promise.all([
      api(srv.baseUrl, `/market/products/${limitedProductId}/buy`, { method: 'POST' }, aliceToken),
      api(srv.baseUrl, `/market/products/${limitedProductId}/buy`, { method: 'POST' }, bobToken),
    ]);
    const statuses = [raceAlice.status, raceBob.status].sort();
    assert.deepEqual(statuses, [200, 409], 'Strictly 1 buyer may win limited stock=1 item');

    const winnerToken = raceAlice.status === 200 ? aliceToken : bobToken;
    const loserToken = raceAlice.status === 200 ? bobToken : aliceToken;

    // Duplicate purchase by winner returns 409
    const dupBuy = await api(srv.baseUrl, `/market/products/${limitedProductId}/buy`, { method: 'POST' }, winnerToken);
    assert.equal(dupBuy.status, 409);

    // Winner equips item -> persists on /auth/me; Unequip removes it
    const equipRes = await api(srv.baseUrl, `/inventory/${limitedProductId}/equip`, { method: 'POST' }, winnerToken);
    assert.equal(equipRes.status, 200);
    const meAfterEquip = await api(srv.baseUrl, '/auth/me', {}, winnerToken);
    assert.equal((meAfterEquip.data.profile as { equippedChatEffect: string }).equippedChatEffect, 'starlight');

    // Loser cannot spoof unowned item via PATCH /users/me/profile
    const spoofEquip = await api(
      srv.baseUrl,
      '/users/me/profile',
      { method: 'PATCH', body: JSON.stringify({ equippedChatEffect: 'starlight', equippedTitle: 'Sahte Unvan' }) },
      loserToken
    );
    assert.equal(spoofEquip.status, 403);

    const unequipRes = await api(srv.baseUrl, `/inventory/${limitedProductId}/unequip`, { method: 'POST' }, winnerToken);
    assert.equal(unequipRes.status, 200);
    const meAfterUnequip = await api(srv.baseUrl, '/auth/me', {}, winnerToken);
    assert.equal((meAfterUnequip.data.profile as { equippedChatEffect: string }).equippedChatEffect, 'none');

    // 5. Multi-category Global & Server Leaderboard
    for (const cat of ['xp', 'level', 'orbs', 'tasks', 'active', 'weekly', 'monthly']) {
      const lb = await api(srv.baseUrl, `/leaderboard?category=${cat}`, {}, aliceToken);
      assert.equal(lb.status, 200);
      assert.ok(Array.isArray(lb.data.entries));
    }
    const nonMemberServerLb = await api(srv.baseUrl, `/leaderboard?category=xp&serverId=${serverId}`, {}, bobToken);
    assert.equal(nonMemberServerLb.status, 403);

    // 6. Single-item Notification deletion
    const notifId = `notif_test_${crypto.randomUUID().slice(0, 8)}`;
    srv.ctx.db
      .prepare(
        `INSERT INTO notifications (id, user_id, type, title, body, actor_id, link, is_read)
         VALUES (?, ?, 'orbs_earned', 'Test Bildirimi', '50 ORBS kazandın', NULL, '/wallet', 0)`
      )
      .run(notifId, aliceId);

    // Bob cannot delete Alice's notification
    const bobDeleteAttempt = await api(srv.baseUrl, `/notifications/${notifId}`, { method: 'DELETE' }, bobToken);
    assert.equal(bobDeleteAttempt.status, 404);

    // Alice deletes her notification cleanly
    const aliceDelete = await api(srv.baseUrl, `/notifications/${notifId}`, { method: 'DELETE' }, aliceToken);
    assert.equal(aliceDelete.status, 200);

    const listAfterDel = await api(srv.baseUrl, '/notifications', {}, aliceToken);
    const remainingIds = ((listAfterDel.data.notifications as Array<{ id: string }>) || []).map((n) => n.id);
    assert.ok(!remainingIds.includes(notifId));

    // 7. Founder Economy Overview & Custom Achievement creation + grant
    const founderOverview = await api(srv.baseUrl, '/founder/economy/overview', {}, founderToken);
    assert.equal(founderOverview.status, 200);
    assert.ok((founderOverview.data.totalCirculatingOrbs as number) > 0);
    assert.equal(founderOverview.data.totalPurchases, 1);

    const customAchRes = await api(
      srv.baseUrl,
      '/founder/achievements',
      {
        method: 'POST',
        body: JSON.stringify({
          key: 'ekonomi_kahramani',
          title: 'Ekonomi Kahramanı',
          description: 'Kurucu tarafından tanımlanan test başarısı',
          category: 'community',
          rarity: 'epic',
          target: 1,
          xpReward: 120,
          rewardOrbs: 90,
          color: '#7C3AED',
        }),
      },
      founderToken
    );
    assert.equal(customAchRes.status, 201);

    const grantAchRes = await api(
      srv.baseUrl,
      '/founder/achievements/grant',
      { method: 'POST', body: JSON.stringify({ userId: aliceId, achievementKey: 'ekonomi_kahramani' }) },
      founderToken
    );
    assert.equal(grantAchRes.status, 200);
  } finally {
    await srv.close();
  }
});
