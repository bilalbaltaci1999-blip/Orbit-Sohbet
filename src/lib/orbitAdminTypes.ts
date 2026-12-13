import type { Timestamp } from 'firebase/firestore';
import type { OrbitAvatarId } from './orbitTypes';

export const PRIMARY_PLATFORM_OWNER_EMAIL = 'orbitdestek@gmail.com';
export const DELETED_USER_DISPLAY_NAME = 'Kullanıcı Bulunamadı';
export const DELETED_USER_HANDLE = 'deleted_user';

export type PlatformAdminSectionId =
  | 'overview'
  | 'users'
  | 'moderation'
  | 'servers'
  | 'moderators'
  | 'audit'
  | 'settings'
  | 'security';

export type PlatformModeratorPermissionKey =
  | 'viewOverview'
  | 'viewUsers'
  | 'warnUsers'
  | 'suspendUsers'
  | 'banUsers'
  | 'revokeSanctions'
  | 'viewReports'
  | 'resolveReports'
  | 'viewServers'
  | 'kickMembers'
  | 'viewAuditLogs'
  | 'manageSystemSettings'
  | 'viewSecurityEvents'
  | 'exportAdminData';

export type PlatformModeratorPermissions = Record<PlatformModeratorPermissionKey, boolean>;

export const PLATFORM_MODERATOR_PERMISSION_META: ReadonlyArray<{
  key: PlatformModeratorPermissionKey;
  label: string;
  description: string;
  group: 'users' | 'moderation' | 'servers' | 'platform';
  risk: 'low' | 'medium' | 'high';
}> = [
  {
    key: 'viewOverview',
    label: 'Genel Bakışı Görüntüleme',
    description: 'Platform istatistiklerini ve son özet akışlarını görebilir.',
    group: 'platform',
    risk: 'low',
  },
  {
    key: 'viewUsers',
    label: 'Kullanıcıları Görüntüleme',
    description: 'Kullanıcı listesini, durumlarını ve yaptırım geçmişini inceleyebilir.',
    group: 'users',
    risk: 'low',
  },
  {
    key: 'warnUsers',
    label: 'Kullanıcıya Uyarı Verme',
    description: 'Kullanıcılara resmi uyarı ve bildirim gönderebilir.',
    group: 'users',
    risk: 'low',
  },
  {
    key: 'suspendUsers',
    label: 'Geçici Askıya Alma',
    description: 'Kullanıcı hesaplarını süreli olarak askıya alabilir.',
    group: 'users',
    risk: 'medium',
  },
  {
    key: 'banUsers',
    label: 'Platform Yasaklama & Kaldırma',
    description: 'Geçici veya kalıcı platform yasağı uygulayabilir ve yasağı kaldırabilir.',
    group: 'users',
    risk: 'high',
  },
  {
    key: 'revokeSanctions',
    label: 'Yaptırımları Geri Alma',
    description: 'Aktif uyarı veya askıya alma yaptırımlarını geri alabilir.',
    group: 'users',
    risk: 'medium',
  },
  {
    key: 'viewReports',
    label: 'Şikâyet ve İtirazları Görüntüleme',
    description: 'Kullanıcı şikâyetlerini ve yaptırım itiraz kuyruğunu inceleyebilir.',
    group: 'moderation',
    risk: 'low',
  },
  {
    key: 'resolveReports',
    label: 'Şikâyet ve İtirazları Sonuçlandırma',
    description: 'Şikâyet durumlarını güncelleyebilir, moderatör notu ekleyebilir ve itirazları karara bağlayabilir.',
    group: 'moderation',
    risk: 'medium',
  },
  {
    key: 'viewServers',
    label: 'Sunucuları Görüntüleme',
    description: 'Platformdaki sunucuları ve üye listelerini inceleyebilir.',
    group: 'servers',
    risk: 'low',
  },
  {
    key: 'kickMembers',
    label: 'Sunucudan Üye Çıkarma & Sahip Devri',
    description: 'Kullanıcı hesabını silmeden seçili sunucudan üyeyi çıkarabilir.',
    group: 'servers',
    risk: 'high',
  },
  {
    key: 'viewAuditLogs',
    label: 'Denetim Kayıtlarını Görüntüleme',
    description: 'Yönetim ve moderasyon denetim kayıtlarını inceleyebilir.',
    group: 'platform',
    risk: 'low',
  },
  {
    key: 'manageSystemSettings',
    label: 'Sistem Ayarlarını Yönetme',
    description: 'Bakım modu, kayıt duraklatma ve platform duyurularını değiştirebilir.',
    group: 'platform',
    risk: 'high',
  },
  {
    key: 'viewSecurityEvents',
    label: 'Güvenlik Olaylarını İzleme',
    description: 'Yetkisiz erişim denemeleri ve sistem güvenlik olaylarını inceleyebilir.',
    group: 'platform',
    risk: 'medium',
  },
  {
    key: 'exportAdminData',
    label: 'Güvenli Veri Dışa Aktarma',
    description: 'Gizli sırlar hariç yönetim özetlerini JSON olarak dışa aktarabilir.',
    group: 'platform',
    risk: 'medium',
  },
];

