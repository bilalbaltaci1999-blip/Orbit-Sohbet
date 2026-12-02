import type { User as FirebaseUser } from 'firebase/auth';
import { apiFetch } from './api.ts';
import {
  auth,
  fetchCloudWorkspaceFromFirestore,
  formatFirestoreErrorForUser,
  markOwnedServerDeletedInFirestore,
  softDeleteChannelInFirestore,
  softDeleteOwnUserInFirestore,
  syncUserToFirestore,
  syncWorkspaceServersToFirestore,
  type CloudWorkspaceData,
} from './firebase.ts';
import type {
  UserProfile,
  UserSettings,
  WorkspaceConnectedAppSnapshot,
  WorkspaceJoinedServerSnapshot,
  WorkspaceServerSnapshot,
  WorkspaceSnapshot,
} from '../shared/types.ts';

const WORKSPACE_STORAGE_PREFIX = 'orbit_workspace_backup_v2:';
const DELETED_SERVERS_PREFIX = 'orbit_deleted_servers_v1:';
const DELETED_CHANNELS_PREFIX = 'orbit_deleted_channels_v1:';

export interface WorkspaceRestoreResult {
  ok: boolean;
  cloudStatus?: 'ok' | 'error' | 'skipped';
  cloudError?: string;
  restored: {
    settingsRestored: boolean;
    profileRestored: boolean;
    serversCreated: number;
    channelsCreated: number;
    rolesCreated: number;
    membersRestored?: number;
    joinedServersRestored?: number;
    appsCreated: number;
  };
  profile: UserProfile;
  settings: UserSettings;
}

interface LocalWorkspaceBackup {
  savedAtMs: number;
  profile: Partial<UserProfile> & { clientUpdatedAtMs?: number };
  settings: Partial<UserSettings> & { clientUpdatedAtMs?: number };
  ownedServers: WorkspaceServerSnapshot[];
  joinedServers?: WorkspaceJoinedServerSnapshot[];
  connectedApps: WorkspaceConnectedAppSnapshot[];
}

function getLocalSnapshotKey(userId: string): string {
  return `${WORKSPACE_STORAGE_PREFIX}${userId}`;
}

function getDeletedServersKey(userId: string): string {
  return `${DELETED_SERVERS_PREFIX}${userId}`;
}

function getDeletedChannelsKey(userId: string): string {
  return `${DELETED_CHANNELS_PREFIX}${userId}`;
}

