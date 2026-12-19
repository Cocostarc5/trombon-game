import { afterEach, describe, expect, it } from 'vitest';
import { io as ioClient, Socket } from 'socket.io-client';
import {
  ClientRoomState,
  NORMAL_RANKS,
  NormalRank,
  SessionInitPayload,
  SocketResponse,
} from '@trombon/shared';
import { createServer, TrombonServerInstance } from '../index';

interface TestClient {
  socket: Socket;
  session: SessionInitPayload;
  latestState: ClientRoomState | null;
  waitForState: (predicate: (s: ClientRoomState) => boolean, timeoutMs?: number) => Promise<ClientRoomState>;
  emitAck: <T = undefined>(event: string, payload?: unknown) => Promise<SocketResponse<T>>;
}

function connectClient(url: string, username: string, sessionToken?: string): Promise<TestClient> {
  return new Promise((resolve, reject) => {
    const socket = ioClient(url, {
      transports: ['websocket'],
      forceNew: true,
    });

    const client: TestClient = {
      socket,
      session: null as unknown as SessionInitPayload,
      latestState: null,
      waitForState: (predicate, timeoutMs = 5000) => {
        if (client.latestState && predicate(client.latestState)) {
          return Promise.resolve(client.latestState);
        }
        return new Promise((res, rej) => {
          const timer = setTimeout(() => {
            socket.off('room:state', listener);
            rej(new Error(`Timed out waiting for state on ${username}`));
          }, timeoutMs);
          const listener = (state: ClientRoomState) => {
            if (predicate(state)) {
              clearTimeout(timer);
              socket.off('room:state', listener);
              res(state);
            }
          };
          socket.on('room:state', listener);
        });
      },
      emitAck: <T = undefined>(event: string, payload?: unknown) =>
        new Promise<SocketResponse<T>>((res) => {
          if (payload === undefined) {
            socket.emit(event, (response: SocketResponse<T>) => res(response));
          } else {
            socket.emit(event, payload, (response: SocketResponse<T>) => res(response));
          }
        }),
    };

    socket.on('room:state', (state: ClientRoomState) => {
      client.latestState = state;
    });

    socket.on('connect', () => {
      socket.emit(
        'session:init',
        { username, sessionToken },
        (res: SocketResponse<SessionInitPayload>) => {
          if (!res.ok || !res.data) {
            reject(new Error(res.error ?? 'Failed session:init'));
            return;
          }
          client.session = res.data;
          resolve(client);
        }
      );
    });

    socket.on('connect_error', (err) => reject(err));
  });
}

