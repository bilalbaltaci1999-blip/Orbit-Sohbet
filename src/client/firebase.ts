/**
 * ORBIT Firebase & Firestore Veri Katmanı
 * ---------------------------------------------------------------------------
 * SABİT FIREBASE HEDEFİ (DEĞİŞTİRİLEMEZ — tek kaynak: firebase-applet-config.json):
 *   - projectId:           top-indexer-5pjks
 *   - firestoreDatabaseId: ai-studio-orbit-63867d78-d003-4a6b-a799-2de0e7857b54
 *
 * DEĞİŞTİRİLEMEZ FIRESTORE KOLEKSİYON YAPISI (ŞEMA SABİTİ):
 *   - /users/{uid}                                       -> Herkese açık (giriş yapmış) profil & kozmetik alanları (PII/e-posta içermez)
 *   - /users/{uid}/private/account                       -> Yalnızca belge sahibine açık hassas hesap verisi (e-posta, kimlik sağlayıcı)
 *   - /users/{uid}/preferences/default                   -> Yalnızca belge sahibine açık arayüz, bildirim ve gizlilik tercihleri
 *   - /users/{uid}/ownedServers/{serverId}               -> Yalnızca belge sahibine açık sunucu, kanal, rol, üye ve davet yedeği
 *   - /users/{uid}/workspaceMeta/default                 -> Yalnızca belge sahibine açık silinmiş sunucu mezar taşları ve bağlı uygulamalar
 *   - /users/{uid}/readCursors/{cursorId}                -> Yalnızca belge sahibine açık kanal/DM okundu imleçleri
 *   - /servers/{serverId}                                -> Üyelerle paylaşılan sunucu belgesi (ownerId, memberIds, soft-delete)
 *   - /servers/{serverId}/channels/{channelId}           -> Sunucu kanalları (sahip yönetir, üyeler okur, soft-delete)
 *   - /servers/{serverId}/channels/{channelId}/messages/{messageId} -> Kanal mesajları (üyeler okur/yazar, yazar düzenler/soft-delete)
 *   - /test/connection                                   -> Giriş yapmış kullanıcılar için bağlantı sağlık kontrolü belgesi
 *
 * KRİTİK KURALLAR:
 *   1. Yukarıdaki koleksiyon adlarını ve yollarını ASLA değiştirme.
 *   2. Hiçbir belgede setDoc(..., { merge: true }) olmadan tam üzerine yazma yapma.
 *   3. Gerçek silme (deleteDoc) veya toplu silme (batch/collection wipe) ASLA kullanma; tüm silmeler soft delete (deleted: true, deletedAt, deletedBy) ile yapılır.
 *   4. Anonim giriş (signInAnonymously) kullanma; yalnızca Google veya E-posta/Şifre + browserLocalPersistence kullan.
 */
import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  createUserWithEmailAndPassword,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  UserProfile,
  UserSettings,
  WorkspaceConnectedAppSnapshot,
  WorkspaceJoinedServerSnapshot,
  WorkspaceMemberSnapshot,
  WorkspaceServerSnapshot,
} from '../shared/types.ts';

export const PINNED_FIREBASE_TARGET = Object.freeze({
  projectId: firebaseConfig.projectId,
  firestoreDatabaseId: firebaseConfig.firestoreDatabaseId,
});

export const FIRESTORE_COLLECTIONS = Object.freeze({
  USERS: 'users',
  USER_PRIVATE: 'private',
  USER_PREFERENCES: 'preferences',
  OWNED_SERVERS: 'ownedServers',
  WORKSPACE_META: 'workspaceMeta',
  READ_CURSORS: 'readCursors',
  SERVERS: 'servers',
  CHANNELS: 'channels',
  MESSAGES: 'messages',
  TEST: 'test',
});

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

const isConfigured =
  Boolean(firebaseConfig?.apiKey) &&
  Boolean(firebaseConfig?.projectId) &&
  firebaseConfig.projectId !== 'remixed-project-id';

const app = isConfigured ? initializeApp(firebaseConfig) : null;
export const auth = app ? getAuth(app) : null;
/* CRITICAL: Pass firestoreDatabaseId to getFirestore */
export const db = app ? getFirestore(app, firebaseConfig.firestoreDatabaseId) : null;

let persistencePromise: Promise<void> | null = null;

export function ensureFirebasePersistence(): Promise<void> {
  if (!auth || typeof window === 'undefined') return Promise.resolve();
  if (!persistencePromise) {
    persistencePromise = setPersistence(auth, browserLocalPersistence).catch((err) => {
      console.warn('Firebase browserLocalPersistence ayarlanamadı:', err);
    });
  }
  return persistencePromise;
}

if (typeof window !== 'undefined' && auth) {
  void ensureFirebasePersistence();
}

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid,
      email: auth?.currentUser?.email,
      emailVerified: auth?.currentUser?.emailVerified,
      isAnonymous: auth?.currentUser?.isAnonymous,
      tenantId: auth?.currentUser?.tenantId,
      providerInfo:
        auth?.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function formatFirestoreErrorForUser(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  let extracted = raw;
  try {
    const parsed = JSON.parse(raw) as { error?: string };
    if (parsed && typeof parsed.error === 'string') {
      extracted = parsed.error;
    }
  } catch {
    // plain error string
  }
  const lower = extracted.toLowerCase();
  if (lower.includes('permission-denied') || lower.includes('insufficient permissions')) {
    return 'Bulut verilerine erişim izni reddedildi. Lütfen oturumunuzu yenileyip tekrar deneyin.';
  }
  if (lower.includes('unavailable') || lower.includes('offline') || lower.includes('network')) {
    return 'Bulut veritabanına ulaşılamıyor. İnternet bağlantınızı kontrol edip tekrar deneyin.';
  }
  if (lower.includes('deadline-exceeded') || lower.includes('timeout')) {
    return 'Bulut senkronizasyonu zaman aşımına uğradı. Mevcut verileriniz korundu; tekrar deneyebilirsiniz.';
  }
  if (lower.includes('quota')) {
    return 'Günlük bulut okuma/yazma kotası doldu. Mevcut verileriniz yerel olarak korundu.';
  }
  return 'Bulut senkronizasyonu sırasında bir hata oluştu. Mevcut verileriniz değiştirilmedi.';
}

