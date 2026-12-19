import crypto from 'crypto';
import { Server, Socket } from 'socket.io';
import {
  AVATAR_PRESETS,
  BurnEventPayload,
  GameConfig,
  MIN_PLAYERS,
  MatchmakingStatusPayload,
  SessionInitPayload,
  SocketResponse,
} from '@trombon/shared';
import { GameEngine } from '../game/GameEngine';
import { Matchmaker } from '../game/Matchmaker';
import { PlayerIdentity, RoomManager } from '../game/RoomManager';
import { AccountStore } from '../auth/AccountStore';

function sanitizeUsername(raw: unknown): string {
  if (typeof raw !== 'string') return `Player${crypto.randomInt(100, 999)}`;
  const cleaned = raw.trim().replace(/[<>]/g, '').slice(0, 18);
  return cleaned.length >= 2 ? cleaned : `Player${crypto.randomInt(100, 999)}`;
}

function sanitizeAvatar(raw: unknown): string {
  if (typeof raw === 'string' && (AVATAR_PRESETS as readonly string[]).includes(raw)) {
    return raw;
  }
  return AVATAR_PRESETS[0];
}

export interface SocketContext {
  roomManager: RoomManager;
  matchmaker: Matchmaker;
  getOnlineCount: () => number;
}

export function registerSocketHandlers(
  io: Server,
  options: {
    defaultTurnDurationMs: number;
    revealDurationMs: number;
    reconnectGraceMs: number;
    accountStore: AccountStore;
  }
): SocketContext {
  const { accountStore } = options;
  // Maps persistent sessionToken -> PlayerIdentity
  const sessions = new Map<string, PlayerIdentity>();
  // Maps socket.id -> sessionToken
  const socketToSession = new Map<string, string>();

  const resolveSafeGuestName = (desired: string, authToken?: string | null): string => {
    if (!accountStore.isUsernameReserved(desired, authToken)) return desired;
    return `Guest${crypto.randomInt(1000, 9999)}`;
  };

  const broadcastRoomState = (room: GameEngine): void => {
    for (const player of room.players) {
      if (player.socketId) {
        io.to(player.socketId).emit('room:state', room.getClientState(player.id));
      }
    }
  };

  const broadcastRoomBurn = (roomCode: string, payload: BurnEventPayload): void => {
    io.to(roomCode).emit('game:burn', payload);
  };

  const roomManager = new RoomManager({
    defaultTurnDurationMs: options.defaultTurnDurationMs,
    revealDurationMs: options.revealDurationMs,
    reconnectGraceMs: options.reconnectGraceMs,
    onRoomStateUpdate: broadcastRoomState,
    onRoomBurn: broadcastRoomBurn,
    onGameFinished: (results) => {
      accountStore.recordGameResult(results);
    },
  });

  const matchmaker = new Matchmaker({
    roomManager,
    onStatus: (socketId: string, status: MatchmakingStatusPayload) => {
      io.to(socketId).emit('matchmaking:status', status);
    },
    onMatched: (socketIds: string[], roomCode: string) => {
      for (const sid of socketIds) {
        const s = io.sockets.sockets.get(sid);
        if (s) {
          s.join(roomCode);
          s.emit('matchmaking:matched', { roomCode });
        }
      }
    },
  });

  const getPlayer = (socket: Socket): PlayerIdentity | undefined => {
    const token = socketToSession.get(socket.id);
    if (!token) return undefined;
    return sessions.get(token);
  };

  const leaveSocketRoomsExceptSelf = (socket: Socket): void => {
    for (const r of socket.rooms) {
      if (r !== socket.id) {
        socket.leave(r);
      }
    }
  };

  io.on('connection', (socket: Socket) => {
    socket.on(
      'session:init',
      (
        payload: { sessionToken?: string; authToken?: string; username?: string; avatar?: string } | undefined,
        ack?: (res: SocketResponse<SessionInitPayload>) => void
      ) => {
        const authUser = accountStore.getUserByToken(payload?.authToken);
        const requestedToken =
          typeof payload?.sessionToken === 'string' && payload.sessionToken.length >= 16
            ? payload.sessionToken
            : null;

        let identity = requestedToken ? sessions.get(requestedToken) : undefined;
        if (identity) {
          identity.socketId = socket.id;
          if (authUser) {
            identity.username = authUser.username;
            identity.avatar = authUser.avatar;
            identity.isAdmin = authUser.role === 'admin';
            identity.authToken = payload?.authToken ?? null;
          } else {
            identity.isAdmin = false;
            identity.authToken = null;
            if (payload?.username) {
              identity.username = resolveSafeGuestName(sanitizeUsername(payload.username));
            }
            if (payload?.avatar) identity.avatar = sanitizeAvatar(payload.avatar);
          }
        } else {
          const newToken = crypto.randomBytes(24).toString('hex');
          const guestName = resolveSafeGuestName(sanitizeUsername(payload?.username));
          identity = {
            id: crypto.randomUUID(),
            sessionToken: newToken,
            socketId: socket.id,
            username: authUser ? authUser.username : guestName,
            avatar: authUser ? authUser.avatar : sanitizeAvatar(payload?.avatar),
            isAdmin: authUser ? authUser.role === 'admin' : false,
            authToken: authUser ? payload?.authToken ?? null : null,
          };
          sessions.set(newToken, identity);
        }

        socketToSession.set(socket.id, identity.sessionToken);

        const activeRoom = roomManager.handleReconnect(
          identity.id,
          socket.id,
          identity.username,
          identity.avatar
        );

        if (activeRoom) {
          const slot = activeRoom.getPlayer(identity.id);
          if (slot) {
            slot.isAdmin = Boolean(identity.isAdmin);
          }
          leaveSocketRoomsExceptSelf(socket);
          socket.join(activeRoom.code);
          socket.emit('room:state', activeRoom.getClientState(identity.id));
        }

        ack?.({
          ok: true,
          data: {
            sessionToken: identity.sessionToken,
            playerId: identity.id,
            username: identity.username,
            avatar: identity.avatar,
            activeRoomCode: activeRoom?.code ?? null,
          },
        });
      }
    );

    socket.on(
      'profile:update',
      (
        payload: { username?: string; avatar?: string },
        ack?: (res: SocketResponse<{ username: string; avatar: string }>) => void
      ) => {
        const player = getPlayer(socket);
        if (!player) {
          ack?.({ ok: false, error: 'Session not initialized.' });
          return;
        }

        const nextAvatar = sanitizeAvatar(payload?.avatar);
        if (player.authToken && accountStore.getUserByToken(player.authToken)) {
          const updated = accountStore.updateAvatar(player.authToken, nextAvatar);
          if (updated) {
            player.username = updated.username;
            player.avatar = updated.avatar;
            player.isAdmin = updated.role === 'admin';
          }
        } else {
          const desiredName = sanitizeUsername(payload?.username);
          if (accountStore.isUsernameReserved(desiredName)) {
            ack?.({
              ok: false,
              error: `"${desiredName}" is a registered account. Please log in or pick another name.`,
            });
            return;
          }
          player.username = desiredName;
          player.avatar = nextAvatar;
        }

        matchmaker.updatePlayerProfile(player.id, player.username, player.avatar);

        const room = roomManager.getActiveRoomForPlayer(player.id);
        if (room) {
          const slot = room.getPlayer(player.id);
          if (slot) {
            slot.username = player.username;
            slot.avatar = player.avatar;
            slot.isAdmin = Boolean(player.isAdmin);
            broadcastRoomState(room);
          }
        }

        ack?.({ ok: true, data: { username: player.username, avatar: player.avatar } });
      }
    );

    socket.on(
      'room:create',
      (
        payload: { isPrivate?: boolean; config?: Partial<GameConfig> } | undefined,
        ack?: (res: SocketResponse<{ code: string }>) => void
      ) => {
        const player = getPlayer(socket);
        if (!player) {
          ack?.({ ok: false, error: 'Session not initialized.' });
          return;
        }

        matchmaker.dequeue(player.id);
        leaveSocketRoomsExceptSelf(socket);

        const room = roomManager.createRoom(player, payload?.isPrivate ?? true, payload?.config);
        socket.join(room.code);
        broadcastRoomState(room);

        ack?.({ ok: true, data: { code: room.code } });
      }
    );

    socket.on(
      'room:play_bots',
      (
        payload: { botCount?: number; config?: Partial<GameConfig> } | undefined,
        ack?: (res: SocketResponse<{ code: string }>) => void
      ) => {
        const player = getPlayer(socket);
        if (!player) {
          ack?.({ ok: false, error: 'Session not initialized.' });
          return;
        }

        matchmaker.dequeue(player.id);
        leaveSocketRoomsExceptSelf(socket);

        const room = roomManager.createBotMatch(
          player,
          payload?.botCount ?? 3,
          payload?.config
        );
        socket.join(room.code);
        broadcastRoomState(room);

        ack?.({ ok: true, data: { code: room.code } });
      }
    );

    socket.on('room:add_bot', (ack?: (res: SocketResponse<{ botId?: string }>) => void) => {
      const player = getPlayer(socket);
      if (!player) {
        ack?.({ ok: false, error: 'Session not initialized.' });
        return;
      }

      const room = roomManager.getActiveRoomForPlayer(player.id);
      if (!room) {
        ack?.({ ok: false, error: 'You are not in a room.' });
        return;
      }

      const res = room.addBot(player.id);
      if (res.ok) {
        broadcastRoomState(room);
      }
      ack?.({ ok: res.ok, error: res.error, data: { botId: res.botId } });
    });

    socket.on(
      'room:remove_bot',
      (
        payload: { botId?: string } | undefined,
        ack?: (res: SocketResponse) => void
      ) => {
        const player = getPlayer(socket);
        if (!player) {
          ack?.({ ok: false, error: 'Session not initialized.' });
          return;
        }

        const room = roomManager.getActiveRoomForPlayer(player.id);
        if (!room) {
          ack?.({ ok: false, error: 'You are not in a room.' });
          return;
        }

        const res = room.removeBot(payload?.botId ?? '', player.id);
        if (res.ok) {
          broadcastRoomState(room);
        }
        ack?.(res);
      }
    );

    socket.on(
      'room:join',
      (
        payload: { code?: string } | undefined,
        ack?: (res: SocketResponse<{ code: string }>) => void
      ) => {
        const player = getPlayer(socket);
        if (!player) {
          ack?.({ ok: false, error: 'Session not initialized.' });
          return;
        }
        if (!payload?.code || typeof payload.code !== 'string') {
          ack?.({ ok: false, error: 'Please enter a valid invite code.' });
          return;
        }

        matchmaker.dequeue(player.id);
        const result = roomManager.joinRoom(payload.code, player);
        if (!result.ok || !result.room) {
          ack?.({ ok: false, error: result.error ?? 'Could not join room.' });
          return;
        }

        leaveSocketRoomsExceptSelf(socket);
        socket.join(result.room.code);
        ack?.({ ok: true, data: { code: result.room.code } });
      }
    );

    socket.on('room:leave', (ack?: (res: SocketResponse) => void) => {
      const player = getPlayer(socket);
      if (!player) {
        ack?.({ ok: true });
        return;
      }

      matchmaker.dequeue(player.id);
      roomManager.leaveRoom(player.id);
      leaveSocketRoomsExceptSelf(socket);
      ack?.({ ok: true });
    });

    socket.on('game:start', (ack?: (res: SocketResponse) => void) => {
      const player = getPlayer(socket);
      if (!player) {
        ack?.({ ok: false, error: 'Session not initialized.' });
        return;
      }

      const room = roomManager.getActiveRoomForPlayer(player.id);
      if (!room) {
        ack?.({ ok: false, error: 'You are not in a room.' });
        return;
      }

      const res = room.startGame(player.id);
      ack?.(res);
    });

    socket.on(
      'game:play',
      (
        payload: { cardIds?: string[]; declaredRank?: string } | undefined,
        ack?: (res: SocketResponse) => void
      ) => {
        const player = getPlayer(socket);
        if (!player) {
          ack?.({ ok: false, error: 'Session not initialized.' });
          return;
        }

        const room = roomManager.getActiveRoomForPlayer(player.id);
        if (!room) {
          ack?.({ ok: false, error: 'You are not in a game.' });
          return;
        }

        const res = room.playCards(
          player.id,
          payload?.cardIds ?? [],
          payload?.declaredRank ?? ''
        );
        ack?.(res);
      }
    );

    socket.on('game:trombon', (ack?: (res: SocketResponse) => void) => {
      const player = getPlayer(socket);
      if (!player) {
        ack?.({ ok: false, error: 'Session not initialized.' });
        return;
      }

      const room = roomManager.getActiveRoomForPlayer(player.id);
      if (!room) {
        ack?.({ ok: false, error: 'You are not in a game.' });
        return;
      }

      const res = room.callTrombon(player.id);
      ack?.(res);
    });

    socket.on('matchmaking:join', (ack?: (res: SocketResponse<MatchmakingStatusPayload>) => void) => {
      const player = getPlayer(socket);
      if (!player) {
        ack?.({ ok: false, error: 'Session not initialized.' });
        return;
      }

      leaveSocketRoomsExceptSelf(socket);
      matchmaker.enqueue(player);
      ack?.({
        ok: true,
        data: {
          inQueue: true,
          queueCount: matchmaker.getQueueSize(),
          requiredPlayers: MIN_PLAYERS,
        },
      });
    });

    socket.on('matchmaking:leave', (ack?: (res: SocketResponse) => void) => {
      const player = getPlayer(socket);
      if (player) {
        matchmaker.dequeue(player.id);
      }
      ack?.({ ok: true });
    });

    socket.on('disconnect', () => {
      const player = getPlayer(socket);
      socketToSession.delete(socket.id);
      if (!player) return;

      // Only mark disconnected if this is still the active socket for the session
      if (player.socketId === socket.id) {
        matchmaker.dequeue(player.id);
        roomManager.handleDisconnect(player.id);
      }
    });
  });

  return {
    roomManager,
    matchmaker,
    getOnlineCount: () => socketToSession.size,
  };
}
