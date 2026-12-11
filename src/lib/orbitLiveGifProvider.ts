import {
  foldTurkishText,
  getTurkishGifFallbackQuery,
  sanitizeKlipyMediaUrl,
  sanitizeKlipyTitle,
  type KlipyGifItem,
} from './orbitKlipy.ts';

interface ReactionDescriptor {
  reaction: string;
  label: string;
  keywords: string[];
}

const REACTION_CATALOG: ReactionDescriptor[] = [
  { reaction: 'celebrate', label: 'Kutlama Zamanı', keywords: ['kutlama', 'parti', 'tebrik', 'celebrate', 'party', 'basari', 'zafer'] },
  { reaction: 'happy', label: 'Çok Mutlu', keywords: ['mutlu', 'sevinc', 'harika', 'super', 'gunaydin', 'happy', 'joy'] },
  { reaction: 'laugh', label: 'Kahkaha', keywords: ['tepki', 'kahkaha', 'komik', 'gul', 'gulmek', 'guluyorum', 'lol', 'haha', 'laugh', 'funny'] },
  { reaction: 'dance', label: 'Dans Modu', keywords: ['dans', 'parti', 'muzik', 'vibe', 'dance', 'party', 'vibing'] },
  { reaction: 'love', label: 'Kalpten Sevgi', keywords: ['ask', 'kalp', 'sevgi', 'love', 'heart', 'ozledim'] },
  { reaction: 'hug', label: 'Sıcacık Sarılma', keywords: ['saril', 'sarilma', 'sevgi', 'tesekkur', 'gecmis', 'hug', 'ozledim'] },
  { reaction: 'wave', label: 'Selam!', keywords: ['selam', 'merhaba', 'slm', 'mrb', 'gunaydin', 'hosgeldin', 'gorusuruz', 'hoscakal', 'naber', 'wave', 'hello', 'bye'] },
  { reaction: 'clap', label: 'Büyük Alkış', keywords: ['tepki', 'alkis', 'bravo', 'helal', 'aferin', 'tebrikler', 'clap', 'applause'] },
  { reaction: 'cheers', label: 'Şerefe / Kutlama', keywords: ['serefe', 'kutlama', 'cheers', 'oyun', 'kazandik', 'zafer', 'gol'] },
  { reaction: 'cool', label: 'Havalı', keywords: ['tepki', 'havali', 'cool', 'efsane', 'super', 'mukemmel', 'oyun', 'tamam'] },
  { reaction: 'surprised', label: 'Şaşırdım!', keywords: ['tepki', 'saskin', 'sasirdim', 'sok', 'vay', 'surprised', 'shocked', 'omg'] },
  { reaction: 'woah', label: 'Vay Canına', keywords: ['tepki', 'vay', 'vay canina', 'uzay', 'galaksi', 'woah', 'wow', 'mind'] },
  { reaction: 'yay', label: 'Yaşasın!', keywords: ['yasasin', 'yay', 'mutlu', 'basari', 'kazandik', 'gol'] },
  { reaction: 'thumbsup', label: 'Tam Onay', keywords: ['tepki', 'onay', 'tamam', 'tmm', 'evet', 'olur', 'aferin', 'ok', 'yes', 'thumbsup'] },
  { reaction: 'yes', label: 'Kesinlikle Evet', keywords: ['evet', 'tamam', 'olur', 'yes', 'ok'] },
  { reaction: 'no', label: 'Hayır / Olmaz', keywords: ['hayir', 'olmaz', 'yok', 'no'] },
  { reaction: 'sip', label: 'Kahve / Çay Molası', keywords: ['kahve', 'cay', 'mola', 'chill', 'coffee', 'tea', 'sip'] },
  { reaction: 'sleep', label: 'Uyku Vakti', keywords: ['uyku', 'uyuyorum', 'uykum', 'iyi geceler', 'gece', 'sleep', 'night'] },
  { reaction: 'tired', label: 'Çok Yorgun', keywords: ['yorgun', 'uykum', 'sinav', 'calisiyorum', 'tired'] },
  { reaction: 'wink', label: 'Göz Kırpma', keywords: ['goz kirp', 'wink', 'flort', 'gizli'] },
  { reaction: 'smile', label: 'Gülümseme', keywords: ['gulumse', 'gunaydin', 'merhaba', 'selam', 'nasilsin', 'smile'] },
  { reaction: 'blush', label: 'Utandım', keywords: ['utan', 'utangac', 'ask', 'tesekkur', 'blush', 'shy'] },
  { reaction: 'cry', label: 'Ağlıyorum', keywords: ['agla', 'aglamak', 'agliyorum', 'uzgun', 'uzuldum', 'cry', 'sad'] },
  { reaction: 'sad', label: 'Üzgün Mood', keywords: ['uzgun', 'uzuldum', 'kaybettik', 'sad', 'yagmur'] },
  { reaction: 'mad', label: 'Sinirli', keywords: ['kizgin', 'sinirli', 'ofke', 'mad', 'angry'] },
  { reaction: 'facepalm', label: 'Eyvah / Facepalm', keywords: ['eyvah', 'hata', 'facepalm', 'kaybettik', 'of'] },
  { reaction: 'shrug', label: 'Bilmem / Omuz Silkme', keywords: ['bilmem', 'belki', 'shrug', 'huh'] },
  { reaction: 'smug', label: 'Kendinden Emin', keywords: ['havali', 'smug', 'oyun', 'zafer', 'clutch'] },
  { reaction: 'brofist', label: 'Çak Bir Beşlik', keywords: ['beslik', 'ekip', 'takim', 'oyun', 'brofist', 'gg'] },
  { reaction: 'headbang', label: 'Ritim & Müzik', keywords: ['muzik', 'rock', 'headbang', 'vibe', 'dans'] },
  { reaction: 'airkiss', label: 'Öpücük', keywords: ['opucuk', 'ask', 'kiss', 'love'] },
  { reaction: 'kiss', label: 'Sevgi Öpücüğü', keywords: ['opucuk', 'ask', 'kiss'] },
  { reaction: 'peek', label: 'Gizlice Bakıyor', keywords: ['bak', 'izle', 'goz', 'peek', 'eyes'] },
  { reaction: 'evillaugh', label: 'Planlar Yapıyor', keywords: ['oyun', 'kahkaha', 'evillaugh', 'komik'] },
  { reaction: 'nervous', label: 'Gergin Bekleyiş', keywords: ['bekle', 'bekliyorum', 'sinav', 'nervous'] },
  { reaction: 'pat', label: 'Aferin / Okşama', keywords: ['aferin', 'tesekkur', 'sagol', 'pat'] },
  { reaction: 'nom', label: 'Afiyet Olsun', keywords: ['yemek', 'acim', 'afiyet', 'food', 'nom'] },
  { reaction: 'run', label: 'Koşarak Kaçış', keywords: ['kos', 'kac', 'hiz', 'oyun', 'run'] },
  { reaction: 'stop', label: 'Dur!', keywords: ['dur', 'hayir', 'stop'] },
];

