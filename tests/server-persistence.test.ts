import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { createOrbitServer } from '../src/server/app.ts';
import { clearRateLimitBuckets } from '../src/server/auth.ts';
import { checkpointDb, runMigrations } from '../src/db/database.ts';
import { upsertGoogleUserAccount } from '../src/server/routes/authRoutes.ts';
import type { WorkspaceSnapshot } from '../src/shared/types.ts';

function cleanupDbFiles(dbPath: string) {
  for (const suffix of ['', '-wal', '-shm']) {
    const target = `${dbPath}${suffix}`;
    if (fs.existsSync(target)) {
      fs.unlinkSync(target);
    }
  }
}

function startIsolatedServer() {
  clearRateLimitBuckets();
  const tempDb = path.join(
    os.tmpdir(),
    `orbit-persist-test-${Date.now()}-${Math.random().toString(36).slice(2)}.db`
  );
  const ctx = createOrbitServer(tempDb);
  return new Promise<{
    baseUrl: string;
    dbPath: string;
    ctx: typeof ctx;
    close: () => Promise<void>;
  }>((resolve) => {
    ctx.httpServer.listen(0, '127.0.0.1', () => {
      const addr = ctx.httpServer.address();
      if (!addr || typeof addr === 'string') throw new Error('Invalid test server address');
      resolve({
        baseUrl: `http://127.0.0.1:${addr.port}/api`,
        dbPath: tempDb,
        ctx,
        close: () =>
          new Promise<void>((res) => {
            ctx.hub.close();
            ctx.httpServer.close(() => {
              ctx.db.close();
              cleanupDbFiles(tempDb);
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

test('WAL TRUNCATE checkpoint flushes dirty WAL bytes and migration 025 columns exist', async () => {
  const srv = await startIsolatedServer();
  try {
    const reg = await api(srv.baseUrl, '/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: 'walcheck@example.com',
        username: 'wal_checker',
        displayName: 'WAL Checker',
        password: 'Password123!',
      }),
    });
    assert.equal(reg.status, 201);
    const token = String(reg.data.token);

    const patch = await api(
      srv.baseUrl,
      '/users/me/settings',
      { method: 'PATCH', body: JSON.stringify({ chatTheme: 'neon', sensitiveMediaFilter: 'block' }) },
      token
    );
    assert.equal(patch.status, 200);

    checkpointDb(srv.ctx.db, 'TRUNCATE');
    const walPath = `${srv.dbPath}-wal`;
    const walSize = fs.existsSync(walPath) ? fs.statSync(walPath).size : 0;
    assert.equal(walSize, 0, 'TRUNCATE checkpoint must flush WAL to 0 bytes');

    const profileCols = srv.ctx.db.prepare(`PRAGMA table_info(profiles)`).all() as Array<{ name: string }>;
    const settingsCols = srv.ctx.db.prepare(`PRAGMA table_info(user_settings)`).all() as Array<{ name: string }>;
    assert.ok(profileCols.some((c) => c.name === 'client_updated_at_ms'));
    assert.ok(settingsCols.some((c) => c.name === 'client_updated_at_ms'));
  } finally {
    await srv.close();
  }
});

test('Full reset recovery: /sync/snapshot exports and /sync/restore rebuilds servers, channels, roles, settings, profile, and connected apps', async () => {
  const originalSrv = await startIsolatedServer();
  let capturedSnapshot: WorkspaceSnapshot;
  let customServerId = '';
  let categoryId = '';
  let customChannelId = '';
  let customRoleId = '';

  try {
    const reg = await api(originalSrv.baseUrl, '/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: 'recover@example.com',
        username: 'recover_owner',
        displayName: 'Kurtarılacak Kullanıcı',
        password: 'Password123!',
      }),
    });
    assert.equal(reg.status, 201);
    const token = String(reg.data.token);

    // Customize profile
    const profRes = await api(
      originalSrv.baseUrl,
      '/users/me/profile',
      {
        method: 'PATCH',
        body: JSON.stringify({
          displayName: 'Bilal Kurtarma',
          bio: 'Kalıcı profil açıklaması',
          bannerColor: '#0EA5E9',
          pronouns: 'o/onun',
          websiteUrl: 'https://orbit.example.com',
          activityType: 'coding',
          activityText: 'Kalıcılık testi',
          profileThemeColor: '#10B981',
        }),
      },
      token
    );
    assert.equal(profRes.status, 200);

    // Customize all types of settings (including Content & Social + Appearance)
    const setRes = await api(
      originalSrv.baseUrl,
      '/users/me/settings',
      {
        method: 'PATCH',
        body: JSON.stringify({
          theme: 'light',
          chatTheme: 'neon',
          fontSize: 'lg',
          messageDensity: 'compact',
          sensitiveMediaFilter: 'block',
          linkPreviewsEnabled: false,
          messageRequestsEnabled: false,
          autoplayAnimations: false,
          analyticsOptIn: false,
          personalizeExperience: false,
        }),
      },
      token
    );
    assert.equal(setRes.status, 200);

    // Create owned server + category + child channel + custom role with permissions
    const srvCreate = await api(
      originalSrv.baseUrl,
      '/servers',
      {
        method: 'POST',
        body: JSON.stringify({
          name: 'Kalıcı Topluluk',
          description: 'Konteyner sıfırlamasından kurtulacak sunucu',
          accentColor: '#10B981',
          themePreset: 'aurora',
          isDiscoverable: false,
        }),
      },
      token
    );
    assert.equal(srvCreate.status, 201);
    customServerId = (srvCreate.data.server as { id: string }).id;

    const srvPatch = await api(
      originalSrv.baseUrl,
      `/servers/${customServerId}/identity`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          accentColor: '#10B981',
          themePreset: 'aurora',
        }),
      },
      token
    );
    assert.equal(srvPatch.status, 200);

    const catRes = await api(
      originalSrv.baseUrl,
      `/servers/${customServerId}/channels`,
      { method: 'POST', body: JSON.stringify({ name: 'Özel Kategori', type: 'category' }) },
      token
    );
    assert.equal(catRes.status, 201);
    categoryId = String(catRes.data.channelId);

    const chRes = await api(
      originalSrv.baseUrl,
      `/servers/${customServerId}/channels`,
      {
        method: 'POST',
        body: JSON.stringify({
          name: 'duyuru-odasi',
          type: 'announcement',
          parentId: categoryId,
          topic: 'Önemli duyurular',
          isPrivate: false,
          slowmodeSeconds: 15,
        }),
      },
      token
    );
    assert.equal(chRes.status, 201);
    customChannelId = String(chRes.data.channelId);

    const chPatchRes = await api(
      originalSrv.baseUrl,
      `/channels/${customChannelId}`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          slowmodeSeconds: 15,
        }),
      },
      token
    );
    assert.equal(chPatchRes.status, 200);

    const roleRes = await api(
      originalSrv.baseUrl,
      `/servers/${customServerId}/roles`,
      {
        method: 'POST',
        body: JSON.stringify({
          name: 'Moderatör',
          color: '#F59E0B',
          hoist: true,
          mentionable: true,
          permissions: ['MANAGE_CHANNELS', 'PIN_MESSAGES', 'SEND_MESSAGES'],
        }),
      },
      token
    );
    assert.equal(roleRes.status, 201);
    customRoleId = String(roleRes.data.roleId);

    // Authorize connected app
    const appRes = await api(
      originalSrv.baseUrl,
      '/users/me/connected-apps',
      {
        method: 'POST',
        body: JSON.stringify({
          appKey: 'orbit-pwa-sync',
          appName: 'ORBIT Mobil & Masaüstü PWA',
          appType: 'orbit_integration',
          description: 'Offline sync integration',
          scopes: ['Kimlik & Profil Okuma', 'Oturum Senkronizasyonu'],
        }),
      },
      token
    );
    assert.equal(appRes.status, 201);

    // Export snapshot
    const snapRes = await api(originalSrv.baseUrl, '/sync/snapshot', {}, token);
    assert.equal(snapRes.status, 200);
    capturedSnapshot = snapRes.data as unknown as WorkspaceSnapshot;

    assert.ok((capturedSnapshot.profile.clientUpdatedAtMs || 0) > 0);
    assert.ok((capturedSnapshot.settings.clientUpdatedAtMs || 0) > 0);
    assert.equal(capturedSnapshot.settings.chatTheme, 'neon');
    assert.equal(capturedSnapshot.settings.sensitiveMediaFilter, 'block');
    assert.equal(capturedSnapshot.settings.linkPreviewsEnabled, false);
    assert.equal(capturedSnapshot.ownedServers.length, 1);
    assert.ok(capturedSnapshot.ownedServers[0].channels.some((c) => c.id === customChannelId && c.parentId === categoryId));
    assert.ok(capturedSnapshot.ownedServers[0].roles.some((r) => r.id === customRoleId && r.permissions.includes('PIN_MESSAGES')));
    assert.equal(capturedSnapshot.connectedApps.length, 1);
  } finally {
    await originalSrv.close();
  }

  // Simulate brand new container disk / reset SQLite DB
  const resetSrv = await startIsolatedServer();
  try {
    const freshReg = await api(resetSrv.baseUrl, '/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: 'recover@example.com',
        username: 'recover_owner',
        displayName: 'Yeni Sıfır Hesap',
        password: 'Password123!',
      }),
    });
    assert.equal(freshReg.status, 201);
    const freshToken = String(freshReg.data.token);

    // Ensure fresh DB has no owned custom server yet
    const beforeServers = await api(resetSrv.baseUrl, '/servers', {}, freshToken);
    assert.equal(beforeServers.status, 200);
    assert.equal((beforeServers.data.servers as Array<{ id: string }>).some((s) => s.id === customServerId), false);

    // Push snapshot with newer client timestamps (simulating Firestore cloud backup)
    const futureMs = Date.now() + 5_000;
    const restoreRes = await api(
      resetSrv.baseUrl,
      '/sync/restore',
      {
        method: 'POST',
        body: JSON.stringify({
          profile: { ...capturedSnapshot.profile, clientUpdatedAtMs: futureMs },
          settings: { ...capturedSnapshot.settings, clientUpdatedAtMs: futureMs },
          ownedServers: capturedSnapshot.ownedServers,
          connectedApps: capturedSnapshot.connectedApps,
        }),
      },
      freshToken
    );
    assert.equal(restoreRes.status, 200);
    const restoredSummary = restoreRes.data.restored as {
      settingsRestored: boolean;
      profileRestored: boolean;
      serversCreated: number;
      channelsCreated: number;
      rolesCreated: number;
      appsCreated: number;
    };
    assert.equal(restoredSummary.settingsRestored, true);
    assert.equal(restoredSummary.profileRestored, true);
    assert.equal(restoredSummary.serversCreated, 1);
    assert.ok(restoredSummary.channelsCreated >= 3);
    assert.ok(restoredSummary.rolesCreated >= 3);
    assert.equal(restoredSummary.appsCreated, 1);

    // Verify restored profile + settings via /auth/me
    const meAfter = await api(resetSrv.baseUrl, '/auth/me', {}, freshToken);
    assert.equal(meAfter.status, 200);
    const pAfter = meAfter.data.profile as WorkspaceSnapshot['profile'];
    const sAfter = meAfter.data.settings as WorkspaceSnapshot['settings'];
    assert.equal(pAfter.displayName, 'Bilal Kurtarma');
    assert.equal(pAfter.bio, 'Kalıcı profil açıklaması');
    assert.equal(pAfter.bannerColor, '#0EA5E9');
    assert.equal(pAfter.profileThemeColor, '#10B981');
    assert.equal(sAfter.theme, 'light');
    assert.equal(sAfter.chatTheme, 'neon');
    assert.equal(sAfter.fontSize, 'lg');
    assert.equal(sAfter.sensitiveMediaFilter, 'block');
    assert.equal(sAfter.linkPreviewsEnabled, false);
    assert.equal(sAfter.autoplayAnimations, false);
    assert.equal(sAfter.analyticsOptIn, false);

    // Verify restored server, channels (including parentId category link), and role permissions
    const srvDetail = await api(resetSrv.baseUrl, `/servers/${customServerId}`, {}, freshToken);
    assert.equal(srvDetail.status, 200);
    assert.equal((srvDetail.data.server as { name: string; accentColor: string }).name, 'Kalıcı Topluluk');
    assert.equal((srvDetail.data.server as { accentColor: string }).accentColor, '#10B981');
    const restoredChannels = srvDetail.data.channels as Array<{ id: string; parentId: string | null; slowmodeSeconds: number }>;
    const restoredAnnouncement = restoredChannels.find((c) => c.id === customChannelId);
    assert.ok(restoredAnnouncement);
    assert.equal(restoredAnnouncement?.parentId, categoryId);
    assert.equal(restoredAnnouncement?.slowmodeSeconds, 15);
    const restoredRoles = srvDetail.data.roles as Array<{ id: string; name: string; permissions: string[] }>;
    const modRole = restoredRoles.find((r) => r.id === customRoleId);
    assert.ok(modRole);
    assert.ok(modRole?.permissions.includes('PIN_MESSAGES'));

    // Verify restored connected apps
    const appsAfter = await api(resetSrv.baseUrl, '/users/me/connected-apps', {}, freshToken);
    assert.equal(appsAfter.status, 200);
    assert.ok(
      (appsAfter.data.authorizedApps as Array<{ appKey: string }>).some((a) => a.appKey === 'orbit-pwa-sync')
    );

    // Timestamp conflict guard: older snapshot must NOT overwrite newer local settings
    const staleRestore = await api(
      resetSrv.baseUrl,
      '/sync/restore',
      {
        method: 'POST',
        body: JSON.stringify({
          settings: { chatTheme: 'minimal', theme: 'dark', clientUpdatedAtMs: 1000 },
          profile: { bio: 'Eski veri', clientUpdatedAtMs: 1000 },
        }),
      },
      freshToken
    );
    assert.equal(staleRestore.status, 200);
    assert.equal((staleRestore.data.restored as { settingsRestored: boolean }).settingsRestored, false);
    assert.equal((staleRestore.data.restored as { profileRestored: boolean }).profileRestored, false);

    const meCheckStale = await api(resetSrv.baseUrl, '/auth/me', {}, freshToken);
    assert.equal((meCheckStale.data.settings as { chatTheme: string }).chatTheme, 'neon');
    assert.equal((meCheckStale.data.profile as { bio: string }).bio, 'Kalıcı profil açıklaması');
  } finally {
    await resetSrv.close();
  }
});

