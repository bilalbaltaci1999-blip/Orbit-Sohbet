import type { OrbitFoxPose } from '../components/OrbitFoxMascot';
import { foldTurkishText } from './orbitKlipy';

export type StickerCategoryId = 'all' | 'recent' | 'reaction' | 'celebrate' | 'daily';

export interface OrbitStickerItem {
  id: string;
  token: string;
  label: string;
  pose: OrbitFoxPose;
  caption: string;
  category: Exclude<StickerCategoryId, 'all' | 'recent'>;
  keywords: string[];
  accentBg: string;
}

export const STICKER_CATEGORIES: { id: StickerCategoryId; label: string }[] = [
  { id: 'all', label: 'Tümü' },
  { id: 'reaction', label: 'Tepki' },
  { id: 'celebrate', label: 'Kutlama' },
  { id: 'daily', label: 'Günlük' },
];

export const ORBIT_STICKERS: OrbitStickerItem[] = [
  {
    id: 'mutlu',
    token: '[tilki:mutlu]',
    label: 'Mutlu Tilki',
    pose: 'happy',
    caption: 'Harika!',
    category: 'daily',
    keywords: ['mutlu', 'gülümse', 'sevinç', 'selam', 'günaydın', 'iyi', 'harika'],
    accentBg: 'from-amber-500/20 to-orange-500/10',
  },
  {
    id: 'heyecanli',
    token: '[tilki:heyecanli]',
    label: 'Heyecanlı Tilki',
    pose: 'celebrate',
    caption: 'Yaşasın!',
    category: 'celebrate',
    keywords: ['heyecanlı', 'kutlama', 'parti', 'harika', 'süper', 'tebrik'],
    accentBg: 'from-indigo-500/20 to-sky-500/15',
  },
  {
    id: 'coskulu',
    token: '[tilki:coskulu]',
    label: 'Coşkulu Tilki',
    pose: 'excited',
    caption: 'Süpersin!',
    category: 'celebrate',
    keywords: ['coşkulu', 'aferin', 'helal', 'bravo', 'alkış', 'efsane'],
    accentBg: 'from-emerald-500/20 to-teal-500/10',
  },
  {
    id: 'yildiz',
    token: '[tilki:yildiz]',
    label: 'Yörünge Tilkisi',
    pose: 'orbit',
    caption: 'Yörüngede!',
    category: 'celebrate',
    keywords: ['orbit', 'yörünge', 'uzay', 'yıldız', 'roket', 'zafer'],
    accentBg: 'from-violet-500/20 to-indigo-500/15',
  },
  {
    id: 'gozkirp',
    token: '[tilki:gozkirp]',
    label: 'Göz Kırpan Tilki',
    pose: 'blink',
    caption: 'Anlaştık!',
    category: 'reaction',
    keywords: ['göz kırp', 'tamam', 'anlaştık', 'eyvallah', 'olur', 'şaka'],
    accentBg: 'from-cyan-500/20 to-blue-500/10',
  },
  {
    id: 'merakli',
    token: '[tilki:merakli]',
    label: 'Meraklı Tilki',
    pose: 'curious',
    caption: 'Hmm?',
    category: 'reaction',
    keywords: ['merak', 'soru', 'düşün', 'hmm', 'neden', 'bak'],
    accentBg: 'from-teal-500/20 to-sky-500/10',
  },
  {
    id: 'saskin',
    token: '[tilki:saskin]',
    label: 'Şaşkın Tilki',
    pose: 'surprised',
    caption: 'Vay canına!',
    category: 'reaction',
    keywords: ['şaşkın', 'şok', 'vay', 'nasıl', 'ciddi', 'inanılmaz'],
    accentBg: 'from-sky-500/20 to-violet-500/10',
  },
  {
    id: 'komik',
    token: '[tilki:komik]',
    label: 'Komik Tilki',
    pose: 'funny',
    caption: 'Hehe!',
    category: 'reaction',
    keywords: ['komik', 'şaka', 'kahkaha', 'eğlence', 'dil', 'gülmek'],
    accentBg: 'from-pink-500/20 to-amber-500/10',
  },
  {
    id: 'uykulu',
    token: '[tilki:uykulu]',
    label: 'Uykulu Tilki',
    pose: 'sleep',
    caption: 'İyi geceler…',
    category: 'daily',
    keywords: ['uyku', 'uykulu', 'iyi geceler', 'gece', 'yorgun', 'mola'],
    accentBg: 'from-indigo-500/20 to-slate-500/15',
  },
  {
    id: 'bakim',
    token: '[tilki:bakim]',
    label: 'Çalışkan Tilki',
    pose: 'maintenance',
    caption: 'Çalışıyorum!',
    category: 'daily',
    keywords: ['çalışıyorum', 'kod', 'tamir', 'bakım', 'meşgul', 'kahve'],
    accentBg: 'from-amber-500/20 to-yellow-500/10',
  },
  {
    id: 'uzgun',
    token: '[tilki:uzgun]',
    label: 'Üzgün Tilki',
    pose: 'sad',
    caption: 'Ah be…',
    category: 'daily',
    keywords: ['üzgün', 'ağla', 'kötü', 'tüh', 'üzüldüm'],
    accentBg: 'from-blue-500/20 to-slate-500/15',
  },
  {
    id: 'kizgin',
    token: '[tilki:kizgin]',
    label: 'Kızgın Tilki',
    pose: 'angry',
    caption: 'Hırr!',
    category: 'reaction',
    keywords: ['kızgın', 'sinirli', 'öfke', 'hayır', 'sinir'],
    accentBg: 'from-rose-500/20 to-orange-500/15',
  },
];

