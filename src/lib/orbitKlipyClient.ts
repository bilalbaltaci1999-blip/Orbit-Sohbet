import { buildOrbitApiUrl } from './apiBase';
import { auth } from './firebase';
import { resolveOrbitApiUrl } from './orbitApi';
import type { KlipyGifSearchResponse } from './orbitKlipy';

export interface KlipyFetchOptions {
  page?: number;
  perPage?: number;
  signal?: AbortSignal;
  refresh?: boolean;
}

async function getAuthorizedHeaders(): Promise<Record<string, string> | null> {
  const user = auth.currentUser;
  if (!user) return null;
  try {
    const idToken = await user.getIdToken();
    if (!idToken) return null;
    return {
      Accept: 'application/json',
      Authorization: `Bearer ${idToken}`,
    };
  } catch {
    return null;
  }
}

async function requestKlipyProxy(
  url: string,
  signal?: AbortSignal
): Promise<KlipyGifSearchResponse> {
  const headers = await getAuthorizedHeaders();
  if (!headers) {
    return {
      ok: false,
      configured: false,
      items: [],
      page: 1,
      hasNext: false,
      code: 'unauthorized',
      message: 'GIF aramak için aktif bir Orbit oturumu gerekir.',
    };
  }

  try {
    const res = await fetch(buildOrbitApiUrl(url), {
      method: 'GET',
      headers,
      signal,
    });

    const data = (await res.json().catch(() => null)) as Partial<KlipyGifSearchResponse> | null;
    if (res.ok && data?.ok) {
      return {
        ok: true,
        configured: data.configured !== false,
        items: Array.isArray(data.items) ? data.items : [],
        page: typeof data.page === 'number' ? data.page : 1,
        hasNext: Boolean(data.hasNext),
      };
    }

    return {
      ok: false,
      configured: data?.configured ?? res.status !== 503,
      items: [],
      page: typeof data?.page === 'number' ? data.page : 1,
      hasNext: false,
      code:
        data?.code ||
        (res.status === 503
          ? 'klipy_not_configured'
          : res.status === 429
            ? 'rate_limited'
            : res.status === 401
              ? 'unauthorized'
              : 'upstream_error'),
      message:
        data?.message ||
        'Canlı Klipy GIF servisine şu anda ulaşılamıyor. Orbit GIF koleksiyonunu kullanabilirsin.',
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    return {
      ok: false,
      configured: true,
      items: [],
      page: 1,
      hasNext: false,
      code: 'upstream_error',
      message: 'Bağlantı sorunu nedeniyle GIF listesi yüklenemedi. Tekrar deneyebilirsin.',
    };
  }
}

export async function fetchKlipyTrendingGifs(
  options: KlipyFetchOptions = {}
): Promise<KlipyGifSearchResponse> {
  const page = Math.max(1, Math.min(20, Math.round(options.page || 1)));
  const perPage = Math.max(8, Math.min(30, Math.round(options.perPage || 24)));
  const params = new URLSearchParams({
    page: String(page),
    per_page: String(perPage),
  });
  if (options.refresh) {
    params.set('refresh', '1');
  }
  return requestKlipyProxy(
    resolveOrbitApiUrl(`/api/gifs/trending?${params.toString()}`),
    options.signal
  );
}

export async function fetchKlipySearchGifs(
  query: string,
  options: KlipyFetchOptions = {}
): Promise<KlipyGifSearchResponse> {
  const page = Math.max(1, Math.min(20, Math.round(options.page || 1)));
  const perPage = Math.max(8, Math.min(30, Math.round(options.perPage || 24)));
  const params = new URLSearchParams({
    q: query.trim(),
    page: String(page),
    per_page: String(perPage),
  });
  return requestKlipyProxy(
    resolveOrbitApiUrl(`/api/gifs/search?${params.toString()}`),
    options.signal
  );
}
