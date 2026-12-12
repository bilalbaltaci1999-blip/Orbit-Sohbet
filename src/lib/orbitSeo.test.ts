import { beforeEach, describe, expect, it } from 'vitest';
import {
  applyOrbitPageMeta,
  buildCanonicalUrl,
  ORBIT_CANONICAL_ORIGIN,
  ORBIT_HOME_DESCRIPTION,
  ORBIT_HOME_TITLE,
  ORBIT_PRIVACY_DESCRIPTION,
  ORBIT_PRIVACY_TITLE,
  ORBIT_TERMS_DESCRIPTION,
  ORBIT_TERMS_TITLE,
} from './orbitSeo';

describe('orbitSeo metadata helper', () => {
  beforeEach(() => {
    document.head.innerHTML = `
      <title>Initial</title>
      <meta name="description" content="Initial desc" />
      <meta name="robots" content="index, follow" />
      <link rel="canonical" href="https://orbitsohbet.com/" />
      <meta property="og:title" content="Initial" />
      <meta property="og:description" content="Initial desc" />
      <meta property="og:url" content="https://orbitsohbet.com/" />
      <meta name="twitter:title" content="Initial" />
      <meta name="twitter:description" content="Initial desc" />
    `;
  });

  it('builds normalized canonical URLs under https://orbitsohbet.com', () => {
    expect(buildCanonicalUrl('/')).toBe(`${ORBIT_CANONICAL_ORIGIN}/`);
    expect(buildCanonicalUrl('hakkinda')).toBe(`${ORBIT_CANONICAL_ORIGIN}/hakkinda`);
    expect(buildCanonicalUrl('///gizlilik')).toBe(`${ORBIT_CANONICAL_ORIGIN}/gizlilik`);
  });

  it('updates title, description, robots, OG/Twitter tags without creating duplicate tags', () => {
    applyOrbitPageMeta({
      title: ORBIT_HOME_TITLE,
      description: ORBIT_HOME_DESCRIPTION,
      robots: 'index, follow',
      canonicalPath: '/',
    });

    expect(document.title).toBe(ORBIT_HOME_TITLE);
    expect(document.head.querySelectorAll('meta[name="description"]')).toHaveLength(1);
    expect(
      document.head.querySelector('meta[name="description"]')?.getAttribute('content')
    ).toBe(ORBIT_HOME_DESCRIPTION);
    expect(document.head.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe(
      'index, follow'
    );
    expect(document.head.querySelectorAll('link[rel="canonical"]')).toHaveLength(1);
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(
      'https://orbitsohbet.com/'
    );
  });

  it('applies indexable metadata and canonical URLs for Privacy Policy and Terms of Service', () => {
    applyOrbitPageMeta({
      title: ORBIT_PRIVACY_TITLE,
      description: ORBIT_PRIVACY_DESCRIPTION,
      robots: 'index, follow',
      canonicalPath: '/gizlilik-politikasi',
    });

    expect(document.title).toBe('Orbit Gizlilik Politikası | Resmî');
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(
      'https://orbitsohbet.com/gizlilik-politikasi'
    );
    expect(document.head.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe(
      'index, follow'
    );

    applyOrbitPageMeta({
      title: ORBIT_TERMS_TITLE,
      description: ORBIT_TERMS_DESCRIPTION,
      robots: 'index, follow',
      canonicalPath: '/hizmet-sartlari',
    });

    expect(document.title).toBe('Orbit Hizmet Şartları | Resmî');
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(
      'https://orbitsohbet.com/hizmet-sartlari'
    );
  });

  it('applies noindex, nofollow and removes canonical on private/404 views', () => {
    applyOrbitPageMeta({
      title: 'Sayfa Bulunamadı (404) | Orbit',
      description: 'Aradığın sayfa Orbit üzerinde bulunamadı.',
      robots: 'noindex, nofollow',
      canonicalPath: null,
    });

    expect(document.title).toBe('Sayfa Bulunamadı (404) | Orbit');
    expect(document.head.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe(
      'noindex, nofollow'
    );
    expect(document.head.querySelector('link[rel="canonical"]')).toBeNull();
  });
});
