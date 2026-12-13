import { useEffect, useState } from 'react';
import {
  EmailAuthProvider,
  GoogleAuthProvider,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import { resolveOrbitApiUrl } from './orbitApi';
import {
  computeSanctionExpiryMs,
  createEmptyModeratorPermissions,
  createFullOwnerPermissions,
  DEFAULT_PLATFORM_SYSTEM_SETTINGS,
  DELETED_USER_DISPLAY_NAME,
  DELETED_USER_HANDLE,
  isSanctionCurrentlyActive,
  isVerifiedPrimaryOwnerIdentity,
  resolveProfileDisplayOrDeleted,
  sanitizeModeratorPermissions,
  stripSensitiveFieldsForAdmin,
  type AccountDeletionJob,
  type AccountDeletionStepStatus,
  type AdminAuditActionType,
  type AdminAuditLogRecord,
  type AdminOverviewStats,
  type AdminSessionState,
  type AdminUserSummary,
  type DeletedUserRecord,
  type PlatformModeratorPermissions,
  type PlatformModeratorRecord,
  type PlatformSystemSettings,
  type SanctionAppealRecord,
  type SanctionAppealStatus,
  type SanctionType,
  type SecurityEventRecord,
  type SuspensionDurationPreset,
  type UserAccountStatusRecord,
  type UserSanctionRecord,
} from './orbitAdminTypes';
import type {
  OrbitAvatarId,
  OrbitServer,
  SafetyReportItem,
  SafetyReportStatus,
  ServerMemberItem,
  UserPublicProfile,
} from './orbitTypes';

function makeClientId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function toMillis(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (
    val &&
    typeof val === 'object' &&
    'toMillis' in val &&
    typeof (val as { toMillis?: unknown }).toMillis === 'function'
  ) {
    try {
      return (val as { toMillis: () => number }).toMillis();
    } catch {
      return null;
    }
  }
  return null;
}

async function getBearerToken(forceRefresh = false): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Oturum bulunamadı.');
  return user.getIdToken(forceRefresh);
}

interface AdminApiResponse<T> {
  ok: boolean;
  code?: string;
  message?: string;
  data?: T;
  fallbackToClientRules?: boolean;
}

async function callAdminApi<T extends Record<string, unknown>>(
  path: string,
  options: { method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'; body?: unknown; forceTokenRefresh?: boolean } = {}
): Promise<AdminApiResponse<T>> {
  try {
    const token = await getBearerToken(Boolean(options.forceTokenRefresh));
    const res = await fetch(resolveOrbitApiUrl(path), {
      method: options.method || 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
        ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
    });

    const json = (await res.json().catch(() => ({}))) as T & {
      ok?: boolean;
      code?: string;
      message?: string;
    };

    if (res.status === 503 && json.code === 'admin_iam_unavailable') {
      return {
        ok: false,
        code: json.code,
        message: json.message,
        fallbackToClientRules: true,
      };
    }

    if (!res.ok) {
      return {
        ok: false,
        code: json.code || `http_${res.status}`,
        message: json.message || 'Yönetim isteği başarısız oldu.',
        fallbackToClientRules: false,
      };
    }

    return { ok: true, data: json };
  } catch {
    return {
      ok: false,
      code: 'network_error',
      message: 'Yönetim sunucusuna bağlanılamadı.',
      fallbackToClientRules: true,
    };
  }
}

export async function ensurePlatformOwnerMarker(user: User): Promise<void> {
  if (!user.emailVerified) return;
  try {
    await setDoc(
      doc(db, 'platformOwners', user.uid),
      { uid: user.uid, updatedAt: serverTimestamp() },
      { merge: true }
    );
  } catch {
    // Ignore if user is not Platform Owner (rejected by Firestore rules)
  }
}

export async function resolveAdminSession(user: User | null): Promise<AdminSessionState> {
  if (!user) {
    return {
      checked: true,
      authorized: false,
      role: 'none',
      uid: '',
      email: '',
      emailVerified: false,
      permissions: createEmptyModeratorPermissions(),
      moderatorRecord: null,
      capabilities: {
        idTokenVerification: false,
        adminFirestoreAvailable: false,
        adminAuthDeletionAvailable: false,
        mode: 'hybrid_rules_fallback',
      },
    };
  }

  const serverResp = await callAdminApi<{ session: AdminSessionState }>('/api/admin/session');
  if (serverResp.ok && serverResp.data?.session) {
    const srv = serverResp.data.session;
    if (srv.authorized && srv.role === 'owner') {
      void ensurePlatformOwnerMarker(user);
      return srv;
    }
    if (srv.authorized && srv.role === 'moderator') {
      return srv;
    }
    if (srv.capabilities.adminFirestoreAvailable) {
      return srv;
    }
  }

  // Hybrid Firestore-rules fallback when Admin SDK IAM is not provisioned on Starter Tier
  const isOwnerCandidate = isVerifiedPrimaryOwnerIdentity({
    email: user.email,
    emailVerified: user.emailVerified,
    uid: user.uid,
  });

  if (isOwnerCandidate) {
    void ensurePlatformOwnerMarker(user);
    return {
      checked: true,
      authorized: true,
      role: 'owner',
      uid: user.uid,
      email: user.email || '',
      emailVerified: user.emailVerified,
      permissions: createFullOwnerPermissions(),
      moderatorRecord: null,
      capabilities: serverResp.data?.session?.capabilities || {
        idTokenVerification: true,
        adminFirestoreAvailable: false,
        adminAuthDeletionAvailable: false,
        mode: 'hybrid_rules_fallback',
        reason: 'Sunucu Admin Firestore IAM kimliği henüz yapılandırılmamış; güvenlik kuralları tabanlı yönetim aktif.',
      },
    };
  }

  if (user.emailVerified) {
    try {
      const modSnap = await getDoc(doc(db, 'platformModerators', user.uid));
      if (modSnap.exists()) {
        const mod = modSnap.data() as PlatformModeratorRecord;
        if (mod.active) {
          return {
            checked: true,
            authorized: true,
            role: 'moderator',
            uid: user.uid,
            email: user.email || '',
            emailVerified: user.emailVerified,
            permissions: sanitizeModeratorPermissions(mod.permissions),
            moderatorRecord: { ...mod, permissions: sanitizeModeratorPermissions(mod.permissions) },
            capabilities: {
              idTokenVerification: true,
              adminFirestoreAvailable: false,
              adminAuthDeletionAvailable: false,
              mode: 'hybrid_rules_fallback',
            },
          };
        }
      }
    } catch {
      // Not a moderator
    }
  }

  return {
    checked: true,
    authorized: false,
    role: 'none',
    uid: user.uid,
    email: user.email || '',
    emailVerified: user.emailVerified,
    permissions: createEmptyModeratorPermissions(),
    moderatorRecord: null,
    capabilities: {
      idTokenVerification: true,
      adminFirestoreAvailable: false,
      adminAuthDeletionAvailable: false,
      mode: 'hybrid_rules_fallback',
    },
  };
}

async function writeClientAuditLog(input: {
  action: AdminAuditActionType;
  session: AdminSessionState;
  targetType: 'user' | 'server' | 'report' | 'appeal' | 'moderator' | 'settings' | 'security';
  targetId: string;
  targetLabel?: string;
  reason?: string;
  metadata?: Record<string, string | number | boolean | null>;
}): Promise<void> {
  const id = makeClientId('aud');
  await setDoc(doc(db, 'adminAuditLogs', id), {
    id,
    action: input.action,
    actorUid: input.session.uid,
    actorLabel: (input.session.email || input.session.uid).slice(0, 80),
    actorRole: input.session.role === 'owner' ? 'owner' : 'moderator',
    targetType: input.targetType,
    targetId: input.targetId.slice(0, 128),
    ...(input.targetLabel ? { targetLabel: input.targetLabel.slice(0, 120) } : {}),
    ...(input.reason ? { reason: input.reason.slice(0, 500) } : {}),
    ...(input.metadata ? { metadata: input.metadata } : {}),
    createdAtMs: Date.now(),
    createdAt: serverTimestamp(),
  });
}

async function writeClientSecurityEvent(input: {
  type: SecurityEventRecord['type'];
  severity: SecurityEventRecord['severity'];
  actorUid: string;
  actorLabel?: string;
  targetUid?: string;
  summary: string;
}): Promise<void> {
  try {
    const id = makeClientId('sec');
    await setDoc(doc(db, 'securityEvents', id), {
      id,
      type: input.type,
      severity: input.severity,
      actorUid: input.actorUid.slice(0, 128),
      ...(input.actorLabel ? { actorLabel: input.actorLabel.slice(0, 80) } : {}),
      ...(input.targetUid ? { targetUid: input.targetUid.slice(0, 128) } : {}),
      summary: input.summary.slice(0, 300),
      source: 'client_guard',
      createdAtMs: Date.now(),
      createdAt: serverTimestamp(),
    });
  } catch {
    // Best-effort security telemetry
  }
}

export async function logUnauthorizedAdminAttempt(uid: string, label: string, detail: string): Promise<void> {
  await writeClientSecurityEvent({
    type: 'unauthorized_admin_attempt',
    severity: 'warning',
    actorUid: uid,
    actorLabel: label,
    summary: detail,
  });
}

export function subscribePlatformSystemSettings(
  onUpdate: (settings: PlatformSystemSettings) => void,
  onError?: (err: Error) => void
): () => void {
  return onSnapshot(
    doc(db, 'platformSettings', 'global'),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(DEFAULT_PLATFORM_SYSTEM_SETTINGS);
        return;
      }
      const raw = snap.data() as Partial<PlatformSystemSettings>;
      onUpdate({
        ...DEFAULT_PLATFORM_SYSTEM_SETTINGS,
        ...raw,
        id: 'global',
      });
    },
    (err) => {
      onError?.(err instanceof Error ? err : new Error(String(err)));
      onUpdate(DEFAULT_PLATFORM_SYSTEM_SETTINGS);
    }
  );
}

