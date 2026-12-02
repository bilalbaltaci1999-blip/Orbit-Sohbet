import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { auth, ensureFirebasePersistence, formatFirestoreErrorForUser, testConnection } from './firebase.ts';
import { useAuth } from './AuthContext.tsx';
import { useToast } from './ToastContext.tsx';
import {
  isWorkspaceReconciledForUser,
  reconcileAndBackupWorkspace,
  scheduleWorkspaceBackup,
  type WorkspaceRestoreResult,
} from './workspaceSync.ts';

interface FirebaseContextValue {
  firebaseUser: FirebaseUser | null;
  authReady: boolean;
  syncError: string | null;
  syncing: boolean;
  syncWorkspaceNow: (options?: { forceRecovery?: boolean }) => Promise<WorkspaceRestoreResult | null>;
  retrySync: () => Promise<WorkspaceRestoreResult | null>;
}

const FirebaseContext = createContext<FirebaseContextValue>({
  firebaseUser: null,
  authReady: false,
  syncError: null,
  syncing: false,
  syncWorkspaceNow: async () => null,
  retrySync: async () => null,
});

export function FirebaseProvider({ children }: { children: React.ReactNode }) {
  const { profile, settings, refreshMe } = useAuth();
  const { showToast } = useToast();
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(!auth);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const lastReconcileKeyRef = useRef<string>('');
  const lastShownErrorRef = useRef<string>('');

  useEffect(() => {
    if (!auth) {
      setAuthReady(true);
      return;
    }
    void ensureFirebasePersistence();
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user && !user.isAnonymous) {
        void testConnection();
      }
    });
    return () => unsub();
  }, []);

  const syncWorkspaceNow = useCallback(
    async (options?: { forceRecovery?: boolean }): Promise<WorkspaceRestoreResult | null> => {
      if (!profile || !settings) return null;
      setSyncing(true);
      try {
        const res = await reconcileAndBackupWorkspace({
          firebaseUser,
          profile,
          settings,
          forceRecovery: options?.forceRecovery,
        });

        if (res?.cloudStatus === 'error') {
          const msg = res.cloudError || 'Bulut senkronizasyonu sırasında bir hata oluştu.';
          setSyncError(msg);
          if (lastShownErrorRef.current !== msg || options?.forceRecovery) {
            lastShownErrorRef.current = msg;
            showToast(msg, 'error');
          }
        } else {
          setSyncError(null);
          lastShownErrorRef.current = '';
        }

        if (
          options?.forceRecovery ||
          (res &&
            (res.restored.settingsRestored ||
              res.restored.profileRestored ||
              res.restored.serversCreated > 0 ||
              res.restored.channelsCreated > 0 ||
              (res.restored.membersRestored || 0) > 0 ||
              (res.restored.joinedServersRestored || 0) > 0 ||
              res.restored.appsCreated > 0))
        ) {
          await refreshMe();
        }
        return res;
      } catch (err) {
        const msg = formatFirestoreErrorForUser(err);
        setSyncError(msg);
        if (lastShownErrorRef.current !== msg || options?.forceRecovery) {
          lastShownErrorRef.current = msg;
          showToast(msg, 'error');
        }
        return null;
      } finally {
        setSyncing(false);
      }
    },
    [firebaseUser, profile, refreshMe, settings, showToast]
  );

  const retrySync = useCallback(async () => {
    lastShownErrorRef.current = '';
    return syncWorkspaceNow({ forceRecovery: true });
  }, [syncWorkspaceNow]);

  // Bulut/yerel yedekleri girişte ÖNCE oku ve birleştir; ardından yukarı senkronize et
  useEffect(() => {
    if (!authReady || !profile || !settings) return;
    const key = `${profile.userId}:${firebaseUser?.uid || 'local'}`;
    if (lastReconcileKeyRef.current === key) return;
    lastReconcileKeyRef.current = key;

    void syncWorkspaceNow();
  }, [authReady, firebaseUser?.uid, profile, settings, syncWorkspaceNow]);

  // Sonraki yerel profil/ayar değişikliklerini yalnızca ilk uzlaştırma başarıyla tamamlandıysa yukarı yaz
  useEffect(() => {
    if (!authReady || !profile || !settings) return;
    if (!isWorkspaceReconciledForUser(profile.userId)) return;
    scheduleWorkspaceBackup(450);
  }, [authReady, firebaseUser, profile, settings]);

  return (
    <FirebaseContext.Provider
      value={{
        firebaseUser,
        authReady,
        syncError,
        syncing,
        syncWorkspaceNow,
        retrySync,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
}

export function useFirebase(): FirebaseContextValue {
  return useContext(FirebaseContext);
}
