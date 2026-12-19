import crypto from 'crypto';
import {
  BurnEventPayload,
  Card,
  ClientRoomState,
  DEFAULT_GAME_CONFIG,
  GameConfig,
  GameEventLogItem,
  GameEventType,
  MAX_CARDS_PER_PLAY,
  MIN_CARDS_PER_PLAY,
  MIN_PLAYERS,
  NormalRank,
  PublicPlayer,
  RevealPayload,
  RoomPhase,
  applyAutoBurns,
  buildBalancedDeck,
  dealHands,
  formatRankLabel,
  isNormalRank,
  isPlayTruthful,
  sortHand,
} from '@trombon/shared';
import { BOT_ROSTER, decideBotAction } from './BotAI';

export interface PlayerSlot {
  id: string;
  sessionToken: string;
  socketId: string | null;
  username: string;
  avatar: string;
  seatIndex: number;
  hand: Card[];
  isHost: boolean;
  isConnected: boolean;
  isEliminated: boolean;
  isBot?: boolean;
  isAdmin?: boolean;
  finishRank: number | null;
  burnedSetsCount: number;
}

interface InternalLastPlay {
  playerId: string;
  playerName: string;
  actualCards: Card[];
  declaredRank: NormalRank;
  count: number;
}

export interface GameEngineCallbacks {
  onStateChange: () => void;
  onBurn: (payload: BurnEventPayload) => void;
  onGameFinished?: (
    results: { username: string; isWinner: boolean; burnedSets: number; isBot: boolean }[]
  ) => void;
}

const MAX_EVENT_LOG = 60;

export class GameEngine {
  public readonly code: string;
  public readonly isPrivate: boolean;
  public config: GameConfig;
  public phase: RoomPhase = 'WAITING';
  public players: PlayerSlot[] = [];
  public hostId: string;

  public pile: Card[] = [];
  public pileDeclaredRank: NormalRank | null = null;
  public lastPlay: InternalLastPlay | null = null;
  public currentTurnIndex = 0;
  public turnDeadline: number | null = null;
  public reveal: RevealPayload | null = null;
  public eliminatedOrder: string[] = [];
  public remainingPlayerIds: string[] = [];
  public burnedTotal = 0;
  public jokerCountInGame = 0;
  public eventLog: GameEventLogItem[] = [];

  private turnTimer: ReturnType<typeof setTimeout> | null = null;
  private revealTimer: ReturnType<typeof setTimeout> | null = null;
  private botTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly callbacks: GameEngineCallbacks;

  constructor(
    code: string,
    isPrivate: boolean,
    host: Omit<PlayerSlot, 'seatIndex' | 'hand' | 'isHost' | 'isEliminated' | 'finishRank' | 'burnedSetsCount'>,
    config: Partial<GameConfig> | undefined,
    callbacks: GameEngineCallbacks
  ) {
    this.code = code;
    this.isPrivate = isPrivate;
    this.config = { ...DEFAULT_GAME_CONFIG, ...config };
    this.hostId = host.id;
    this.callbacks = callbacks;

    this.players.push({
      ...host,
      seatIndex: 0,
      hand: [],
      isHost: true,
      isEliminated: false,
      isBot: false,
      isAdmin: host.isAdmin ?? false,
      finishRank: null,
      burnedSetsCount: 0,
    });

    this.addEvent('join', `${host.username} created the room.`, host.id);
  }

  public addPlayer(
    player: Omit<PlayerSlot, 'seatIndex' | 'hand' | 'isHost' | 'isEliminated' | 'finishRank' | 'burnedSetsCount'>
  ): { ok: boolean; error?: string } {
    const existing = this.players.find((p) => p.id === player.id);
    if (existing) {
      existing.socketId = player.socketId;
      existing.isConnected = true;
      existing.username = player.username;
      existing.avatar = player.avatar;
      return { ok: true };
    }

    if (this.phase !== 'WAITING') {
      return { ok: false, error: 'Game has already started in this room.' };
    }
    if (this.players.length >= this.config.maxPlayers) {
      return { ok: false, error: 'This room is full.' };
    }

    this.players.push({
      ...player,
      seatIndex: this.players.length,
      hand: [],
      isHost: false,
      isEliminated: false,
      isBot: player.isBot ?? false,
      isAdmin: player.isAdmin ?? false,
      finishRank: null,
      burnedSetsCount: 0,
    });

    this.addEvent('join', `${player.username} joined the table.`, player.id);
    return { ok: true };
  }