export type AccountLifecycleStatus = 'active' | 'suspended' | 'banned' | 'deleting' | 'deleted';

export type SanctionType = 'warning' | 'temp_suspend' | 'temp_ban' | 'perm_ban' | 'server_kick';

export type SuspensionDurationPreset = '1h' | '24h' | '7d' | '30d' | 'custom';

export interface PlatformModeratorRecord {
  uid: string;
  email: string;
  username: string;
  displayName: string;
  avatarId?: OrbitAvatarId;
  active: boolean;
  permissions: PlatformModeratorPermissions;
  note?: string;
  assignedByUid: string;
  assignedByLabel: string;
  createdAtMs: number;
  updatedAtMs: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface UserAccountStatusRecord {
  uid: string;
  status: AccountLifecycleStatus;
  activeSanctionId?: string | null;
  activeSanctionType?: SanctionType | null;
  reason?: string;
  expiresAtMs?: number | null;
  updatedByUid: string;
  updatedByLabel: string;
  updatedAtMs: number;
  deletedAtMs?: number | null;
  sessionRevokedAfterMs?: number | null;
  updatedAt?: Timestamp | null;
}

export interface UserSanctionRecord {
  id: string;
  targetUid: string;
  targetUsername?: string;
  targetDisplayName?: string;
  type: SanctionType;
  status: 'active' | 'expired' | 'revoked';
  reason: string;
  serverId?: string;
  serverName?: string;
  durationPreset?: string;
  startsAtMs: number;
  expiresAtMs?: number | null;
  issuedByUid: string;
  issuedByLabel: string;
  issuedByRole: 'owner' | 'moderator';
  revokedAtMs?: number | null;
  revokedByUid?: string | null;
  revokedByLabel?: string | null;
  revokeReason?: string | null;
  notificationSent?: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type SanctionAppealStatus = 'pending' | 'reviewing' | 'approved' | 'rejected';

export interface SanctionAppealRecord {
  id: string;
  uid: string;
  username: string;
  displayName: string;
  sanctionId?: string;
  accountStatus: 'suspended' | 'banned';
  message: string;
  status: SanctionAppealStatus;
  moderatorNote?: string;
  resolvedByUid?: string;
  resolvedByLabel?: string;
  createdAtMs: number;
  updatedAtMs: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type AdminAuditActionType =
  | 'warn_user'
  | 'suspend_user'
  | 'ban_user'
  | 'unban_user'
  | 'revoke_sanction'
  | 'server_kick'
  | 'transfer_server_owner'
  | 'resolve_report'
  | 'resolve_appeal'
  | 'assign_moderator'
  | 'update_moderator_permissions'
  | 'revoke_moderator'
  | 'update_system_settings'
  | 'permanent_delete_user'
  | 'export_admin_data'
  | 'unauthorized_access_attempt';

export interface AdminAuditLogRecord {
  id: string;
  action: AdminAuditActionType;
  actorUid: string;
  actorLabel: string;
  actorRole: 'owner' | 'moderator' | 'system' | 'unauthorized';
  targetType: 'user' | 'server' | 'report' | 'appeal' | 'moderator' | 'settings' | 'security';
  targetId: string;
  targetLabel?: string;
  reason?: string;
  metadata?: Record<string, string | number | boolean | null>;
  createdAtMs: number;
  createdAt?: Timestamp | null;
}

export type SecurityEventSeverity = 'info' | 'warning' | 'critical';

export interface SecurityEventRecord {
  id: string;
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
  severity: SecurityEventSeverity;
  actorUid: string;
  actorLabel?: string;
  targetUid?: string;
  summary: string;
  source: 'server' | 'client_guard';
  createdAtMs: number;
  createdAt?: Timestamp | null;
}

export interface PlatformSystemSettings {
  id: 'global';
  maintenanceMode: boolean;
  maintenanceMessage: string;
  scheduledMaintenanceNotice: string;
  registrationsPaused: boolean;
  registrationsPausedMessage: string;
  globalAnnouncementEnabled: boolean;
  globalAnnouncementText: string;
  globalAnnouncementTone: 'info' | 'warning' | 'danger';
  requireFreshReauthForDelete: boolean;
  allowAppealsOnSanctions: boolean;
  autoExpireSuspensions: boolean;
  updatedAtMs: number;
  updatedByUid: string;
  updatedByLabel: string;
  updatedAt?: Timestamp | null;
}

export interface AccountDeletionStepStatus {
  key: string;
  label: string;
  status: 'pending' | 'completed' | 'skipped' | 'requires_admin_iam' | 'failed';
  detail?: string;
}

export interface AccountDeletionJob {
  id: string;
  targetUid: string;
  targetUsername: string;
  targetDisplayName: string;
  reason: string;
  requestedByUid: string;
  requestedByLabel: string;
  status: 'in_progress' | 'completed' | 'partial_requires_admin_iam' | 'failed';
  authDeleted: boolean;
  firestoreCleaned: boolean;
  steps: AccountDeletionStepStatus[];
  errorMessage?: string | null;
  startedAtMs: number;
  completedAtMs?: number | null;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface DeletedUserRecord {
  uid: string;
  displayName: string;
  deletedAtMs: number;
  deletedByUid: string;
  jobId?: string;
  reasonCategory?: 'owner_permanent_delete' | 'self_delete';
  createdAt?: Timestamp | null;
}

export interface AdminSdkCapabilityReport {
  idTokenVerification: boolean;
  adminFirestoreAvailable: boolean;
  adminAuthDeletionAvailable: boolean;
  mode: 'full_admin_sdk' | 'hybrid_rules_fallback';
  reason?: string;
}

export interface AdminSessionState {
  checked: boolean;
  authorized: boolean;
  role: 'owner' | 'moderator' | 'none';
  uid: string;
  email: string;
  emailVerified: boolean;
  permissions: PlatformModeratorPermissions;
  moderatorRecord: PlatformModeratorRecord | null;
  capabilities: AdminSdkCapabilityReport;
  error?: string | null;
}

export interface AdminUserSummary {
  uid: string;
  username: string;
  displayName: string;
  avatarId: OrbitAvatarId;
  customAvatarUrl?: string;
  presenceStatus: string;
  betaCohort?: string;
  createdAtMs: number | null;
  updatedAtMs: number | null;
  lifecycleStatus: AccountLifecycleStatus;
  activeSanction: UserAccountStatusRecord | null;
  sanctionCount: number;
  openReportCount: number;
  isPlatformOwner: boolean;
  isModerator: boolean;
  emailMasked?: string;
}

export interface AdminOverviewStats {
  totalUsers: number;
  activeUsers: number;
  newRegistrations7d: number;
  suspendedUsers: number;
  bannedUsers: number;
  deletingOrDeletedUsers: number;
  openReports: number;
  pendingAppeals: number;
  totalServers: number;
  activeModerators: number;
  computedAtMs: number;
  source: 'server_admin_sdk' | 'firestore_rules_client';
}

export const DEFAULT_PLATFORM_SYSTEM_SETTINGS: PlatformSystemSettings = {
  id: 'global',
  maintenanceMode: false,
  maintenanceMessage:
    'Orbit şu anda planlı sistem güncellemesi ve güvenlik bakımından geçiyor. Kısa süre içinde yeniden yayında olacağız.',
  scheduledMaintenanceNotice: '',
  registrationsPaused: false,
  registrationsPausedMessage:
    'Yeni hesap kayıtları sistem yöneticisi tarafından geçici olarak duraklatılmıştır.',
  globalAnnouncementEnabled: false,
  globalAnnouncementText: '',
  globalAnnouncementTone: 'info',
  requireFreshReauthForDelete: true,
  allowAppealsOnSanctions: true,
  autoExpireSuspensions: true,
  updatedAtMs: 0,
  updatedByUid: '',
  updatedByLabel: '',
};

export function createEmptyModeratorPermissions(): PlatformModeratorPermissions {
  return {
    viewOverview: false,
    viewUsers: false,
    warnUsers: false,
    suspendUsers: false,
    banUsers: false,
    revokeSanctions: false,
    viewReports: false,
    resolveReports: false,
    viewServers: false,
    kickMembers: false,
    viewAuditLogs: false,
    manageSystemSettings: false,
    viewSecurityEvents: false,
    exportAdminData: false,
  };
}

export function createFullOwnerPermissions(): PlatformModeratorPermissions {
  return {
    viewOverview: true,
    viewUsers: true,
    warnUsers: true,
    suspendUsers: true,
    banUsers: true,
    revokeSanctions: true,
    viewReports: true,
    resolveReports: true,
    viewServers: true,
    kickMembers: true,
    viewAuditLogs: true,
    manageSystemSettings: true,
    viewSecurityEvents: true,
    exportAdminData: true,
  };
}

export function sanitizeModeratorPermissions(
  raw: Partial<Record<string, unknown>> | null | undefined
): PlatformModeratorPermissions {
  const base = createEmptyModeratorPermissions();
  if (!raw || typeof raw !== 'object') return base;
  for (const key of Object.keys(base) as PlatformModeratorPermissionKey[]) {
    base[key] = raw[key] === true;
  }
  return base;
}

export function normalizeOwnerEmail(email: string | null | undefined): string {
  return (email || '').trim().toLowerCase();
}

export function isVerifiedPrimaryOwnerIdentity(input: {
  email?: string | null;
  emailVerified?: boolean;
  uid?: string | null;
  configuredEmails?: string[];
  configuredUids?: string[];
}): boolean {
  if (!input.emailVerified) return false;
  const email = normalizeOwnerEmail(input.email);
  const uid = (input.uid || '').trim();
  const allowedEmails = new Set(
    [PRIMARY_PLATFORM_OWNER_EMAIL, ...(input.configuredEmails || [])]
      .map(normalizeOwnerEmail)
      .filter(Boolean)
  );
  const allowedUids = new Set((input.configuredUids || []).map((v) => v.trim()).filter(Boolean));
  if (uid && allowedUids.has(uid)) return true;
  if (email && allowedEmails.has(email)) return true;
  return false;
}

export function hasAdminPermission(
  session: Pick<AdminSessionState, 'authorized' | 'role' | 'permissions'> | null | undefined,
  permission: PlatformModeratorPermissionKey
): boolean {
  if (!session || !session.authorized) return false;
  if (session.role === 'owner') return true;
  return session.permissions?.[permission] === true;
}

export function getAccessibleAdminSections(
  session: Pick<AdminSessionState, 'authorized' | 'role' | 'permissions'> | null | undefined
): PlatformAdminSectionId[] {
  if (!session || !session.authorized) return [];
  if (session.role === 'owner') {
    return [
      'overview',
      'users',
      'moderation',
      'servers',
      'moderators',
      'audit',
      'settings',
      'security',
    ];
  }

  const sections: PlatformAdminSectionId[] = [];
  if (hasAdminPermission(session, 'viewOverview')) sections.push('overview');
  if (
    hasAdminPermission(session, 'viewUsers') ||
    hasAdminPermission(session, 'warnUsers') ||
    hasAdminPermission(session, 'suspendUsers') ||
    hasAdminPermission(session, 'banUsers') ||
    hasAdminPermission(session, 'revokeSanctions')
  ) {
    sections.push('users');
  }
  if (
    hasAdminPermission(session, 'viewReports') ||
    hasAdminPermission(session, 'resolveReports')
  ) {
    sections.push('moderation');
  }
  if (hasAdminPermission(session, 'viewServers') || hasAdminPermission(session, 'kickMembers')) {
    sections.push('servers');
  }
  // 'moderators' section is STRICTLY Platform Owner only
  if (hasAdminPermission(session, 'viewAuditLogs')) sections.push('audit');
  if (hasAdminPermission(session, 'manageSystemSettings')) sections.push('settings');
  if (
    hasAdminPermission(session, 'viewSecurityEvents') ||
    hasAdminPermission(session, 'exportAdminData')
  ) {
    sections.push('security');
  }
  return sections;
}

export function isSanctionCurrentlyActive(
  record: Pick<UserAccountStatusRecord, 'status' | 'expiresAtMs'> | null | undefined,
  nowMs = Date.now()
): {
  active: boolean;
  effectiveStatus: AccountLifecycleStatus;
  expiredAutomatically: boolean;
} {
  if (!record) {
    return { active: false, effectiveStatus: 'active', expiredAutomatically: false };
  }
  if (record.status === 'deleted' || record.status === 'deleting') {
    return { active: true, effectiveStatus: record.status, expiredAutomatically: false };
  }
  if (record.status === 'active') {
    return { active: false, effectiveStatus: 'active', expiredAutomatically: false };
  }
  if (
    typeof record.expiresAtMs === 'number' &&
    record.expiresAtMs > 0 &&
    record.expiresAtMs <= nowMs
  ) {
    return { active: false, effectiveStatus: 'active', expiredAutomatically: true };
  }
  return { active: true, effectiveStatus: record.status, expiredAutomatically: false };
}

export function computeSanctionExpiryMs(
  preset: SuspensionDurationPreset,
  customMinutes?: number,
  nowMs = Date.now()
): number | null {
  switch (preset) {
    case '1h':
      return nowMs + 60 * 60 * 1000;
    case '24h':
      return nowMs + 24 * 60 * 60 * 1000;
    case '7d':
      return nowMs + 7 * 24 * 60 * 60 * 1000;
    case '30d':
      return nowMs + 30 * 24 * 60 * 60 * 1000;
    case 'custom': {
      const mins = Math.max(5, Math.min(365 * 24 * 60, Math.round(customMinutes || 60)));
      return nowMs + mins * 60 * 1000;
    }
    default:
      return null;
  }
}

export function resolveProfileDisplayOrDeleted(input: {
  uid?: string | null;
  displayName?: string | null;
  username?: string | null;
  avatarId?: OrbitAvatarId | null;
  customAvatarUrl?: string | null;
  profileMissing?: boolean;
  isDeleted?: boolean;
}): {
  displayName: string;
  username: string;
  avatarId: OrbitAvatarId;
  customAvatarUrl: string;
  isDeleted: boolean;
} {
  const cleanName = (input.displayName || '').trim();
  const cleanUsername = (input.username || '').trim();
  const deleted =
    Boolean(input.isDeleted) ||
    Boolean(input.profileMissing) ||
    cleanName === DELETED_USER_DISPLAY_NAME ||
    !cleanName;

  if (deleted) {
    return {
      displayName: DELETED_USER_DISPLAY_NAME,
      username: DELETED_USER_HANDLE,
      avatarId: 'monogram',
      customAvatarUrl: '',
      isDeleted: true,
    };
  }

  return {
    displayName: cleanName,
    username: cleanUsername || 'orbit_uyesi',
    avatarId: input.avatarId || 'eclipse',
    customAvatarUrl: input.customAvatarUrl || '',
    isDeleted: false,
  };
}

const SENSITIVE_ADMIN_KEYS = new Set([
  'password',
  'passwordHash',
  'salt',
  'token',
  'accessToken',
  'refreshToken',
  'idToken',
  'secret',
  'otpHash',
  'apiKey',
]);

export function stripSensitiveFieldsForAdmin<T extends Record<string, unknown>>(obj: T): Partial<T> {
  const output: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (SENSITIVE_ADMIN_KEYS.has(key)) continue;
    output[key] = value;
  }
  return output as Partial<T>;
}

export function formatAdminTimestamp(ms: number | null | undefined): string {
  if (!ms || !Number.isFinite(ms)) return '—';
  try {
    return new Intl.DateTimeFormat('tr-TR', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(ms));
  } catch {
    return '—';
  }
}

export function formatRemainingDuration(expiresAtMs: number | null | undefined, nowMs = Date.now()): string {
  if (!expiresAtMs || expiresAtMs <= 0) return 'Süresiz / Kalıcı';
  const diff = expiresAtMs - nowMs;
  if (diff <= 0) return 'Süresi doldu';
  const mins = Math.ceil(diff / 60000);
  if (mins < 60) return `${mins} dakika`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} saat ${mins % 60} dakika`;
  const days = Math.floor(hours / 24);
  return `${days} gün ${hours % 24} saat`;
}
