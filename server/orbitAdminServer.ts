import type { Express, Request, Response } from 'express';
import type { App as FirebaseAdminApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import { FieldValue, Timestamp, type Firestore } from 'firebase-admin/firestore';
import {
  computeSanctionExpiryMs,
  createEmptyModeratorPermissions,
  createFullOwnerPermissions,
  DEFAULT_PLATFORM_SYSTEM_SETTINGS,
  DELETED_USER_DISPLAY_NAME,
  DELETED_USER_HANDLE,
  hasAdminPermission,
  isSanctionCurrentlyActive,
  isVerifiedPrimaryOwnerIdentity,
  PRIMARY_PLATFORM_OWNER_EMAIL,
  sanitizeModeratorPermissions,
  stripSensitiveFieldsForAdmin,
  type AccountDeletionJob,
  type AccountDeletionStepStatus,
  type AdminAuditActionType,
  type AdminOverviewStats,
  type AdminSdkCapabilityReport,
  type AdminSessionState,
  type AdminUserSummary,
  type PlatformModeratorPermissionKey,
  type PlatformModeratorRecord,
  type PlatformSystemSettings,
  type SanctionType,
  type SuspensionDurationPreset,
  type UserAccountStatusRecord,
} from '../src/lib/orbitAdminTypes.ts';

export interface AdminRouteDeps {
  app: Express;
  requireFirebaseAuth: (req: AuthenticatedAdminRequest, res: Response, next: () => void) => void;
  checkRateLimit: (bucketKey: string, maxRequests: number, windowMs: number) => boolean;
  resolveCombinedEnv: () => Record<string, string | undefined>;
  getFirebaseAdminApp: () => FirebaseAdminApp;
  getFirebaseAdminDb: (adminApp: FirebaseAdminApp) => Firestore;
}

export interface AuthenticatedAdminRequest extends Request {
  firebaseUser?: DecodedIdToken;
}

function parseCsvList(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

export function isAdminIamError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  return (
    msg.includes('PERMISSION_DENIED') ||
    msg.includes('UNAUTHENTICATED') ||
    msg.includes('default credentials') ||
    msg.includes('Could not load the default credentials') ||
    msg.includes('Missing or insufficient permissions') ||
    msg.includes('invalid_grant')
  );
}

function toMillis(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis?: unknown }).toMillis === 'function') {
    try {
      return (val as { toMillis: () => number }).toMillis();
    } catch {
      return null;
    }
  }
  return null;
}

function makeDocId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

async function resolveAdminSessionServer(
  decoded: DecodedIdToken,
  deps: AdminRouteDeps
): Promise<AdminSessionState> {
  const env = deps.resolveCombinedEnv();
  const configuredEmails = parseCsvList(env.ORBIT_PLATFORM_OWNER_EMAILS);
  const configuredUids = parseCsvList(env.ORBIT_PLATFORM_OWNER_UIDS);

  const email = (decoded.email || '').trim().toLowerCase();
  const emailVerified = decoded.email_verified === true;
  const uid = decoded.uid;

  const isOwner = isVerifiedPrimaryOwnerIdentity({
    email,
    emailVerified,
    uid,
    configuredEmails,
    configuredUids,
  });

  const adminApp = deps.getFirebaseAdminApp();
  const adminDb = deps.getFirebaseAdminDb(adminApp);

  let adminFirestoreAvailable = false;
  let adminAuthDeletionAvailable = false;
  let capabilityReason = '';
  let moderatorRecord: PlatformModeratorRecord | null = null;

  try {
    await adminDb.collection('platformSettings').doc('global').get();
    adminFirestoreAvailable = true;
  } catch (err) {
    if (isAdminIamError(err)) {
      capabilityReason = 'Sunucu Firebase Admin Firestore IAM kimliği henüz yapılandırılmamış; güvenlik kuralları tabanlı hibrit doğrulama aktif.';
    } else {
      adminFirestoreAvailable = true;
    }
  }

  if (adminFirestoreAvailable && !isOwner && emailVerified) {
    try {
      const modSnap = await adminDb.collection('platformModerators').doc(uid).get();
      if (modSnap.exists) {
        const data = modSnap.data() as PlatformModeratorRecord;
        if (data && data.active === true) {
          moderatorRecord = {
            ...data,
            permissions: sanitizeModeratorPermissions(data.permissions),
          };
        }
      }
    } catch {
      moderatorRecord = null;
    }
  }

  if (isOwner) {
    try {
      await getAuth(adminApp).getUser(uid);
      adminAuthDeletionAvailable = true;
    } catch (err) {
      if (!isAdminIamError(err)) {
        adminAuthDeletionAvailable = true;
      }
    }
  }

  const capabilities: AdminSdkCapabilityReport = {
    idTokenVerification: true,
    adminFirestoreAvailable,
    adminAuthDeletionAvailable,
    mode: adminFirestoreAvailable && adminAuthDeletionAvailable ? 'full_admin_sdk' : 'hybrid_rules_fallback',
    reason: capabilityReason || undefined,
  };

  if (isOwner) {
    return {
      checked: true,
      authorized: true,
      role: 'owner',
      uid,
      email,
      emailVerified,
      permissions: createFullOwnerPermissions(),
      moderatorRecord: null,
      capabilities,
    };
  }

  if (moderatorRecord && emailVerified) {
    return {
      checked: true,
      authorized: true,
      role: 'moderator',
      uid,
      email,
      emailVerified,
      permissions: sanitizeModeratorPermissions(moderatorRecord.permissions),
      moderatorRecord,
      capabilities,
    };
  }

  return {
    checked: true,
    authorized: false,
    role: 'none',
    uid,
    email,
    emailVerified,
    permissions: createEmptyModeratorPermissions(),
    moderatorRecord: null,
    capabilities,
  };
}

async function recordAdminAuditServer(
  adminDb: Firestore,
  input: {
    action: AdminAuditActionType;
    actorUid: string;
    actorLabel: string;
    actorRole: 'owner' | 'moderator' | 'system' | 'unauthorized';
    targetType: 'user' | 'server' | 'report' | 'appeal' | 'moderator' | 'settings' | 'security';
    targetId: string;
    targetLabel?: string;
    reason?: string;
    metadata?: Record<string, string | number | boolean | null>;
  }
): Promise<void> {
  const id = makeDocId('aud');
  const now = FieldValue.serverTimestamp();
  await adminDb.collection('adminAuditLogs').doc(id).set({
    id,
    action: input.action,
    actorUid: input.actorUid,
    actorLabel: input.actorLabel.slice(0, 80),
    actorRole: input.actorRole,
    targetType: input.targetType,
    targetId: input.targetId.slice(0, 128),
    ...(input.targetLabel ? { targetLabel: input.targetLabel.slice(0, 120) } : {}),
    ...(input.reason ? { reason: input.reason.slice(0, 500) } : {}),
    ...(input.metadata ? { metadata: input.metadata } : {}),
    createdAtMs: Date.now(),
    createdAt: now,
  });
}

async function recordSecurityEventServer(
  adminDb: Firestore,
  input: {
    type:
      | 'unauthorized_admin_attempt'
      | 'self_escalation_blocked'
      | 'owner_protection_triggered'
      | 'permanent_delete_initiated'
      | 'permanent_delete_completed'
      | 'permanent_delete_partial'
      | 'settings_maintenance_toggled'
      | 'moderator_changed'
      | 'sanction_applied'
      | 'sanction_revoked';
    severity: 'info' | 'warning' | 'critical';
    actorUid: string;
    actorLabel?: string;
    targetUid?: string;
    summary: string;
  }
): Promise<void> {
  const id = makeDocId('sec');
  await adminDb.collection('securityEvents').doc(id).set({
    id,
    type: input.type,
    severity: input.severity,
    actorUid: input.actorUid.slice(0, 128),
    ...(input.actorLabel ? { actorLabel: input.actorLabel.slice(0, 80) } : {}),
    ...(input.targetUid ? { targetUid: input.targetUid.slice(0, 128) } : {}),
    summary: input.summary.slice(0, 300),
    source: 'server',
    createdAtMs: Date.now(),
    createdAt: FieldValue.serverTimestamp(),
  });
}

function isTargetOwnerAccount(
  targetUid: string,
  targetEmail: string | undefined,
  deps: AdminRouteDeps
): boolean {
  const env = deps.resolveCombinedEnv();
  const configuredEmails = parseCsvList(env.ORBIT_PLATFORM_OWNER_EMAILS).map((e) => e.toLowerCase());
  const configuredUids = parseCsvList(env.ORBIT_PLATFORM_OWNER_UIDS);
  if (configuredUids.includes(targetUid)) return true;
  if (targetEmail) {
    const clean = targetEmail.trim().toLowerCase();
    if (clean === PRIMARY_PLATFORM_OWNER_EMAIL || configuredEmails.includes(clean)) {
      return true;
    }
  }
  return false;
}