  public removePlayer(playerId: string): boolean {
    const idx = this.players.findIndex((p) => p.id === playerId);
    if (idx === -1) return false;

    const [removed] = this.players.splice(idx, 1);
    this.players.forEach((p, i) => {
      p.seatIndex = i;
    });

    this.addEvent('leave', `${removed.username} left the room.`, removed.id);

    // Reassign host if needed (prefer connected human, then any human)
    if (removed.isHost && this.players.length > 0) {
      const nextHost =
        this.players.find((p) => !p.isBot && p.isConnected) ??
        this.players.find((p) => !p.isBot) ??
        this.players[0];
      nextHost.isHost = true;
      this.hostId = nextHost.id;
      this.addEvent('system', `${nextHost.username} is now the host.`, nextHost.id);
    }

    // If game is in progress and we dropped below 3 players, finish gracefully
    if (this.phase === 'PLAYING' || this.phase === 'REVEALING') {
      if (this.players.length < 3) {
        this.clearTimers();
        this.phase = 'FINISHED';
        this.remainingPlayerIds = this.players.filter((p) => !p.isEliminated).map((p) => p.id);
        this.addEvent('finish', 'Not enough players remaining. Match ended.');
      } else {
        if (this.currentTurnIndex >= this.players.length) {
          this.currentTurnIndex = 0;
        }
        if (this.players[this.currentTurnIndex]?.isEliminated) {
          this.advanceTurnFrom(this.currentTurnIndex);
        }
        if (this.lastPlay?.playerId === removed.id) {
          this.lastPlay = null;
        }
        this.checkGameEnd();
      }
    }

    return true;
  }

  public getPlayer(playerId: string): PlayerSlot | undefined {
    return this.players.find((p) => p.id === playerId);
  }

  public hasHumanPlayers(): boolean {
    return this.players.some((p) => !p.isBot);
  }

  public addBot(requestorId?: string): { ok: boolean; error?: string; botId?: string } {
    if (requestorId && requestorId !== this.hostId) {
      return { ok: false, error: 'Only the host can add bots.' };
    }
    if (this.phase !== 'WAITING') {
      return { ok: false, error: 'Cannot add bots after the game has started.' };
    }
    if (this.players.length >= this.config.maxPlayers) {
      return { ok: false, error: 'This room is full.' };
    }

    const usedNames = new Set(this.players.map((p) => p.username));
    const profile =
      BOT_ROSTER.find((b) => !usedNames.has(b.username)) ?? {
        username: `Bot ${this.players.length + 1}`,
        avatar: '🤖',
      };

    const botId = `bot-${crypto.randomUUID()}`;
    this.players.push({
      id: botId,
      sessionToken: `bot-token-${botId}`,
      socketId: null,
      username: profile.username,
      avatar: profile.avatar,
      seatIndex: this.players.length,
      hand: [],
      isHost: false,
      isConnected: true,
      isEliminated: false,
      isBot: true,
      finishRank: null,
      burnedSetsCount: 0,
    });

    this.addEvent('join', `${profile.username} (BOT) joined the table.`, botId);
    return { ok: true, botId };
  }

  public removeBot(botId: string, requestorId?: string): { ok: boolean; error?: string } {
    if (requestorId && requestorId !== this.hostId) {
      return { ok: false, error: 'Only the host can remove bots.' };
    }
    if (this.phase !== 'WAITING') {
      return { ok: false, error: 'Cannot remove bots after the game has started.' };
    }
    const target = this.players.find((p) => p.id === botId && p.isBot);
    if (!target) {
      return { ok: false, error: 'Bot not found.' };
    }
    this.removePlayer(botId);
    return { ok: true };
  }