test('Security & Tombstone boundaries: /sync/restore skips deleted servers, rejects server hijacking, and filters forged permissions', async () => {
  const srv = await startIsolatedServer();
  try {
    const u1 = await api(srv.baseUrl, '/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email: 'sec1@example.com', username: 'sec_owner', displayName: 'Sec Owner', password: 'Password123!' }),
    });
    const u2 = await api(srv.baseUrl, '/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email: 'sec2@example.com', username: 'sec_attacker', displayName: 'Sec Attacker', password: 'Password123!' }),
    });
    assert.equal(u1.status, 201);
    assert.equal(u2.status, 201);

    const ownerToken = String(u1.data.token);
    const attackerToken = String(u2.data.token);

    const ownerServer = await api(
      srv.baseUrl,
      '/servers',
      { method: 'POST', body: JSON.stringify({ name: 'Protected Server', isDiscoverable: false }) },
      ownerToken
    );
    assert.equal(ownerServer.status, 201);
    const protectedServerId = (ownerServer.data.server as { id: string }).id;

    // 1. Attacker attempts to overwrite/hijack Owner's server ID and sneak forged permission on their own server
    const attackRestore = await api(
      srv.baseUrl,
      '/sync/restore',
      {
        method: 'POST',
        body: JSON.stringify({
          ownedServers: [
            {
              id: protectedServerId,
              name: 'Hijacked Name',
              channels: [{ id: 'ch-hijack-1', name: 'hijacked', type: 'text', position: 0 }],
            },
            {
              id: 'srv-deleted-tombstone',
              name: 'Silinmis Sunucu',
              deleted: true,
              channels: [{ id: 'ch-del-1', name: 'genel', type: 'text', position: 0 }],
            },
            {
              id: 'srv-attacker-own',
              name: 'Attacker Own',
              roles: [
                {
                  id: 'role-forged-1',
                  name: 'Custom',
                  permissions: ['SEND_MESSAGES', 'HACK_SUPERUSER', 'DROP_DATABASE'],
                },
              ],
            },
          ],
        }),
      },
      attackerToken
    );
    assert.equal(attackRestore.status, 200);
    const restored = attackRestore.data.restored as { serversCreated: number };
    assert.equal(restored.serversCreated, 1, 'Only attacker own non-deleted server should be created');

    // Confirm protected server was untouched and attacker is NOT a member
    const ownerDetail = await api(srv.baseUrl, `/servers/${protectedServerId}`, {}, ownerToken);
    assert.equal(ownerDetail.status, 200);
    assert.equal((ownerDetail.data.server as { name: string }).name, 'Protected Server');
    assert.equal(
      (ownerDetail.data.channels as Array<{ id: string }>).some((c) => c.id === 'ch-hijack-1'),
      false
    );

    const attackerAccess = await api(srv.baseUrl, `/servers/${protectedServerId}`, {}, attackerToken);
    assert.equal(attackerAccess.status, 403);

    // Confirm deleted tombstone server was NOT created
    const deletedRow = srv.ctx.db
      .prepare(`SELECT id FROM servers WHERE id = ?`)
      .get('srv-deleted-tombstone');
    assert.equal(deletedRow, undefined);
    const attackerServers = await api(srv.baseUrl, '/servers', {}, attackerToken);
    assert.equal(
      (attackerServers.data.servers as Array<{ id: string }>).some((s) => s.id === 'srv-deleted-tombstone'),
      false
    );

    // Confirm forged permissions were stripped cleanly
    const attackerOwnDetail = await api(srv.baseUrl, '/servers/srv-attacker-own', {}, attackerToken);
    assert.equal(attackerOwnDetail.status, 200);
    const forgedRole = (attackerOwnDetail.data.roles as Array<{ id: string; permissions: string[] }>).find(
      (r) => r.id === 'role-forged-1'
    );
    assert.ok(forgedRole);
    assert.deepEqual(forgedRole?.permissions, ['SEND_MESSAGES']);
  } finally {
    await srv.close();
  }
});

