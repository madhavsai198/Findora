import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { env } from './env.js';
import { logger } from './logger.js';
import { isTokenRevoked } from '../services/tokenBlacklistService.js';

let ioInstance = null;

export function initSocketServer(httpServer) {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: env.CLIENT_ORIGIN.split(',').map((o) => o.trim()),
      credentials: true,
    },
  });

  ioInstance.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) {
        return next(new Error('Authentication token required'));
      }
      const decoded = jwt.verify(token, env.JWT_SECRET);
      if (await isTokenRevoked(token, decoded)) {
        return next(new Error('Token revoked'));
      }
      socket.userId = decoded.sub;
      socket.userRole = decoded.role;
      return next();
    } catch {
      return next(new Error('Invalid authentication token'));
    }
  });

  ioInstance.on('connection', (socket) => {
    socket.join(`user:${socket.userId}`);
    logger.info('Socket client connected', { userId: socket.userId });

    socket.on('disconnect', () => {
      logger.info('Socket client disconnected', { userId: socket.userId });
    });
  });

  return ioInstance;
}

export function getIO() {
  return ioInstance;
}

export function emitToUser(userId, event, payload) {
  if (!ioInstance || !userId) return;
  ioInstance.to(`user:${String(userId)}`).emit(event, payload);
}