  public startGame(requestorId?: string): { ok: boolean; error?: string } {
    if (requestorId && requestorId !== this.hostId) {
      return { ok: false, error: 'Only the host can start the game.' };
    }
    if (this.phase !== 'WAITING' && this.phase !== 'FINISHED') {
      return { ok: false, error: 'Game is already in progress.' };
    }
    if (this.players.length < MIN_PLAYERS) {
      return {
        ok: false,
        error: `Need at least ${MIN_PLAYERS} players to start (${this.players.length}/${MIN_PLAYERS}).`,
      };
    }

    this.clearTimers();

    // Reset game state
    this.pile = [];
    this.pileDeclaredRank = null;
    this.lastPlay = null;
    this.reveal = null;
    this.eliminatedOrder = [];
    this.remainingPlayerIds = [];
    this.burnedTotal = 0;
    this.eventLog = [];

    for (const p of this.players) {
      p.hand = [];
      p.isEliminated = false;
      p.finishRank = null;
      p.burnedSetsCount = 0;
    }

    const { deck, jokerCount } = buildBalancedDeck(
      this.players.length,
      this.config.includeExtraJokersInEvenGames
    );
    this.jokerCountInGame = jokerCount;

    const dealt = dealHands(
      deck,
      this.players.map((p) => p.id)
    );

    const jokerMsg =
      jokerCount > 0 ? ` (${jokerCount} wild Joker${jokerCount === 1 ? '' : 's'} added for equal hands)` : '';
    this.addEvent(
      'start',
      `Game started with ${this.players.length} players! ${deck.length / this.players.length} cards each${jokerMsg}.`
    );

    for (const p of this.players) {
      p.hand = sortHand(dealt[p.id] ?? []);
      this.checkAndApplyBurns(p);
    }

    this.checkEliminationsAndGameEnd();
    if (this.phase === 'FINISHED') {
      this.callbacks.onStateChange();
      return { ok: true };
    }

    this.phase = 'PLAYING';
    this.currentTurnIndex = this.findNextActiveIndex(-1);
    this.startTurnTimer();
    this.scheduleBotTurnIfNeeded();
    this.callbacks.onStateChange();
    return { ok: true };
  }