const REACTION_BY_KEY = new Map(REACTION_CATALOG.map((r) => [r.reaction, r]));

const TRENDING_SLOTS: string[] = [
  'celebrate',
  'happy',
  'laugh',
  'dance',
  'love',
  'hug',
  'wave',
  'clap',
  'cheers',
  'cool',
  'surprised',
  'yay',
  'thumbsup',
  'sip',
  'wink',
  'woah',
  'smile',
  'blush',
  'brofist',
  'facepalm',
  'smug',
  'peek',
  'headbang',
  'sleep',
  'cry',
  'shrug',
  'nom',
  'yes',
  'no',
  'mad',
];

export function resolveReactionsForQuery(rawQuery: string): ReactionDescriptor[] {
  const folded = foldTurkishText(rawQuery);
  if (!folded) return [];

  const tokens = folded.split(' ').filter(Boolean);
  const scored: Array<{ item: ReactionDescriptor; score: number }> = [];

  for (const desc of REACTION_CATALOG) {
    let score = 0;
    if (desc.reaction === folded) score += 10;
    for (const kw of desc.keywords) {
      if (kw === folded) {
        score += 8;
      } else if (tokens.some((t) => t === kw || (t.length >= 3 && kw.includes(t)) || (kw.length >= 3 && t.includes(kw)))) {
        score += 4;
      }
    }
    if (score > 0) {
      scored.push({ item: desc, score });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.map((s) => s.item);
}

async function fetchOtakuGifOnce(
  reaction: string,
  label: string,
  slotIdx: number,
  signal?: AbortSignal
): Promise<KlipyGifItem | null> {
  const url = `https://api.otakugifs.xyz/gif?reaction=${encodeURIComponent(reaction)}`;
  const res = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json', 'User-Agent': 'OrbitSohbet/1.0' },
    signal,
  });
  if (!res.ok) return null;
  const json = (await res.json().catch(() => null)) as { url?: unknown } | null;
  const safeUrl = sanitizeKlipyMediaUrl(json?.url);
  if (!safeUrl) return null;

  const hashTail = safeUrl.split('/').pop()?.replace(/\.gif$/i, '') || `${slotIdx}`;
  return {
    id: `otk-${reaction}-${hashTail}`,
    slug: `${reaction}-${hashTail}`.toLowerCase(),
    title: sanitizeKlipyTitle(label, reaction),
    previewUrl: safeUrl,
    gifUrl: safeUrl,
    source: 'orbit',
  };
}

