import { describe, expect, it } from 'vitest';
import {
  ORBIT_STICKERS,
  extractStandaloneSticker,
  getOrbitStickerById,
  splitStickerSegments,
} from './orbitStickers';

describe('orbitStickers', () => {
  it('defines 6 Orbit Fox stickers with unique IDs and valid tokens', () => {
    expect(ORBIT_STICKERS).toHaveLength(6);
    const ids = new Set(ORBIT_STICKERS.map((s) => s.id));
    expect(ids.size).toBe(6);
    for (const sticker of ORBIT_STICKERS) {
      expect(sticker.token).toBe(`[tilki:${sticker.id}]`);
      expect(getOrbitStickerById(sticker.id)).toEqual(sticker);
    }
  });

  it('extracts standalone sticker token and ignores mixed text', () => {
    expect(extractStandaloneSticker('  [tilki:mutlu]  ')?.id).toBe('mutlu');
    expect(extractStandaloneSticker('[tilki:HEYECANLI]')?.id).toBe('heyecanli');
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
