import { beforeEach, describe, expect, it } from 'vitest';
import {
  applyOrbitPageMeta,
  buildCanonicalUrl,
  ORBIT_CANONICAL_ORIGIN,
  ORBIT_HOME_DESCRIPTION,
  ORBIT_HOME_TITLE,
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