interface OpenverseResultRow {
  id?: unknown;
  title?: unknown;
  url?: unknown;
  width?: unknown;
  height?: unknown;
}

export function normalizeOpenverseGifResults(
  results: unknown,
  fallbackTitle = 'GIF'
): KlipyGifItem[] {
  if (!Array.isArray(results)) return [];
  const items: KlipyGifItem[] = [];
  const seenUrls = new Set<string>();

  for (const entry of results) {
    if (!entry || typeof entry !== 'object') continue;
    const row = entry as OpenverseResultRow;
    const safeUrl = sanitizeKlipyMediaUrl(row.url);
    if (!safeUrl) continue;

    let pathname = '';
    try {
      pathname = new URL(safeUrl).pathname.toLowerCase();
    } catch {
      continue;
    }
    if (!pathname.endsWith('.gif')) continue;

    const width = typeof row.width === 'number' && Number.isFinite(row.width) ? Math.round(row.width) : undefined;
    const height = typeof row.height === 'number' && Number.isFinite(row.height) ? Math.round(row.height) : undefined;
    // Skip tiny pixel sprites/favicons that don't work well as chat GIFs
    if ((width !== undefined && width < 80) || (height !== undefined && height < 80)) {
      continue;
    }

    if (seenUrls.has(safeUrl)) continue;
    seenUrls.add(safeUrl);

    const rawId = typeof row.id === 'string' && row.id ? row.id : safeUrl;
    const cleanTitle = sanitizeKlipyTitle(
      typeof row.title === 'string'
        ? row.title.replace(/^File:/i, '').replace(/\.gif$/i, '').replace(/_/g, ' ')
        : fallbackTitle,
      fallbackTitle
    );

    items.push({
      id: `ov-${rawId.slice(0, 60)}`,
      slug: cleanTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 60) || 'gif',
      title: cleanTitle,
      previewUrl: safeUrl,
      gifUrl: safeUrl,
      width,
      height,
      source: 'orbit',
    });
  }

  return items;
}