export function readDeletedServerIdsLocally(userId: string): string[] {
  try {
    const raw = localStorage.getItem(getDeletedServersKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

function saveDeletedServerIdsLocally(userId: string, ids: string[]): void {
  try {
    localStorage.setItem(getDeletedServersKey(userId), JSON.stringify(Array.from(new Set(ids)).slice(-100)));
  } catch {
    // ignore storage quota errors
  }
}

export function readDeletedChannelIdsLocally(userId: string): string[] {
  try {
    const raw = localStorage.getItem(getDeletedChannelsKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

function saveDeletedChannelIdsLocally(userId: string, ids: string[]): void {
  try {
    localStorage.setItem(getDeletedChannelsKey(userId), JSON.stringify(Array.from(new Set(ids)).slice(-200)));
  } catch {
    // ignore storage quota errors
  }
}

export async function markServerDeleted(userId: string | undefined, serverId: string): Promise<void> {
  if (!serverId) return;
  if (userId) {
    const nextDeleted = Array.from(new Set([...readDeletedServerIdsLocally(userId), serverId]));
    saveDeletedServerIdsLocally(userId, nextDeleted);

    const local = readLocalWorkspaceBackup(userId);
    if (local) {
      local.ownedServers = local.ownedServers.filter((s) => s.id !== serverId);
      local.savedAtMs = Date.now();
      writeLocalWorkspaceBackup(userId, local);
    }
  }

  try {
    await markOwnedServerDeletedInFirestore(serverId);
  } catch (err) {
    console.error('Sunucu soft-delete bulut kaydı güncellenemedi:', err);
  }
}

export async function markChannelDeleted(
  userId: string | undefined,
  serverId: string,
  channelId: string
): Promise<void> {
  if (!serverId || !channelId) return;
  const effectiveUid = userId || auth?.currentUser?.uid;
  if (effectiveUid) {
    const nextDeleted = Array.from(new Set([...readDeletedChannelIdsLocally(effectiveUid), channelId]));
    saveDeletedChannelIdsLocally(effectiveUid, nextDeleted);

    const local = readLocalWorkspaceBackup(effectiveUid);
    if (local) {
      local.ownedServers = local.ownedServers.map((s) =>
        s.id === serverId ? { ...s, channels: (s.channels || []).filter((c) => c.id !== channelId) } : s
      );
      local.savedAtMs = Date.now();
      writeLocalWorkspaceBackup(effectiveUid, local);
    }
  }

  try {
    await softDeleteChannelInFirestore(serverId, channelId);
  } catch (err) {
    console.error('Kanal soft-delete bulut kaydı güncellenemedi:', err);
  }
}

export async function softDeleteOwnUserProfile(): Promise<void> {
  await softDeleteOwnUserInFirestore();
}

function readLocalWorkspaceBackup(userId: string): LocalWorkspaceBackup | null {
  try {
    const raw = localStorage.getItem(getLocalSnapshotKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LocalWorkspaceBackup;
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeLocalWorkspaceBackup(userId: string, backup: LocalWorkspaceBackup): void {
  try {
    localStorage.setItem(getLocalSnapshotKey(userId), JSON.stringify(backup));
  } catch {
    // ignore storage quota errors
  }
}

function mergeServerSnapshots(
  primary: WorkspaceServerSnapshot,
  secondary: WorkspaceServerSnapshot,
  deletedChannelSet: Set<string> = new Set()
): WorkspaceServerSnapshot {
  const bannedSet = new Set(
    [...(primary.bannedUserIds || []), ...(secondary.bannedUserIds || [])].filter(
      (id): id is string => typeof id === 'string' && id.length > 0
    )
  );
  const chanMap = new Map(
    (primary.channels || []).filter((c) => c && !deletedChannelSet.has(c.id)).map((c) => [c.id, c])
  );
  for (const c of secondary.channels || []) {
    if (c && !deletedChannelSet.has(c.id) && !chanMap.has(c.id)) chanMap.set(c.id, c);
  }
  const roleMap = new Map((primary.roles || []).map((r) => [r.id, r]));
  for (const r of secondary.roles || []) {
    if (!roleMap.has(r.id)) roleMap.set(r.id, r);
  }
  const memMap = new Map(
    (primary.members || []).filter((m) => m && !bannedSet.has(m.userId)).map((m) => [m.userId, m])
  );
  for (const m of secondary.members || []) {
    if (m && m.userId && !bannedSet.has(m.userId) && !memMap.has(m.userId)) {
      memMap.set(m.userId, m);
    }
  }
  const invMap = new Map((primary.invitations || []).map((i) => [i.code, i]));
  for (const i of secondary.invitations || []) {
    if (!invMap.has(i.code)) invMap.set(i.code, i);
  }
  return {
    ...primary,
    channels: Array.from(chanMap.values()),
    roles: Array.from(roleMap.values()),
    members: Array.from(memMap.values()),
    invitations: Array.from(invMap.values()),
    bannedUserIds: bannedSet.size > 0 ? Array.from(bannedSet) : primary.bannedUserIds,
  };
}

function mergeAndWriteLocalWorkspaceBackup(
  userId: string,
  snapshot: WorkspaceSnapshot,
  deletedSet: Set<string> = new Set(readDeletedServerIdsLocally(userId)),
  deletedChannelSet: Set<string> = new Set(readDeletedChannelIdsLocally(userId))
): void {
  const existing = readLocalWorkspaceBackup(userId);
  const ownedMap = new Map<string, WorkspaceServerSnapshot>();

  for (const srv of snapshot.ownedServers || []) {
    if (!srv || srv.deleted || deletedSet.has(srv.id)) continue;
    ownedMap.set(srv.id, {
      ...srv,
      channels: (srv.channels || []).filter((c) => c && !deletedChannelSet.has(c.id)),
    });
  }
  for (const oldSrv of existing?.ownedServers || []) {
    if (!oldSrv || oldSrv.deleted || deletedSet.has(oldSrv.id)) continue;
    const live = ownedMap.get(oldSrv.id);
    ownedMap.set(
      oldSrv.id,
      live
        ? mergeServerSnapshots(live, oldSrv, deletedChannelSet)
        : {
            ...oldSrv,
            channels: (oldSrv.channels || []).filter((c) => c && !deletedChannelSet.has(c.id)),
          }
    );
  }

  const joinedMap = new Map<string, WorkspaceJoinedServerSnapshot>();
  for (const js of snapshot.joinedServers || []) {
    if (js && js.id && !deletedSet.has(js.id)) joinedMap.set(js.id, js);
  }
  for (const oldJs of existing?.joinedServers || []) {
    if (oldJs && oldJs.id && !deletedSet.has(oldJs.id) && !joinedMap.has(oldJs.id)) {
      joinedMap.set(oldJs.id, oldJs);
    }
  }

  const appsMap = new Map<string, WorkspaceConnectedAppSnapshot>();
  for (const app of snapshot.connectedApps || []) {
    const k = app.appKey?.toLowerCase();
    if (k) appsMap.set(k, app);
  }
  for (const oldApp of existing?.connectedApps || []) {
    const k = oldApp.appKey?.toLowerCase();
    if (k && !appsMap.has(k)) appsMap.set(k, oldApp);
  }

  const liveSettingsMs = Number(snapshot.settings?.clientUpdatedAtMs || 0);
  const localSettingsMs = Number(existing?.settings?.clientUpdatedAtMs || 0);
  const liveProfileMs = Number(snapshot.profile?.clientUpdatedAtMs || 0);
  const localProfileMs = Number(existing?.profile?.clientUpdatedAtMs || 0);

  writeLocalWorkspaceBackup(userId, {
    savedAtMs: Date.now(),
    profile:
      existing?.profile && localProfileMs > liveProfileMs
        ? { ...snapshot.profile, ...existing.profile }
        : snapshot.profile,
    settings:
      existing?.settings && localSettingsMs > liveSettingsMs
        ? { ...snapshot.settings, ...existing.settings }
        : snapshot.settings,
    ownedServers: Array.from(ownedMap.values()),
    joinedServers: Array.from(joinedMap.values()),
    connectedApps: Array.from(appsMap.values()),
  });
}

let activeReconcilePromise: Promise<WorkspaceRestoreResult | null> | null = null;
const reconciledUsers = new Set<string>();
let debouncedBackupTimer: number | null = null;

export function isWorkspaceReconciledForUser(userId: string): boolean {
  return reconciledUsers.has(userId);
}

export async function reconcileAndBackupWorkspace(params: {
  firebaseUser: FirebaseUser | null;
  profile: UserProfile;
  settings: UserSettings;
  forceRecovery?: boolean;
}): Promise<WorkspaceRestoreResult | null> {
  if (activeReconcilePromise) {
    if (!params.forceRecovery) return activeReconcilePromise;
    await activeReconcilePromise.catch(() => null);
  }

  const run = async (): Promise<WorkspaceRestoreResult | null> => {
    const { firebaseUser, profile, settings, forceRecovery } = params;
    const userId = profile.userId;

    if (forceRecovery) {
      try {
        await apiFetch('/sync/recover-self', { method: 'POST', body: JSON.stringify({}) });
      } catch {
        // Non-fatal: continue with snapshot and cloud/local restore
      }
    }

    const apiSnapshot = await apiFetch<WorkspaceSnapshot>('/sync/snapshot');
    const localBackup = readLocalWorkspaceBackup(userId);
    const localDeleted = readDeletedServerIdsLocally(userId);
    const localDeletedChannels = readDeletedChannelIdsLocally(userId);
    const deletedChannelSet = new Set<string>(localDeletedChannels);

    let cloudData: CloudWorkspaceData | null = null;
    let cloudFetchFailed = false;
    let cloudErrorMessage = '';
    const hasFirebaseSession = Boolean(firebaseUser && !firebaseUser.isAnonymous);

    if (hasFirebaseSession) {
      try {
        cloudData = await fetchCloudWorkspaceFromFirestore();
      } catch (err) {
        // Bulut okuma hatasını ASLA "veri yok" olarak yorumlama ve mevcut durumu boşaltma
        cloudData = null;
        cloudFetchFailed = true;
        cloudErrorMessage = formatFirestoreErrorForUser(err);
      }
    }

    const deletedSet = new Set<string>([
      ...localDeleted,
      ...(cloudData?.deletedServerIds || []),
    ]);
    if (deletedSet.size > localDeleted.length) {
      saveDeletedServerIdsLocally(userId, Array.from(deletedSet));
    }

    const liveSettingsMs = Number(apiSnapshot.settings?.clientUpdatedAtMs || 0);
    const liveProfileMs = Number(apiSnapshot.profile?.clientUpdatedAtMs || 0);

    // Pick newest settings source (Firestore vs localStorage vs live SQLite)
    const cloudSettingsMs = Number(cloudData?.settings?.clientUpdatedAtMs || 0);
    const localSettingsMs = Number(localBackup?.settings?.clientUpdatedAtMs || 0);
    let restoreSettings: (Partial<UserSettings> & { clientUpdatedAtMs?: number }) | undefined;
    if (cloudData?.settings && cloudSettingsMs > liveSettingsMs && cloudSettingsMs >= localSettingsMs) {
      restoreSettings = { ...cloudData.settings };
      if (apiSnapshot.settings?.syncAppearanceAcrossSessions === false) {
        delete restoreSettings.theme;
        delete restoreSettings.chatTheme;
        delete restoreSettings.bubbleStyle;
        delete restoreSettings.fontSize;
        delete restoreSettings.messageDensity;
        delete restoreSettings.dmListPreviewMode;
        delete restoreSettings.showGamesInAutocomplete;
        delete restoreSettings.showFavoritesServer;
        delete restoreSettings.dmListActivityCards;
        restoreSettings.syncAppearanceAcrossSessions = false;
      }
      if (apiSnapshot.settings?.syncChatAcrossSessions === false) {
        delete restoreSettings.showEmbedImages;
        delete restoreSettings.showUploadedMedia;
        delete restoreSettings.showMediaAltText;
        delete restoreSettings.saveCameraUploadsToDevice;
        delete restoreSettings.videoUploadQuality;
        delete restoreSettings.dataSaverMode;
        delete restoreSettings.linkPreviewsEnabled;
        delete restoreSettings.showReactions;
        delete restoreSettings.convertEmoticons;
        delete restoreSettings.emojiAutocomplete;
        delete restoreSettings.spoilerDisplayMode;
        delete restoreSettings.stickersInAutocomplete;
        delete restoreSettings.swipeRightToReply;
        delete restoreSettings.doubleTapToReact;
        delete restoreSettings.doubleTapEmoji;
        restoreSettings.syncChatAcrossSessions = false;
      }
    } else if (localBackup?.settings && localSettingsMs > liveSettingsMs) {
      restoreSettings = localBackup.settings;
    }

    // Pick newest profile cosmetics source
    const cloudProfileMs = Number(cloudData?.profile?.clientUpdatedAtMs || 0);
    const localProfileMs = Number(localBackup?.profile?.clientUpdatedAtMs || 0);
    let restoreProfile: (Partial<UserProfile> & { clientUpdatedAtMs?: number }) | undefined;
    if (
      cloudData?.profile &&
      !cloudData.profile.deleted &&
      cloudProfileMs > liveProfileMs &&
      cloudProfileMs >= localProfileMs
    ) {
      restoreProfile = cloudData.profile;
    } else if (localBackup?.profile && localProfileMs > liveProfileMs) {
      restoreProfile = localBackup.profile;
    }

    const liveOwnedMap = new Map<string, WorkspaceServerSnapshot>(
      (apiSnapshot.ownedServers || []).map((s) => [s.id, s])
    );

    const serverHasMissingData = (backupSrv: WorkspaceServerSnapshot, liveSrv: WorkspaceServerSnapshot): boolean => {
      const bannedSet = new Set(liveSrv.bannedUserIds || []);
      const liveChans = new Set((liveSrv.channels || []).map((c) => c.id));
      if ((backupSrv.channels || []).some((c) => c && !deletedChannelSet.has(c.id) && !liveChans.has(c.id))) {
        return true;
      }
      const liveRoles = new Set((liveSrv.roles || []).map((r) => r.id));
      if ((backupSrv.roles || []).some((r) => !liveRoles.has(r.id))) return true;
      const liveMembers = new Set((liveSrv.members || []).map((m) => m.userId));
      if ((backupSrv.members || []).some((m) => m && m.userId && !bannedSet.has(m.userId) && !liveMembers.has(m.userId))) {
        return true;
      }
      const liveInvites = new Set((liveSrv.invitations || []).map((i) => i.code));
      if ((backupSrv.invitations || []).some((i) => !liveInvites.has(i.code))) return true;
      return false;
    };

    const serversToRestoreMap = new Map<string, WorkspaceServerSnapshot>();
    for (const srv of [...(cloudData?.ownedServers || []), ...(localBackup?.ownedServers || [])]) {
      if (!srv || srv.deleted || deletedSet.has(srv.id)) continue;
      const filteredSrv: WorkspaceServerSnapshot = {
        ...srv,
        channels: (srv.channels || []).filter((c) => c && !deletedChannelSet.has(c.id)),
      };
      const liveSrv = liveOwnedMap.get(filteredSrv.id);
      if (!liveSrv || serverHasMissingData(filteredSrv, liveSrv)) {
        const prev = serversToRestoreMap.get(filteredSrv.id);
        serversToRestoreMap.set(
          filteredSrv.id,
          prev ? mergeServerSnapshots(prev, filteredSrv, deletedChannelSet) : filteredSrv
        );
      }
    }
    const missingServers = Array.from(serversToRestoreMap.values());

    // Collect non-owned discoverable joined servers missing from SQLite
    const liveJoinedIds = new Set((apiSnapshot.joinedServers || []).map((js) => js.id));
    const missingJoinedMap = new Map<string, WorkspaceJoinedServerSnapshot>();
    for (const js of [...(cloudData?.joinedServers || []), ...(localBackup?.joinedServers || [])]) {
      if (js && js.id && !deletedSet.has(js.id) && !liveJoinedIds.has(js.id) && !missingJoinedMap.has(js.id)) {
        missingJoinedMap.set(js.id, js);
      }
    }
    for (const jid of cloudData?.joinedServerIds || []) {
      if (jid && !deletedSet.has(jid) && !liveJoinedIds.has(jid) && !missingJoinedMap.has(jid)) {
        missingJoinedMap.set(jid, {
          id: jid,
          name: 'Sunucu',
          iconUrl: null,
          isOwner: false,
          isFavorite: false,
        });
      }
    }
    const missingJoinedServers = Array.from(missingJoinedMap.values());

    // Collect connected apps missing from SQLite
    const liveAppKeys = new Set((apiSnapshot.connectedApps || []).map((a) => a.appKey.toLowerCase()));
    const missingAppsMap = new Map<string, WorkspaceConnectedAppSnapshot>();
    for (const app of [...(cloudData?.connectedApps || []), ...(localBackup?.connectedApps || [])]) {
      const k = app.appKey?.toLowerCase();
      if (k && !liveAppKeys.has(k) && !missingAppsMap.has(k)) {
        missingAppsMap.set(k, app);
      }
    }
    const missingApps = Array.from(missingAppsMap.values());

    let restoreResult: WorkspaceRestoreResult | null = null;
    if (
      restoreSettings ||
      restoreProfile ||
      missingServers.length > 0 ||
      missingJoinedServers.length > 0 ||
      missingApps.length > 0
    ) {
      restoreResult = await apiFetch<WorkspaceRestoreResult>('/sync/restore', {
        method: 'POST',
        body: JSON.stringify({
          settings: restoreSettings,
          profile: restoreProfile,
          ownedServers: missingServers,
          joinedServers: missingJoinedServers,
          connectedApps: missingApps,
        }),
      });

      const didRestoreSomething =
        restoreResult.restored.settingsRestored ||
        restoreResult.restored.profileRestored ||
        restoreResult.restored.serversCreated > 0 ||
        restoreResult.restored.channelsCreated > 0 ||
        (restoreResult.restored.membersRestored || 0) > 0 ||
        (restoreResult.restored.joinedServersRestored || 0) > 0 ||
        restoreResult.restored.appsCreated > 0;

      if (didRestoreSomething && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('orbit:workspace-restored', { detail: restoreResult }));
      }
    }

    const finalSnapshot = restoreResult
      ? await apiFetch<WorkspaceSnapshot>('/sync/snapshot')
      : apiSnapshot;

    // Yerel yedeği her durumda koruyucu biçimde birleştir (asla boşaltma)
    mergeAndWriteLocalWorkspaceBackup(userId, finalSnapshot, deletedSet, deletedChannelSet);

    const baseResult: WorkspaceRestoreResult = restoreResult || {
      ok: true,
      restored: {
        settingsRestored: false,
        profileRestored: false,
        serversCreated: 0,
        channelsCreated: 0,
        rolesCreated: 0,
        appsCreated: 0,
      },
      profile: finalSnapshot.profile || profile,
      settings: finalSnapshot.settings || settings,
    };

    if (!hasFirebaseSession) {
      reconciledUsers.add(userId);
      return { ...baseResult, cloudStatus: 'skipped' };
    }

    if (cloudFetchFailed) {
      // Okuma başarısızsa senkronizasyonu tamamlanmış sayma ve Firestore'un üzerine yazma
      return {
        ...baseResult,
        ok: false,
        cloudStatus: 'error',
        cloudError: cloudErrorMessage,
      };
    }

    if (cloudData?.profile?.deleted === true) {
      return { ...baseResult, cloudStatus: 'skipped' };
    }

    reconciledUsers.add(userId);

    try {
      const joinedServerIdsHint = (finalSnapshot.joinedServers || []).map((js) => js.id);
      await syncUserToFirestore(
        finalSnapshot.profile || profile,
        finalSnapshot.settings || settings,
        joinedServerIdsHint
      );
      await syncWorkspaceServersToFirestore(
        finalSnapshot.ownedServers || [],
        finalSnapshot.connectedApps || [],
        Array.from(deletedSet),
        finalSnapshot.joinedServers || [],
        localDeletedChannels
      );
      return { ...baseResult, cloudStatus: 'ok' };
    } catch (writeErr) {
      const writeErrMsg = formatFirestoreErrorForUser(writeErr);
      return {
        ...baseResult,
        ok: false,
        cloudStatus: 'error',
        cloudError: writeErrMsg,
      };
    }
  };

  activeReconcilePromise = run().finally(() => {
    activeReconcilePromise = null;
  });

  return activeReconcilePromise;
}

export async function pushWorkspaceBackupNow(firebaseUser?: FirebaseUser | null): Promise<WorkspaceSnapshot> {
  if (activeReconcilePromise) {
    await activeReconcilePromise.catch(() => null);
  }
  const snapshot = await apiFetch<WorkspaceSnapshot>('/sync/snapshot');
  const userId = snapshot.profile.userId;
  const deletedIds = readDeletedServerIdsLocally(userId);
  const deletedChannelIds = readDeletedChannelIdsLocally(userId);

  mergeAndWriteLocalWorkspaceBackup(userId, snapshot, new Set(deletedIds), new Set(deletedChannelIds));

  if (firebaseUser && !firebaseUser.isAnonymous && isWorkspaceReconciledForUser(userId)) {
    const joinedServerIdsHint = (snapshot.joinedServers || []).map((js) => js.id);
    await syncUserToFirestore(snapshot.profile, snapshot.settings, joinedServerIdsHint);
    await syncWorkspaceServersToFirestore(
      snapshot.ownedServers || [],
      snapshot.connectedApps || [],
      deletedIds,
      snapshot.joinedServers || [],
      deletedChannelIds
    );
  }

  return snapshot;
}

export function scheduleWorkspaceBackup(delayMs = 700): void {
  if (typeof window === 'undefined') return;
  if (debouncedBackupTimer !== null) {
    window.clearTimeout(debouncedBackupTimer);
  }
  debouncedBackupTimer = window.setTimeout(() => {
    debouncedBackupTimer = null;
    void (async () => {
      try {
        if (activeReconcilePromise) {
          await activeReconcilePromise.catch(() => null);
        }
        const snapshot = await apiFetch<WorkspaceSnapshot>('/sync/snapshot');
        const userId = snapshot.profile.userId;
        if (!isWorkspaceReconciledForUser(userId)) return;

        const deletedIds = readDeletedServerIdsLocally(userId);
        const deletedChannelIds = readDeletedChannelIdsLocally(userId);
        mergeAndWriteLocalWorkspaceBackup(userId, snapshot, new Set(deletedIds), new Set(deletedChannelIds));
        if (auth?.currentUser && !auth.currentUser.isAnonymous) {
          const joinedServerIdsHint = (snapshot.joinedServers || []).map((js) => js.id);
          await syncUserToFirestore(snapshot.profile, snapshot.settings, joinedServerIdsHint);
          await syncWorkspaceServersToFirestore(
            snapshot.ownedServers || [],
            snapshot.connectedApps || [],
            deletedIds,
            snapshot.joinedServers || [],
            deletedChannelIds
          );
        }
      } catch (err) {
        console.warn('Zamanlanmış bulut yedeği başarısız (yerel yedek korundu):', formatFirestoreErrorForUser(err));
      }
    })();
  }, delayMs);
}
