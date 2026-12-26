import { io, Socket } from 'socket.io-client';

let socket: Socket | null = null;

export const getSocket = (): Socket => {
  if (!socket) {
    const token = typeof window !== 'undefined' ? localStorage.getItem('access_token') : null;
    socket = io(process.env.NEXT_PUBLIC_WS_URL || 'http://localhost:3000', {
      transports: ['websocket'],
      autoConnect: true,
      auth: token ? { token } : undefined,
    });
  }
  return socket;
};

export const reconnectSocket = (): void => {
  if (socket) {
    const token = typeof window !== 'undefined' ? localStorage.getItem('access_token') : null;
    socket.auth = token ? { token } : {};
    if (socket.connected) {
      socket.disconnect();
    }
    socket.connect();
  }
};
