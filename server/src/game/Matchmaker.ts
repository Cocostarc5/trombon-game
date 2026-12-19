import { MIN_PLAYERS, MatchmakingStatusPayload } from '@trombon/shared';
import { PlayerIdentity, RoomManager } from './RoomManager';

export class Matchmaker {
  private queue: PlayerIdentity[] = [];
  private readonly roomManager: RoomManager;
  private readonly onStatus: (socketId: string, status: MatchmakingStatusPayload) => void;
  private readonly onMatched: (socketIds: string[], roomCode: string) => void;

  constructor(options: {
    roomManager: RoomManager;
    onStatus: (socketId: string, status: MatchmakingStatusPayload) => void;
    onMatched: (socketIds: string[], roomCode: string) => void;
  }) {
    this.roomManager = options.roomManager;
    this.onStatus = options.onStatus;
    this.onMatched = options.onMatched;
  }

  public getQueueSize(): number {
    return this.queue.length;
  }

  public enqueue(player: PlayerIdentity): void {
    if (!player.socketId) return;

    const existing = this.queue.find((p) => p.id === player.id);
    if (existing) {
      existing.socketId = player.socketId;
      existing.username = player.username;
      existing.avatar = player.avatar;
      this.broadcastStatus();
      return;
    }

    // Leave any active room first
    this.roomManager.leaveRoom(player.id);
    this.queue.push({ ...player });
    this.broadcastStatus();
    this.tryMatch();
  }

  public dequeue(playerId: string): void {
    const idx = this.queue.findIndex((p) => p.id === playerId);
    if (idx === -1) return;

    const [removed] = this.queue.splice(idx, 1);
    if (removed.socketId) {
      this.onStatus(removed.socketId, {
        inQueue: false,
        queueCount: this.queue.length,
        requiredPlayers: MIN_PLAYERS,
      });
    }
    this.broadcastStatus();
  }

  public updatePlayerProfile(playerId: string, username: string, avatar: string): void {
    const entry = this.queue.find((p) => p.id === playerId);
    if (entry) {
      entry.username = username;
      entry.avatar = avatar;
    }
  }

  private tryMatch(): void {
    while (this.queue.length >= MIN_PLAYERS) {
      const matched = this.queue.splice(0, MIN_PLAYERS);
      const [host, ...others] = matched;

      const room = this.roomManager.createRoom(host, false, {
        maxPlayers: MIN_PLAYERS,
      });

      for (const player of others) {
        this.roomManager.joinRoom(room.code, player);
      }

      const socketIds = matched
        .map((p) => p.socketId)
        .filter((id): id is string => Boolean(id));

      this.onMatched(socketIds, room.code);
      room.startGame();
      this.broadcastStatus();
    }
  }

  private broadcastStatus(): void {
    for (const player of this.queue) {
      if (player.socketId) {
        this.onStatus(player.socketId, {
          inQueue: true,
          queueCount: this.queue.length,
          requiredPlayers: MIN_PLAYERS,
        });
      }
    }
  }
}
