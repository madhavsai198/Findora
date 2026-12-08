import { io, type Socket } from 'socket.io-client';

export const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL?.replace(/\/$/, '') ||
  (typeof window !== 'undefined' ? window.location.origin : 'http://127.0.0.1:5000');

let socketInstance: Socket | null = null;

export function getSocketClient(): Socket {
  if (!socketInstance) {
    socketInstance = io(SOCKET_URL, {
      autoConnect: false,
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 2,
    });
  }
  return socketInstance;
}

export function connectRealtimeSocket(token: string): Socket {
  const socket = getSocketClient();
  socket.auth = { token };
  if (!socket.connected) {
    socket.connect();
  }
  return socket;
}

export function disconnectRealtimeSocket(): void {
  if (socketInstance?.connected) {
    socketInstance.disconnect();
  }
}