async function fetchOpenverseGifs(
  queryText: string,
  page: number,
  perPage: number,
  signal?: AbortSignal
): Promise<{ items: KlipyGifItem[]; hasNext: boolean }> {
  const translated = getTurkishGifFallbackQuery(queryText) || queryText;
  const url = new URL('https://api.openverse.org/v1/images/');
  url.searchParams.set('q', translated);
  url.searchParams.set('extension', 'gif');
  url.searchParams.set('page', String(page));
  url.searchParams.set('page_size', String(Math.min(30, Math.max(12, perPage))));

  const res = await fetch(url.toString(), {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      'User-Agent': 'OrbitSohbet/1.0 (+https://orbitsohbet.com)',
    },
    signal,
  });
  if (!res.ok) return { items: [], hasNext: false };

  const json = (await res.json().catch(() => null)) as {
    page_count?: unknown;
    results?: unknown;
  } | null;
  const items = normalizeOpenverseGifResults(json?.results, queryText);
  const pageCount =
    typeof json?.page_count === 'number' && Number.isFinite(json.page_count) ? json.page_count : 1;

  return {
    items,
    hasNext: page < Math.min(10, pageCount),
  };
}

function deduplicateGifItems(items: KlipyGifItem[]): KlipyGifItem[] {
  const seen = new Set<string>();
  const out: KlipyGifItem[] = [];
  for (const item of items) {
    if (seen.has(item.gifUrl)) continue;
    seen.add(item.gifUrl);
    out.push(item);
  }
  return out;
}

export async function fetchLiveFallbackTrendingGifs(options: {
  page: number;
  perPage: number;
}): Promise<{ items: KlipyGifItem[]; page: number; hasNext: boolean }> {
  const page = Math.max(1, Math.min(5, options.page));
  const count = Math.max(8, Math.min(24, options.perPage));
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);

  try {
    const startOffset = ((page - 1) * count) % TRENDING_SLOTS.length;
    const picks: ReactionDescriptor[] = [];
    for (let i = 0; i < count; i += 1) {
      const key = TRENDING_SLOTS[(startOffset + i) % TRENDING_SLOTS.length];
      picks.push(REACTION_BY_KEY.get(key) || { reaction: key, label: key, keywords: [] });
    }

    const settled = await Promise.allSettled(
      picks.map((desc, idx) => fetchOtakuGifOnce(desc.reaction, desc.label, idx, controller.signal))
    );

    const collected: KlipyGifItem[] = [];
    for (const r of settled) {
      if (r.status === 'fulfilled' && r.value) {
        collected.push(r.value);
      }
    }

    return {
      items: deduplicateGifItems(collected),
      page,
      hasNext: page < 5 && collected.length > 0,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchLiveFallbackSearchGifs(options: {
  query: string;
  page: number;
  perPage: number;
}): Promise<{ items: KlipyGifItem[]; page: number; hasNext: boolean }> {
  const page = Math.max(1, Math.min(10, options.page));
  const count = Math.max(8, Math.min(24, options.perPage));
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);

  try {
    const matchedReactions = resolveReactionsForQuery(options.query);
    const reactionSlots: ReactionDescriptor[] = [];
    if (matchedReactions.length > 0) {
      const desired = Math.min(12, count);
      for (let i = 0; i < desired; i += 1) {
        reactionSlots.push(matchedReactions[i % matchedReactions.length]);
      }
    }

    const [reactionResults, openverseResult] = await Promise.all([
      Promise.allSettled(
        reactionSlots.map((desc, idx) =>
          fetchOtakuGifOnce(desc.reaction, desc.label, idx, controller.signal)
        )
      ),
      fetchOpenverseGifs(options.query, page, count, controller.signal).catch(() => ({
        items: [] as KlipyGifItem[],
        hasNext: false,
      })),
    ]);

    const reactionItems: KlipyGifItem[] = [];
    for (const r of reactionResults) {
      if (r.status === 'fulfilled' && r.value) {
        reactionItems.push(r.value);
      }
    }

    const merged = deduplicateGifItems([...reactionItems, ...openverseResult.items]);
    return {
      items: merged.slice(0, count),
      page,
      hasNext: openverseResult.hasNext || (matchedReactions.length > 0 && page < 3 && merged.length >= 6),
    };
  } finally {
    clearTimeout(timer);
  }
}
