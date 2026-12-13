import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  increment,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  createDefaultOrbitSettings,
  getServerTemplatePreset,
  type BetaFeedbackCategory,
  type ChannelPermissionOverride,
  type OrbitAttachmentType,
  type OrbitAuthProvider,
  type OrbitAvatarId,
  type OrbitBetaCohort,
  type OrbitChannelType,
  type OrbitNotificationType,
  type OrbitPermissionKey,
  type OrbitPresenceStatus,
  type OrbitPushPlatform,
  type JoinedServerRef,
  type GroupChatItem,
  type RtcRoomType,
  type OrbitServer,
  type OrbitServerTemplateId,
  type OrbitUserSettings,
  type SafetyReportCategory,
  type SafetyReportTargetType,
  type ServerInviteItem,
  type ServerRoleItem,
  type UserConnectionItem,
  type UserPrivateAccount,
  type UserPublicProfile,
} from './orbitTypes';
import { extractMentions } from './orbitMarkdown';
import {
  buildNotificationDedupeId,
  buildNotificationTargetUrl,
  sanitizeNotificationIdFragment,
} from './orbitNotifications';
import { DEFAULT_EVERYONE_PERMISSIONS } from './orbitPermissions';
import {
  formatAudioDuration,
  isInviteUsable,
  normalizeServerTagInput,
} from './orbitValidation';

function sanitizeRuleSafeImageUrl(url: string | undefined, maxLen: number): string {
  if (!url) return '';
  const trimmed = url.trim().slice(0, maxLen);
  if (!trimmed) return '';
  return trimmed.startsWith('data:image/') || trimmed.startsWith('https://') ? trimmed : '';
}

function isPermissionDeniedError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = 'code' in error ? String((error as { code?: unknown }).code) : '';
  const message = error instanceof Error ? error.message : String(error);
  return (
    code === 'permission-denied' ||
    code.includes('permission-denied') ||
    message.includes('Missing or insufficient permissions') ||
    message.includes('PERMISSION_DENIED')
  );
}

function resolveSafeMemberDisplayName(profile: UserPublicProfile): string {
  const clean = (profile.displayName || '').trim().slice(0, 32);
  if (clean.length >= 2) return clean;
  const fallback = (profile.username || 'Orbit').trim().slice(0, 32);
  return fallback.length >= 2 ? fallback : 'Orbit Üyesi';
}

let isSpeakingRejectedByRules = false;
let isVoiceJoinedAtRejectedByRules = false;

