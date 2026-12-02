import type { ValidParsedMusicSource } from '../shared/music.ts';

export interface EnrichedMusicMetadata {
  title: string;
  artist: string;
  coverUrl: string | null;
}

const ALLOWED_COVER_HOSTS = new Set([
  'i.ytimg.com',
  'img.youtube.com',
  'i.scdn.co',
  'mosaic.scdn.co',
  'seeded-session-images.scdn.co',
  'lineup-images.scdn.co',
  'wrapped-images.spotifycdn.com',
  'image-cdn-ak.spotifycdn.com',
  'image-cdn-fa.spotifycdn.com',
  'dailymix-images.scdn.co',
  'newjams-images.scdn.co',
  'thisis-images.spotifycdn.com',
  'charts-images.scdn.co',
]);

function sanitizeCoverUrl(rawUrl: unknown, fallback: string | null): string | null {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return fallback;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return fallback;
    const host = parsed.hostname.toLowerCase();
    if (ALLOWED_COVER_HOSTS.has(host) || host.endsWith('.scdn.co') || host.endsWith('.spotifycdn.com')) {
      return parsed.toString();
    }
  } catch {
    return fallback;
  }
  return fallback;
}

export async function enrichMusicMetadata(
  parsed: ValidParsedMusicSource,
  customTitle?: string,
  customArtist?: string
): Promise<EnrichedMusicMetadata> {
  const cleanCustomTitle = (customTitle || '').trim().slice(0, 120);
  const cleanCustomArtist = (customArtist || '').trim().slice(0, 80);

  let title = cleanCustomTitle || parsed.defaultTitle;
  let artist = cleanCustomArtist || parsed.defaultArtist;
  let coverUrl: string | null = parsed.thumbnailUrl;

  if (parsed.provider === 'audio') {
    return { title, artist, coverUrl };
  }

  // Skip external network lookups during Node automated test runs unless explicitly desired
  if (process.env.NODE_TEST_CONTEXT) {
    return { title, artist, coverUrl };
  }

  // Only query hardcoded official oEmbed endpoints using canonicalized URLs
  const oembedEndpoint =
    parsed.provider === 'youtube'
      ? `https://www.youtube.com/oembed?url=${encodeURIComponent(parsed.canonicalUrl)}&format=json`
      : parsed.provider === 'spotify'
      ? `https://open.spotify.com/oembed?url=${encodeURIComponent(parsed.canonicalUrl)}`
      : null;

  if (!oembedEndpoint) {
    return { title, artist, coverUrl };
  }

  try {
    const res = await fetch(oembedEndpoint, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(2200),
    });
    if (!res.ok) {
      return { title, artist, coverUrl };
    }
    const json = (await res.json()) as {
      title?: unknown;
      author_name?: unknown;
      thumbnail_url?: unknown;
    };
    if (!cleanCustomTitle && typeof json.title === 'string' && json.title.trim()) {
      title = json.title.trim().slice(0, 120);
    }
    if (!cleanCustomArtist && typeof json.author_name === 'string' && json.author_name.trim()) {
      artist = json.author_name.trim().slice(0, 80);
    }
    coverUrl = sanitizeCoverUrl(json.thumbnail_url, coverUrl);
  } catch {
    // Graceful offline/timeout fallback using parsed defaults
  }

  return { title, artist, coverUrl };
}