test('Legacy DB auto-repair adds missing Profile Studio columns and restores Studio cosmetics', async () => {
  clearRateLimitBuckets();
  const legacyDbPath = path.join(
    os.tmpdir(),
    `orbit-legacy-repair-${Date.now()}-${Math.random().toString(36).slice(2)}.db`
  );

  // Build an existing DB where migration 026 is recorded WITHOUT card_frame_style & server_card_frame_style
  const preDb = new Database(legacyDbPath);
  runMigrations(preDb);
  preDb.exec(`ALTER TABLE profiles DROP COLUMN card_frame_style;`);
  preDb.exec(`ALTER TABLE server_members DROP COLUMN server_card_frame_style;`);
  preDb.close();

  // Boot server against that pre-existing DB (must auto-repair without throwing on Google Sign-In or Profile Studio)
  const ctx = createOrbitServer(legacyDbPath);
  const baseUrl = await new Promise<string>((resolve) => {
    ctx.httpServer.listen(0, '127.0.0.1', () => {
      const addr = ctx.httpServer.address();
      if (!addr || typeof addr === 'string') throw new Error('Invalid address');
      resolve(`http://127.0.0.1:${addr.port}/api`);
    });
  });

  try {
    const profileCols = ctx.db.prepare(`PRAGMA table_info(profiles)`).all() as Array<{ name: string }>;
    const memberCols = ctx.db.prepare(`PRAGMA table_info(server_members)`).all() as Array<{ name: string }>;
    assert.ok(profileCols.some((c) => c.name === 'card_frame_style'), 'profiles.card_frame_style must be repaired');
    assert.ok(
      memberCols.some((c) => c.name === 'server_card_frame_style'),
      'server_members.server_card_frame_style must be repaired'
    );

    // Founder Google upsert + /auth/me must succeed immediately after repair
    const founder = upsertGoogleUserAccount(ctx.db, {
      sub: 'legacy-founder-sub',
      email: 'bilalbaltaci1999@gmail.com',
      emailVerified: true,
      name: 'Bilal',
      picture: 'https://lh3.googleusercontent.com/a/founder',
    });
    assert.ok(founder?.userId);

    const loginRes = await api(baseUrl, '/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: 'studio_user@example.com',
        username: 'studio_user',
        displayName: 'Studio User',
        password: 'Password123!',
      }),
    });
    assert.equal(loginRes.status, 201);
    const token = String(loginRes.data.token);

    // Create a server and update both global & per-server Profile Studio fields
    const srvRes = await api(
      baseUrl,
      '/servers',
      { method: 'POST', body: JSON.stringify({ name: 'Studio Server', customBadgeLabel: 'ORBT', customBadgeColor: '#A855F7', isDiscoverable: false }) },
      token
    );
    assert.equal(srvRes.status, 201);
    const serverId = String((srvRes.data.server as { id: string }).id);

    const globalPatch = await api(
      baseUrl,
      '/users/me/profile',
      {
        method: 'PATCH',
        body: JSON.stringify({
          cardFrameStyle: 'neon_prism',
          nameplateStyle: 'aurora_veil',
          displayNameStyle: 'cosmic',
          featuredServerId: serverId,
        }),
      },
      token
    );
    assert.equal(globalPatch.status, 200);
    const patchedProfile = globalPatch.data.profile as {
      cardFrameStyle: string;
      nameplateStyle: string;
      displayNameStyle: string;
      featuredServerId: string | null;
    };
    assert.equal(patchedProfile.cardFrameStyle, 'neon_prism');
    assert.equal(patchedProfile.nameplateStyle, 'aurora_veil');
    assert.equal(patchedProfile.displayNameStyle, 'cosmic');
    assert.equal(patchedProfile.featuredServerId, serverId);

    const srvProfilePatch = await api(
      baseUrl,
      `/servers/${serverId}/members/me/profile`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          nickname: 'Studio Nick',
          serverPronouns: 'he/him',
          serverBio: 'Sunucu içi bio',
          serverCardFrameStyle: 'galaxy_rim',
        }),
      },
      token
    );
    assert.equal(srvProfilePatch.status, 200);
    assert.equal((srvProfilePatch.data.serverProfile as { serverCardFrameStyle: string }).serverCardFrameStyle, 'galaxy_rim');

    const snap = await api(baseUrl, '/sync/snapshot', {}, token);
    assert.equal(snap.status, 200);
    assert.equal((snap.data.profile as { cardFrameStyle: string }).cardFrameStyle, 'neon_prism');
  } finally {
    await new Promise<void>((res) => {
      ctx.hub.close();
      ctx.httpServer.close(() => {
        ctx.db.close();
        cleanupDbFiles(legacyDbPath);
        res();
      });
    });
  }
});

