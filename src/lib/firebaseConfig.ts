export interface FirebaseClientConfigInput {
  projectId: string;
  appId: string;
  apiKey: string;
  authDomain: string;
  firestoreDatabaseId?: string;
  storageBucket: string;
  messagingSenderId: string;
}

export function cleanFirebaseEnvValue(raw: string | undefined): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

export function resolveFirebaseClientConfig(
  env: Record<string, string | undefined>,
  defaults: FirebaseClientConfigInput
): {
  firebaseOptions: {
    apiKey: string;
    authDomain: string;
    projectId: string;
    storageBucket: string;
    messagingSenderId: string;
    appId: string;
  };
  databaseId: string;
} {
  const customProjectId = cleanFirebaseEnvValue(env.VITE_FIREBASE_PROJECT_ID);
  const projectId = customProjectId || defaults.projectId;
  const hasCustomProject = Boolean(customProjectId && customProjectId !== defaults.projectId);

  const apiKey = cleanFirebaseEnvValue(env.VITE_FIREBASE_API_KEY) || defaults.apiKey;
  const authDomain =
    cleanFirebaseEnvValue(env.VITE_FIREBASE_AUTH_DOMAIN) ||
    (hasCustomProject ? `${projectId}.firebaseapp.com` : defaults.authDomain);
  const storageBucket =
    cleanFirebaseEnvValue(env.VITE_FIREBASE_STORAGE_BUCKET) ||
    (hasCustomProject ? `${projectId}.firebasestorage.app` : defaults.storageBucket);
  const messagingSenderId =
    cleanFirebaseEnvValue(env.VITE_FIREBASE_MESSAGING_SENDER_ID) || defaults.messagingSenderId;
  const appId = cleanFirebaseEnvValue(env.VITE_FIREBASE_APP_ID) || defaults.appId;
  const databaseId =
    cleanFirebaseEnvValue(env.VITE_FIREBASE_FIRESTORE_DATABASE_ID) ||
    (hasCustomProject ? '(default)' : defaults.firestoreDatabaseId || '(default)');

  return {
    firebaseOptions: {
      apiKey,
      authDomain,
      projectId,
      storageBucket,
      messagingSenderId,
      appId,
    },
    databaseId,
  };
}