export async function testConnection(): Promise<void> {
  if (!db || !auth?.currentUser) return;
  try {
    await getDocFromServer(doc(db, FIRESTORE_COLLECTIONS.TEST, 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export function mapFirebaseAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  const host = typeof window !== 'undefined' ? window.location.hostname : '';
  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Google oturum açma penceresi kapatıldı. Devam etmek için tekrar deneyin.';
    case 'auth/popup-blocked':
      return 'Tarayıcınız açılır pencereyi (popup) engelledi. Adres çubuğundan açılır pencerelere izin verip tekrar deneyin.';
    case 'auth/unauthorized-domain':
      return `Bu alan adı (${host || 'mevcut alan adı'}) Firebase yetkili alan adları listesinde bulunmuyor. Firebase Console > Authentication > Authorized domains bölümüne ekleyin.`;
    case 'auth/operation-not-allowed':
      return 'Bu giriş yöntemi Firebase projesinde henüz etkinleştirilmemiş.';
    case 'auth/network-request-failed':
      return 'Kimlik doğrulama sunucusuna ulaşılamadı. İnternet bağlantınızı kontrol edin.';
    case 'auth/account-exists-with-different-credential':
      return 'Bu e-posta adresi farklı bir giriş yöntemiyle kayıtlı.';
    case 'auth/web-storage-unsupported':
      return 'Tarayıcı çerezleri veya yerel depolama kapalı. Giriş için lütfen tarayıcı depolamasına izin verin.';
    case 'auth/too-many-requests':
      return 'Çok fazla deneme yapıldı. Lütfen kısa bir süre bekleyip tekrar deneyin.';
    case 'auth/user-disabled':
      return 'Bu hesap devre dışı bırakılmış.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'E-posta adresi veya şifre hatalı.';
    case 'auth/email-already-in-use':
      return 'Bu e-posta adresi zaten kullanımda.';
    case 'auth/weak-password':
      return 'Şifreniz güvenlik gereksinimlerini karşılamıyor.';
    case 'auth/invalid-api-key':
    case 'auth/app-not-authorized':
      return 'Firebase uygulama anahtarı veya proje yapılandırması geçersiz.';
    case 'auth/internal-error':
      return 'Kimlik doğrulaması sırasında geçici bir bağlantı hatası oluştu. Lütfen tekrar deneyin.';
    default:
      return err instanceof Error && err.message
        ? err.message
        : 'Oturum açma başlatılamadı.';
  }
}

export async function signInWithFirebaseGoogle(): Promise<{
  firebaseUser: FirebaseUser;
  idToken: string;
}> {
  if (!auth) {
    throw new Error('Firebase kimlik doğrulama yapılandırılmamış.');
  }
  await ensureFirebasePersistence();
  const result = await signInWithPopup(auth, googleProvider);
  const idToken = await result.user.getIdToken(true);
  return { firebaseUser: result.user, idToken };
}

export async function signInWithFirebaseEmail(
  email: string,
  password: string
): Promise<{ firebaseUser: FirebaseUser; idToken: string }> {
  if (!auth) {
    throw new Error('Firebase kimlik doğrulama yapılandırılmamış.');
  }
  await ensureFirebasePersistence();
  const result = await signInWithEmailAndPassword(auth, email.trim(), password);
  const idToken = await result.user.getIdToken(true);
  return { firebaseUser: result.user, idToken };
}

export async function registerWithFirebaseEmail(
  email: string,
  password: string
): Promise<{ firebaseUser: FirebaseUser; idToken: string }> {
  if (!auth) {
    throw new Error('Firebase kimlik doğrulama yapılandırılmamış.');
  }
  await ensureFirebasePersistence();
  const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
  const idToken = await result.user.getIdToken(true);
  return { firebaseUser: result.user, idToken };
}

export async function sendFirebasePasswordReset(email: string): Promise<void> {
  if (!auth) return;
  await sendPasswordResetEmail(auth, email.trim());
}

export async function consumeFirebaseRedirectResult(): Promise<
  | { firebaseUser: FirebaseUser; idToken: string }
  | { error: string }
  | null
> {
  if (!auth) return null;
  try {
    await ensureFirebasePersistence();
    const result = await getRedirectResult(auth);
    if (!result?.user) return null;
    const idToken = await result.user.getIdToken(true);
    return { firebaseUser: result.user, idToken };
  } catch (err) {
    return { error: mapFirebaseAuthError(err) };
  }
}

export async function signOutFirebase(): Promise<void> {
  if (!auth || !auth.currentUser) return;
  await signOut(auth);
}

function isSafeDocId(id: string): boolean {
  return typeof id === 'string' && id.length > 0 && id.length <= 128 && /^[a-zA-Z0-9_\-]+$/.test(id);
}

function clipStr(value: unknown, maxLen: number): string {
  return typeof value === 'string' ? value.slice(0, maxLen) : '';
}

function sanitizeUrlField(value: unknown, maxLen: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (/^https?:\/\//i.test(trimmed)) return trimmed.slice(0, maxLen);
  if (trimmed.startsWith('/uploads/') || trimmed.startsWith('/assets/')) return trimmed.slice(0, maxLen);
  return undefined;
}

function isNonAnonymousSignedInUser(user: FirebaseUser | null | undefined): user is FirebaseUser {
  return Boolean(user && user.uid && !user.isAnonymous);
}

/**
 * Kullanıcı profil belgesini (users/{uid}) asla tüm belgenin üzerine yazmadan,
 * belge yoksa oluşturarak ve varsa sadece gerekli güncel alanları { merge: true } ile birleştirerek günceller.
 * Hassas PII (e-posta) yalnızca sahibine özel /users/{uid}/private/account belgesine yazılır.
 */
export async function syncUserToFirestore(
  profile: UserProfile,
  settings?: UserSettings | null,
  joinedServerIdsHint?: string[]
): Promise<void> {
  if (!db || !isNonAnonymousSignedInUser(auth?.currentUser)) return;
  const currentUser = auth!.currentUser!;
  const uid = currentUser.uid;
  const userPath = `${FIRESTORE_COLLECTIONS.USERS}/${uid}`;
  const userRef = doc(db, FIRESTORE_COLLECTIONS.USERS, uid);
  const privatePath = `${FIRESTORE_COLLECTIONS.USERS}/${uid}/${FIRESTORE_COLLECTIONS.USER_PRIVATE}/account`;
  const privateRef = doc(db, FIRESTORE_COLLECTIONS.USERS, uid, FIRESTORE_COLLECTIONS.USER_PRIVATE, 'account');

  const safeEmail = (currentUser.email || profile.email || 'user@orbit.app').trim().slice(0, 180);
  const safeDisplayName = (profile.displayName || 'Orbit Üyesi').trim().slice(0, 40) || 'Orbit Üyesi';
  const rawUsername = (profile.username || 'orbit_user').trim();
  const safeUsername = (rawUsername.length >= 3 ? rawUsername : `usr_${rawUsername}`).slice(0, 30);
  const safePhotoUrl =
    sanitizeUrlField(profile.avatarUrl, 500) || sanitizeUrlField(currentUser.photoURL, 500);
  const safeCustomStatus = clipStr(profile.customStatus, 80).trim();
  const safeStatus = (['online', 'idle', 'dnd', 'offline'] as const).includes(profile.preferredStatus)
    ? profile.preferredStatus
    : 'online';
  const safeNitroTier = profile.nitroTier === 'nitro' ? 'nitro' : 'none';
  const authProvider = currentUser.providerData.some((p) => p.providerId === 'google.com')
    ? 'google'
    : 'email';

  const safeWebsite = sanitizeUrlField(profile.websiteUrl, 180) || '';
  const safeFeatured =
    typeof profile.featuredBadge === 'string' && profile.featuredBadge.trim()
      ? profile.featuredBadge.trim().slice(0, 60)
      : undefined;
  const safeShowcaseBadges = Array.isArray(profile.showcaseBadges)
    ? profile.showcaseBadges
        .filter((x): x is string => typeof x === 'string' && x.length > 0)
        .slice(0, 4)
        .map((x) => x.slice(0, 60))
    : [];
  const safeShowcaseAchievements = Array.isArray(profile.showcaseAchievements)
    ? profile.showcaseAchievements
        .filter((x): x is string => typeof x === 'string' && x.length > 0)
        .slice(0, 4)
        .map((x) => x.slice(0, 60))
    : [];
  const incomingUpdatedAtMs = Math.max(0, Math.floor(Number(profile.clientUpdatedAtMs || Date.now())));

  try {
    const existingSnap = await getDoc(userRef);
    const existingData = existingSnap.exists() ? existingSnap.data() : null;

    if (existingData?.deleted === true) {
      // Silinmiş hesabı otomatik üzerine yazıp diriltme
      return;
    }

    const existingUpdatedAtMs = Number(existingData?.clientUpdatedAtMs || 0);
    const existingHasNewerState = Boolean(existingData) && existingUpdatedAtMs > incomingUpdatedAtMs;

    const mergedJoinedSet = new Set<string>();
    if (Array.isArray(existingData?.joinedServerIds)) {
      for (const sid of existingData.joinedServerIds) {
        if (isSafeDocId(sid)) mergedJoinedSet.add(sid);
      }
    }
    if (Array.isArray(joinedServerIdsHint)) {
      for (const sid of joinedServerIdsHint) {
        if (isSafeDocId(sid)) mergedJoinedSet.add(sid);
      }
    }
    if (profile.featuredServerId && isSafeDocId(profile.featuredServerId)) {
      mergedJoinedSet.add(profile.featuredServerId);
    }
    const safeJoinedServerIds = Array.from(mergedJoinedSet).slice(0, 50);

    if (!existingData) {
      const createPayload: Record<string, unknown> = {
        uid,
        displayName: safeDisplayName,
        username: safeUsername,
        preferredStatus: safeStatus,
        customStatus: safeCustomStatus,
        bio: clipStr(profile.bio, 300),
        bannerColor: clipStr(profile.bannerColor || '#4F46E5', 16),
        bannerPreset: clipStr(profile.bannerPreset || 'none', 32),
        avatarFrame: clipStr(profile.avatarFrame || 'none', 40),
        profileEffect: clipStr(profile.profileEffect || 'none', 40),
        displayNameStyle: clipStr(profile.displayNameStyle || 'default', 32),
        nameplateStyle: clipStr(profile.nameplateStyle || 'none', 32),
        cardFrameStyle: clipStr(profile.cardFrameStyle || 'none', 32),
        pronouns: clipStr(profile.pronouns, 30),
        websiteUrl: safeWebsite,
        activityType: clipStr(profile.activityType, 20),
        activityText: clipStr(profile.activityText, 60),
        profileThemeColor: clipStr(profile.profileThemeColor || '#7C3AED', 16),
        showcaseBadges: safeShowcaseBadges,
        showcaseAchievements: safeShowcaseAchievements,
        nitroTier: safeNitroTier,
        joinedServerIds: safeJoinedServerIds,
        deleted: false,
        clientUpdatedAtMs: incomingUpdatedAtMs,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (profile.featuredServerId && isSafeDocId(profile.featuredServerId)) {
        createPayload.featuredServerId = clipStr(profile.featuredServerId, 128);
      }
      if (safePhotoUrl) createPayload.photoUrl = safePhotoUrl;
      if (safeFeatured) createPayload.featuredBadge = safeFeatured;

      await setDoc(userRef, createPayload, { merge: true });
    } else if (!existingHasNewerState) {
      // Yalnızca değişen/gerekli alanları güncelle; mevcut createdAt, photoUrl ve üyelikleri koru
      const mergePayload: Record<string, unknown> = {
        uid,
        displayName: safeDisplayName,
        username: safeUsername,
        preferredStatus: safeStatus,
        customStatus: safeCustomStatus,
        bio: clipStr(profile.bio, 300),
        bannerColor: clipStr(profile.bannerColor || '#4F46E5', 16),
        bannerPreset: clipStr(profile.bannerPreset || 'none', 32),
        avatarFrame: clipStr(profile.avatarFrame || 'none', 40),
        profileEffect: clipStr(profile.profileEffect || 'none', 40),
        displayNameStyle: clipStr(profile.displayNameStyle || 'default', 32),
        nameplateStyle: clipStr(profile.nameplateStyle || 'none', 32),
        cardFrameStyle: clipStr(profile.cardFrameStyle || 'none', 32),
        pronouns: clipStr(profile.pronouns, 30),
        websiteUrl: safeWebsite,
        activityType: clipStr(profile.activityType, 20),
        activityText: clipStr(profile.activityText, 60),
        profileThemeColor: clipStr(profile.profileThemeColor || '#7C3AED', 16),
        showcaseBadges: safeShowcaseBadges,
        showcaseAchievements: safeShowcaseAchievements,
        nitroTier: safeNitroTier,
        joinedServerIds: safeJoinedServerIds,
        deleted: false,
        clientUpdatedAtMs: incomingUpdatedAtMs,
        updatedAt: serverTimestamp(),
      };
      if (!existingData.createdAt) {
        mergePayload.createdAt = serverTimestamp();
      }
      if (profile.featuredServerId && isSafeDocId(profile.featuredServerId)) {
        mergePayload.featuredServerId = clipStr(profile.featuredServerId, 128);
      } else if (existingData.featuredServerId) {
        mergePayload.featuredServerId = existingData.featuredServerId;
      }
      if (safePhotoUrl) {
        mergePayload.photoUrl = safePhotoUrl;
      }
      if (safeFeatured) {
        mergePayload.featuredBadge = safeFeatured;
      }

      await setDoc(userRef, mergePayload, { merge: true });
    } else if (safeJoinedServerIds.length > (existingData.joinedServerIds?.length || 0)) {
      // Mevcut bulut profili daha yeniyse yalnızca yeni katılınan sunucuları ekle
      const joinPatch: Record<string, unknown> = {
        joinedServerIds: safeJoinedServerIds,
        updatedAt: serverTimestamp(),
      };
      if (typeof existingData.deleted !== 'boolean') {
        joinPatch.deleted = false;
      }
      if (!existingData.createdAt) {
        joinPatch.createdAt = serverTimestamp();
      }
      await setDoc(userRef, joinPatch, { merge: true });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }

  // E-posta ve sağlayıcı bilgisini yalnızca kullanıcıya özel alt belgeye yaz
  try {
    await setDoc(
      privateRef,
      {
        uid,
        email: safeEmail,
        authProvider,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, privatePath);
  }

  if (settings) {
    const prefPath = `${FIRESTORE_COLLECTIONS.USERS}/${uid}/${FIRESTORE_COLLECTIONS.USER_PREFERENCES}/default`;
    const prefRef = doc(db, FIRESTORE_COLLECTIONS.USERS, uid, FIRESTORE_COLLECTIONS.USER_PREFERENCES, 'default');
    try {
      const existingPrefSnap = await getDoc(prefRef);
      const existingPrefMs = existingPrefSnap.exists() ? Number(existingPrefSnap.data()?.clientUpdatedAtMs || 0) : 0;
      const incomingPrefMs = Math.max(0, Math.floor(Number(settings.clientUpdatedAtMs || Date.now())));
      if (existingPrefSnap.exists() && existingPrefMs > incomingPrefMs) {
        return;
      }
      const pinnedIds = Array.isArray(settings.pinnedFriendIds)
        ? settings.pinnedFriendIds
            .filter((id): id is string => typeof id === 'string' && id.length > 0)
            .slice(0, 30)
            .map((id) => id.slice(0, 128))
        : [];
      const prefPayload = {
        uid,
        theme: settings.theme,
        chatTheme: clipStr(settings.chatTheme || 'cosmic', 32),
        bubbleStyle: clipStr(settings.bubbleStyle || 'modern', 32),
        fontSize: settings.fontSize,
        messageDensity: settings.messageDensity,
        inAppNotifications: Boolean(settings.inAppNotifications),
        pushNotifications: Boolean(settings.pushNotifications),
        soundEnabled: Boolean(settings.soundEnabled),
        dndMode: Boolean(settings.dndMode),
        showOnlineStatus: Boolean(settings.showOnlineStatus),
        dmPermission: settings.dmPermission,
        friendRequestsAllowed: Boolean(settings.friendRequestsAllowed),
        reducedMotion: Boolean(settings.reducedMotion),
        autoplayAnimations: settings.autoplayAnimations !== false,
        keyboardNavHints: Boolean(settings.keyboardNavHints),
        profileVisitVisibility: settings.profileVisitVisibility !== false,
        activityVisibility: settings.activityVisibility !== false,
        sensitiveMediaFilter:
          settings.sensitiveMediaFilter === 'show' || settings.sensitiveMediaFilter === 'block'
            ? settings.sensitiveMediaFilter
            : 'blur',
        linkPreviewsEnabled: settings.linkPreviewsEnabled !== false,
        messageRequestsEnabled: settings.messageRequestsEnabled !== false,
        analyticsOptIn: settings.analyticsOptIn !== false,
        personalizeExperience: settings.personalizeExperience !== false,
        pinnedFriendIds: pinnedIds,
        syncAppearanceAcrossSessions: settings.syncAppearanceAcrossSessions !== false,
        dmListPreviewMode:
          settings.dmListPreviewMode === 'unread_only' || settings.dmListPreviewMode === 'none'
            ? settings.dmListPreviewMode
            : 'all',
        showGamesInAutocomplete: settings.showGamesInAutocomplete !== false,
        showFavoritesServer: settings.showFavoritesServer !== false,
        dmListActivityCards: settings.dmListActivityCards !== false,
        showEmbedImages: settings.showEmbedImages !== false,
        showUploadedMedia: settings.showUploadedMedia !== false,
        showMediaAltText: settings.showMediaAltText !== false,
        saveCameraUploadsToDevice: Boolean(settings.saveCameraUploadsToDevice),
        videoUploadQuality:
          settings.videoUploadQuality === 'best' || settings.videoUploadQuality === 'data_saver'
            ? settings.videoUploadQuality
            : 'standard',
        dataSaverMode: Boolean(settings.dataSaverMode),
        showReactions: settings.showReactions !== false,
        convertEmoticons: settings.convertEmoticons !== false,
        emojiAutocomplete: settings.emojiAutocomplete !== false,
        spoilerDisplayMode:
          settings.spoilerDisplayMode === 'always' || settings.spoilerDisplayMode === 'moderated'
            ? settings.spoilerDisplayMode
            : 'on_click',
        stickersInAutocomplete: settings.stickersInAutocomplete !== false,
        swipeRightToReply: settings.swipeRightToReply !== false,
        doubleTapToReact: settings.doubleTapToReact !== false,
        doubleTapEmoji: clipStr(settings.doubleTapEmoji || '❤️', 16) || '❤️',
        syncChatAcrossSessions: settings.syncChatAcrossSessions !== false,
        clientUpdatedAtMs: incomingPrefMs,
        updatedAt: serverTimestamp(),
      };
      await setDoc(prefRef, prefPayload, { merge: true });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, prefPath);
    }
  }
}

export async function softDeleteOwnUserInFirestore(): Promise<void> {
  if (!db || !isNonAnonymousSignedInUser(auth?.currentUser)) return;
  const uid = auth!.currentUser!.uid;
  const userPath = `${FIRESTORE_COLLECTIONS.USERS}/${uid}`;
  const userRef = doc(db, FIRESTORE_COLLECTIONS.USERS, uid);
  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) return;
    await setDoc(
      userRef,
      {
        deleted: true,
        deletedAt: serverTimestamp(),
        deletedBy: uid,
        preferredStatus: 'offline',
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function syncWorkspaceServersToFirestore(
  ownedServers: WorkspaceServerSnapshot[],
  connectedApps: WorkspaceConnectedAppSnapshot[],
  deletedServerIds: string[],
  joinedServers: WorkspaceJoinedServerSnapshot[] = [],
  deletedChannelIds: string[] = []
): Promise<void> {
  if (!db || !isNonAnonymousSignedInUser(auth?.currentUser)) return;
  const uid = auth!.currentUser!.uid;
  const deletedSet = new Set(deletedServerIds.filter(isSafeDocId));
  const deletedChannelSet = new Set(deletedChannelIds.filter(isSafeDocId));
  const nowMs = Date.now();

  for (const srv of ownedServers.slice(0, 25)) {
    if (!isSafeDocId(srv.id) || deletedSet.has(srv.id)) continue;
    const serverPath = `${FIRESTORE_COLLECTIONS.USERS}/${uid}/${FIRESTORE_COLLECTIONS.OWNED_SERVERS}/${srv.id}`;
    const serverRef = doc(db, FIRESTORE_COLLECTIONS.USERS, uid, FIRESTORE_COLLECTIONS.OWNED_SERVERS, srv.id);

    const safeChannels = (srv.channels || [])
      .filter((ch) => ch && isSafeDocId(ch.id) && !deletedChannelSet.has(ch.id))
      .slice(0, 100)
      .map((ch) => ({
        id: clipStr(ch.id, 128),
        parentId: ch.parentId ? clipStr(ch.parentId, 128) : null,
        name: clipStr(ch.name || 'kanal', 40) || 'kanal',
        topic: clipStr(ch.topic, 200),
        type: ch.type,
        position: Math.max(0, Math.floor(Number(ch.position || 0))),
        isPrivate: Boolean(ch.isPrivate),
        isStage: Boolean(ch.isStage),
        isLocked: Boolean(ch.isLocked),
        slowmodeSeconds: Math.max(0, Math.min(86400, Math.floor(Number(ch.slowmodeSeconds || 0)))),
        deleted: false,
      }));

    const safeRoles = (srv.roles || []).slice(0, 50).map((r) => ({
      id: clipStr(r.id, 128),
      name: clipStr(r.name || 'rol', 40) || 'rol',
      color: clipStr(r.color || '#94A3B8', 16),
      position: Math.max(0, Math.floor(Number(r.position || 0))),
      isDefault: Boolean(r.isDefault),
      isAdmin: Boolean(r.isAdmin),
      hoist: Boolean(r.hoist),
      mentionable: Boolean(r.mentionable),
      icon: clipStr(r.icon, 16),
      description: clipStr(r.description, 200),
      isBoosterRole: Boolean(r.isBoosterRole),
      permissions: Array.isArray(r.permissions) ? r.permissions.slice(0, 50) : [],
    }));

    const bannedSet = new Set(
      (srv.bannedUserIds || []).filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
    );

    const sanitizeMemberEntry = (m: Partial<WorkspaceMemberSnapshot> & { userId: string }) => ({
      userId: clipStr(m.userId.trim(), 128),
      emailHash:
        typeof m.emailHash === 'string' && /^[a-f0-9]{64}$/i.test(m.emailHash)
          ? m.emailHash.toLowerCase()
          : '',
      username: clipStr((m.username || 'uye').trim(), 40) || 'uye',
      discriminator: clipStr(m.discriminator || '0001', 12) || '0001',
      displayName: clipStr((m.displayName || m.username || 'ORBIT Üyesi').trim(), 40) || 'ORBIT Üyesi',
      avatarUrl: sanitizeUrlField(m.avatarUrl, 500) || null,
      bannerColor: clipStr(m.bannerColor || '#4F46E5', 16),
      bio: clipStr(m.bio || '', 300),
      nickname: m.nickname ? clipStr(m.nickname, 40) : null,
      serverPronouns: clipStr(m.serverPronouns || '', 30),
      serverBio: clipStr(m.serverBio || '', 240),
      serverAvatarFrame: clipStr(m.serverAvatarFrame || 'inherit', 40),
      serverProfileEffect: clipStr(m.serverProfileEffect || 'inherit', 40),
      serverNameplateStyle: clipStr(m.serverNameplateStyle || 'inherit', 32),
      serverDisplayNameStyle: clipStr(m.serverDisplayNameStyle || 'inherit', 32),
      serverCardFrameStyle: clipStr(m.serverCardFrameStyle || 'inherit', 32),
      roleIds: Array.isArray(m.roleIds)
        ? m.roleIds
            .filter((id): id is string => typeof id === 'string' && id.length > 0)
            .slice(0, 30)
            .map((id) => clipStr(id, 128))
        : [],
      isBot: Boolean(m.isBot),
      joinedAt: clipStr(m.joinedAt || new Date().toISOString(), 64),
    });

    const safeMembers = (srv.members || [])
      .filter((m) => m && typeof m.userId === 'string' && m.userId.trim().length > 0 && !bannedSet.has(m.userId.trim()))
      .slice(0, 500)
      .map(sanitizeMemberEntry);

    const safeInvitations = (srv.invitations || [])
      .filter((inv) => inv && typeof inv.code === 'string' && inv.code.trim().length > 0)
      .slice(0, 25)
      .map((inv) => ({
        code: clipStr(inv.code.trim(), 40),
        maxUses:
          typeof inv.maxUses === 'number' && Number.isFinite(inv.maxUses)
            ? Math.max(1, Math.floor(inv.maxUses))
            : null,
        uses: Math.max(0, Math.floor(Number(inv.uses || 0))),
        expiresAt: inv.expiresAt ? clipStr(inv.expiresAt, 64) : null,
        createdAt: clipStr(inv.createdAt || new Date().toISOString(), 64),
      }));

    const safeMyRoleIds = (srv.myRoleIds || [])
      .filter((id) => typeof id === 'string' && id.length > 0)
      .slice(0, 50)
      .map((id) => id.slice(0, 128));
    const safeName = (srv.name || 'ORBIT Sunucusu').trim().slice(0, 50);
    if (safeName.length < 2) continue;

    let mergedChannels = safeChannels;
    let mergedMembers = safeMembers;
    let mergedRoles = safeRoles;
    let mergedInvitations = safeInvitations;

    try {
      const existingServerSnap = await getDoc(serverRef);
      const existingData = existingServerSnap.exists() ? existingServerSnap.data() : null;

      if (existingData?.deleted === true) {
        // Bilinçli olarak silinen sunucuyu üzerine yazıp diriltme
        continue;
      }

      if (existingData) {
        const memberMap = new Map(safeMembers.map((m) => [m.userId, m]));
        const existingMembers = Array.isArray(existingData.members) ? existingData.members : [];
        for (const rawOld of existingMembers) {
          if (
            rawOld &&
            typeof rawOld === 'object' &&
            typeof rawOld.userId === 'string' &&
            rawOld.userId.trim().length > 0
          ) {
            const oldUid = rawOld.userId.trim();
            if (!bannedSet.has(oldUid) && !memberMap.has(oldUid)) {
              memberMap.set(oldUid, sanitizeMemberEntry(rawOld));
            }
          }
        }
        mergedMembers = Array.from(memberMap.values()).slice(0, 500);

        // Mevcut bulut kanallarını id bazlı koru (silinmiş kanallar hariç), boş olmayan kısmi güncellemeler diğer kanalları ezmesin
        if (Array.isArray(existingData.channels) && existingData.channels.length > 0) {
          const chMap = new Map(safeChannels.map((c) => [c.id, c]));
          for (const rawCh of existingData.channels) {
            if (rawCh && typeof rawCh === 'object' && isSafeDocId(rawCh.id)) {
              if (rawCh.deleted === true || deletedChannelSet.has(rawCh.id)) continue;
              if (!chMap.has(rawCh.id)) {
                chMap.set(rawCh.id, {
                  id: clipStr(rawCh.id, 128),
                  parentId: rawCh.parentId ? clipStr(rawCh.parentId, 128) : null,
                  name: clipStr(rawCh.name || 'kanal', 40) || 'kanal',
                  topic: clipStr(rawCh.topic || '', 200),
                  type: rawCh.type || 'text',
                  position: Math.max(0, Math.floor(Number(rawCh.position || 0))),
                  isPrivate: Boolean(rawCh.isPrivate),
                  isStage: Boolean(rawCh.isStage),
                  isLocked: Boolean(rawCh.isLocked),
                  slowmodeSeconds: Math.max(0, Math.min(86400, Math.floor(Number(rawCh.slowmodeSeconds || 0)))),
                  deleted: false,
                });
              }
            }
          }
          mergedChannels = Array.from(chMap.values()).slice(0, 100);
        }

        // Rolleri id bazlı birleştir
        if (Array.isArray(existingData.roles) && existingData.roles.length > 0) {
          const roleMap = new Map(safeRoles.map((r) => [r.id, r]));
          for (const rawRole of existingData.roles) {
            if (rawRole && typeof rawRole === 'object' && isSafeDocId(rawRole.id) && !roleMap.has(rawRole.id)) {
              roleMap.set(rawRole.id, {
                id: clipStr(rawRole.id, 128),
                name: clipStr(rawRole.name || 'rol', 40) || 'rol',
                color: clipStr(rawRole.color || '#94A3B8', 16),
                position: Math.max(0, Math.floor(Number(rawRole.position || 0))),
                isDefault: Boolean(rawRole.isDefault),
                isAdmin: Boolean(rawRole.isAdmin),
                hoist: Boolean(rawRole.hoist),
                mentionable: Boolean(rawRole.mentionable),
                icon: clipStr(rawRole.icon || '', 16),
                description: clipStr(rawRole.description || '', 200),
                isBoosterRole: Boolean(rawRole.isBoosterRole),
                permissions: Array.isArray(rawRole.permissions) ? rawRole.permissions.slice(0, 50) : [],
              });
            }
          }
          mergedRoles = Array.from(roleMap.values()).slice(0, 50);
        }

        if (Array.isArray(existingData.invitations) && existingData.invitations.length > 0) {
          const invMap = new Map(safeInvitations.map((inv) => [inv.code, inv]));
          for (const rawInv of existingData.invitations) {
            if (rawInv && typeof rawInv.code === 'string' && rawInv.code.trim().length > 0) {
              const code = clipStr(rawInv.code.trim(), 40);
              if (!invMap.has(code)) {
                invMap.set(code, {
                  code,
                  maxUses:
                    typeof rawInv.maxUses === 'number' && Number.isFinite(rawInv.maxUses)
                      ? Math.max(1, Math.floor(rawInv.maxUses))
                      : null,
                  uses: Math.max(0, Math.floor(Number(rawInv.uses || 0))),
                  expiresAt: rawInv.expiresAt ? clipStr(rawInv.expiresAt, 64) : null,
                  createdAt: clipStr(rawInv.createdAt || new Date().toISOString(), 64),
                });
              }
            }
          }
          mergedInvitations = Array.from(invMap.values()).slice(0, 25);
        }
      }

      const payload: Record<string, unknown> = {
        uid,
        serverId: srv.id,
        name: safeName,
        description: clipStr(srv.description, 240),
        accentColor: clipStr(srv.accentColor || '#7C3AED', 16),
        themePreset: clipStr(srv.themePreset || 'cosmic', 32),
        category: clipStr(srv.category || 'general', 32),
        customBadgeLabel: clipStr(srv.customBadgeLabel, 40),
        customBadgeColor: clipStr(srv.customBadgeColor || '#A855F7', 16),
        customBadgeIcon: clipStr(srv.customBadgeIcon || 'sparkles', 32),
        officialBadgeKey: clipStr(srv.officialBadgeKey || 'none', 40),
        isDiscoverable: Boolean(srv.isDiscoverable),
        moderationLevel:
          srv.moderationLevel === 'medium' || srv.moderationLevel === 'high' ? srv.moderationLevel : 'low',
        blockedWords: clipStr(srv.blockedWords, 1000),
        blockLinks: Boolean(srv.blockLinks),
        slowmodeSeconds: Math.max(0, Math.min(86400, Math.floor(Number(srv.slowmodeSeconds || 0)))),
        isFavorite: Boolean(srv.isFavorite),
        notificationLevel:
          srv.notificationLevel === 'mentions' || srv.notificationLevel === 'muted' ? srv.notificationLevel : 'all',
        invitesPaused: Boolean(srv.invitesPaused),
        raidProtection: Boolean(srv.raidProtection),
        requireVerifiedEmail: Boolean(srv.requireVerifiedEmail),
        deleted: false,
        channels: mergedChannels,
        roles: mergedRoles,
        myRoleIds: safeMyRoleIds,
        members: mergedMembers,
        invitations: mergedInvitations,
        clientUpdatedAtMs: nowMs,
        updatedAt: serverTimestamp(),
      };

      const safeIconUrl = sanitizeUrlField(srv.iconUrl, 500);
      if (safeIconUrl) payload.iconUrl = safeIconUrl;
      const safeBannerUrl = sanitizeUrlField(srv.bannerUrl, 500);
      if (safeBannerUrl) payload.bannerUrl = safeBannerUrl;
      if (srv.rulesChannelId && isSafeDocId(srv.rulesChannelId)) {
        payload.rulesChannelId = srv.rulesChannelId;
      }
      if (srv.updatesChannelId && isSafeDocId(srv.updatesChannelId)) {
        payload.updatesChannelId = srv.updatesChannelId;
      }

      await setDoc(serverRef, payload, { merge: true });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, serverPath);
    }

    // Paylaşılan üst düzey /servers/{serverId} ve /servers/{serverId}/channels/{channelId} belgelerini senkronize et
    const sharedServerPath = `${FIRESTORE_COLLECTIONS.SERVERS}/${srv.id}`;
    const sharedServerRef = doc(db, FIRESTORE_COLLECTIONS.SERVERS, srv.id);
    const sharedMemberIds = Array.from(
      new Set([uid, ...mergedMembers.map((m) => m.userId).filter((id) => isSafeDocId(id))])
    ).slice(0, 500);

    try {
      const existingSharedSnap = await getDoc(sharedServerRef);
      const existingShared = existingSharedSnap.exists() ? existingSharedSnap.data() : null;
      if (existingShared?.deleted === true) continue;
      if (existingShared && existingShared.ownerId && existingShared.ownerId !== uid) continue;

      const sharedPayload: Record<string, unknown> = {
        serverId: srv.id,
        name: safeName,
        description: clipStr(srv.description, 240),
        ownerId: uid,
        memberIds: sharedMemberIds,
        isDiscoverable: Boolean(srv.isDiscoverable),
        accentColor: clipStr(srv.accentColor || '#7C3AED', 16),
        themePreset: clipStr(srv.themePreset || 'cosmic', 32),
        category: clipStr(srv.category || 'general', 32),
        deleted: false,
        clientUpdatedAtMs: nowMs,
        updatedAt: serverTimestamp(),
      };
      if (!existingShared?.createdAt) {
        sharedPayload.createdAt = serverTimestamp();
      }
      const safeIconUrl = sanitizeUrlField(srv.iconUrl, 500);
      if (safeIconUrl) sharedPayload.iconUrl = safeIconUrl;
      const safeBannerUrl = sanitizeUrlField(srv.bannerUrl, 500);
      if (safeBannerUrl) sharedPayload.bannerUrl = safeBannerUrl;

      await setDoc(sharedServerRef, sharedPayload, { merge: true });

      for (const ch of mergedChannels) {
        if (!isSafeDocId(ch.id) || ch.deleted === true) continue;
        const chPath = `${sharedServerPath}/${FIRESTORE_COLLECTIONS.CHANNELS}/${ch.id}`;
        const chRef = doc(db, FIRESTORE_COLLECTIONS.SERVERS, srv.id, FIRESTORE_COLLECTIONS.CHANNELS, ch.id);
        try {
          const chSnap = await getDoc(chRef);
          const chData = chSnap.exists() ? chSnap.data() : null;
          if (chData?.deleted === true) continue;
          const chPayload: Record<string, unknown> = {
            channelId: ch.id,
            serverId: srv.id,
            ownerId: uid,
            memberIds: sharedMemberIds,
            parentId: ch.parentId && isSafeDocId(ch.parentId) ? ch.parentId : null,
            name: clipStr(ch.name || 'kanal', 40) || 'kanal',
            topic: clipStr(ch.topic || '', 200),
            type: ch.type,
            position: ch.position,
            isPrivate: Boolean(ch.isPrivate),
            isStage: Boolean(ch.isStage),
            isLocked: Boolean(ch.isLocked),
            slowmodeSeconds: ch.slowmodeSeconds,
            deleted: false,
            updatedAt: serverTimestamp(),
          };
          if (!chData?.createdAt) {
            chPayload.createdAt = serverTimestamp();
          }
          await setDoc(chRef, chPayload, { merge: true });
        } catch (chErr) {
          handleFirestoreError(chErr, OperationType.WRITE, chPath);
        }
      }
    } catch (sharedErr) {
      handleFirestoreError(sharedErr, OperationType.WRITE, sharedServerPath);
    }
  }

  const metaPath = `${FIRESTORE_COLLECTIONS.USERS}/${uid}/${FIRESTORE_COLLECTIONS.WORKSPACE_META}/default`;
  const metaRef = doc(db, FIRESTORE_COLLECTIONS.USERS, uid, FIRESTORE_COLLECTIONS.WORKSPACE_META, 'default');
  try {
    const existingMetaSnap = await getDoc(metaRef);
    const existingMeta = existingMetaSnap.exists() ? existingMetaSnap.data() : null;

    const mergedDeletedSet = new Set<string>(deletedSet);
    if (Array.isArray(existingMeta?.deletedServerIds)) {
      for (const did of existingMeta.deletedServerIds) {
        if (isSafeDocId(did)) mergedDeletedSet.add(did);
      }
    }
    const safeDeletedIds = Array.from(mergedDeletedSet).slice(-100);

    const joinedMap = new Map<
      string,
      {
        id: string;
        name: string;
        iconUrl: string | null;
        isOwner: boolean;
        isFavorite: boolean;
        notificationLevel: 'all' | 'mentions' | 'muted';
      }
    >();
    for (const js of joinedServers || []) {
      if (js && isSafeDocId(js.id) && !mergedDeletedSet.has(js.id)) {
        joinedMap.set(js.id, {
          id: clipStr(js.id, 128),
          name: clipStr(js.name || 'ORBIT Sunucusu', 50) || 'ORBIT Sunucusu',
          iconUrl: sanitizeUrlField(js.iconUrl, 500) || null,
          isOwner: Boolean(js.isOwner),
          isFavorite: Boolean(js.isFavorite),
          notificationLevel:
            js.notificationLevel === 'mentions' || js.notificationLevel === 'muted' ? js.notificationLevel : 'all',
        });
      }
    }
    if (Array.isArray(existingMeta?.joinedServers)) {
      for (const oldJs of existingMeta.joinedServers) {
        if (oldJs && isSafeDocId(oldJs.id) && !mergedDeletedSet.has(oldJs.id) && !joinedMap.has(oldJs.id)) {
          joinedMap.set(oldJs.id, {
            id: clipStr(oldJs.id, 128),
            name: clipStr(oldJs.name || 'ORBIT Sunucusu', 50) || 'ORBIT Sunucusu',
            iconUrl: sanitizeUrlField(oldJs.iconUrl, 500) || null,
            isOwner: Boolean(oldJs.isOwner),
            isFavorite: Boolean(oldJs.isFavorite),
            notificationLevel:
              oldJs.notificationLevel === 'mentions' || oldJs.notificationLevel === 'muted'
                ? oldJs.notificationLevel
                : 'all',
          });
        }
      }
    }
    if (Array.isArray(existingMeta?.joinedServerIds)) {
      for (const oldId of existingMeta.joinedServerIds) {
        if (isSafeDocId(oldId) && !mergedDeletedSet.has(oldId) && !joinedMap.has(oldId)) {
          joinedMap.set(oldId, {
            id: clipStr(oldId, 128),
            name: 'ORBIT Sunucusu',
            iconUrl: null,
            isOwner: false,
            isFavorite: false,
            notificationLevel: 'all',
          });
        }
      }
    }
    const safeJoinedServers = Array.from(joinedMap.values()).slice(0, 50);
    const safeJoinedServerIds = safeJoinedServers.map((js) => js.id);

    const appMap = new Map<
      string,
      {
        appKey: string;
        appName: string;
        appType: string;
        description: string;
        scopes: string[];
      }
    >();
    for (const connectedApp of connectedApps || []) {
      if (connectedApp && typeof connectedApp.appKey === 'string' && connectedApp.appKey.trim()) {
        const key = connectedApp.appKey.trim().toLowerCase();
        appMap.set(key, {
          appKey: clipStr(connectedApp.appKey, 64),
          appName: clipStr(connectedApp.appName, 80),
          appType: connectedApp.appType,
          description: clipStr(connectedApp.description, 240),
          scopes: Array.isArray(connectedApp.scopes)
            ? connectedApp.scopes.slice(0, 8).map((s) => clipStr(s, 80))
            : [],
        });
      }
    }
    if (Array.isArray(existingMeta?.connectedApps)) {
      for (const oldApp of existingMeta.connectedApps) {
        if (oldApp && typeof oldApp.appKey === 'string' && oldApp.appKey.trim()) {
          const key = oldApp.appKey.trim().toLowerCase();
          if (!appMap.has(key)) {
            appMap.set(key, {
              appKey: clipStr(oldApp.appKey, 64),
              appName: clipStr(oldApp.appName || oldApp.appKey, 80),
              appType: typeof oldApp.appType === 'string' ? oldApp.appType : 'orbit_integration',
              description: clipStr(oldApp.description || '', 240),
              scopes: Array.isArray(oldApp.scopes) ? oldApp.scopes.slice(0, 8).map((s: unknown) => clipStr(s, 80)) : [],
            });
          }
        }
      }
    }
    const safeApps = Array.from(appMap.values()).slice(0, 25);

    await setDoc(
      metaRef,
      {
        uid,
        deletedServerIds: safeDeletedIds,
        joinedServerIds: safeJoinedServerIds,
        joinedServers: safeJoinedServers,
        connectedApps: safeApps,
        clientUpdatedAtMs: nowMs,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, metaPath);
  }
}

export async function markOwnedServerDeletedInFirestore(serverId: string): Promise<void> {
  if (!db || !isNonAnonymousSignedInUser(auth?.currentUser) || !isSafeDocId(serverId)) return;
  const uid = auth!.currentUser!.uid;
  const nowMs = Date.now();

  const serverPath = `${FIRESTORE_COLLECTIONS.USERS}/${uid}/${FIRESTORE_COLLECTIONS.OWNED_SERVERS}/${serverId}`;
  const serverRef = doc(db, FIRESTORE_COLLECTIONS.USERS, uid, FIRESTORE_COLLECTIONS.OWNED_SERVERS, serverId);
  try {
    const snap = await getDoc(serverRef);
    if (snap.exists()) {
      // Yalnızca soft-delete alanlarını { merge: true } ile işle; mevcut kanal/rol/üye verisini temizleme
      await setDoc(
        serverRef,
        {
          deleted: true,
          deletedAt: serverTimestamp(),
          deletedBy: uid,
          isFavorite: false,
          clientUpdatedAtMs: nowMs,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, serverPath);
  }

  const sharedServerPath = `${FIRESTORE_COLLECTIONS.SERVERS}/${serverId}`;
  const sharedServerRef = doc(db, FIRESTORE_COLLECTIONS.SERVERS, serverId);
  try {
    const sharedSnap = await getDoc(sharedServerRef);
    if (sharedSnap.exists() && sharedSnap.data()?.ownerId === uid) {
      await setDoc(
        sharedServerRef,
        {
          deleted: true,
          deletedAt: serverTimestamp(),
          deletedBy: uid,
          clientUpdatedAtMs: nowMs,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, sharedServerPath);
  }

  const metaPath = `${FIRESTORE_COLLECTIONS.USERS}/${uid}/${FIRESTORE_COLLECTIONS.WORKSPACE_META}/default`;
  const metaRef = doc(db, FIRESTORE_COLLECTIONS.USERS, uid, FIRESTORE_COLLECTIONS.WORKSPACE_META, 'default');
  try {
    const metaSnap = await getDoc(metaRef);
    const existingData = metaSnap.exists() ? metaSnap.data() : {};
    const existingDeleted = Array.isArray(existingData.deletedServerIds)
      ? existingData.deletedServerIds.filter((id): id is string => isSafeDocId(id))
      : [];
    const nextDeleted = Array.from(new Set([...existingDeleted, serverId])).slice(-100);
    const existingJoinedIds = Array.isArray(existingData.joinedServerIds)
      ? existingData.joinedServerIds.filter((id): id is string => isSafeDocId(id) && id !== serverId).slice(0, 50)
      : [];
    const existingJoinedServers = Array.isArray(existingData.joinedServers)
      ? existingData.joinedServers.filter((js) => js && typeof js.id === 'string' && js.id !== serverId).slice(0, 50)
      : [];
    const existingApps = Array.isArray(existingData.connectedApps) ? existingData.connectedApps.slice(0, 25) : [];
    await setDoc(
      metaRef,
      {
        uid,
        deletedServerIds: nextDeleted,
        joinedServerIds: existingJoinedIds,
        joinedServers: existingJoinedServers,
        connectedApps: existingApps,
        clientUpdatedAtMs: nowMs,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, metaPath);
  }
}

export async function softDeleteChannelInFirestore(serverId: string, channelId: string): Promise<void> {
  if (
    !db ||
    !isNonAnonymousSignedInUser(auth?.currentUser) ||
    !isSafeDocId(serverId) ||
    !isSafeDocId(channelId)
  ) {
    return;
  }
  const uid = auth!.currentUser!.uid;
  const nowMs = Date.now();

  const chPath = `${FIRESTORE_COLLECTIONS.SERVERS}/${serverId}/${FIRESTORE_COLLECTIONS.CHANNELS}/${channelId}`;
  const chRef = doc(db, FIRESTORE_COLLECTIONS.SERVERS, serverId, FIRESTORE_COLLECTIONS.CHANNELS, channelId);
  try {
    const chSnap = await getDoc(chRef);
    if (chSnap.exists() && chSnap.data()?.ownerId === uid) {
      await setDoc(
        chRef,
        {
          deleted: true,
          deletedAt: serverTimestamp(),
          deletedBy: uid,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, chPath);
  }

  const ownedPath = `${FIRESTORE_COLLECTIONS.USERS}/${uid}/${FIRESTORE_COLLECTIONS.OWNED_SERVERS}/${serverId}`;
  const ownedRef = doc(db, FIRESTORE_COLLECTIONS.USERS, uid, FIRESTORE_COLLECTIONS.OWNED_SERVERS, serverId);
  try {
    const ownedSnap = await getDoc(ownedRef);
    if (ownedSnap.exists() && Array.isArray(ownedSnap.data()?.channels)) {
      const nextChannels = ownedSnap
        .data()!
        .channels.map((ch: Record<string, unknown>) =>
          ch && ch.id === channelId
            ? { ...ch, deleted: true, deletedBy: uid }
            : ch
        );
      await setDoc(
        ownedRef,
        {
          channels: nextChannels,
          clientUpdatedAtMs: nowMs,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, ownedPath);
  }
}

export async function softDeleteMessageInFirestore(
  serverId: string,
  channelId: string,
  messageId: string
): Promise<void> {
  if (
    !db ||
    !isNonAnonymousSignedInUser(auth?.currentUser) ||
    !isSafeDocId(serverId) ||
    !isSafeDocId(channelId) ||
    !isSafeDocId(messageId)
  ) {
    return;
  }
  const uid = auth!.currentUser!.uid;
  const msgPath = `${FIRESTORE_COLLECTIONS.SERVERS}/${serverId}/${FIRESTORE_COLLECTIONS.CHANNELS}/${channelId}/${FIRESTORE_COLLECTIONS.MESSAGES}/${messageId}`;
  const msgRef = doc(
    db,
    FIRESTORE_COLLECTIONS.SERVERS,
    serverId,
    FIRESTORE_COLLECTIONS.CHANNELS,
    channelId,
    FIRESTORE_COLLECTIONS.MESSAGES,
    messageId
  );
  try {
    const msgSnap = await getDoc(msgRef);
    if (msgSnap.exists() && msgSnap.data()?.authorId === uid) {
      await setDoc(
        msgRef,
        {
          content: '',
          deleted: true,
          deletedAt: serverTimestamp(),
          deletedBy: uid,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, msgPath);
  }
}

export interface CloudWorkspaceData {
  profile: (Partial<UserProfile> & { clientUpdatedAtMs?: number; deleted?: boolean }) | null;
  settings: (Partial<UserSettings> & { clientUpdatedAtMs?: number }) | null;
  ownedServers: WorkspaceServerSnapshot[];
  joinedServers: WorkspaceJoinedServerSnapshot[];
  joinedServerIds: string[];
  deletedServerIds: string[];
  connectedApps: WorkspaceConnectedAppSnapshot[];
}

export async function fetchCloudWorkspaceFromFirestore(): Promise<CloudWorkspaceData | null> {
  if (!db || !isNonAnonymousSignedInUser(auth?.currentUser)) return null;
  const uid = auth!.currentUser!.uid;

  let cloudProfile: (Partial<UserProfile> & { clientUpdatedAtMs?: number; deleted?: boolean }) | null = null;
  let cloudSettings: (Partial<UserSettings> & { clientUpdatedAtMs?: number }) | null = null;
  const ownedServers: WorkspaceServerSnapshot[] = [];
  let joinedServers: WorkspaceJoinedServerSnapshot[] = [];
  let joinedServerIds: string[] = [];
  let deletedServerIds: string[] = [];
  let connectedApps: WorkspaceConnectedAppSnapshot[] = [];

  try {
    const userSnap = await getDoc(doc(db, FIRESTORE_COLLECTIONS.USERS, uid));
    if (userSnap.exists()) {
      cloudProfile = userSnap.data() as Partial<UserProfile> & { clientUpdatedAtMs?: number; deleted?: boolean };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `${FIRESTORE_COLLECTIONS.USERS}/${uid}`);
  }

  try {
    const prefSnap = await getDoc(
      doc(db, FIRESTORE_COLLECTIONS.USERS, uid, FIRESTORE_COLLECTIONS.USER_PREFERENCES, 'default')
    );
    if (prefSnap.exists()) {
      cloudSettings = prefSnap.data() as Partial<UserSettings> & { clientUpdatedAtMs?: number };
    }
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.GET,
      `${FIRESTORE_COLLECTIONS.USERS}/${uid}/${FIRESTORE_COLLECTIONS.USER_PREFERENCES}/default`
    );
  }

  try {
    const srvQuery = query(
      collection(db, FIRESTORE_COLLECTIONS.USERS, uid, FIRESTORE_COLLECTIONS.OWNED_SERVERS),
      where('uid', '==', uid)
    );
    const srvSnaps = await getDocs(srvQuery);
    srvSnaps.forEach((docSnap) => {
      const data = docSnap.data() as WorkspaceServerSnapshot & {
        serverId?: string;
      };
      const id = data.serverId || docSnap.id;
      if (data.deleted) {
        if (isSafeDocId(id)) deletedServerIds.push(id);
      } else {
        const activeChannels = Array.isArray(data.channels)
          ? data.channels.filter((ch) => ch && (ch as { deleted?: boolean }).deleted !== true)
          : [];
        ownedServers.push({
          ...data,
          id,
          channels: activeChannels,
        });
      }
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.LIST,
      `${FIRESTORE_COLLECTIONS.USERS}/${uid}/${FIRESTORE_COLLECTIONS.OWNED_SERVERS}`
    );
  }

  try {
    const metaSnap = await getDoc(
      doc(db, FIRESTORE_COLLECTIONS.USERS, uid, FIRESTORE_COLLECTIONS.WORKSPACE_META, 'default')
    );
    if (metaSnap.exists()) {
      const meta = metaSnap.data() as {
        deletedServerIds?: string[];
        joinedServerIds?: string[];
        joinedServers?: WorkspaceJoinedServerSnapshot[];
        connectedApps?: WorkspaceConnectedAppSnapshot[];
      };
      if (Array.isArray(meta.deletedServerIds)) {
        deletedServerIds = Array.from(new Set([...deletedServerIds, ...meta.deletedServerIds]));
      }
      if (Array.isArray(meta.joinedServerIds)) {
        joinedServerIds = meta.joinedServerIds.filter((id): id is string => typeof id === 'string' && id.length > 0);
      }
      if (Array.isArray(meta.joinedServers)) {
        joinedServers = meta.joinedServers;
      }
      if (Array.isArray(meta.connectedApps)) {
        connectedApps = meta.connectedApps;
      }
    }
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.GET,
      `${FIRESTORE_COLLECTIONS.USERS}/${uid}/${FIRESTORE_COLLECTIONS.WORKSPACE_META}/default`
    );
  }

  return {
    profile: cloudProfile,
    settings: cloudSettings,
    ownedServers,
    joinedServers,
    joinedServerIds,
    deletedServerIds,
    connectedApps,
  };
}

export async function syncReadCursorToFirestore(
  targetType: 'channel' | 'dm',
  targetId: string,
  lastReadMessageId: string,
  lastReadAt: string
): Promise<void> {
  if (!db || !isNonAnonymousSignedInUser(auth?.currentUser)) return;
  const uid = auth!.currentUser!.uid;
  const sanitizedTarget = targetId.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 100);
  const cursorId = `${targetType}_${sanitizedTarget}`.slice(0, 128);
  const cursorPath = `${FIRESTORE_COLLECTIONS.USERS}/${uid}/${FIRESTORE_COLLECTIONS.READ_CURSORS}/${cursorId}`;
  const cursorRef = doc(db, FIRESTORE_COLLECTIONS.USERS, uid, FIRESTORE_COLLECTIONS.READ_CURSORS, cursorId);

  try {
    const safeMsgId = lastReadMessageId.slice(0, 128);
    const safeReadAt = lastReadAt.slice(0, 64);
    await setDoc(
      cursorRef,
      {
        uid,
        targetType,
        targetId: targetId.slice(0, 128),
        lastReadMessageId: safeMsgId,
        lastReadAt: safeReadAt,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, cursorPath);
  }
}