  public playCards(
    playerId: string,
    cardIds: string[],
    declaredRank: string
  ): { ok: boolean; error?: string } {
    if (this.phase !== 'PLAYING') {
      return { ok: false, error: 'Cannot play cards right now.' };
    }

    const currentPlayer = this.players[this.currentTurnIndex];
    if (!currentPlayer || currentPlayer.id !== playerId) {
      return { ok: false, error: 'It is not your turn.' };
    }

    if (currentPlayer.isEliminated) {
      return { ok: false, error: 'You have already been eliminated from this round.' };
    }

    if (
      !Array.isArray(cardIds) ||
      cardIds.length < MIN_CARDS_PER_PLAY ||
      cardIds.length > MAX_CARDS_PER_PLAY
    ) {
      return { ok: false, error: 'You must select 1, 2, or 3 cards.' };
    }

    const uniqueIds = new Set(cardIds);
    if (uniqueIds.size !== cardIds.length) {
      return { ok: false, error: 'Duplicate cards are not allowed.' };
    }

    if (!isNormalRank(declaredRank)) {
      return { ok: false, error: 'Invalid declared card rank.' };
    }

    if (
      this.config.rankRule === 'match_pile' &&
      this.pileDeclaredRank !== null &&
      declaredRank !== this.pileDeclaredRank
    ) {
      return {
        ok: false,
        error: `You must declare ${formatRankLabel(this.pileDeclaredRank, 1)} to match the current pile.`,
      };
    }

    // Verify all selected cards belong to the player's hand
    const selectedCards: Card[] = [];
    for (const id of cardIds) {
      const card = currentPlayer.hand.find((c) => c.id === id);
      if (!card) {
        return { ok: false, error: 'One or more selected cards are not in your hand.' };
      }
      selectedCards.push(card);
    }

    this.clearTurnTimer();

    // Since the current player chose to play instead of calling TROMBON,
    // the previous play is accepted! If that previous player had 0 cards left, eliminate them now.
    if (this.lastPlay) {
      const prevPlayer = this.getPlayer(this.lastPlay.playerId);
      if (prevPlayer && !prevPlayer.isEliminated && prevPlayer.hand.length === 0) {
        this.eliminatePlayer(prevPlayer);
        if (this.checkGameEnd()) {
          this.callbacks.onStateChange();
          return { ok: true };
        }
      }
    }

    // Remove played cards from player's hand and place face down on central pile
    currentPlayer.hand = sortHand(currentPlayer.hand.filter((c) => !uniqueIds.has(c.id)));
    this.pile.push(...selectedCards);
    this.pileDeclaredRank = declaredRank;
    this.lastPlay = {
      playerId: currentPlayer.id,
      playerName: currentPlayer.username,
      actualCards: selectedCards,
      declaredRank,
      count: selectedCards.length,
    };

    const countWord =
      selectedCards.length === 1 ? 'One' : selectedCards.length === 2 ? 'Two' : 'Three';
    this.addEvent(
      'play',
      `${currentPlayer.username} played ${countWord} ${formatRankLabel(declaredRank, selectedCards.length)}.`,
      currentPlayer.id
    );

    // Move turn to next active player (player who played 0 cards stays pending until next player acts/challenges)
    this.advanceTurnFrom(this.currentTurnIndex);
    this.startTurnTimer();
    this.scheduleBotTurnIfNeeded();
    this.callbacks.onStateChange();
    return { ok: true };
  }

  public callTrombon(challengerId: string): { ok: boolean; error?: string } {
    if (this.phase !== 'PLAYING') {
      return { ok: false, error: 'Cannot call TROMBON right now.' };
    }
    if (!this.lastPlay) {
      return { ok: false, error: 'There is no play to challenge yet.' };
    }
    if (challengerId === this.lastPlay.playerId) {
      return { ok: false, error: 'You cannot challenge your own play.' };
    }

    const challenger = this.getPlayer(challengerId);
    if (!challenger || challenger.isEliminated) {
      return { ok: false, error: 'You are not an active player.' };
    }

    if (this.config.challengeMode === 'next_player') {
      const currentPlayer = this.players[this.currentTurnIndex];
      if (!currentPlayer || currentPlayer.id !== challengerId) {
        return { ok: false, error: 'Only the next player can call TROMBON.' };
      }
    }

    this.clearTurnTimer();
    this.phase = 'REVEALING';

    const accused = this.getPlayer(this.lastPlay.playerId);
    const truthful = isPlayTruthful(this.lastPlay.actualCards, this.lastPlay.declaredRank);
    const penaltyPlayer = truthful ? challenger : accused ?? challenger;

    this.reveal = {
      challengerId: challenger.id,
      challengerName: challenger.username,
      accusedId: this.lastPlay.playerId,
      accusedName: this.lastPlay.playerName,
      declaredRank: this.lastPlay.declaredRank,
      actualCards: [...this.lastPlay.actualCards],
      wasBluff: !truthful,
      penaltyPlayerId: penaltyPlayer.id,
      penaltyPlayerName: penaltyPlayer.username,
      pileSize: this.pile.length,
      revealEndsAt: Date.now() + this.config.revealDurationMs,
    };

    this.addEvent(
      'challenge',
      `${challenger.username} called TROMBON on ${this.lastPlay.playerName}!`,
      challenger.id
    );

    if (truthful) {
      this.addEvent(
        'reveal_truth',
        `${this.lastPlay.playerName} was telling the truth! ${challenger.username} takes ${this.pile.length} card${this.pile.length === 1 ? '' : 's'}.`,
        challenger.id
      );
    } else {
      this.addEvent(
        'reveal_bluff',
        `BLUFF CAUGHT! ${this.lastPlay.playerName} lied and takes ${this.pile.length} card${this.pile.length === 1 ? '' : 's'}.`,
        this.lastPlay.playerId
      );
    }

    this.callbacks.onStateChange();

    this.revealTimer = setTimeout(() => {
      this.resolveChallenge();
    }, this.config.revealDurationMs);

    return { ok: true };
  }

