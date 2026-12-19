import dotenv from 'dotenv';

dotenv.config();

export interface ServerConfig {
  port: number;
  nodeEnv: string;
  corsOrigins: string[];
  defaultTurnDurationMs: number;
  revealDurationMs: number;
  reconnectGraceMs: number;
  adminUsername: string;
  adminPassword: string;
  dataFilePath: string | null;
}

export function loadConfig(): ServerConfig {
  const rawOrigins = process.env.CORS_ORIGIN ?? 'http://localhost:5173';
  const corsOrigins = rawOrigins
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  const nodeEnv = process.env.NODE_ENV ?? 'development';

  return {
    port: Number(process.env.PORT ?? 3001),
    nodeEnv,
    corsOrigins,
    defaultTurnDurationMs: Number(process.env.DEFAULT_TURN_DURATION_MS ?? 30000),
    revealDurationMs: Number(process.env.REVEAL_DURATION_MS ?? 3500),
    reconnectGraceMs: Number(process.env.RECONNECT_GRACE_MS ?? 60000),
    adminUsername: process.env.ADMIN_USERNAME ?? 'Robi',
    adminPassword: process.env.ADMIN_PASSWORD ?? (nodeEnv !== 'production' ? 'dev-admin-pass' : ''),
    dataFilePath:
      nodeEnv === 'test'
        ? null
        : process.env.DATA_FILE_PATH ?? 'data/store.json',
  };
}
