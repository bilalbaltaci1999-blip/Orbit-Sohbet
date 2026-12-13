export const ORBIT_CANONICAL_ORIGIN = 'https://orbitsohbet.com';
export const ORBIT_HOME_TITLE = 'Orbit — Topluluk ve İletişim Platformu';
export const ORBIT_HOME_DESCRIPTION =
  'Toplulukların yeni yörüngesi. Sesli odalar, anlık kanallar ve rol tabanlı sunucu yönetimiyle hızlı, güvenli ve düzenli bir sohbet deneyimi.';

export const ORBIT_PRIVACY_TITLE = 'Orbit Gizlilik Politikası | Resmî';
export const ORBIT_PRIVACY_DESCRIPTION =
  'Orbit Sohbet topluluk ve iletişim platformunun 6698 sayılı KVKK ve uygulanabilir veri koruma ilkeleri kapsamındaki resmî Gizlilik Politikası.';

export const ORBIT_TERMS_TITLE = 'Orbit Hizmet Şartları | Resmî';
export const ORBIT_TERMS_DESCRIPTION =
  'Orbit Sohbet topluluk ve iletişim platformunun kullanım koşulları, topluluk kuralları, fikrî mülkiyet ve yasal sorumluluk esaslarını içeren resmî Hizmet Şartları.';

export type OrbitRobotsDirective = 'index, follow' | 'noindex, nofollow';

export interface OrbitPageMeta {
  title: string;
  description: string;
  robots?: OrbitRobotsDirective;
  canonicalPath?: string | null;
}

function upsertMetaTag(attr: 'name' | 'property', key: string, content: string): void {
  if (typeof document === 'undefined' || !document.head) return;
  let el = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonicalLink(href: string | null): void {
  if (typeof document === 'undefined' || !document.head) return;
  const existing = document.head.querySelector('link[rel="canonical"]');
  if (!href) {
    if (existing) existing.remove();
    return;
  }
  if (existing) {
    existing.setAttribute('href', href);
    return;
  }
  const link = document.createElement('link');
  link.setAttribute('rel', 'canonical');
  link.setAttribute('href', href);
  document.head.appendChild(link);
}

export function buildCanonicalUrl(pathName: string): string {
  const normalized = pathName === '/' ? '/' : `/${pathName.replace(/^\/+/, '')}`;
  return `${ORBIT_CANONICAL_ORIGIN}${normalized}`;
}

export function applyOrbitPageMeta({
  title,
  description,
  robots = 'index, follow',
  canonicalPath = '/',
}: OrbitPageMeta): void {
  if (typeof document === 'undefined') return;

  document.title = title;
  upsertMetaTag('name', 'description', description);
  upsertMetaTag('name', 'robots', robots);
  upsertMetaTag('property', 'og:title', title);
  upsertMetaTag('property', 'og:description', description);
  upsertMetaTag('name', 'twitter:title', title);
  upsertMetaTag('name', 'twitter:description', description);

  const canonicalUrl = canonicalPath ? buildCanonicalUrl(canonicalPath) : null;
  upsertCanonicalLink(canonicalUrl);
  if (canonicalUrl) {
    upsertMetaTag('property', 'og:url', canonicalUrl);
  }
}

export type OrbitDeepLinkTarget =
  | { type: 'invite'; inviteCode: string }
  | { type: 'profile'; username: string }
  | { type: 'server'; serverId: string; channelId?: string; messageId?: string };

export interface OrbitParsedRoute {
  kind: 'app' | 'design-system' | 'not-found';
  deepLink: OrbitDeepLinkTarget | null;
}

export function parseOrbitAppRoute(pathname: string): OrbitParsedRoute {
  const normalized = (pathname || '/').replace(/\/+$/, '') || '/';
  if (normalized === '/' || normalized === '/index.html') {
    return { kind: 'app', deepLink: null };
  }
  if (normalized === '/design-system') {
    return { kind: 'design-system', deepLink: null };
  }

  const inviteMatch = normalized.match(/^\/davet\/([a-zA-Z0-9_-]{2,24})$/i);
  if (inviteMatch) {
    return {
      kind: 'app',
      deepLink: { type: 'invite', inviteCode: inviteMatch[1].toUpperCase() },
    };
  }

  const profileMatch = normalized.match(/^\/kullanici\/([a-z0-9_]{3,24})$/i);
  if (profileMatch) {
    return {
      kind: 'app',
      deepLink: { type: 'profile', username: profileMatch[1].toLowerCase() },
    };
  }

  const serverMatch = normalized.match(
    /^\/(?:sunucu|kanal|channels)\/([a-zA-Z0-9_@-]{1,128})(?:\/([a-zA-Z0-9_-]{1,128}))?(?:\/([a-zA-Z0-9_-]{1,128}))?$/
  );
  if (serverMatch) {
    const [, serverId, channelId, messageId] = serverMatch;
    if (serverId === '@me') {
      return { kind: 'app', deepLink: null };
    }
    return {
      kind: 'app',
      deepLink: {
        type: 'server',
        serverId,
        ...(channelId ? { channelId } : {}),
        ...(messageId ? { messageId } : {}),
      },
    };
  }

  return { kind: 'not-found', deepLink: null };
}

export function buildOrbitShareUrl(pathName: string): string {
  const normalized = pathName === '/' ? '/' : `/${pathName.replace(/^\/+/, '')}`;
  if (typeof window !== 'undefined' && window.location?.origin && /^https?:\/\//i.test(window.location.origin)) {
    return `${window.location.origin}${normalized}`;
  }
  return `${ORBIT_CANONICAL_ORIGIN}${normalized}`;
}

