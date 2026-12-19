import crypto from 'crypto';
import {
  BurnEventPayload,
  GameConfig,
  MAX_PLAYERS_LIMIT,
  MIN_PLAYERS,
} from '@trombon/shared';
import { GameEngine } from './GameEngine';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export interface PlayerIdentity {
  id: string;
  sessionToken: string;
  socketId: string | null;
  username: string;
  avatar: string;
  isAdmin?: boolean;
  authToken?: string | null;
}

export class RoomManager {
  private readonly rooms = new Map<string, GameEngine>();
  private readonly playerRoom = new Map<string, string>();
  private readonly disconnectTimers = new Map<string, ReturnType<typeof setTimeout>>();

  private readonly onRoomStateUpdate: (room: GameEngine) => void;
  private readonly onRoomBurn: (roomCode: string, payload: BurnEventPayload) => void;
  private readonly onGameFinished?: (
    results: { username: string; isWinner: boolean; burnedSets: number; isBot: boolean }[]
  ) => void;
  private readonly defaultRevealDurationMs: number;
  private readonly defaultTurnDurationMs: number;
  private readonly reconnectGraceMs: number;

  constructor(options: {
    defaultTurnDurationMs: number;
    revealDurationMs: number;
    reconnectGraceMs: number;
    onRoomStateUpdate: (room: GameEngine) => void;
    onRoomBurn: (roomCode: string, payload: BurnEventPayload) => void;
    onGameFinished?: (
      results: { username: string; isWinner: boolean; burnedSets: number; isBot: boolean }[]
    ) => void;
  }) {
    this.defaultTurnDurationMs = options.defaultTurnDurationMs;
    this.defaultRevealDurationMs = options.revealDurationMs;
    this.reconnectGraceMs = options.reconnectGraceMs;
    this.onRoomStateUpdate = options.onRoomStateUpdate;
    this.onRoomBurn = options.onRoomBurn;
    this.onGameFinished = options.onGameFinished;
  }

  public getRoomCount(): number {
    return this.rooms.size;
  }

  public getActiveRoomForPlayer(playerId: string): GameEngine | undefined {
    const code = this.playerRoom.get(playerId);
    if (!code) return undefined;
    return this.rooms.get(code);
  }

  public getRoom(code: string): GameEngine | undefined {
    return this.rooms.get(code.toUpperCase());
  }

  public createRoom(
    host: PlayerIdentity,
    isPrivate: boolean,
    customConfig?: Partial<GameConfig>
  ): GameEngine {
    // Leave previous room if any
    this.leaveRoom(host.id);

    const code = this.generateInviteCode();
    const maxPlayers = Math.min(
      MAX_PLAYERS_LIMIT,
      Math.max(MIN_PLAYERS, customConfig?.maxPlayers ?? 6)
    );

    const config: Partial<GameConfig> = {
      ...customConfig,
      maxPlayers,
      turnDurationMs: customConfig?.turnDurationMs ?? this.defaultTurnDurationMs,
      revealDurationMs: customConfig?.revealDurationMs ?? this.defaultRevealDurationMs,
    };

    const room = new GameEngine(
      code,
      isPrivate,
      {
        id: host.id,
        sessionToken: host.sessionToken,
        socketId: host.socketId,
        username: host.username,
        avatar: host.avatar,
        isConnected: true,
        isAdmin: Boolean(host.isAdmin),
      },
      config,
      {
        onStateChange: () => this.onRoomStateUpdate(room),
        onBurn: (payload) => this.onRoomBurn(code, payload),
        onGameFinished: this.onGameFinished,
      }
    );

    this.rooms.set(code, room);
    this.playerRoom.set(host.id, code);
    this.cancelDisconnectTimer(host.id);
    return room;
  }

