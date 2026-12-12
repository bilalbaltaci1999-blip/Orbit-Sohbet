import defaultFirebaseConfig from '../../firebase-applet-config.json';
import {
  cleanFirebaseEnvValue,
  resolveFirebaseClientConfig,
  type FirebaseClientConfigInput,
} from './firebaseConfig';

export interface OrbitClientConfig {
  maintenanceMode: boolean;
  apiBaseUrl: string;
  vapidPublicKey: string;
  firebaseOptions: {
    apiKey: string;
    authDomain: string;
    projectId: string;
    storageBucket: string;
    messagingSenderId: string;
    appId: string;
  };
  databaseId: string;
}

export function normalizeOrbitApiBaseUrl(raw: string | undefined): string {
  const cleaned = cleanFirebaseEnvValue(raw);
  if (!cleaned) return '';
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return '';
    }
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

function readRawViteEnv(): Record<string, string | undefined> {
  return (import.meta as unknown as { env?: Record<string, string | undefined> }).env || {};
}

export function getOrbitClientConfig(
  envOverride?: Record<string, string | undefined>,
  firebaseDefaults: FirebaseClientConfigInput = defaultFirebaseConfig
): OrbitClientConfig {
  const env = envOverride ?? readRawViteEnv();
  const { firebaseOptions, databaseId } = resolveFirebaseClientConfig(env, firebaseDefaults);

  return {
    maintenanceMode: cleanFirebaseEnvValue(env.VITE_ORBIT_MAINTENANCE).toLowerCase() === 'true',
    apiBaseUrl: normalizeOrbitApiBaseUrl(env.VITE_API_BASE_URL),
    vapidPublicKey: cleanFirebaseEnvValue(env.VITE_FIREBASE_VAPID_KEY),
    firebaseOptions,
    databaseId,
  };
}

export const orbitClientConfig: OrbitClientConfig = getOrbitClientConfig();