  public resolveChallenge(): void {
    if (this.phase !== 'REVEALING' || !this.reveal) return;
    this.clearRevealTimer();

    const { penaltyPlayerId, challengerId, wasBluff } = this.reveal;
    const penaltyPlayer = this.getPlayer(penaltyPlayerId);
    const challengerIndex = this.players.findIndex((p) => p.id === challengerId);

    // Move entire central pile to the penalty player's hand
    if (penaltyPlayer) {
      penaltyPlayer.hand = sortHand([...penaltyPlayer.hand, ...this.pile]);
    }

    this.pile = [];
    this.pileDeclaredRank = null;
    this.lastPlay = null;
    this.reveal = null;

    // Check automatic 4-of-a-kind burn for penalty player
    if (penaltyPlayer) {
      this.checkAndApplyBurns(penaltyPlayer);
    }

    // Check if any player now has 0 cards (e.g. accused played last cards truthfully, or penalty burned to 0)
    if (this.checkEliminationsAndGameEnd()) {
      this.callbacks.onStateChange();
      return;
    }

    this.phase = 'PLAYING';

    // Determine next turn:
    // - If accused lied: challenger leads the next round (if still active)
    // - If accused told the truth: next active player after challenger leads
    if (wasBluff && challengerIndex !== -1 && !this.players[challengerIndex]?.isEliminated) {
      this.currentTurnIndex = challengerIndex;
    } else {
      this.advanceTurnFrom(challengerIndex !== -1 ? challengerIndex : this.currentTurnIndex);
    }

    this.startTurnTimer();
    this.scheduleBotTurnIfNeeded();
    this.callbacks.onStateChange();
  }

  public getClientState(forPlayerId: string): ClientRoomState {
    const requestingPlayer = this.getPlayer(forPlayerId);
    const currentTurnPlayer =
      this.phase === 'PLAYING' ? this.players[this.currentTurnIndex] ?? null : null;

    const players: PublicPlayer[] = this.players.map((p) => ({
      id: p.id,
      username: p.username,
      avatar: p.avatar,
      seatIndex: p.seatIndex,
      cardCount: p.hand.length,
      isHost: p.isHost,
      isConnected: p.isConnected,
      isEliminated: p.isEliminated,
      isBot: Boolean(p.isBot),
      isAdmin: Boolean(p.isAdmin),
      finishRank: p.finishRank,
      burnedSetsCount: p.burnedSetsCount,
    }));

    const canCallTrombon = (() => {
      if (this.phase !== 'PLAYING' || !this.lastPlay || !requestingPlayer) return false;
      if (requestingPlayer.isEliminated) return false;
      if (requestingPlayer.id === this.lastPlay.playerId) return false;
      if (this.config.challengeMode === 'next_player') {
        return currentTurnPlayer?.id === forPlayerId;
      }
      return true;
    })();

    return {
      code: this.code,
      isPrivate: this.isPrivate,
      phase: this.phase,
      config: { ...this.config },
      hostId: this.hostId,
      players,
      myHand: requestingPlayer ? [...requestingPlayer.hand] : [],
      myId: forPlayerId,
      pileCount: this.pile.length,
      pileDeclaredRank: this.pileDeclaredRank,
      lastPlay: this.lastPlay
        ? {
            playerId: this.lastPlay.playerId,
            playerName: this.lastPlay.playerName,
            declaredRank: this.lastPlay.declaredRank,
            count: this.lastPlay.count,
          }
        : null,
      currentTurnPlayerId: currentTurnPlayer?.id ?? null,
      turnDeadline: this.phase === 'PLAYING' ? this.turnDeadline : null,
      reveal: this.reveal ? { ...this.reveal, actualCards: [...this.reveal.actualCards] } : null,
      eliminatedOrder: [...this.eliminatedOrder],
      remainingPlayerIds: [...this.remainingPlayerIds],
      burnedTotal: this.burnedTotal,
      jokerCountInGame: this.jokerCountInGame,
      eventLog: [...this.eventLog],
      canCallTrombon,
    };
  }