test('Member & Invite persistence across reset: dormant stub creation, verified Google claiming, and joinedServers security gates', async () => {
  const originalSrv = await startIsolatedServer();
  let capturedOwnerSnapshot: WorkspaceSnapshot;
  let discoverableServerId = '';
  let customRoleId = '';
  let inviteCode = '';

  try {
    const ownerReg = await api(originalSrv.baseUrl, '/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: 'srv_owner@example.com',
        username: 'srv_owner',
        displayName: 'Sunucu Sahibi',
        password: 'Password123!',
      }),
    });
    assert.equal(ownerReg.status, 201);
    const ownerToken = String(ownerReg.data.token);

    const memberReg = await api(originalSrv.baseUrl, '/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: 'returning_member@example.com',
        username: 'returning_mem',
        displayName: 'Geri Dönen Üye',
        password: 'Password123!',
      }),
    });
    assert.equal(memberReg.status, 201);
    const memberToken = String(memberReg.data.token);
    const memberUserId = String((memberReg.data.profile as { userId: string }).userId);

    const srvCreate = await api(
      originalSrv.baseUrl,
      '/servers',
      {
        method: 'POST',
        body: JSON.stringify({
          name: 'Üye Yedek Sunucusu',
          description: 'Üye listesi kalıcı sunucu',
          isDiscoverable: true,
        }),
      },
      ownerToken
    );
    assert.equal(srvCreate.status, 201);
    discoverableServerId = String((srvCreate.data.server as { id: string }).id);

    const roleRes = await api(
      originalSrv.baseUrl,
      `/servers/${discoverableServerId}/roles`,
      {
        method: 'POST',
        body: JSON.stringify({
          name: 'Kıdemli Üye',
          color: '#38BDF8',
          permissions: ['SEND_MESSAGES', 'PIN_MESSAGES'],
        }),
      },
      ownerToken
    );
    assert.equal(roleRes.status, 201);
    customRoleId = String(roleRes.data.roleId);

    const invRes = await api(
      originalSrv.baseUrl,
      `/servers/${discoverableServerId}/invites`,
      { method: 'POST', body: JSON.stringify({ maxUses: 25 }) },
      ownerToken
    );
    assert.equal(invRes.status, 201);
    inviteCode = String((invRes.data.invite as { code: string }).code);

    const joinRes = await api(
      originalSrv.baseUrl,
      `/invites/${inviteCode}/join`,
      { method: 'POST', body: JSON.stringify({}) },
      memberToken
    );
    assert.equal(joinRes.status, 200);

    // Assign custom role & customize per-server profile for the member
    const assignRoleRes = await api(
      originalSrv.baseUrl,
      `/servers/${discoverableServerId}/members/${memberUserId}/roles`,
      { method: 'PUT', body: JSON.stringify({ roleIds: [customRoleId] }) },
      ownerToken
    );
    assert.equal(assignRoleRes.status, 200);

    const memProfileRes = await api(
      originalSrv.baseUrl,
      `/servers/${discoverableServerId}/members/me/profile`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          nickname: 'Eski Üye',
          serverBio: 'Sunucuda kalıcı not',
          serverCardFrameStyle: 'galaxy_rim',
        }),
      },
      memberToken
    );
    assert.equal(memProfileRes.status, 200);

    const snapRes = await api(originalSrv.baseUrl, '/sync/snapshot', {}, ownerToken);
    assert.equal(snapRes.status, 200);
    capturedOwnerSnapshot = snapRes.data as unknown as WorkspaceSnapshot;
    const ownedSnap = capturedOwnerSnapshot.ownedServers.find((s) => s.id === discoverableServerId);
    assert.ok(ownedSnap);
    assert.ok((ownedSnap?.members?.length || 0) >= 2);
    const exportedMem = ownedSnap?.members?.find((m) => m.userId === memberUserId);
    assert.ok(exportedMem);
    assert.equal(exportedMem?.nickname, 'Eski Üye');
    assert.equal(exportedMem?.serverCardFrameStyle, 'galaxy_rim');
    assert.ok(exportedMem?.emailHash && exportedMem.emailHash.length === 64);
    assert.equal(Object.prototype.hasOwnProperty.call(exportedMem, 'email'), false, 'Raw email must never be exported in server member snapshot');
    assert.ok(exportedMem?.roleIds.includes(customRoleId));
    assert.ok(ownedSnap?.invitations?.some((i) => i.code === inviteCode));
  } finally {
    await originalSrv.close();
  }

  // Simulate brand new container/DB after reset
  const resetSrv = await startIsolatedServer();
  try {
    const freshOwner = await api(resetSrv.baseUrl, '/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: 'srv_owner@example.com',
        username: 'srv_owner',
        displayName: 'Sunucu Sahibi',
        password: 'Password123!',
      }),
    });
    assert.equal(freshOwner.status, 201);
    const freshOwnerToken = String(freshOwner.data.token);
    const freshOwnerId = String((freshOwner.data.profile as { userId: string }).userId);

    // Owner restores server along with members & invitations
    const restoreRes = await api(
      resetSrv.baseUrl,
      '/sync/restore',
      {
        method: 'POST',
        body: JSON.stringify({
          ownedServers: capturedOwnerSnapshot.ownedServers,
        }),
      },
      freshOwnerToken
    );
    assert.equal(restoreRes.status, 200);
    const restoredSummary = restoreRes.data.restored as {
      serversCreated: number;
      membersRestored: number;
    };
    assert.equal(restoredSummary.serversCreated, 1);
    assert.ok(restoredSummary.membersRestored >= 1);

    // Verify dormant stub cannot log in via password
    const dormantLoginAttempt = await api(resetSrv.baseUrl, '/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'returning_member@example.com', password: 'Password123!' }),
    });
    assert.equal(dormantLoginAttempt.status, 401);

    // Verify member appears immediately in server detail + invite exists
    const detailBeforeClaim = await api(resetSrv.baseUrl, `/servers/${discoverableServerId}`, {}, freshOwnerToken);
    assert.equal(detailBeforeClaim.status, 200);
    const membersBeforeClaim = detailBeforeClaim.data.members as Array<{ userId: string; nickname: string | null }>;
    assert.ok(membersBeforeClaim.some((m) => m.nickname === 'Eski Üye'));

    // Now returning verified Google user signs in -> dormant stub must be claimed automatically!
    const claimed = upsertGoogleUserAccount(resetSrv.ctx.db, {
      sub: 'google-returning-member',
      email: 'returning_member@example.com',
      emailVerified: true,
      name: 'Geri Dönen Üye',
      picture: null,
    });
    assert.ok(claimed?.userId);

    const detailAfterClaim = await api(resetSrv.baseUrl, `/servers/${discoverableServerId}`, {}, freshOwnerToken);
    assert.equal(detailAfterClaim.status, 200);
    const membersAfterClaim = detailAfterClaim.data.members as Array<{
      userId: string;
      nickname: string | null;
      serverCardFrameStyle?: string;
      roleIds: string[];
    }>;
    const claimedMem = membersAfterClaim.find((m) => m.userId === claimed.userId);
    assert.ok(claimedMem, 'Returning verified user must claim dormant server membership');
    assert.equal(claimedMem?.nickname, 'Eski Üye');
    assert.equal(claimedMem?.serverCardFrameStyle, 'galaxy_rim');
    assert.ok(claimedMem?.roleIds.includes(customRoleId));

    // Also test joinedServers security gate: allow discoverable, reject private and banned
    const outsiderReg = await api(resetSrv.baseUrl, '/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: 'outsider@example.com',
        username: 'outsider_user',
        displayName: 'Outsider',
        password: 'Password123!',
      }),
    });
    assert.equal(outsiderReg.status, 201);
    const outsiderToken = String(outsiderReg.data.token);
    const outsiderId = String((outsiderReg.data.profile as { userId: string }).userId);

    const privSrv = await api(
      resetSrv.baseUrl,
      '/servers',
      { method: 'POST', body: JSON.stringify({ name: 'Gizli Sunucu', isDiscoverable: false }) },
      freshOwnerToken
    );
    assert.equal(privSrv.status, 201);
    const privateServerId = String((privSrv.data.server as { id: string }).id);

    const banDiscSrv = await api(
      resetSrv.baseUrl,
      '/servers',
      { method: 'POST', body: JSON.stringify({ name: 'Yasaklı Sunucu', isDiscoverable: true }) },
      freshOwnerToken
    );
    assert.equal(banDiscSrv.status, 201);
    const bannedServerId = String((banDiscSrv.data.server as { id: string }).id);
    resetSrv.ctx.db
      .prepare(`INSERT INTO server_bans (server_id, user_id, banned_by, reason) VALUES (?, ?, ?, ?)`)
      .run(bannedServerId, outsiderId, freshOwnerId, 'Test ban');

    const joinRestoreRes = await api(
      resetSrv.baseUrl,
      '/sync/restore',
      {
        method: 'POST',
        body: JSON.stringify({
          joinedServers: [
            { id: discoverableServerId, name: 'Üye Yedek Sunucusu', isOwner: false, isFavorite: true },
            { id: privateServerId, name: 'Gizli Sunucu', isOwner: false, isFavorite: false },
            { id: bannedServerId, name: 'Yasaklı Sunucu', isOwner: false, isFavorite: false },
          ],
        }),
      },
      outsiderToken
    );
    assert.equal(joinRestoreRes.status, 200);
    assert.equal((joinRestoreRes.data.restored as { joinedServersRestored: number }).joinedServersRestored, 1);

    const outsiderServers = await api(resetSrv.baseUrl, '/servers', {}, outsiderToken);
    const outsiderIds = (outsiderServers.data.servers as Array<{ id: string }>).map((s) => s.id);
    assert.ok(outsiderIds.includes(discoverableServerId));
    assert.equal(outsiderIds.includes(privateServerId), false, 'Must never auto-rejoin private servers');
    assert.equal(outsiderIds.includes(bannedServerId), false, 'Must never auto-rejoin banned servers');
  } finally {
    await resetSrv.close();
  }
});

