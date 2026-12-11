export interface OrbitRtcIceServer {
  urls: string | string[];
  username?: string;
  credential?: string;
}

export interface OrbitSystemCapabilities {
  ok: boolean;
  backendReachable: boolean;
  smtpConfigured: boolean;
  klipyConfigured: boolean;
  pushVapidConfigured: boolean;
  geminiConfigured: boolean;
  firebaseProjectId: string;
  iceServers: OrbitRtcIceServer[];
  envSource: 'centralized_server' | 'fallback';
}

export const DEFAULT_ORBIT_ICE_SERVERS: OrbitRtcIceServer[] = [
  {
    urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'],
  },
];

export function cleanClientEnvString(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

export function normalizeOrbitApiBaseUrl(raw: unknown): string {
  const cleaned = cleanClientEnvString(raw).replace(/\/+$/, '');
  if (!cleaned) return '';
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }
    return parsed.origin + (parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, ''));
  } catch {
    return '';
  }
}

export function getOrbitApiBaseUrl(): string {
  const env =
    (import.meta as unknown as { env?: Record<string, string | undefined> }).env || {};
  return normalizeOrbitApiBaseUrl(env.VITE_ORBIT_API_BASE_URL);
}

export function resolveOrbitApiUrl(path: string, baseUrlOverride?: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const base =
    baseUrlOverride !== undefined
      ? normalizeOrbitApiBaseUrl(baseUrlOverride)
      : getOrbitApiBaseUrl();
  return base ? `${base}${normalizedPath}` : normalizedPath;
}

export function sanitizeIceServerList(raw: unknown): OrbitRtcIceServer[] {
  if (!Array.isArray(raw)) return DEFAULT_ORBIT_ICE_SERVERS;
  const clean: OrbitRtcIceServer[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const urls = rec.urls;
    const validUrls =
      typeof urls === 'string' && /^(?:stun|turns?):/i.test(urls.trim())
        ? urls.trim()
        : Array.isArray(urls)
          ? urls
              .filter((u): u is string => typeof u === 'string' && /^(?:stun|turns?):/i.test(u.trim()))
              .map((u) => u.trim())
          : null;
    if (!validUrls || (Array.isArray(validUrls) && validUrls.length === 0)) continue;
    const server: OrbitRtcIceServer = { urls: validUrls };
    if (typeof rec.username === 'string' && rec.username.trim()) {
      server.username = rec.username.trim();
    }
    if (typeof rec.credential === 'string' && rec.credential.trim()) {
      server.credential = rec.credential.trim();
    }
    clean.push(server);
  }
  return clean.length > 0 ? clean : DEFAULT_ORBIT_ICE_SERVERS;
}

const CAPABILITIES_CACHE_TTL_MS = 60_000;
let cachedCapabilities: { expiresAt: number; data: OrbitSystemCapabilities } | null = null;
let inflightCapabilitiesPromise: Promise<OrbitSystemCapabilities> | null = null;

export function clearSystemCapabilitiesCache(): void {
  cachedCapabilities = null;
  inflightCapabilitiesPromise = null;
}

export async function fetchSystemCapabilities(forceRefresh = false): Promise<OrbitSystemCapabilities> {
  const now = Date.now();
  if (!forceRefresh && cachedCapabilities && cachedCapabilities.expiresAt > now) {
    return cachedCapabilities.data;
  }
  if (!forceRefresh && inflightCapabilitiesPromise) {
    return inflightCapabilitiesPromise;
  }

  inflightCapabilitiesPromise = (async (): Promise<OrbitSystemCapabilities> => {
    try {
      const res = await fetch(resolveOrbitApiUrl('/api/system/capabilities'), {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) {
        throw new Error(`HTTP_${res.status}`);
      }
      const json = (await res.json()) as Partial<OrbitSystemCapabilities>;
      const data: OrbitSystemCapabilities = {
        ok: Boolean(json.ok ?? true),
        backendReachable: true,
        smtpConfigured: Boolean(json.smtpConfigured),
        klipyConfigured: Boolean(json.klipyConfigured),
        pushVapidConfigured: Boolean(json.pushVapidConfigured),
        geminiConfigured: Boolean(json.geminiConfigured),
        firebaseProjectId:
          typeof json.firebaseProjectId === 'string' ? json.firebaseProjectId : '',
        iceServers: sanitizeIceServerList(json.iceServers),
        envSource: 'centralized_server',
      };
      cachedCapabilities = {
        expiresAt: Date.now() + CAPABILITIES_CACHE_TTL_MS,
        data,
      };
      return data;
    } catch {
      const fallback: OrbitSystemCapabilities = {
        ok: false,
        backendReachable: false,
        smtpConfigured: false,
        klipyConfigured: false,
        pushVapidConfigured: false,
        geminiConfigured: false,
        firebaseProjectId: '',
        iceServers: DEFAULT_ORBIT_ICE_SERVERS,
        envSource: 'fallback',
      };
      cachedCapabilities = {
        expiresAt: Date.now() + 10_000,
        data: fallback,
      };
      return fallback;
    } finally {
      inflightCapabilitiesPromise = null;
    }
  })();

  return inflightCapabilitiesPromise;
}