export function subscribeMyAccountStatus(
  uid: string,
  onUpdate: (status: UserAccountStatusRecord | null) => void
): () => void {
  return onSnapshot(
    doc(db, 'userAccountStatuses', uid),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      const data = snap.data() as UserAccountStatusRecord;
      const evaluated = isSanctionCurrentlyActive(data, Date.now());
      if (evaluated.expiredAutomatically && data.status === 'suspended') {
        // Reliably auto-expire suspension in Firestore (verified by request.time >= expiresAtMs rule)
        void updateDoc(doc(db, 'userAccountStatuses', uid), {
          status: 'active',
          activeSanctionId: null,
          activeSanctionType: null,
          reason: 'Geçici askıya alma süresi doldu.',
          expiresAtMs: null,
          updatedByUid: uid,
          updatedByLabel: 'Sistem (Otomatik Süre Sonu)',
          updatedAtMs: Date.now(),
          updatedAt: serverTimestamp(),
        }).catch(() => undefined);

        if (data.activeSanctionId) {
          void updateDoc(doc(db, 'userSanctions', data.activeSanctionId), {
            status: 'expired',
            updatedAt: serverTimestamp(),
          }).catch(() => undefined);
        }
        onUpdate({ ...data, status: 'active', activeSanctionId: null, activeSanctionType: null });
        return;
      }
      onUpdate(data);
    },
    () => {
      onUpdate(null);
    }
  );
}

