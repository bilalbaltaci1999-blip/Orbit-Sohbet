import type Database from 'better-sqlite3';

const SYNC_RESTORED_UNCLAIMED_HASH = '__SYNC_RESTORED_UNCLAIMED__';

export interface ServerRecoveryResult {
  recoveredCount: number;
  serversChecked: number;
  totalMembersRecoveredByServer: Record<string, number>;
}

const REMOVAL_AUDIT_ACTIONS = new Set([
  'ÜYE_ÇIKARILDI',
  'ÜYE_YASAKLANDI',
  'UYARI_ESKALASYON_ÇIKARMA',
  'UYARI_ESKALASYON_YASAKLAMA',
  'ÜYE_AYRILDI',
  'BOT_KALDIRILDI',
]);

function collectCandidateUserIdsForServer(
  db: Database.Database,
  serverId: string,
  ownerId: string,
  includeAllActiveUsersInOfficial: boolean
): Set<string> {
  const candidateIds = new Set<string>();
  if (ownerId) candidateIds.add(ownerId);

  const collectIds = (sql: string, ...params: unknown[]) => {
    try {
      const rows = db.prepare(sql).all(...params) as Array<{ user_id: string | null }>;
      for (const r of rows) {
        if (r.user_id) candidateIds.add(r.user_id);
      }
    } catch {
      // Ignore optional table lookup if a migration hasn't run on an older snapshot
    }
  };

  collectIds(
    `SELECT DISTINCT m.author_id as user_id
     FROM messages m
     JOIN channels c ON c.id = m.channel_id
     WHERE c.server_id = ?`,
    serverId
  );
  collectIds(`SELECT DISTINCT creator_id as user_id FROM invitations WHERE server_id = ?`, serverId);
  collectIds(`SELECT DISTINCT user_id FROM server_boosts WHERE server_id = ?`, serverId);
  collectIds(`SELECT DISTINCT user_id FROM member_roles WHERE server_id = ?`, serverId);
  collectIds(`SELECT DISTINCT user_id FROM server_favorites WHERE server_id = ?`, serverId);
  collectIds(`SELECT DISTINCT user_id FROM server_notification_prefs WHERE server_id = ?`, serverId);
  collectIds(`SELECT DISTINCT bot_id as user_id FROM server_bots WHERE server_id = ?`, serverId);
  collectIds(
    `SELECT DISTINCT pm.pinned_by as user_id
     FROM pinned_messages pm
     JOIN channels c ON c.id = pm.channel_id
     WHERE c.server_id = ?`,
    serverId
  );
  collectIds(
    `SELECT DISTINCT cm.user_id
     FROM channel_members cm
     JOIN channels c ON c.id = cm.channel_id
     WHERE c.server_id = ?`,
    serverId
  );
  collectIds(
    `SELECT DISTINCT vs.user_id
     FROM voice_sessions vs
     JOIN channels c ON c.id = vs.channel_id
     WHERE c.server_id = ?`,
    serverId
  );
  collectIds(
    `SELECT DISTINCT r.user_id
     FROM server_event_rsvps r
     JOIN server_events e ON e.id = r.event_id
     WHERE e.server_id = ?`,
    serverId
  );

  try {
    const modRows = db
      .prepare(`SELECT DISTINCT target_user_id, action FROM moderation_logs WHERE server_id = ? AND target_user_id IS NOT NULL`)
      .all(serverId) as Array<{ target_user_id: string; action: string }>;
    for (const r of modRows) {
      if (r.target_user_id && !REMOVAL_AUDIT_ACTIONS.has(r.action)) {
        candidateIds.add(r.target_user_id);
      }
    }
  } catch {
    // ignore optional lookup
  }

  if (includeAllActiveUsersInOfficial && serverId === 'srv-orbit-official') {
    const activeUsers = db
      .prepare(
        `SELECT id FROM users
         WHERE COALESCE(is_disabled, 0) = 0
           AND COALESCE(deleted, 0) = 0
           AND password_hash != ?`
      )
      .all(SYNC_RESTORED_UNCLAIMED_HASH) as Array<{ id: string }>;
    for (const r of activeUsers) candidateIds.add(r.id);
  }

  return candidateIds;
}