  public joinRoom(
    code: string,
    player: PlayerIdentity
  ): { ok: boolean; error?: string; room?: GameEngine } {
    const normalized = code.trim().toUpperCase();
    const room = this.rooms.get(normalized);
    if (!room) {
      return { ok: false, error: 'Room not found. Check the invite code and try again.' };
    }

    const currentCode = this.playerRoom.get(player.id);
    if (currentCode && currentCode !== normalized) {
      this.leaveRoom(player.id);
    }

    const res = room.addPlayer({
      id: player.id,
      sessionToken: player.sessionToken,
      socketId: player.socketId,
      username: player.username,
      avatar: player.avatar,
      isConnected: true,
      isAdmin: Boolean(player.isAdmin),
    });

    if (!res.ok) {
      return { ok: false, error: res.error };
    }

    this.playerRoom.set(player.id, normalized);
    this.cancelDisconnectTimer(player.id);
    this.onRoomStateUpdate(room);
    return { ok: true, room };
  }

  public leaveRoom(playerId: string): void {
    this.cancelDisconnectTimer(playerId);
    const code = this.playerRoom.get(playerId);
    if (!code) return;

    this.playerRoom.delete(playerId);
    const room = this.rooms.get(code);
    if (!room) return;

    room.removePlayer(playerId);

    if (room.players.length === 0 || !room.hasHumanPlayers()) {
      room.destroy();
      this.rooms.delete(code);
    } else {
      this.onRoomStateUpdate(room);
    }
  }

  public createBotMatch(
    host: PlayerIdentity,
    botCount = 3,
    customConfig?: Partial<GameConfig>
  ): GameEngine {
    const safeBots = Math.min(MAX_PLAYERS_LIMIT - 1, Math.max(MIN_PLAYERS - 1, botCount));
    const room = this.createRoom(host, true, {
      ...customConfig,
      maxPlayers: Math.max(customConfig?.maxPlayers ?? 4, safeBots + 1),
    });

    for (let i = 0; i < safeBots; i++) {
      room.addBot();
    }

    room.startGame();
    return room;
  }

  public handleDisconnect(playerId: string): void {
    const room = this.getActiveRoomForPlayer(playerId);
    if (!room) return;

    const slot = room.getPlayer(playerId);
    if (!slot) return;

    slot.isConnected = false;
    slot.socketId = null;
    this.onRoomStateUpdate(room);

    this.cancelDisconnectTimer(playerId);
    const timer = setTimeout(() => {
      const currentRoom = this.getActiveRoomForPlayer(playerId);
      const currentSlot = currentRoom?.getPlayer(playerId);
      if (currentRoom && currentSlot && !currentSlot.isConnected) {
        this.leaveRoom(playerId);
      }
    }, this.reconnectGraceMs);

    this.disconnectTimers.set(playerId, timer);
  }

  public handleReconnect(playerId: string, newSocketId: string, username?: string, avatar?: string): GameEngine | undefined {
    const room = this.getActiveRoomForPlayer(playerId);
    if (!room) return undefined;

    const slot = room.getPlayer(playerId);
    if (!slot) return undefined;

    this.cancelDisconnectTimer(playerId);
    slot.isConnected = true;
    slot.socketId = newSocketId;
    if (username) slot.username = username;
    if (avatar) slot.avatar = avatar;

    this.onRoomStateUpdate(room);
    return room;
  }

  public destroyAll(): void {
    for (const timer of this.disconnectTimers.values()) {
      clearTimeout(timer);
    }
    this.disconnectTimers.clear();
    for (const room of this.rooms.values()) {
      room.destroy();
    }
    this.rooms.clear();
    this.playerRoom.clear();
  }

  private cancelDisconnectTimer(playerId: string): void {
    const existing = this.disconnectTimers.get(playerId);
    if (existing) {
      clearTimeout(existing);
      this.disconnectTimers.delete(playerId);
    }
  }

  private generateInviteCode(): string {
    for (let attempt = 0; attempt < 50; attempt++) {
      let code = '';
      for (let i = 0; i < 6; i++) {
        code += CODE_CHARS[crypto.randomInt(0, CODE_CHARS.length)];
      }
      if (!this.rooms.has(code)) {
        return code;
      }
    }
    return crypto.randomUUID().slice(0, 6).toUpperCase();
  }
}
