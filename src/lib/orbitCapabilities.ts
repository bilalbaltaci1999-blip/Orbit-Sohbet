import { buildOrbitIceServersFromEnv } from './orbitRtcConfig';
import { cleanEnvString, parseSmtpConfigFromEnv } from './orbitSmtpTemplates';
import type { OrbitSystemCapabilities } from './orbitApi';

type CapabilityEnv = Record<string, string | undefined>;

export function buildOrbitSystemCapabilities(env: CapabilityEnv): OrbitSystemCapabilities {
  const smtp = parseSmtpConfigFromEnv(env);
  const firebaseProjectId =
    cleanEnvString(env.VITE_FIREBASE_PROJECT_ID) ||
    cleanEnvString(env.FIREBASE_PROJECT_ID);

  return {
    ok: true,
    backendReachable: true,
    smtpConfigured: Boolean(smtp.status.configured),
    klipyConfigured: Boolean(
      cleanEnvString(env.KLIPY_API_KEY) ||
      cleanEnvString(env.VITE_KLIPY_API_KEY) ||
      cleanEnvString(env.KLIPY_KEY) ||
      cleanEnvString(env.KLIPY_APP_KEY)
    ),
    pushVapidConfigured: Boolean(
      cleanEnvString(env.VITE_FIREBASE_VAPID_KEY) || cleanEnvString(env.FIREBASE_VAPID_KEY)
    ),
    geminiConfigured: Boolean(cleanEnvString(env.GEMINI_API_KEY) || cleanEnvString(env.VITE_GEMINI_API_KEY)),
    firebaseProjectId,
    iceServers: buildOrbitIceServersFromEnv(env).iceServers,
    envSource: 'centralized_server',
  };
}