test('Platform release notes publishing and Founder server member recovery', async () => {
  const srv = await startIsolatedServer();
  try {
    // Public status includes buildTag and builtin release notes
    const initialStatus = await api(srv.baseUrl, '/platform/status');
    assert.equal(initialStatus.status, 200);
    assert.ok(typeof initialStatus.data.buildTag === 'string' && initialStatus.data.buildTag.length > 0);
    assert.ok(Array.isArray(initialStatus.data.releases) && initialStatus.data.releases.length >= 1);
    assert.ok(initialStatus.data.latestRelease);

    // Activate founder account and obtain founder session token
    const founderAct = await api(srv.baseUrl, '/auth/activate-founder', {
      method: 'POST',
      body: JSON.stringify({ email: 'bilalbaltaci1999@gmail.com', password: 'FounderPass123!' }),
    });
    assert.equal(founderAct.status, 200);
    const founderToken = String(founderAct.data.token);

    // Founder publishes a live release note and bumps appVersion
    const pubRes = await api(
      srv.baseUrl,
      '/founder/releases',
      {
        method: 'POST',
        body: JSON.stringify({
          version: '2.7.0',
          title: 'Canlı Güncelleme Test Sürümü',
          summary: 'Yeni özellikler yayınlandı.',
          highlights: [
            { category: 'feature', title: 'Yeni Özellikler Kartı', description: 'Güncellemeleri ekranda gösterir.' },
            { category: 'security', title: 'Üye Kurtarma', description: 'Silinen üyeleri geri getirir.' },
          ],
          bumpAppVersion: true,
        }),
      },
      founderToken
    );
    assert.equal(pubRes.status, 201);
    const createdReleaseId = String(pubRes.data.id);

    const updatedStatus = await api(srv.baseUrl, '/platform/status');
    assert.equal(updatedStatus.status, 200);
    assert.equal(updatedStatus.data.appVersion, '2.7.0');
    assert.equal((updatedStatus.data.latestRelease as { version: string }).version, '2.7.0');

    // Create a custom server with a historical message author missing from server_members, then recover
    const memberReg = await api(srv.baseUrl, '/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: 'lost_member@example.com',
        username: 'lost_member',
        displayName: 'Kayıp Üye',
        password: 'Password123!',
      }),
    });
    assert.equal(memberReg.status, 201);
    const lostUserId = String((memberReg.data.profile as { userId: string }).userId);
    const lostToken = String(memberReg.data.token);

    const srvCreate = await api(
      srv.baseUrl,
      '/servers',
      { method: 'POST', body: JSON.stringify({ name: 'Kurtarma Test Sunucusu', isDiscoverable: true }) },
      founderToken
    );
    assert.equal(srvCreate.status, 201);
    const targetServerId = String((srvCreate.data.server as { id: string }).id);

    const invRes = await api(
      srv.baseUrl,
      `/servers/${targetServerId}/invites`,
      { method: 'POST', body: JSON.stringify({ maxUses: 10 }) },
      founderToken
    );
    await api(srv.baseUrl, `/invites/${invRes.data.invite && (invRes.data.invite as { code: string }).code}/join`, { method: 'POST', body: JSON.stringify({}) }, lostToken);

    const srvDetail = await api(srv.baseUrl, `/servers/${targetServerId}`, {}, founderToken);
    const textCh = (srvDetail.data.channels as Array<{ id: string; type: string }>).find((c) => c.type === 'text');
    assert.ok(textCh);

    await api(
      srv.baseUrl,
      `/channels/${textCh?.id}/messages`,
      { method: 'POST', body: JSON.stringify({ content: 'Buradaydım!' }) },
      lostToken
    );

    // Simulate missing member row from server_members while historical message remains
    srv.ctx.db.prepare(`DELETE FROM server_members WHERE server_id = ? AND user_id = ?`).run(targetServerId, lostUserId);

    const recoverRes = await api(
      srv.baseUrl,
      `/founder/servers/${targetServerId}/recover-members`,
      { method: 'POST', body: JSON.stringify({}) },
      founderToken
    );
    assert.equal(recoverRes.status, 200);
    assert.equal(recoverRes.data.recoveredCount, 1);

    const memberRow = srv.ctx.db
      .prepare(`SELECT 1 FROM server_members WHERE server_id = ? AND user_id = ?`)
      .get(targetServerId, lostUserId);
    assert.ok(memberRow, 'Historical member must be recovered into server_members');

    // Clean up custom release
    const delRel = await api(srv.baseUrl, `/founder/releases/${createdReleaseId}`, { method: 'DELETE' }, founderToken);
    assert.equal(delRel.status, 200);
  } finally {
    await srv.close();
  }
});

test('Fault-tolerant /sync/restore preserves valid members alongside malformed items and long nicknames', async () => {
  const srv = await startIsolatedServer();
  try {
    const ownerReg = await api(srv.baseUrl, '/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: 'fault_owner@example.com',
        username: 'fault_owner',
        displayName: 'Fault Owner',
        password: 'Password123!',
      }),
    });
    assert.equal(ownerReg.status, 201);
    const ownerToken = String(ownerReg.data.token);

    const restoreRes = await api(
      srv.baseUrl,
      '/sync/restore',
      {
        method: 'POST',
        body: JSON.stringify({
          ownedServers: [
            {
              id: 'srv-fault-tolerant-1',
              name: 'Dayanıklı Sunucu',
              accentColor: 'invalid-color',
              channels: [
                { id: 'ch-ft-valid', name: 'sohbet', type: 'text', position: 0 },
                { invalidChannel: true },
              ],
              roles: [
                { id: 'role-ft-valid', name: 'VIP Üye', color: 'not-a-hex', permissions: ['SEND_MESSAGES'] },
                { name: '' },
              ],
              members: [
                {
                  userId: 'valid-mem-1',
                  username: 'long_nick_member',
                  discriminator: '0042',
                  displayName: 'Uzun Takma Adlı Üye',
                  nickname: 'OtuzIkiKarakterdenUzunBirTakmaAdDeneme38', // 40 chars (<= 40)
                  bannerColor: 'bad-color',
                  roleIds: ['role-ft-valid'],
                },
                {
                  // Invalid entry (missing userId) must NOT drop the valid server/member above
                  username: 'broken_member_entry',
                },
              ],
            },
          ],
        }),
      },
      ownerToken
    );

    assert.equal(restoreRes.status, 200);
    const restored = restoreRes.data.restored as {
      serversCreated: number;
      channelsCreated: number;
      rolesCreated: number;
      membersRestored: number;
    };
    assert.equal(restored.serversCreated, 1);
    assert.ok(restored.channelsCreated >= 1);
    assert.ok(restored.rolesCreated >= 1);
    assert.equal(restored.membersRestored, 1);

    const detail = await api(srv.baseUrl, '/servers/srv-fault-tolerant-1', {}, ownerToken);
    assert.equal(detail.status, 200);
    const members = detail.data.members as Array<{ username: string; nickname: string | null }>;
    const restoredMem = members.find((m) => m.nickname === 'OtuzIkiKarakterdenUzunBirTakmaAdDeneme38');
    assert.ok(restoredMem, 'Valid member with 40-char nickname must survive malformed sibling items');
  } finally {
    await srv.close();
  }
});

