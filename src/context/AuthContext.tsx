import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { getRedirectResult, onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { fetchPrivateAccount, fetchUserProfile } from '../lib/orbitFirestore';
import { translateFirebaseAuthError } from '../lib/orbitValidation';
import type {
  PendingRegistrationDraft,
  UserPrivateAccount,
  UserPublicProfile,
} from '../lib/orbitTypes';

const DRAFT_STORAGE_KEY = 'orbit_pending_registration_v1';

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
  setVerificationNotice: (notice: VerificationNoticeState | null) => void;
  clearAuthRedirectError: () => void;
  savePendingDraft: (draft: PendingRegistrationDraft | null) => void;
  refreshAuthUser: () => Promise<User | null>;
  refreshProfile: () => Promise<UserPublicProfile | null>;
  refreshPrivateAccount: () => Promise<void>;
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
  const profileRef = useRef<UserPublicProfile | null>(null);
  profileRef.current = profile;
  const activeUidRef = useRef<string | null>(null);
  const [privateAccount, setPrivateAccount] = useState<UserPrivateAccount | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profileLoading, setProfileLoading] = useState(true);
  const [, setAuthRevision] = useState(0);
  const [authRedirectError, setAuthRedirectError] = useState<string | null>(null);
  const [profileFatalError, setProfileFatalError] = useState<Error | null>(null);
  const [verificationNotice, setVerificationNotice] = useState<VerificationNoticeState | null>(null);
  const [pendingDraft, setPendingDraft] = useState<PendingRegistrationDraft | null>(() =>
    loadDraftFromStorage()
  );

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
        activeUidRef.current = null;
        profileRef.current = null;
        setProfile(null);
        setPrivateAccount(null);
        setVerificationNotice(null);
        setProfileLoading(false);
      } else {
        if (firebaseUser.emailVerified) {
          setVerificationNotice(null);
        }
        if (activeUidRef.current !== firebaseUser.uid) {
          activeUidRef.current = firebaseUser.uid;
          setProfileLoading(true);
        }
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
          // Wait for server acknowledgement before entering OrbitWorkspace so a rejected
          // writeBatch never enters Workspace briefly and kicks the user back.
          if (snapshot.metadata.hasPendingWrites && !profileRef.current) {
            return;
          }
          const nextProfile = snapshot.data() as UserPublicProfile;
          profileRef.current = nextProfile;
          setProfile(nextProfile);
          if (!snapshot.metadata.hasPendingWrites) {
            savePendingDraft(null);
          }
        } else {
          profileRef.current = null;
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

  const refreshProfile = useCallback(async (): Promise<UserPublicProfile | null> => {
    const uid = auth.currentUser?.uid;
    if (!uid) return null;
    try {
      const record = await fetchUserProfile(uid);
      if (record) {
        profileRef.current = record;
        setProfile(record);
        savePendingDraft(null);
      }
      return record;
    } catch {
      return null;
    }
  }, [savePendingDraft]);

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
    profileRef.current = null;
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
        setVerificationNotice,
        clearAuthRedirectError,
        savePendingDraft,
        refreshAuthUser,
        refreshProfile,
        refreshPrivateAccount,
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