const STICKER_BY_ID = new Map<string, OrbitStickerItem>(
  ORBIT_STICKERS.map((sticker) => [sticker.id, sticker])
);

const STICKER_REGEX = /\[tilki:([a-z0-9_-]{2,24})\]/gi;
const RECENT_STICKERS_STORAGE_KEY = 'orbit:recent-stickers:v1';

export function getOrbitStickerById(id: string): OrbitStickerItem | undefined {
  return STICKER_BY_ID.get(id.toLowerCase());
}

export function loadRecentStickers(): string[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(RECENT_STICKERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((id): id is string => typeof id === 'string' && STICKER_BY_ID.has(id))
      .slice(0, 8);
  } catch {
    return [];
  }
}

export function recordRecentSticker(id: string): string[] {
  if (!STICKER_BY_ID.has(id)) return loadRecentStickers();
  const current = loadRecentStickers().filter((item) => item !== id);
  const next = [id, ...current].slice(0, 8);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(RECENT_STICKERS_STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // ignore storage quota errors
  }
  return next;
}

export function searchOrbitStickers(
  query: string,
  category: StickerCategoryId = 'all',
  recentIds: string[] = []
): OrbitStickerItem[] {
  let pool = ORBIT_STICKERS;
  if (category === 'recent') {
    const orderMap = new Map(recentIds.map((id, index) => [id, index]));
    pool = ORBIT_STICKERS.filter((s) => orderMap.has(s.id)).sort(
      (a, b) => (orderMap.get(a.id) ?? 99) - (orderMap.get(b.id) ?? 99)
    );
  } else if (category !== 'all') {
    pool = ORBIT_STICKERS.filter((s) => s.category === category);
  }

  const folded = foldTurkishText(query);
  if (!folded) return pool;

  return pool.filter(
    (s) =>
      foldTurkishText(s.label).includes(folded) ||
      foldTurkishText(s.caption).includes(folded) ||
      s.keywords.some((k) => foldTurkishText(k).includes(folded))
  );
}

export function extractStandaloneSticker(content: string): OrbitStickerItem | null {
  const trimmed = content.trim();
  const match = /^\[tilki:([a-z0-9_-]{2,24})\]$/i.exec(trimmed);
  if (!match) return null;
  return getOrbitStickerById(match[1]) || null;
}

export function splitStickerSegments(
  text: string
): Array<{ type: 'text'; value: string } | { type: 'sticker'; sticker: OrbitStickerItem }> {
  const result: Array<
    { type: 'text'; value: string } | { type: 'sticker'; sticker: OrbitStickerItem }
  > = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  STICKER_REGEX.lastIndex = 0;

  while ((match = STICKER_REGEX.exec(text)) !== null) {
    const sticker = getOrbitStickerById(match[1]);
    if (!sticker) continue;
    if (match.index > lastIndex) {
      result.push({ type: 'text', value: text.slice(lastIndex, match.index) });
    }
    result.push({ type: 'sticker', sticker });
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    result.push({ type: 'text', value: text.slice(lastIndex) });
  }
  return result;
}
