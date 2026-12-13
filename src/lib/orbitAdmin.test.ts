import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  computeSanctionExpiryMs,
  createEmptyModeratorPermissions,
  createFullOwnerPermissions,
  DELETED_USER_DISPLAY_NAME,
  DELETED_USER_HANDLE,
  getAccessibleAdminSections,
  hasAdminPermission,
  isSanctionCurrentlyActive,
  isVerifiedPrimaryOwnerIdentity,
  PRIMARY_PLATFORM_OWNER_EMAIL,
  resolveProfileDisplayOrDeleted,
  sanitizeModeratorPermissions,
  stripSensitiveFieldsForAdmin,
  type AdminSessionState,
} from './orbitAdminTypes';

describe('ORBIT Admin RBAC & Owner Verification', () => {
  it('requires verified email for primary platform owner identity', () => {
    expect(
      isVerifiedPrimaryOwnerIdentity({
        email: PRIMARY_PLATFORM_OWNER_EMAIL,
        emailVerified: true,
        uid: 'owner-uid-1',
      })
    ).toBe(true);

    expect(
      isVerifiedPrimaryOwnerIdentity({
        email: `  ${PRIMARY_PLATFORM_OWNER_EMAIL.toUpperCase()}  `,
        emailVerified: true,
        uid: 'owner-uid-1',
      })
    ).toBe(true);

    // Unverified email MUST be rejected even if email matches
    expect(
      isVerifiedPrimaryOwnerIdentity({
        email: PRIMARY_PLATFORM_OWNER_EMAIL,
        emailVerified: false,
        uid: 'owner-uid-1',
      })
    ).toBe(false);

    expect(
      isVerifiedPrimaryOwnerIdentity({
        email: 'random@example.com',
        emailVerified: true,
        uid: 'user-123',
      })
    ).toBe(false);
  });

  it('supports configured owner emails and UIDs only when emailVerified is true', () => {
    expect(
      isVerifiedPrimaryOwnerIdentity({
        email: 'other@example.com',
        emailVerified: true,
        uid: 'custom-owner-uid',
        configuredUids: ['custom-owner-uid'],
      })
    ).toBe(true);

    expect(
      isVerifiedPrimaryOwnerIdentity({
        email: 'other@example.com',
        emailVerified: false,
        uid: 'custom-owner-uid',
        configuredUids: ['custom-owner-uid'],
      })
    ).toBe(false);
  });

  it('grants all 8 sections including moderators only to owner, never to moderators or normal users', () => {
    const ownerSession: Pick<AdminSessionState, 'authorized' | 'role' | 'permissions'> = {
      authorized: true,
      role: 'owner',
      permissions: createFullOwnerPermissions(),
    };
    const ownerSections = getAccessibleAdminSections(ownerSession);
    expect(ownerSections).toEqual([
      'overview',
      'users',
      'moderation',
      'servers',
      'moderators',
      'audit',
      'settings',
      'security',
    ]);

    const fullModPerms = createFullOwnerPermissions();
    const modSession: Pick<AdminSessionState, 'authorized' | 'role' | 'permissions'> = {
      authorized: true,
      role: 'moderator',
      permissions: fullModPerms,
    };
    const modSections = getAccessibleAdminSections(modSession);
    expect(modSections).not.toContain('moderators');
    expect(modSections).toContain('overview');
    expect(modSections).toContain('users');

    const unauthSession: Pick<AdminSessionState, 'authorized' | 'role' | 'permissions'> = {
      authorized: false,
      role: 'none',
      permissions: createFullOwnerPermissions(),
    };
    expect(getAccessibleAdminSections(unauthSession)).toEqual([]);
    expect(hasAdminPermission(unauthSession, 'viewUsers')).toBe(false);
  });

  it('enforces granular moderator permissions and sanitizes unknown keys', () => {
    const sanitized = sanitizeModeratorPermissions({
      viewOverview: true,
      warnUsers: true,
      banUsers: 'true', // non-boolean must become false
      unknownEscalation: true,
    });
    expect(sanitized.viewOverview).toBe(true);
    expect(sanitized.warnUsers).toBe(true);
    expect(sanitized.banUsers).toBe(false);
    expect((sanitized as Record<string, unknown>).unknownEscalation).toBeUndefined();

    const limitedMod: Pick<AdminSessionState, 'authorized' | 'role' | 'permissions'> = {
      authorized: true,
      role: 'moderator',
      permissions: {
        ...createEmptyModeratorPermissions(),
        viewReports: true,
        resolveReports: true,
      },
    };
    expect(getAccessibleAdminSections(limitedMod)).toEqual(['moderation']);
    expect(hasAdminPermission(limitedMod, 'resolveReports')).toBe(true);
    expect(hasAdminPermission(limitedMod, 'banUsers')).toBe(false);
  });
});