export function recoverServerMembershipsFromEvidence(
  db: Database.Database,
  options?: { targetServerId?: string; includeAllActiveUsersInOfficial?: boolean }
): ServerRecoveryResult {
  const servers = options?.targetServerId
    ? (db
        .prepare(`SELECT id, owner_id FROM servers WHERE id = ? AND COALESCE(deleted, 0) = 0`)
        .all(options.targetServerId) as Array<{ id: string; owner_id: string }>)
    : (db.prepare(`SELECT id, owner_id FROM servers WHERE COALESCE(deleted, 0) = 0`).all() as Array<{ id: string; owner_id: string }>);

  let recoveredCount = 0;
  const totalMembersRecoveredByServer: Record<string, number> = {};

  const tx = db.transaction(() => {
    for (const srv of servers) {
      const includeAll =
        options?.includeAllActiveUsersInOfficial !== undefined
          ? options.includeAllActiveUsersInOfficial
          : srv.id === 'srv-orbit-official';

      const candidateIds = collectCandidateUserIdsForServer(db, srv.id, srv.owner_id, includeAll);
      const defaultRole = db
        .prepare(`SELECT id FROM roles WHERE server_id = ? AND is_default = 1 LIMIT 1`)
        .get(srv.id) as { id: string } | undefined;
      const adminRole = db
        .prepare(`SELECT id FROM roles WHERE server_id = ? AND is_admin = 1 LIMIT 1`)
        .get(srv.id) as { id: string } | undefined;

      let srvRecovered = 0;
      for (const uid of candidateIds) {
        if (!uid) continue;
        const userRow = db
          .prepare(`SELECT id, COALESCE(is_disabled, 0) as is_disabled, COALESCE(deleted, 0) as deleted FROM users WHERE id = ?`)
          .get(uid) as { id: string; is_disabled: number; deleted: number } | undefined;
        if (!userRow || userRow.is_disabled === 1 || userRow.deleted === 1) continue;

        const banned = db
          .prepare(`SELECT 1 FROM server_bans WHERE server_id = ? AND user_id = ?`)
          .get(srv.id, uid);
        if (banned && uid !== srv.owner_id) continue;

        const ins = db
          .prepare(`INSERT OR IGNORE INTO server_members (server_id, user_id) VALUES (?, ?)`)
          .run(srv.id, uid);
        if (ins.changes > 0) {
          srvRecovered += 1;
          recoveredCount += 1;
        }
        if (defaultRole) {
          db.prepare(`INSERT OR IGNORE INTO member_roles (server_id, user_id, role_id) VALUES (?, ?, ?)`).run(
            srv.id,
            uid,
            defaultRole.id
          );
        }
        if (uid === srv.owner_id && adminRole) {
          db.prepare(`INSERT OR IGNORE INTO member_roles (server_id, user_id, role_id) VALUES (?, ?, ?)`).run(
            srv.id,
            uid,
            adminRole.id
          );
        }
      }
      totalMembersRecoveredByServer[srv.id] = srvRecovered;
    }
  });

  tx();
  return {
    recoveredCount,
    serversChecked: servers.length,
    totalMembersRecoveredByServer,
  };
}

export function hasServerHistoricalEvidence(
  db: Database.Database,
  serverId: string,
  userId: string
): boolean {
  const queries: Array<[string, unknown[]]> = [
    [
      `SELECT 1 FROM messages m JOIN channels c ON c.id = m.channel_id WHERE c.server_id = ? AND m.author_id = ? LIMIT 1`,
      [serverId, userId],
    ],
    [`SELECT 1 FROM invitations WHERE server_id = ? AND creator_id = ? LIMIT 1`, [serverId, userId]],
    [`SELECT 1 FROM server_boosts WHERE server_id = ? AND user_id = ? LIMIT 1`, [serverId, userId]],
    [`SELECT 1 FROM member_roles WHERE server_id = ? AND user_id = ? LIMIT 1`, [serverId, userId]],
    [`SELECT 1 FROM server_favorites WHERE server_id = ? AND user_id = ? LIMIT 1`, [serverId, userId]],
    [`SELECT 1 FROM server_notification_prefs WHERE server_id = ? AND user_id = ? LIMIT 1`, [serverId, userId]],
    [
      `SELECT 1 FROM pinned_messages pm JOIN channels c ON c.id = pm.channel_id WHERE c.server_id = ? AND pm.pinned_by = ? LIMIT 1`,
      [serverId, userId],
    ],
    [
      `SELECT 1 FROM channel_members cm JOIN channels c ON c.id = cm.channel_id WHERE c.server_id = ? AND cm.user_id = ? LIMIT 1`,
      [serverId, userId],
    ],
    [
      `SELECT 1 FROM server_event_rsvps r JOIN server_events e ON e.id = r.event_id WHERE e.server_id = ? AND r.user_id = ? LIMIT 1`,
      [serverId, userId],
    ],
  ];

  for (const [sql, params] of queries) {
    try {
      if (db.prepare(sql).get(...params)) return true;
    } catch {
      // Ignore optional tables
    }
  }
  return false;
}

export function recoverSingleUserMembershipsFromEvidence(
  db: Database.Database,
  userId: string,
  options?: { includeOfficialCommunity?: boolean }
): number {
  const servers = db.prepare(`SELECT id, owner_id FROM servers WHERE COALESCE(deleted, 0) = 0`).all() as Array<{ id: string; owner_id: string }>;
  let restored = 0;

  const tx = db.transaction(() => {
    for (const srv of servers) {
      const banned = db
        .prepare(`SELECT 1 FROM server_bans WHERE server_id = ? AND user_id = ?`)
        .get(srv.id, userId);
      if (banned && srv.owner_id !== userId) continue;

      const eligible =
        srv.owner_id === userId ||
        hasServerHistoricalEvidence(db, srv.id, userId) ||
        (Boolean(options?.includeOfficialCommunity) && srv.id === 'srv-orbit-official');

      if (!eligible) continue;

      const ins = db
        .prepare(`INSERT OR IGNORE INTO server_members (server_id, user_id) VALUES (?, ?)`)
        .run(srv.id, userId);
      if (ins.changes > 0) restored += 1;

      const defaultRole = db
        .prepare(`SELECT id FROM roles WHERE server_id = ? AND is_default = 1 LIMIT 1`)
        .get(srv.id) as { id: string } | undefined;
      if (defaultRole) {
        db.prepare(`INSERT OR IGNORE INTO member_roles (server_id, user_id, role_id) VALUES (?, ?, ?)`).run(
          srv.id,
          userId,
          defaultRole.id
        );
      }
      if (srv.owner_id === userId) {
        const adminRole = db
          .prepare(`SELECT id FROM roles WHERE server_id = ? AND is_admin = 1 LIMIT 1`)
          .get(srv.id) as { id: string } | undefined;
        if (adminRole) {
          db.prepare(`INSERT OR IGNORE INTO member_roles (server_id, user_id, role_id) VALUES (?, ?, ?)`).run(
            srv.id,
            userId,
            adminRole.id
          );
        }
      }
    }
  });

  tx();
  return restored;
}