export function registerOrbitAdminRoutes(deps: AdminRouteDeps): void {
  const { app, requireFirebaseAuth, checkRateLimit, getFirebaseAdminApp, getFirebaseAdminDb } = deps;

  async function requireAdminSession(
    req: AuthenticatedAdminRequest,
    res: Response,
    requiredPermission?: PlatformModeratorPermissionKey | 'OWNER_ONLY'
  ): Promise<{ session: AdminSessionState; adminApp: FirebaseAdminApp; adminDb: Firestore } | null> {
    const user = req.firebaseUser;
    if (!user) {
      res.status(401).json({ ok: false, code: 'unauthorized', message: 'Oturum doğrulanamadı.' });
      return null;
    }
    if (!checkRateLimit(`admin:${user.uid}`, 120, 60_000)) {
      res.status(429).json({
        ok: false,
        code: 'rate_limited',
        message: 'Çok fazla yönetim isteği gönderildi. Lütfen kısa süre bekleyin.',
      });
      return null;
    }

    const session = await resolveAdminSessionServer(user, deps);
    const adminApp = getFirebaseAdminApp();
    const adminDb = getFirebaseAdminDb(adminApp);

    if (!session.authorized) {
      if (session.capabilities.adminFirestoreAvailable) {
        await Promise.allSettled([
          recordSecurityEventServer(adminDb, {
            type: 'unauthorized_admin_attempt',
            severity: 'warning',
            actorUid: user.uid,
            actorLabel: user.email || user.uid,
            summary: `Yetkisiz yönetim uç noktası erişim denemesi engellendi: ${req.method} ${req.path}`,
          }),
          recordAdminAuditServer(adminDb, {
            action: 'unauthorized_access_attempt',
            actorUid: user.uid,
            actorLabel: user.email || user.uid,
            actorRole: 'unauthorized',
            targetType: 'security',
            targetId: req.path,
            reason: `${req.method} ${req.path}`,
          }),
        ]);
      }
      res.status(403).json({
        ok: false,
        code: 'forbidden_admin_access',
        message: 'Bu yönetim alanına erişim yetkiniz bulunmuyor.',
      });
      return null;
    }

    if (requiredPermission === 'OWNER_ONLY' && session.role !== 'owner') {
      if (session.capabilities.adminFirestoreAvailable) {
        await recordSecurityEventServer(adminDb, {
          type: 'owner_protection_triggered',
          severity: 'critical',
          actorUid: user.uid,
          actorLabel: user.email || user.uid,
          summary: `Moderatör, yalnızca Platform Sahibine açık işleme erişmeye çalıştı: ${req.method} ${req.path}`,
        }).catch(() => undefined);
      }
      res.status(403).json({
        ok: false,
        code: 'owner_only_required',
        message: 'Bu işlem yalnızca Platform Sahibi tarafından yapılabilir.',
      });
      return null;
    }

    if (
      requiredPermission &&
      requiredPermission !== 'OWNER_ONLY' &&
      !hasAdminPermission(session, requiredPermission)
    ) {
      res.status(403).json({
        ok: false,
        code: 'missing_permission',
        message: `Bu işlem için '${requiredPermission}' yetkisi gereklidir.`,
      });
      return null;
    }

    return { session, adminApp, adminDb };
  }

  app.get('/api/admin/session', requireFirebaseAuth, async (req: AuthenticatedAdminRequest, res) => {
    const user = req.firebaseUser;
    if (!user) {
      res.status(401).json({ ok: false, code: 'unauthorized', message: 'Oturum doğrulanamadı.' });
      return;
    }
    if (!checkRateLimit(`admin_session:${user.uid}`, 60, 60_000)) {
      res.status(429).json({ ok: false, code: 'rate_limited', message: 'Çok sık yetki kontrolü.' });
      return;
    }
    const session = await resolveAdminSessionServer(user, deps);
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, session });
  });

  app.get('/api/admin/overview', requireFirebaseAuth, async (req: AuthenticatedAdminRequest, res) => {
    const ctx = await requireAdminSession(req, res, 'viewOverview');
    if (!ctx) return;
    if (!ctx.session.capabilities.adminFirestoreAvailable) {
      res.status(503).json({
        ok: false,
        code: 'admin_iam_unavailable',
        message: 'Sunucu Admin Firestore IAM izni yapılandırılmamış.',
      });
      return;
    }

    try {
      const [usersSnap, statusesSnap, reportsSnap, appealsSnap, serversSnap, modsSnap, logsSnap, secSnap, settingsSnap] =
        await Promise.all([
          ctx.adminDb.collection('users').get(),
          ctx.adminDb.collection('userAccountStatuses').get(),
          ctx.adminDb.collection('safetyReports').get(),
          ctx.adminDb.collection('sanctionAppeals').get(),
          ctx.adminDb.collection('servers').get(),
          ctx.adminDb.collection('platformModerators').get(),
          ctx.adminDb.collection('adminAuditLogs').orderBy('createdAtMs', 'desc').limit(12).get(),
          ctx.adminDb.collection('securityEvents').orderBy('createdAtMs', 'desc').limit(12).get(),
          ctx.adminDb.collection('platformSettings').doc('global').get(),
        ]);

      const nowMs = Date.now();
      const sevenDaysAgo = nowMs - 7 * 24 * 60 * 60 * 1000;
      const statusMap = new Map<string, UserAccountStatusRecord>();
      statusesSnap.forEach((docSnap) => {
        statusMap.set(docSnap.id, docSnap.data() as UserAccountStatusRecord);
      });

      let activeUsers = 0;
      let newRegistrations7d = 0;
      let suspendedUsers = 0;
      let bannedUsers = 0;
      let deletingOrDeletedUsers = 0;

      usersSnap.forEach((uDoc) => {
        const u = uDoc.data() as Record<string, unknown>;
        const createdMs = toMillis(u.createdAt);
        if (createdMs && createdMs >= sevenDaysAgo) {
          newRegistrations7d += 1;
        }
        const st = isSanctionCurrentlyActive(statusMap.get(uDoc.id), nowMs).effectiveStatus;
        if (st === 'suspended') suspendedUsers += 1;
        else if (st === 'banned') bannedUsers += 1;
        else if (st === 'deleted' || st === 'deleting') deletingOrDeletedUsers += 1;
        else activeUsers += 1;
      });

      const openReports = reportsSnap.docs.filter((d) => {
        const s = String((d.data() as { status?: string }).status || 'new');
        return s === 'new' || s === 'submitted' || s === 'reviewing';
      }).length;

      const pendingAppeals = appealsSnap.docs.filter((d) => {
        const s = String((d.data() as { status?: string }).status || 'pending');
        return s === 'pending' || s === 'reviewing';
      }).length;

      const activeModerators = modsSnap.docs.filter(
        (d) => (d.data() as { active?: boolean }).active === true
      ).length;

      const stats: AdminOverviewStats = {
        totalUsers: usersSnap.size,
        activeUsers,
        newRegistrations7d,
        suspendedUsers,
        bannedUsers,
        deletingOrDeletedUsers,
        openReports,
        pendingAppeals,
        totalServers: serversSnap.size,
        activeModerators,
        computedAtMs: nowMs,
        source: 'server_admin_sdk',
      };

      res.json({
        ok: true,
        stats,
        recentAuditLogs: logsSnap.docs.map((d) => d.data()),
        recentSecurityEvents: secSnap.docs.map((d) => d.data()),
        systemSettings: settingsSnap.exists
          ? settingsSnap.data()
          : DEFAULT_PLATFORM_SYSTEM_SETTINGS,
      });
    } catch (err) {
      if (isAdminIamError(err)) {
        res.status(503).json({
          ok: false,
          code: 'admin_iam_unavailable',
          message: 'Sunucu Admin Firestore IAM izni yok.',
        });
        return;
      }
      res.status(500).json({ ok: false, code: 'overview_failed', message: 'Genel bakış verileri alınamadı.' });
    }
  });

  app.get('/api/admin/users', requireFirebaseAuth, async (req: AuthenticatedAdminRequest, res) => {
    const ctx = await requireAdminSession(req, res, 'viewUsers');
    if (!ctx) return;
    if (!ctx.session.capabilities.adminFirestoreAvailable) {
      res.status(503).json({ ok: false, code: 'admin_iam_unavailable', message: 'IAM izni gerekli.' });
      return;
    }

    try {
      const search = String(req.query.search || '').trim().toLowerCase();
      const filter = String(req.query.filter || 'all');
      const page = Math.max(1, Number(req.query.page) || 1);
      const pageSize = Math.min(50, Math.max(5, Number(req.query.pageSize) || 20));

      const [usersSnap, statusesSnap, sanctionsSnap, reportsSnap, modsSnap, deletedSnap] = await Promise.all([
        ctx.adminDb.collection('users').get(),
        ctx.adminDb.collection('userAccountStatuses').get(),
        ctx.adminDb.collection('userSanctions').get(),
        ctx.adminDb.collection('safetyReports').get(),
        ctx.adminDb.collection('platformModerators').get(),
        ctx.adminDb.collection('deletedUsers').get(),
      ]);

      const nowMs = Date.now();
      const sevenDaysAgo = nowMs - 7 * 24 * 60 * 60 * 1000;
      const statusMap = new Map<string, UserAccountStatusRecord>();
      statusesSnap.forEach((d) => statusMap.set(d.id, d.data() as UserAccountStatusRecord));

      const sanctionCountMap = new Map<string, number>();
      sanctionsSnap.forEach((d) => {
        const s = d.data() as { targetUid?: string };
        if (s.targetUid) sanctionCountMap.set(s.targetUid, (sanctionCountMap.get(s.targetUid) || 0) + 1);
      });

      const reportCountMap = new Map<string, number>();
      reportsSnap.forEach((d) => {
        const r = d.data() as { targetType?: string; targetId?: string; status?: string };
        if (r.targetType === 'user' && r.targetId && ['new', 'submitted', 'reviewing'].includes(r.status || '')) {
          reportCountMap.set(r.targetId, (reportCountMap.get(r.targetId) || 0) + 1);
        }
      });

      const modUidSet = new Set<string>();
      modsSnap.forEach((d) => {
        if ((d.data() as { active?: boolean }).active === true) modUidSet.add(d.id);
      });

      const deletedMap = new Map<string, Record<string, unknown>>();
      deletedSnap.forEach((d) => deletedMap.set(d.id, d.data() as Record<string, unknown>));

      const rows: AdminUserSummary[] = [];
      usersSnap.forEach((uDoc) => {
        const raw = stripSensitiveFieldsForAdmin(uDoc.data() as Record<string, unknown>);
        const uid = String(raw.uid || uDoc.id);
        const stRec = statusMap.get(uid) || null;
        const evalSt = isSanctionCurrentlyActive(stRec, nowMs);
        const createdMs = toMillis(raw.createdAt);
        const updatedMs = toMillis(raw.updatedAt);
        const sanctionCount = sanctionCountMap.get(uid) || 0;

        rows.push({
          uid,
          username: String(raw.username || ''),
          displayName: String(raw.displayName || ''),
          avatarId: (raw.avatarId as AdminUserSummary['avatarId']) || 'eclipse',
          customAvatarUrl: typeof raw.customAvatarUrl === 'string' ? raw.customAvatarUrl : undefined,
          presenceStatus: String(raw.status || 'offline'),
          betaCohort: typeof raw.betaCohort === 'string' ? raw.betaCohort : undefined,
          createdAtMs: createdMs,
          updatedAtMs: updatedMs,
          lifecycleStatus: evalSt.effectiveStatus,
          activeSanction: evalSt.active ? stRec : null,
          sanctionCount,
          openReportCount: reportCountMap.get(uid) || 0,
          isPlatformOwner: isTargetOwnerAccount(uid, undefined, deps),
          isModerator: modUidSet.has(uid),
        });
      });

      // Include deleted tombstones not present in users/
      deletedMap.forEach((del, uid) => {
        if (rows.some((r) => r.uid === uid)) return;
        const stRec = statusMap.get(uid) || null;
        rows.push({
          uid,
          username: DELETED_USER_HANDLE,
          displayName: DELETED_USER_DISPLAY_NAME,
          avatarId: 'monogram',
          presenceStatus: 'offline',
          createdAtMs: null,
          updatedAtMs: typeof del.deletedAtMs === 'number' ? del.deletedAtMs : null,
          lifecycleStatus: stRec?.status === 'deleting' ? 'deleting' : 'deleted',
          activeSanction: stRec,
          sanctionCount: sanctionCountMap.get(uid) || 0,
          openReportCount: reportCountMap.get(uid) || 0,
          isPlatformOwner: false,
          isModerator: false,
        });
      });

      const filtered = rows.filter((u) => {
        if (search) {
          const hit =
            u.uid.toLowerCase().includes(search) ||
            u.username.toLowerCase().includes(search) ||
            u.displayName.toLowerCase().includes(search);
          if (!hit) return false;
        }
        switch (filter) {
          case 'active':
            return u.lifecycleStatus === 'active';
          case 'suspended':
            return u.lifecycleStatus === 'suspended';
          case 'banned':
            return u.lifecycleStatus === 'banned';
          case 'new':
            return Boolean(u.createdAtMs && u.createdAtMs >= sevenDaysAgo);
          case 'sanctioned':
            return u.sanctionCount > 0;
          case 'deleting':
            return u.lifecycleStatus === 'deleting' || u.lifecycleStatus === 'deleted';
          default:
            return true;
        }
      });

      filtered.sort((a, b) => (b.createdAtMs || b.updatedAtMs || 0) - (a.createdAtMs || a.updatedAtMs || 0));
      const total = filtered.length;
      const start = (page - 1) * pageSize;
      const items = filtered.slice(start, start + pageSize);

      res.json({ ok: true, items, total, page, pageSize });
    } catch (err) {
      if (isAdminIamError(err)) {
        res.status(503).json({ ok: false, code: 'admin_iam_unavailable', message: 'IAM izni gerekli.' });
        return;
      }
      res.status(500).json({ ok: false, code: 'users_fetch_failed', message: 'Kullanıcı listesi alınamadı.' });
    }
  });

  app.get('/api/admin/users/:uid', requireFirebaseAuth, async (req: AuthenticatedAdminRequest, res) => {
    const ctx = await requireAdminSession(req, res, 'viewUsers');
    if (!ctx) return;
    if (!ctx.session.capabilities.adminFirestoreAvailable) {
      res.status(503).json({ ok: false, code: 'admin_iam_unavailable', message: 'IAM izni gerekli.' });
      return;
    }

    const targetUid = String(req.params.uid || '').trim();
    try {
      const [userSnap, statusSnap, sanctionsSnap, reportsSnap, deletedSnap] = await Promise.all([
        ctx.adminDb.collection('users').doc(targetUid).get(),
        ctx.adminDb.collection('userAccountStatuses').doc(targetUid).get(),
        ctx.adminDb.collection('userSanctions').where('targetUid', '==', targetUid).get(),
        ctx.adminDb.collection('safetyReports').where('targetId', '==', targetUid).get(),
        ctx.adminDb.collection('deletedUsers').doc(targetUid).get(),
      ]);

      let targetIsOwner = false;
      try {
        const authRec = await getAuth(ctx.adminApp).getUser(targetUid);
        targetIsOwner = isTargetOwnerAccount(targetUid, authRec.email, deps);
      } catch {
        targetIsOwner = isTargetOwnerAccount(targetUid, undefined, deps);
      }

      const rawUser = userSnap.exists ? stripSensitiveFieldsForAdmin(userSnap.data() as Record<string, unknown>) : null;
      const sanctions = sanctionsSnap.docs
        .map((d) => d.data())
        .sort((a, b) => Number(b.startsAtMs || 0) - Number(a.startsAtMs || 0));
      const reports = reportsSnap.docs.map((d) => d.data());

      res.json({
        ok: true,
        profile: rawUser,
        deletedRecord: deletedSnap.exists ? deletedSnap.data() : null,
        accountStatus: statusSnap.exists ? statusSnap.data() : null,
        sanctions,
        reports,
        isPlatformOwner: targetIsOwner,
      });
    } catch (err) {
      if (isAdminIamError(err)) {
        res.status(503).json({ ok: false, code: 'admin_iam_unavailable', message: 'IAM izni gerekli.' });
        return;
      }
      res.status(500).json({ ok: false, code: 'user_detail_failed', message: 'Kullanıcı detayı alınamadı.' });
    }
  });

  app.post('/api/admin/users/:uid/sanctions', requireFirebaseAuth, async (req: AuthenticatedAdminRequest, res) => {
    const type = String(req.body?.type || '') as SanctionType;
    const permMap: Record<SanctionType, PlatformModeratorPermissionKey | null> = {
      warning: 'warnUsers',
      temp_suspend: 'suspendUsers',
      temp_ban: 'banUsers',
      perm_ban: 'banUsers',
      server_kick: 'kickMembers',
    };
    const requiredPerm = permMap[type];
    if (!requiredPerm) {
      res.status(400).json({ ok: false, code: 'invalid_sanction_type', message: 'Geçersiz yaptırım türü.' });
      return;
    }

    const ctx = await requireAdminSession(req, res, requiredPerm);
    if (!ctx) return;
    if (!ctx.session.capabilities.adminFirestoreAvailable) {
      res.status(503).json({ ok: false, code: 'admin_iam_unavailable', message: 'IAM izni gerekli.' });
      return;
    }

    const targetUid = String(req.params.uid || '').trim();
    const reason = String(req.body?.reason || '').trim();
    const durationPreset = String(req.body?.durationPreset || '24h') as SuspensionDurationPreset;
    const customMinutes = typeof req.body?.customMinutes === 'number' ? req.body.customMinutes : undefined;

    if (!targetUid || targetUid === ctx.session.uid) {
      res.status(400).json({ ok: false, code: 'invalid_target', message: 'Kendi hesabınıza yaptırım uygulayamazsınız.' });
      return;
    }
    if (reason.length < 3 || reason.length > 500) {
      res.status(400).json({ ok: false, code: 'invalid_reason', message: 'Yaptırım gerekçesi 3–500 karakter olmalıdır.' });
      return;
    }

    try {
      let targetEmail: string | undefined;
      try {
        const authUser = await getAuth(ctx.adminApp).getUser(targetUid);
        targetEmail = authUser.email;
      } catch {
        targetEmail = undefined;
      }

      const [targetUserSnap, targetModSnap, targetOwnerSnap] = await Promise.all([
        ctx.adminDb.collection('users').doc(targetUid).get(),
        ctx.adminDb.collection('platformModerators').doc(targetUid).get(),
        ctx.adminDb.collection('platformOwners').doc(targetUid).get(),
      ]);

      const targetIsOwner =
        targetOwnerSnap.exists || isTargetOwnerAccount(targetUid, targetEmail, deps);

      if (targetIsOwner) {
        await recordSecurityEventServer(ctx.adminDb, {
          type: 'owner_protection_triggered',
          severity: 'critical',
          actorUid: ctx.session.uid,
          actorLabel: ctx.session.email,
          targetUid,
          summary: 'Platform Sahibi hesabına yönelik yaptırım denemesi engellendi.',
        });
        res.status(403).json({
          ok: false,
          code: 'owner_protected',
          message: 'Platform Sahibi hesabına yaptırım uygulanamaz.',
        });
        return;
      }

      if (ctx.session.role !== 'owner' && targetModSnap.exists && (targetModSnap.data() as { active?: boolean }).active) {
        await recordSecurityEventServer(ctx.adminDb, {
          type: 'self_escalation_blocked',
          severity: 'warning',
          actorUid: ctx.session.uid,
          actorLabel: ctx.session.email,
          targetUid,
          summary: 'Bir moderatör başka bir moderatöre yaptırım uygulamaya çalıştı.',
        });
        res.status(403).json({
          ok: false,
          code: 'moderator_protected',
          message: 'Moderatörler başka moderatörlere yaptırım uygulayamaz.',
        });
        return;
      }

      const nowMs = Date.now();
      const nowTs = FieldValue.serverTimestamp();
      const expiresAtMs =
        type === 'temp_suspend' || type === 'temp_ban'
          ? computeSanctionExpiryMs(durationPreset, customMinutes, nowMs)
          : null;

      const targetData = (targetUserSnap.data() || {}) as Record<string, unknown>;
      const targetUsername = String(targetData.username || '');
      const targetDisplayName = String(targetData.displayName || targetUsername || targetUid);
      const actorLabel = ctx.session.email || ctx.session.uid;
      const sanctionId = makeDocId('sanc');

      const batch = ctx.adminDb.batch();
      batch.set(ctx.adminDb.collection('userSanctions').doc(sanctionId), {
        id: sanctionId,
        targetUid,
        targetUsername: targetUsername.slice(0, 32),
        targetDisplayName: targetDisplayName.slice(0, 64),
        type,
        status: 'active',
        reason,
        durationPreset: type === 'temp_suspend' || type === 'temp_ban' ? durationPreset : null,
        startsAtMs: nowMs,
        expiresAtMs,
        issuedByUid: ctx.session.uid,
        issuedByLabel: actorLabel.slice(0, 64),
        issuedByRole: ctx.session.role === 'owner' ? 'owner' : 'moderator',
        notificationSent: true,
        createdAt: nowTs,
        updatedAt: nowTs,
      });

      if (type === 'temp_suspend' || type === 'temp_ban' || type === 'perm_ban') {
        batch.set(ctx.adminDb.collection('userAccountStatuses').doc(targetUid), {
          uid: targetUid,
          status: type === 'temp_suspend' ? 'suspended' : 'banned',
          activeSanctionId: sanctionId,
          activeSanctionType: type,
          reason,
          expiresAtMs,
          updatedByUid: ctx.session.uid,
          updatedByLabel: actorLabel.slice(0, 64),
          updatedAtMs: nowMs,
          sessionRevokedAfterMs: nowMs,
          updatedAt: nowTs,
        });
      }

      const notifId = makeDocId('adm-ntf');
      const noticeTitle =
        type === 'warning'
          ? 'Orbit Moderasyon Uyarısı'
          : type === 'temp_suspend'
            ? 'Hesabınız Geçici Olarak Askıya Alındı'
            : 'Hesabınıza Platform Yasağı Uygulandı';

      batch.set(ctx.adminDb.collection('users').doc(targetUid).collection('notifications').doc(notifId), {
        id: notifId,
        recipientUid: targetUid,
        senderUid: ctx.session.uid,
        senderName: ctx.session.role === 'owner' ? 'Platform Sahibi' : 'Orbit Moderasyon',
        senderAvatarId: 'eclipse',
        type: 'admin_notice',
        title: noticeTitle,
        body: reason.slice(0, 260),
        dedupeKey: `sanction:${sanctionId}`,
        read: false,
        targetUrl: '/',
        createdAt: nowTs,
        updatedAt: nowTs,
      });

      await batch.commit();

      let sessionRevoked = false;
      if (type === 'temp_suspend' || type === 'temp_ban' || type === 'perm_ban') {
        try {
          await getAuth(ctx.adminApp).revokeRefreshTokens(targetUid);
          sessionRevoked = true;
        } catch {
          sessionRevoked = false;
        }
      }

      const auditAction: AdminAuditActionType =
        type === 'warning' ? 'warn_user' : type === 'temp_suspend' ? 'suspend_user' : 'ban_user';

      await Promise.all([
        recordAdminAuditServer(ctx.adminDb, {
          action: auditAction,
          actorUid: ctx.session.uid,
          actorLabel,
          actorRole: ctx.session.role === 'owner' ? 'owner' : 'moderator',
          targetType: 'user',
          targetId: targetUid,
          targetLabel: targetDisplayName,
          reason,
          metadata: { sanctionId, type, expiresAtMs: expiresAtMs ?? null, sessionRevoked },
        }),
        recordSecurityEventServer(ctx.adminDb, {
          type: 'sanction_applied',
          severity: type === 'perm_ban' ? 'critical' : 'info',
          actorUid: ctx.session.uid,
          actorLabel,
          targetUid,
          summary: `${targetDisplayName} için ${type} yaptırımı uygulandı.`,
        }),
      ]);

      res.json({ ok: true, sanctionId, expiresAtMs, sessionRevoked });
    } catch (err) {
      if (isAdminIamError(err)) {
        res.status(503).json({ ok: false, code: 'admin_iam_unavailable', message: 'IAM izni gerekli.' });
        return;
      }
      res.status(500).json({ ok: false, code: 'sanction_failed', message: 'Yaptırım uygulanamadı.' });
    }
  });

  app.post('/api/admin/sanctions/:sanctionId/revoke', requireFirebaseAuth, async (req: AuthenticatedAdminRequest, res) => {
    const ctx = await requireAdminSession(req, res, 'revokeSanctions');
    if (!ctx) return;
    if (!ctx.session.capabilities.adminFirestoreAvailable) {
      res.status(503).json({ ok: false, code: 'admin_iam_unavailable', message: 'IAM izni gerekli.' });
      return;
    }

    const sanctionId = String(req.params.sanctionId || '').trim();
    const revokeReason = String(req.body?.reason || '').trim() || 'Yetkili incelemesi sonucu kaldırıldı.';
    try {
      const sanctionRef = ctx.adminDb.collection('userSanctions').doc(sanctionId);
      const sanctionSnap = await sanctionRef.get();
      if (!sanctionSnap.exists) {
        res.status(404).json({ ok: false, code: 'sanction_not_found', message: 'Yaptırım kaydı bulunamadı.' });
        return;
      }
      const sanction = sanctionSnap.data() as Record<string, unknown>;
      const targetUid = String(sanction.targetUid || '');
      const sanctionType = String(sanction.type || '');

      if (sanctionType === 'server_kick') {
        res.status(400).json({
          ok: false,
          code: 'irreversible_action',
          message: 'Sunucudan çıkarma işlemi geçmiş kaydıdır; kullanıcıyı yeniden davet edebilirsiniz.',
        });
        return;
      }

      if ((sanctionType === 'temp_ban' || sanctionType === 'perm_ban') && !hasAdminPermission(ctx.session, 'banUsers')) {
        res.status(403).json({
          ok: false,
          code: 'missing_permission',
          message: 'Platform yasağını kaldırmak için banUsers yetkisi gereklidir.',
        });
        return;
      }

      const nowMs = Date.now();
      const nowTs = FieldValue.serverTimestamp();
      const actorLabel = ctx.session.email || ctx.session.uid;

      const batch = ctx.adminDb.batch();
      batch.update(sanctionRef, {
        status: 'revoked',
        revokedAtMs: nowMs,
        revokedByUid: ctx.session.uid,
        revokedByLabel: actorLabel.slice(0, 64),
        revokeReason: revokeReason.slice(0, 300),
        updatedAt: nowTs,
      });

      const statusRef = ctx.adminDb.collection('userAccountStatuses').doc(targetUid);
      const statusSnap = await statusRef.get();
      const currentStatus = statusSnap.exists ? (statusSnap.data() as UserAccountStatusRecord) : null;
      if (currentStatus && (currentStatus.activeSanctionId === sanctionId || sanctionType !== 'warning')) {
        batch.set(statusRef, {
          uid: targetUid,
          status: 'active',
          activeSanctionId: null,
          activeSanctionType: null,
          reason: revokeReason.slice(0, 500),
          expiresAtMs: null,
          updatedByUid: ctx.session.uid,
          updatedByLabel: actorLabel.slice(0, 64),
          updatedAtMs: nowMs,
          updatedAt: nowTs,
        });
      }

      await batch.commit();

      await Promise.all([
        recordAdminAuditServer(ctx.adminDb, {
          action: sanctionType === 'temp_ban' || sanctionType === 'perm_ban' ? 'unban_user' : 'revoke_sanction',
          actorUid: ctx.session.uid,
          actorLabel,
          actorRole: ctx.session.role === 'owner' ? 'owner' : 'moderator',
          targetType: 'user',
          targetId: targetUid,
          targetLabel: String(sanction.targetDisplayName || targetUid),
          reason: revokeReason,
          metadata: { sanctionId, sanctionType },
        }),
        recordSecurityEventServer(ctx.adminDb, {
          type: 'sanction_revoked',
          severity: 'info',
          actorUid: ctx.session.uid,
          actorLabel,
          targetUid,
          summary: `${sanctionId} (${sanctionType}) yaptırımı kaldırıldı.`,
        }),
      ]);

      res.json({ ok: true, sanctionId, targetUid });
    } catch (err) {
      if (isAdminIamError(err)) {
        res.status(503).json({ ok: false, code: 'admin_iam_unavailable', message: 'IAM izni gerekli.' });
        return;
      }
      res.status(500).json({ ok: false, code: 'revoke_failed', message: 'Yaptırım kaldırılamadı.' });
    }
  });

  app.post('/api/admin/users/:uid/permanent-delete', requireFirebaseAuth, async (req: AuthenticatedAdminRequest, res) => {
    const ctx = await requireAdminSession(req, res, 'OWNER_ONLY');
    if (!ctx) return;

    const targetUid = String(req.params.uid || '').trim();
    const reason = String(req.body?.reason || '').trim();
    const confirmationText = String(req.body?.confirmationText || '').trim();

    if (!targetUid || targetUid === ctx.session.uid) {
      res.status(400).json({ ok: false, code: 'cannot_delete_self', message: 'Platform Sahibi kendi hesabını bu araçla silemez.' });
      return;
    }
    if (reason.length < 5) {
      res.status(400).json({ ok: false, code: 'reason_required', message: 'Kalıcı silme gerekçesi en az 5 karakter olmalıdır.' });
      return;
    }

    const authTimeSec = Number(req.firebaseUser?.auth_time || 0);
    const nowSec = Math.floor(Date.now() / 1000);
    if (!authTimeSec || nowSec - authTimeSec > 300) {
      res.status(403).json({
        ok: false,
        code: 'reauth_required',
        message: 'Kalıcı hesap silme işlemi için son 5 dakika içinde yeniden kimlik doğrulaması gereklidir.',
      });
      return;
    }

    if (!ctx.session.capabilities.adminFirestoreAvailable) {
      res.status(503).json({ ok: false, code: 'admin_iam_unavailable', message: 'IAM izni gerekli.' });
      return;
    }

    const jobId = makeDocId('deljob');
    const nowMs = Date.now();
    const actorLabel = ctx.session.email || ctx.session.uid;

    try {
      let targetEmail: string | undefined;
      try {
        const authUser = await getAuth(ctx.adminApp).getUser(targetUid);
        targetEmail = authUser.email;
      } catch {
        targetEmail = undefined;
      }
      if (isTargetOwnerAccount(targetUid, targetEmail, deps)) {
        res.status(403).json({ ok: false, code: 'owner_protected', message: 'Platform Sahibi hesabı kalıcı olarak silinemez.' });
        return;
      }

      const userRef = ctx.adminDb.collection('users').doc(targetUid);
      const userSnap = await userRef.get();
      const userData = (userSnap.data() || {}) as Record<string, unknown>;
      const targetUsername = String(userData.username || '').trim();
      const targetDisplayName = String(userData.displayName || targetUsername || targetUid);

      const expectedConfirmOk =
        confirmationText === 'HESABI KALICI SIL' ||
        (targetUsername && confirmationText === targetUsername);
      if (!expectedConfirmOk) {
        res.status(400).json({
          ok: false,
          code: 'confirmation_mismatch',
          message: 'Onay metni eşleşmedi. Hedef kullanıcı adını veya "HESABI KALICI SIL" ifadesini yazın.',
        });
        return;
      }

      const steps: AccountDeletionStepStatus[] = [
        { key: 'mark_deleting', label: 'Hesabı siliniyor olarak işaretleme', status: 'pending' },
        { key: 'user_subcollections', label: 'Özel hesap, ayar ve not kayıtlarını temizleme', status: 'pending' },
        { key: 'server_memberships', label: 'Sunucu üyeliklerini güvenli ayrıştırma', status: 'pending' },
        { key: 'dm_anonymize', label: 'DM katılımcı meta verisini anonimleştirme', status: 'pending' },
        { key: 'tombstone_profile', label: 'Kullanıcı Bulunamadı yer tutucusu ve profil silme', status: 'pending' },
        { key: 'firebase_auth_delete', label: 'Firebase Authentication oturum ve kaydını silme', status: 'pending' },
      ];

      const jobRef = ctx.adminDb.collection('accountDeletionJobs').doc(jobId);
      const initialJob: Omit<AccountDeletionJob, 'createdAt' | 'updatedAt'> & {
        createdAt: FieldValue;
        updatedAt: FieldValue;
      } = {
        id: jobId,
        targetUid,
        targetUsername: targetUsername || DELETED_USER_HANDLE,
        targetDisplayName,
        reason,
        requestedByUid: ctx.session.uid,
        requestedByLabel: actorLabel.slice(0, 64),
        status: 'in_progress',
        authDeleted: false,
        firestoreCleaned: false,
        steps,
        startedAtMs: nowMs,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      };
      await jobRef.set(initialJob);
      await recordSecurityEventServer(ctx.adminDb, {
        type: 'permanent_delete_initiated',
        severity: 'critical',
        actorUid: ctx.session.uid,
        actorLabel,
        targetUid,
        summary: `Platform Sahibi ${targetDisplayName} (${targetUid}) için kalıcı hesap silme başlattı.`,
      });

      // Step 1
      await ctx.adminDb.collection('userAccountStatuses').doc(targetUid).set({
        uid: targetUid,
        status: 'deleting',
        reason,
        updatedByUid: ctx.session.uid,
        updatedByLabel: actorLabel.slice(0, 64),
        updatedAtMs: nowMs,
        updatedAt: FieldValue.serverTimestamp(),
      });
      steps[0].status = 'completed';

      // Step 2: Private & user-owned subcollections
      const subNames = ['notes', 'bookmarks', 'reminders', 'joinedServers', 'notifications', 'pushTokens'];
      for (const sub of subNames) {
        const snap = await userRef.collection(sub).get();
        if (!snap.empty) {
          const b = ctx.adminDb.batch();
          snap.docs.forEach((d) => b.delete(d.ref));
          await b.commit();
        }
      }
      await Promise.allSettled([
        userRef.collection('private').doc('account').delete(),
        userRef.collection('private').doc('settings').delete(),
      ]);
      steps[1].status = 'completed';

      // Step 3: Server memberships (safely transfer ownership if sole/other member exists)
      const serversSnap = await ctx.adminDb.collection('servers').get();
      for (const sDoc of serversSnap.docs) {
        const memberRef = sDoc.ref.collection('members').doc(targetUid);
        const memberSnap = await memberRef.get();
        if (!memberSnap.exists) continue;
        const sData = sDoc.data() as { ownerUid?: string; memberCount?: number };
        if (sData.ownerUid === targetUid) {
          const allMembers = await sDoc.ref.collection('members').get();
          const candidate = allMembers.docs.find((m) => m.id !== targetUid);
          if (candidate) {
            await ctx.adminDb.runTransaction(async (tx) => {
              tx.update(sDoc.ref, {
                ownerUid: candidate.id,
                memberCount: Math.max(1, (sData.memberCount || allMembers.size) - 1),
                updatedAt: FieldValue.serverTimestamp(),
              });
              tx.update(candidate.ref, { role: 'owner' });
              tx.delete(memberRef);
            });
            continue;
          }
        }
        const batch = ctx.adminDb.batch();
        batch.delete(memberRef);
        batch.update(sDoc.ref, {
          memberCount: Math.max(1, (sData.memberCount || 1) - 1),
          updatedAt: FieldValue.serverTimestamp(),
        });
        await batch.commit();
      }
      steps[2].status = 'completed';

      // Step 4: DM threads participant profile anonymization (keep surviving peer's history intact)
      const dmSnap = await ctx.adminDb
        .collection('dmThreads')
        .where('participantUids', 'array-contains', targetUid)
        .get();
      for (const threadDoc of dmSnap.docs) {
        const threadData = threadDoc.data() as { participantProfiles?: Record<string, unknown> };
        const nextProfiles = { ...(threadData.participantProfiles || {}) };
        nextProfiles[targetUid] = {
          uid: targetUid,
          username: DELETED_USER_HANDLE,
          displayName: DELETED_USER_DISPLAY_NAME,
          avatarId: 'monogram',
          customAvatarUrl: '',
          status: 'offline',
        };
        await threadDoc.ref.update({
          participantProfiles: nextProfiles,
          updatedAt: FieldValue.serverTimestamp(),
        });
      }
      steps[3].status = 'completed';

      // Step 5: Tombstone + delete public profile & username reservation
      const finalBatch = ctx.adminDb.batch();
      if (targetUsername) {
        finalBatch.delete(ctx.adminDb.collection('usernames').doc(targetUsername));
      }
      finalBatch.delete(userRef);
      finalBatch.set(ctx.adminDb.collection('deletedUsers').doc(targetUid), {
        uid: targetUid,
        displayName: DELETED_USER_DISPLAY_NAME,
        deletedAtMs: Date.now(),
        deletedByUid: ctx.session.uid,
        jobId,
        reasonCategory: 'owner_permanent_delete',
        createdAt: FieldValue.serverTimestamp(),
      });
      finalBatch.set(ctx.adminDb.collection('userAccountStatuses').doc(targetUid), {
        uid: targetUid,
        status: 'deleted',
        reason,
        deletedAtMs: Date.now(),
        updatedByUid: ctx.session.uid,
        updatedByLabel: actorLabel.slice(0, 64),
        updatedAtMs: Date.now(),
        sessionRevokedAfterMs: Date.now(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      await finalBatch.commit();
      steps[4].status = 'completed';

      // Step 6: Firebase Auth delete
      let authDeleted = false;
      try {
        await getAuth(ctx.adminApp).revokeRefreshTokens(targetUid).catch(() => undefined);
        await getAuth(ctx.adminApp).deleteUser(targetUid);
        authDeleted = true;
        steps[5].status = 'completed';
      } catch (authErr) {
        const msg = authErr instanceof Error ? authErr.message : String(authErr);
        if (msg.includes('user-not-found')) {
          authDeleted = true;
          steps[5].status = 'completed';
          steps[5].detail = 'Auth kaydı zaten mevcut değildi.';
        } else {
          steps[5].status = isAdminIamError(authErr) ? 'requires_admin_iam' : 'failed';
          steps[5].detail = isAdminIamError(authErr)
            ? 'Sunucuda Firebase Auth Admin IAM yetkisi eksik; Firestore verileri temizlendi ancak Auth kullanıcısı henüz silinemedi.'
            : msg.slice(0, 200);
        }
      }

      const finalStatus = authDeleted ? 'completed' : 'partial_requires_admin_iam';
      await jobRef.update({
        status: finalStatus,
        authDeleted,
        firestoreCleaned: true,
        steps,
        completedAtMs: Date.now(),
        updatedAt: FieldValue.serverTimestamp(),
      });

      await Promise.all([
        recordAdminAuditServer(ctx.adminDb, {
          action: 'permanent_delete_user',
          actorUid: ctx.session.uid,
          actorLabel,
          actorRole: 'owner',
          targetType: 'user',
          targetId: targetUid,
          targetLabel: targetDisplayName,
          reason,
          metadata: { jobId, authDeleted, firestoreCleaned: true, finalStatus },
        }),
        recordSecurityEventServer(ctx.adminDb, {
          type: authDeleted ? 'permanent_delete_completed' : 'permanent_delete_partial',
          severity: authDeleted ? 'info' : 'warning',
          actorUid: ctx.session.uid,
          actorLabel,
          targetUid,
          summary: authDeleted
            ? `${targetDisplayName} hesabı kalıcı olarak tamamen silindi.`
            : `${targetDisplayName} için Firestore temizlendi; Firebase Auth silimi sunucu IAM izni bekliyor.`,
        }),
      ]);

      res.json({ ok: true, jobId, status: finalStatus, authDeleted, firestoreCleaned: true, steps });
    } catch (err) {
      if (isAdminIamError(err)) {
        res.status(503).json({ ok: false, code: 'admin_iam_unavailable', message: 'IAM izni gerekli.' });
        return;
      }
      res.status(500).json({ ok: false, code: 'permanent_delete_failed', message: 'Kalıcı silme işlemi tamamlanamadı.' });
    }
  });

  app.get('/api/admin/servers', requireFirebaseAuth, async (req: AuthenticatedAdminRequest, res) => {
    const ctx = await requireAdminSession(req, res, 'viewServers');
    if (!ctx) return;
    if (!ctx.session.capabilities.adminFirestoreAvailable) {
      res.status(503).json({ ok: false, code: 'admin_iam_unavailable', message: 'IAM izni gerekli.' });
      return;
    }

    try {
      const [serversSnap, reportsSnap] = await Promise.all([
        ctx.adminDb.collection('servers').get(),
        ctx.adminDb.collection('safetyReports').where('targetType', '==', 'server').get(),
      ]);
      const reportCountByServer = new Map<string, number>();
      reportsSnap.forEach((d) => {
        const r = d.data() as { targetId?: string; status?: string };
        if (r.targetId && ['new', 'submitted', 'reviewing'].includes(r.status || '')) {
          reportCountByServer.set(r.targetId, (reportCountByServer.get(r.targetId) || 0) + 1);
        }
      });

      const servers = await Promise.all(
        serversSnap.docs.map(async (sDoc) => {
          const membersSnap = await sDoc.ref.collection('members').limit(200).get();
          const data = sDoc.data() as Record<string, unknown>;
          return {
            ...data,
            createdAtMs: toMillis(data.createdAt),
            updatedAtMs: toMillis(data.updatedAt),
            openReportCount: reportCountByServer.get(sDoc.id) || 0,
            members: membersSnap.docs.map((m) => m.data()),
          };
        })
      );

      res.json({ ok: true, items: servers });
    } catch (err) {
      if (isAdminIamError(err)) {
        res.status(503).json({ ok: false, code: 'admin_iam_unavailable', message: 'IAM izni gerekli.' });
        return;
      }
      res.status(500).json({ ok: false, code: 'servers_fetch_failed', message: 'Sunucu listesi alınamadı.' });
    }
  });

  app.post('/api/admin/servers/:serverId/kick', requireFirebaseAuth, async (req: AuthenticatedAdminRequest, res) => {
    const ctx = await requireAdminSession(req, res, 'kickMembers');
    if (!ctx) return;
    if (!ctx.session.capabilities.adminFirestoreAvailable) {
      res.status(503).json({ ok: false, code: 'admin_iam_unavailable', message: 'IAM izni gerekli.' });
      return;
    }

    const serverId = String(req.params.serverId || '').trim();
    const targetUid = String(req.body?.targetUid || '').trim();
    const reason = String(req.body?.reason || '').trim();

    if (!serverId || !targetUid || reason.length < 3) {
      res.status(400).json({ ok: false, code: 'invalid_kick_payload', message: 'Sunucu, kullanıcı ve en az 3 karakter gerekçe zorunludur.' });
      return;
    }

    try {
      const serverRef = ctx.adminDb.collection('servers').doc(serverId);
      const memberRef = serverRef.collection('members').doc(targetUid);
      const joinedRef = ctx.adminDb.collection('users').doc(targetUid).collection('joinedServers').doc(serverId);
      const [serverSnap, memberSnap] = await Promise.all([serverRef.get(), memberRef.get()]);
      if (!serverSnap.exists || !memberSnap.exists) {
        res.status(404).json({ ok: false, code: 'membership_not_found', message: 'Belirtilen sunucu veya üyelik kaydı bulunamadı.' });
        return;
      }

      const serverData = serverSnap.data() as { name?: string; ownerUid?: string; memberCount?: number };
      const memberData = memberSnap.data() as { username?: string; displayName?: string };
      if (serverData.ownerUid === targetUid) {
        res.status(400).json({
          ok: false,
          code: 'server_owner_kick_blocked',
          message: 'Sunucu sahibi çıkarılmadan önce sahiplik başka bir üyeye devredilmelidir.',
        });
        return;
      }

      const nowMs = Date.now();
      const nowTs = FieldValue.serverTimestamp();
      const actorLabel = ctx.session.email || ctx.session.uid;
      const sanctionId = makeDocId('kick');

      const batch = ctx.adminDb.batch();
      batch.delete(memberRef);
      batch.delete(joinedRef);
      batch.update(serverRef, {
        memberCount: Math.max(1, (serverData.memberCount || 1) - 1),
        updatedAt: nowTs,
      });
      batch.set(ctx.adminDb.collection('userSanctions').doc(sanctionId), {
        id: sanctionId,
        targetUid,
        targetUsername: String(memberData.username || '').slice(0, 32),
        targetDisplayName: String(memberData.displayName || targetUid).slice(0, 64),
        type: 'server_kick',
        status: 'active',
        reason,
        serverId,
        serverName: String(serverData.name || serverId).slice(0, 64),
        startsAtMs: nowMs,
        issuedByUid: ctx.session.uid,
        issuedByLabel: actorLabel.slice(0, 64),
        issuedByRole: ctx.session.role === 'owner' ? 'owner' : 'moderator',
        createdAt: nowTs,
        updatedAt: nowTs,
      });
      await batch.commit();

      await recordAdminAuditServer(ctx.adminDb, {
        action: 'server_kick',
        actorUid: ctx.session.uid,
        actorLabel,
        actorRole: ctx.session.role === 'owner' ? 'owner' : 'moderator',
        targetType: 'server',
        targetId: serverId,
        targetLabel: serverData.name || serverId,
        reason,
        metadata: { kickedUid: targetUid, sanctionId },
      });

      res.json({ ok: true, sanctionId });
    } catch (err) {
      if (isAdminIamError(err)) {
        res.status(503).json({ ok: false, code: 'admin_iam_unavailable', message: 'IAM izni gerekli.' });
        return;
      }
      res.status(500).json({ ok: false, code: 'kick_failed', message: 'Üye sunucudan çıkarılamadı.' });
    }
  });

  app.post('/api/admin/servers/:serverId/transfer-owner', requireFirebaseAuth, async (req: AuthenticatedAdminRequest, res) => {
    const ctx = await requireAdminSession(req, res, 'kickMembers');
    if (!ctx) return;
    if (!ctx.session.capabilities.adminFirestoreAvailable) {
      res.status(503).json({ ok: false, code: 'admin_iam_unavailable', message: 'IAM izni gerekli.' });
      return;
    }

    const serverId = String(req.params.serverId || '').trim();
    const newOwnerUid = String(req.body?.newOwnerUid || '').trim();
    const reason = String(req.body?.reason || '').trim() || 'Yönetici sahiplik devri';

    try {
      const serverRef = ctx.adminDb.collection('servers').doc(serverId);
      const serverSnap = await serverRef.get();
      if (!serverSnap.exists) {
        res.status(404).json({ ok: false, code: 'server_not_found', message: 'Sunucu bulunamadı.' });
        return;
      }
      const serverData = serverSnap.data() as { name?: string; ownerUid?: string };
      const nextMemberRef = serverRef.collection('members').doc(newOwnerUid);
      const nextMemberSnap = await nextMemberRef.get();
      if (!nextMemberSnap.exists) {
        res.status(400).json({ ok: false, code: 'member_required', message: 'Yeni sahip bu sunucunun üyesi olmalıdır.' });
        return;
      }

      const oldOwnerUid = serverData.ownerUid || '';
      const batch = ctx.adminDb.batch();
      batch.update(serverRef, { ownerUid: newOwnerUid, updatedAt: FieldValue.serverTimestamp() });
      batch.update(nextMemberRef, { role: 'owner' });
      if (oldOwnerUid && oldOwnerUid !== newOwnerUid) {
        const oldMemberRef = serverRef.collection('members').doc(oldOwnerUid);
        const oldSnap = await oldMemberRef.get();
        if (oldSnap.exists) {
          batch.update(oldMemberRef, { role: 'admin' });
        }
      }
      await batch.commit();

      await recordAdminAuditServer(ctx.adminDb, {
        action: 'transfer_server_owner',
        actorUid: ctx.session.uid,
        actorLabel: ctx.session.email || ctx.session.uid,
        actorRole: ctx.session.role === 'owner' ? 'owner' : 'moderator',
        targetType: 'server',
        targetId: serverId,
        targetLabel: serverData.name || serverId,
        reason,
        metadata: { oldOwnerUid, newOwnerUid },
      });

      res.json({ ok: true });
    } catch (err) {
      if (isAdminIamError(err)) {
        res.status(503).json({ ok: false, code: 'admin_iam_unavailable', message: 'IAM izni gerekli.' });
        return;
      }
      res.status(500).json({ ok: false, code: 'transfer_failed', message: 'Sahiplik devredilemedi.' });
    }
  });

  app.get('/api/admin/reports', requireFirebaseAuth, async (req: AuthenticatedAdminRequest, res) => {
    const ctx = await requireAdminSession(req, res, 'viewReports');
    if (!ctx) return;
    if (!ctx.session.capabilities.adminFirestoreAvailable) {
      res.status(503).json({ ok: false, code: 'admin_iam_unavailable', message: 'IAM izni gerekli.' });
      return;
    }

    try {
      const [reportsSnap, appealsSnap] = await Promise.all([
        ctx.adminDb.collection('safetyReports').get(),
        ctx.adminDb.collection('sanctionAppeals').get(),
      ]);
      const reports = reportsSnap.docs
        .map((d) => ({ ...d.data(), createdAtMs: toMillis((d.data() as Record<string, unknown>).createdAt) }))
        .sort((a, b) => Number(b.createdAtMs || 0) - Number(a.createdAtMs || 0));
      const appeals = appealsSnap.docs
        .map((d) => d.data())
        .sort((a, b) => Number((b as { createdAtMs?: number }).createdAtMs || 0) - Number((a as { createdAtMs?: number }).createdAtMs || 0));
      res.json({ ok: true, reports, appeals });
    } catch (err) {
      if (isAdminIamError(err)) {
        res.status(503).json({ ok: false, code: 'admin_iam_unavailable', message: 'IAM izni gerekli.' });
        return;
      }
      res.status(500).json({ ok: false, code: 'reports_failed', message: 'Şikâyet ve itiraz kayıtları alınamadı.' });
    }
  });

  app.patch('/api/admin/reports/:reportId', requireFirebaseAuth, async (req: AuthenticatedAdminRequest, res) => {
    const ctx = await requireAdminSession(req, res, 'resolveReports');
    if (!ctx) return;
    if (!ctx.session.capabilities.adminFirestoreAvailable) {
      res.status(503).json({ ok: false, code: 'admin_iam_unavailable', message: 'IAM izni gerekli.' });
      return;
    }

    const reportId = String(req.params.reportId || '').trim();
    const status = String(req.body?.status || '').trim();
    const moderatorNote = String(req.body?.moderatorNote || '').trim().slice(0, 600);
    const resolutionAction = String(req.body?.resolutionAction || '').trim().slice(0, 64);

    if (!['new', 'reviewing', 'action_taken', 'no_violation', 'closed'].includes(status)) {
      res.status(400).json({ ok: false, code: 'invalid_status', message: 'Geçersiz şikâyet durumu.' });
      return;
    }

    try {
      const ref = ctx.adminDb.collection('safetyReports').doc(reportId);
      const snap = await ref.get();
      if (!snap.exists) {
        res.status(404).json({ ok: false, code: 'report_not_found', message: 'Şikâyet kaydı bulunamadı.' });
        return;
      }
      const actorLabel = ctx.session.email || ctx.session.uid;
      await ref.update({
        status,
        moderatorNote,
        reviewedByUid: ctx.session.uid,
        reviewedByLabel: actorLabel.slice(0, 64),
        resolutionAction,
        reviewedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });

      await recordAdminAuditServer(ctx.adminDb, {
        action: 'resolve_report',
        actorUid: ctx.session.uid,
        actorLabel,
        actorRole: ctx.session.role === 'owner' ? 'owner' : 'moderator',
        targetType: 'report',
        targetId: reportId,
        reason: moderatorNote || status,
        metadata: { status, resolutionAction },
      });

      res.json({ ok: true });
    } catch (err) {
      if (isAdminIamError(err)) {
        res.status(503).json({ ok: false, code: 'admin_iam_unavailable', message: 'IAM izni gerekli.' });
        return;
      }
      res.status(500).json({ ok: false, code: 'report_update_failed', message: 'Şikâyet güncellenemedi.' });
    }
  });

  app.patch('/api/admin/appeals/:appealId', requireFirebaseAuth, async (req: AuthenticatedAdminRequest, res) => {
    const ctx = await requireAdminSession(req, res, 'resolveReports');
    if (!ctx) return;
    if (!ctx.session.capabilities.adminFirestoreAvailable) {
      res.status(503).json({ ok: false, code: 'admin_iam_unavailable', message: 'IAM izni gerekli.' });
      return;
    }

    const appealId = String(req.params.appealId || '').trim();
    const status = String(req.body?.status || '').trim();
    const moderatorNote = String(req.body?.moderatorNote || '').trim().slice(0, 500);
    if (!['reviewing', 'approved', 'rejected'].includes(status)) {
      res.status(400).json({ ok: false, code: 'invalid_status', message: 'Geçersiz itiraz durumu.' });
      return;
    }

    try {
      const ref = ctx.adminDb.collection('sanctionAppeals').doc(appealId);
      const snap = await ref.get();
      if (!snap.exists) {
        res.status(404).json({ ok: false, code: 'appeal_not_found', message: 'İtiraz kaydı bulunamadı.' });
        return;
      }
      const actorLabel = ctx.session.email || ctx.session.uid;
      await ref.update({
        status,
        moderatorNote,
        resolvedByUid: ctx.session.uid,
        resolvedByLabel: actorLabel.slice(0, 64),
        updatedAtMs: Date.now(),
        updatedAt: FieldValue.serverTimestamp(),
      });

      await recordAdminAuditServer(ctx.adminDb, {
        action: 'resolve_appeal',
        actorUid: ctx.session.uid,
        actorLabel,
        actorRole: ctx.session.role === 'owner' ? 'owner' : 'moderator',
        targetType: 'appeal',
        targetId: appealId,
        reason: moderatorNote || status,
        metadata: { status },
      });

      res.json({ ok: true });
    } catch (err) {
      if (isAdminIamError(err)) {
        res.status(503).json({ ok: false, code: 'admin_iam_unavailable', message: 'IAM izni gerekli.' });
        return;
      }
      res.status(500).json({ ok: false, code: 'appeal_update_failed', message: 'İtiraz güncellenemedi.' });
    }
  });

  app.get('/api/admin/moderators', requireFirebaseAuth, async (req: AuthenticatedAdminRequest, res) => {
    const ctx = await requireAdminSession(req, res, 'OWNER_ONLY');
    if (!ctx) return;
    if (!ctx.session.capabilities.adminFirestoreAvailable) {
      res.status(503).json({ ok: false, code: 'admin_iam_unavailable', message: 'IAM izni gerekli.' });
      return;
    }

    try {
      const snap = await ctx.adminDb.collection('platformModerators').get();
      res.json({ ok: true, items: snap.docs.map((d) => d.data()) });
    } catch (err) {
      if (isAdminIamError(err)) {
        res.status(503).json({ ok: false, code: 'admin_iam_unavailable', message: 'IAM izni gerekli.' });
        return;
      }
      res.status(500).json({ ok: false, code: 'moderators_failed', message: 'Moderatör listesi alınamadı.' });
    }
  });

  app.put('/api/admin/moderators/:uid', requireFirebaseAuth, async (req: AuthenticatedAdminRequest, res) => {
    const ctx = await requireAdminSession(req, res, 'OWNER_ONLY');
    if (!ctx) return;
    if (!ctx.session.capabilities.adminFirestoreAvailable) {
      res.status(503).json({ ok: false, code: 'admin_iam_unavailable', message: 'IAM izni gerekli.' });
      return;
    }

    const modUid = String(req.params.uid || '').trim();
    if (!modUid || modUid === ctx.session.uid) {
      res.status(400).json({ ok: false, code: 'invalid_moderator_target', message: 'Platform Sahibi kendini moderatör olarak atayamaz.' });
      return;
    }

    try {
      const [userSnap, existingModSnap] = await Promise.all([
        ctx.adminDb.collection('users').doc(modUid).get(),
        ctx.adminDb.collection('platformModerators').doc(modUid).get(),
      ]);
      if (!userSnap.exists) {
        res.status(404).json({ ok: false, code: 'user_not_found', message: 'Seçilen kullanıcı bulunamadı.' });
        return;
      }
      let email = '';
      try {
        const authRec = await getAuth(ctx.adminApp).getUser(modUid);
        email = authRec.email || '';
      } catch {
        email = String(req.body?.email || '').trim();
      }
      if (isTargetOwnerAccount(modUid, email, deps)) {
        res.status(400).json({ ok: false, code: 'owner_cannot_be_moderator', message: 'Platform Sahibi rolü değiştirilemez.' });
        return;
      }

      const u = userSnap.data() as Record<string, unknown>;
      const permissions = sanitizeModeratorPermissions(req.body?.permissions);
      const active = req.body?.active !== false;
      const note = String(req.body?.note || '').trim().slice(0, 300);
      const nowMs = Date.now();
      const actorLabel = ctx.session.email || ctx.session.uid;

      const record: Record<string, unknown> = {
        uid: modUid,
        email: email.slice(0, 120),
        username: String(u.username || 'moderator').slice(0, 32),
        displayName: String(u.displayName || u.username || 'Moderatör').slice(0, 64),
        avatarId: String(u.avatarId || 'eclipse'),
        active,
        permissions,
        note,
        assignedByUid: ctx.session.uid,
        assignedByLabel: actorLabel.slice(0, 64),
        createdAtMs: existingModSnap.exists
          ? Number((existingModSnap.data() as { createdAtMs?: number }).createdAtMs || nowMs)
          : nowMs,
        updatedAtMs: nowMs,
        createdAt: existingModSnap.exists
          ? (existingModSnap.data() as { createdAt?: Timestamp }).createdAt || FieldValue.serverTimestamp()
          : FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      };

      await ctx.adminDb.collection('platformModerators').doc(modUid).set(record);
      await Promise.all([
        recordAdminAuditServer(ctx.adminDb, {
          action: existingModSnap.exists ? 'update_moderator_permissions' : 'assign_moderator',
          actorUid: ctx.session.uid,
          actorLabel,
          actorRole: 'owner',
          targetType: 'moderator',
          targetId: modUid,
          targetLabel: String(record.displayName),
          reason: note || 'Moderatör yetkisi güncellendi',
          metadata: { active },
        }),
        recordSecurityEventServer(ctx.adminDb, {
          type: 'moderator_changed',
          severity: 'info',
          actorUid: ctx.session.uid,
          actorLabel,
          targetUid: modUid,
          summary: `${record.displayName} için moderatör yetkileri güncellendi (aktif: ${active ? 'evet' : 'hayır'}).`,
        }),
      ]);

      res.json({ ok: true });
    } catch (err) {
      if (isAdminIamError(err)) {
        res.status(503).json({ ok: false, code: 'admin_iam_unavailable', message: 'IAM izni gerekli.' });
        return;
      }
      res.status(500).json({ ok: false, code: 'moderator_save_failed', message: 'Moderatör kaydı kaydedilemedi.' });
    }
  });

  app.delete('/api/admin/moderators/:uid', requireFirebaseAuth, async (req: AuthenticatedAdminRequest, res) => {
    const ctx = await requireAdminSession(req, res, 'OWNER_ONLY');
    if (!ctx) return;
    if (!ctx.session.capabilities.adminFirestoreAvailable) {
      res.status(503).json({ ok: false, code: 'admin_iam_unavailable', message: 'IAM izni gerekli.' });
      return;
    }

    const modUid = String(req.params.uid || '').trim();
    if (!modUid || modUid === ctx.session.uid) {
      res.status(400).json({ ok: false, code: 'invalid_moderator_target', message: 'Platform Sahibi kaldırılamaz.' });
      return;
    }
    try {
      await ctx.adminDb.collection('platformModerators').doc(modUid).delete();
      const actorLabel = ctx.session.email || ctx.session.uid;
      await Promise.all([
        recordAdminAuditServer(ctx.adminDb, {
          action: 'revoke_moderator',
          actorUid: ctx.session.uid,
          actorLabel,
          actorRole: 'owner',
          targetType: 'moderator',
          targetId: modUid,
          reason: 'Moderatör yetkisi Platform Sahibi tarafından kaldırıldı.',
        }),
        recordSecurityEventServer(ctx.adminDb, {
          type: 'moderator_changed',
          severity: 'warning',
          actorUid: ctx.session.uid,
          actorLabel,
          targetUid: modUid,
          summary: `${modUid} moderatör yetkisi tamamen kaldırıldı.`,
        }),
      ]);
      res.json({ ok: true });
    } catch (err) {
      if (isAdminIamError(err)) {
        res.status(503).json({ ok: false, code: 'admin_iam_unavailable', message: 'IAM izni gerekli.' });
        return;
      }
      res.status(500).json({ ok: false, code: 'moderator_delete_failed', message: 'Moderatör kaldırılamadı.' });
    }
  });

  app.get('/api/admin/audit-logs', requireFirebaseAuth, async (req: AuthenticatedAdminRequest, res) => {
    const ctx = await requireAdminSession(req, res, 'viewAuditLogs');
    if (!ctx) return;
    if (!ctx.session.capabilities.adminFirestoreAvailable) {
      res.status(503).json({ ok: false, code: 'admin_iam_unavailable', message: 'IAM izni gerekli.' });
      return;
    }

    try {
      const snap = await ctx.adminDb.collection('adminAuditLogs').orderBy('createdAtMs', 'desc').limit(300).get();
      res.json({ ok: true, items: snap.docs.map((d) => d.data()) });
    } catch (err) {
      if (isAdminIamError(err)) {
        res.status(503).json({ ok: false, code: 'admin_iam_unavailable', message: 'IAM izni gerekli.' });
        return;
      }
      res.status(500).json({ ok: false, code: 'audit_logs_failed', message: 'Denetim kayıtları alınamadı.' });
    }
  });

  app.get('/api/admin/settings', requireFirebaseAuth, async (req: AuthenticatedAdminRequest, res) => {
    const ctx = await requireAdminSession(req, res, 'manageSystemSettings');
    if (!ctx) return;
    if (!ctx.session.capabilities.adminFirestoreAvailable) {
      res.status(503).json({ ok: false, code: 'admin_iam_unavailable', message: 'IAM izni gerekli.' });
      return;
    }

    try {
      const snap = await ctx.adminDb.collection('platformSettings').doc('global').get();
      res.json({ ok: true, settings: snap.exists ? snap.data() : DEFAULT_PLATFORM_SYSTEM_SETTINGS });
    } catch (err) {
      if (isAdminIamError(err)) {
        res.status(503).json({ ok: false, code: 'admin_iam_unavailable', message: 'IAM izni gerekli.' });
        return;
      }
      res.status(500).json({ ok: false, code: 'settings_fetch_failed', message: 'Sistem ayarları alınamadı.' });
    }
  });

  app.put('/api/admin/settings', requireFirebaseAuth, async (req: AuthenticatedAdminRequest, res) => {
    const ctx = await requireAdminSession(req, res, 'manageSystemSettings');
    if (!ctx) return;
    if (!ctx.session.capabilities.adminFirestoreAvailable) {
      res.status(503).json({ ok: false, code: 'admin_iam_unavailable', message: 'IAM izni gerekli.' });
      return;
    }

    try {
      const b = (req.body || {}) as Partial<PlatformSystemSettings>;
      const actorLabel = ctx.session.email || ctx.session.uid;
      const nowMs = Date.now();
      const next: Omit<PlatformSystemSettings, 'updatedAt'> & { updatedAt: FieldValue } = {
        id: 'global',
        maintenanceMode: Boolean(b.maintenanceMode),
        maintenanceMessage: String(b.maintenanceMessage || DEFAULT_PLATFORM_SYSTEM_SETTINGS.maintenanceMessage).slice(0, 400),
        scheduledMaintenanceNotice: String(b.scheduledMaintenanceNotice || '').slice(0, 400),
        registrationsPaused: Boolean(b.registrationsPaused),
        registrationsPausedMessage: String(b.registrationsPausedMessage || DEFAULT_PLATFORM_SYSTEM_SETTINGS.registrationsPausedMessage).slice(0, 400),
        globalAnnouncementEnabled: Boolean(b.globalAnnouncementEnabled),
        globalAnnouncementText: String(b.globalAnnouncementText || '').slice(0, 300),
        globalAnnouncementTone:
          b.globalAnnouncementTone === 'warning' || b.globalAnnouncementTone === 'danger'
            ? b.globalAnnouncementTone
            : 'info',
        requireFreshReauthForDelete: b.requireFreshReauthForDelete !== false,
        allowAppealsOnSanctions: b.allowAppealsOnSanctions !== false,
        autoExpireSuspensions: b.autoExpireSuspensions !== false,
        updatedAtMs: nowMs,
        updatedByUid: ctx.session.uid,
        updatedByLabel: actorLabel.slice(0, 64),
        updatedAt: FieldValue.serverTimestamp(),
      };

      await ctx.adminDb.collection('platformSettings').doc('global').set(next);
      await Promise.all([
        recordAdminAuditServer(ctx.adminDb, {
          action: 'update_system_settings',
          actorUid: ctx.session.uid,
          actorLabel,
          actorRole: ctx.session.role === 'owner' ? 'owner' : 'moderator',
          targetType: 'settings',
          targetId: 'global',
          reason: `Bakım=${next.maintenanceMode}, KayıtDuraklat=${next.registrationsPaused}, Duyuru=${next.globalAnnouncementEnabled}`,
        }),
        recordSecurityEventServer(ctx.adminDb, {
          type: 'settings_maintenance_toggled',
          severity: next.maintenanceMode ? 'warning' : 'info',
          actorUid: ctx.session.uid,
          actorLabel,
          summary: `Sistem ayarları güncellendi (Bakım modu: ${next.maintenanceMode ? 'Açık' : 'Kapalı'}).`,
        }),
      ]);

      res.json({ ok: true, settings: next });
    } catch (err) {
      if (isAdminIamError(err)) {
        res.status(503).json({ ok: false, code: 'admin_iam_unavailable', message: 'IAM izni gerekli.' });
        return;
      }
      res.status(500).json({ ok: false, code: 'settings_save_failed', message: 'Sistem ayarları kaydedilemedi.' });
    }
  });

  app.get('/api/admin/security-events', requireFirebaseAuth, async (req: AuthenticatedAdminRequest, res) => {
    const ctx = await requireAdminSession(req, res, 'viewSecurityEvents');
    if (!ctx) return;
    if (!ctx.session.capabilities.adminFirestoreAvailable) {
      res.status(503).json({ ok: false, code: 'admin_iam_unavailable', message: 'IAM izni gerekli.' });
      return;
    }

    try {
      const [eventsSnap, jobsSnap] = await Promise.all([
        ctx.adminDb.collection('securityEvents').orderBy('createdAtMs', 'desc').limit(150).get(),
        ctx.session.role === 'owner'
          ? ctx.adminDb.collection('accountDeletionJobs').orderBy('startedAtMs', 'desc').limit(50).get()
          : Promise.resolve(null),
      ]);
      res.json({
        ok: true,
        events: eventsSnap.docs.map((d) => d.data()),
        deletionJobs: jobsSnap ? jobsSnap.docs.map((d) => d.data()) : [],
      });
    } catch (err) {
      if (isAdminIamError(err)) {
        res.status(503).json({ ok: false, code: 'admin_iam_unavailable', message: 'IAM izni gerekli.' });
        return;
      }
      res.status(500).json({ ok: false, code: 'security_events_failed', message: 'Güvenlik olayları alınamadı.' });
    }
  });

  app.get('/api/admin/export', requireFirebaseAuth, async (req: AuthenticatedAdminRequest, res) => {
    const ctx = await requireAdminSession(req, res, 'exportAdminData');
    if (!ctx) return;
    if (!ctx.session.capabilities.adminFirestoreAvailable) {
      res.status(503).json({ ok: false, code: 'admin_iam_unavailable', message: 'IAM izni gerekli.' });
      return;
    }

    try {
      const [usersSnap, serversSnap, reportsSnap, sanctionsSnap, auditSnap] = await Promise.all([
        ctx.adminDb.collection('users').get(),
        ctx.adminDb.collection('servers').get(),
        ctx.adminDb.collection('safetyReports').get(),
        ctx.adminDb.collection('userSanctions').get(),
        ctx.adminDb.collection('adminAuditLogs').orderBy('createdAtMs', 'desc').limit(200).get(),
      ]);

      const actorLabel = ctx.session.email || ctx.session.uid;
      await recordAdminAuditServer(ctx.adminDb, {
        action: 'export_admin_data',
        actorUid: ctx.session.uid,
        actorLabel,
        actorRole: ctx.session.role === 'owner' ? 'owner' : 'moderator',
        targetType: 'security',
        targetId: 'admin_export',
        reason: 'Güvenli yönetim verisi dışa aktarıldı',
      });

      res.json({
        ok: true,
        exportedAt: new Date().toISOString(),
        exportedBy: actorLabel,
        counts: {
          users: usersSnap.size,
          servers: serversSnap.size,
          reports: reportsSnap.size,
          sanctions: sanctionsSnap.size,
        },
        users: usersSnap.docs.map((d) => stripSensitiveFieldsForAdmin(d.data() as Record<string, unknown>)),
        servers: serversSnap.docs.map((d) => d.data()),
        reports: reportsSnap.docs.map((d) => d.data()),
        sanctions: sanctionsSnap.docs.map((d) => d.data()),
        recentAuditLogs: auditSnap.docs.map((d) => d.data()),
      });
    } catch (err) {
      if (isAdminIamError(err)) {
        res.status(503).json({ ok: false, code: 'admin_iam_unavailable', message: 'IAM izni gerekli.' });
        return;
      }
      res.status(500).json({ ok: false, code: 'export_failed', message: 'Dışa aktarma başarısız.' });
    }
  });
}
