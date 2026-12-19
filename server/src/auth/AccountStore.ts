import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  AVATAR_PRESETS,
  AdminUserSummary,
  AuthUser,
  LeaderboardEntry,
  UserRole,
} from '@trombon/shared';

interface StoredUser {
  username: string;
  role: UserRole;
  avatar: string;
  passwordHash: string; // salt:scryptHex
  wins: number;
  gamesPlayed: number;
  burnedSets: number;
  createdAt: number;
  lastLoginAt: number;
}

interface PersistedData {
  users: StoredUser[];
  tokens: Record<string, string>; // authToken -> lowercase username
}

export interface GameResultParticipant {
  username: string;
  isWinner: boolean;
  burnedSets: number;
  isBot: boolean;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  if (!salt || !originalHex) return false;

  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

function sanitizeAccountUsername(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/[<>]/g, '');
  if (cleaned.length < 2 || cleaned.length > 18) return null;
  return cleaned;
}

function sanitizeAvatar(raw: unknown): string {
  if (typeof raw === 'string' && (AVATAR_PRESETS as readonly string[]).includes(raw)) {
    return raw;
  }
  return AVATAR_PRESETS[0];
}

export class AccountStore {
  private readonly users = new Map<string, StoredUser>();
  private readonly tokens = new Map<string, string>();
  private readonly filePath: string | null;

  constructor(options: { filePath?: string | null } = {}) {
    this.filePath = options.filePath ?? null;
    this.loadFromDisk();
  }

  public seedAdmin(username: string, password: string): void {
    const cleanName = sanitizeAccountUsername(username) ?? 'Robi';
    const key = cleanName.toLowerCase();
    const existing = this.users.get(key);

    if (existing) {
      existing.role = 'admin';
      if (password && password.length >= 4) {
        existing.passwordHash = hashPassword(password);
      }
      this.saveToDisk();
      return;
    }

    if (!password || password.length < 4) {
      // Do not seed an admin account with an empty password in production
      return;
    }

    const now = Date.now();
    this.users.set(key, {
      username: cleanName,
      role: 'admin',
      avatar: '👑',
      passwordHash: hashPassword(password),
      wins: 0,
      gamesPlayed: 0,
      burnedSets: 0,
      createdAt: now,
      lastLoginAt: now,
    });
    this.saveToDisk();
  }

  public register(
    rawUsername: unknown,
    rawPassword: unknown,
    rawAvatar?: unknown
  ): { ok: boolean; error?: string; token?: string; user?: AuthUser } {
    const username = sanitizeAccountUsername(rawUsername);
    if (!username) {
      return { ok: false, error: 'Username must be 2–18 characters.' };
    }
    if (typeof rawPassword !== 'string' || rawPassword.length < 4) {
      return { ok: false, error: 'Password must be at least 4 characters.' };
    }

    const key = username.toLowerCase();
    if (this.users.has(key)) {
      return { ok: false, error: 'That username is already registered. Please log in.' };
    }

    const now = Date.now();
    const stored: StoredUser = {
      username,
      role: 'user',
      avatar: sanitizeAvatar(rawAvatar),
      passwordHash: hashPassword(rawPassword),
      wins: 0,
      gamesPlayed: 0,
      burnedSets: 0,
      createdAt: now,
      lastLoginAt: now,
    };

    this.users.set(key, stored);
    const token = this.issueToken(key);
    this.saveToDisk();
    return { ok: true, token, user: this.toAuthUser(stored) };
  }

  public login(
    rawUsername: unknown,
    rawPassword: unknown
  ): { ok: boolean; error?: string; token?: string; user?: AuthUser } {
    if (typeof rawUsername !== 'string' || typeof rawPassword !== 'string') {
      return { ok: false, error: 'Username and password are required.' };
    }
    const key = rawUsername.trim().toLowerCase();
    const stored = this.users.get(key);
    if (!stored || !verifyPassword(rawPassword, stored.passwordHash)) {
      return { ok: false, error: 'Invalid username or password.' };
    }

    stored.lastLoginAt = Date.now();
    const token = this.issueToken(key);
    this.saveToDisk();
    return { ok: true, token, user: this.toAuthUser(stored) };
  }

  public getUserByToken(token: string | undefined | null): AuthUser | null {
    if (!token || typeof token !== 'string') return null;
    const key = this.tokens.get(token);
    if (!key) return null;
    const stored = this.users.get(key);
    return stored ? this.toAuthUser(stored) : null;
  }

  public isUsernameReserved(username: string, excludeToken?: string | null): boolean {
    const key = username.trim().toLowerCase();
    if (!this.users.has(key)) return false;
    if (excludeToken && this.tokens.get(excludeToken) === key) return false;
    return true;
  }

  public updateAvatar(token: string, rawAvatar: unknown): AuthUser | null {
    const key = this.tokens.get(token);
    if (!key) return null;
    const stored = this.users.get(key);
    if (!stored) return null;
    stored.avatar = sanitizeAvatar(rawAvatar);
    this.saveToDisk();
    return this.toAuthUser(stored);
  }

  public recordGameResult(participants: GameResultParticipant[]): void {
    let changed = false;
    for (const p of participants) {
      if (p.isBot) continue;
      const key = p.username.trim().toLowerCase();
      const stored = this.users.get(key);
      if (!stored) continue;

      stored.gamesPlayed += 1;
      if (p.isWinner) stored.wins += 1;
      stored.burnedSets += Math.max(0, p.burnedSets);
      changed = true;
    }
    if (changed) {
      this.saveToDisk();
    }
  }