  public destroy(): void {
    this.clearTimers();
  }

  private checkAndApplyBurns(player: PlayerSlot): void {
    const { remainingHand, burnedRanks, burnedCards } = applyAutoBurns(player.hand);
    if (burnedRanks.length === 0) return;

    player.hand = remainingHand;
    player.burnedSetsCount += burnedRanks.length;
    this.burnedTotal += burnedCards.length;

    const rankText = burnedRanks.map((r) => `four ${formatRankLabel(r, 4)}`).join(' & ');
    this.addEvent('burn', `🔥 ${player.username} burned ${rankText}!`, player.id);

    this.callbacks.onBurn({
      playerId: player.id,
      playerName: player.username,
      ranks: burnedRanks,
      burnedCount: burnedCards.length,
    });
  }

  private eliminatePlayer(player: PlayerSlot): void {
    if (player.isEliminated) return;
    player.isEliminated = true;
    this.eliminatedOrder.push(player.id);
    player.finishRank = this.eliminatedOrder.length;
    this.addEvent(
      'eliminated',
      `🎉 ${player.username} got rid of all cards (#${player.finishRank} out)!`,
      player.id
    );
  }

  private checkEliminationsAndGameEnd(): boolean {
    for (const p of this.players) {
      if (!p.isEliminated && p.hand.length === 0) {
        this.eliminatePlayer(p);
      }
    }
    return this.checkGameEnd();
  }

  private checkGameEnd(): boolean {
    const active = this.players.filter((p) => !p.isEliminated);
    if (active.length <= 2) {
      this.clearTimers();
      this.phase = 'FINISHED';
      this.turnDeadline = null;
      this.remainingPlayerIds = active.map((p) => p.id);

      const winnerId = this.eliminatedOrder[0];
      const winner = winnerId ? this.getPlayer(winnerId) : undefined;
      if (winner) {
        this.addEvent(
          'finish',
          `🏆 Game Over! ${winner.username} wins Trombon! ${active.map((p) => p.username).join(' & ')} remain with cards.`,
          winner.id
        );
      } else {
        this.addEvent('finish', '🏆 Game Over!');
      }

      if (this.callbacks.onGameFinished) {
        const results = this.players.map((p) => ({
          username: p.username,
          isWinner: Boolean(winnerId && p.id === winnerId),
          burnedSets: p.burnedSetsCount,
          isBot: Boolean(p.isBot),
        }));
        this.callbacks.onGameFinished(results);
      }
      return true;
    }
    return false;
  }

  private findNextActiveIndex(fromIndex: number): number {
    const len = this.players.length;
    for (let offset = 1; offset <= len; offset++) {
      const idx = (fromIndex + offset + len) % len;
      if (!this.players[idx].isEliminated) {
        return idx;
      }
    }
    return 0;
  }

  private advanceTurnFrom(fromIndex: number): void {
    this.currentTurnIndex = this.findNextActiveIndex(fromIndex);
  }

  private startTurnTimer(): void {
    this.clearTurnTimer();
    if (this.phase !== 'PLAYING') return;

    this.turnDeadline = Date.now() + this.config.turnDurationMs;
    this.turnTimer = setTimeout(() => {
      this.handleTurnTimeout();
    }, this.config.turnDurationMs);
  }

