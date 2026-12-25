import { io, Socket } from 'socket.io-client';

// Dynamic socket URL:
// 1. Works with Vite proxy (which proxies /socket.io from port 5173 to 5000)
// 2. Works with production express server (served directly from port 5000)
// 3. Fallback support for college firewalls via ['websocket', 'polling'] transports
const API_ORIGIN = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');

// Static GitHub Pages hosting has no backend unless VITE_API_URL is configured.
const isStaticPagesWithoutBackend =
  typeof window !== 'undefined' &&
  !API_ORIGIN &&
  window.location.hostname.endsWith('.github.io');

const getSocketUrl = (): string => {
  if (typeof window === 'undefined') return 'http://localhost:5000';
  if (API_ORIGIN) return API_ORIGIN;
  return window.location.origin;
};

export const socket: Socket = io(getSocketUrl(), {
  autoConnect: !isStaticPagesWithoutBackend,
  reconnection: true,
  reconnectionAttempts: 25,
  reconnectionDelay: 1000,
  reconnectionDelayMax: 5000,
  timeout: 10000,
  transports: ['websocket', 'polling'], // Fallback to HTTP polling if college proxy blocks raw WebSocket
});