  public getLeaderboard(limit = 50): LeaderboardEntry[] {
    const rows = Array.from(this.users.values())
      .map((u) => {
        const winRate = u.gamesPlayed > 0 ? Math.round((u.wins / u.gamesPlayed) * 100) : 0;
        return {
          username: u.username,
          avatar: u.avatar,
          role: u.role,
          wins: u.wins,
          gamesPlayed: u.gamesPlayed,
          winRate,
          burnedSets: u.burnedSets,
        };
      })
      .sort((a, b) => {
        if (b.wins !== a.wins) return b.wins - a.wins;
        if (b.winRate !== a.winRate) return b.winRate - a.winRate;
        if (b.gamesPlayed !== a.gamesPlayed) return b.gamesPlayed - a.gamesPlayed;
        if (b.burnedSets !== a.burnedSets) return b.burnedSets - a.burnedSets;
        return a.username.localeCompare(b.username);
      })
      .slice(0, limit);

    return rows.map((r, i) => ({
      rank: i + 1,
      ...r,
    }));
  }

  public adminListUsers(adminToken: string): { ok: boolean; error?: string; users?: AdminUserSummary[] } {
    const admin = this.getUserByToken(adminToken);
    if (!admin || admin.role !== 'admin') {
      return { ok: false, error: 'Admin access required.' };
    }

    const users: AdminUserSummary[] = Array.from(this.users.values())
      .map((u) => ({
        username: u.username,
        role: u.role,
        avatar: u.avatar,
        wins: u.wins,
        gamesPlayed: u.gamesPlayed,
        createdAt: u.createdAt,
        lastLoginAt: u.lastLoginAt,
      }))
      .sort((a, b) => b.lastLoginAt - a.lastLoginAt);

    return { ok: true, users };
  }

  public adminResetPassword(
    adminToken: string,
    targetUsername: string,
    newPassword: string
  ): { ok: boolean; error?: string } {
    const admin = this.getUserByToken(adminToken);
    if (!admin || admin.role !== 'admin') {
      return { ok: false, error: 'Admin access required.' };
    }
    if (typeof newPassword !== 'string' || newPassword.length < 4) {
      return { ok: false, error: 'New password must be at least 4 characters.' };
    }

    const key = targetUsername.trim().toLowerCase();
    const target = this.users.get(key);
    if (!target) {
      return { ok: false, error: 'Account not found.' };
    }

    target.passwordHash = hashPassword(newPassword);
    // Invalidate existing tokens for that user so they re-login with the new password
    for (const [tok, uname] of this.tokens.entries()) {
      if (uname === key && tok !== adminToken) {
        this.tokens.delete(tok);
      }
    }
    this.saveToDisk();
    return { ok: true };
  }

  public adminDeleteUser(
    adminToken: string,
    targetUsername: string
  ): { ok: boolean; error?: string } {
    const admin = this.getUserByToken(adminToken);
    if (!admin || admin.role !== 'admin') {
      return { ok: false, error: 'Admin access required.' };
    }

    const key = targetUsername.trim().toLowerCase();
    if (key === admin.username.toLowerCase()) {
      return { ok: false, error: 'You cannot delete your own admin account.' };
    }

    if (!this.users.delete(key)) {
      return { ok: false, error: 'Account not found.' };
    }

    for (const [tok, uname] of this.tokens.entries()) {
      if (uname === key) {
        this.tokens.delete(tok);
      }
    }
    this.saveToDisk();
    return { ok: true };
  }

  private issueToken(userKey: string): string {
    const token = crypto.randomBytes(24).toString('hex');
    this.tokens.set(token, userKey);
    return token;
  }

  private toAuthUser(stored: StoredUser): AuthUser {
    return {
      username: stored.username,
      role: stored.role,
      avatar: stored.avatar,
      wins: stored.wins,
      gamesPlayed: stored.gamesPlayed,
      burnedSets: stored.burnedSets,
      createdAt: stored.createdAt,
    };
  }

  private loadFromDisk(): void {
    if (!this.filePath) return;
    try {
      if (!fs.existsSync(this.filePath)) return;
      const raw = fs.readFileSync(this.filePath, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<PersistedData>;
      if (Array.isArray(parsed.users)) {
        for (const u of parsed.users) {
          if (u && typeof u.username === 'string' && typeof u.passwordHash === 'string') {
            this.users.set(u.username.toLowerCase(), u);
          }
        }
      }
      if (parsed.tokens && typeof parsed.tokens === 'object') {
        for (const [tok, uname] of Object.entries(parsed.tokens)) {
          if (typeof uname === 'string' && this.users.has(uname)) {
            this.tokens.set(tok, uname);
          }
        }
      }
    } catch (err) {
      console.warn('[TROMBON] Failed to load account store:', err);
    }
  }

  private saveToDisk(): void {
    if (!this.filePath) return;
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const data: PersistedData = {
        users: Array.from(this.users.values()),
        tokens: Object.fromEntries(this.tokens.entries()),
      };
      const tmpPath = `${this.filePath}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
      fs.renameSync(tmpPath, this.filePath);
    } catch (err) {
      console.warn('[TROMBON] Failed to save account store:', err);
    }
  }
}
