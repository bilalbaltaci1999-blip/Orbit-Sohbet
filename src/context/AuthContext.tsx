import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { getRedirectResult, onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { fetchPrivateAccount } from '../lib/orbitFirestore';
import {
  resolveAdminSession,
  subscribeMyAccountStatus,
  subscribePlatformSystemSettings,
} from '../lib/orbitAdminService';
import {
  createEmptyModeratorPermissions,
  DEFAULT_PLATFORM_SYSTEM_SETTINGS,
  type AdminSessionState,
  type PlatformSystemSettings,
  type UserAccountStatusRecord,
} from '../lib/orbitAdminTypes';
import { translateFirebaseAuthError } from '../lib/orbitValidation';
import type {
  PendingRegistrationDraft,
  UserPrivateAccount,
  UserPublicProfile,
} from '../lib/orbitTypes';

const DRAFT_STORAGE_KEY = 'orbit_pending_registration_v1';

const INITIAL_ADMIN_SESSION: AdminSessionState = {
  checked: false,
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

export interface VerificationNoticeState {
  type: 'error' | 'info';
  text: string;
}

interface AuthContextValue {
  user: User | null;
  profile: UserPublicProfile | null;
  privateAccount: UserPrivateAccount | null;
  authReady: boolean;
  profileLoading: boolean;
  pendingDraft: PendingRegistrationDraft | null;
  authRedirectError: string | null;
  verificationNotice: VerificationNoticeState | null;
  systemSettings: PlatformSystemSettings;
  adminSession: AdminSessionState;
  accountStatus: UserAccountStatusRecord | null;
  isAccountDeleted: boolean;
  setVerificationNotice: (notice: VerificationNoticeState | null) => void;
  clearAuthRedirectError: () => void;
  savePendingDraft: (draft: PendingRegistrationDraft | null) => void;
  refreshAuthUser: () => Promise<User | null>;
  refreshPrivateAccount: () => Promise<void>;
  refreshAdminSession: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function loadDraftFromStorage(): PendingRegistrationDraft | null {
  try {
    const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PendingRegistrationDraft;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserPublicProfile | null>(null);
  const [privateAccount, setPrivateAccount] = useState<UserPrivateAccount | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profileLoading, setProfileLoading] = useState(true);
  const [authRevision, setAuthRevision] = useState(0);
  const [authRedirectError, setAuthRedirectError] = useState<string | null>(null);
  const [profileFatalError, setProfileFatalError] = useState<Error | null>(null);
  const [verificationNotice, setVerificationNotice] = useState<VerificationNoticeState | null>(null);
  const [pendingDraft, setPendingDraft] = useState<PendingRegistrationDraft | null>(() =>
    loadDraftFromStorage()
  );
  const [systemSettings, setSystemSettings] = useState<PlatformSystemSettings>(
    DEFAULT_PLATFORM_SYSTEM_SETTINGS
  );
  const [adminSession, setAdminSession] = useState<AdminSessionState>(INITIAL_ADMIN_SESSION);
  const [accountStatus, setAccountStatus] = useState<UserAccountStatusRecord | null>(null);
  const [isAccountDeleted, setIsAccountDeleted] = useState(false);

  const clearAuthRedirectError = useCallback(() => {
    setAuthRedirectError(null);
  }, []);

  const savePendingDraft = useCallback((draft: PendingRegistrationDraft | null) => {
    setPendingDraft(draft);
    try {
      if (draft) {
        localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
      } else {
        localStorage.removeItem(DRAFT_STORAGE_KEY);
      }
    } catch {
      // Ignore storage quota issues
    }
  }, []);

  // Global platform settings listener (maintenance mode, registrationsPaused, announcements)
  useEffect(() => {
    const unsub = subscribePlatformSystemSettings(
      (next) => setSystemSettings(next),
      () => setSystemSettings(DEFAULT_PLATFORM_SYSTEM_SETTINGS)
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    let active = true;

    void getRedirectResult(auth)
      .then((result) => {
        if (!active || !result?.user) return;
        setUser(result.user);
        setAuthRedirectError(null);
      })
      .catch((err) => {
        if (!active) return;
        console.error('[Orbit Auth] Google redirect result failed:', err);
        const translated = translateFirebaseAuthError(err, undefined, 'google');
        setAuthRedirectError(translated.message);
      });

    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      if (!active) return;
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setProfile(null);
        setPrivateAccount(null);
        setAccountStatus(null);
        setIsAccountDeleted(false);
        setVerificationNotice(null);
        setProfileLoading(false);
        setAdminSession({ ...INITIAL_ADMIN_SESSION, checked: true });
      } else {
        if (firebaseUser.emailVerified) {
          setVerificationNotice(null);
        }
        setProfileLoading(true);
        setAdminSession((prev) => ({
          ...prev,
          checked: false,
          uid: firebaseUser.uid,
          email: firebaseUser.email || '',
          emailVerified: firebaseUser.emailVerified,
        }));
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    const uid = user?.uid;
    if (!authReady || !uid) return;

    const profilePath = `users/${uid}`;
    const unsubscribeProfile = onSnapshot(
      doc(db, 'users', uid),
      (snapshot) => {
        if (snapshot.exists()) {
          setProfile(snapshot.data() as UserPublicProfile);
          savePendingDraft(null);
        } else {
          setProfile(null);
        }
        setProfileLoading(false);
      },
      (error) => {
        setProfileLoading(false);
        try {
          handleFirestoreError(error, OperationType.GET, profilePath);
        } catch (wrapped) {
          setProfileFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );

    return () => unsubscribeProfile();
  }, [authReady, user?.uid, savePendingDraft]);

  // Live account sanction / lifecycle status + deleted tombstone listeners
  useEffect(() => {
    const uid = user?.uid;
    if (!authReady || !uid) {
      setAccountStatus(null);
      setIsAccountDeleted(false);
      return;
    }

    const unsubStatus = subscribeMyAccountStatus(uid, (statusRec) => {
      setAccountStatus(statusRec);
    });
    const unsubDeleted = onSnapshot(
      doc(db, 'deletedUsers', uid),
      (snap) => {
        setIsAccountDeleted(snap.exists());
      },
      () => {
        setIsAccountDeleted(false);
      }
    );

    return () => {
      unsubStatus();
      unsubDeleted();
    };
  }, [authReady, user?.uid]);

  // Resolve RBAC admin session and watch moderator record changes
  const refreshAdminSession = useCallback(async () => {
    let current = auth.currentUser;
    if (current) {
      // Firebase keeps emailVerified on a cached User object until reload().
      // Refresh the user and ID token before evaluating owner/admin access.
      try {
        await current.reload();
        await current.getIdToken(true);
      } catch {
        // Continue with the current session so a transient refresh failure
        // does not crash the app; resolveAdminSession will still enforce access.
      }
      current = auth.currentUser;
    }
    const resolved = await resolveAdminSession(current);
    setAdminSession(resolved);
  }, []);

  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setAdminSession({ ...INITIAL_ADMIN_SESSION, checked: true });
      return;
    }
    let cancelled = false;
    // Refresh cached Firebase claims first. In particular, emailVerified can
    // remain false in a long-lived browser session after the user verifies
    // their address in another tab/device.
    void (async () => {
      try {
        await user.reload();
        await user.getIdToken(true);
      } catch {
        // The resolver still performs strict verification and returns a safe
        // denied session if Firebase cannot refresh the current identity.
      }
      const current = auth.currentUser || user;
      const resolved = await resolveAdminSession(current);
      if (!cancelled) setAdminSession(resolved);
    })();
    const unsubMod = onSnapshot(
      doc(db, 'platformModerators', user.uid),
      () => {
        if (!cancelled) {
          void resolveAdminSession(auth.currentUser || user).then((resolved) => {
            if (!cancelled) setAdminSession(resolved);
          });
        }
      },
      () => undefined
    );
    return () => {
      cancelled = true;
      unsubMod();
    };
  }, [authReady, user, user?.uid, user?.emailVerified, authRevision]);

  if (profileFatalError) {
    throw profileFatalError;
  }

  useEffect(() => {
    const uid = user?.uid;
    const profileUid = profile?.uid;
    if (!authReady || !uid || !profileUid) {
      setPrivateAccount(null);
      return;
    }

    let cancelled = false;
    fetchPrivateAccount(uid)
      .then((record) => {
        if (!cancelled) {
          setPrivateAccount(record);
        }
      })
      .catch(() => {
        // Handled by handleFirestoreError inside fetchPrivateAccount
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, user?.uid, profile?.uid]);

  const refreshAuthUser = useCallback(async (): Promise<User | null> => {
    if (!auth.currentUser) return null;
    await auth.currentUser.reload();
    await auth.currentUser.getIdToken(true);
    const refreshed = auth.currentUser;
    setUser(refreshed);
    setAuthRevision((rev) => rev + 1);
    return refreshed;
  }, []);

  const refreshPrivateAccount = useCallback(async (): Promise<void> => {
    if (!auth.currentUser) return;
    try {
      const record = await fetchPrivateAccount(auth.currentUser.uid);
      setPrivateAccount(record);
    } catch {
      // Handled inside fetchPrivateAccount
    }
  }, []);

  const logout = useCallback(async () => {
    savePendingDraft(null);
    setAuthRedirectError(null);
    setVerificationNotice(null);
    setAccountStatus(null);
    setIsAccountDeleted(false);
    setAdminSession({ ...INITIAL_ADMIN_SESSION, checked: true });
    await signOut(auth);
  }, [savePendingDraft]);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        privateAccount,
        authReady,
        profileLoading,
        pendingDraft,
        authRedirectError,
        verificationNotice,
        systemSettings,
        adminSession,
        accountStatus,
        isAccountDeleted,
        setVerificationNotice,
        clearAuthRedirectError,
        savePendingDraft,
        refreshAuthUser,
        refreshPrivateAccount,
        refreshAdminSession,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
