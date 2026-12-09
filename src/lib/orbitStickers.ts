import type { OrbitFoxPose } from '../components/OrbitFoxMascot';

export interface OrbitStickerItem {
  id: string;
  token: string;
  label: string;
  pose: OrbitFoxPose;
  caption: string;
  keywords: string[];
  accentBg: string;
}

export const ORBIT_STICKERS: OrbitStickerItem[] = [
  {
    id: 'mutlu',
    token: '[tilki:mutlu]',
    label: 'Mutlu Tilki',
    pose: 'happy',
    caption: 'Harika!',
    keywords: ['mutlu', 'gülümse', 'sevinç', 'selam', 'iyi'],
    accentBg: 'from-amber-500/20 to-orange-500/10',
  },
  {
    id: 'heyecanli',
    token: '[tilki:heyecanli]',
    label: 'Heyecanlı Tilki',
    pose: 'celebrate',
    caption: 'Yaşasın!',
    keywords: ['heyecanlı', 'kutlama', 'parti', 'harika', 'süper'],
    accentBg: 'from-indigo-500/20 to-sky-500/15',
  },
  {
    id: 'saskin',
    token: '[tilki:saskin]',
    label: 'Şaşkın Tilki',
    pose: 'surprised',
    caption: 'Vay canına!',
    keywords: ['şaşkın', 'şok', 'vay', 'nasıl', 'ciddi'],
    accentBg: 'from-sky-500/20 to-violet-500/10',
  },
  {
    id: 'komik',
    token: '[tilki:komik]',
    label: 'Komik Tilki',
    pose: 'funny',
    caption: 'Hehe!',
    keywords: ['komik', 'şaka', 'kahkaha', 'eğlence', 'dil'],
    accentBg: 'from-pink-500/20 to-amber-500/10',
  },
  {
    id: 'uzgun',
    token: '[tilki:uzgun]',
    label: 'Üzgün Tilki',
    pose: 'sad',
    caption: 'Ah be…',
    keywords: ['üzgün', 'ağla', 'kötü', 'tüh'],
    accentBg: 'from-blue-500/20 to-slate-500/15',
  },
  {
    id: 'kizgin',
    token: '[tilki:kizgin]',
    label: 'Kızgın Tilki',
    pose: 'angry',
    caption: 'Hırr!',
    keywords: ['kızgın', 'sinirli', 'öfke', 'hayır'],
    accentBg: 'from-rose-500/20 to-orange-500/15',
  },
];

const STICKER_BY_ID = new Map<string, OrbitStickerItem>(
  ORBIT_STICKERS.map((sticker) => [sticker.id, sticker])
);

const STICKER_REGEX = /\[tilki:([a-z0-9_-]{2,24})\]/gi;

export function getOrbitStickerById(id: string): OrbitStickerItem | undefined {
  return STICKER_BY_ID.get(id.toLowerCase());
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