export async function submitSanctionAppeal(input: {
  uid: string;
  username: string;
  displayName: string;
  sanctionId?: string | null;
  accountStatus: 'suspended' | 'banned';
  message: string;
}): Promise<string> {
  const cleanMsg = input.message.trim();
  if (cleanMsg.length < 10) {
    throw new Error('İtiraz açıklaması en az 10 karakter olmalıdır.');
  }
  const id = makeClientId('apl');
  const nowMs = Date.now();
  await setDoc(doc(db, 'sanctionAppeals', id), {
    id,
    uid: input.uid,
    username: input.username.slice(0, 32) || 'kullanici',
    displayName: input.displayName.slice(0, 64) || input.username || 'Kullanıcı',
    ...(input.sanctionId ? { sanctionId: input.sanctionId } : {}),
    accountStatus: input.accountStatus,
    message: cleanMsg.slice(0, 800),
    status: 'pending',
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return id;
}

export async function fetchMyAppeals(uid: string): Promise<SanctionAppealRecord[]> {
  try {
    const q = query(collection(db, 'sanctionAppeals'), where('uid', '==', uid), limit(10));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as SanctionAppealRecord)
      .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
  } catch {
    return [];
  }
}

export async function fetchAdminOverview(): Promise<{
  stats: AdminOverviewStats;
  recentAuditLogs: AdminAuditLogRecord[];
  recentSecurityEvents: SecurityEventRecord[];
  systemSettings: PlatformSystemSettings;
}> {
  const api = await callAdminApi<{
    stats: AdminOverviewStats;
    recentAuditLogs: AdminAuditLogRecord[];
    recentSecurityEvents: SecurityEventRecord[];
    systemSettings: PlatformSystemSettings;
  }>('/api/admin/overview');
  if (api.ok && api.data) {
    return {
      stats: api.data.stats,
      recentAuditLogs: api.data.recentAuditLogs || [],
      recentSecurityEvents: api.data.recentSecurityEvents || [],
      systemSettings: api.data.systemSettings || DEFAULT_PLATFORM_SYSTEM_SETTINGS,
    };
  }
  if (!api.fallbackToClientRules) {
    throw new Error(api.message || 'Genel bakış verileri alınamadı.');
  }

  const [usersSnap, statusesSnap, reportsSnap, appealsSnap, serversSnap, logsSnap, secSnap, settingsSnap] =
    await Promise.all([
      getDocs(collection(db, 'users')),
      getDocs(collection(db, 'userAccountStatuses')).catch(() => null),
      getDocs(collection(db, 'safetyReports')).catch(() => null),
      getDocs(collection(db, 'sanctionAppeals')).catch(() => null),
      getDocs(collection(db, 'servers')).catch(() => null),
      getDocs(query(collection(db, 'adminAuditLogs'), orderBy('createdAtMs', 'desc'), limit(12))).catch(() => null),
      getDocs(query(collection(db, 'securityEvents'), orderBy('createdAtMs', 'desc'), limit(12))).catch(() => null),
      getDoc(doc(db, 'platformSettings', 'global')).catch(() => null),
    ]);

  let activeModerators = 0;
  try {
    const modsSnap = await getDocs(collection(db, 'platformModerators'));
    activeModerators = modsSnap.docs.filter((d) => (d.data() as { active?: boolean }).active === true).length;
  } catch {
    activeModerators = 0;
  }

  const nowMs = Date.now();
  const sevenDaysAgo = nowMs - 7 * 24 * 60 * 60 * 1000;
  const statusMap = new Map<string, UserAccountStatusRecord>();
  statusesSnap?.forEach((d) => statusMap.set(d.id, d.data() as UserAccountStatusRecord));

  let activeUsers = 0;
  let newRegistrations7d = 0;
  let suspendedUsers = 0;
  let bannedUsers = 0;
  let deletingOrDeletedUsers = 0;

  usersSnap.forEach((d) => {
    const raw = d.data() as Record<string, unknown>;
    const createdMs = toMillis(raw.createdAt);
    if (createdMs && createdMs >= sevenDaysAgo) newRegistrations7d += 1;
    const st = isSanctionCurrentlyActive(statusMap.get(d.id), nowMs).effectiveStatus;
    if (st === 'suspended') suspendedUsers += 1;
    else if (st === 'banned') bannedUsers += 1;
    else if (st === 'deleting' || st === 'deleted') deletingOrDeletedUsers += 1;
    else activeUsers += 1;
  });

  const openReports =
    reportsSnap?.docs.filter((d) => {
      const s = String((d.data() as { status?: string }).status || 'new');
      return s === 'new' || s === 'submitted' || s === 'reviewing';
    }).length || 0;

  const pendingAppeals =
    appealsSnap?.docs.filter((d) => {
      const s = String((d.data() as { status?: string }).status || 'pending');
      return s === 'pending' || s === 'reviewing';
    }).length || 0;

  return {
    stats: {
      totalUsers: usersSnap.size,
      activeUsers,
      newRegistrations7d,
      suspendedUsers,
      bannedUsers,
      deletingOrDeletedUsers,
      openReports,
      pendingAppeals,
      totalServers: serversSnap?.size || 0,
      activeModerators,
      computedAtMs: nowMs,
      source: 'firestore_rules_client',
    },
    recentAuditLogs: logsSnap ? logsSnap.docs.map((d) => d.data() as AdminAuditLogRecord) : [],
    recentSecurityEvents: secSnap ? secSnap.docs.map((d) => d.data() as SecurityEventRecord) : [],
    systemSettings:
      settingsSnap && settingsSnap.exists()
        ? { ...DEFAULT_PLATFORM_SYSTEM_SETTINGS, ...(settingsSnap.data() as Partial<PlatformSystemSettings>), id: 'global' }
        : DEFAULT_PLATFORM_SYSTEM_SETTINGS,
  };
}

export async function fetchAdminUsers(params: {
  search?: string;
  filter?: 'all' | 'active' | 'suspended' | 'banned' | 'new' | 'sanctioned' | 'deleting';
  page?: number;
  pageSize?: number;
}): Promise<{ items: AdminUserSummary[]; total: number }> {
  const qs = new URLSearchParams({
    search: params.search || '',
    filter: params.filter || 'all',
    page: String(params.page || 1),
    pageSize: String(params.pageSize || 20),
  });
  const api = await callAdminApi<{ items: AdminUserSummary[]; total: number }>(`/api/admin/users?${qs.toString()}`);
  if (api.ok && api.data) {
    return { items: api.data.items || [], total: api.data.total || 0 };
  }
  if (!api.fallbackToClientRules) {
    throw new Error(api.message || 'Kullanıcı listesi alınamadı.');
  }

  const [usersSnap, statusesSnap, sanctionsSnap, reportsSnap, deletedSnap, ownersSnap] = await Promise.all([
    getDocs(collection(db, 'users')),
    getDocs(collection(db, 'userAccountStatuses')).catch(() => null),
    getDocs(collection(db, 'userSanctions')).catch(() => null),
    getDocs(collection(db, 'safetyReports')).catch(() => null),
    getDocs(collection(db, 'deletedUsers')).catch(() => null),
    getDocs(collection(db, 'platformOwners')).catch(() => null),
  ]);

  const modUidSet = new Set<string>();
  try {
    const modsSnap = await getDocs(collection(db, 'platformModerators'));
    modsSnap.forEach((d) => {
      if ((d.data() as { active?: boolean }).active === true) modUidSet.add(d.id);
    });
  } catch {
    // Moderators cannot list all platformModerators; that's expected
  }

  const ownerUidSet = new Set<string>();
  ownersSnap?.forEach((d) => ownerUidSet.add(d.id));

  const nowMs = Date.now();
  const sevenDaysAgo = nowMs - 7 * 24 * 60 * 60 * 1000;
  const statusMap = new Map<string, UserAccountStatusRecord>();
  statusesSnap?.forEach((d) => statusMap.set(d.id, d.data() as UserAccountStatusRecord));

  const sanctionCountMap = new Map<string, number>();
  sanctionsSnap?.forEach((d) => {
    const s = d.data() as { targetUid?: string };
    if (s.targetUid) sanctionCountMap.set(s.targetUid, (sanctionCountMap.get(s.targetUid) || 0) + 1);
  });

  const reportCountMap = new Map<string, number>();
  reportsSnap?.forEach((d) => {
    const r = d.data() as { targetType?: string; targetId?: string; status?: string };
    if (r.targetType === 'user' && r.targetId && ['new', 'submitted', 'reviewing'].includes(r.status || '')) {
      reportCountMap.set(r.targetId, (reportCountMap.get(r.targetId) || 0) + 1);
    }
  });

  const rows: AdminUserSummary[] = [];
  usersSnap.forEach((d) => {
    const raw = stripSensitiveFieldsForAdmin(d.data() as Record<string, unknown>);
    const uid = String(raw.uid || d.id);
    const stRec = statusMap.get(uid) || null;
    const evalSt = isSanctionCurrentlyActive(stRec, nowMs);
    rows.push({
      uid,
      username: String(raw.username || ''),
      displayName: String(raw.displayName || ''),
      avatarId: (raw.avatarId as OrbitAvatarId) || 'eclipse',
      customAvatarUrl: typeof raw.customAvatarUrl === 'string' ? raw.customAvatarUrl : undefined,
      presenceStatus: String(raw.status || 'offline'),
      betaCohort: typeof raw.betaCohort === 'string' ? raw.betaCohort : undefined,
      createdAtMs: toMillis(raw.createdAt),
      updatedAtMs: toMillis(raw.updatedAt),
      lifecycleStatus: evalSt.effectiveStatus,
      activeSanction: evalSt.active ? stRec : null,
      sanctionCount: sanctionCountMap.get(uid) || 0,
      openReportCount: reportCountMap.get(uid) || 0,
      isPlatformOwner: ownerUidSet.has(uid),
      isModerator: modUidSet.has(uid),
    });
  });

  deletedSnap?.forEach((d) => {
    if (rows.some((r) => r.uid === d.id)) return;
    const del = d.data() as DeletedUserRecord;
    const stRec = statusMap.get(d.id) || null;
    rows.push({
      uid: d.id,
      username: DELETED_USER_HANDLE,
      displayName: DELETED_USER_DISPLAY_NAME,
      avatarId: 'monogram',
      presenceStatus: 'offline',
      createdAtMs: null,
      updatedAtMs: del.deletedAtMs || null,
      lifecycleStatus: stRec?.status === 'deleting' ? 'deleting' : 'deleted',
      activeSanction: stRec,
      sanctionCount: sanctionCountMap.get(d.id) || 0,
      openReportCount: reportCountMap.get(d.id) || 0,
      isPlatformOwner: false,
      isModerator: false,
    });
  });

  const qSearch = (params.search || '').trim().toLowerCase();
  const filtered = rows.filter((u) => {
    if (qSearch) {
      const hit =
        u.uid.toLowerCase().includes(qSearch) ||
        u.username.toLowerCase().includes(qSearch) ||
        u.displayName.toLowerCase().includes(qSearch);
      if (!hit) return false;
    }
    switch (params.filter) {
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
  const page = Math.max(1, params.page || 1);
  const pageSize = Math.min(50, Math.max(5, params.pageSize || 20));
  const start = (page - 1) * pageSize;
  return { items: filtered.slice(start, start + pageSize), total: filtered.length };
}

export async function fetchAdminUserDetail(uid: string): Promise<{
  profile: Partial<UserPublicProfile> | null;
  deletedRecord: DeletedUserRecord | null;
  accountStatus: UserAccountStatusRecord | null;
  sanctions: UserSanctionRecord[];
  reports: SafetyReportItem[];
  isPlatformOwner: boolean;
}> {
  const api = await callAdminApi<{
    profile: Partial<UserPublicProfile> | null;
    deletedRecord: DeletedUserRecord | null;
    accountStatus: UserAccountStatusRecord | null;
    sanctions: UserSanctionRecord[];
    reports: SafetyReportItem[];
    isPlatformOwner: boolean;
  }>(`/api/admin/users/${encodeURIComponent(uid)}`);
  if (api.ok && api.data) {
    return {
      profile: api.data.profile || null,
      deletedRecord: api.data.deletedRecord || null,
      accountStatus: api.data.accountStatus || null,
      sanctions: api.data.sanctions || [],
      reports: api.data.reports || [],
      isPlatformOwner: Boolean(api.data.isPlatformOwner),
    };
  }
  if (!api.fallbackToClientRules) {
    throw new Error(api.message || 'Kullanıcı detayları alınamadı.');
  }

  const [userSnap, statusSnap, sanctionsSnap, reportsSnap, deletedSnap, ownerSnap] = await Promise.all([
    getDoc(doc(db, 'users', uid)),
    getDoc(doc(db, 'userAccountStatuses', uid)).catch(() => null),
    getDocs(query(collection(db, 'userSanctions'), where('targetUid', '==', uid))).catch(() => null),
    getDocs(query(collection(db, 'safetyReports'), where('targetId', '==', uid))).catch(() => null),
    getDoc(doc(db, 'deletedUsers', uid)).catch(() => null),
    getDoc(doc(db, 'platformOwners', uid)).catch(() => null),
  ]);

  return {
    profile: userSnap.exists() ? (stripSensitiveFieldsForAdmin(userSnap.data() as Record<string, unknown>) as Partial<UserPublicProfile>) : null,
    deletedRecord: deletedSnap && deletedSnap.exists() ? (deletedSnap.data() as DeletedUserRecord) : null,
    accountStatus: statusSnap && statusSnap.exists() ? (statusSnap.data() as UserAccountStatusRecord) : null,
    sanctions: sanctionsSnap
      ? sanctionsSnap.docs
          .map((d) => d.data() as UserSanctionRecord)
          .sort((a, b) => (b.startsAtMs || 0) - (a.startsAtMs || 0))
      : [],
    reports: reportsSnap ? reportsSnap.docs.map((d) => d.data() as SafetyReportItem) : [],
    isPlatformOwner: Boolean(ownerSnap && ownerSnap.exists()),
  };
}

export async function issueUserSanction(input: {
  session: AdminSessionState;
  targetUid: string;
  targetUsername?: string;
  targetDisplayName?: string;
  type: Exclude<SanctionType, 'server_kick'>;
  reason: string;
  durationPreset?: SuspensionDurationPreset;
  customMinutes?: number;
}): Promise<{ sanctionId: string; expiresAtMs: number | null }> {
  const api = await callAdminApi<{ sanctionId: string; expiresAtMs: number | null }>(
    `/api/admin/users/${encodeURIComponent(input.targetUid)}/sanctions`,
    {
      method: 'POST',
      body: {
        type: input.type,
        reason: input.reason,
        durationPreset: input.durationPreset,
        customMinutes: input.customMinutes,
      },
    }
  );
  if (api.ok && api.data) {
    return { sanctionId: api.data.sanctionId, expiresAtMs: api.data.expiresAtMs ?? null };
  }
  if (!api.fallbackToClientRules) {
    throw new Error(api.message || 'Yaptırım uygulanamadı.');
  }

  const nowMs = Date.now();
  const expiresAtMs =
    input.type === 'temp_suspend' || input.type === 'temp_ban'
      ? computeSanctionExpiryMs(input.durationPreset || '24h', input.customMinutes, nowMs)
      : null;

  const sanctionId = makeClientId('sanc');
  const actorLabel = (input.session.email || input.session.uid).slice(0, 64);
  const batch = writeBatch(db);

  batch.set(doc(db, 'userSanctions', sanctionId), {
    id: sanctionId,
    targetUid: input.targetUid,
    targetUsername: (input.targetUsername || '').slice(0, 32),
    targetDisplayName: (input.targetDisplayName || input.targetUsername || input.targetUid).slice(0, 64),
    type: input.type,
    status: 'active',
    reason: input.reason.trim().slice(0, 500),
    ...(input.type === 'temp_suspend' || input.type === 'temp_ban'
      ? { durationPreset: input.durationPreset || '24h' }
      : {}),
    startsAtMs: nowMs,
    expiresAtMs,
    issuedByUid: input.session.uid,
    issuedByLabel: actorLabel,
    issuedByRole: input.session.role === 'owner' ? 'owner' : 'moderator',
    notificationSent: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  if (input.type === 'temp_suspend' || input.type === 'temp_ban' || input.type === 'perm_ban') {
    batch.set(doc(db, 'userAccountStatuses', input.targetUid), {
      uid: input.targetUid,
      status: input.type === 'temp_suspend' ? 'suspended' : 'banned',
      activeSanctionId: sanctionId,
      activeSanctionType: input.type,
      reason: input.reason.trim().slice(0, 500),
      expiresAtMs,
      updatedByUid: input.session.uid,
      updatedByLabel: actorLabel,
      updatedAtMs: nowMs,
      sessionRevokedAfterMs: nowMs,
      updatedAt: serverTimestamp(),
    });
  }

  const notifId = makeClientId('adm-ntf');
  const noticeTitle =
    input.type === 'warning'
      ? 'Orbit Moderasyon Uyarısı'
      : input.type === 'temp_suspend'
        ? 'Hesabınız Geçici Olarak Askıya Alındı'
        : 'Hesabınıza Platform Yasağı Uygulandı';

  batch.set(doc(db, 'users', input.targetUid, 'notifications', notifId), {
    id: notifId,
    recipientUid: input.targetUid,
    senderUid: input.session.uid,
    senderName: input.session.role === 'owner' ? 'Platform Sahibi' : 'Orbit Moderasyon',
    senderAvatarId: 'eclipse',
    type: 'admin_notice',
    title: noticeTitle,
    body: input.reason.trim().slice(0, 260),
    dedupeKey: `sanction:${sanctionId}`,
    read: false,
    targetUrl: '/',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await batch.commit();

  const auditAction: AdminAuditActionType =
    input.type === 'warning' ? 'warn_user' : input.type === 'temp_suspend' ? 'suspend_user' : 'ban_user';
  await Promise.allSettled([
    writeClientAuditLog({
      action: auditAction,
      session: input.session,
      targetType: 'user',
      targetId: input.targetUid,
      targetLabel: input.targetDisplayName || input.targetUid,
      reason: input.reason.trim(),
      metadata: { sanctionId, type: input.type, expiresAtMs },
    }),
    writeClientSecurityEvent({
      type: 'sanction_applied',
      severity: input.type === 'perm_ban' ? 'critical' : 'info',
      actorUid: input.session.uid,
      actorLabel,
      targetUid: input.targetUid,
      summary: `${input.targetDisplayName || input.targetUid} için ${input.type} yaptırımı uygulandı.`,
    }),
  ]);

  return { sanctionId, expiresAtMs };
}

export async function revokeUserSanction(input: {
  session: AdminSessionState;
  sanction: UserSanctionRecord;
  reason: string;
}): Promise<void> {
  if (input.sanction.type === 'server_kick') {
    throw new Error('Sunucudan çıkarma işlemi geri alınamaz; kullanıcıya yeni davet bağlantısı gönderebilirsiniz.');
  }

  const api = await callAdminApi<{ ok: boolean }>(`/api/admin/sanctions/${encodeURIComponent(input.sanction.id)}/revoke`, {
    method: 'POST',
    body: { reason: input.reason },
  });
  if (api.ok) return;
  if (!api.fallbackToClientRules) {
    throw new Error(api.message || 'Yaptırım kaldırılamadı.');
  }

  const nowMs = Date.now();
  const actorLabel = (input.session.email || input.session.uid).slice(0, 64);
  const cleanReason = input.reason.trim() || 'Yetkili incelemesi sonucu kaldırıldı.';
  const batch = writeBatch(db);

  batch.update(doc(db, 'userSanctions', input.sanction.id), {
    status: 'revoked',
    revokedAtMs: nowMs,
    revokedByUid: input.session.uid,
    revokedByLabel: actorLabel,
    revokeReason: cleanReason.slice(0, 300),
    updatedAt: serverTimestamp(),
  });

  if (input.sanction.type !== 'warning') {
    batch.set(doc(db, 'userAccountStatuses', input.sanction.targetUid), {
      uid: input.sanction.targetUid,
      status: 'active',
      activeSanctionId: null,
      activeSanctionType: null,
      reason: cleanReason.slice(0, 500),
      expiresAtMs: null,
      updatedByUid: input.session.uid,
      updatedByLabel: actorLabel,
      updatedAtMs: nowMs,
      updatedAt: serverTimestamp(),
    });
  }

  await batch.commit();
  await Promise.allSettled([
    writeClientAuditLog({
      action:
        input.sanction.type === 'temp_ban' || input.sanction.type === 'perm_ban'
          ? 'unban_user'
          : 'revoke_sanction',
      session: input.session,
      targetType: 'user',
      targetId: input.sanction.targetUid,
      targetLabel: input.sanction.targetDisplayName || input.sanction.targetUid,
      reason: cleanReason,
      metadata: { sanctionId: input.sanction.id, type: input.sanction.type },
    }),
    writeClientSecurityEvent({
      type: 'sanction_revoked',
      severity: 'info',
      actorUid: input.session.uid,
      actorLabel,
      targetUid: input.sanction.targetUid,
      summary: `${input.sanction.id} (${input.sanction.type}) yaptırımı kaldırıldı.`,
    }),
  ]);
}

export async function reauthenticatePlatformOwner(password?: string): Promise<void> {
  const current = auth.currentUser;
  if (!current) throw new Error('Aktif oturum bulunamadı.');
  const usesPassword = current.providerData.some((p) => p.providerId === 'password');
  if (usesPassword && password) {
    if (!current.email) throw new Error('E-posta adresi bulunamadı.');
    const cred = EmailAuthProvider.credential(current.email, password);
    await reauthenticateWithCredential(current, cred);
  } else {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    await reauthenticateWithPopup(current, provider);
  }
  await current.getIdToken(true);
}

export async function executePermanentAccountDelete(input: {
  session: AdminSessionState;
  targetUid: string;
  targetUsername: string;
  targetDisplayName: string;
  reason: string;
  confirmationText: string;
}): Promise<{
  jobId: string;
  status: AccountDeletionJob['status'];
  authDeleted: boolean;
  firestoreCleaned: boolean;
  steps: AccountDeletionStepStatus[];
}> {
  const api = await callAdminApi<{
    jobId: string;
    status: AccountDeletionJob['status'];
    authDeleted: boolean;
    firestoreCleaned: boolean;
    steps: AccountDeletionStepStatus[];
  }>(`/api/admin/users/${encodeURIComponent(input.targetUid)}/permanent-delete`, {
    method: 'POST',
    forceTokenRefresh: true,
    body: {
      reason: input.reason,
      confirmationText: input.confirmationText,
    },
  });

  if (api.ok && api.data) {
    deletedUserCache.set(input.targetUid, {
      uid: input.targetUid,
      displayName: DELETED_USER_DISPLAY_NAME,
      deletedAtMs: Date.now(),
      deletedByUid: input.session.uid,
      jobId: api.data.jobId,
      reasonCategory: 'owner_permanent_delete',
    });
    return {
      jobId: api.data.jobId,
      status: api.data.status,
      authDeleted: api.data.authDeleted,
      firestoreCleaned: api.data.firestoreCleaned,
      steps: api.data.steps,
    };
  }
  if (!api.fallbackToClientRules) {
    throw new Error(api.message || 'Kalıcı hesap silme işlemi gerçekleştirilemedi.');
  }

  // Hybrid Firestore-rules fallback (Owner-verified via Firestore Rules)
  const expectedConfirmOk =
    input.confirmationText.trim() === 'HESABI KALICI SIL' ||
    (input.targetUsername && input.confirmationText.trim() === input.targetUsername);
  if (!expectedConfirmOk) {
    throw new Error('Onay metni eşleşmedi.');
  }

  const jobId = makeClientId('deljob');
  const nowMs = Date.now();
  const actorLabel = (input.session.email || input.session.uid).slice(0, 64);

  const steps: AccountDeletionStepStatus[] = [
    { key: 'mark_deleting', label: 'Hesabı siliniyor olarak işaretleme', status: 'pending' },
    { key: 'user_subcollections', label: 'Özel hesap, ayar ve not kayıtlarını temizleme', status: 'pending' },
    { key: 'server_memberships', label: 'Sunucu üyeliklerini güvenli ayrıştırma', status: 'pending' },
    { key: 'dm_anonymize', label: 'DM katılımcı meta verisini anonimleştirme', status: 'pending' },
    { key: 'tombstone_profile', label: 'Kullanıcı Bulunamadı yer tutucusu ve profil silme', status: 'pending' },
    { key: 'firebase_auth_delete', label: 'Firebase Authentication oturum ve kaydını silme', status: 'pending' },
  ];

  const jobRef = doc(db, 'accountDeletionJobs', jobId);
  await setDoc(jobRef, {
    id: jobId,
    targetUid: input.targetUid,
    targetUsername: input.targetUsername || DELETED_USER_HANDLE,
    targetDisplayName: input.targetDisplayName || input.targetUid,
    reason: input.reason.trim().slice(0, 500),
    requestedByUid: input.session.uid,
    requestedByLabel: actorLabel,
    status: 'in_progress',
    authDeleted: false,
    firestoreCleaned: false,
    steps,
    startedAtMs: nowMs,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await writeClientSecurityEvent({
    type: 'permanent_delete_initiated',
    severity: 'critical',
    actorUid: input.session.uid,
    actorLabel,
    targetUid: input.targetUid,
    summary: `Platform Sahibi ${input.targetDisplayName} için kalıcı hesap silme başlattı.`,
  });

  // 1. Mark deleting
  await setDoc(doc(db, 'userAccountStatuses', input.targetUid), {
    uid: input.targetUid,
    status: 'deleting',
    reason: input.reason.trim().slice(0, 500),
    updatedByUid: input.session.uid,
    updatedByLabel: actorLabel,
    updatedAtMs: nowMs,
    updatedAt: serverTimestamp(),
  });
  steps[0].status = 'completed';

  // 2. Clean user private & personal collections
  const subCollections = ['notes', 'bookmarks', 'reminders', 'joinedServers', 'notifications', 'pushTokens'];
  for (const sub of subCollections) {
    try {
      const snap = await getDocs(collection(db, 'users', input.targetUid, sub));
      if (!snap.empty) {
        const b = writeBatch(db);
        snap.docs.forEach((d) => b.delete(d.ref));
        await b.commit();
      }
    } catch {
      // Ignore individual missing subcollection
    }
  }
  await Promise.allSettled([
    deleteDoc(doc(db, 'users', input.targetUid, 'private', 'account')),
    deleteDoc(doc(db, 'users', input.targetUid, 'private', 'settings')),
  ]);
  steps[1].status = 'completed';

  // 3. Remove from servers safely (preserve other members & messages; transfer ownership if needed)
  try {
    const serversSnap = await getDocs(collection(db, 'servers'));
    for (const sDoc of serversSnap.docs) {
      const memberRef = doc(db, 'servers', sDoc.id, 'members', input.targetUid);
      const mSnap = await getDoc(memberRef).catch(() => null);
      if (!mSnap || !mSnap.exists()) continue;
      const sData = sDoc.data() as { ownerUid?: string; memberCount?: number };
      if (sData.ownerUid === input.targetUid) {
        const allMembers = await getDocs(collection(db, 'servers', sDoc.id, 'members'));
        const nextOwner = allMembers.docs.find((m) => m.id !== input.targetUid);
        if (nextOwner) {
          const b = writeBatch(db);
          b.update(sDoc.ref, {
            ownerUid: nextOwner.id,
            memberCount: Math.max(1, (sData.memberCount || allMembers.size) - 1),
            updatedAt: serverTimestamp(),
          });
          b.update(nextOwner.ref, { role: 'owner' });
          b.delete(memberRef);
          await b.commit();
          continue;
        }
      }
      const b = writeBatch(db);
      b.delete(memberRef);
      b.update(sDoc.ref, {
        memberCount: Math.max(1, (sData.memberCount || 1) - 1),
        updatedAt: serverTimestamp(),
      });
      await b.commit();
    }
  } catch {
    // Keep going even if a server had partial issue
  }
  steps[2].status = 'completed';

  // 4. Anonymize DM participantProfiles while preserving surviving peer's messages
  try {
    const dmSnap = await getDocs(
      query(collection(db, 'dmThreads'), where('participantUids', 'array-contains', input.targetUid))
    );
    for (const tDoc of dmSnap.docs) {
      const tData = tDoc.data() as { participantProfiles?: Record<string, unknown> };
      const nextProfiles = { ...(tData.participantProfiles || {}) };
      nextProfiles[input.targetUid] = {
        uid: input.targetUid,
        username: DELETED_USER_HANDLE,
        displayName: DELETED_USER_DISPLAY_NAME,
        avatarId: 'monogram',
        customAvatarUrl: '',
        status: 'offline',
      };
      await updateDoc(tDoc.ref, {
        participantProfiles: nextProfiles,
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Ignore if no DM threads
  }
  steps[3].status = 'completed';

  // 5. Write tombstone, delete profile & username reservation, mark status deleted
  const finalBatch = writeBatch(db);
  if (input.targetUsername) {
    finalBatch.delete(doc(db, 'usernames', input.targetUsername));
  }
  finalBatch.delete(doc(db, 'users', input.targetUid));
  finalBatch.set(doc(db, 'deletedUsers', input.targetUid), {
    uid: input.targetUid,
    displayName: DELETED_USER_DISPLAY_NAME,
    deletedAtMs: Date.now(),
    deletedByUid: input.session.uid,
    jobId,
    reasonCategory: 'owner_permanent_delete',
    createdAt: serverTimestamp(),
  });
  finalBatch.set(doc(db, 'userAccountStatuses', input.targetUid), {
    uid: input.targetUid,
    status: 'deleted',
    reason: input.reason.trim().slice(0, 500),
    deletedAtMs: Date.now(),
    updatedByUid: input.session.uid,
    updatedByLabel: actorLabel,
    updatedAtMs: Date.now(),
    sessionRevokedAfterMs: Date.now(),
    updatedAt: serverTimestamp(),
  });
  await finalBatch.commit();
  steps[4].status = 'completed';

  // 6. Honest reporting: Firebase Auth Admin deletion requires server IAM
  steps[5].status = 'requires_admin_iam';
  steps[5].detail =
    'Sunucuda Firebase Auth Admin IAM kimliği yapılandırılmadığı için Auth kaydı silinemedi; hesap Firestore üzerinde kalıcı olarak silindi ve oturum engellendi.';

  await updateDoc(jobRef, {
    status: 'partial_requires_admin_iam',
    authDeleted: false,
    firestoreCleaned: true,
    steps,
    completedAtMs: Date.now(),
    updatedAt: serverTimestamp(),
  });

  deletedUserCache.set(input.targetUid, {
    uid: input.targetUid,
    displayName: DELETED_USER_DISPLAY_NAME,
    deletedAtMs: Date.now(),
    deletedByUid: input.session.uid,
    jobId,
    reasonCategory: 'owner_permanent_delete',
  });

  await Promise.allSettled([
    writeClientAuditLog({
      action: 'permanent_delete_user',
      session: input.session,
      targetType: 'user',
      targetId: input.targetUid,
      targetLabel: input.targetDisplayName,
      reason: input.reason.trim(),
      metadata: { jobId, authDeleted: false, firestoreCleaned: true, mode: 'hybrid_rules_fallback' },
    }),
    writeClientSecurityEvent({
      type: 'permanent_delete_partial',
      severity: 'warning',
      actorUid: input.session.uid,
      actorLabel,
      targetUid: input.targetUid,
      summary: `${input.targetDisplayName} Firestore verileri kalıcı olarak temizlendi; Firebase Auth silimi sunucu IAM izni bekliyor.`,
    }),
  ]);

  return {
    jobId,
    status: 'partial_requires_admin_iam',
    authDeleted: false,
    firestoreCleaned: true,
    steps,
  };
}

export interface AdminServerSummary extends OrbitServer {
  openReportCount: number;
  members: ServerMemberItem[];
  isOfficial?: boolean;
}

export async function fetchAdminServers(): Promise<AdminServerSummary[]> {
  const api = await callAdminApi<{ items: AdminServerSummary[] }>('/api/admin/servers');
  if (api.ok && api.data) {
    return api.data.items || [];
  }
  if (!api.fallbackToClientRules) {
    throw new Error(api.message || 'Sunucular alınamadı.');
  }

  const [serversSnap, reportsSnap] = await Promise.all([
    getDocs(collection(db, 'servers')),
    getDocs(query(collection(db, 'safetyReports'), where('targetType', '==', 'server'))).catch(() => null),
  ]);
  const reportCounts = new Map<string, number>();
  reportsSnap?.forEach((d) => {
    const r = d.data() as SafetyReportItem;
    if (['new', 'submitted', 'reviewing'].includes(r.status)) {
      reportCounts.set(r.targetId, (reportCounts.get(r.targetId) || 0) + 1);
    }
  });

  return Promise.all(
    serversSnap.docs.map(async (sDoc) => {
      const mSnap = await getDocs(query(collection(db, 'servers', sDoc.id, 'members'), limit(200))).catch(() => null);
      const s = sDoc.data() as OrbitServer;
      return {
        ...s,
        isOfficial: s.id === 'orbit-resmi' || sDoc.id === 'orbit-resmi',
        openReportCount: reportCounts.get(sDoc.id) || 0,
        members: mSnap ? mSnap.docs.map((m) => m.data() as ServerMemberItem) : [],
      };
    })
  );
}

export async function kickUserFromServer(input: {
  session: AdminSessionState;
  serverId: string;
  serverName: string;
  targetUid: string;
  targetUsername?: string;
  targetDisplayName?: string;
  reason: string;
}): Promise<void> {
  const api = await callAdminApi<{ ok: boolean }>(`/api/admin/servers/${encodeURIComponent(input.serverId)}/kick`, {
    method: 'POST',
    body: { targetUid: input.targetUid, reason: input.reason },
  });
  if (api.ok) return;
  if (!api.fallbackToClientRules) {
    throw new Error(api.message || 'Üye sunucudan çıkarılamadı.');
  }

  const [serverSnap, memberSnap] = await Promise.all([
    getDoc(doc(db, 'servers', input.serverId)),
    getDoc(doc(db, 'servers', input.serverId, 'members', input.targetUid)),
  ]);
  if (!serverSnap.exists() || !memberSnap.exists()) {
    throw new Error('Sunucu veya üye kaydı bulunamadı.');
  }
  const serverData = serverSnap.data() as OrbitServer;
  if (serverData.ownerUid === input.targetUid) {
    throw new Error('Sunucu sahibi çıkarılmadan önce sahiplik başka bir üyeye devredilmelidir.');
  }

  const nowMs = Date.now();
  const actorLabel = (input.session.email || input.session.uid).slice(0, 64);
  const sanctionId = makeClientId('kick');

  const batch = writeBatch(db);
  batch.delete(doc(db, 'servers', input.serverId, 'members', input.targetUid));
  batch.delete(doc(db, 'users', input.targetUid, 'joinedServers', input.serverId));
  batch.update(doc(db, 'servers', input.serverId), {
    memberCount: Math.max(1, (serverData.memberCount || 1) - 1),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'userSanctions', sanctionId), {
    id: sanctionId,
    targetUid: input.targetUid,
    targetUsername: (input.targetUsername || '').slice(0, 32),
    targetDisplayName: (input.targetDisplayName || input.targetUid).slice(0, 64),
    type: 'server_kick',
    status: 'active',
    reason: input.reason.trim().slice(0, 500),
    serverId: input.serverId,
    serverName: input.serverName.slice(0, 64),
    startsAtMs: nowMs,
    issuedByUid: input.session.uid,
    issuedByLabel: actorLabel,
    issuedByRole: input.session.role === 'owner' ? 'owner' : 'moderator',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await batch.commit();

  await writeClientAuditLog({
    action: 'server_kick',
    session: input.session,
    targetType: 'server',
    targetId: input.serverId,
    targetLabel: input.serverName,
    reason: input.reason.trim(),
    metadata: { kickedUid: input.targetUid, sanctionId },
  });
}

export async function transferServerOwnership(input: {
  session: AdminSessionState;
  serverId: string;
  serverName: string;
  oldOwnerUid: string;
  newOwnerUid: string;
  reason: string;
}): Promise<void> {
  const api = await callAdminApi<{ ok: boolean }>(
    `/api/admin/servers/${encodeURIComponent(input.serverId)}/transfer-owner`,
    {
      method: 'POST',
      body: { newOwnerUid: input.newOwnerUid, reason: input.reason },
    }
  );
  if (api.ok) return;
  if (!api.fallbackToClientRules) {
    throw new Error(api.message || 'Sunucu sahipliği devredilemedi.');
  }

  const batch = writeBatch(db);
  batch.update(doc(db, 'servers', input.serverId), {
    ownerUid: input.newOwnerUid,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'servers', input.serverId, 'members', input.newOwnerUid), {
    role: 'owner',
  });
  if (input.oldOwnerUid && input.oldOwnerUid !== input.newOwnerUid) {
    batch.update(doc(db, 'servers', input.serverId, 'members', input.oldOwnerUid), {
      role: 'admin',
    });
  }
  await batch.commit();

  await writeClientAuditLog({
    action: 'transfer_server_owner',
    session: input.session,
    targetType: 'server',
    targetId: input.serverId,
    targetLabel: input.serverName,
    reason: input.reason,
    metadata: { oldOwnerUid: input.oldOwnerUid, newOwnerUid: input.newOwnerUid },
  });
}

export async function fetchAdminReportsAndAppeals(): Promise<{
  reports: SafetyReportItem[];
  appeals: SanctionAppealRecord[];
}> {
  const api = await callAdminApi<{ reports: SafetyReportItem[]; appeals: SanctionAppealRecord[] }>(
    '/api/admin/reports'
  );
  if (api.ok && api.data) {
    return {
      reports: api.data.reports || [],
      appeals: api.data.appeals || [],
    };
  }
  if (!api.fallbackToClientRules) {
    throw new Error(api.message || 'Şikâyet ve itiraz kayıtları alınamadı.');
  }

  const [reportsSnap, appealsSnap] = await Promise.all([
    getDocs(collection(db, 'safetyReports')),
    getDocs(collection(db, 'sanctionAppeals')).catch(() => null),
  ]);

  const reports = reportsSnap.docs
    .map((d) => d.data() as SafetyReportItem)
    .sort((a, b) => (toMillis(b.createdAt) || 0) - (toMillis(a.createdAt) || 0));

  const appeals = appealsSnap
    ? appealsSnap.docs
        .map((d) => d.data() as SanctionAppealRecord)
        .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0))
    : [];

  return { reports, appeals };
}

export async function updateSafetyReportStatus(input: {
  session: AdminSessionState;
  reportId: string;
  status: Exclude<SafetyReportStatus, 'submitted'>;
  moderatorNote: string;
  resolutionAction?: string;
}): Promise<void> {
  const api = await callAdminApi<{ ok: boolean }>(`/api/admin/reports/${encodeURIComponent(input.reportId)}`, {
    method: 'PATCH',
    body: {
      status: input.status,
      moderatorNote: input.moderatorNote,
      resolutionAction: input.resolutionAction || '',
    },
  });
  if (api.ok) return;
  if (!api.fallbackToClientRules) {
    throw new Error(api.message || 'Şikâyet güncellenemedi.');
  }

  const actorLabel = (input.session.email || input.session.uid).slice(0, 64);
  await updateDoc(doc(db, 'safetyReports', input.reportId), {
    status: input.status,
    moderatorNote: input.moderatorNote.trim().slice(0, 600),
    reviewedByUid: input.session.uid,
    reviewedByLabel: actorLabel,
    resolutionAction: (input.resolutionAction || '').slice(0, 64),
    reviewedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await writeClientAuditLog({
    action: 'resolve_report',
    session: input.session,
    targetType: 'report',
    targetId: input.reportId,
    reason: input.moderatorNote.trim() || input.status,
    metadata: { status: input.status, resolutionAction: input.resolutionAction || '' },
  });
}

export async function updateSanctionAppealStatus(input: {
  session: AdminSessionState;
  appealId: string;
  status: Exclude<SanctionAppealStatus, 'pending'>;
  moderatorNote: string;
}): Promise<void> {
  const api = await callAdminApi<{ ok: boolean }>(`/api/admin/appeals/${encodeURIComponent(input.appealId)}`, {
    method: 'PATCH',
    body: {
      status: input.status,
      moderatorNote: input.moderatorNote,
    },
  });
  if (api.ok) return;
  if (!api.fallbackToClientRules) {
    throw new Error(api.message || 'İtiraz güncellenemedi.');
  }

  const actorLabel = (input.session.email || input.session.uid).slice(0, 64);
  await updateDoc(doc(db, 'sanctionAppeals', input.appealId), {
    status: input.status,
    moderatorNote: input.moderatorNote.trim().slice(0, 500),
    resolvedByUid: input.session.uid,
    resolvedByLabel: actorLabel,
    updatedAtMs: Date.now(),
    updatedAt: serverTimestamp(),
  });

  await writeClientAuditLog({
    action: 'resolve_appeal',
    session: input.session,
    targetType: 'appeal',
    targetId: input.appealId,
    reason: input.moderatorNote.trim() || input.status,
    metadata: { status: input.status },
  });
}

export async function fetchPlatformModerators(): Promise<PlatformModeratorRecord[]> {
  const api = await callAdminApi<{ items: PlatformModeratorRecord[] }>('/api/admin/moderators');
  if (api.ok && api.data) {
    return (api.data.items || []).map((m) => ({
      ...m,
      permissions: sanitizeModeratorPermissions(m.permissions),
    }));
  }
  if (!api.fallbackToClientRules) {
    throw new Error(api.message || 'Moderatör listesi alınamadı.');
  }

  const snap = await getDocs(collection(db, 'platformModerators'));
  return snap.docs.map((d) => {
    const raw = d.data() as PlatformModeratorRecord;
    return {
      ...raw,
      permissions: sanitizeModeratorPermissions(raw.permissions),
    };
  });
}

export async function lookupUserForModeratorAssignment(queryInput: string): Promise<UserPublicProfile | null> {
  const clean = queryInput.trim();
  if (!clean) return null;
  const directSnap = await getDoc(doc(db, 'users', clean)).catch(() => null);
  if (directSnap && directSnap.exists()) {
    return directSnap.data() as UserPublicProfile;
  }
  const normalized = clean.toLowerCase().replace(/^@/, '');
  const unameSnap = await getDoc(doc(db, 'usernames', normalized)).catch(() => null);
  if (unameSnap && unameSnap.exists()) {
    const uid = (unameSnap.data() as { uid?: string }).uid;
    if (uid) {
      const userSnap = await getDoc(doc(db, 'users', uid)).catch(() => null);
      if (userSnap && userSnap.exists()) {
        return userSnap.data() as UserPublicProfile;
      }
    }
  }
  return null;
}

export async function upsertPlatformModerator(input: {
  session: AdminSessionState;
  targetUser: UserPublicProfile;
  email: string;
  active: boolean;
  permissions: PlatformModeratorPermissions;
  note?: string;
}): Promise<void> {
  if (input.session.role !== 'owner') {
    throw new Error('Moderatör yönetimi yalnızca Platform Sahibine açıktır.');
  }
  if (input.targetUser.uid === input.session.uid) {
    throw new Error('Platform Sahibi kendi hesabına moderatör kaydı oluşturamaz.');
  }

  const api = await callAdminApi<{ ok: boolean }>(`/api/admin/moderators/${encodeURIComponent(input.targetUser.uid)}`, {
    method: 'PUT',
    body: {
      email: input.email,
      active: input.active,
      permissions: input.permissions,
      note: input.note || '',
    },
  });
  if (api.ok) return;
  if (!api.fallbackToClientRules) {
    throw new Error(api.message || 'Moderatör yetkisi kaydedilemedi.');
  }

  const ref = doc(db, 'platformModerators', input.targetUser.uid);
  const existing = await getDoc(ref);
  const nowMs = Date.now();
  const actorLabel = (input.session.email || input.session.uid).slice(0, 64);

  await setDoc(ref, {
    uid: input.targetUser.uid,
    email: input.email.trim().slice(0, 120),
    username: input.targetUser.username.slice(0, 32),
    displayName: input.targetUser.displayName.slice(0, 64),
    avatarId: input.targetUser.avatarId || 'eclipse',
    active: input.active,
    permissions: sanitizeModeratorPermissions(input.permissions),
    note: (input.note || '').trim().slice(0, 300),
    assignedByUid: input.session.uid,
    assignedByLabel: actorLabel,
    createdAtMs: existing.exists() ? Number((existing.data() as { createdAtMs?: number }).createdAtMs || nowMs) : nowMs,
    updatedAtMs: nowMs,
    createdAt: existing.exists() ? ((existing.data() as { createdAt?: Timestamp }).createdAt || serverTimestamp()) : serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await Promise.allSettled([
    writeClientAuditLog({
      action: existing.exists() ? 'update_moderator_permissions' : 'assign_moderator',
      session: input.session,
      targetType: 'moderator',
      targetId: input.targetUser.uid,
      targetLabel: input.targetUser.displayName,
      reason: input.note || 'Moderatör yetkisi güncellendi',
      metadata: { active: input.active },
    }),
    writeClientSecurityEvent({
      type: 'moderator_changed',
      severity: 'info',
      actorUid: input.session.uid,
      actorLabel,
      targetUid: input.targetUser.uid,
      summary: `${input.targetUser.displayName} moderatör yetkileri güncellendi (aktif: ${input.active ? 'evet' : 'hayır'}).`,
    }),
  ]);
}

export async function removePlatformModerator(session: AdminSessionState, modUid: string, label: string): Promise<void> {
  if (session.role !== 'owner') {
    throw new Error('Moderatör yetkisi yalnızca Platform Sahibi tarafından kaldırılabilir.');
  }
  const api = await callAdminApi<{ ok: boolean }>(`/api/admin/moderators/${encodeURIComponent(modUid)}`, {
    method: 'DELETE',
  });
  if (api.ok) return;
  if (!api.fallbackToClientRules) {
    throw new Error(api.message || 'Moderatör kaldırılamadı.');
  }

  await deleteDoc(doc(db, 'platformModerators', modUid));
  const actorLabel = (session.email || session.uid).slice(0, 64);
  await Promise.allSettled([
    writeClientAuditLog({
      action: 'revoke_moderator',
      session,
      targetType: 'moderator',
      targetId: modUid,
      targetLabel: label,
      reason: 'Moderatör yetkisi Platform Sahibi tarafından kaldırıldı.',
    }),
    writeClientSecurityEvent({
      type: 'moderator_changed',
      severity: 'warning',
      actorUid: session.uid,
      actorLabel,
      targetUid: modUid,
      summary: `${label} (${modUid}) moderatör yetkisi kaldırıldı.`,
    }),
  ]);
}

export async function fetchAdminAuditLogs(): Promise<AdminAuditLogRecord[]> {
  const api = await callAdminApi<{ items: AdminAuditLogRecord[] }>('/api/admin/audit-logs');
  if (api.ok && api.data) {
    return api.data.items || [];
  }
  if (!api.fallbackToClientRules) {
    throw new Error(api.message || 'Denetim kayıtları alınamadı.');
  }

  const snap = await getDocs(query(collection(db, 'adminAuditLogs'), orderBy('createdAtMs', 'desc'), limit(250)));
  return snap.docs.map((d) => d.data() as AdminAuditLogRecord);
}

export async function savePlatformSystemSettings(
  session: AdminSessionState,
  draft: Omit<PlatformSystemSettings, 'id' | 'updatedAtMs' | 'updatedByUid' | 'updatedByLabel' | 'updatedAt'>
): Promise<PlatformSystemSettings> {
  const api = await callAdminApi<{ settings: PlatformSystemSettings }>('/api/admin/settings', {
    method: 'PUT',
    body: draft,
  });
  if (api.ok && api.data?.settings) {
    return api.data.settings;
  }
  if (!api.fallbackToClientRules) {
    throw new Error(api.message || 'Sistem ayarları kaydedilemedi.');
  }

  const nowMs = Date.now();
  const actorLabel = (session.email || session.uid).slice(0, 64);
  const payload = {
    id: 'global' as const,
    maintenanceMode: Boolean(draft.maintenanceMode),
    maintenanceMessage: draft.maintenanceMessage.trim().slice(0, 400),
    scheduledMaintenanceNotice: draft.scheduledMaintenanceNotice.trim().slice(0, 400),
    registrationsPaused: Boolean(draft.registrationsPaused),
    registrationsPausedMessage: draft.registrationsPausedMessage.trim().slice(0, 400),
    globalAnnouncementEnabled: Boolean(draft.globalAnnouncementEnabled),
    globalAnnouncementText: draft.globalAnnouncementText.trim().slice(0, 300),
    globalAnnouncementTone: draft.globalAnnouncementTone,
    requireFreshReauthForDelete: Boolean(draft.requireFreshReauthForDelete),
    allowAppealsOnSanctions: Boolean(draft.allowAppealsOnSanctions),
    autoExpireSuspensions: Boolean(draft.autoExpireSuspensions),
    updatedAtMs: nowMs,
    updatedByUid: session.uid,
    updatedByLabel: actorLabel,
    updatedAt: serverTimestamp(),
  };

  await setDoc(doc(db, 'platformSettings', 'global'), payload);
  await Promise.allSettled([
    writeClientAuditLog({
      action: 'update_system_settings',
      session,
      targetType: 'settings',
      targetId: 'global',
      reason: `Bakım=${payload.maintenanceMode}, KayıtDuraklat=${payload.registrationsPaused}, Duyuru=${payload.globalAnnouncementEnabled}`,
    }),
    writeClientSecurityEvent({
      type: 'settings_maintenance_toggled',
      severity: payload.maintenanceMode ? 'warning' : 'info',
      actorUid: session.uid,
      actorLabel,
      summary: `Sistem ayarları güncellendi (Bakım modu: ${payload.maintenanceMode ? 'Açık' : 'Kapalı'}).`,
    }),
  ]);

  return { ...payload, updatedAt: null };
}

export async function fetchSecurityEventsAndDeletionJobs(isOwner: boolean): Promise<{
  events: SecurityEventRecord[];
  deletionJobs: AccountDeletionJob[];
}> {
  const api = await callAdminApi<{ events: SecurityEventRecord[]; deletionJobs: AccountDeletionJob[] }>(
    '/api/admin/security-events'
  );
  if (api.ok && api.data) {
    return {
      events: api.data.events || [],
      deletionJobs: api.data.deletionJobs || [],
    };
  }
  if (!api.fallbackToClientRules) {
    throw new Error(api.message || 'Güvenlik olayları alınamadı.');
  }

  const [eventsSnap, jobsSnap] = await Promise.all([
    getDocs(query(collection(db, 'securityEvents'), orderBy('createdAtMs', 'desc'), limit(150))),
    isOwner
      ? getDocs(query(collection(db, 'accountDeletionJobs'), orderBy('startedAtMs', 'desc'), limit(50))).catch(() => null)
      : Promise.resolve(null),
  ]);

  return {
    events: eventsSnap.docs.map((d) => d.data() as SecurityEventRecord),
    deletionJobs: jobsSnap ? jobsSnap.docs.map((d) => d.data() as AccountDeletionJob) : [],
  };
}

export async function exportSafeAdminData(session: AdminSessionState): Promise<Record<string, unknown>> {
  const api = await callAdminApi<Record<string, unknown>>('/api/admin/export');
  if (api.ok && api.data) {
    return api.data;
  }
  if (!api.fallbackToClientRules) {
    throw new Error(api.message || 'Dışa aktarma başarısız.');
  }

  const [usersSnap, serversSnap, reportsSnap, sanctionsSnap, auditSnap] = await Promise.all([
    getDocs(collection(db, 'users')),
    getDocs(collection(db, 'servers')).catch(() => null),
    getDocs(collection(db, 'safetyReports')).catch(() => null),
    getDocs(collection(db, 'userSanctions')).catch(() => null),
    getDocs(query(collection(db, 'adminAuditLogs'), orderBy('createdAtMs', 'desc'), limit(150))).catch(() => null),
  ]);

  await writeClientAuditLog({
    action: 'export_admin_data',
    session,
    targetType: 'security',
    targetId: 'admin_export',
    reason: 'Güvenli yönetim verisi JSON dışa aktarıldı',
  }).catch(() => undefined);

  return {
    exportedAt: new Date().toISOString(),
    exportedBy: session.email || session.uid,
    counts: {
      users: usersSnap.size,
      servers: serversSnap?.size || 0,
      reports: reportsSnap?.size || 0,
      sanctions: sanctionsSnap?.size || 0,
    },
    users: usersSnap.docs.map((d) => stripSensitiveFieldsForAdmin(d.data() as Record<string, unknown>)),
    servers: serversSnap?.docs.map((d) => d.data()) || [],
    reports: reportsSnap?.docs.map((d) => d.data()) || [],
    sanctions: sanctionsSnap?.docs.map((d) => d.data()) || [],
    recentAuditLogs: auditSnap?.docs.map((d) => d.data()) || [],
  };
}

// ============================================================================
// Deleted User Tombstone Cache & Live Resolution Hook
// ============================================================================

const deletedUserCache = new Map<string, DeletedUserRecord | null>();
const inflightDeletedChecks = new Map<string, Promise<DeletedUserRecord | null>>();

export function markUidDeletedInCache(uid: string): void {
  deletedUserCache.set(uid, {
    uid,
    displayName: DELETED_USER_DISPLAY_NAME,
    deletedAtMs: Date.now(),
    deletedByUid: 'system',
  });
}

export async function checkUidDeleted(uid: string): Promise<DeletedUserRecord | null> {
  if (!uid) return null;
  if (deletedUserCache.has(uid)) {
    return deletedUserCache.get(uid) ?? null;
  }
  const existing = inflightDeletedChecks.get(uid);
  if (existing) return existing;

  const promise = getDoc(doc(db, 'deletedUsers', uid))
    .then((snap) => {
      const rec = snap.exists() ? (snap.data() as DeletedUserRecord) : null;
      deletedUserCache.set(uid, rec);
      return rec;
    })
    .catch(() => null)
    .finally(() => {
      inflightDeletedChecks.delete(uid);
    });

  inflightDeletedChecks.set(uid, promise);
  return promise;
}

export function useDeletedUserFlag(uid: string | null | undefined, fallbackName?: string | null): boolean {
  const cleanUid = (uid || '').trim();
  const initial =
    fallbackName === DELETED_USER_DISPLAY_NAME ||
    (cleanUid ? Boolean(deletedUserCache.get(cleanUid)) : false);

  const [isDeleted, setIsDeleted] = useState<boolean>(initial);

  useEffect(() => {
    if (!cleanUid) {
      setIsDeleted(fallbackName === DELETED_USER_DISPLAY_NAME);
      return;
    }
    if (fallbackName === DELETED_USER_DISPLAY_NAME) {
      setIsDeleted(true);
      return;
    }
    let cancelled = false;
    void checkUidDeleted(cleanUid).then((rec) => {
      if (!cancelled) {
        setIsDeleted(Boolean(rec));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [cleanUid, fallbackName]);

  return isDeleted;
}

export function resolveAuthorMetadata(input: {
  uid?: string | null;
  displayName?: string | null;
  username?: string | null;
  avatarId?: OrbitAvatarId | null;
  customAvatarUrl?: string | null;
  isDeleted?: boolean;
}) {
  return resolveProfileDisplayOrDeleted(input);
}
