import { describe, expect, it } from 'vitest';
import {
  GIF_CATEGORIES,
  searchOrbitGifs,
} from './orbitGifCatalog';
import {
  foldTurkishText,
  getTurkishGifFallbackQuery,
  normalizeKlipyApiResponse,
  sanitizeKlipyMediaUrl,
  sanitizeKlipySearchQuery,
} from './orbitKlipy';

describe('orbitKlipy & Turkish GIF search', () => {
  it('folds Turkish diacritics consistently regardless of uppercase İ/I/ı', () => {
    expect(foldTurkishText('GÜNAYDIN Şaşkın Işık İletişim')).toBe('gunaydin saskin isik iletisim');
    expect(foldTurkishText('  Çay   ve   Kahve  ')).toBe('cay ve kahve');
  });

  it('maps Turkish conversational expressions for Klipy fallback search', () => {
    expect(getTurkishGifFallbackQuery('günaydın')).toBe('good morning');
    expect(getTurkishGifFallbackQuery('eyvallah')).toBe('thanks salute');
    expect(getTurkishGifFallbackQuery('Şaşırdım!')).toBeNull();
    expect(getTurkishGifFallbackQuery('şaşırdım')).toBe('shocked surprised');
    expect(getTurkishGifFallbackQuery('kahve')).toBe('coffee');
    expect(getTurkishGifFallbackQuery('kazandık')).toBe('victory winner');
  });

  it('sanitizes search queries and blocks unsafe media URLs', () => {
    expect(sanitizeKlipySearchQuery('  merhaba\n\tdünya  ')).toBe('merhaba dünya');
    expect(sanitizeKlipySearchQuery('a'.repeat(120)).length).toBe(80);

    expect(sanitizeKlipyMediaUrl('https://static.klipy.com/ii/abc/md.gif')).toBe(
      'https://static.klipy.com/ii/abc/md.gif'
    );
    expect(sanitizeKlipyMediaUrl('http://insecure.example.com/a.gif')).toBeNull();
    expect(sanitizeKlipyMediaUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeKlipyMediaUrl('data:image/gif;base64,R0lGODlh')).toBeNull();
  });

  it('normalizes both tiered and flat Klipy API payloads while filtering invalid entries', () => {
    const payload = {
      result: true,
      data: {
        current_page: 1,
        has_next: true,
        data: [
          {
            id: 901,
            slug: 'mutlu-kedi-dans',
            title: 'Mutlu Kedi Dansı',
            files: {
              hd: { gif: 'https://static.klipy.com/ii/901/hd.gif' },
              md: { gif: { url: 'https://static.klipy.com/ii/901/md.gif', width: 480, height: 320 } },
              sm: { webp: { url: 'https://static.klipy.com/ii/901/sm.webp', width: 240, height: 160 } },
            },
          },
          {
            id: '902',
            slug: 'flat-gif',
            title: 'Kahve Keyfi',
            file: {
              gif: { url: 'https://static.klipy.com/ii/902/original.gif', width: 400, height: 400 },
              preview: { url: 'https://static.klipy.com/ii/902/preview.webp', width: 200, height: 200 },
            },
          },
          {
            id: 'bad-url',
            title: 'Bozuk URL',
            files: {
              md: { gif: 'http://not-https.example.com/bad.gif' },
            },
          },
        ],
      },
    };

    const normalized = normalizeKlipyApiResponse(payload);
    expect(normalized.page).toBe(1);
    expect(normalized.hasNext).toBe(true);
    expect(normalized.items).toHaveLength(2);
    expect(normalized.items[0]).toEqual({
      id: '901',
      slug: 'mutlu-kedi-dans',
      title: 'Mutlu Kedi Dansı',
      previewUrl: 'https://static.klipy.com/ii/901/sm.webp',
      gifUrl: 'https://static.klipy.com/ii/901/md.gif',
      width: 480,
      height: 320,
      source: 'klipy',
    });
    expect(normalized.items[1]).toEqual({
      id: '902',
      slug: 'flat-gif',
      title: 'Kahve Keyfi',
      previewUrl: 'https://static.klipy.com/ii/902/preview.webp',
      gifUrl: 'https://static.klipy.com/ii/902/original.gif',
      width: 400,
      height: 400,
      source: 'klipy',
    });
  });

  it('includes Trending as the first GIF category and matches Turkish queries in fallback catalog', () => {
    expect(GIF_CATEGORIES[0]).toEqual({ id: 'trending', label: 'Trend' });
    const trending = searchOrbitGifs('', 'trending');
    expect(trending.length).toBeGreaterThanOrEqual(5);
    expect(searchOrbitGifs('günaydın', 'all').map((g) => g.id)).toContain('orbit-wave');
    expect(searchOrbitGifs('alkis', 'all').map((g) => g.id)).toContain('bravo-applause');
  });
});
