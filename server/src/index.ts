import fs from 'fs';
import http from 'http';
import path from 'path';
import cors from 'cors';
import express from 'express';
import { Server } from 'socket.io';
import { loadConfig, ServerConfig } from './config';
import { registerSocketHandlers } from './socket/handlers';

export interface TrombonServerInstance {
  app: express.Express;
  httpServer: http.Server;
  io: Server;
  close: () => Promise<void>;
  port: number;
  config: ServerConfig;
}

export function createServer(overrides?: Partial<ServerConfig>): TrombonServerInstance {
  const config: ServerConfig = {
    ...loadConfig(),
    ...overrides,
  };

  const app = express();

  const corsOptions: cors.CorsOptions = {
    origin: (origin, callback) => {
      // Allow same-origin / non-browser requests (like curl/health checks)
      if (!origin) return callback(null, true);
      if (config.corsOrigins.includes('*') || config.corsOrigins.includes(origin)) {
        return callback(null, true);
      }
      // In production single-service hosting, allow same-origin automatically
      if (config.nodeEnv === 'production') {
        return callback(null, true);
      }
      return callback(null, true);
    },
    credentials: true,
  };

  app.use(cors(corsOptions));
  app.use(express.json());

  const httpServer = http.createServer(app);
  const io = new Server(httpServer, {
    cors: {
      origin: config.corsOrigins.includes('*') ? '*' : true,
      methods: ['GET', 'POST'],
      credentials: true,
    },
    pingInterval: 15000,
    pingTimeout: 20000,
  });

  const ctx = registerSocketHandlers(io, {
    defaultTurnDurationMs: config.defaultTurnDurationMs,
    revealDurationMs: config.revealDurationMs,
    reconnectGraceMs: config.reconnectGraceMs,
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'trombon-server',
      rooms: ctx.roomManager.getRoomCount(),
      playersOnline: ctx.getOnlineCount(),
      queueSize: ctx.matchmaker.getQueueSize(),
      uptimeSeconds: Math.round(process.uptime()),
    });
  });

  // Serve built frontend static files when available (single-service production deploy)
  const clientDistPath = path.resolve(__dirname, '../../client/dist');
  if (fs.existsSync(path.join(clientDistPath, 'index.html'))) {
    app.use(express.static(clientDistPath));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/socket.io/')) {
        res.status(404).json({ error: 'Not found' });
        return;
      }
      res.sendFile(path.join(clientDistPath, 'index.html'));
    });
  } else {
    app.get('/', (_req, res) => {
      res.json({
        message: 'TROMBON Multiplayer Server is running.',
        health: '/api/health',
      });
    });
  }

  const close = async (): Promise<void> => {
    ctx.roomManager.destroyAll();
    io.close();
    await new Promise<void>((resolve) => {
      if (!httpServer.listening) return resolve();
      httpServer.close(() => resolve());
    });
  };

  return {
    app,
    httpServer,
    io,
    close,
    port: config.port,
    config,
  };
}

if (require.main === module) {
  const instance = createServer();
  instance.httpServer.listen(instance.port, '0.0.0.0', () => {
    console.log(
      `[TROMBON] Server listening on http://0.0.0.0:${instance.port} (env: ${instance.config.nodeEnv})`
    );
  });

  const shutdown = async () => {
    console.log('[TROMBON] Shutting down gracefully...');
    await instance.close();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
