import { describe, expect, it } from 'vitest';
import {
  Card,
  applyAutoBurns,
  buildBalancedDeck,
  calculateJokersNeeded,
  dealHands,
  findBurnableRanks,
  isPlayTruthful,
} from '@trombon/shared';

describe('Trombon shared rules', () => {
  it('calculates exact Jokers needed to balance decks for 4..8 players', () => {
    expect(calculateJokersNeeded(4)).toBe(0);
    expect(calculateJokersNeeded(4, true)).toBe(4);
    expect(calculateJokersNeeded(5)).toBe(3); // 52 + 3 = 55 (11 each)
    expect(calculateJokersNeeded(6)).toBe(2); // 52 + 2 = 54 (9 each)
    expect(calculateJokersNeeded(7)).toBe(4); // 52 + 4 = 56 (8 each)
    expect(calculateJokersNeeded(8)).toBe(4); // 52 + 4 = 56 (7 each)
  });

  it('deals equal hands for 4, 5, 6, 7, and 8 players', () => {
    for (const count of [4, 5, 6, 7, 8]) {
      const { deck, jokerCount } = buildBalancedDeck(count);
      expect(deck.length % count).toBe(0);
      expect(deck.filter((c) => c.rank === 'JOKER').length).toBe(jokerCount);

      const playerIds = Array.from({ length: count }, (_, i) => `p${i + 1}`);
      const hands = dealHands(deck, playerIds);
      const sizes = playerIds.map((id) => hands[id].length);
      expect(new Set(sizes).size).toBe(1);
    }
  });

  it('evaluates truthful plays, bluffs, and wild Jokers correctly', () => {
    const kSpades: Card = { id: 'K-spades', rank: 'K', suit: 'spades' };
    const kHearts: Card = { id: 'K-hearts', rank: 'K', suit: 'hearts' };
    const qClubs: Card = { id: 'Q-clubs', rank: 'Q', suit: 'clubs' };
    const joker1: Card = { id: 'JOKER-1', rank: 'JOKER' };
    const joker2: Card = { id: 'JOKER-2', rank: 'JOKER' };

    expect(isPlayTruthful([kSpades, kHearts], 'K')).toBe(true);
    expect(isPlayTruthful([kSpades, qClubs], 'K')).toBe(false);
    expect(isPlayTruthful([kSpades, joker1], 'K')).toBe(true);
    expect(isPlayTruthful([joker1, joker2], 'A')).toBe(true);
    expect(isPlayTruthful([joker1, qClubs], 'K')).toBe(false);
  });

  it('burns 4-of-a-kind normal ranks automatically and NEVER burns Jokers', () => {
    const hand: Card[] = [
      { id: '9-spades', rank: '9', suit: 'spades' },
      { id: '9-hearts', rank: '9', suit: 'hearts' },
      { id: '9-diamonds', rank: '9', suit: 'diamonds' },
      { id: '9-clubs', rank: '9', suit: 'clubs' },
      { id: 'A-spades', rank: 'A', suit: 'spades' },
      { id: 'A-hearts', rank: 'A', suit: 'hearts' },
      { id: 'A-diamonds', rank: 'A', suit: 'diamonds' },
      { id: 'JOKER-1', rank: 'JOKER' },
      { id: 'JOKER-2', rank: 'JOKER' },
      { id: 'JOKER-3', rank: 'JOKER' },
      { id: 'JOKER-4', rank: 'JOKER' },
    ];

    expect(findBurnableRanks(hand)).toEqual(['9']);

    const { remainingHand, burnedRanks, burnedCards } = applyAutoBurns(hand);
    expect(burnedRanks).toEqual(['9']);
    expect(burnedCards.length).toBe(4);
    expect(remainingHand.filter((c) => c.rank === '9').length).toBe(0);
    expect(remainingHand.filter((c) => c.rank === 'A').length).toBe(3);
    // All 4 Jokers MUST remain in hand
    expect(remainingHand.filter((c) => c.rank === 'JOKER').length).toBe(4);
  });

  it('burns multiple 4-of-a-kind sets in a single pass', () => {
    const hand: Card[] = [
      { id: 'K-spades', rank: 'K', suit: 'spades' },
      { id: 'K-hearts', rank: 'K', suit: 'hearts' },
      { id: 'K-diamonds', rank: 'K', suit: 'diamonds' },
      { id: 'K-clubs', rank: 'K', suit: 'clubs' },
      { id: '2-spades', rank: '2', suit: 'spades' },
      { id: '2-hearts', rank: '2', suit: 'hearts' },
      { id: '2-diamonds', rank: '2', suit: 'diamonds' },
      { id: '2-clubs', rank: '2', suit: 'clubs' },
      { id: '5-spades', rank: '5', suit: 'spades' },
    ];

    const { remainingHand, burnedRanks, burnedCards } = applyAutoBurns(hand);
    expect(burnedRanks.sort()).toEqual(['2', 'K']);
    expect(burnedCards.length).toBe(8);
    expect(remainingHand).toEqual([{ id: '5-spades', rank: '5', suit: 'spades' }]);
  });
});
