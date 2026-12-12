export interface OrbitIceServer {
  urls: string | string[];
  username?: string;
  credential?: string;
}

export interface OrbitIceConfigPayload {
  iceServers: OrbitIceServer[];
  hasTurn: boolean;
}

export const DEFAULT_ORBIT_STUN_SERVERS: OrbitIceServer[] = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  { urls: 'stun:stun2.l.google.com:19302' },
];

const SAFE_ICE_URL_RE = /^(stuns?|turns?):[a-zA-Z0-9.\-:[\]]+(\?transport=(udp|tcp))?$/i;

function cleanStr(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function parseIceUrlList(raw: unknown): string[] {
  const value = cleanStr(raw);
  if (!value) return [];
  const unique = new Set<string>();
  for (const part of value.split(/[\s,;]+/)) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    if (SAFE_ICE_URL_RE.test(trimmed)) {
      unique.add(trimmed);
    }
  }
  return Array.from(unique).slice(0, 12);
}

export function buildOrbitIceServersFromEnv(
  env: Record<string, string | undefined>
): OrbitIceConfigPayload {
  const iceServers: OrbitIceServer[] = [...DEFAULT_ORBIT_STUN_SERVERS];
  const turnUrls = parseIceUrlList(env.TURN_URLS || env.VITE_TURN_URLS);
  const username = cleanStr(env.TURN_USERNAME || env.VITE_TURN_USERNAME);
  const credential = cleanStr(env.TURN_CREDENTIAL || env.VITE_TURN_CREDENTIAL);

  let hasTurn = false;
  if (turnUrls.length > 0) {
    const turnOnly = turnUrls.filter((u) => /^turns?:/i.test(u));
    const stunOnly = turnUrls.filter((u) => /^stuns?:/i.test(u));
    if (stunOnly.length > 0) {
      iceServers.unshift({ urls: stunOnly });
    }
    if (turnOnly.length > 0) {
      hasTurn = true;
      iceServers.push({
        urls: turnOnly,
        ...(username ? { username } : {}),
        ...(credential ? { credential } : {}),
      });
    }
  }

  return {
    iceServers,
    hasTurn,
  };
}