test('Startup recovery, /founder/recover-all, /sync/recover-self, and atomic dormant claim preserve members and ban/privacy gates', async () => {
  clearRateLimitBuckets();
  const sharedDbPath = path.join(
    os.tmpdir(),
    `orbit-boot-recovery-${Date.now()}-${Math.random().toString(36).slice(2)}.db`
  );

  let srvId = '';
  let privSrvId = '';
  let lostUserId = '';
  let lostToken = '';
  let bannedUserId = '';
  let outsiderUserId = '';
  let founderToken = '';
  let textChId = '';

  // Phase 1: Create servers, messages, favorites, bans, then wipe server_members directly before restart
  const phase1 = createOrbitServer(sharedDbPath);
  const baseUrl1 = await new Promise<string>((resolve) => {
    phase1.httpServer.listen(0, '127.0.0.1', () => {
      const addr = phase1.httpServer.address();
      if (!addr || typeof addr === 'string') throw new Error('Invalid address');
      resolve(`http://127.0.0.1:${addr.port}/api`);
    });
  });

  try {
    const fRes = await api(baseUrl1, '/auth/activate-founder', {
      method: 'POST',
      body: JSON.stringify({ email: 'bilalbaltaci1999@gmail.com', password: 'FounderPass123!' }),
    });
    assert.equal(fRes.status, 200);
    founderToken = String(fRes.data.token);

    const uLost = await api(baseUrl1, '/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: 'evidence_lost@example.com',
        username: 'evidence_lost',
        displayName: 'Kanıtlı Üye',
        password: 'Password123!',
      }),
    });
    lostUserId = String((uLost.data.profile as { userId: string }).userId);
    lostToken = String(uLost.data.token);

    const uBanned = await api(baseUrl1, '/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: 'evidence_banned@example.com',
        username: 'evidence_banned',
        displayName: 'Yasaklı Üye',
        password: 'Password123!',
      }),
    });
    bannedUserId = String((uBanned.data.profile as { userId: string }).userId);
    const bannedToken = String(uBanned.data.token);

    const uOutsider = await api(baseUrl1, '/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: 'priv_outsider@example.com',
        username: 'priv_outsider',
        displayName: 'Dış Kullanıcı',
        password: 'Password123!',
      }),
    });
    outsiderUserId = String((uOutsider.data.profile as { userId: string }).userId);

    const srv1 = await api(
      baseUrl1,
      '/servers',
      { method: 'POST', body: JSON.stringify({ name: 'Kanıt Kurtarma Sunucusu', isDiscoverable: true }) },
      founderToken
    );
    srvId = String((srv1.data.server as { id: string }).id);

    const privSrv = await api(
      baseUrl1,
      '/servers',
      { method: 'POST', body: JSON.stringify({ name: 'Özel Korumalı Sunucu', isDiscoverable: false }) },
      founderToken
    );
    privSrvId = String((privSrv.data.server as { id: string }).id);

    const invRes = await api(
      baseUrl1,
      `/servers/${srvId}/invites`,
      { method: 'POST', body: JSON.stringify({ maxUses: 20 }) },
      founderToken
    );
    const code = String((invRes.data.invite as { code: string }).code);
    await api(baseUrl1, `/invites/${code}/join`, { method: 'POST', body: JSON.stringify({}) }, lostToken);
    await api(baseUrl1, `/invites/${code}/join`, { method: 'POST', body: JSON.stringify({}) }, bannedToken);

    const detail = await api(baseUrl1, `/servers/${srvId}`, {}, founderToken);
    const ch = (detail.data.channels as Array<{ id: string; type: string }>).find((c) => c.type === 'text');
    assert.ok(ch);
    textChId = ch!.id;

    // Both users post messages; then bannedUser is banned
    await api(baseUrl1, `/channels/${textChId}/messages`, { method: 'POST', body: JSON.stringify({ content: 'Üye mesajı kalıcı!' }) }, lostToken);
    await api(baseUrl1, `/channels/${textChId}/messages`, { method: 'POST', body: JSON.stringify({ content: 'Ban öncesi mesaj' }) }, bannedToken);
    const banRes = await api(
      baseUrl1,
      `/servers/${srvId}/members/${bannedUserId}/ban`,
      { method: 'POST', body: JSON.stringify({ reason: 'Kural ihlali' }) },
      founderToken
    );
    assert.equal(banRes.status, 200);

    // Also add dormant stub user with message & pinned message to test atomic claiming
    const cryptoNode = await import('node:crypto');
    const claimEmailHash = cryptoNode.createHash('sha256').update('claim_target@example.com').digest('hex');
    phase1.db
      .prepare(
        `INSERT INTO users (id, email, email_verified, password_hash, sync_email_hash, is_disabled) VALUES (?, ?, 0, '__SYNC_RESTORED_UNCLAIMED__', ?, 0)`
      )
      .run('stub-dormant-user-1', 'restored+stub-dormant-user-1@sync.orbit.local', claimEmailHash);
    phase1.db
      .prepare(
        `INSERT INTO profiles (user_id, username, discriminator, display_name) VALUES (?, ?, ?, ?)`
      )
      .run('stub-dormant-user-1', 'claim_target_stub', '0099', 'Claim Target');
    phase1.db
      .prepare(`INSERT INTO server_members (server_id, user_id) VALUES (?, ?)`)
      .run(srvId, 'stub-dormant-user-1');
    phase1.db
      .prepare(`INSERT INTO messages (id, channel_id, author_id, content) VALUES (?, ?, ?, ?)`)
      .run('msg-stub-1', textChId, 'stub-dormant-user-1', 'Eski mesajım kaybolmasın');
    phase1.db
      .prepare(`INSERT INTO pinned_messages (channel_id, message_id, pinned_by) VALUES (?, ?, ?)`)
      .run(textChId, 'msg-stub-1', 'stub-dormant-user-1');

    // Simulate catastrophic loss of server_members rows (e.g. wiped before boot)
    phase1.db.prepare(`DELETE FROM server_members WHERE server_id = ? AND user_id = ?`).run(srvId, lostUserId);
    checkpointDb(phase1.db, 'TRUNCATE');
  } finally {
    await new Promise<void>((res) => {
      phase1.hub.close();
      phase1.httpServer.close(() => {
        phase1.db.close();
        res();
      });
    });
  }

  // Phase 2: Reboot against same DB -> startup recovery MUST restore lostUserId automatically while keeping bannedUserId banned!
  const phase2 = createOrbitServer(sharedDbPath);
  const baseUrl2 = await new Promise<string>((resolve) => {
    phase2.httpServer.listen(0, '127.0.0.1', () => {
      const addr = phase2.httpServer.address();
      if (!addr || typeof addr === 'string') throw new Error('Invalid address');
      resolve(`http://127.0.0.1:${addr.port}/api`);
    });
  });

  try {
    const recoveredOnBoot = phase2.db
      .prepare(`SELECT 1 FROM server_members WHERE server_id = ? AND user_id = ?`)
      .get(srvId, lostUserId);
    assert.ok(recoveredOnBoot, 'Startup recovery must restore missing member with historical evidence');

    const bannedStillOut = phase2.db
      .prepare(`SELECT 1 FROM server_members WHERE server_id = ? AND user_id = ?`)
      .get(srvId, bannedUserId);
    assert.equal(bannedStillOut, undefined, 'Banned user must NEVER be auto-recovered into server');

    const outsiderStillOutOfPrivate = phase2.db
      .prepare(`SELECT 1 FROM server_members WHERE server_id = ? AND user_id = ?`)
      .get(privSrvId, outsiderUserId);
    assert.equal(outsiderStillOutOfPrivate, undefined, 'Outsider without evidence must NEVER enter private server');

    // Delete member again and verify POST /founder/recover-all restores without deleting any existing member
    const countBefore = (phase2.db.prepare(`SELECT COUNT(*) as c FROM server_members WHERE server_id = ?`).get(srvId) as { c: number }).c;
    phase2.db.prepare(`DELETE FROM server_members WHERE server_id = ? AND user_id = ?`).run(srvId, lostUserId);
    const recoverAllRes = await api(baseUrl2, '/founder/recover-all', { method: 'POST', body: JSON.stringify({}) }, founderToken);
    assert.equal(recoverAllRes.status, 200);
    assert.ok(Number(recoverAllRes.data.recoveredCount) >= 1);
    const countAfter = (phase2.db.prepare(`SELECT COUNT(*) as c FROM server_members WHERE server_id = ?`).get(srvId) as { c: number }).c;
    assert.equal(countAfter, countBefore);

    // Delete member again and verify POST /sync/recover-self recovers self membership
    phase2.db.prepare(`DELETE FROM server_members WHERE server_id = ? AND user_id = ?`).run(srvId, lostUserId);
    const selfRecoverRes = await api(baseUrl2, '/sync/recover-self', { method: 'POST', body: JSON.stringify({}) }, lostToken);
    assert.equal(selfRecoverRes.status, 200);
    assert.ok(Number(selfRecoverRes.data.evidenceRecovered) >= 1);

    // Verify dormant stub claiming transfers membership, messages, and pinned_messages atomically
    const claimed = upsertGoogleUserAccount(phase2.db, {
      sub: 'google-claim-target',
      email: 'claim_target@example.com',
      emailVerified: true,
      name: 'Gerçek Sahip',
      picture: null,
    });
    assert.ok(claimed?.userId);

    const claimedMembership = phase2.db
      .prepare(`SELECT 1 FROM server_members WHERE server_id = ? AND user_id = ?`)
      .get(srvId, claimed.userId);
    const claimedMsg = phase2.db
      .prepare(`SELECT author_id FROM messages WHERE id = ?`)
      .get('msg-stub-1') as { author_id: string } | undefined;
    const claimedPin = phase2.db
      .prepare(`SELECT pinned_by FROM pinned_messages WHERE channel_id = ? AND message_id = ?`)
      .get(textChId, 'msg-stub-1') as { pinned_by: string } | undefined;
    const oldStubArchived = phase2.db
      .prepare(`SELECT deleted, is_disabled, sync_email_hash FROM users WHERE id = ?`)
      .get('stub-dormant-user-1') as { deleted: number; is_disabled: number; sync_email_hash: string | null } | undefined;

    assert.ok(claimedMembership, 'Claimed account must inherit server membership');
    assert.equal(claimedMsg?.author_id, claimed.userId, 'Claimed account must inherit message authorship');
    assert.equal(claimedPin?.pinned_by, claimed.userId, 'Claimed account must inherit pinned message attribution');
    assert.ok(oldStubArchived, 'Dormant stub account must be preserved as soft-archived row rather than hard-deleted');
    assert.equal(oldStubArchived?.deleted, 1);
    assert.equal(oldStubArchived?.is_disabled, 1);
    assert.equal(oldStubArchived?.sync_email_hash, null);
  } finally {
    await new Promise<void>((res) => {
      phase2.hub.close();
      phase2.httpServer.close(() => {
        phase2.db.close();
        cleanupDbFiles(sharedDbPath);
        res();
      });
    });
  }
});

