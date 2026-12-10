import { describe, expect, it } from 'vitest';
import {
  ORBIT_STICKERS,
  STICKER_CATEGORIES,
  extractStandaloneSticker,
  getOrbitStickerById,
  loadRecentStickers,
  recordRecentSticker,
  searchOrbitStickers,
  splitStickerSegments,
} from './orbitStickers';

describe('orbitStickers', () => {
  it('defines 12 categorized Orbit Fox stickers with unique IDs and valid tokens', () => {
    expect(ORBIT_STICKERS).toHaveLength(12);
    const ids = new Set(ORBIT_STICKERS.map((s) => s.id));
    expect(ids.size).toBe(12);

    const validCategories = new Set(
      STICKER_CATEGORIES.map((c) => c.id).filter((id) => id !== 'all' && id !== 'recent')
    );

    for (const sticker of ORBIT_STICKERS) {
      expect(sticker.token).toBe(`[tilki:${sticker.id}]`);
      expect(validCategories.has(sticker.category)).toBe(true);
      expect(getOrbitStickerById(sticker.id)).toEqual(sticker);
    }
  });

  it('filters stickers by category and Turkish search terms', () => {
    const celebrate = searchOrbitStickers('', 'celebrate');
    expect(celebrate.length).toBeGreaterThanOrEqual(3);
    expect(celebrate.every((s) => s.category === 'celebrate')).toBe(true);

    expect(searchOrbitStickers('şaşkın').map((s) => s.id)).toContain('saskin');
    expect(searchOrbitStickers('saskin').map((s) => s.id)).toContain('saskin');
    expect(searchOrbitStickers('günaydın').map((s) => s.id)).toContain('mutlu');
    expect(searchOrbitStickers('uyku').map((s) => s.id)).toContain('uykulu');
  });

  it('tracks recently used stickers in localStorage', () => {
    localStorage.clear();
    expect(loadRecentStickers()).toEqual([]);
    const afterFirst = recordRecentSticker('coskulu');
    expect(afterFirst).toEqual(['coskulu']);
    const afterSecond = recordRecentSticker('mutlu');
    expect(afterSecond).toEqual(['mutlu', 'coskulu']);
    const recentResults = searchOrbitStickers('', 'recent', afterSecond);
    expect(recentResults.map((s) => s.id)).toEqual(['mutlu', 'coskulu']);
  });

  it('extracts standalone sticker token and ignores mixed text', () => {
    expect(extractStandaloneSticker('  [tilki:mutlu]  ')?.id).toBe('mutlu');
    expect(extractStandaloneSticker('[tilki:HEYECANLI]')?.id).toBe('heyecanli');
    expect(extractStandaloneSticker('[tilki:yildiz]')?.id).toBe('yildiz');
    expect(extractStandaloneSticker('Selam [tilki:mutlu]')).toBeNull();
    expect(extractStandaloneSticker('[tilki:bilinmeyen]')).toBeNull();
  });

  it('splits mixed text and inline sticker tokens cleanly', () => {
    const segments = splitStickerSegments('Günaydın [tilki:mutlu] bugün harika [tilki:komik]!');
    expect(segments).toEqual([
      { type: 'text', value: 'Günaydın ' },
      { type: 'sticker', sticker: getOrbitStickerById('mutlu') },
      { type: 'text', value: ' bugün harika ' },
      { type: 'sticker', sticker: getOrbitStickerById('komik') },
      { type: 'text', value: '!' },
    ]);
  });
});
