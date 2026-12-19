export type Suit = 'spades' | 'hearts' | 'diamonds' | 'clubs';

export type NormalRank =
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | '10'
  | 'J'
  | 'Q'
  | 'K'
  | 'A';

export type Rank = NormalRank | 'JOKER';

export interface Card {
  id: string;
  rank: Rank;
  suit?: Suit;
}

export type RankRule = 'free' | 'match_pile';
export type ChallengeMode = 'next_player' | 'any_player';

export interface GameConfig {
  /** Maximum players allowed in room (4..8). */
  maxPlayers: number;
  /** Turn duration in milliseconds before auto-play triggers. */
  turnDurationMs: number;
  /** How long revealed cards stay visible after calling TROMBON. */
  revealDurationMs: number;
  /**
   * 'free': Players may declare any normal rank on their turn.
   * 'match_pile': When the pile is non-empty, players must declare the pile's active rank.
   */
  rankRule: RankRule;
  /**
   * 'next_player': Only the next active player may call TROMBON (classic default).
   * 'any_player': Any active player other than the one who just played may call TROMBON.
   */
  challengeMode: ChallengeMode;
  /**
   * If true, add one Joker per player even when 52 divides evenly (e.g., 4 players = 56 cards).
   * Default false (only add Jokers when needed to balance hands equally).
   */
  includeExtraJokersInEvenGames: boolean;
  /**
   * Delay in milliseconds before a bot executes its turn.
   */
  botThinkMs?: number;
}

export const DEFAULT_GAME_CONFIG: GameConfig = {
  maxPlayers: 6,
  turnDurationMs: 30000,
  revealDurationMs: 3500,
  rankRule: 'match_pile',
  challengeMode: 'next_player',
  includeExtraJokersInEvenGames: false,
  botThinkMs: 1200,
};

export type RoomPhase = 'WAITING' | 'PLAYING' | 'REVEALING' | 'FINISHED';

export interface PublicPlayer {
  id: string;
  username: string;
  avatar: string;
  seatIndex: number;
  cardCount: number;
  isHost: boolean;
  isConnected: boolean;
  isEliminated: boolean;
  isBot: boolean;
  isAdmin?: boolean;
  /** 1 = first player to empty hand (winner), 2 = second, etc. Null if still active/remaining. */
  finishRank: number | null;
  burnedSetsCount: number;
}

export interface LastPlaySummary {
  playerId: string;
  playerName: string;
  declaredRank: NormalRank;
  count: number;
}

export interface RevealPayload {
  challengerId: string;
  challengerName: string;
  accusedId: string;
  accusedName: string;
  declaredRank: NormalRank;
  actualCards: Card[];
  wasBluff: boolean;
  penaltyPlayerId: string;
  penaltyPlayerName: string;
  pileSize: number;
  revealEndsAt: number;
}

export type GameEventType =
  | 'system'
  | 'join'
  | 'leave'
  | 'start'
  | 'play'
  | 'challenge'
  | 'reveal_bluff'
  | 'reveal_truth'
  | 'burn'
  | 'eliminated'
  | 'finish'
  | 'timeout';

export interface GameEventLogItem {
  id: string;
  type: GameEventType;
  message: string;
  timestamp: number;
  playerId?: string;
}

export interface ClientRoomState {
  code: string;
  isPrivate: boolean;
  phase: RoomPhase;
  config: GameConfig;
  hostId: string;
  players: PublicPlayer[];
  /** Strictly only the requesting player's secret cards. */
  myHand: Card[];
  myId: string;
  pileCount: number;
  pileDeclaredRank: NormalRank | null;
  lastPlay: LastPlaySummary | null;
  currentTurnPlayerId: string | null;
  turnDeadline: number | null;
  reveal: RevealPayload | null;
  /** Player IDs in the order they emptied their hands (eliminated from active play). */
  eliminatedOrder: string[];
  /** The remaining players still holding cards when game finishes. */
  remainingPlayerIds: string[];
  /** Total cards permanently burned from the game (always multiples of 4). */
  burnedTotal: number;
  jokerCountInGame: number;
  eventLog: GameEventLogItem[];
  canCallTrombon: boolean;
}

export interface BurnEventPayload {
  playerId: string;
  playerName: string;
  ranks: NormalRank[];
  burnedCount: number;
}

export interface MatchmakingStatusPayload {
  inQueue: boolean;
  queueCount: number;
  requiredPlayers: number;
}

export interface SessionInitPayload {
  sessionToken: string;
  playerId: string;
  username: string;
  avatar: string;
  activeRoomCode: string | null;
}

export interface SocketResponse<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

export const AVATAR_PRESETS = [
  '🃏',
  '🎭',
  '👑',
  '🦊',
  '🐺',
  '🦁',
  '🐉',
  '🦅',
  '🎲',
  '♠️',
  '🔥',
  '🌙',
] as const;

export const MIN_PLAYERS = 4;
export const MAX_PLAYERS_LIMIT = 8;
export const MAX_CARDS_PER_PLAY = 3;
export const MIN_CARDS_PER_PLAY = 1;

export type UserRole = 'user' | 'admin';

export interface AuthUser {
  username: string;
  role: UserRole;
  avatar: string;
  wins: number;
  gamesPlayed: number;
  burnedSets: number;
  createdAt: number;
}

export interface LeaderboardEntry {
  rank: number;
  username: string;
  avatar: string;
  role: UserRole;
  wins: number;
  gamesPlayed: number;
  winRate: number;
  burnedSets: number;
}

export interface AdminUserSummary {
  username: string;
  role: UserRole;
  avatar: string;
  wins: number;
  gamesPlayed: number;
  createdAt: number;
  lastLoginAt: number;
}

export const MUSIC_PLAYLIST_ID = 'PLbkQ8xN0Fn3LfAvaXfiddcaXfn2zP3P2L';
export const MUSIC_PLAYLIST_URL =
  'https://www.youtube.com/playlist?list=PLbkQ8xN0Fn3LfAvaXfiddcaXfn2zP3P2L';
