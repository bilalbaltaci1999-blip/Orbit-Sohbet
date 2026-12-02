export type MusicProvider = 'youtube' | 'spotify' | 'audio';
export type MusicMediaKind = 'video' | 'playlist' | 'track' | 'album' | 'episode' | 'show' | 'audio';

export interface ValidParsedMusicSource {
  ok: true;
  provider: MusicProvider;
  mediaKind: MusicMediaKind;
  externalId: string;
  canonicalUrl: string;
  embedUrl: string | null;
  defaultTitle: string;
  defaultArtist: string;
  thumbnailUrl: string | null;
  startSec: number;
}

export interface InvalidParsedMusicSource {
  ok: false;
  error: string;
}

export type ParsedMusicSource = ValidParsedMusicSource | InvalidParsedMusicSource;

const YT_VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const YT_PLAYLIST_ID_RE = /^[A-Za-z0-9_-]{10,64}$/;
const SPOTIFY_ID_RE = /^[A-Za-z0-9]{15,32}$/;
const AUDIO_EXT_RE = /\.(mp3|wav|ogg|webm|m4a|aac|flac)$/i;

const BLOCKED_HOSTS = new Set([
  'localhost',
  '127.0.0.1',
  '0.0.0.0',
  '::1',
  '[::1]',
  '169.254.169.254',
  'metadata.google.internal',
]);

function isPrivateOrBlockedHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (!host || BLOCKED_HOSTS.has(host)) return true;
  if (host.endsWith('.local') || host.endsWith('.internal')) return true;
  if (/^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(host)) return true;
  if (/^169\.254\./.test(host) || /^fc00:/i.test(host) || /^fe80:/i.test(host)) return true;
  return false;
}

function parseStartSeconds(rawTime: string | null): number {
  if (!rawTime) return 0;
  const clean = rawTime.trim().toLowerCase();
  if (/^\d+$/.test(clean)) {
    return Math.max(0, Math.min(36000, Number(clean)));
  }
  const match = clean.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
  if (!match) return 0;
  const hrs = Number(match[1] || 0);
  const mins = Number(match[2] || 0);
  const secs = Number(match[3] || 0);
  return Math.max(0, Math.min(36000, hrs * 3600 + mins * 60 + secs));
}

function normalizeCandidateUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/api/files/') || trimmed.startsWith('spotify:')) {
    return trimmed;
  }
  if (/^(www\.)?(youtube\.com|m\.youtube\.com|music\.youtube\.com|youtu\.be|open\.spotify\.com)\//i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return trimmed;
}

export function buildSafeEmbedUrl(
  provider: MusicProvider,
  mediaKind: MusicMediaKind,
  externalId: string,
  origin?: string,
  startSec = 0
): string | null {
  if (provider === 'youtube') {
    const params = new URLSearchParams({
      enablejsapi: '1',
      rel: '0',
      modestbranding: '1',
      playsinline: '1',
    });
    if (origin && /^https?:\/\//i.test(origin)) {
      params.set('origin', origin);
    }
    if (mediaKind === 'playlist') {
      if (!YT_PLAYLIST_ID_RE.test(externalId)) return null;
      params.set('listType', 'playlist');
      params.set('list', externalId);
      return `https://www.youtube.com/embed/videoseries?${params.toString()}`;
    }
    if (!YT_VIDEO_ID_RE.test(externalId)) return null;
    if (startSec > 0) {
      params.set('start', String(Math.floor(startSec)));
    }
    return `https://www.youtube.com/embed/${encodeURIComponent(externalId)}?${params.toString()}`;
  }

  if (provider === 'spotify') {
    if (!SPOTIFY_ID_RE.test(externalId)) return null;
    if (!['track', 'album', 'playlist', 'episode', 'show'].includes(mediaKind)) return null;
    return `https://open.spotify.com/embed/${mediaKind}/${encodeURIComponent(externalId)}?utm_source=generator&theme=0`;
  }

  return null;
}

export function getSpotifyUri(mediaKind: MusicMediaKind, externalId: string): string | null {
  if (!SPOTIFY_ID_RE.test(externalId)) return null;
  if (!['track', 'album', 'playlist', 'episode', 'show'].includes(mediaKind)) return null;
  return `spotify:${mediaKind}:${externalId}`;
}

