export type KlipyErrorCode =
  | 'klipy_not_configured'
  | 'rate_limited'
  | 'unauthorized'
  | 'validation_error'
  | 'upstream_error';

export interface KlipyGifItem {
  id: string;
  slug: string;
  title: string;
  previewUrl: string;
  gifUrl: string;
  width?: number;
  height?: number;
  source: 'klipy' | 'giphy' | 'orbit';
}

export interface KlipyGifSearchResponse {
  ok: boolean;
  configured: boolean;
  items: KlipyGifItem[];
  page: number;
  hasNext: boolean;
  code?: KlipyErrorCode;
  message?: string;
}

export const KLIPY_MAX_QUERY_LENGTH = 80;

export function foldTurkishText(input: string): string {
  return input
    .replace(/İ/g, 'i')
    .replace(/I/g, 'i')
    .replace(/ı/g, 'i')
    .replace(/[Şş]/g, 's')
    .replace(/[Ğğ]/g, 'g')
    .replace(/[Üü]/g, 'u')
    .replace(/[Öö]/g, 'o')
    .replace(/[Çç]/g, 'c')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function sanitizeKlipySearchQuery(raw: string): string {
  const cleaned = raw
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.slice(0, KLIPY_MAX_QUERY_LENGTH);
}

export function sanitizeKlipyTitle(raw: unknown, fallback = 'GIF'): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return fallback;
  return cleaned.slice(0, 100);
}

export function sanitizeKlipyMediaUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048 || /\s/.test(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

interface ExtractedMediaFormat {
  url: string;
  width?: number;
  height?: number;
}

function extractFormatNode(node: unknown): ExtractedMediaFormat | null {
  if (typeof node === 'string') {
    const url = sanitizeKlipyMediaUrl(node);
    return url ? { url } : null;
  }
  if (node && typeof node === 'object') {
    const obj = node as Record<string, unknown>;
    const url = sanitizeKlipyMediaUrl(obj.url);
    if (!url) return null;
    const width =
      typeof obj.width === 'number' && Number.isFinite(obj.width) && obj.width > 0
        ? Math.round(obj.width)
        : undefined;
    const height =
      typeof obj.height === 'number' && Number.isFinite(obj.height) && obj.height > 0
        ? Math.round(obj.height)
        : undefined;
    return { url, width, height };
  }
  return null;
}

function pickFromSizeBucket(
  bucket: unknown,
  order: readonly string[]
): ExtractedMediaFormat | null {
  if (!bucket || typeof bucket !== 'object') return null;
  const record = bucket as Record<string, unknown>;
  for (const key of order) {
    const found = extractFormatNode(record[key]);
    if (found) return found;
  }
  return null;
}

export function normalizeKlipyApiResponse(
  payload: unknown,
  fallbackPage = 1
): { items: KlipyGifItem[]; page: number; hasNext: boolean } {
  if (!payload || typeof payload !== 'object') {
    return { items: [], page: fallbackPage, hasNext: false };
  }

  const root = payload as Record<string, unknown>;
  const dataContainer =
    root.data && typeof root.data === 'object' && !Array.isArray(root.data)
      ? (root.data as Record<string, unknown>)
      : root;

  const rawList = Array.isArray(dataContainer.data)
    ? dataContainer.data
    : Array.isArray(root.data)
      ? root.data
      : [];

  const currentPage =
    typeof dataContainer.current_page === 'number' && dataContainer.current_page >= 1
      ? Math.round(dataContainer.current_page)
      : fallbackPage;

  const hasNext = Boolean(dataContainer.has_next);

  const items: KlipyGifItem[] = [];
  const seenIds = new Set<string>();

  for (const entry of rawList) {
    if (!entry || typeof entry !== 'object') continue;
    const row = entry as Record<string, unknown>;
    const mediaMap =
      (row.files && typeof row.files === 'object'
        ? (row.files as Record<string, unknown>)
        : null) ||
      (row.file && typeof row.file === 'object'
        ? (row.file as Record<string, unknown>)
        : null);

    if (!mediaMap) continue;

    // Tiered Klipy structure: { hd, md, sm, xs } -> { gif, webp, ... }
    // Flat Klipy structure: { gif, webp, preview }
    const previewCandidate =
      pickFromSizeBucket(mediaMap.sm, ['webp', 'gif', 'jpg']) ||
      pickFromSizeBucket(mediaMap.xs, ['webp', 'gif', 'jpg']) ||
      extractFormatNode(mediaMap.preview) ||
      pickFromSizeBucket(mediaMap.md, ['webp', 'gif']) ||
      extractFormatNode(mediaMap.webp) ||
      extractFormatNode(mediaMap.gif);

    const gifCandidate =
      pickFromSizeBucket(mediaMap.md, ['gif', 'webp']) ||
      pickFromSizeBucket(mediaMap.hd, ['gif', 'webp']) ||
      pickFromSizeBucket(mediaMap.sm, ['gif', 'webp']) ||
      extractFormatNode(mediaMap.gif) ||
      extractFormatNode(mediaMap.webp) ||
      previewCandidate;

    if (!previewCandidate || !gifCandidate) continue;

    const rawId = row.id ?? row.slug ?? gifCandidate.url;
    const id = String(rawId).slice(0, 80);
    if (!id || seenIds.has(id)) continue;
    seenIds.add(id);

    const slug = sanitizeKlipyTitle(row.slug, id);
    const title = sanitizeKlipyTitle(row.title || row.name || slug.replace(/-/g, ' '), 'GIF');

    items.push({
      id,
      slug,
      title,
      previewUrl: previewCandidate.url,
      gifUrl: gifCandidate.url,
      width: gifCandidate.width || previewCandidate.width,
      height: gifCandidate.height || previewCandidate.height,
      source: 'klipy',
    });
  }

  return {
    items,
    page: currentPage,
    hasNext,
  };
}

const TURKISH_GIF_SYNONYM_MAP: Record<string, string> = {
  gunaydin: 'good morning',
  'iyi geceler': 'good night',
  'iyi aksamlar': 'good evening',
  merhaba: 'hello wave',
  selam: 'hello wave',
  slm: 'hello',
  mrb: 'hello',
  tesekkur: 'thank you',
  tesekkurler: 'thank you',
  sagol: 'thank you',
  sagolun: 'thank you',
  eyvallah: 'thanks salute',
  eyw: 'thanks',
  aferin: 'well done applause',
  helal: 'bravo applause',
  tebrikler: 'congratulations',
  tebrik: 'congratulations',
  kutlama: 'celebration party',
  'dogum gunu': 'happy birthday',
  alkis: 'applause clap',
  bravo: 'bravo clap',
  harika: 'amazing awesome',
  efsane: 'legendary fire',
  super: 'awesome',
  mukemmel: 'perfect chef kiss',
  sasirdim: 'shocked surprised',
  saskin: 'surprised shocked',
  sok: 'shocked omg',
  'vay canina': 'wow mind blown',
  kahkaha: 'laughing lol',
  gulmek: 'laughing',
  guluyorum: 'laughing lol',
  komik: 'funny lol',
  uzgun: 'sad crying',
  uzuldum: 'sad',
  aglamak: 'crying sad',
  agliyorum: 'crying',
  kizgin: 'angry mad',
  sinirli: 'angry frustrated',
  ofke: 'angry',
  ask: 'love heart',
  kalp: 'heart love',
  sevgi: 'love hug',
  ozledim: 'miss you hug',
  opucuk: 'kiss love',
  sarilma: 'hug love',
  kahve: 'coffee',
  cay: 'tea cozy',
  uyku: 'sleepy tired',
  uyuyorum: 'sleeping',
  uykum: 'sleepy',
  yorgun: 'tired exhausted',
  dans: 'dance party',
  parti: 'party dance',
  muzik: 'music vibing',
  oyun: 'gaming gamer',
  kazandik: 'victory winner',
  zafer: 'victory champion',
  kaybettik: 'game over fail',
  bekle: 'waiting',
  bekliyorum: 'waiting clock',
  tamam: 'ok thumbs up',
  tmm: 'ok',
  evet: 'yes nod',
  hayir: 'no shake head',
  olur: 'yes ok',
  gorusuruz: 'goodbye wave',
  hoscakal: 'bye wave',
  hosgeldin: 'welcome',
  yemek: 'eating food',
  acim: 'hungry food',
  kedi: 'cute cat',
  kopek: 'cute dog',
  tilki: 'cute fox',
  roket: 'rocket launch',
  uzay: 'space galaxy',
  ates: 'fire lit',
  para: 'money rain',
  kod: 'coding programmer',
  yazilim: 'coding developer',
  hata: 'bug error',
  tatil: 'vacation beach',
  yagmur: 'rain mood',
  futbol: 'soccer goal',
  gol: 'goal celebration',
  calisiyorum: 'working typing',
  sinav: 'studying stressed',
  basari: 'success win',
  naber: 'whats up hey',
  nasilsin: 'how are you',
  afiyet: 'bon appetit food',
  gecmis: 'get well hug',
};

export function getTurkishGifFallbackQuery(rawQuery: string): string | null {
  const folded = foldTurkishText(rawQuery);
  if (!folded) return null;

  if (TURKISH_GIF_SYNONYM_MAP[folded]) {
    return TURKISH_GIF_SYNONYM_MAP[folded];
  }

  const tokens = folded.split(' ').filter(Boolean);
  const mappedTokens: string[] = [];
  let changed = false;

  for (const token of tokens) {
    const mapped = TURKISH_GIF_SYNONYM_MAP[token];
    if (mapped) {
      mappedTokens.push(mapped);
      changed = true;
    } else {
      mappedTokens.push(token);
    }
  }

  if (!changed) return null;
  return mappedTokens.join(' ').slice(0, KLIPY_MAX_QUERY_LENGTH);
}
