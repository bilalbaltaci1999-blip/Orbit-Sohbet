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
