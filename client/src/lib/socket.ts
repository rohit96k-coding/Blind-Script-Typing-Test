import { io, Socket } from 'socket.io-client';
import { isStaticPagesWithoutBackend } from './urls.js';
import { standaloneSocket } from './standaloneSocket.js';

const API_ORIGIN = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');

const getSocketUrl = (): string => {
  if (typeof window === 'undefined') return 'http://localhost:5000';
  if (API_ORIGIN) return API_ORIGIN;
  return window.location.origin;
};

// On static GitHub Pages without a backend URL, use the BroadcastChannel live event bus
// so Host Portal, Participant View, and Projector Screen sync in real time across tabs.
export const socket: Socket = isStaticPagesWithoutBackend()
  ? (standaloneSocket as unknown as Socket)
  : io(getSocketUrl(), {
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: 25,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      timeout: 10000,
      transports: ['websocket', 'polling'], // Fallback to HTTP polling if college proxy blocks raw WebSocket
    });
