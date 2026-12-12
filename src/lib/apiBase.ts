import { normalizeOrbitApiBaseUrl, orbitClientConfig } from './orbitConfig';

export { normalizeOrbitApiBaseUrl };

export function getOrbitApiBaseUrl(): string {
  return orbitClientConfig.apiBaseUrl;
}

export function buildOrbitApiUrl(endpointPath: string, baseOverride?: string): string {
  const normalizedPath = endpointPath.startsWith('/') ? endpointPath : `/${endpointPath}`;
  const base =
    baseOverride !== undefined ? normalizeOrbitApiBaseUrl(baseOverride) : getOrbitApiBaseUrl();
  return base ? `${base}${normalizedPath}` : normalizedPath;
}
