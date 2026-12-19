import dotenv from 'dotenv';

dotenv.config();

export interface ServerConfig {
  port: number;
  nodeEnv: string;
  corsOrigins: string[];
  defaultTurnDurationMs: number;
  revealDurationMs: number;
  reconnectGraceMs: number;
}

export function loadConfig(): ServerConfig {
  const rawOrigins = process.env.CORS_ORIGIN ?? 'http://localhost:5173';
  const corsOrigins = rawOrigins
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  return {
    port: Number(process.env.PORT ?? 3001),
    nodeEnv: process.env.NODE_ENV ?? 'development',
    corsOrigins,
    defaultTurnDurationMs: Number(process.env.DEFAULT_TURN_DURATION_MS ?? 30000),
    revealDurationMs: Number(process.env.REVEAL_DURATION_MS ?? 3500),
    reconnectGraceMs: Number(process.env.RECONNECT_GRACE_MS ?? 60000),
  };
}