  private handleTurnTimeout(): void {
    if (this.phase !== 'PLAYING') return;
    const current = this.players[this.currentTurnIndex];
    if (!current || current.isEliminated) return;

    // If current player somehow has 0 cards, accept previous play and finish/advance
    if (current.hand.length === 0) {
      if (this.lastPlay) {
        const prev = this.getPlayer(this.lastPlay.playerId);
        if (prev && !prev.isEliminated && prev.hand.length === 0) {
          this.eliminatePlayer(prev);
        }
      }
      if (!this.checkEliminationsAndGameEnd()) {
        this.advanceTurnFrom(this.currentTurnIndex);
        this.startTurnTimer();
      }
      this.callbacks.onStateChange();
      return;
    }

    const card = current.hand[0];
    const declaredRank: NormalRank =
      this.config.rankRule === 'match_pile' && this.pileDeclaredRank
        ? this.pileDeclaredRank
        : card.rank === 'JOKER'
          ? 'A'
          : card.rank;

    this.addEvent('timeout', `⏰ ${current.username} ran out of time — auto-played 1 card.`, current.id);
    this.playCards(current.id, [card.id], declaredRank);
  }

  private clearTurnTimer(): void {
    if (this.turnTimer) {
      clearTimeout(this.turnTimer);
      this.turnTimer = null;
    }
    this.turnDeadline = null;
  }

  private clearRevealTimer(): void {
    if (this.revealTimer) {
      clearTimeout(this.revealTimer);
      this.revealTimer = null;
    }
  }

  private clearBotTimer(): void {
    if (this.botTimer) {
      clearTimeout(this.botTimer);
      this.botTimer = null;
    }
  }

  private clearTimers(): void {
    this.clearTurnTimer();
    this.clearRevealTimer();
    this.clearBotTimer();
  }

  private scheduleBotTurnIfNeeded(): void {
    this.clearBotTimer();
    if (this.phase !== 'PLAYING') return;

    const current = this.players[this.currentTurnIndex];
    if (!current || !current.isBot || current.isEliminated) return;

    const baseDelay = this.config.botThinkMs ?? 1200;
    const jitter = 0.75 + Math.random() * 0.5;
    const delay = Math.max(20, Math.round(baseDelay * jitter));

    this.botTimer = setTimeout(() => {
      this.botTimer = null;
      if (this.phase !== 'PLAYING') return;
      const bot = this.players[this.currentTurnIndex];
      if (!bot || !bot.isBot || bot.isEliminated) return;

      // If bot has 0 cards, accept previous play and advance/finish
      if (bot.hand.length === 0) {
        this.handleTurnTimeout();
        return;
      }

      const lastPlayPlayer = this.lastPlay ? this.getPlayer(this.lastPlay.playerId) : undefined;
      const canCallTrombon =
        Boolean(this.lastPlay) && this.lastPlay!.playerId !== bot.id;

      const decision = decideBotAction({
        hand: bot.hand,
        lastPlay: this.lastPlay
          ? {
              playerId: this.lastPlay.playerId,
              declaredRank: this.lastPlay.declaredRank,
              count: this.lastPlay.count,
            }
          : null,
        lastPlayPlayerCardCount: lastPlayPlayer?.hand.length ?? 1,
        pileCount: this.pile.length,
        pileDeclaredRank: this.pileDeclaredRank,
        rankRule: this.config.rankRule,
        jokerCountInGame: this.jokerCountInGame,
        canCallTrombon,
      });

      if (decision.action === 'trombon') {
        this.callTrombon(bot.id);
      } else {
        this.playCards(bot.id, decision.cardIds, decision.declaredRank);
      }
    }, delay);
  }

  private addEvent(type: GameEventType, message: string, playerId?: string): void {
    this.eventLog.push({
      id: crypto.randomUUID(),
      type,
      message,
      timestamp: Date.now(),
      playerId,
    });
    if (this.eventLog.length > MAX_EVENT_LOG) {
      this.eventLog.shift();
    }
  }
}