test('Soft-delete integrity: deleting servers, channels, messages, and user accounts marks deleted=1 without physical row removal', async () => {
  const srv = await startIsolatedServer();
  try {
    const u1 = await api(srv.baseUrl, '/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: 'softdel_owner@example.com',
        username: 'softdel_owner',
        displayName: 'Soft Delete Owner',
        password: 'Password123!',
      }),
    });
    assert.equal(u1.status, 201);
    const token = String(u1.data.token);
    const userId = String((u1.data.profile as { userId: string }).userId);

    const srvCreate = await api(
      srv.baseUrl,
      '/servers',
      { method: 'POST', body: JSON.stringify({ name: 'Soft Delete Sunucusu', isDiscoverable: false }) },
      token
    );
    assert.equal(srvCreate.status, 201);
    const serverId = String((srvCreate.data.server as { id: string }).id);

    const chCreate = await api(
      srv.baseUrl,
      `/servers/${serverId}/channels`,
      { method: 'POST', body: JSON.stringify({ name: 'gecici-kanal', type: 'text' }) },
      token
    );
    assert.equal(chCreate.status, 201);
    const channelId = String(chCreate.data.channelId);

    const msgCreate = await api(
      srv.baseUrl,
      `/channels/${channelId}/messages`,
      { method: 'POST', body: JSON.stringify({ content: 'Silinecek deneme mesajı' }) },
      token
    );
    assert.equal(msgCreate.status, 201);
    const messageId = String((msgCreate.data.message as { id: string }).id);

    // 1. Soft-delete message
    const delMsg = await api(srv.baseUrl, `/messages/${messageId}`, { method: 'DELETE' }, token);
    assert.equal(delMsg.status, 200);
    const msgRow = srv.ctx.db
      .prepare(`SELECT deleted, deleted_at, deleted_by, content FROM messages WHERE id = ?`)
      .get(messageId) as { deleted: number; deleted_at: string | null; deleted_by: string | null; content: string } | undefined;
    assert.equal(msgRow?.deleted, 1);
    assert.ok(msgRow?.deleted_at);
    assert.equal(msgRow?.deleted_by, userId);
    assert.equal(msgRow?.content, '');

    // 2. Soft-delete channel
    const delCh = await api(srv.baseUrl, `/channels/${channelId}`, { method: 'DELETE' }, token);
    assert.equal(delCh.status, 200);
    const chRow = srv.ctx.db
      .prepare(`SELECT deleted, deleted_at, deleted_by FROM channels WHERE id = ?`)
      .get(channelId) as { deleted: number; deleted_at: string | null; deleted_by: string | null } | undefined;
    assert.equal(chRow?.deleted, 1);
    assert.ok(chRow?.deleted_at);
    assert.equal(chRow?.deleted_by, userId);

    const srvDetailAfterChDel = await api(srv.baseUrl, `/servers/${serverId}`, {}, token);
    assert.equal(srvDetailAfterChDel.status, 200);
    assert.equal(
      (srvDetailAfterChDel.data.channels as Array<{ id: string }>).some((c) => c.id === channelId),
      false,
      'Soft-deleted channel must not appear in active channel list'
    );

    // 3. Soft-delete server
    const delSrv = await api(srv.baseUrl, `/servers/${serverId}`, { method: 'DELETE' }, token);
    assert.equal(delSrv.status, 200);
    const srvRow = srv.ctx.db
      .prepare(`SELECT deleted, deleted_at, deleted_by FROM servers WHERE id = ?`)
      .get(serverId) as { deleted: number; deleted_at: string | null; deleted_by: string | null } | undefined;
    assert.equal(srvRow?.deleted, 1);
    assert.ok(srvRow?.deleted_at);
    assert.equal(srvRow?.deleted_by, userId);

    const serversListAfterDel = await api(srv.baseUrl, '/servers', {}, token);
    assert.equal(
      (serversListAfterDel.data.servers as Array<{ id: string }>).some((s) => s.id === serverId),
      false,
      'Soft-deleted server must not appear in active server list'
    );

    // 4. Soft-delete user account & revoke sessions
    const delUser = await api(
      srv.baseUrl,
      '/users/me',
      { method: 'DELETE', body: JSON.stringify({ password: 'Password123!' }) },
      token
    );
    assert.equal(delUser.status, 200);
    const userRow = srv.ctx.db
      .prepare(`SELECT deleted, deleted_at, deleted_by, is_disabled FROM users WHERE id = ?`)
      .get(userId) as { deleted: number; deleted_at: string | null; deleted_by: string | null; is_disabled: number } | undefined;
    assert.equal(userRow?.deleted, 1);
    assert.ok(userRow?.deleted_at);
    assert.equal(userRow?.deleted_by, userId);
    assert.equal(userRow?.is_disabled, 1);

    // Old session token must be rejected
    const meAfterDel = await api(srv.baseUrl, '/auth/me', {}, token);
    assert.equal(meAfterDel.status, 401);

    // Logging into soft-deleted account must be rejected with 403
    const loginAfterDel = await api(srv.baseUrl, '/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'softdel_owner@example.com', password: 'Password123!' }),
    });
    assert.equal(loginAfterDel.status, 403);
  } finally {
    await srv.close();
  }
});

