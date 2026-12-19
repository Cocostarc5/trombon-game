import { Card, NormalRank, Suit } from './types';

export const SUITS: readonly Suit[] = ['spades', 'hearts', 'diamonds', 'clubs'] as const;

export const NORMAL_RANKS: readonly NormalRank[] = [
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '10',
  'J',
  'Q',
  'K',
  'A',
] as const;

const RANK_ORDER_MAP: Record<string, number> = Object.fromEntries([
  ...NORMAL_RANKS.map((r, i) => [r, i]),
  ['JOKER', NORMAL_RANKS.length],
]);

export function isNormalRank(rank: string): rank is NormalRank {
  return (NORMAL_RANKS as readonly string[]).includes(rank);
}

/**
 * Cryptographically fair enough Fisher-Yates shuffle.
 */
export function shuffleCards<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Calculates how many Jokers are needed so the 52-card deck divides evenly among players.
 * Example:
 *  - 4 players: 52 % 4 === 0 -> 0 Jokers (13 cards each)
 *  - 5 players: 52 % 5 === 2 -> 3 Jokers (55 cards -> 11 each)
 *  - 6 players: 52 % 6 === 4 -> 2 Jokers (54 cards -> 9 each)
 *  - 7 players: 52 % 7 === 3 -> 4 Jokers (56 cards -> 8 each)
 *  - 8 players: 52 % 8 === 4 -> 4 Jokers (56 cards -> 7 each)
 */
export function calculateJokersNeeded(
  playerCount: number,
  includeExtraJokersInEvenGames = false
): number {
  if (playerCount <= 0) {
    throw new Error('playerCount must be positive');
  }
  const remainder = 52 % playerCount;
  if (remainder === 0) {
    return includeExtraJokersInEvenGames ? playerCount : 0;
  }
  return playerCount - remainder;
}

/**
 * Builds a balanced, shuffled deck of 52 standard cards + required Jokers.
 */
export function buildBalancedDeck(
  playerCount: number,
  includeExtraJokersInEvenGames = false
): { deck: Card[]; jokerCount: number } {
  const deck: Card[] = [];

  for (const suit of SUITS) {
    for (const rank of NORMAL_RANKS) {
      deck.push({
        id: `${rank}-${suit}`,
        rank,
        suit,
      });
    }
  }

  const jokerCount = calculateJokersNeeded(playerCount, includeExtraJokersInEvenGames);
  for (let i = 1; i <= jokerCount; i++) {
    deck.push({
      id: `JOKER-${i}`,
      rank: 'JOKER',
    });
  }

  return { deck: shuffleCards(deck), jokerCount };
}

/**
 * Deals cards evenly round-robin to all playerIds.
 */
export function dealHands(deck: readonly Card[], playerIds: readonly string[]): Record<string, Card[]> {
  const hands: Record<string, Card[]> = {};
  for (const id of playerIds) {
    hands[id] = [];
  }
  deck.forEach((card, index) => {
    const targetId = playerIds[index % playerIds.length];
    hands[targetId].push(card);
  });
  return hands;
}

/**
 * Sorts a player's hand by rank ascending (2..A), with Jokers grouped at the end.
 */
export function sortHand(hand: readonly Card[]): Card[] {
  return [...hand].sort((a, b) => {
    const rankDiff = (RANK_ORDER_MAP[a.rank] ?? 99) - (RANK_ORDER_MAP[b.rank] ?? 99);
    if (rankDiff !== 0) return rankDiff;
    return (a.suit ?? '').localeCompare(b.suit ?? '');
  });
}

/**
 * Returns all normal ranks that appear 4 times in the hand.
 * Jokers are explicitly excluded and can NEVER be burned.
 */
export function findBurnableRanks(hand: readonly Card[]): NormalRank[] {
  const counts = new Map<NormalRank, number>();
  for (const card of hand) {
    if (card.rank === 'JOKER') continue;
    counts.set(card.rank, (counts.get(card.rank) ?? 0) + 1);
  }
  const burnable: NormalRank[] = [];
  for (const [rank, count] of counts.entries()) {
    if (count >= 4) {
      burnable.push(rank);
    }
  }
  return burnable;
}

/**
 * Removes any 4-of-a-kind normal ranks from a hand.
 * Jokers are never burned.
 */
export function applyAutoBurns(hand: readonly Card[]): {
  remainingHand: Card[];
  burnedRanks: NormalRank[];
  burnedCards: Card[];
} {
  const burnedRanks = findBurnableRanks(hand);
  if (burnedRanks.length === 0) {
    return {
      remainingHand: sortHand(hand),
      burnedRanks: [],
      burnedCards: [],
    };
  }

  const burnSet = new Set<NormalRank>(burnedRanks);
  const remainingHand: Card[] = [];
  const burnedCards: Card[] = [];

  for (const card of hand) {
    if (card.rank !== 'JOKER' && burnSet.has(card.rank)) {
      burnedCards.push(card);
    } else {
      remainingHand.push(card);
    }
  }

  return {
    remainingHand: sortHand(remainingHand),
    burnedRanks,
    burnedCards,
  };
}

/**
 * Evaluates whether a play matches its declared rank.
 * Jokers are wild cards and always count as matching the declared rank.
 */
export function isPlayTruthful(actualCards: readonly Card[], declaredRank: NormalRank): boolean {
  if (actualCards.length === 0) return false;
  return actualCards.every((card) => card.rank === 'JOKER' || card.rank === declaredRank);
}

/**
 * Format rank for human-readable event logs.
 */
export function formatRankLabel(rank: NormalRank, count: number): string {
  const names: Record<NormalRank, [string, string]> = {
    '2': ['2', '2s'],
    '3': ['3', '3s'],
    '4': ['4', '4s'],
    '5': ['5', '5s'],
    '6': ['6', '6s'],
    '7': ['7', '7s'],
    '8': ['8', '8s'],
    '9': ['9', '9s'],
    '10': ['10', '10s'],
    J: ['Jack', 'Jacks'],
    Q: ['Queen', 'Queens'],
    K: ['King', 'Kings'],
    A: ['Ace', 'Aces'],
  };
  return count === 1 ? names[rank][0] : names[rank][1];
}
