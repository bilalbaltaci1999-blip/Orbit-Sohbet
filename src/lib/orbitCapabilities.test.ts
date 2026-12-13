import { describe, expect, it } from 'vitest';
import { buildOrbitSystemCapabilities } from './orbitCapabilities';

describe('buildOrbitSystemCapabilities', () => {
  it('returns a safe fallback capability snapshot when optional services are not configured', () => {
    const result = buildOrbitSystemCapabilities({});

    expect(result).toMatchObject({
      ok: true,
      backendReachable: true,
      smtpConfigured: false,
      klipyConfigured: false,
      pushVapidConfigured: false,
      geminiConfigured: false,
      firebaseProjectId: '',
      envSource: 'centralized_server',
    });
    expect(result.iceServers.length).toBeGreaterThan(0);
  });

  it('detects configured services without exposing their API keys', () => {
    const result = buildOrbitSystemCapabilities({
      VITE_FIREBASE_PROJECT_ID: 'orbit-test-project',
      KLIPY_API_KEY: 'private-klipy-key',
      VITE_FIREBASE_VAPID_KEY: 'public-vapid-key',
      GEMINI_API_KEY: 'private-gemini-key',
      TURN_URLS: 'turn:turn.example.com:3478?transport=udp',
      TURN_USERNAME: 'turn-user',
      TURN_CREDENTIAL: 'turn-credential',
    });

    expect(result).toMatchObject({
      klipyConfigured: true,
      pushVapidConfigured: true,
      geminiConfigured: true,
      firebaseProjectId: 'orbit-test-project',
    });
    expect(JSON.stringify(result)).not.toContain('private-klipy-key');
    expect(JSON.stringify(result)).not.toContain('private-gemini-key');
    expect(result.iceServers.some((server) => String(server.urls).includes('turn:turn.example.com'))).toBe(true);
  });
});
