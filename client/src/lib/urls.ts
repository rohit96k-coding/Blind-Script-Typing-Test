/**
 * Base URL of the currently running frontend app (without trailing slash).
 * Works cleanly on:
 *  - Localhost dev:   http://localhost:5173
 *  - LAN dev:         http://192.168.1.25:5173
 *  - Render/Railway:  https://blind-typing-competition.onrender.com
 *  - GitHub Pages:    https://rohit96k-coding.github.io/Blind-Script-Typing-Test
 */
export function getAppBaseUrl(): string {
  if (typeof window === 'undefined') return 'http://localhost:5173';
  const basePath = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');
  return `${window.location.origin}${basePath}`;
}

export function isPrivateOrLocalHost(hostname?: string): boolean {
  const host = hostname ?? (typeof window !== 'undefined' ? window.location.hostname : 'localhost');
  return (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '[::1]' ||
    /^192\.168\./.test(host) ||
    /^10\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
  );
}

export function buildAppUrl(path: string, baseUrl: string = getAppBaseUrl()): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${cleanBase}${cleanPath}`;
}

export function isStaticPagesWithoutBackend(): boolean {
  if (typeof window === 'undefined') return false;
  const apiOrigin = (import.meta.env.VITE_API_URL || '').trim();
  return !apiOrigin && window.location.hostname.endsWith('.github.io');
}