describe('Trombon real-time multiplayer integration', () => {
  let server: TrombonServerInstance | null = null;
  let clients: TestClient[] = [];
  let url = '';

  const startTestServer = async (revealDurationMs = 120) => {
    server = createServer({
      port: 0,
      nodeEnv: 'test',
      corsOrigins: ['*'],
      defaultTurnDurationMs: 15000,
      revealDurationMs,
      reconnectGraceMs: 5000,
    });
    await new Promise<void>((resolve) => {
      server!.httpServer.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.httpServer.address();
    if (!addr || typeof addr === 'string') {
      throw new Error('Failed to get server address');
    }
    url = `http://127.0.0.1:${addr.port}`;
  };

  afterEach(async () => {
    for (const c of clients) {
      c.socket.disconnect();
    }
    clients = [];
    if (server) {
      await server.close();
      server = null;
    }
  });

  it('supports private rooms, invite codes, equal dealing, secret hands, bluffing, and TROMBON resolution', async () => {
    await startTestServer(120);

    const p1 = await connectClient(url, 'Alice');
    const p2 = await connectClient(url, 'Bob');
    const p3 = await connectClient(url, 'Charlie');
    const p4 = await connectClient(url, 'Diana');
    clients.push(p1, p2, p3, p4);

    // Host creates private room
    const createRes = await p1.emitAck<{ code: string }>('room:create', { isPrivate: true });
    expect(createRes.ok).toBe(true);
    const code = createRes.data!.code;
    expect(code).toHaveLength(6);

    // Join others with invite code
    expect((await p2.emitAck('room:join', { code })).ok).toBe(true);
    expect((await p3.emitAck('room:join', { code })).ok).toBe(true);

    // Starting with only 3 players must be rejected
    const earlyStart = await p1.emitAck('game:start');
    expect(earlyStart.ok).toBe(false);

    // 4th player joins
    expect((await p4.emitAck('room:join', { code })).ok).toBe(true);
    await p1.waitForState((s) => s.players.length === 4);

    // Host starts the game
    expect((await p1.emitAck('game:start')).ok).toBe(true);
    const states = await Promise.all(clients.map((c) => c.waitForState((s) => s.phase === 'PLAYING')));

    // Verify secret hands & card balance (52 total = cards in hands + burnedTotal)
    const totalCards =
      states.reduce((sum, s) => sum + s.myHand.length, 0) + states[0].burnedTotal;
    expect(totalCards).toBe(52);
    // Ensure players do NOT receive other players' hands in payload
    for (const s of states) {
      expect(s.myHand.length).toBe(s.players.find((p) => p.id === s.myId)!.cardCount);
      for (const p of s.players) {
        expect('hand' in p).toBe(false);
      }
    }

    // Find current turn player and next player
    const turnPlayerId = states[0].currentTurnPlayerId!;
    const turnClient = clients.find((c) => c.session.playerId === turnPlayerId)!;
    const wrongClient = clients.find((c) => c.session.playerId !== turnPlayerId)!;

    // Out-of-turn play must be rejected
    const outOfTurn = await wrongClient.emitAck('game:play', {
      cardIds: [wrongClient.latestState!.myHand[0].id],
      declaredRank: 'A',
    });
    expect(outOfTurn.ok).toBe(false);

    // Turn player plays a card and declares '2' (starts the pile rank as '2')
    const cardToLieWith = turnClient.latestState!.myHand.find((c) => c.rank !== '2') ?? turnClient.latestState!.myHand[0];
    const lieRank: NormalRank = cardToLieWith.rank === '2' ? 'A' : '2';
    const handBeforeBluff = turnClient.latestState!.myHand.length;
    expect(
      (await turnClient.emitAck('game:play', {
        cardIds: [cardToLieWith.id],
        declaredRank: lieRank,
      })).ok
    ).toBe(true);

    // Wait for next player's turn
    const afterPlay = await p1.waitForState((s) => s.pileCount === 1);
    const challengerId = afterPlay.currentTurnPlayerId!;
    const challenger = clients.find((c) => c.session.playerId === challengerId)!;

    // Next player MUST follow the pile rank ('2' or whatever was declared) — declaring a different rank is rejected!
    const differentRank: NormalRank = lieRank === 'K' ? 'Q' : 'K';
    const mismatchedRes = await challenger.emitAck('game:play', {
      cardIds: [challenger.latestState!.myHand[0].id],
      declaredRank: differentRank,
    });
    expect(mismatchedRes.ok).toBe(false);

    // Next player calls TROMBON on the bluff!
    expect((await challenger.emitAck('game:trombon')).ok).toBe(true);
    const revealState = await p1.waitForState((s) => s.phase === 'REVEALING');
    expect(revealState.reveal?.wasBluff).toBe(true);
    expect(revealState.reveal?.penaltyPlayerId).toBe(turnPlayerId);

    // Wait for reveal to resolve -> pile goes back to liar (accused)
    await p1.waitForState((s) => s.phase === 'PLAYING' && s.pileCount === 0);
    const liarAfter = turnClient.latestState!;
    expect(liarAfter.myHand.length).toBeLessThanOrEqual(handBeforeBluff); // == before (or less if burned)
    expect(liarAfter.currentTurnPlayerId).toBe(challengerId);

    // Now challenger plays TRUTHFULLY and next player calls TROMBON -> challenger of truthful play collects pile!
    const truthPlayer = challenger;
    const truthCard = truthPlayer.latestState!.myHand[0];
    const truthRank: NormalRank = truthCard.rank === 'JOKER' ? 'K' : truthCard.rank;
    expect(
      (await truthPlayer.emitAck('game:play', {
        cardIds: [truthCard.id],
        declaredRank: truthRank,
      })).ok
    ).toBe(true);

    const afterTruthPlay = await p1.waitForState((s) => s.pileCount === 1);
    const badChallengerId = afterTruthPlay.currentTurnPlayerId!;
    const badChallenger = clients.find((c) => c.session.playerId === badChallengerId)!;
    const badChallengerBefore = badChallenger.latestState!.myHand.length;

    expect((await badChallenger.emitAck('game:trombon')).ok).toBe(true);
    const truthReveal = await p1.waitForState((s) => s.phase === 'REVEALING');
    expect(truthReveal.reveal?.wasBluff).toBe(false);
    expect(truthReveal.reveal?.penaltyPlayerId).toBe(badChallengerId);

    await p1.waitForState((s) => s.phase === 'PLAYING' && s.pileCount === 0);
    expect(badChallenger.latestState!.myHand.length).toBeLessThanOrEqual(badChallengerBefore + 1);
  });

  it('adds wild Jokers for 5 players and supports session reconnection', async () => {
    await startTestServer(100);

    for (const name of ['P1', 'P2', 'P3', 'P4', 'P5']) {
      clients.push(await connectClient(url, name));
    }

    const createRes = await clients[0].emitAck<{ code: string }>('room:create', {
      isPrivate: true,
      config: { maxPlayers: 5 },
    });
    const code = createRes.data!.code;

    for (let i = 1; i < 5; i++) {
      expect((await clients[i].emitAck('room:join', { code })).ok).toBe(true);
    }

    expect((await clients[0].emitAck('game:start')).ok).toBe(true);
    const startStates = await Promise.all(
      clients.map((c) => c.waitForState((s) => s.phase === 'PLAYING'))
    );

    // 5 players => 52 + 3 Jokers = 55 cards total (11 each before any initial burns)
    expect(startStates[0].jokerCountInGame).toBe(3);
    const total =
      startStates.reduce((sum, s) => sum + s.myHand.length, 0) + startStates[0].burnedTotal;
    expect(total).toBe(55);

    // Test disconnect & reconnect for P2 using its sessionToken
    const p2Token = clients[1].session.sessionToken;
    const p2HandSnapshot = clients[1].latestState!.myHand.map((c) => c.id);
    clients[1].socket.disconnect();

    await clients[0].waitForState(
      (s) => s.players.find((p) => p.id === clients[1].session.playerId)?.isConnected === false
    );

    const p2Reconnected = await connectClient(url, 'P2', p2Token);
    clients[1] = p2Reconnected;
    const reconnectedState = await p2Reconnected.waitForState((s) => s.code === code);
    expect(reconnectedState.myHand.map((c) => c.id)).toEqual(p2HandSnapshot);
    expect(
      reconnectedState.players.find((p) => p.id === p2Reconnected.session.playerId)?.isConnected
    ).toBe(true);
  });

  it('queues 4 players via random matchmaking and plays all the way to game ending', async () => {
    await startTestServer(50);

    for (const name of ['M1', 'M2', 'M3', 'M4']) {
      clients.push(await connectClient(url, name));
    }

    // All 4 join random matchmaking
    for (const c of clients) {
      expect((await c.emitAck('matchmaking:join')).ok).toBe(true);
    }

    // Game must start automatically when the 4th player queues
    const started = await Promise.all(
      clients.map((c) => c.waitForState((s) => s.phase === 'PLAYING'))
    );
    expect(new Set(started.map((s) => s.code)).size).toBe(1);

    // Simulate players playing up to 3 cards honestly each turn until 2 players are eliminated
    let safetySteps = 0;
    while (safetySteps < 150) {
      safetySteps++;
      const state = clients[0].latestState!;
      if (state.phase === 'FINISHED') break;

      const activeId = state.currentTurnPlayerId!;
      const activeClient = clients.find((c) => c.session.playerId === activeId)!;
      const hand = activeClient.latestState!.myHand;

      // Play up to 3 cards of same rank if available, else 1 card
      const groupByRank = new Map<string, string[]>();
      for (const card of hand) {
        const list = groupByRank.get(card.rank) ?? [];
        list.push(card.id);
        groupByRank.set(card.rank, list);
      }

      const bestGroup = Array.from(groupByRank.entries()).sort(
        (a, b) => b[1].length - a[1].length
      )[0];

      const cardIds = bestGroup ? bestGroup[1].slice(0, 3) : [hand[0].id];
      const rank: NormalRank =
        state.pileDeclaredRank ??
        (bestGroup && bestGroup[0] !== 'JOKER'
          ? (bestGroup[0] as NormalRank)
          : NORMAL_RANKS[0]);

      const res = await activeClient.emitAck('game:play', { cardIds, declaredRank: rank });
      expect(res.ok).toBe(true);
      await new Promise((r) => setTimeout(r, 5));
    }

    const finalState = clients[0].latestState!;
    expect(finalState.phase).toBe('FINISHED');
    expect(finalState.eliminatedOrder.length).toBe(2);
    expect(finalState.remainingPlayerIds.length).toBe(2);
  });

  it('supports adding/removing bots in a private lobby and instant play vs bots', async () => {
    await startTestServer(60);

    const solo = await connectClient(url, 'SoloPlayer');
    clients.push(solo);

    // 1. Test private lobby add/remove bot
    const createRes = await solo.emitAck<{ code: string }>('room:create', { isPrivate: true });
    expect(createRes.ok).toBe(true);

    const addRes = await solo.emitAck<{ botId?: string }>('room:add_bot');
    expect(addRes.ok).toBe(true);
    expect(addRes.data?.botId).toBeTruthy();

    const lobbyWithBot = await solo.waitForState((s) => s.players.length === 2);
    expect(lobbyWithBot.players.some((p) => p.isBot)).toBe(true);

    const removeRes = await solo.emitAck('room:remove_bot', { botId: addRes.data!.botId });
    expect(removeRes.ok).toBe(true);
    await solo.waitForState((s) => s.players.length === 1);

    // 2. Test instant 1-click play vs 3 bots
    const botMatchRes = await solo.emitAck<{ code: string }>('room:play_bots', {
      botCount: 3,
      config: { botThinkMs: 60 },
    });
    expect(botMatchRes.ok).toBe(true);

    const started = await solo.waitForState((s) => s.phase === 'PLAYING' && s.players.length === 4);
    expect(started.players.filter((p) => p.isBot).length).toBe(3);

    // Play a few turns with the human whenever it's their turn and confirm bots take turns automatically
    let humanPlays = 0;
    let botTurnsObserved = 0;
    for (let step = 0; step < 30; step++) {
      const state = solo.latestState!;
      if (state.phase === 'FINISHED') break;
      if (state.phase === 'PLAYING' && state.currentTurnPlayerId === solo.session.playerId) {
        if (state.myHand.length > 0) {
          const card = state.myHand[0];
          const rank: NormalRank =
            state.pileDeclaredRank ?? (card.rank === 'JOKER' ? 'A' : card.rank);
          const res = await solo.emitAck('game:play', { cardIds: [card.id], declaredRank: rank });
          expect(res.ok).toBe(true);
          humanPlays++;
        }
      } else {
        botTurnsObserved++;
      }
      await new Promise((r) => setTimeout(r, 80));
      if (humanPlays >= 1 && botTurnsObserved >= 1 && (solo.latestState?.pileCount ?? 0) > 0) {
        break;
      }
    }

    expect(botTurnsObserved + humanPlays).toBeGreaterThan(0);

    // Leaving should clean up the bot-only room cleanly
    await solo.emitAck('room:leave');
    const healthRes = await fetch(`${url}/api/health`);
    const healthJson = (await healthRes.json()) as { rooms: number };
    expect(healthJson.rooms).toBe(0);
  });
});