describe('ORBIT Sanction Lifecycle & Presets', () => {
  it('computes accurate suspension expiry timestamps for presets and clamps custom minutes', () => {
    const base = 1_700_000_000_000;
    expect(computeSanctionExpiryMs('1h', undefined, base)).toBe(base + 3_600_000);
    expect(computeSanctionExpiryMs('24h', undefined, base)).toBe(base + 86_400_000);
    expect(computeSanctionExpiryMs('7d', undefined, base)).toBe(base + 7 * 86_400_000);
    expect(computeSanctionExpiryMs('30d', undefined, base)).toBe(base + 30 * 86_400_000);
    // Custom minutes < 5 clamp to 5 minutes
    expect(computeSanctionExpiryMs('custom', 1, base)).toBe(base + 5 * 60_000);
    // Custom minutes > 1 year clamp to 365 days
    expect(computeSanctionExpiryMs('custom', 999_999, base)).toBe(base + 365 * 86_400_000);
  });

  it('automatically marks expired temp suspensions as inactive while preserving permanent bans and deleted states', () => {
    const now = 2_000_000_000_000;

    expect(
      isSanctionCurrentlyActive(
        { status: 'suspended', expiresAtMs: now - 1000 },
        now
      )
    ).toEqual({
      active: false,
      effectiveStatus: 'active',
      expiredAutomatically: true,
    });

    expect(
      isSanctionCurrentlyActive(
        { status: 'suspended', expiresAtMs: now + 60_000 },
        now
      )
    ).toEqual({
      active: true,
      effectiveStatus: 'suspended',
      expiredAutomatically: false,
    });

    expect(
      isSanctionCurrentlyActive(
        { status: 'banned', expiresAtMs: null },
        now
      )
    ).toEqual({
      active: true,
      effectiveStatus: 'banned',
      expiredAutomatically: false,
    });

    expect(
      isSanctionCurrentlyActive(
        { status: 'deleted', expiresAtMs: null },
        now
      )
    ).toEqual({
      active: true,
      effectiveStatus: 'deleted',
      expiredAutomatically: false,
    });
  });
});

describe('ORBIT Deleted Account Resolution & Secret Stripping', () => {
  it('resolves deleted or missing profiles cleanly to Kullanıcı Bulunamadı with default monogram avatar', () => {
    expect(
      resolveProfileDisplayOrDeleted({
        uid: 'u1',
        profileMissing: true,
      })
    ).toEqual({
      displayName: DELETED_USER_DISPLAY_NAME,
      username: DELETED_USER_HANDLE,
      avatarId: 'monogram',
      customAvatarUrl: '',
      isDeleted: true,
    });

    expect(
      resolveProfileDisplayOrDeleted({
        uid: 'u2',
        displayName: 'Bilal',
        username: 'bilal',
        avatarId: 'horizon',
        customAvatarUrl: 'https://cdn.example/avatar.png',
        isDeleted: true,
      })
    ).toEqual({
      displayName: 'Kullanıcı Bulunamadı',
      username: 'deleted_user',
      avatarId: 'monogram',
      customAvatarUrl: '',
      isDeleted: true,
    });

    expect(
      resolveProfileDisplayOrDeleted({
        uid: 'u3',
        displayName: 'Orbit Kullanıcısı',
        username: 'orbit_user',
        avatarId: 'eclipse',
        customAvatarUrl: '',
        isDeleted: false,
      })
    ).toEqual({
      displayName: 'Orbit Kullanıcısı',
      username: 'orbit_user',
      avatarId: 'eclipse',
      customAvatarUrl: '',
      isDeleted: false,
    });
  });

  it('strips sensitive authentication keys while preserving public admin fields', () => {
    const cleaned = stripSensitiveFieldsForAdmin({
      uid: 'u1',
      username: 'orbit_user',
      displayName: 'Orbit Kullanıcısı',
      passwordHash: 'secret-hash',
      refreshToken: 'rt-123',
      accessToken: 'at-123',
      secret: 's',
      apiKey: 'key',
      idToken: 'idt',
      otpHash: 'otp',
    });

    expect(cleaned).toEqual({
      uid: 'u1',
      username: 'orbit_user',
      displayName: 'Orbit Kullanıcısı',
    });
    expect('passwordHash' in cleaned).toBe(false);
    expect('refreshToken' in cleaned).toBe(false);
    expect('accessToken' in cleaned).toBe(false);
    expect('secret' in cleaned).toBe(false);
    expect('apiKey' in cleaned).toBe(false);
  });
});

describe('Firestore Security Rules Invariants for Admin Panel', () => {
  const rulesText = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');

  it('protects platformModerators so only verified platform owner can create, update, or delete', () => {
    const modBlockMatch = rulesText.match(
      /match \/platformModerators\/\{modUid\}[\s\S]*?^\s{4}\}/m
    );
    expect(modBlockMatch).not.toBeNull();
    const block = modBlockMatch![0];
    expect(block).toContain('allow create: if isPlatformOwner()');
    expect(block).toContain('allow update: if isPlatformOwner()');
    expect(block).toContain('allow delete: if isPlatformOwner()');
    expect(block).toContain('modUid != request.auth.uid');
  });

  it('keeps adminAuditLogs and securityEvents append-only (no update or delete)', () => {
    const auditMatch = rulesText.match(/match \/adminAuditLogs\/\{logId\}[\s\S]*?^\s{4}\}/m);
    const secMatch = rulesText.match(/match \/securityEvents\/\{eventId\}[\s\S]*?^\s{4}\}/m);
    expect(auditMatch?.[0]).toContain('allow update, delete: if false;');
    expect(secMatch?.[0]).toContain('allow update, delete: if false;');
  });

  it('restricts accountDeletionJobs and platformOwners appropriately', () => {
    const deletionMatch = rulesText.match(
      /match \/accountDeletionJobs\/\{jobId\}[\s\S]*?^\s{4}\}/m
    );
    expect(deletionMatch?.[0]).toContain('allow get, list: if isPlatformOwner();');
    expect(deletionMatch?.[0]).toContain('allow create: if isPlatformOwner()');
    expect(deletionMatch?.[0]).toContain('allow delete: if false;');

    const ownersMatch = rulesText.match(/match \/platformOwners\/\{ownerUid\}[\s\S]*?^\s{4}\}/m);
    expect(ownersMatch?.[0]).toContain('allow create, update: if isPlatformOwner()');
    expect(ownersMatch?.[0]).toContain('allow delete: if false;');
  });
});
