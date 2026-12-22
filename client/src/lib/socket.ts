import { io, Socket } from 'socket.io-client';

// Dynamic socket URL:
// 1. Works with Vite proxy (which proxies /socket.io from port 5173 to 5000)
// 2. Works with production express server (served directly from port 5000)
// 3. Fallback support for college firewalls via ['websocket', 'polling'] transports
const getSocketUrl = (): string => {
  if (typeof window === 'undefined') return 'http://localhost:5000';

  // Connecting to window.location.origin is single-port compliant.
  // Vite server forwards /socket.io to backend :5000.
  // Express production server serves frontend and socket on the exact same port.
  return window.location.origin;
};

export const socket: Socket = io(getSocketUrl(), {
  autoConnect: true,
  reconnection: true,
  reconnectionAttempts: 25,
  reconnectionDelay: 1000,
  reconnectionDelayMax: 5000,
  timeout: 10000,
  transports: ['websocket', 'polling'], // Fallback to HTTP polling if college proxy blocks raw WebSocket
});