export async function checkUsernameAvailable(username: string): Promise<boolean> {
  const path = `usernames/${username}`;
  try {
    const snap = await getDoc(doc(db, 'usernames', username));
    return !snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function lookupUserByUsername(
  rawUsername: string
): Promise<UserPublicProfile | null> {
  const clean = rawUsername.trim().toLowerCase().replace(/^@/, '');
  if (!clean) return null;
  try {
    const claimSnap = await getDoc(doc(db, 'usernames', clean));
    if (!claimSnap.exists()) return null;
    const uid = (claimSnap.data() as { uid: string }).uid;
    return await fetchUserProfile(uid);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `usernames/${clean}`);
  }
}

export async function fetchUserProfile(uid: string): Promise<UserPublicProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserPublicProfile) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchPrivateAccount(uid: string): Promise<UserPrivateAccount | null> {
  const path = `users/${uid}/private/account`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'account'));
    return snap.exists() ? (snap.data() as UserPrivateAccount) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchOrInitUserSettings(uid: string): Promise<OrbitUserSettings> {
  const path = `users/${uid}/private/settings`;
  const ref = doc(db, 'users', uid, 'private', 'settings');
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const defaults = createDefaultOrbitSettings(uid);
      const data = snap.data() as Partial<OrbitUserSettings>;
      return {
        ...defaults,
        ...data,
        appearance: { ...defaults.appearance, ...(data.appearance || {}) },
        voice: { ...defaults.voice, ...(data.voice || {}) },
        chat: { ...defaults.chat, ...(data.chat || {}) },
        typing: { ...defaults.typing, ...(data.typing || {}) },
        notifications: { ...defaults.notifications, ...(data.notifications || {}) },
        accessibility: { ...defaults.accessibility, ...(data.accessibility || {}) },
        browser: { ...defaults.browser, ...(data.browser || {}) },
        privacy: { ...defaults.privacy, ...(data.privacy || {}) },
        advanced: { ...defaults.advanced, ...(data.advanced || {}) },
      };
    }
    const defaults = createDefaultOrbitSettings(uid);
    await setDoc(ref, {
      ...defaults,
      updatedAt: serverTimestamp(),
    });
    return defaults;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function updatePrivateBirthDate(uid: string, birthDate: string): Promise<void> {
  const path = `users/${uid}/private/account`;
  try {
    await updateDoc(doc(db, 'users', uid, 'private', 'account'), {
      birthDate,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveUserSettings(settings: OrbitUserSettings): Promise<void> {
  const path = `users/${settings.uid}/private/settings`;
  const ref = doc(db, 'users', settings.uid, 'private', 'settings');
  try {
    await setDoc(ref, {
      ...settings,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface CreateOrbitAccountInput {
  uid: string;
  email: string;
  username: string;
  displayName: string;
  birthDate: string;
  avatarId: OrbitAvatarId;
  bio: string;
  betaCohort: OrbitBetaCohort;
  inviteCode: string;
  authProvider: OrbitAuthProvider;
}

export async function createOrbitAccountRecords(
  input: CreateOrbitAccountInput
): Promise<void> {
  const batch = writeBatch(db);
  const now = serverTimestamp();

  const userRef = doc(db, 'users', input.uid);
  const privateRef = doc(db, 'users', input.uid, 'private', 'account');
  const settingsRef = doc(db, 'users', input.uid, 'private', 'settings');
  const usernameRef = doc(db, 'usernames', input.username);

  batch.set(usernameRef, {
    uid: input.uid,
    username: input.username,
    createdAt: now,
  });

  batch.set(userRef, {
    uid: input.uid,
    username: input.username,
    displayName: input.displayName.trim(),
    displayNameStyle: 'default',
    avatarId: input.avatarId,
    customAvatarUrl: '',
    customBannerUrl: '',
    status: 'online' as OrbitPresenceStatus,
    bio: input.bio.trim(),
    betaCohort: input.betaCohort,
    pronouns: '',
    bannerStyle: 'nebula',
    avatarFrame: input.betaCohort === 'founding_beta' ? 'nova_gold' : 'orbit_pulse',
    orbsBalance: input.betaCohort === 'founding_beta' ? 2500 : 1200,
    isNova: input.betaCohort === 'founding_beta',
    customStatus: '',
    customStatusEmoji: '',
    customStatusExpiresAtMs: 0,
    nameplateStyle: 'none',
    profileEffect: 'none',
    avatarDecoration: 'none',
    serverTagServerId: '',
    serverTagLabel: '',
    boardNote: 'Orbit Beta topluluklarına hoş geldiniz.',
    connections: [],
    createdAt: now,
    updatedAt: now,
  });

  batch.set(privateRef, {
    uid: input.uid,
    email: input.email,
    birthDate: input.birthDate,
    authProvider: input.authProvider,
    inviteCode: input.inviteCode,
    acceptedTermsAt: now,
    createdAt: now,
    updatedAt: now,
  });

  batch.set(settingsRef, {
    ...createDefaultOrbitSettings(input.uid),
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${input.uid}`);
  }
}

export interface UpdateOrbitProfileInput {
  uid: string;
  currentUsername: string;
  nextUsername: string;
  displayName: string;
  displayNameStyle?: string;
  avatarId: OrbitAvatarId;
  customAvatarUrl?: string;
  customBannerUrl?: string;
  status: OrbitPresenceStatus;
  bio: string;
  pronouns?: string;
  bannerStyle?: string;
  avatarFrame?: string;
  nameplateStyle?: string;
  profileEffect?: string;
  avatarDecoration?: string;
  serverTagServerId?: string;
  serverTagLabel?: string;
  customStatus?: string;
  customStatusEmoji?: string;
  customStatusExpiresAtMs?: number;
  boardNote?: string;
  connections?: UserConnectionItem[];
  showBadges?: boolean;
}

export async function updateOrbitProfile(input: UpdateOrbitProfileInput): Promise<void> {
  const userRef = doc(db, 'users', input.uid);
  const cleanDisplayName = input.displayName.trim().slice(0, 32);
  const payload: Record<string, unknown> = {
    displayName: cleanDisplayName.length >= 2 ? cleanDisplayName : 'Orbit Üyesi',
    avatarId: input.avatarId,
    status: input.status,
    bio: input.bio.trim().slice(0, 160),
    updatedAt: serverTimestamp(),
  };
  if (input.displayNameStyle !== undefined) {
    payload.displayNameStyle = input.displayNameStyle.slice(0, 32);
  }
  if (input.customAvatarUrl !== undefined) {
    payload.customAvatarUrl = sanitizeRuleSafeImageUrl(input.customAvatarUrl, 180000);
  }
  if (input.customBannerUrl !== undefined) {
    payload.customBannerUrl = sanitizeRuleSafeImageUrl(input.customBannerUrl, 220000);
  }
  if (input.pronouns !== undefined) payload.pronouns = input.pronouns.trim().slice(0, 32);
  if (input.bannerStyle !== undefined) payload.bannerStyle = input.bannerStyle.slice(0, 32);
  if (input.avatarFrame !== undefined) payload.avatarFrame = input.avatarFrame.slice(0, 32);
  if (input.nameplateStyle !== undefined) payload.nameplateStyle = input.nameplateStyle.slice(0, 32);
  if (input.profileEffect !== undefined) payload.profileEffect = input.profileEffect.slice(0, 32);
  if (input.avatarDecoration !== undefined) payload.avatarDecoration = input.avatarDecoration.slice(0, 32);
  if (input.serverTagServerId !== undefined) payload.serverTagServerId = input.serverTagServerId.slice(0, 128);
  if (input.serverTagLabel !== undefined) {
    payload.serverTagLabel = normalizeServerTagInput(input.serverTagLabel).slice(0, 5);
  }
  if (input.customStatus !== undefined) payload.customStatus = input.customStatus.trim().slice(0, 64);
  if (input.customStatusEmoji !== undefined) payload.customStatusEmoji = input.customStatusEmoji.trim().slice(0, 16);
  if (input.customStatusExpiresAtMs !== undefined) {
    payload.customStatusExpiresAtMs = Math.max(0, Math.round(input.customStatusExpiresAtMs));
  }
  if (input.boardNote !== undefined) payload.boardNote = input.boardNote.trim().slice(0, 200);
  if (input.connections !== undefined) payload.connections = input.connections.slice(0, 8);
  if (input.showBadges !== undefined) payload.showBadges = Boolean(input.showBadges);

  const buildCoreFallback = (): Record<string, unknown> => ({
    displayName: payload.displayName,
    avatarId: payload.avatarId,
    status: payload.status,
    bio: payload.bio,
    ...(payload.pronouns !== undefined ? { pronouns: payload.pronouns } : {}),
    ...(payload.bannerStyle !== undefined ? { bannerStyle: payload.bannerStyle } : {}),
    ...(payload.avatarFrame !== undefined ? { avatarFrame: payload.avatarFrame } : {}),
    updatedAt: serverTimestamp(),
  });

  const buildLegacyExtendedFallback = (): Record<string, unknown> => ({
    ...buildCoreFallback(),
    ...(payload.customAvatarUrl !== undefined ? { customAvatarUrl: payload.customAvatarUrl } : {}),
    ...(payload.customBannerUrl !== undefined ? { customBannerUrl: payload.customBannerUrl } : {}),
    ...(payload.nameplateStyle !== undefined ? { nameplateStyle: payload.nameplateStyle } : {}),
    ...(payload.profileEffect !== undefined ? { profileEffect: payload.profileEffect } : {}),
    ...(payload.avatarDecoration !== undefined ? { avatarDecoration: payload.avatarDecoration } : {}),
    ...(payload.customStatus !== undefined ? { customStatus: payload.customStatus } : {}),
    ...(payload.customStatusEmoji !== undefined ? { customStatusEmoji: payload.customStatusEmoji } : {}),
    ...(payload.customStatusExpiresAtMs !== undefined
      ? { customStatusExpiresAtMs: payload.customStatusExpiresAtMs }
      : {}),
    ...(payload.boardNote !== undefined ? { boardNote: payload.boardNote } : {}),
    ...(payload.connections !== undefined ? { connections: payload.connections } : {}),
  });

  const syncIdentity = () =>
    propagateProfileIdentityToSpaces(input.uid, {
      displayName: String(payload.displayName),
      username: input.nextUsername,
      avatarId: input.avatarId,
      status: input.status,
      ...(payload.customAvatarUrl !== undefined
        ? { customAvatarUrl: String(payload.customAvatarUrl) }
        : {}),
      ...(payload.displayNameStyle !== undefined
        ? { displayNameStyle: String(payload.displayNameStyle) }
        : {}),
      ...(payload.avatarFrame !== undefined
        ? { avatarFrame: String(payload.avatarFrame) }
        : {}),
      ...(payload.avatarDecoration !== undefined
        ? { avatarDecoration: String(payload.avatarDecoration) }
        : {}),
    });

  if (input.nextUsername === input.currentUsername) {
    try {
      await updateDoc(userRef, payload);
      await syncIdentity();
    } catch (error) {
      if (isPermissionDeniedError(error)) {
        try {
          if (auth.currentUser) {
            await auth.currentUser.getIdToken(true).catch(() => {});
          }
          await updateDoc(userRef, payload);
          await syncIdentity();
          return;
        } catch {
          // Proceed to schema-safe fallback payloads
        }
        try {
          await updateDoc(userRef, buildLegacyExtendedFallback());
          await syncIdentity();
          return;
        } catch (extErr) {
          if (isPermissionDeniedError(extErr)) {
            try {
              await updateDoc(userRef, buildCoreFallback());
              await syncIdentity();
              return;
            } catch (coreErr) {
              handleFirestoreError(coreErr, OperationType.UPDATE, `users/${input.uid}`);
            }
          }
          handleFirestoreError(extErr, OperationType.UPDATE, `users/${input.uid}`);
        }
      }
      handleFirestoreError(error, OperationType.UPDATE, `users/${input.uid}`);
    }
    return;
  }

  const commitUsernameBatch = async (profileFields: Record<string, unknown>) => {
    const newUsernameRef = doc(db, 'usernames', input.nextUsername);
    const oldUsernameRef = doc(db, 'usernames', input.currentUsername);
    let hasOldUsernameClaim = false;
    if (input.currentUsername) {
      try {
        const oldSnap = await getDoc(oldUsernameRef);
        hasOldUsernameClaim = oldSnap.exists() && oldSnap.data()?.uid === input.uid;
      } catch {
        hasOldUsernameClaim = false;
      }
    }

    const batch = writeBatch(db);
    const now = serverTimestamp();
    batch.set(newUsernameRef, {
      uid: input.uid,
      username: input.nextUsername,
      createdAt: now,
    });
    if (hasOldUsernameClaim) {
      batch.delete(oldUsernameRef);
    }
    batch.update(userRef, {
      ...profileFields,
      username: input.nextUsername,
      updatedAt: now,
    });
    await batch.commit();
  };

  try {
    await commitUsernameBatch(payload);
    await syncIdentity();
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      try {
        if (auth.currentUser) {
          await auth.currentUser.getIdToken(true).catch(() => {});
        }
        await commitUsernameBatch(buildLegacyExtendedFallback());
        await syncIdentity();
        return;
      } catch {
        try {
          await commitUsernameBatch(buildCoreFallback());
          await syncIdentity();
          return;
        } catch (fallbackErr) {
          handleFirestoreError(fallbackErr, OperationType.WRITE, `users/${input.uid}`);
        }
      }
    }
    handleFirestoreError(error, OperationType.WRITE, `users/${input.uid}`);
  }
}

export interface PropagateOrbitStatusOptions {
  serverIds?: string[];
  dmThreadIds?: string[];
}

export interface PropagateOrbitIdentityInput {
  displayName?: string;
  username?: string;
  avatarId?: OrbitAvatarId;
  customAvatarUrl?: string;
  displayNameStyle?: string;
  avatarFrame?: string;
  avatarDecoration?: string;
  status?: OrbitPresenceStatus;
}

export async function syncSingleServerMemberIdentity(
  serverId: string,
  uid: string,
  identity: PropagateOrbitIdentityInput
): Promise<void> {
  if (!serverId || !uid) return;
  const fullUpdate: Record<string, unknown> = {};
  if (identity.displayName !== undefined) fullUpdate.displayName = identity.displayName.trim().slice(0, 32);
  if (identity.avatarId !== undefined) fullUpdate.avatarId = identity.avatarId;
  if (identity.status !== undefined) fullUpdate.status = identity.status;
  if (identity.customAvatarUrl !== undefined) {
    fullUpdate.customAvatarUrl = sanitizeRuleSafeImageUrl(identity.customAvatarUrl, 180000);
  }
  if (identity.displayNameStyle !== undefined) {
    fullUpdate.displayNameStyle = identity.displayNameStyle.slice(0, 32);
  }
  if (identity.avatarFrame !== undefined) {
    fullUpdate.avatarFrame = identity.avatarFrame.slice(0, 32);
  }
  if (identity.avatarDecoration !== undefined) {
    fullUpdate.avatarDecoration = identity.avatarDecoration.slice(0, 32);
  }
  if (Object.keys(fullUpdate).length === 0) return;

  const memberRef = doc(db, 'servers', serverId, 'members', uid);
  try {
    await updateDoc(memberRef, fullUpdate);
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      const coreUpdate: Record<string, unknown> = {};
      if (fullUpdate.displayName !== undefined) coreUpdate.displayName = fullUpdate.displayName;
      if (fullUpdate.avatarId !== undefined) coreUpdate.avatarId = fullUpdate.avatarId;
      if (fullUpdate.status !== undefined) coreUpdate.status = fullUpdate.status;
      if (Object.keys(coreUpdate).length > 0) {
        await updateDoc(memberRef, coreUpdate).catch(() => undefined);
      }
    }
  }
}

export async function propagateProfileIdentityToSpaces(
  uid: string,
  identity: PropagateOrbitIdentityInput,
  options?: PropagateOrbitStatusOptions
): Promise<void> {
  if (!uid) return;

  let serverIds = options?.serverIds?.filter(Boolean);
  if (!serverIds) {
    try {
      const joinedSnap = await getDocs(query(collection(db, 'users', uid, 'joinedServers'), limit(100)));
      serverIds = joinedSnap.docs.map((d) => d.id).filter(Boolean);
    } catch {
      serverIds = [];
    }
  }

  let dmThreadIds = options?.dmThreadIds?.filter(Boolean);
  if (!dmThreadIds) {
    try {
      const dmSnap = await getDocs(
        query(collection(db, 'dmThreads'), where('participantUids', 'array-contains', uid), limit(50))
      );
      dmThreadIds = dmSnap.docs.map((d) => d.id).filter(Boolean);
    } catch {
      dmThreadIds = [];
    }
  }

  const tasks: Promise<unknown>[] = [];
  for (const serverId of serverIds) {
    tasks.push(syncSingleServerMemberIdentity(serverId, uid, identity));
  }

  const dmPatch: Record<string, unknown> = {};
  if (identity.displayName !== undefined) {
    dmPatch[`participantProfiles.${uid}.displayName`] = identity.displayName.trim().slice(0, 32);
  }
  if (identity.username !== undefined) {
    dmPatch[`participantProfiles.${uid}.username`] = identity.username.trim().slice(0, 24);
  }
  if (identity.avatarId !== undefined) {
    dmPatch[`participantProfiles.${uid}.avatarId`] = identity.avatarId;
  }
  if (identity.customAvatarUrl !== undefined) {
    dmPatch[`participantProfiles.${uid}.customAvatarUrl`] = sanitizeRuleSafeImageUrl(
      identity.customAvatarUrl,
      180000
    );
  }
  if (identity.status !== undefined) {
    dmPatch[`participantProfiles.${uid}.status`] = identity.status;
  }

  if (Object.keys(dmPatch).length > 0) {
    for (const threadId of dmThreadIds) {
      tasks.push(
        updateDoc(doc(db, 'dmThreads', threadId), {
          ...dmPatch,
          updatedAt: serverTimestamp(),
        })
      );
    }
  }

  if (tasks.length > 0) {
    await Promise.allSettled(tasks);
  }
}

export async function propagateOrbitStatusToSpaces(
  uid: string,
  status: OrbitPresenceStatus,
  options?: PropagateOrbitStatusOptions
): Promise<void> {
  await propagateProfileIdentityToSpaces(uid, { status }, options);
}

export async function updateOrbitStatus(
  uid: string,
  status: OrbitPresenceStatus,
  options?: PropagateOrbitStatusOptions
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      status,
      updatedAt: serverTimestamp(),
    });
    await propagateOrbitStatusToSpaces(uid, status, options);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function translateOrbitFirestoreError(error: unknown, fallback: string): string {
  if (!error || typeof error !== 'object') return fallback;
  const code = 'code' in error ? String((error as { code?: unknown }).code || '') : '';
  const message = error instanceof Error ? error.message : String(error);
  const combined = `${code} ${message}`.toLowerCase();

  if (combined.includes('permission-denied') || combined.includes('missing or insufficient permissions')) {
    return 'Hesap oturumun veya profil alan izinleri doğrulanamadı. Sayfayı yenileyip tekrar dene.';
  }
  if (combined.includes('unauthenticated') || combined.includes('auth')) {
    return 'Oturumun doğrulanamadı. Çıkış yapıp tekrar giriş yapmayı dene.';
  }
  if (combined.includes('resource-exhausted') || combined.includes('exceeds') || combined.includes('too large')) {
    return 'Yüklenen görsel veya profil verisi boyut sınırını aşıyor. Daha küçük bir görsel dene.';
  }
  if (combined.includes('unavailable') || combined.includes('network') || combined.includes('deadline')) {
    return 'Bağlantı zaman aşımına uğradı. İnternet bağlantını kontrol edip tekrar dene.';
  }
  return fallback;
}

export async function updateUserEconomyOrCosmetic(
  uid: string,
  updates: {
    orbsBalance?: number;
    isNova?: boolean;
    displayNameStyle?: string;
    avatarFrame?: string;
    bannerStyle?: string;
    customAvatarUrl?: string;
    customBannerUrl?: string;
    nameplateStyle?: string;
    profileEffect?: string;
    avatarDecoration?: string;
    customStatus?: string;
    customStatusEmoji?: string;
    customStatusExpiresAtMs?: number;
    serverTagServerId?: string;
    serverTagLabel?: string;
    wishlistIds?: string[];
    showBadges?: boolean;
    isDeactivated?: boolean;
    activityTags?: string[];
    boardNote?: string;
  }
): Promise<void> {
  const path = `users/${uid}`;
  const sanitized = { ...updates };
  if (sanitized.serverTagLabel !== undefined) {
    sanitized.serverTagLabel = normalizeServerTagInput(sanitized.serverTagLabel).slice(0, 5);
  }
  if (sanitized.customAvatarUrl !== undefined) {
    sanitized.customAvatarUrl = sanitizeRuleSafeImageUrl(sanitized.customAvatarUrl, 180000);
  }
  if (sanitized.customBannerUrl !== undefined) {
    sanitized.customBannerUrl = sanitizeRuleSafeImageUrl(sanitized.customBannerUrl, 220000);
  }
  const ref = doc(db, 'users', uid);
  try {
    await updateDoc(ref, {
      ...sanitized,
      updatedAt: serverTimestamp(),
    });
    if (
      sanitized.displayNameStyle !== undefined ||
      sanitized.avatarFrame !== undefined ||
      sanitized.avatarDecoration !== undefined ||
      sanitized.customAvatarUrl !== undefined
    ) {
      void propagateProfileIdentityToSpaces(uid, {
        ...(sanitized.displayNameStyle !== undefined
          ? { displayNameStyle: sanitized.displayNameStyle }
          : {}),
        ...(sanitized.avatarFrame !== undefined ? { avatarFrame: sanitized.avatarFrame } : {}),
        ...(sanitized.avatarDecoration !== undefined
          ? { avatarDecoration: sanitized.avatarDecoration }
          : {}),
        ...(sanitized.customAvatarUrl !== undefined
          ? { customAvatarUrl: sanitized.customAvatarUrl }
          : {}),
      });
    }
  } catch (error) {
    if (isPermissionDeniedError(error) && auth.currentUser) {
      try {
        await auth.currentUser.getIdToken(true).catch(() => {});
        await updateDoc(ref, {
          ...sanitized,
          updatedAt: serverTimestamp(),
        });
        return;
      } catch (retryError) {
        handleFirestoreError(retryError, OperationType.UPDATE, path);
      }
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncUserAvatarToJoinedServers(
  uid: string,
  serverIds: string[],
  customAvatarUrl: string
): Promise<void> {
  const cleanUrl = customAvatarUrl.trim().slice(0, 180000);
  if (!uid || serverIds.length === 0) return;
  await Promise.allSettled(
    serverIds.map((serverId) =>
      updateDoc(doc(db, 'servers', serverId, 'members', uid), {
        customAvatarUrl: cleanUrl,
      })
    )
  );
}

export async function updateServerMemberProfile(input: {
  serverId: string;
  uid: string;
  nickname: string;
  displayNameStyle?: string;
  serverBio: string;
  serverPronouns?: string;
  serverBannerStyle?: string;
  serverBannerUrl?: string;
  serverNameplate?: string;
  serverAvatarId?: OrbitAvatarId;
  serverAvatarUrl?: string;
  avatarFrame?: string;
  avatarDecoration?: string;
}): Promise<void> {
  const path = `servers/${input.serverId}/members/${input.uid}`;
  const cleanBannerUrl =
    input.serverBannerUrl !== undefined ? sanitizeRuleSafeImageUrl(input.serverBannerUrl, 220000) : undefined;
  const cleanAvatarUrl =
    input.serverAvatarUrl !== undefined ? sanitizeRuleSafeImageUrl(input.serverAvatarUrl, 180000) : undefined;
  const memberRef = doc(db, 'servers', input.serverId, 'members', input.uid);
  const fullPayload = {
    nickname: input.nickname.trim().slice(0, 32),
    serverBio: input.serverBio.trim().slice(0, 160),
    ...(input.displayNameStyle !== undefined
      ? { displayNameStyle: input.displayNameStyle.slice(0, 32) }
      : {}),
    ...(input.serverPronouns !== undefined
      ? { serverPronouns: input.serverPronouns.trim().slice(0, 32) }
      : {}),
    ...(input.serverBannerStyle !== undefined
      ? { serverBannerStyle: input.serverBannerStyle.slice(0, 32) }
      : {}),
    ...(cleanBannerUrl !== undefined ? { serverBannerUrl: cleanBannerUrl } : {}),
    ...(input.serverNameplate !== undefined
      ? { serverNameplate: input.serverNameplate.slice(0, 32) }
      : {}),
    ...(input.serverAvatarId ? { serverAvatarId: input.serverAvatarId } : {}),
    ...(cleanAvatarUrl !== undefined ? { serverAvatarUrl: cleanAvatarUrl } : {}),
    ...(input.avatarFrame ? { avatarFrame: input.avatarFrame.slice(0, 32) } : {}),
    ...(input.avatarDecoration !== undefined
      ? { avatarDecoration: input.avatarDecoration.slice(0, 32) }
      : {}),
  };
  try {
    await updateDoc(memberRef, fullPayload);
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      const legacyPayload = {
        nickname: fullPayload.nickname,
        serverBio: fullPayload.serverBio,
        ...(input.serverPronouns !== undefined
          ? { serverPronouns: input.serverPronouns.trim().slice(0, 32) }
          : {}),
        ...(input.serverBannerStyle !== undefined
          ? { serverBannerStyle: input.serverBannerStyle.slice(0, 32) }
          : {}),
        ...(input.serverNameplate !== undefined
          ? { serverNameplate: input.serverNameplate.slice(0, 32) }
          : {}),
        ...(input.serverAvatarId ? { serverAvatarId: input.serverAvatarId } : {}),
        ...(input.avatarFrame ? { avatarFrame: input.avatarFrame.slice(0, 32) } : {}),
        ...(input.avatarDecoration !== undefined
          ? { avatarDecoration: input.avatarDecoration.slice(0, 32) }
          : {}),
      };
      try {
        if (auth.currentUser) {
          await auth.currentUser.getIdToken(true).catch(() => {});
        }
        await updateDoc(memberRef, fullPayload);
        return;
      } catch {
        // Proceed to legacy/core server member fallback
      }
      try {
        await updateDoc(memberRef, legacyPayload);
        return;
      } catch (fallbackErr) {
        if (isPermissionDeniedError(fallbackErr)) {
          try {
            await updateDoc(memberRef, {
              nickname: fullPayload.nickname,
              serverBio: fullPayload.serverBio,
              ...(input.avatarFrame ? { avatarFrame: input.avatarFrame.slice(0, 32) } : {}),
            });
            return;
          } catch (coreErr) {
            handleFirestoreError(coreErr, OperationType.UPDATE, path);
          }
        }
        handleFirestoreError(fallbackErr, OperationType.UPDATE, path);
      }
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteOrbitAccountData(uid: string, username: string): Promise<void> {
  const subNames = ['notes', 'bookmarks', 'reminders', 'joinedServers', 'notifications', 'pushTokens'];
  for (const sub of subNames) {
    try {
      const snap = await getDocs(collection(db, 'users', uid, sub));
      if (!snap.empty) {
        const subBatch = writeBatch(db);
        snap.docs.forEach((d) => subBatch.delete(d.ref));
        await subBatch.commit();
      }
    } catch {
      // Ignore empty or inaccessible subcollection
    }
  }

  try {
    const dmSnap = await getDocs(
      query(collection(db, 'dmThreads'), where('participantUids', 'array-contains', uid))
    );
    for (const threadDoc of dmSnap.docs) {
      const data = threadDoc.data() as { participantProfiles?: Record<string, unknown> };
      const nextProfiles = { ...(data.participantProfiles || {}) };
      nextProfiles[uid] = {
        uid,
        username: 'deleted_user',
        displayName: 'Kullanıcı Bulunamadı',
        avatarId: 'monogram',
        customAvatarUrl: '',
        status: 'offline',
      };
      await updateDoc(threadDoc.ref, {
        participantProfiles: nextProfiles,
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Preserve surviving peer DM threads safely
  }

  const batch = writeBatch(db);
  batch.delete(doc(db, 'users', uid, 'private', 'account'));
  batch.delete(doc(db, 'users', uid, 'private', 'settings'));
  if (username) {
    batch.delete(doc(db, 'usernames', username));
  }
  batch.delete(doc(db, 'users', uid));
  batch.set(doc(db, 'deletedUsers', uid), {
    uid,
    displayName: 'Kullanıcı Bulunamadı',
    deletedAtMs: Date.now(),
    deletedByUid: uid,
    reasonCategory: 'self_delete',
    createdAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
  }
}

export async function upsertPersonalNote(input: {
  ownerUid: string;
  targetUid: string;
  note: string;
  ignored: boolean;
  blocked: boolean;
  isFriend: boolean;
}): Promise<void> {
  const path = `users/${input.ownerUid}/notes/${input.targetUid}`;
  try {
    await setDoc(doc(db, 'users', input.ownerUid, 'notes', input.targetUid), {
      ownerUid: input.ownerUid,
      targetUid: input.targetUid,
      note: input.note.slice(0, 300),
      ignored: input.ignored,
      blocked: input.blocked,
      isFriend: input.isFriend,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function submitBetaFeedback(input: {
  uid: string;
  username: string;
  displayName?: string;
  avatarId?: OrbitAvatarId;
  betaCohort?: OrbitBetaCohort;
  category: BetaFeedbackCategory;
  title: string;
  details: string;
}): Promise<void> {
  const path = 'betaFeedback';
  const cleanTitle = input.title.trim().slice(0, 80);
  const cleanDetails = input.details.trim().slice(0, 600);
  const now = serverTimestamp();

  try {
    const feedbackRef = doc(collection(db, path));
    const contributorRef = doc(db, 'orbitStats', 'beta', 'contributors', input.uid);
    const existingContributor = await getDoc(contributorRef);

    const batch = writeBatch(db);
    batch.set(feedbackRef, {
      uid: input.uid,
      username: input.username,
      category: input.category,
      title: cleanTitle,
      details: cleanDetails,
      status: 'submitted',
      createdAt: now,
    });

    if (existingContributor.exists()) {
      batch.update(contributorRef, {
        username: input.username,
        displayName: (input.displayName || input.username).trim().slice(0, 32),
        avatarId: input.avatarId || 'eclipse',
        betaCohort: input.betaCohort || 'open_beta',
        reportCount: increment(1),
        lastCategory: input.category,
        lastReportTitle: cleanTitle,
        updatedAt: now,
      });
    } else {
      batch.set(contributorRef, {
        uid: input.uid,
        username: input.username,
        displayName: (input.displayName || input.username).trim().slice(0, 32),
        avatarId: input.avatarId || 'eclipse',
        betaCohort: input.betaCohort || 'open_beta',
        reportCount: 1,
        lastCategory: input.category,
        lastReportTitle: cleanTitle,
        awardedAt: now,
        updatedAt: now,
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteBetaFeedback(feedbackId: string): Promise<void> {
  const path = `betaFeedback/${feedbackId}`;
  try {
    await deleteDoc(doc(db, 'betaFeedback', feedbackId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// Server template presets now live in getServerTemplatePreset (orbitTypes.ts)


export function buildServerInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0] ?? ''}${words[1][0] ?? ''}`.toUpperCase().slice(0, 3);
  }
  return name.trim().slice(0, 2).toUpperCase() || 'OR';
}

export async function ensureOrbitStarterHubs(profile: UserPublicProfile): Promise<void> {
  const officialServerId = 'orbit-resmi';
  const squadronServerId = 'test-squadron';
  const joinedRef = doc(db, 'users', profile.uid, 'joinedServers', officialServerId);
  const memberRef = doc(db, 'servers', officialServerId, 'members', profile.uid);

  try {
    const [joinedSnap, memberSnap, officialSnap] = await Promise.all([
      getDoc(joinedRef),
      getDoc(memberRef),
      getDoc(doc(db, 'servers', officialServerId)),
    ]);
    const officialRef = doc(db, 'servers', officialServerId);
    const now = serverTimestamp();

    const officialDesc =
      'Resmi Orbit topluluk merkezi: duyurular, kurallar, geri bildirim ve canlı ses sahneleri.';

    if (!officialSnap.exists()) {
      const batch = writeBatch(db);
      const catInfoId = 'cat-bilgilendirme';
      const catGenelId = 'cat-genel-alan';
      const catSesId = 'cat-ses-sahne';

      batch.set(officialRef, {
        id: officialServerId,
        name: 'Orbit Resmi Topluluğu',
        initials: 'OR',
        iconColor: 'from-violet-600 to-indigo-700',
        bannerStyle: 'nebula',
        template: 'community',
        ownerUid: profile.uid,
        isDiscoverable: true,
        isVerified: true,
        verificationLevel: 'low',
        defaultNotifications: 'mentions',
        boostLevel: 3,
        memberCount: 3,
        onlineCount: 2,
        description: officialDesc,
        inviteCode: 'ORBITRESMI',
        createdAt: now,
        updatedAt: now,
      });

      batch.set(doc(db, 'invites', 'ORBITRESMI'), {
        code: 'ORBITRESMI',
        serverId: officialServerId,
        serverName: 'Orbit Resmi Topluluğu',
        serverInitials: 'OR',
        iconColor: 'from-violet-600 to-indigo-700',
        bannerStyle: 'nebula',
        template: 'community',
        verified: true,
        onlineCount: 2,
        memberCount: 3,
        createdBy: profile.uid,
        createdAt: now,
      });

      batch.set(memberRef, {
        uid: profile.uid,
        serverId: officialServerId,
        username: profile.username,
        displayName: profile.displayName,
        avatarId: profile.avatarId,
        customAvatarUrl: profile.customAvatarUrl || '',
        avatarFrame: profile.avatarFrame || 'orbit_pulse',
        status: profile.status,
        role: 'owner',
        voiceChannelId: '',
        voiceMuted: false,
        voiceDeafened: false,
        joinedAt: now,
      });

      batch.set(doc(db, 'servers', officialServerId, 'categories', catInfoId), {
        id: catInfoId,
        serverId: officialServerId,
        name: 'Bilgilendirme',
        position: 0,
        createdAt: now,
      });

      batch.set(doc(db, 'servers', officialServerId, 'categories', catGenelId), {
        id: catGenelId,
        serverId: officialServerId,
        name: 'Topluluk Alanı',
        position: 1,
        createdAt: now,
      });

      batch.set(doc(db, 'servers', officialServerId, 'categories', catSesId), {
        id: catSesId,
        serverId: officialServerId,
        name: 'Ses ve Sahne',
        position: 2,
        createdAt: now,
      });

      batch.set(doc(db, 'servers', officialServerId, 'channels', 'ch-kurallar'), {
        id: 'ch-kurallar',
        serverId: officialServerId,
        categoryId: catInfoId,
        name: 'kurallar',
        topic: 'Orbit Resmi Topluluğu davranış kuralları ve güvenlik ilkeleri.',
        type: 'rules',
        position: 0,
        isPrivate: false,
        createdBy: profile.uid,
        createdAt: now,
        updatedAt: now,
      });

      batch.set(doc(db, 'servers', officialServerId, 'channels', 'ch-duyurular'), {
        id: 'ch-duyurular',
        serverId: officialServerId,
        categoryId: catInfoId,
        name: 'duyurular',
        topic: 'Resmi Orbit sürüm notları, yenilikler ve sistem duyuruları.',
        type: 'announcement',
        position: 1,
        isPrivate: false,
        createdBy: profile.uid,
        createdAt: now,
        updatedAt: now,
      });

      batch.set(doc(db, 'servers', officialServerId, 'channels', 'ch-genel-sohbet'), {
        id: 'ch-genel-sohbet',
        serverId: officialServerId,
        categoryId: catGenelId,
        name: 'genel-sohbet',
        topic: 'Orbit topluluğu ile tanış, sohbet et ve /yardim ile Orbit Botu dene.',
        type: 'text',
        position: 0,
        isPrivate: false,
        createdBy: profile.uid,
        createdAt: now,
        updatedAt: now,
      });

      batch.set(doc(db, 'servers', officialServerId, 'channels', 'ch-geri-bildirim'), {
        id: 'ch-geri-bildirim',
        serverId: officialServerId,
        categoryId: catGenelId,
        name: 'geri-bildirim',
        topic: 'Özellik istekleri, öneriler ve hata bildirimleri için forum başlıkları.',
        type: 'forum',
        position: 1,
        isPrivate: false,
        createdBy: profile.uid,
        createdAt: now,
        updatedAt: now,
      });

      batch.set(doc(db, 'servers', officialServerId, 'channels', 'ch-medya-vitrin'), {
        id: 'ch-medya-vitrin',
        serverId: officialServerId,
        categoryId: catGenelId,
        name: 'medya-vitrin',
        topic: 'Topluluk ekran görüntüleri, tasarımlar ve yaratıcı paylaşımlar.',
        type: 'media',
        position: 2,
        isPrivate: false,
        createdBy: profile.uid,
        createdAt: now,
        updatedAt: now,
      });

      batch.set(doc(db, 'servers', officialServerId, 'channels', 'ch-sesli-sohbet'), {
        id: 'ch-sesli-sohbet',
        serverId: officialServerId,
        categoryId: catSesId,
        name: 'Sesli Lobi',
        topic: 'Krisp gürültü azaltmalı açık topluluk ses odası.',
        type: 'voice',
        position: 0,
        isPrivate: false,
        createdBy: profile.uid,
        createdAt: now,
        updatedAt: now,
      });

      batch.set(doc(db, 'servers', officialServerId, 'channels', 'ch-topluluk-sahnesi'), {
        id: 'ch-topluluk-sahnesi',
        serverId: officialServerId,
        categoryId: catSesId,
        name: 'Topluluk Sahnesi',
        topic: 'Canlı yayınlar, topluluk buluşmaları ve soru-cevap etkinlikleri.',
        type: 'voice',
        position: 1,
        isPrivate: false,
        createdBy: profile.uid,
        createdAt: now,
        updatedAt: now,
      });

      batch.set(doc(db, 'servers', officialServerId, 'channels', 'ch-kurallar', 'messages', 'msg-bot-rules'), {
        id: 'msg-bot-rules',
        serverId: officialServerId,
        channelId: 'ch-kurallar',
        authorUid: profile.uid,
        authorName: 'Orbit Bot',
        authorUsername: 'orbit_bot',
        authorAvatarId: 'acoustics',
        content: [
          '**Orbit Resmi Topluluğu · Temel Kurallar**',
          '1. Saygılı iletişim: Hakaret, taciz, nefret söylemi ve hedef göstermeye izin verilmez.',
          '2. Temiz akış: Spam, flood, izinsiz reklam ve doğrulanmamış davet bağlantıları yasaktır.',
          '3. Kanal düzeni: Sohbetleri ilgili kanallarda sürdür; spoiler içeren görselleri işaretle.',
          '4. Güvenlik: Hesap bilgilerini paylaşma; şüpheli durumları mesaj menüsünden bildir.',
        ].join('\n'),
        pinned: true,
        isSpoiler: false,
        reactions: { '✅': 4, '🛡️': 2 },
        createdAt: now,
        updatedAt: now,
      });

      batch.set(doc(db, 'servers', officialServerId, 'channels', 'ch-duyurular', 'messages', 'msg-bot-announce'), {
        id: 'msg-bot-announce',
        serverId: officialServerId,
        channelId: 'ch-duyurular',
        authorUid: profile.uid,
        authorName: 'Orbit Bot',
        authorUsername: 'orbit_bot',
        authorAvatarId: 'acoustics',
        content: [
          '**Orbit Resmi Sunucusu & Orbit Bot Yayında!**',
          'Onaylı Resmi Orbit Topluluğu artık profesyonel kanal yapısı, canlı WebRTC ses/görüntü odaları ve etkileşimli **Orbit Bot** komutlarıyla hazır.',
          'Komutları görmek için herhangi bir metin kanalında `/yardim` yazabilirsin.',
        ].join('\n'),
        pinned: true,
        isSpoiler: false,
        reactions: { '🚀': 5, '🪐': 3 },
        createdAt: now,
        updatedAt: now,
      });

      batch.set(doc(db, 'servers', officialServerId, 'channels', 'ch-genel-sohbet', 'messages', 'msg-welcome-1'), {
        id: 'msg-welcome-1',
        serverId: officialServerId,
        channelId: 'ch-genel-sohbet',
        authorUid: profile.uid,
        authorName: 'Orbit Bot',
        authorUsername: 'orbit_bot',
        authorAvatarId: 'acoustics',
        content:
          'Orbit Resmi Topluluğuna hoş geldin! Sohbete katılabilir, yıldız simgesiyle favori kanallarını seçebilir veya `/yardim` yazarak **Orbit Bot** komutlarını (`/anket`, `/durum`, `/davet`, `/zar`) kullanabilirsin.',
        pinned: true,
        isSpoiler: false,
        reactions: { '🪐': 4, '⚡': 2 },
        createdAt: now,
        updatedAt: now,
      });

      batch.set(doc(db, 'servers', officialServerId, 'roles', 'role-everyone'), {
        id: 'role-everyone',
        serverId: officialServerId,
        name: '@herkes',
        color: '#99AAB5',
        position: 0,
        permissions: DEFAULT_EVERYONE_PERMISSIONS,
        mentionable: false,
        hoist: false,
        isDefault: true,
        createdAt: now,
        updatedAt: now,
      });

      batch.set(doc(db, 'servers', officialServerId, 'roles', 'role-founder'), {
        id: 'role-founder',
        serverId: officialServerId,
        name: 'Kurucu Beta',
        color: '#818CF8',
        position: 4,
        permissions: DEFAULT_EVERYONE_PERMISSIONS,
        mentionable: true,
        hoist: true,
        isDefault: false,
        createdAt: now,
        updatedAt: now,
      });

      batch.set(doc(db, 'servers', officialServerId, 'roles', 'role-mod'), {
        id: 'role-mod',
        serverId: officialServerId,
        name: 'Moderatör',
        color: '#34D399',
        position: 7,
        permissions: [
          ...DEFAULT_EVERYONE_PERMISSIONS,
          'manageMessages',
          'pinMessages',
          'deleteMessages',
          'kickMembers',
          'manageInvites',
        ],
        mentionable: true,
        hoist: true,
        isDefault: false,
        createdAt: now,
        updatedAt: now,
      });

      batch.set(doc(db, 'servers', officialServerId, 'roles', 'role-admin'), {
        id: 'role-admin',
        serverId: officialServerId,
        name: 'Yönetici',
        color: '#F59E0B',
        position: 10,
        permissions: ['administrator'],
        mentionable: true,
        hoist: true,
        isDefault: false,
        createdAt: now,
        updatedAt: now,
      });

      batch.set(joinedRef, {
        uid: profile.uid,
        serverId: officialServerId,
        name: 'Orbit Resmi Topluluğu',
        initials: 'OR',
        iconColor: 'from-violet-600 to-indigo-700',
        bannerStyle: 'nebula',
        template: 'community',
        role: 'owner',
        isVerified: true,
        unreadCount: 0,
        muted: false,
        showAllChannels: true,
        hideMutedChannels: false,
        allowDms: true,
        allowMessageRequests: true,
        favoriteChannelIds: ['ch-genel-sohbet', 'ch-duyurular'],
        joinedAt: now,
        updatedAt: now,
      });

      await batch.commit();
    } else {
      const serverData = officialSnap.data() as OrbitServer;
      const isOfficialOwner = serverData.ownerUid === profile.uid;

      if (!joinedSnap.exists() || !memberSnap.exists()) {
        const batch = writeBatch(db);
        if (!memberSnap.exists()) {
          batch.set(memberRef, {
            uid: profile.uid,
            serverId: officialServerId,
            username: profile.username,
            displayName: profile.displayName,
            avatarId: profile.avatarId,
            customAvatarUrl: profile.customAvatarUrl || '',
            avatarFrame: profile.avatarFrame || 'orbit_pulse',
            status: profile.status,
            role: isOfficialOwner ? 'owner' : 'member',
            voiceChannelId: '',
            voiceMuted: false,
            voiceDeafened: false,
            joinedAt: now,
          });
          batch.update(officialRef, {
            memberCount: increment(1),
            onlineCount: increment(1),
            updatedAt: now,
          });
        }
        if (!joinedSnap.exists()) {
          batch.set(joinedRef, {
            uid: profile.uid,
            serverId: officialServerId,
            name: serverData.name,
            initials: serverData.initials,
            iconColor: serverData.iconColor,
            bannerStyle: serverData.bannerStyle || 'nebula',
            template: serverData.template,
            role: isOfficialOwner ? 'owner' : 'member',
            isVerified: true,
            unreadCount: 2,
            muted: false,
            showAllChannels: true,
            hideMutedChannels: false,
            allowDms: true,
            allowMessageRequests: true,
            favoriteChannelIds: ['ch-genel-sohbet', 'ch-duyurular'],
            joinedAt: now,
            updatedAt: now,
          });
        }
        await batch.commit();
      } else if (joinedSnap.exists() && joinedSnap.data()?.isVerified !== true) {
        await updateDoc(joinedRef, {
          isVerified: true,
          updatedAt: now,
        }).catch(() => undefined);
      }

      // Idempotent structural upgrade when official server owner signs in
      if (isOfficialOwner) {
        try {
          const [catSnap, chSnap, roleSnap, rulesMsgSnap, annMsgSnap] = await Promise.all([
            getDocs(collection(db, 'servers', officialServerId, 'categories')),
            getDocs(collection(db, 'servers', officialServerId, 'channels')),
            getDocs(collection(db, 'servers', officialServerId, 'roles')),
            getDoc(doc(db, 'servers', officialServerId, 'channels', 'ch-kurallar', 'messages', 'msg-bot-rules')),
            getDoc(doc(db, 'servers', officialServerId, 'channels', 'ch-duyurular', 'messages', 'msg-bot-announce')),
          ]);

          const catMap = new Map(catSnap.docs.map((d) => [d.id, d.data() as { name?: string; position?: number }]));
          const chIds = new Set(chSnap.docs.map((d) => d.id));
          const roleIds = new Set(roleSnap.docs.map((d) => d.id));
          const upgradeBatch = writeBatch(db);
          let hasUpgrades = false;

          if (
            (serverData.boostLevel || 0) < 3 ||
            serverData.bannerStyle !== 'nebula' ||
            serverData.verificationLevel !== 'low' ||
            serverData.defaultNotifications !== 'mentions'
          ) {
            upgradeBatch.update(officialRef, {
              boostLevel: Math.max(3, serverData.boostLevel || 3),
              bannerStyle: 'nebula',
              verificationLevel: 'low',
              defaultNotifications: 'mentions',
              description: officialDesc,
              updatedAt: now,
            });
            hasUpgrades = true;
          }

          const infoCat = catMap.get('cat-bilgilendirme');
          if (!infoCat) {
            upgradeBatch.set(doc(db, 'servers', officialServerId, 'categories', 'cat-bilgilendirme'), {
              id: 'cat-bilgilendirme',
              serverId: officialServerId,
              name: 'Bilgilendirme',
              position: 0,
              createdAt: now,
            });
            hasUpgrades = true;
          } else if (infoCat.name !== 'Bilgilendirme' || infoCat.position !== 0) {
            upgradeBatch.update(doc(db, 'servers', officialServerId, 'categories', 'cat-bilgilendirme'), {
              name: 'Bilgilendirme',
              position: 0,
            });
            hasUpgrades = true;
          }

          const genelCat = catMap.get('cat-genel-alan');
          if (!genelCat) {
            upgradeBatch.set(doc(db, 'servers', officialServerId, 'categories', 'cat-genel-alan'), {
              id: 'cat-genel-alan',
              serverId: officialServerId,
              name: 'Topluluk Alanı',
              position: 1,
              createdAt: now,
            });
            hasUpgrades = true;
          } else if (genelCat.name === 'Genel Alan' || genelCat.position !== 1) {
            upgradeBatch.update(doc(db, 'servers', officialServerId, 'categories', 'cat-genel-alan'), {
              name: 'Topluluk Alanı',
              position: 1,
            });
            hasUpgrades = true;
          }

          if (!catMap.has('cat-ses-sahne')) {
            upgradeBatch.set(doc(db, 'servers', officialServerId, 'categories', 'cat-ses-sahne'), {
              id: 'cat-ses-sahne',
              serverId: officialServerId,
              name: 'Ses ve Sahne',
              position: 2,
              createdAt: now,
            });
            hasUpgrades = true;
          }

          const missingChannels: Array<{
            id: string;
            categoryId: string;
            name: string;
            topic: string;
            type: OrbitChannelType;
            position: number;
          }> = [
            {
              id: 'ch-kurallar',
              categoryId: 'cat-bilgilendirme',
              name: 'kurallar',
              topic: 'Orbit Resmi Topluluğu davranış kuralları ve güvenlik ilkeleri.',
              type: 'rules',
              position: 0,
            },
            {
              id: 'ch-duyurular',
              categoryId: 'cat-bilgilendirme',
              name: 'duyurular',
              topic: 'Resmi Orbit sürüm notları, yenilikler ve sistem duyuruları.',
              type: 'announcement',
              position: 1,
            },
            {
              id: 'ch-geri-bildirim',
              categoryId: 'cat-genel-alan',
              name: 'geri-bildirim',
              topic: 'Özellik istekleri, öneriler ve hata bildirimleri için forum başlıkları.',
              type: 'forum',
              position: 1,
            },
            {
              id: 'ch-medya-vitrin',
              categoryId: 'cat-genel-alan',
              name: 'medya-vitrin',
              topic: 'Topluluk ekran görüntüleri, tasarımlar ve yaratıcı paylaşımlar.',
              type: 'media',
              position: 2,
            },
            {
              id: 'ch-topluluk-sahnesi',
              categoryId: 'cat-ses-sahne',
              name: 'Topluluk Sahnesi',
              topic: 'Canlı yayınlar, topluluk buluşmaları ve soru-cevap etkinlikleri.',
              type: 'voice',
              position: 1,
            },
          ];

          for (const chDef of missingChannels) {
            if (!chIds.has(chDef.id)) {
              upgradeBatch.set(doc(db, 'servers', officialServerId, 'channels', chDef.id), {
                id: chDef.id,
                serverId: officialServerId,
                categoryId: chDef.categoryId,
                name: chDef.name,
                topic: chDef.topic,
                type: chDef.type,
                position: chDef.position,
                isPrivate: false,
                createdBy: profile.uid,
                createdAt: now,
                updatedAt: now,
              });
              hasUpgrades = true;
            }
          }

          if (!roleIds.has('role-founder')) {
            upgradeBatch.set(doc(db, 'servers', officialServerId, 'roles', 'role-founder'), {
              id: 'role-founder',
              serverId: officialServerId,
              name: 'Kurucu Beta',
              color: '#818CF8',
              position: 4,
              permissions: DEFAULT_EVERYONE_PERMISSIONS,
              mentionable: true,
              hoist: true,
              isDefault: false,
              createdAt: now,
              updatedAt: now,
            });
            hasUpgrades = true;
          }

          if (!roleIds.has('role-mod')) {
            upgradeBatch.set(doc(db, 'servers', officialServerId, 'roles', 'role-mod'), {
              id: 'role-mod',
              serverId: officialServerId,
              name: 'Moderatör',
              color: '#34D399',
              position: 7,
              permissions: [
                ...DEFAULT_EVERYONE_PERMISSIONS,
                'manageMessages',
                'pinMessages',
                'deleteMessages',
                'kickMembers',
                'manageInvites',
              ],
              mentionable: true,
              hoist: true,
              isDefault: false,
              createdAt: now,
              updatedAt: now,
            });
            hasUpgrades = true;
          }

          for (const rDoc of roleSnap.docs) {
            if (rDoc.id !== 'role-everyone' && rDoc.id !== 'role-founder' && rDoc.id !== 'role-mod') {
              continue;
            }
            const rData = rDoc.data() as {
              permissions?: string[];
              createdAt?: { toMillis?: () => number };
              updatedAt?: { toMillis?: () => number };
            };
            const perms = Array.isArray(rData.permissions) ? rData.permissions : [];
            const isUntouchedSeededRole =
              !rData.updatedAt ||
              (typeof rData.createdAt?.toMillis === 'function' &&
                typeof rData.updatedAt?.toMillis === 'function' &&
                Math.abs(rData.createdAt.toMillis() - rData.updatedAt.toMillis()) < 1000);
            if (isUntouchedSeededRole && !perms.includes('shareScreen')) {
              upgradeBatch.update(doc(db, 'servers', officialServerId, 'roles', rDoc.id), {
                permissions: Array.from(new Set([...perms, 'shareScreen'])),
                updatedAt: now,
              });
              hasUpgrades = true;
            }
          }

          if (!rulesMsgSnap.exists()) {
            upgradeBatch.set(
              doc(db, 'servers', officialServerId, 'channels', 'ch-kurallar', 'messages', 'msg-bot-rules'),
              {
                id: 'msg-bot-rules',
                serverId: officialServerId,
                channelId: 'ch-kurallar',
                authorUid: profile.uid,
                authorName: 'Orbit Bot',
                authorUsername: 'orbit_bot',
                authorAvatarId: 'acoustics',
                content: [
                  '**Orbit Resmi Topluluğu · Temel Kurallar**',
                  '1. Saygılı iletişim: Hakaret, taciz, nefret söylemi ve hedef göstermeye izin verilmez.',
                  '2. Temiz akış: Spam, flood, izinsiz reklam ve doğrulanmamış davet bağlantıları yasaktır.',
                  '3. Kanal düzeni: Sohbetleri ilgili kanallarda sürdür; spoiler içeren görselleri işaretle.',
                  '4. Güvenlik: Hesap bilgilerini paylaşma; şüpheli durumları mesaj menüsünden bildir.',
                ].join('\n'),
                pinned: true,
                isSpoiler: false,
                reactions: { '✅': 4, '🛡️': 2 },
                createdAt: now,
                updatedAt: now,
              }
            );
            hasUpgrades = true;
          }

          if (!annMsgSnap.exists()) {
            upgradeBatch.set(
              doc(db, 'servers', officialServerId, 'channels', 'ch-duyurular', 'messages', 'msg-bot-announce'),
              {
                id: 'msg-bot-announce',
                serverId: officialServerId,
                channelId: 'ch-duyurular',
                authorUid: profile.uid,
                authorName: 'Orbit Bot',
                authorUsername: 'orbit_bot',
                authorAvatarId: 'acoustics',
                content: [
                  '**Orbit Resmi Sunucusu & Orbit Bot Yayında!**',
                  'Onaylı Resmi Orbit Topluluğu artık profesyonel kanal yapısı, canlı WebRTC ses/görüntü odaları ve etkileşimli **Orbit Bot** komutlarıyla hazır.',
                  'Komutları görmek için herhangi bir metin kanalında `/yardim` yazabilirsin.',
                ].join('\n'),
                pinned: true,
                isSpoiler: false,
                reactions: { '🚀': 5, '🪐': 3 },
                createdAt: now,
                updatedAt: now,
              }
            );
            hasUpgrades = true;
          }

          if (hasUpgrades) {
            await upgradeBatch.commit();
          }
        } catch (upgradeErr) {
          console.warn('Official server structure reconciliation skipped:', upgradeErr);
        }
      }
    }

    // Seed discoverable community showcase (TEST Squadron) for Invite Preview & Explore if missing
    try {
      const sqRef = doc(db, 'servers', squadronServerId);
      const sqSnap = await getDoc(sqRef);
      if (!sqSnap.exists()) {
        const batch = writeBatch(db);
        batch.set(sqRef, {
          id: squadronServerId,
          name: 'TEST Squadron',
          initials: 'TS',
          iconColor: 'from-amber-400 to-yellow-600',
          template: 'gaming',
          ownerUid: profile.uid,
          isDiscoverable: true,
          isVerified: true,
          boostLevel: 3,
          memberCount: 42426,
          onlineCount: 3245,
          description: 'Orbit resmi topluluk vitrini, etkinlik uçuşları ve oyuncu buluşmaları.',
          inviteCode: 'TESTSQUAD',
          createdAt: now,
          updatedAt: now,
        });
        batch.set(doc(db, 'invites', 'TESTSQUAD'), {
          code: 'TESTSQUAD',
          serverId: squadronServerId,
          serverName: 'TEST Squadron',
          serverInitials: 'TS',
          iconColor: 'from-amber-400 to-yellow-600',
          template: 'gaming',
          verified: true,
          onlineCount: 3245,
          memberCount: 42426,
          createdBy: profile.uid,
          createdAt: now,
        });
        batch.set(doc(db, 'servers', squadronServerId, 'categories', 'cat-ts-main'), {
          id: 'cat-ts-main',
          serverId: squadronServerId,
          name: 'Filo Merkezi',
          position: 0,
          createdAt: now,
        });
        batch.set(doc(db, 'servers', squadronServerId, 'channels', 'ch-ts-lobi'), {
          id: 'ch-ts-lobi',
          serverId: squadronServerId,
          categoryId: 'cat-ts-main',
          name: 'filo-sohbet',
          topic: 'TEST Squadron hoş geldin sohbet kanalı.',
          type: 'text',
          position: 0,
          isPrivate: false,
          createdBy: profile.uid,
          createdAt: now,
          updatedAt: now,
        });
        batch.set(doc(db, 'servers', squadronServerId, 'channels', 'ch-ts-ses'), {
          id: 'ch-ts-ses',
          serverId: squadronServerId,
          categoryId: 'cat-ts-main',
          name: 'Operasyon Odası',
          topic: 'Topluluk ses kanalı.',
          type: 'voice',
          position: 1,
          isPrivate: false,
          createdBy: profile.uid,
          createdAt: now,
          updatedAt: now,
        });
        await batch.commit();
      }
    } catch (sqErr) {
      console.warn('Discovery showcase seed skipped:', sqErr);
    }

    // Register Beta Badge Holder & increment live cohort stats once per UID
    try {
      const statsRef = doc(db, 'orbitStats', 'beta');
      const holderRef = doc(db, 'orbitStats', 'beta', 'holders', profile.uid);
      const [statsSnap, holderSnap] = await Promise.all([getDoc(statsRef), getDoc(holderRef)]);
      if (!holderSnap.exists()) {
        const cohort = profile.betaCohort || 'open_beta';
        const batch = writeBatch(db);
        batch.set(holderRef, {
          uid: profile.uid,
          username: profile.username,
          displayName: profile.displayName,
          avatarId: profile.avatarId,
          betaCohort: cohort,
          awardedAt: now,
        });
        if (!statsSnap.exists()) {
          batch.set(statsRef, {
            id: 'beta',
            totalUsers: 1,
            foundingBetaCount: cohort === 'founding_beta' ? 1 : 0,
            openBetaCount: cohort === 'open_beta' ? 1 : 0,
            updatedAt: now,
          });
        } else {
          batch.update(statsRef, {
            totalUsers: increment(1),
            ...(cohort === 'founding_beta'
              ? { foundingBetaCount: increment(1) }
              : { openBetaCount: increment(1) }),
            updatedAt: now,
          });
        }
        await batch.commit();
      }
    } catch (statsErr) {
      console.warn('Beta cohort stats sync skipped:', statsErr);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `servers/${officialServerId}`);
  }
}

export async function createOrbitServerWithTemplate(input: {
  profile: UserPublicProfile;
  name: string;
  template: OrbitServerTemplateId;
  isDiscoverable?: boolean;
  iconUrl?: string;
  bannerStyle?: string;
  bannerUrl?: string;
}): Promise<string> {
  const ts = Date.now();
  const serverId = `srv-${ts}-${Math.random().toString(36).slice(2, 7)}`;
  const inviteCode = `ORB${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
  const preset = getServerTemplatePreset(input.template);
  const rawClean = input.name.trim().slice(0, 48);
  const cleanName = rawClean.length >= 2 ? rawClean : 'Yeni Orbit Sunucusu';
  const initials = buildServerInitials(cleanName);
  const cleanIconUrl = sanitizeRuleSafeImageUrl(input.iconUrl, 180000);
  const cleanBannerUrl = sanitizeRuleSafeImageUrl(input.bannerUrl, 220000);
  const cleanBannerStyle = input.bannerStyle ? input.bannerStyle.slice(0, 32) : 'nebula';
  const safeDisplayName = resolveSafeMemberDisplayName(input.profile);
  const safeCustomAvatarUrl = sanitizeRuleSafeImageUrl(input.profile.customAvatarUrl, 180000);

  const commitServerBatch = async (includeExtendedFields: boolean) => {
    const now = serverTimestamp();
    const batch = writeBatch(db);
    const serverRef = doc(db, 'servers', serverId);

    batch.set(serverRef, {
      id: serverId,
      name: cleanName,
      initials,
      iconColor: preset.color,
      ...(includeExtendedFields && cleanIconUrl ? { iconUrl: cleanIconUrl } : {}),
      ...(includeExtendedFields ? { bannerStyle: cleanBannerStyle } : {}),
      ...(includeExtendedFields && cleanBannerUrl ? { bannerUrl: cleanBannerUrl } : {}),
      template: input.template,
      ownerUid: input.profile.uid,
      isDiscoverable: Boolean(input.isDiscoverable),
      isVerified: false,
      ...(includeExtendedFields
        ? { verificationLevel: 'low', defaultNotifications: 'all' }
        : {}),
      boostLevel: 0,
      memberCount: 1,
      onlineCount: 1,
      description: `${cleanName} topluluk alanı.`.slice(0, 240),
      inviteCode,
      createdAt: now,
      updatedAt: now,
    });

    batch.set(doc(db, 'invites', inviteCode), {
      code: inviteCode,
      serverId,
      serverName: cleanName,
      serverInitials: initials,
      iconColor: preset.color,
      ...(includeExtendedFields && cleanIconUrl ? { iconUrl: cleanIconUrl } : {}),
      ...(includeExtendedFields ? { bannerStyle: cleanBannerStyle } : {}),
      ...(includeExtendedFields && cleanBannerUrl ? { bannerUrl: cleanBannerUrl } : {}),
      template: input.template,
      verified: false,
      onlineCount: 1,
      memberCount: 1,
      createdBy: input.profile.uid,
      createdAt: now,
    });

    batch.set(doc(db, 'servers', serverId, 'members', input.profile.uid), {
      uid: input.profile.uid,
      serverId,
      username: input.profile.username,
      displayName: safeDisplayName,
      avatarId: input.profile.avatarId,
      customAvatarUrl: safeCustomAvatarUrl,
      avatarFrame: input.profile.avatarFrame || 'orbit_pulse',
      status: input.profile.status,
      role: 'owner',
      voiceChannelId: '',
      voiceMuted: false,
      voiceDeafened: false,
      joinedAt: now,
    });

    const catIds: string[] = [];
    preset.categories.forEach((catName, idx) => {
      const catId = `cat-${idx}-${ts}`;
      catIds.push(catId);
      batch.set(doc(db, 'servers', serverId, 'categories', catId), {
        id: catId,
        serverId,
        name: catName.slice(0, 48),
        position: idx,
        createdAt: now,
      });
    });

    let firstTextChannelId = '';
    preset.channels.forEach((ch, idx) => {
      const chId = `ch-${idx}-${ts}`;
      const chType = includeExtendedFields
        ? ch.type
        : ch.type === 'forum' || ch.type === 'media'
          ? 'text'
          : ch.type;
      if (!firstTextChannelId && chType !== 'voice') {
        firstTextChannelId = chId;
      }
      batch.set(doc(db, 'servers', serverId, 'channels', chId), {
        id: chId,
        serverId,
        categoryId: catIds[ch.catIdx] || catIds[0],
        name: ch.name.slice(0, 48),
        topic: ch.topic.slice(0, 1024),
        type: chType,
        position: idx,
        isPrivate: false,
        createdBy: input.profile.uid,
        createdAt: now,
        updatedAt: now,
      });
    });

    batch.set(doc(db, 'servers', serverId, 'roles', 'role-everyone'), {
      id: 'role-everyone',
      serverId,
      name: '@herkes',
      color: '#99AAB5',
      position: 0,
      permissions: DEFAULT_EVERYONE_PERMISSIONS,
      mentionable: false,
      hoist: false,
      isDefault: true,
      createdAt: now,
      updatedAt: now,
    });

    batch.set(doc(db, 'servers', serverId, 'roles', 'role-admin'), {
      id: 'role-admin',
      serverId,
      name: 'Yönetici',
      color: '#F59E0B',
      position: 10,
      permissions: ['administrator'],
      mentionable: true,
      hoist: true,
      isDefault: false,
      createdAt: now,
      updatedAt: now,
    });

    batch.set(doc(db, 'users', input.profile.uid, 'joinedServers', serverId), {
      uid: input.profile.uid,
      serverId,
      name: cleanName,
      initials,
      iconColor: preset.color,
      ...(includeExtendedFields && cleanIconUrl ? { iconUrl: cleanIconUrl } : {}),
      ...(includeExtendedFields ? { bannerStyle: cleanBannerStyle } : {}),
      ...(includeExtendedFields && cleanBannerUrl ? { bannerUrl: cleanBannerUrl } : {}),
      template: input.template,
      role: 'owner',
      isVerified: false,
      unreadCount: 0,
      muted: false,
      showAllChannels: true,
      hideMutedChannels: false,
      allowDms: true,
      allowMessageRequests: true,
      favoriteChannelIds: firstTextChannelId ? [firstTextChannelId] : [],
      joinedAt: now,
      updatedAt: now,
    });

    await batch.commit();
  };

  try {
    await commitServerBatch(true);
    return serverId;
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      try {
        await commitServerBatch(false);
        return serverId;
      } catch (fallbackError) {
        handleFirestoreError(fallbackError, OperationType.WRITE, `servers/${serverId}`);
      }
    }
    handleFirestoreError(error, OperationType.WRITE, `servers/${serverId}`);
  }
}

export async function fetchInvitePreview(rawCode: string): Promise<ServerInviteItem | null> {
  const clean = rawCode.trim().toUpperCase();
  if (!clean) return null;
  try {
    const snap = await getDoc(doc(db, 'invites', clean));
    if (snap.exists()) return snap.data() as ServerInviteItem;
    const altSnap = await getDoc(doc(db, 'invites', rawCode.trim()));
    return altSnap.exists() ? (altSnap.data() as ServerInviteItem) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `invites/${clean}`);
  }
}

export async function createServerInviteWithOptions(input: {
  server: OrbitServer;
  createdBy: string;
  expiresInHours?: number; // 0 or undefined = unlimited
  maxUses?: number; // 0 or undefined = unlimited
}): Promise<ServerInviteItem> {
  const code = `ORB${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
  const expiresAtMs =
    input.expiresInHours && input.expiresInHours > 0
      ? Date.now() + input.expiresInHours * 3600 * 1000
      : 0;
  const maxUses = input.maxUses && input.maxUses > 0 ? Math.round(input.maxUses) : 0;
  const cleanIconUrl = sanitizeRuleSafeImageUrl(input.server.iconUrl, 180000);
  const cleanBannerUrl = sanitizeRuleSafeImageUrl(input.server.bannerUrl, 220000);
  const safeOnlineCount = Math.max(0, Math.round(input.server.onlineCount || 0));
  const safeMemberCount = Math.max(1, Math.round(input.server.memberCount || 1));

  const buildPayload = (includeExtendedFields: boolean) => ({
    code,
    serverId: input.server.id,
    serverName: input.server.name.trim().slice(0, 48) || 'Orbit Sunucusu',
    serverInitials: input.server.initials.slice(0, 4) || 'OR',
    iconColor: input.server.iconColor,
    ...(includeExtendedFields && cleanIconUrl ? { iconUrl: cleanIconUrl } : {}),
    ...(includeExtendedFields && input.server.bannerStyle
      ? { bannerStyle: input.server.bannerStyle.slice(0, 32) }
      : {}),
    ...(includeExtendedFields && cleanBannerUrl ? { bannerUrl: cleanBannerUrl } : {}),
    template: input.server.template,
    verified: Boolean(input.server.isVerified),
    onlineCount: safeOnlineCount,
    memberCount: safeMemberCount,
    expiresAtMs,
    maxUses,
    usesCount: 0,
    createdBy: input.createdBy,
    createdAt: serverTimestamp(),
  });

  const commitInvite = async (includeExtendedFields: boolean) => {
    const payload = buildPayload(includeExtendedFields);
    const batch = writeBatch(db);
    batch.set(doc(db, 'invites', code), payload);
    batch.set(doc(db, 'servers', input.server.id, 'invites', code), payload);
    await batch.commit();
    return payload as unknown as ServerInviteItem;
  };

  try {
    return await commitInvite(true);
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      try {
        return await commitInvite(false);
      } catch (fallbackErr) {
        handleFirestoreError(
          fallbackErr,
          OperationType.CREATE,
          `servers/${input.server.id}/invites/${code}`
        );
      }
    }
    handleFirestoreError(error, OperationType.CREATE, `servers/${input.server.id}/invites/${code}`);
  }
}

export async function revokeServerInvite(serverId: string, code: string): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'invites', code));
  batch.delete(doc(db, 'servers', serverId, 'invites', code));
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `servers/${serverId}/invites/${code}`);
  }
}

export async function createServerEmoji(input: {
  serverId: string;
  name: string;
  imageUrl: string;
  createdBy: string;
}): Promise<string> {
  const id = `emo-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
  const path = `servers/${input.serverId}/emojis/${id}`;
  try {
    await setDoc(doc(db, 'servers', input.serverId, 'emojis', id), {
      id,
      serverId: input.serverId,
      name: input.name.trim().toLowerCase().slice(0, 24),
      imageUrl: input.imageUrl.trim().slice(0, 160000),
      createdBy: input.createdBy,
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateServerEmoji(
  serverId: string,
  emojiId: string,
  name: string
): Promise<void> {
  const path = `servers/${serverId}/emojis/${emojiId}`;
  try {
    await updateDoc(doc(db, 'servers', serverId, 'emojis', emojiId), {
      name: name.trim().toLowerCase().slice(0, 24),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteServerEmoji(serverId: string, emojiId: string): Promise<void> {
  const path = `servers/${serverId}/emojis/${emojiId}`;
  try {
    await deleteDoc(doc(db, 'servers', serverId, 'emojis', emojiId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function boostServerWithOrbs(input: {
  serverId: string;
  uid: string;
  currentOrbs: number;
  currentBoostLevel: number;
  isNova?: boolean;
}): Promise<{ nextBoostLevel: number; nextOrbsBalance: number; cost: number }> {
  const cost = input.isNova ? 250 : 500;
  if (input.currentBoostLevel >= 10) {
    throw new Error('Bu sunucu maksimum Takviye seviyesine (Seviye 10) ulaşmış durumda.');
  }
  if (input.currentOrbs < cost) {
    throw new Error(`Takviye için ${cost} ORBS gerekiyor (Mevcut: ${input.currentOrbs} ORBS).`);
  }
  const nextBoostLevel = Math.min(10, Math.max(0, Math.round(input.currentBoostLevel)) + 1);
  const nextOrbsBalance = Math.max(0, input.currentOrbs - cost);
  const now = serverTimestamp();
  const batch = writeBatch(db);
  batch.update(doc(db, 'servers', input.serverId), {
    boostLevel: nextBoostLevel,
    updatedAt: now,
  });
  batch.update(doc(db, 'users', input.uid), {
    orbsBalance: nextOrbsBalance,
    updatedAt: now,
  });
  try {
    await batch.commit();
    return { nextBoostLevel, nextOrbsBalance, cost };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `servers/${input.serverId}`);
  }
}

export async function joinServerViaInvite(
  profile: UserPublicProfile,
  invite: ServerInviteItem
): Promise<void> {
  const statusCheck = isInviteUsable(invite);
  if (!statusCheck.usable) {
    throw new Error(statusCheck.reason || 'Bu davet bağlantısı artık geçerli değil.');
  }

  const memberRef = doc(db, 'servers', invite.serverId, 'members', profile.uid);
  const existing = await getDoc(memberRef);
  if (existing.exists()) return;

  const safeDisplayName = resolveSafeMemberDisplayName(profile);
  const safeAvatarUrl = sanitizeRuleSafeImageUrl(profile.customAvatarUrl, 180000);
  const safeInviteIconUrl = sanitizeRuleSafeImageUrl(invite.iconUrl, 180000);
  const safeInviteBannerUrl = sanitizeRuleSafeImageUrl(invite.bannerUrl, 220000);

  let hasServerInviteDoc = false;
  if (invite.code) {
    const srvInviteSnap = await getDoc(
      doc(db, 'servers', invite.serverId, 'invites', invite.code)
    );
    hasServerInviteDoc = srvInviteSnap.exists();
  }

  const commitJoin = async (includeExtendedFields: boolean) => {
    const now = serverTimestamp();
    const batch = writeBatch(db);
    batch.set(memberRef, {
      uid: profile.uid,
      serverId: invite.serverId,
      username: profile.username,
      displayName: safeDisplayName,
      avatarId: profile.avatarId,
      customAvatarUrl: safeAvatarUrl,
      avatarFrame: profile.avatarFrame || 'orbit_pulse',
      status: profile.status,
      role: 'member',
      voiceChannelId: '',
      voiceMuted: false,
      voiceDeafened: false,
      joinedAt: now,
    });

    batch.set(doc(db, 'users', profile.uid, 'joinedServers', invite.serverId), {
      uid: profile.uid,
      serverId: invite.serverId,
      name: invite.serverName.trim().slice(0, 48) || 'Orbit Sunucusu',
      initials: invite.serverInitials.slice(0, 4) || 'OR',
      iconColor: invite.iconColor,
      ...(includeExtendedFields && safeInviteIconUrl ? { iconUrl: safeInviteIconUrl } : {}),
      ...(includeExtendedFields && invite.bannerStyle
        ? { bannerStyle: invite.bannerStyle.slice(0, 32) }
        : {}),
      ...(includeExtendedFields && safeInviteBannerUrl ? { bannerUrl: safeInviteBannerUrl } : {}),
      template: invite.template,
      role: 'member',
      isVerified: Boolean(invite.verified),
      unreadCount: 0,
      muted: false,
      showAllChannels: true,
      hideMutedChannels: false,
      allowDms: true,
      allowMessageRequests: true,
      favoriteChannelIds: [],
      joinedAt: now,
      updatedAt: now,
    });

    batch.update(doc(db, 'servers', invite.serverId), {
      memberCount: increment(1),
      onlineCount: increment(1),
      updatedAt: now,
    });

    if (invite.code) {
      batch.update(doc(db, 'invites', invite.code), {
        usesCount: increment(1),
        memberCount: increment(1),
        onlineCount: increment(1),
      });
      if (hasServerInviteDoc) {
        batch.update(doc(db, 'servers', invite.serverId, 'invites', invite.code), {
          usesCount: increment(1),
          memberCount: increment(1),
          onlineCount: increment(1),
        });
      }
    }

    await batch.commit();
  };

  try {
    await commitJoin(true);
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      try {
        await commitJoin(false);
        return;
      } catch (fallbackErr) {
        handleFirestoreError(
          fallbackErr,
          OperationType.WRITE,
          `servers/${invite.serverId}/members/${profile.uid}`
        );
      }
    }
    handleFirestoreError(error, OperationType.WRITE, `servers/${invite.serverId}/members/${profile.uid}`);
  }
}

export async function createServerCategory(input: {
  serverId: string;
  name: string;
  position: number;
}): Promise<void> {
  const id = `cat-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
  try {
    await setDoc(doc(db, 'servers', input.serverId, 'categories', id), {
      id,
      serverId: input.serverId,
      name: input.name.trim(),
      position: input.position,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `servers/${input.serverId}/categories/${id}`);
  }
}

export async function createServerChannel(input: {
  serverId: string;
  categoryId: string;
  name: string;
  type: OrbitChannelType;
  topic: string;
  position: number;
  isPrivate: boolean;
  createdBy: string;
}): Promise<string> {
  const id = `ch-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
  const now = serverTimestamp();
  try {
    await setDoc(doc(db, 'servers', input.serverId, 'channels', id), {
      id,
      serverId: input.serverId,
      categoryId: input.categoryId,
      name: input.name.trim().slice(0, 48),
      topic: input.topic.trim().slice(0, 1024),
      type: input.type,
      position: input.position,
      isPrivate: input.isPrivate,
      createdBy: input.createdBy,
      createdAt: now,
      updatedAt: now,
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `servers/${input.serverId}/channels/${id}`);
  }
}

export async function updateServerChannelSettings(input: {
  serverId: string;
  channelId: string;
  name: string;
  topic: string;
  categoryId: string;
  isPrivate: boolean;
  type?: OrbitChannelType;
  slowmodeSeconds?: number;
  threadAutoArchiveMinutes?: number;
  permissionOverrides?: Record<string, ChannelPermissionOverride>;
}): Promise<void> {
  const path = `servers/${input.serverId}/channels/${input.channelId}`;
  try {
    await updateDoc(doc(db, 'servers', input.serverId, 'channels', input.channelId), {
      name: input.name.trim(),
      topic: input.topic.trim().slice(0, 1024),
      categoryId: input.categoryId,
      isPrivate: input.isPrivate,
      ...(input.type !== undefined ? { type: input.type } : {}),
      ...(input.slowmodeSeconds !== undefined
        ? { slowmodeSeconds: Math.max(0, Math.min(3600, Math.round(input.slowmodeSeconds))) }
        : {}),
      ...(input.threadAutoArchiveMinutes !== undefined
        ? { threadAutoArchiveMinutes: Math.max(60, Math.min(10080, Math.round(input.threadAutoArchiveMinutes))) }
        : {}),
      ...(input.permissionOverrides !== undefined
        ? { permissionOverrides: input.permissionOverrides }
        : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function duplicateServerChannel(input: {
  serverId: string;
  sourceChannel: {
    name: string;
    topic: string;
    type: OrbitChannelType;
    categoryId: string;
    isPrivate: boolean;
    slowmodeSeconds?: number;
    threadAutoArchiveMinutes?: number;
    permissionOverrides?: Record<string, ChannelPermissionOverride>;
  };
  position: number;
  createdBy: string;
}): Promise<string> {
  const id = `ch-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
  const now = serverTimestamp();
  const copyName = `${input.sourceChannel.name}-kopya`.slice(0, 48);
  const path = `servers/${input.serverId}/channels/${id}`;
  try {
    await setDoc(doc(db, 'servers', input.serverId, 'channels', id), {
      id,
      serverId: input.serverId,
      categoryId: input.sourceChannel.categoryId,
      name: copyName,
      topic: input.sourceChannel.topic || '',
      type: input.sourceChannel.type,
      position: input.position,
      isPrivate: input.sourceChannel.isPrivate,
      ...(input.sourceChannel.slowmodeSeconds !== undefined
        ? { slowmodeSeconds: input.sourceChannel.slowmodeSeconds }
        : {}),
      ...(input.sourceChannel.threadAutoArchiveMinutes !== undefined
        ? { threadAutoArchiveMinutes: input.sourceChannel.threadAutoArchiveMinutes }
        : {}),
      ...(input.sourceChannel.permissionOverrides !== undefined
        ? { permissionOverrides: input.sourceChannel.permissionOverrides }
        : {}),
      createdBy: input.createdBy,
      createdAt: now,
      updatedAt: now,
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateServerCategorySettings(input: {
  serverId: string;
  categoryId: string;
  name?: string;
  position?: number;
  permissionOverrides?: Record<string, ChannelPermissionOverride>;
}): Promise<void> {
  const path = `servers/${input.serverId}/categories/${input.categoryId}`;
  try {
    await updateDoc(doc(db, 'servers', input.serverId, 'categories', input.categoryId), {
      ...(input.name !== undefined ? { name: input.name.trim().slice(0, 48) } : {}),
      ...(input.position !== undefined ? { position: input.position } : {}),
      ...(input.permissionOverrides !== undefined
        ? { permissionOverrides: input.permissionOverrides }
        : {}),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateChannelPermissionOverrides(input: {
  serverId: string;
  channelId: string;
  isPrivate: boolean;
  permissionOverrides: Record<string, ChannelPermissionOverride>;
}): Promise<void> {
  const path = `servers/${input.serverId}/channels/${input.channelId}`;
  try {
    await updateDoc(doc(db, 'servers', input.serverId, 'channels', input.channelId), {
      isPrivate: input.isPrivate,
      permissionOverrides: input.permissionOverrides,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function ensureDefaultServerRoles(serverId: string): Promise<void> {
  const everyoneRef = doc(db, 'servers', serverId, 'roles', 'role-everyone');
  const adminRef = doc(db, 'servers', serverId, 'roles', 'role-admin');
  try {
    const [everyoneSnap, adminSnap] = await Promise.all([getDoc(everyoneRef), getDoc(adminRef)]);
    if (everyoneSnap.exists() && adminSnap.exists()) return;
    const now = serverTimestamp();
    const batch = writeBatch(db);
    if (!everyoneSnap.exists()) {
      batch.set(everyoneRef, {
        id: 'role-everyone',
        serverId,
        name: '@herkes',
        color: '#99AAB5',
        position: 0,
        permissions: DEFAULT_EVERYONE_PERMISSIONS,
        mentionable: false,
        hoist: false,
        isDefault: true,
        createdAt: now,
        updatedAt: now,
      });
    }
    if (!adminSnap.exists()) {
      batch.set(adminRef, {
        id: 'role-admin',
        serverId,
        name: 'Yönetici',
        color: '#F59E0B',
        position: 10,
        permissions: ['administrator'],
        mentionable: true,
        hoist: true,
        isDefault: false,
        createdAt: now,
        updatedAt: now,
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `servers/${serverId}/roles`);
  }
}

export async function createServerRole(input: {
  serverId: string;
  name: string;
  color: string;
  position: number;
  permissions: OrbitPermissionKey[];
  mentionable: boolean;
  hoist: boolean;
}): Promise<string> {
  const roleId = `role-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
  const now = serverTimestamp();
  const path = `servers/${input.serverId}/roles/${roleId}`;
  try {
    await setDoc(doc(db, 'servers', input.serverId, 'roles', roleId), {
      id: roleId,
      serverId: input.serverId,
      name: input.name.trim().slice(0, 32),
      color: input.color,
      position: Math.max(1, Math.min(499, Math.round(input.position))),
      permissions: input.permissions,
      mentionable: input.mentionable,
      hoist: input.hoist,
      isDefault: false,
      createdAt: now,
      updatedAt: now,
    });
    return roleId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateServerRole(input: {
  serverId: string;
  roleId: string;
  name: string;
  color: string;
  position: number;
  permissions: OrbitPermissionKey[];
  mentionable: boolean;
  hoist: boolean;
}): Promise<void> {
  const path = `servers/${input.serverId}/roles/${input.roleId}`;
  try {
    await updateDoc(doc(db, 'servers', input.serverId, 'roles', input.roleId), {
      name: input.name.trim().slice(0, 32),
      color: input.color,
      position: Math.max(0, Math.min(500, Math.round(input.position))),
      permissions: input.permissions,
      mentionable: input.mentionable,
      hoist: input.hoist,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteServerRole(serverId: string, roleId: string): Promise<void> {
  const path = `servers/${serverId}/roles/${roleId}`;
  try {
    await deleteDoc(doc(db, 'servers', serverId, 'roles', roleId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function assignMemberRoles(input: {
  serverId: string;
  targetUid: string;
  roleIds: string[];
  allRoles: ServerRoleItem[];
  isTargetOwner: boolean;
}): Promise<void> {
  const path = `servers/${input.serverId}/members/${input.targetUid}`;
  const cleanIds = Array.from(new Set(input.roleIds)).filter((id) => id !== 'role-everyone').slice(0, 20);
  const assignedRoles = input.allRoles.filter((r) => cleanIds.includes(r.id));
  const hasAdminPowers = assignedRoles.some((r) =>
    r.permissions.some((p) =>
      p === 'administrator' || p === 'manageRoles' || p === 'manageServer' || p === 'manageChannels'
    )
  );
  const nextLegacyRole: 'admin' | 'member' = hasAdminPowers ? 'admin' : 'member';
  try {
    await updateDoc(doc(db, 'servers', input.serverId, 'members', input.targetUid), {
      roleIds: cleanIds,
      ...(input.isTargetOwner ? {} : { role: nextLegacyRole }),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteServerChannel(serverId: string, channelId: string): Promise<void> {
  const path = `servers/${serverId}/channels/${channelId}`;
  try {
    await deleteDoc(doc(db, 'servers', serverId, 'channels', channelId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createServerEvent(input: {
  serverId: string;
  title: string;
  description: string;
  locationLabel: string;
  startsAtLabel: string;
  createdBy: string;
  notificationContext?: {
    serverName?: string;
    senderProfile?: UserPublicProfile;
    memberUids?: string[];
  };
}): Promise<void> {
  const id = `evt-${Date.now()}`;
  const cleanTitle = input.title.trim();
  const cleanLocation = input.locationLabel.trim();
  const cleanStartsAt = input.startsAtLabel.trim();
  try {
    await setDoc(doc(db, 'servers', input.serverId, 'events', id), {
      id,
      serverId: input.serverId,
      title: cleanTitle,
      description: input.description.trim(),
      locationLabel: cleanLocation,
      startsAtLabel: cleanStartsAt,
      createdBy: input.createdBy,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `servers/${input.serverId}/events/${id}`);
  }

  const ctx = input.notificationContext;
  if (ctx?.senderProfile) {
    void (async () => {
      try {
        let recipientUids = ctx.memberUids;
        if (!recipientUids || recipientUids.length === 0) {
          const snap = await getDocs(query(collection(db, 'servers', input.serverId, 'members'), limit(100)));
          recipientUids = snap.docs.map((d) => d.id);
        }
        const drafts: NotificationEmitDraft[] = recipientUids
          .filter((uid) => uid && uid !== ctx.senderProfile!.uid)
          .slice(0, 100)
          .map((recipientUid) => ({
            recipientUid,
            type: 'event',
            title: `${ctx.serverName || 'Sunucu'} · Yeni Etkinlik`,
            body: `${cleanTitle} (${cleanStartsAt || cleanLocation || 'Yakında'})`,
            dedupeParts: [id, recipientUid],
            serverId: input.serverId,
            serverName: ctx.serverName,
          }));
        await dispatchNotifications(ctx.senderProfile!, drafts);
      } catch {
        // Never disrupt event creation if notification fanout fails
      }
    })();
  }
}

export async function updateJoinedServerPrefs(
  uid: string,
  serverId: string,
  updates: {
    unreadCount?: number;
    muted?: boolean;
    showAllChannels?: boolean;
    hideMutedChannels?: boolean;
    allowDms?: boolean;
    allowMessageRequests?: boolean;
    favoriteChannelIds?: string[];
    pinnedChannelIds?: string[];
    mutedChannelIds?: string[];
    channelNotifications?: Record<string, 'all' | 'mentions' | 'muted'>;
  }
): Promise<void> {
  const path = `users/${uid}/joinedServers/${serverId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'joinedServers', serverId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateOrbitServerSettings(input: {
  serverId: string;
  ownerUid?: string;
  name: string;
  description: string;
  isDiscoverable: boolean;
  iconColor?: string;
  iconUrl?: string;
  bannerStyle?: string;
  bannerUrl?: string;
  verificationLevel?: 'none' | 'low' | 'medium' | 'high';
  defaultNotifications?: 'all' | 'mentions';
}): Promise<void> {
  const path = `servers/${input.serverId}`;
  const rawName = input.name.trim().slice(0, 48);
  const cleanName = rawName.length >= 2 ? rawName : 'Orbit Sunucusu';
  const initials = buildServerInitials(cleanName);
  const cleanIconUrl =
    input.iconUrl !== undefined ? sanitizeRuleSafeImageUrl(input.iconUrl, 180000) : undefined;
  const cleanBannerUrl =
    input.bannerUrl !== undefined ? sanitizeRuleSafeImageUrl(input.bannerUrl, 220000) : undefined;

  const commitSettings = async (includeExtendedFields: boolean) => {
    const now = serverTimestamp();
    const batch = writeBatch(db);
    batch.update(doc(db, 'servers', input.serverId), {
      name: cleanName,
      initials,
      ...(input.iconColor ? { iconColor: input.iconColor } : {}),
      ...(includeExtendedFields && cleanIconUrl !== undefined ? { iconUrl: cleanIconUrl } : {}),
      ...(includeExtendedFields && input.bannerStyle !== undefined
        ? { bannerStyle: input.bannerStyle.slice(0, 32) }
        : {}),
      ...(includeExtendedFields && cleanBannerUrl !== undefined
        ? { bannerUrl: cleanBannerUrl }
        : {}),
      ...(includeExtendedFields && input.verificationLevel !== undefined
        ? { verificationLevel: input.verificationLevel }
        : {}),
      ...(includeExtendedFields && input.defaultNotifications !== undefined
        ? { defaultNotifications: input.defaultNotifications }
        : {}),
      description: input.description.trim().slice(0, 240),
      isDiscoverable: input.isDiscoverable,
      updatedAt: now,
    });
    if (input.ownerUid) {
      batch.update(doc(db, 'users', input.ownerUid, 'joinedServers', input.serverId), {
        name: cleanName,
        initials,
        ...(input.iconColor ? { iconColor: input.iconColor } : {}),
        ...(includeExtendedFields && cleanIconUrl !== undefined ? { iconUrl: cleanIconUrl } : {}),
        ...(includeExtendedFields && input.bannerStyle !== undefined
          ? { bannerStyle: input.bannerStyle.slice(0, 32) }
          : {}),
        ...(includeExtendedFields && cleanBannerUrl !== undefined
          ? { bannerUrl: cleanBannerUrl }
          : {}),
        updatedAt: now,
      });
    }
    await batch.commit();
  };

  try {
    await commitSettings(true);
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      try {
        await commitSettings(false);
        return;
      } catch (fallbackErr) {
        handleFirestoreError(fallbackErr, OperationType.UPDATE, path);
      }
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function leaveOrbitServer(uid: string, serverId: string): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'servers', serverId, 'members', uid));
  batch.delete(doc(db, 'users', uid, 'joinedServers', serverId));
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/joinedServers/${serverId}`);
  }
}

export interface MessageAttachmentInput {
  type: OrbitAttachmentType;
  url: string;
  name?: string;
  durationSec?: number;
  waveform?: number[];
}

export async function sendChannelMessage(input: {
  serverId: string;
  channelId: string;
  profile: UserPublicProfile;
  content: string;
  replyTargetId?: string;
  replyPreview?: string;
  forwardedFrom?: string;
  isSpoiler?: boolean;
  attachment?: MessageAttachmentInput;
  overrideAuthor?: {
    displayName: string;
    username: string;
    avatarId: OrbitAvatarId;
  };
  initialReactions?: Record<string, number>;
  notificationContext?: {
    serverName?: string;
    channelName?: string;
    channelType?: OrbitChannelType;
    replyTargetAuthorUid?: string;
    members?: Array<{ uid: string; username: string }>;
    isAdminNotice?: boolean;
  };
}): Promise<void> {
  const id = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const now = serverTimestamp();
  const clean = input.content.trim().slice(0, 2000);
  const mentions = extractMentions(clean);
  const path = `servers/${input.serverId}/channels/${input.channelId}/messages/${id}`;
  const authorName = (input.overrideAuthor?.displayName || input.profile.displayName).trim().slice(0, 32);
  const authorUsername = (input.overrideAuthor?.username || input.profile.username).trim().toLowerCase();
  const authorAvatarId = input.overrideAuthor?.avatarId || input.profile.avatarId;
  const payload: Record<string, unknown> = {
    id,
    serverId: input.serverId,
    channelId: input.channelId,
    authorUid: input.profile.uid,
    authorName,
    authorUsername,
    authorAvatarId,
    content: clean,
    pinned: false,
    isSpoiler: Boolean(input.isSpoiler),
    reactions: input.initialReactions ? { ...input.initialReactions } : {},
    reactionUsers: {},
    createdAt: now,
    updatedAt: now,
  };
  if (input.attachment) {
    payload.attachmentType = input.attachment.type;
    payload.attachmentUrl = input.attachment.url.slice(0, 320000);
    if (input.attachment.name) {
      payload.attachmentName = input.attachment.name.trim().slice(0, 120);
    }
    if (typeof input.attachment.durationSec === 'number') {
      payload.attachmentDurationSec = Math.max(0, Math.min(120, Math.round(input.attachment.durationSec)));
    }
    if (Array.isArray(input.attachment.waveform) && input.attachment.waveform.length > 0) {
      payload.attachmentWaveform = input.attachment.waveform.slice(0, 48);
    }
  }
  if (mentions.length > 0) {
    payload.mentions = mentions;
  }
  if (input.replyTargetId) {
    payload.replyTargetId = input.replyTargetId.slice(0, 128);
  }
  if (input.replyPreview) {
    payload.replyPreview = input.replyPreview.slice(0, 180);
  }
  if (input.forwardedFrom) {
    payload.forwardedFrom = input.forwardedFrom.slice(0, 120);
  }
  try {
    await setDoc(doc(db, 'servers', input.serverId, 'channels', input.channelId, 'messages', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  const ctx = input.notificationContext;
  if (ctx) {
    const preview = clean || buildAttachmentSummary(input.attachment) || 'Yeni mesaj gönderdi';
    const channelLabel = ctx.channelName ? `#${ctx.channelName}` : 'Kanal';
    const serverLabel = ctx.serverName || 'Sunucu';
    void (async () => {
      try {
        let memberList = ctx.members;
        if (!memberList || memberList.length === 0) {
          const snap = await getDocs(
            query(collection(db, 'servers', input.serverId, 'members'), limit(100))
          );
          memberList = snap.docs.map((d) => {
            const data = d.data() as { uid?: string; username?: string };
            return { uid: data.uid || d.id, username: (data.username || '').toLowerCase() };
          });
        }
        const mentionSet = new Set(mentions.map((m) => m.toLowerCase()));
        const mentionsAll = mentionSet.has('everyone') || mentionSet.has('herkes');
        const drafts: NotificationEmitDraft[] = [];

        for (const member of memberList.slice(0, 100)) {
          if (!member.uid || member.uid === input.profile.uid) continue;
          const isExplicitMention =
            mentionsAll || (member.username && mentionSet.has(member.username.toLowerCase()));
          const isReplyTarget = Boolean(
            ctx.replyTargetAuthorUid && ctx.replyTargetAuthorUid === member.uid
          );

          let notifType: OrbitNotificationType = 'channel_message';
          let title = `${serverLabel} · ${channelLabel}`;
          let body = `${input.profile.displayName}: ${preview}`;

          if (isExplicitMention) {
            notifType = 'mention';
            title = `${input.profile.displayName} senden bahsetti (${channelLabel})`;
            body = preview;
          } else if (isReplyTarget) {
            notifType = 'reply';
            title = `${input.profile.displayName} mesajına yanıt verdi`;
            body = `${channelLabel}: ${preview}`;
          } else if (ctx.isAdminNotice) {
            notifType = 'admin_notice';
            title = `${serverLabel} · Yönetici Duyurusu`;
            body = `${input.profile.displayName}: ${preview}`;
          } else if (ctx.channelType === 'announcement') {
            notifType = 'announcement';
            title = `${serverLabel} · ${channelLabel} Duyurusu`;
            body = `${input.profile.displayName}: ${preview}`;
          }

          drafts.push({
            recipientUid: member.uid,
            type: notifType,
            title,
            body,
            dedupeParts: [id, member.uid],
            serverId: input.serverId,
            serverName: ctx.serverName,
            channelId: input.channelId,
            channelName: ctx.channelName,
            messageId: id,
          });
        }

        await dispatchNotifications(input.profile, drafts);
      } catch {
        // Ignore non-critical notification fanout failures
      }
    })();
  }
}

export async function editChannelMessage(input: {
  serverId: string;
  channelId: string;
  messageId: string;
  content: string;
  notificationContext?: {
    senderProfile?: UserPublicProfile;
    serverName?: string;
    channelName?: string;
    members?: Array<{ uid: string; username: string }>;
  };
}): Promise<void> {
  const clean = input.content.trim().slice(0, 2000);
  const mentions = extractMentions(clean);
  const now = serverTimestamp();
  const path = `servers/${input.serverId}/channels/${input.channelId}/messages/${input.messageId}`;
  try {
    await updateDoc(
      doc(db, 'servers', input.serverId, 'channels', input.channelId, 'messages', input.messageId),
      {
        content: clean,
        mentions,
        editedAt: now,
        updatedAt: now,
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  const ctx = input.notificationContext;
  if (ctx?.senderProfile && mentions.length > 0) {
    const channelLabel = ctx.channelName ? `#${ctx.channelName}` : 'Kanal';
    void (async () => {
      try {
        let memberList = ctx.members;
        if (!memberList || memberList.length === 0) {
          const snap = await getDocs(
            query(collection(db, 'servers', input.serverId, 'members'), limit(100))
          );
          memberList = snap.docs.map((d) => {
            const data = d.data() as { uid?: string; username?: string };
            return { uid: data.uid || d.id, username: (data.username || '').toLowerCase() };
          });
        }
        const mentionSet = new Set(mentions.map((m) => m.toLowerCase()));
        const mentionsAll = mentionSet.has('everyone') || mentionSet.has('herkes');
        const drafts: NotificationEmitDraft[] = [];
        for (const member of memberList.slice(0, 100)) {
          if (!member.uid || member.uid === ctx.senderProfile!.uid) continue;
          const isExplicitMention =
            mentionsAll || (member.username && mentionSet.has(member.username.toLowerCase()));
          if (!isExplicitMention) continue;
          drafts.push({
            recipientUid: member.uid,
            type: 'mention',
            title: `${ctx.senderProfile!.displayName} senden bahsetti (${channelLabel})`,
            body: clean,
            dedupeParts: [input.messageId, 'edit_mention', member.uid],
            serverId: input.serverId,
            serverName: ctx.serverName,
            channelId: input.channelId,
            channelName: ctx.channelName,
            messageId: input.messageId,
          });
        }
        await dispatchNotifications(ctx.senderProfile!, drafts);
      } catch {
        // Ignore mention fanout failure on edit
      }
    })();
  }
}

export async function sendThreadMessage(input: {
  serverId: string;
  channelId: string;
  messageId: string;
  profile: UserPublicProfile;
  content: string;
  notificationContext?: {
    serverName?: string;
    channelName?: string;
    parentAuthorUid?: string;
    threadParticipantUids?: string[];
  };
}): Promise<void> {
  const replyId = `thr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const clean = input.content.trim().slice(0, 2000);
  const now = serverTimestamp();
  const batch = writeBatch(db);
  batch.set(
    doc(
      db,
      'servers',
      input.serverId,
      'channels',
      input.channelId,
      'messages',
      input.messageId,
      'threads',
      replyId
    ),
    {
      id: replyId,
      serverId: input.serverId,
      channelId: input.channelId,
      parentMessageId: input.messageId,
      authorUid: input.profile.uid,
      authorName: input.profile.displayName,
      authorUsername: input.profile.username,
      authorAvatarId: input.profile.avatarId,
      content: clean,
      createdAt: now,
    }
  );
  batch.update(
    doc(db, 'servers', input.serverId, 'channels', input.channelId, 'messages', input.messageId),
    {
      threadCount: increment(1),
      lastThreadAt: now,
      updatedAt: now,
    }
  );
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `servers/${input.serverId}/channels/${input.channelId}/messages/${input.messageId}/threads/${replyId}`
    );
  }

  const ctx = input.notificationContext;
  if (ctx) {
    const channelLabel = ctx.channelName ? `#${ctx.channelName}` : 'Alt Konu';
    const recipientSet = new Set<string>([
      ...(ctx.parentAuthorUid ? [ctx.parentAuthorUid] : []),
      ...(ctx.threadParticipantUids || []),
    ]);
    const drafts: NotificationEmitDraft[] = Array.from(recipientSet)
      .filter((uid) => uid && uid !== input.profile.uid)
      .slice(0, 50)
      .map((recipientUid) => ({
        recipientUid,
        type: 'reply',
        title: `${input.profile.displayName} alt konuya yanıt verdi`,
        body: `${channelLabel}: ${clean}`,
        dedupeParts: [replyId, recipientUid],
        serverId: input.serverId,
        serverName: ctx.serverName,
        channelId: input.channelId,
        channelName: ctx.channelName,
        messageId: input.messageId,
      }));
    void dispatchNotifications(input.profile, drafts);
  }
}

export async function updateChannelMessageActions(input: {
  serverId: string;
  channelId: string;
  messageId: string;
  pinned?: boolean;
  reactions?: Record<string, number>;
  reactionUsers?: Record<string, string[]>;
  threadClosed?: boolean;
  threadParticipantUids?: string[];
}): Promise<void> {
  const path = `servers/${input.serverId}/channels/${input.channelId}/messages/${input.messageId}`;
  try {
    await updateDoc(
      doc(db, 'servers', input.serverId, 'channels', input.channelId, 'messages', input.messageId),
      {
        ...(input.pinned !== undefined ? { pinned: input.pinned } : {}),
        ...(input.reactions !== undefined ? { reactions: input.reactions } : {}),
        ...(input.reactionUsers !== undefined ? { reactionUsers: input.reactionUsers } : {}),
        ...(input.threadClosed !== undefined ? { threadClosed: input.threadClosed } : {}),
        ...(input.threadParticipantUids !== undefined
          ? { threadParticipantUids: input.threadParticipantUids.slice(0, 100) }
          : {}),
        updatedAt: serverTimestamp(),
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteChannelMessage(
  serverId: string,
  channelId: string,
  messageId: string
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'servers', serverId, 'channels', channelId, 'messages', messageId));
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `servers/${serverId}/channels/${channelId}/messages/${messageId}`
    );
  }
}

export async function updateVoiceMemberState(input: {
  serverId: string;
  uid: string;
  voiceChannelId: string;
  voiceMuted: boolean;
  voiceDeafened: boolean;
  voiceJoinedAtMs?: number;
  isSpeaking?: boolean;
}): Promise<void> {
  const memberRef = doc(db, 'servers', input.serverId, 'members', input.uid);
  const basePayload = {
    voiceChannelId: input.voiceChannelId,
    voiceMuted: input.voiceMuted,
    voiceDeafened: input.voiceDeafened,
  };
  const safeJoinedAtMs =
    typeof input.voiceJoinedAtMs === 'number' && Number.isFinite(input.voiceJoinedAtMs)
      ? Math.max(0, Math.round(input.voiceJoinedAtMs))
      : undefined;
  try {
    await updateDoc(memberRef, {
      ...basePayload,
      ...(safeJoinedAtMs !== undefined && !isVoiceJoinedAtRejectedByRules
        ? { voiceJoinedAtMs: safeJoinedAtMs }
        : {}),
      ...(input.isSpeaking !== undefined && !isSpeakingRejectedByRules
        ? { isSpeaking: input.isSpeaking }
        : {}),
    });
  } catch (error) {
    if (
      (input.isSpeaking !== undefined || safeJoinedAtMs !== undefined) &&
      isPermissionDeniedError(error)
    ) {
      if (input.isSpeaking !== undefined) isSpeakingRejectedByRules = true;
      if (safeJoinedAtMs !== undefined) isVoiceJoinedAtRejectedByRules = true;
      try {
        await updateDoc(memberRef, basePayload);
        return;
      } catch (fallbackErr) {
        handleFirestoreError(
          fallbackErr,
          OperationType.UPDATE,
          `servers/${input.serverId}/members/${input.uid}`
        );
      }
    }
    handleFirestoreError(error, OperationType.UPDATE, `servers/${input.serverId}/members/${input.uid}`);
  }
}

export async function submitSafetyReport(input: {
  reporter: UserPublicProfile;
  targetType: SafetyReportTargetType;
  targetId: string;
  targetLabel: string;
  serverId?: string;
  channelId?: string;
  category: SafetyReportCategory;
  details: string;
}): Promise<string> {
  const id = `rep-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const path = `safetyReports/${id}`;
  const payload: Record<string, unknown> = {
    id,
    reporterUid: input.reporter.uid,
    reporterUsername: input.reporter.username,
    targetType: input.targetType,
    targetId: input.targetId.slice(0, 128),
    targetLabel: input.targetLabel.trim().slice(0, 120) || 'Hedef',
    category: input.category,
    details: input.details.trim().slice(0, 600),
    status: 'new',
    createdAt: serverTimestamp(),
  };
  if (input.serverId) payload.serverId = input.serverId;
  if (input.channelId) payload.channelId = input.channelId;

  try {
    await setDoc(doc(db, 'safetyReports', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

function toGroupMemberMeta(profile: UserPublicProfile) {
  return {
    uid: profile.uid,
    username: profile.username,
    displayName: profile.displayName,
    avatarId: profile.avatarId,
    customAvatarUrl: profile.customAvatarUrl || '',
    status: profile.status,
    bannerStyle: profile.bannerStyle || 'nebula',
    avatarFrame: profile.avatarFrame || 'orbit_pulse',
  };
}

function buildGroupInitials(name: string): string {
  return name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase().slice(0, 3) || 'GR';
}

export async function createGroupChat(input: {
  profile: UserPublicProfile;
  name: string;
  members: UserPublicProfile[];
  iconColor: string;
  photoUrl?: string;
}): Promise<string> {
  const name = input.name.trim().slice(0, 48);
  const memberProfiles = [input.profile, ...input.members.filter((member) => member.uid !== input.profile.uid)];
  const uniqueMembers = Array.from(new Map(memberProfiles.map((member) => [member.uid, member])).values()).slice(0, 25);
  if (name.length < 2) throw new Error('Grup adı en az 2 karakter olmalıdır.');
  if (uniqueMembers.length < 2) throw new Error('Grup oluşturmak için en az bir arkadaşını eklemelisin.');
  const groupRef = doc(collection(db, 'groupChats'));
  const now = serverTimestamp();
  const memberUids = uniqueMembers.map((member) => member.uid);
  const payload: Omit<GroupChatItem, 'createdAt' | 'updatedAt'> & { createdAt: unknown; updatedAt: unknown } = {
    id: groupRef.id,
    name,
    initials: buildGroupInitials(name),
    ownerUid: input.profile.uid,
    memberUids,
    memberProfiles: Object.fromEntries(uniqueMembers.map((member) => [member.uid, toGroupMemberMeta(member)])),
    iconColor: input.iconColor,
    ...(input.photoUrl ? { photoUrl: input.photoUrl.slice(0, 180000) } : {}),
    lastMessage: 'Grup sohbeti oluşturuldu.',
    lastSenderUid: input.profile.uid,
    createdAt: now,
    updatedAt: now,
  };
  try {
    await setDoc(groupRef, payload);
    return groupRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `groupChats/${groupRef.id}`);
  }
}

export async function updateGroupChatInfo(input: {
  groupId: string;
  name: string;
  iconColor: string;
  photoUrl?: string;
}): Promise<void> {
  const name = input.name.trim().slice(0, 48);
  if (name.length < 2) throw new Error('Grup adı en az 2 karakter olmalıdır.');
  try {
    await updateDoc(doc(db, 'groupChats', input.groupId), {
      name,
      initials: buildGroupInitials(name),
      iconColor: input.iconColor,
      photoUrl: (input.photoUrl || '').slice(0, 180000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `groupChats/${input.groupId}`);
  }
}

export async function addGroupChatMembers(group: GroupChatItem, members: UserPublicProfile[]): Promise<void> {
  const additions = members.filter((member) => !group.memberUids.includes(member.uid));
  const nextUids = Array.from(new Set([...group.memberUids, ...additions.map((member) => member.uid)]));
  if (nextUids.length > 25) throw new Error('Bir grup en fazla 25 üyeye sahip olabilir.');
  if (additions.length === 0) return;
  const nextProfiles = { ...group.memberProfiles };
  additions.forEach((member) => { nextProfiles[member.uid] = toGroupMemberMeta(member); });
  try {
    await updateDoc(doc(db, 'groupChats', group.id), {
      memberUids: nextUids,
      memberProfiles: nextProfiles,
      lastMessage: `${additions.length} yeni üye gruba katıldı.`,
      lastSenderUid: auth.currentUser?.uid || group.ownerUid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `groupChats/${group.id}`);
  }
}

export async function removeGroupChatMember(group: GroupChatItem, targetUid: string): Promise<void> {
  if (targetUid === group.ownerUid) throw new Error('Grup sahibi sahipliği devretmeden çıkarılamaz.');
  if (!group.memberUids.includes(targetUid)) return;
  const memberUids = group.memberUids.filter((uid) => uid !== targetUid);
  const memberProfiles = { ...group.memberProfiles };
  delete memberProfiles[targetUid];
  try {
    await updateDoc(doc(db, 'groupChats', group.id), {
      memberUids,
      memberProfiles,
      lastMessage: 'Bir üye gruptan çıkarıldı.',
      lastSenderUid: auth.currentUser?.uid || group.ownerUid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `groupChats/${group.id}`);
  }
}

export async function leaveGroupChat(group: GroupChatItem, uid: string): Promise<void> {
  if (!group.memberUids.includes(uid)) return;
  const memberUids = group.memberUids.filter((memberUid) => memberUid !== uid);
  const memberProfiles = { ...group.memberProfiles };
  delete memberProfiles[uid];
  if (memberUids.length === 0) {
    try {
      await deleteDoc(doc(db, 'groupChats', group.id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `groupChats/${group.id}`);
    }
    return;
  }
  const nextOwnerUid = group.ownerUid === uid ? memberUids[0] : group.ownerUid;
  try {
    await updateDoc(doc(db, 'groupChats', group.id), {
      memberUids,
      memberProfiles,
      ownerUid: nextOwnerUid,
      lastMessage: 'Bir üye gruptan ayrıldı.',
      lastSenderUid: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `groupChats/${group.id}`);
  }
}

export async function sendGroupChatMessage(input: {
  group: GroupChatItem;
  profile: UserPublicProfile;
  content: string;
}): Promise<void> {
  const content = input.content.trim().slice(0, 2000);
  if (!content) return;

  // Re-read membership immediately before writing. The sidebar's group object can
  // be stale if another member was removed while this chat remained open.
  const groupRef = doc(db, 'groupChats', input.group.id);
  let currentGroup;
  try {
    currentGroup = await getDoc(groupRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.READ, `groupChats/${input.group.id}`);
    throw error;
  }
  if (!currentGroup.exists()) {
    throw new Error('Bu grup artık mevcut değil.');
  }
  const currentData = currentGroup.data() as GroupChatItem;
  const memberUids = Array.isArray(currentData.memberUids) ? currentData.memberUids : [];
  if (!memberUids.includes(input.profile.uid)) {
    throw new Error('Bu grupta mesaj gönderme yetkin yok. Grup üyeliğin değişmiş olabilir.');
  }

  const messageRef = doc(collection(db, 'groupChats', input.group.id, 'messages'));
  try {
    // Keep the message write independent from the optional group-list preview
    // update. A metadata validation failure must not discard a valid message.
    await setDoc(messageRef, {
      id: messageRef.id,
      groupId: input.group.id,
      memberUids,
      authorUid: input.profile.uid,
      authorName: input.profile.displayName,
      authorAvatarId: input.profile.avatarId,
      content,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `groupChats/${input.group.id}/messages/${messageRef.id}`);
    throw error;
  }

  // The message is already persisted. Keep the sidebar preview best-effort so
  // a secondary metadata update cannot make the composer report a false failure.
  void updateDoc(groupRef, {
    lastMessage: content.slice(0, 200),
    lastSenderUid: input.profile.uid,
    updatedAt: serverTimestamp(),
  }).catch((error) => {
    console.warn('Group message saved, but group preview update failed:', error);
  });

  const recipients = memberUids.filter((uid) => uid !== input.profile.uid);
  if (recipients.length) {
    void dispatchNotifications(input.profile, recipients.map((recipientUid) => ({
      recipientUid,
      type: 'group_message',
      title: `${input.profile.displayName} · ${currentData.name || input.group.name}`,
      body: content,
      dedupeParts: [messageRef.id, recipientUid],
      groupId: input.group.id,
      messageId: messageRef.id,
    })));
  }
}

export async function createOrGetDmThread(
  self: UserPublicProfile,
  peer: UserPublicProfile
): Promise<string> {
  const sorted = [self.uid, peer.uid].sort();
  const threadId = `dm-${sorted[0].slice(0, 12)}-${sorted[1].slice(0, 12)}`;
  const threadRef = doc(db, 'dmThreads', threadId);
  try {
    const snap = await getDoc(threadRef);
    if (!snap.exists()) {
      const now = serverTimestamp();
      await setDoc(threadRef, {
        id: threadId,
        participantUids: sorted,
        participantProfiles: {
          [self.uid]: {
            uid: self.uid,
            username: self.username,
            displayName: self.displayName,
            avatarId: self.avatarId,
            customAvatarUrl: self.customAvatarUrl || '',
            status: self.status,
            bannerStyle: self.bannerStyle || 'nebula',
            avatarFrame: self.avatarFrame || 'orbit_pulse',
          },
          [peer.uid]: {
            uid: peer.uid,
            username: peer.username,
            displayName: peer.displayName,
            avatarId: peer.avatarId,
            customAvatarUrl: peer.customAvatarUrl || '',
            status: peer.status,
            bannerStyle: peer.bannerStyle || 'aurora',
            avatarFrame: peer.avatarFrame || 'orbit_pulse',
          },
        },
        lastMessage: 'Doğrudan sohbet başlatıldı.',
        lastSenderUid: self.uid,
        createdAt: now,
        updatedAt: now,
      });
    } else {
      const existingData = snap.data() as {
        participantProfiles?: Record<string, { status?: OrbitPresenceStatus }>;
      };
      if (existingData.participantProfiles?.[self.uid]?.status !== self.status) {
        await updateDoc(threadRef, {
          [`participantProfiles.${self.uid}.status`]: self.status,
          updatedAt: serverTimestamp(),
        }).catch(() => undefined);
      }
    }
    return threadId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `dmThreads/${threadId}`);
  }
}

function buildAttachmentSummary(attachment?: MessageAttachmentInput): string {
  if (!attachment) return '';
  if (attachment.type === 'image') return '📷 Fotoğraf gönderdi';
  if (attachment.type === 'gif') return `🎞️ GIF: ${attachment.name || 'Animasyon'}`;
  const dur = formatAudioDuration(attachment.durationSec || 0);
  return `🎙️ Sesli mesaj (${dur})`;
}

export async function sendDmMessage(input: {
  threadId: string;
  participantUids: string[];
  profile: UserPublicProfile;
  content: string;
  forwardedFrom?: string;
  isSpoiler?: boolean;
  attachment?: MessageAttachmentInput;
}): Promise<void> {
  const msgId = `dmm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const clean = input.content.trim().slice(0, 2000);
  const now = serverTimestamp();
  const batch = writeBatch(db);
  const payload: Record<string, unknown> = {
    id: msgId,
    threadId: input.threadId,
    participantUids: input.participantUids,
    authorUid: input.profile.uid,
    authorName: input.profile.displayName,
    authorAvatarId: input.profile.avatarId,
    content: clean,
    isSpoiler: Boolean(input.isSpoiler),
    reactions: {},
    reactionUsers: {},
    createdAt: now,
  };
  if (input.forwardedFrom) {
    payload.forwardedFrom = input.forwardedFrom.slice(0, 120);
  }
  if (input.attachment) {
    payload.attachmentType = input.attachment.type;
    payload.attachmentUrl = input.attachment.url.slice(0, 320000);
    if (input.attachment.name) {
      payload.attachmentName = input.attachment.name.trim().slice(0, 120);
    }
    if (typeof input.attachment.durationSec === 'number') {
      payload.attachmentDurationSec = Math.max(0, Math.min(120, Math.round(input.attachment.durationSec)));
    }
    if (Array.isArray(input.attachment.waveform) && input.attachment.waveform.length > 0) {
      payload.attachmentWaveform = input.attachment.waveform.slice(0, 48);
    }
  }
  const threadPreview = clean || buildAttachmentSummary(input.attachment) || 'Mesaj gönderdi';
  batch.set(doc(db, 'dmThreads', input.threadId, 'messages', msgId), payload);
  batch.update(doc(db, 'dmThreads', input.threadId), {
    lastMessage: threadPreview.slice(0, 200),
    lastSenderUid: input.profile.uid,
    updatedAt: now,
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `dmThreads/${input.threadId}`);
  }

  const dmRecipients = input.participantUids.filter((uid) => uid && uid !== input.profile.uid);
  if (dmRecipients.length > 0) {
    const drafts: NotificationEmitDraft[] = dmRecipients.map((recipientUid) => ({
      recipientUid,
      type: 'dm',
      title: `${input.profile.displayName} sana mesaj gönderdi`,
      body: threadPreview,
      dedupeParts: [msgId, recipientUid],
      dmThreadId: input.threadId,
      messageId: msgId,
    }));
    void dispatchNotifications(input.profile, drafts);
  }
}

export async function updateDmMessageReactions(input: {
  threadId: string;
  messageId: string;
  reactions: Record<string, number>;
  reactionUsers?: Record<string, string[]>;
}): Promise<void> {
  const path = `dmThreads/${input.threadId}/messages/${input.messageId}`;
  try {
    await updateDoc(doc(db, 'dmThreads', input.threadId, 'messages', input.messageId), {
      reactions: input.reactions,
      ...(input.reactionUsers !== undefined ? { reactionUsers: input.reactionUsers } : {}),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function editDmMessage(input: {
  threadId: string;
  messageId: string;
  content: string;
}): Promise<void> {
  const path = `dmThreads/${input.threadId}/messages/${input.messageId}`;
  try {
    await updateDoc(doc(db, 'dmThreads', input.threadId, 'messages', input.messageId), {
      content: input.content.trim().slice(0, 2000),
      editedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteDmMessage(threadId: string, messageId: string): Promise<void> {
  const path = `dmThreads/${threadId}/messages/${messageId}`;
  try {
    await deleteDoc(doc(db, 'dmThreads', threadId, 'messages', messageId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveUserBookmark(input: {
  ownerUid: string;
  sourceType: 'channel' | 'dm';
  serverId?: string;
  channelId?: string;
  channelName?: string;
  threadId?: string;
  messageId: string;
  authorName: string;
  contentPreview: string;
}): Promise<void> {
  const id = `bmk-${input.messageId.slice(0, 64)}`;
  const path = `users/${input.ownerUid}/bookmarks/${id}`;
  const payload: Record<string, unknown> = {
    id,
    ownerUid: input.ownerUid,
    sourceType: input.sourceType,
    messageId: input.messageId.slice(0, 128),
    authorName: input.authorName.trim().slice(0, 32) || 'Üye',
    contentPreview: input.contentPreview.trim().slice(0, 200) || 'Medya eki',
    createdAt: serverTimestamp(),
  };
  if (input.serverId) payload.serverId = input.serverId;
  if (input.channelId) payload.channelId = input.channelId;
  if (input.channelName) payload.channelName = input.channelName.slice(0, 48);
  if (input.threadId) payload.threadId = input.threadId;
  try {
    await setDoc(doc(db, 'users', input.ownerUid, 'bookmarks', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteUserBookmark(ownerUid: string, bookmarkId: string): Promise<void> {
  const path = `users/${ownerUid}/bookmarks/${bookmarkId}`;
  try {
    await deleteDoc(doc(db, 'users', ownerUid, 'bookmarks', bookmarkId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createMessageReminder(input: {
  ownerUid: string;
  sourceType: 'channel' | 'dm';
  serverId?: string;
  channelId?: string;
  channelName?: string;
  threadId?: string;
  messageId: string;
  authorName: string;
  contentPreview: string;
  customNote?: string;
  remindAtMs: number;
}): Promise<void> {
  const id = `rem-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
  const path = `users/${input.ownerUid}/reminders/${id}`;
  const payload: Record<string, unknown> = {
    id,
    ownerUid: input.ownerUid,
    sourceType: input.sourceType,
    messageId: input.messageId.slice(0, 128),
    authorName: input.authorName.trim().slice(0, 32) || 'Üye',
    contentPreview: input.contentPreview.trim().slice(0, 200) || 'Medya eki',
    remindAtMs: Math.round(input.remindAtMs),
    completed: false,
    createdAt: serverTimestamp(),
  };
  if (input.customNote && input.customNote.trim()) {
    payload.customNote = input.customNote.trim().slice(0, 160);
  }
  if (input.serverId) payload.serverId = input.serverId;
  if (input.channelId) payload.channelId = input.channelId;
  if (input.channelName) payload.channelName = input.channelName.slice(0, 48);
  if (input.threadId) payload.threadId = input.threadId;
  try {
    await setDoc(doc(db, 'users', input.ownerUid, 'reminders', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleMessageReminder(
  ownerUid: string,
  reminderId: string,
  completed: boolean
): Promise<void> {
  const path = `users/${ownerUid}/reminders/${reminderId}`;
  try {
    await updateDoc(doc(db, 'users', ownerUid, 'reminders', reminderId), { completed });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMessageReminder(ownerUid: string, reminderId: string): Promise<void> {
  const path = `users/${ownerUid}/reminders/${reminderId}`;
  try {
    await deleteDoc(doc(db, 'users', ownerUid, 'reminders', reminderId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================================
// REAL-TIME NOTIFICATIONS & WEB PUSH TOKENS
// ============================================================================

const VALID_NOTIFICATION_AVATARS = new Set<OrbitAvatarId>([
  'eclipse',
  'horizon',
  'acoustics',
  'monogram',
]);

export interface NotificationEmitDraft {
  recipientUid: string;
  type: OrbitNotificationType;
  title: string;
  body: string;
  dedupeParts: Array<string | undefined | null>;
  serverId?: string;
  serverName?: string;
  channelId?: string;
  channelName?: string;
  dmThreadId?: string;
  groupId?: string;
  messageId?: string;
  emoji?: string;
}

export function buildPushTokenDocId(token: string): string {
  return buildNotificationDedupeId('dm', ['tok', token]).replace(/^ntf_/, 'ptk_');
}

export async function upsertUserPushToken(input: {
  uid: string;
  token: string;
  platform: OrbitPushPlatform;
  userAgent: string;
  permission: 'granted' | 'default' | 'denied';
}): Promise<string> {
  const cleanToken = input.token.trim().slice(0, 512);
  if (cleanToken.length < 20) {
    throw new Error('Geçersiz bildirim jetonu.');
  }
  const tokenId = buildPushTokenDocId(cleanToken);
  const path = `users/${input.uid}/pushTokens/${tokenId}`;
  const tokenRef = doc(db, 'users', input.uid, 'pushTokens', tokenId);
  const cleanUa = input.userAgent.trim().slice(0, 240) || 'web-browser';
  try {
    const existing = await getDoc(tokenRef);
    const now = serverTimestamp();
    if (existing.exists()) {
      await updateDoc(tokenRef, {
        token: cleanToken,
        platform: input.platform,
        userAgent: cleanUa,
        permission: input.permission,
        updatedAt: now,
      });
    } else {
      await setDoc(tokenRef, {
        id: tokenId,
        uid: input.uid,
        token: cleanToken,
        platform: input.platform,
        userAgent: cleanUa,
        permission: input.permission,
        createdAt: now,
        updatedAt: now,
      });
    }
    return tokenId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeUserPushToken(uid: string, tokenId: string): Promise<void> {
  const path = `users/${uid}/pushTokens/${tokenId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'pushTokens', tokenId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function markUserNotificationRead(
  uid: string,
  notificationId: string,
  read = true
): Promise<void> {
  const path = `users/${uid}/notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'notifications', notificationId), {
      read,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markAllUserNotificationsRead(
  uid: string,
  unreadIds: string[]
): Promise<void> {
  const cleanIds = Array.from(new Set(unreadIds.filter(Boolean))).slice(0, 100);
  if (cleanIds.length === 0) return;
  const batch = writeBatch(db);
  const now = serverTimestamp();
  for (const id of cleanIds) {
    batch.update(doc(db, 'users', uid, 'notifications', id), {
      read: true,
      updatedAt: now,
    });
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/notifications`);
  }
}

export async function deleteUserNotification(uid: string, notificationId: string): Promise<void> {
  const path = `users/${uid}/notifications/${notificationId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'notifications', notificationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearAllUserNotifications(
  uid: string,
  notificationIds: string[]
): Promise<void> {
  const cleanIds = Array.from(new Set(notificationIds.filter(Boolean))).slice(0, 100);
  if (cleanIds.length === 0) return;
  const batch = writeBatch(db);
  for (const id of cleanIds) {
    batch.delete(doc(db, 'users', uid, 'notifications', id));
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/notifications`);
  }
}

export async function dispatchNotifications(
  sender: UserPublicProfile,
  drafts: NotificationEmitDraft[],
  options?: { skipPush?: boolean }
): Promise<void> {
  if (!sender.uid || drafts.length === 0) return;
  const senderName = (sender.displayName || sender.username || 'Orbit Üyesi').trim().slice(0, 32);
  const senderUsername = (sender.username || '').trim().slice(0, 24);
  const senderAvatarId: OrbitAvatarId = VALID_NOTIFICATION_AVATARS.has(sender.avatarId)
    ? sender.avatarId
    : 'eclipse';
  const senderCustomAvatarUrl = sanitizeRuleSafeImageUrl(sender.customAvatarUrl, 180000);

  const uniqueMap = new Map<
    string,
    {
      draft: NotificationEmitDraft;
      id: string;
      dedupeKey: string;
      targetUrl: string;
      title: string;
      body: string;
    }
  >();

  for (const draft of drafts) {
    if (!draft.recipientUid || draft.recipientUid === sender.uid) continue;
    const dedupeKey = buildNotificationDedupeId(draft.type, draft.dedupeParts);
    const mapKey = `${draft.recipientUid}:${dedupeKey}`;
    if (uniqueMap.has(mapKey)) continue;
    const title = draft.title.trim().slice(0, 120) || 'Orbit Bildirimi';
    const body = draft.body.trim().slice(0, 280) || 'Yeni bir etkinlik var.';
    const targetUrl = buildNotificationTargetUrl({
      type: draft.type,
      dmThreadId: draft.dmThreadId,
      groupId: draft.groupId,
      serverId: draft.serverId,
      channelId: draft.channelId,
      messageId: draft.messageId,
    }).slice(0, 240);
    uniqueMap.set(mapKey, {
      draft,
      id: dedupeKey,
      dedupeKey,
      targetUrl,
      title,
      body,
    });
  }

  const items = Array.from(uniqueMap.values());
  if (items.length === 0) return;

  await Promise.allSettled(
    items.map(({ draft, id, dedupeKey, targetUrl, title, body }) => {
      const now = serverTimestamp();
      const docPayload: Record<string, unknown> = {
        id,
        recipientUid: draft.recipientUid,
        senderUid: sender.uid,
        senderName,
        senderAvatarId,
        type: draft.type,
        title,
        body,
        dedupeKey,
        read: false,
        targetUrl,
        createdAt: now,
        updatedAt: now,
      };
      if (senderUsername) docPayload.senderUsername = senderUsername;
      if (senderCustomAvatarUrl) docPayload.senderCustomAvatarUrl = senderCustomAvatarUrl;
      if (draft.serverId) docPayload.serverId = sanitizeNotificationIdFragment(draft.serverId, 120);
      if (draft.serverName) docPayload.serverName = draft.serverName.trim().slice(0, 48);
      if (draft.channelId) docPayload.channelId = sanitizeNotificationIdFragment(draft.channelId, 120);
      if (draft.channelName) docPayload.channelName = draft.channelName.trim().slice(0, 48);
      if (draft.dmThreadId) docPayload.dmThreadId = sanitizeNotificationIdFragment(draft.dmThreadId, 120);
      if (draft.groupId) docPayload.groupId = sanitizeNotificationIdFragment(draft.groupId, 120);
      if (draft.messageId) docPayload.messageId = sanitizeNotificationIdFragment(draft.messageId, 120);
      if (draft.emoji) docPayload.emoji = draft.emoji.trim().slice(0, 32);

      return setDoc(doc(db, 'users', draft.recipientUid, 'notifications', id), docPayload);
    })
  );

  if (options?.skipPush || typeof fetch === 'undefined') return;
  try {
    const idToken = await auth.currentUser?.getIdToken();
    if (!idToken) return;

    const pushGroups = new Map<
      string,
      {
        recipientUids: string[];
        type: OrbitNotificationType;
        title: string;
        body: string;
        targetUrl: string;
        dedupeKey: string;
        serverId?: string;
        channelId?: string;
        dmThreadId?: string;
        messageId?: string;
      }
    >();

    for (const item of items) {
      const groupKey = [
        item.draft.type,
        item.title,
        item.body,
        item.targetUrl,
        item.draft.serverId || '',
        item.draft.channelId || '',
        item.draft.dmThreadId || '',
        item.draft.messageId || '',
      ].join('|');
      const existing = pushGroups.get(groupKey);
      if (existing) {
        if (existing.recipientUids.length < 50) {
          existing.recipientUids.push(item.draft.recipientUid);
        }
      } else {
        pushGroups.set(groupKey, {
          recipientUids: [item.draft.recipientUid],
          type: item.draft.type,
          title: item.title,
          body: item.body,
          targetUrl: item.targetUrl,
          dedupeKey: item.dedupeKey,
          serverId: item.draft.serverId,
          channelId: item.draft.channelId,
          dmThreadId: item.draft.dmThreadId,
          messageId: item.draft.messageId,
        });
      }
    }

    await Promise.allSettled(
      Array.from(pushGroups.values()).map((grp) =>
        fetch('/api/notifications/push', {
          method: 'POST',
          keepalive: true,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify(grp),
        })
      )
    );
  } catch {
    // Non-blocking: Web Push relay failure must never impact UX
  }
}

export async function notifyMessageReaction(input: {
  sender: UserPublicProfile;
  recipientUid: string;
  messageId: string;
  emoji: string;
  messagePreview?: string;
  serverId?: string;
  serverName?: string;
  channelId?: string;
  channelName?: string;
  dmThreadId?: string;
}): Promise<void> {
  if (!input.recipientUid || input.recipientUid === input.sender.uid) return;
  const cleanPreview = (input.messagePreview || 'Mesaj').trim().slice(0, 90);
  const locationPrefix = input.dmThreadId
    ? 'Direkt Mesaj'
    : input.channelName
      ? `#${input.channelName}`
      : 'Kanal';
  await dispatchNotifications(input.sender, [
    {
      recipientUid: input.recipientUid,
      type: 'reaction',
      title: `${input.sender.displayName} mesajına ${input.emoji} tepkisi verdi`,
      body: `${locationPrefix}: ${cleanPreview}`,
      dedupeParts: [input.messageId, input.emoji, input.sender.uid, input.recipientUid],
      serverId: input.serverId,
      serverName: input.serverName,
      channelId: input.channelId,
      channelName: input.channelName,
      dmThreadId: input.dmThreadId,
      messageId: input.messageId,
      emoji: input.emoji,
    },
  ]);
}

export async function notifyFriendAddedOrAccepted(input: {
  sender: UserPublicProfile;
  targetUid: string;
}): Promise<void> {
  if (!input.targetUid || input.targetUid === input.sender.uid) return;
  let isAccept = false;
  try {
    const incomingSnap = await getDocs(
      query(
        collection(db, 'users', input.sender.uid, 'notifications'),
        where('senderUid', '==', input.targetUid),
        where('type', '==', 'friend_add'),
        limit(1)
      )
    );
    isAccept = !incomingSnap.empty;
  } catch {
    isAccept = false;
  }

  const notifType: OrbitNotificationType = isAccept ? 'friend_accept' : 'friend_add';
  const title = isAccept
    ? `${input.sender.displayName} arkadaşlık isteğini kabul etti`
    : `${input.sender.displayName} seni arkadaş olarak ekledi`;
  const body = isAccept
    ? `@${input.sender.username} artık arkadaş listende. Hemen mesaj gönderebilirsin.`
    : `@${input.sender.username} seni arkadaşlarına ekledi. Profilini incele veya sohbet başlat.`;

  await dispatchNotifications(input.sender, [
    {
      recipientUid: input.targetUid,
      type: notifType,
      title,
      body,
      dedupeParts: [notifType, input.sender.uid, input.targetUid],
    },
  ]);
}

export async function sendVoiceCallNotification(input: {
  sender: UserPublicProfile;
  recipientUid: string;
  dmThreadId?: string;
  serverId?: string;
  serverName?: string;
  channelId?: string;
  channelName?: string;
  isVideo?: boolean;
}): Promise<void> {
  if (!input.recipientUid || input.recipientUid === input.sender.uid) return;
  const callKind = input.isVideo ? 'Görüntülü Arama' : 'Sesli Arama';
  const body = input.dmThreadId
    ? `${input.sender.displayName} seni doğrudan ${callKind.toLowerCase()} ile arıyor.`
    : `${input.sender.displayName} seni ${input.channelName || 'ses kanalına'} davet ediyor.`;
  const timeWindow = String(Math.floor(Date.now() / 15_000));
  await dispatchNotifications(input.sender, [
    {
      recipientUid: input.recipientUid,
      type: 'voice_call',
      title: `${callKind} · ${input.sender.displayName}`,
      body,
      dedupeParts: [
        input.dmThreadId || input.channelId || 'call',
        input.sender.uid,
        input.recipientUid,
        timeWindow,
      ],
      serverId: input.serverId,
      serverName: input.serverName,
      channelId: input.channelId,
      channelName: input.channelName,
      dmThreadId: input.dmThreadId,
    },
  ]);
}




export async function upsertRtcParticipant(input: {
  roomId: string;
  roomType: RtcRoomType;
  serverId?: string;
  channelId?: string;
  groupId?: string;
  dmThreadId?: string;
  profile: UserPublicProfile;
  muted: boolean;
  deafened: boolean;
  speaking: boolean;
  screenSharing: boolean;
  joinedAtMs: number;
}): Promise<void> {
  if (!input.roomId || !input.profile.uid) return;
  const ref = doc(db, 'rtcRooms', input.roomId, 'participants', input.profile.uid);
  try {
    await setDoc(ref, {
      uid: input.profile.uid,
      roomId: input.roomId,
      roomType: input.roomType,
      serverId: input.serverId || null,
      channelId: input.channelId || null,
      groupId: input.groupId || null,
      dmThreadId: input.dmThreadId || null,
      username: input.profile.username,
      displayName: input.profile.displayName,
      avatarId: input.profile.avatarId,
      customAvatarUrl: input.profile.customAvatarUrl || null,
      muted: input.muted,
      deafened: input.deafened,
      speaking: input.speaking,
      screenSharing: input.screenSharing,
      joinedAtMs: input.joinedAtMs,
      updatedAt: serverTimestamp(),
    }, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, ref.path);
  }
}

export async function removeRtcParticipant(roomId: string, uid: string): Promise<void> {
  if (!roomId || !uid) return;
  const ref = doc(db, 'rtcRooms', roomId, 'participants', uid);
  try {
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, ref.path);
  }
}

export async function sendRtcSignal(input: {
  roomId: string;
  fromUid: string;
  toUid: string;
  type: 'offer' | 'answer' | 'ice' | 'bye';
  sdp?: string;
  candidate?: string;
}): Promise<void> {
  if (!input.roomId || !input.fromUid || !input.toUid || input.fromUid === input.toUid) return;
  const ref = doc(collection(db, 'rtcRooms', input.roomId, 'signals'));
  try {
    await setDoc(ref, {
      id: ref.id,
      roomId: input.roomId,
      fromUid: input.fromUid,
      toUid: input.toUid,
      type: input.type,
      ...(input.sdp ? { sdp: input.sdp.slice(0, 200000) } : {}),
      ...(input.candidate ? { candidate: input.candidate.slice(0, 12000) } : {}),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, ref.path);
  }
}

export async function deleteRtcSignal(roomId: string, signalId: string): Promise<void> {
  if (!roomId || !signalId) return;
  const ref = doc(db, 'rtcRooms', roomId, 'signals', signalId);
  try {
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, ref.path);
  }
}



export async function fetchServerSnapshotMap(serverIds: string[]): Promise<Record<string, OrbitServer>> {
  const uniqueIds = Array.from(new Set(serverIds.filter(Boolean))).slice(0, 100);
  const entries = await Promise.all(uniqueIds.map(async (serverId) => {
    try {
      const snapshot = await getDoc(doc(db, 'servers', serverId));
      return snapshot.exists() ? [serverId, { id: snapshot.id, ...snapshot.data() } as OrbitServer] as const : null;
    } catch {
      return null;
    }
  }));
  return Object.fromEntries(entries.filter((entry): entry is readonly [string, OrbitServer] => entry !== null));
}

export async function sendServerInviteViaDm(input: {
  sender: UserPublicProfile;
  recipient: UserPublicProfile;
  server: OrbitServer | null | undefined;
  serverRef?: JoinedServerRef;
  expiresInHours?: number;
  maxUses?: number;
  customNote?: string;
  existingCode?: string;
}): Promise<{ inviteUrl: string; invite?: ServerInviteItem; threadId?: string; code: string; expiresAtMs?: number | null }> {
  if (!input.server) {
    throw new Error('Sunucu ayrıntıları yüklenemedi. Lütfen tekrar deneyin.');
  }
  if (!input.sender.uid || !input.recipient.uid || input.sender.uid === input.recipient.uid) {
    throw new Error('Davet göndermek için geçerli bir alıcı seçin.');
  }
  let invite: ServerInviteItem | null = null;
  if (input.existingCode) {
    const existing = await fetchInvitePreview(input.existingCode);
    if (existing?.serverId === input.server.id) invite = existing;
  }
  if (!invite) {
    invite = await createServerInviteWithOptions({
      server: input.server,
      createdBy: input.sender.uid,
      expiresInHours: input.expiresInHours,
      maxUses: input.maxUses,
    });
  }
  const inviteUrl = `https://orbitsohbet.com/davet/${encodeURIComponent(invite.code)}`;
  const note = (input.customNote || '').trim().slice(0, 500);
  const message = [
    note,
    `**${input.server.name}** sunucusuna davet edildin!`,
    inviteUrl,
    'Davet bağlantısını açarak sunucuya katılabilirsin.',
  ].filter(Boolean).join('\n\n');
  const threadId = await createOrGetDmThread(input.sender, input.recipient);
  await sendDmMessage({
    threadId,
    participantUids: [input.sender.uid, input.recipient.uid],
    profile: input.sender,
    content: message,
  });
  return { inviteUrl, invite, threadId, code: invite.code, expiresAtMs: invite.expiresAtMs };
}