export function parseMusicSource(rawInput: string): ParsedMusicSource {
  const normalized = normalizeCandidateUrl(rawInput);
  if (!normalized) {
    return { ok: false, error: 'Lütfen bir YouTube, Spotify veya doğrudan ses dosyası bağlantısı girin.' };
  }

  // 1. Orbit internal uploaded audio files
  if (normalized.startsWith('/api/files/')) {
    if (normalized.includes('..') || /[\r\n]/.test(normalized)) {
      return { ok: false, error: 'Geçersiz dosya yolu.' };
    }
    const rawName = normalized.split('/').pop()?.split('?')[0] || 'Ses Dosyası';
    let decodedName = rawName;
    try {
      decodedName = decodeURIComponent(rawName);
    } catch {
      decodedName = rawName;
    }
    return {
      ok: true,
      provider: 'audio',
      mediaKind: 'audio',
      externalId: '',
      canonicalUrl: normalized,
      embedUrl: null,
      defaultTitle: decodedName.slice(0, 80) || 'Yüklenen Ses Parçası',
      defaultArtist: 'Orbit Yüklemesi',
      thumbnailUrl: null,
      startSec: 0,
    };
  }

  // 2. Spotify URI scheme (spotify:track:...)
  if (normalized.startsWith('spotify:')) {
    const parts = normalized.split(':');
    const kind = parts[1] as MusicMediaKind | undefined;
    const id = parts[2]?.split('?')[0] || '';
    if (!kind || !['track', 'album', 'playlist', 'episode', 'show'].includes(kind) || !SPOTIFY_ID_RE.test(id)) {
      return { ok: false, error: 'Geçersiz Spotify URI formatı.' };
    }
    const labelMap: Record<string, string> = {
      track: 'Spotify Parçası',
      album: 'Spotify Albümü',
      playlist: 'Spotify Çalma Listesi',
      episode: 'Spotify Podcast Bölümü',
      show: 'Spotify Podcast',
    };
    return {
      ok: true,
      provider: 'spotify',
      mediaKind: kind,
      externalId: id,
      canonicalUrl: `https://open.spotify.com/${kind}/${id}`,
      embedUrl: buildSafeEmbedUrl('spotify', kind, id),
      defaultTitle: labelMap[kind] || 'Spotify Parçası',
      defaultArtist: 'Spotify',
      thumbnailUrl: null,
      startSec: 0,
    };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(normalized);
  } catch {
    return {
      ok: false,
      error: 'Geçerli bir bağlantı girin (YouTube, Spotify veya .mp3/.wav/.ogg/.m4a bağlantısı).',
    };
  }

  if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
    return { ok: false, error: 'Yalnızca HTTP ve HTTPS bağlantıları desteklenir.' };
  }

  const host = parsedUrl.hostname.toLowerCase();

  // 3. YouTube & YouTube Music
  const isYouTubeHost =
    host === 'youtu.be' ||
    host === 'youtube.com' ||
    host === 'www.youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'music.youtube.com' ||
    host === 'www.youtube-nocookie.com' ||
    host === 'youtube-nocookie.com';

  if (isYouTubeHost) {
    let videoId: string | null = null;
    let playlistId: string | null = null;
    const pathSegments = parsedUrl.pathname.split('/').filter(Boolean);

    if (host === 'youtu.be') {
      videoId = pathSegments[0] || null;
    } else if (parsedUrl.pathname === '/watch') {
      videoId = parsedUrl.searchParams.get('v');
    } else if (pathSegments[0] === 'shorts' || pathSegments[0] === 'embed' || pathSegments[0] === 'live') {
      videoId = pathSegments[1] || null;
    }

    const listParam = parsedUrl.searchParams.get('list');
    if (listParam && YT_PLAYLIST_ID_RE.test(listParam)) {
      playlistId = listParam;
    }

    const startSec = parseStartSeconds(parsedUrl.searchParams.get('t') || parsedUrl.searchParams.get('start'));

    if (videoId && YT_VIDEO_ID_RE.test(videoId)) {
      const isMusicYt = host === 'music.youtube.com';
      return {
        ok: true,
        provider: 'youtube',
        mediaKind: 'video',
        externalId: videoId,
        canonicalUrl: `https://www.youtube.com/watch?v=${videoId}`,
        embedUrl: buildSafeEmbedUrl('youtube', 'video', videoId, undefined, startSec),
        defaultTitle: isMusicYt ? 'YouTube Music Parçası' : 'YouTube Videosu',
        defaultArtist: isMusicYt ? 'YouTube Music' : 'YouTube',
        thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        startSec,
      };
    }

    if (playlistId && (parsedUrl.pathname === '/playlist' || !videoId)) {
      return {
        ok: true,
        provider: 'youtube',
        mediaKind: 'playlist',
        externalId: playlistId,
        canonicalUrl: `https://www.youtube.com/playlist?list=${playlistId}`,
        embedUrl: buildSafeEmbedUrl('youtube', 'playlist', playlistId),
        defaultTitle: 'YouTube Çalma Listesi',
        defaultArtist: 'YouTube',
        thumbnailUrl: null,
        startSec: 0,
      };
    }

    return {
      ok: false,
      error: 'Geçerli bir YouTube video veya çalma listesi bağlantısı algılanamadı.',
    };
  }

  // 4. Spotify Web Links (including localized paths like /intl-tr/track/...)
  if (host === 'open.spotify.com' || host === 'play.spotify.com') {
    const rawSegs = parsedUrl.pathname.split('/').filter(Boolean);
    const segs = rawSegs[0]?.startsWith('intl-') ? rawSegs.slice(1) : rawSegs;
    const maybeEmbedOffset = segs[0] === 'embed' ? 1 : 0;
    const kind = segs[maybeEmbedOffset] as MusicMediaKind | undefined;
    const id = segs[maybeEmbedOffset + 1] || '';

    if (!kind || !['track', 'album', 'playlist', 'episode', 'show'].includes(kind) || !SPOTIFY_ID_RE.test(id)) {
      return {
        ok: false,
        error: 'Geçerli bir Spotify parça, albüm, çalma listesi veya podcast bağlantısı girin.',
      };
    }

    const labelMap: Record<string, string> = {
      track: 'Spotify Parçası',
      album: 'Spotify Albümü',
      playlist: 'Spotify Çalma Listesi',
      episode: 'Spotify Podcast Bölümü',
      show: 'Spotify Podcast',
    };

    return {
      ok: true,
      provider: 'spotify',
      mediaKind: kind,
      externalId: id,
      canonicalUrl: `https://open.spotify.com/${kind}/${id}`,
      embedUrl: buildSafeEmbedUrl('spotify', kind, id),
      defaultTitle: labelMap[kind] || 'Spotify Parçası',
      defaultArtist: 'Spotify',
      thumbnailUrl: null,
      startSec: 0,
    };
  }

  // 5. Direct Audio File URLs
  if (isPrivateOrBlockedHost(host)) {
    return { ok: false, error: 'Yerel veya özel ağ adresleri güvenlik nedeniyle engellendi.' };
  }

  if (AUDIO_EXT_RE.test(parsedUrl.pathname)) {
    const rawName = parsedUrl.pathname.split('/').pop() || 'Ses Parçası';
    let decodedName = rawName;
    try {
      decodedName = decodeURIComponent(rawName);
    } catch {
      decodedName = rawName;
    }
    return {
      ok: true,
      provider: 'audio',
      mediaKind: 'audio',
      externalId: '',
      canonicalUrl: parsedUrl.toString(),
      embedUrl: null,
      defaultTitle: decodedName.slice(0, 80) || 'Ses Parçası',
      defaultArtist: host,
      thumbnailUrl: null,
      startSec: 0,
    };
  }

  return {
    ok: false,
    error:
      'Desteklenmeyen bağlantı. YouTube (youtube.com / youtu.be), Spotify (open.spotify.com) veya doğrudan ses dosyası (.mp3, .wav, .ogg, .webm, .m4a) URL’si girin.',
  };
}

export function isSupportedMusicUrl(rawInput: string): boolean {
  return parseMusicSource(rawInput).ok;
}

export function formatMusicDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`;
}