test('Firebase client & Firestore rules enforce persistence, zero hard deletes, non-anonymous auth, and PII isolation', () => {
  const firebaseSrc = fs.readFileSync(path.resolve('src/client/firebase.ts'), 'utf8');
  const rulesSrc = fs.readFileSync(path.resolve('firestore.rules'), 'utf8');
  const cfg = JSON.parse(fs.readFileSync(path.resolve('firebase-applet-config.json'), 'utf8')) as {
    projectId: string;
    firestoreDatabaseId: string;
  };

  // Fixed project & database target
  assert.equal(cfg.projectId, 'top-indexer-5pjks');
  assert.equal(cfg.firestoreDatabaseId, 'ai-studio-orbit-63867d78-d003-4a6b-a799-2de0e7857b54');

  const firebaseCodeOnly = firebaseSrc.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');

  // Client guarantees: local persistence, no anonymous auth, no deleteDoc, merge writes only
  assert.ok(firebaseCodeOnly.includes('browserLocalPersistence'));
  assert.equal(/\bsignInAnonymously\b/.test(firebaseCodeOnly), false);
  assert.equal(/\bdeleteDoc\b/.test(firebaseCodeOnly), false);
  assert.equal(/\bwriteBatch\b/.test(firebaseCodeOnly), false);
  assert.ok(firebaseSrc.includes('{ merge: true }'));
  assert.ok(firebaseSrc.includes("FIRESTORE_COLLECTIONS.USER_PRIVATE, 'account'"));

  // Firestore rules guarantees: zero hard deletes, zero blanket allow, anonymous blocked
  assert.equal(/allow\s+read\s*,\s*write\s*:\s*if\s+true/.test(rulesSrc), false);
  assert.ok(rulesSrc.includes("sign_in_provider != 'anonymous'"));
  assert.ok(rulesSrc.includes("allow get: if isSignedIn() && isValidId(testId) && testId == 'connection';"));
  const deleteClauses = rulesSrc.match(/allow\s+(?:[a-z,\s]*\b)?delete\b[^;]*;/g) || [];
  assert.ok(deleteClauses.length >= 9, 'Every collection must declare an explicit delete gate');
  for (const clause of deleteClauses) {
    assert.ok(clause.includes('if false;'), `Delete must always be denied, found: ${clause}`);
  }
});

test('Appearance & Chat settings persist across PATCH, /auth/me, /sync/snapshot, /sync/restore, and Firestore rules', async () => {
  const srv = await startIsolatedServer();
  try {
    const reg = await api(srv.baseUrl, '/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: 'settings_v2@example.com',
        username: 'settings_v2',
        displayName: 'Ayar Kullanıcısı',
        password: 'Password123!',
      }),
    });
    assert.equal(reg.status, 201);
    const token = String(reg.data.token);

    const expectedPatch = {
      theme: 'system',
      syncAppearanceAcrossSessions: false,
      dmListPreviewMode: 'unread_only',
      showGamesInAutocomplete: false,
      showFavoritesServer: false,
      dmListActivityCards: false,
      showEmbedImages: false,
      showUploadedMedia: false,
      showMediaAltText: false,
      saveCameraUploadsToDevice: true,
      videoUploadQuality: 'best',
      dataSaverMode: true,
      linkPreviewsEnabled: false,
      showReactions: false,
      convertEmoticons: false,
      emojiAutocomplete: false,
      spoilerDisplayMode: 'moderated',
      stickersInAutocomplete: false,
      swipeRightToReply: false,
      doubleTapToReact: true,
      doubleTapEmoji: '🔥',
      syncChatAcrossSessions: false,
    } as const;

    const patchRes = await api(
      srv.baseUrl,
      '/users/me/settings',
      { method: 'PATCH', body: JSON.stringify(expectedPatch) },
      token
    );
    assert.equal(patchRes.status, 200);
    const updatedSettings = patchRes.data.settings as Record<string, unknown>;
    for (const [k, v] of Object.entries(expectedPatch)) {
      assert.equal(updatedSettings[k], v, `PATCH response mismatch for ${k}`);
    }

    const meRes = await api(srv.baseUrl, '/auth/me', {}, token);
    assert.equal(meRes.status, 200);
    const meSettings = meRes.data.settings as Record<string, unknown>;
    for (const [k, v] of Object.entries(expectedPatch)) {
      assert.equal(meSettings[k], v, `/auth/me mismatch for ${k}`);
    }

    const snapRes = await api(srv.baseUrl, '/sync/snapshot', {}, token);
    assert.equal(snapRes.status, 200);
    const snapSettings = snapRes.data.settings as Record<string, unknown>;
    for (const [k, v] of Object.entries(expectedPatch)) {
      assert.equal(snapSettings[k], v, `/sync/snapshot mismatch for ${k}`);
    }

    // Mutate back and verify POST /sync/restore restores all 20+ Appearance & Chat fields cleanly
    const resetPatch = await api(
      srv.baseUrl,
      '/users/me/settings',
      {
        method: 'PATCH',
        body: JSON.stringify({
          theme: 'dark',
          dmListPreviewMode: 'all',
          videoUploadQuality: 'standard',
          spoilerDisplayMode: 'on_click',
          doubleTapEmoji: '❤️',
          dataSaverMode: false,
        }),
      },
      token
    );
    assert.equal(resetPatch.status, 200);

    const restoreRes = await api(
      srv.baseUrl,
      '/sync/restore',
      {
        method: 'POST',
        body: JSON.stringify({ settings: snapSettings, forceSettings: true }),
      },
      token
    );
    assert.equal(restoreRes.status, 200);

    const afterRestoreMe = await api(srv.baseUrl, '/auth/me', {}, token);
    assert.equal(afterRestoreMe.status, 200);
    const restoredSettings = afterRestoreMe.data.settings as Record<string, unknown>;
    for (const [k, v] of Object.entries(expectedPatch)) {
      assert.equal(restoredSettings[k], v, `/sync/restore mismatch for ${k}`);
    }

    // Verify firestore.rules allowlists include all new Appearance & Chat preference keys
    const rulesSrc = fs.readFileSync(path.resolve('firestore.rules'), 'utf8');
    for (const key of Object.keys(expectedPatch)) {
      assert.ok(rulesSrc.includes(`'${key}'`), `firestore.rules must permit preference key ${key}`);
    }
  } finally {
    await srv.close();
  }
});


