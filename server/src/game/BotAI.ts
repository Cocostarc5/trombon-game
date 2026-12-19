import { Card, NORMAL_RANKS, NormalRank, RankRule } from '@trombon/shared';

export interface BotProfile {
  username: string;
  avatar: string;
}

export const BOT_ROSTER: readonly BotProfile[] = [
  { username: 'Bot Bluff', avatar: '🎭' },
  { username: 'Lady Joker', avatar: '🃏' },
  { username: 'Baron Risk', avatar: '👑' },
  { username: 'Fox Trickster', avatar: '🦊' },
  { username: 'Wolf Ace', avatar: '🐺' },
  { username: 'Lion King', avatar: '🦁' },
  { username: 'Dragon Spade', avatar: '🐉' },
  { username: 'Eagle Eye', avatar: '🦅' },
] as const;

export interface BotDecisionInput {
  hand: readonly Card[];
  lastPlay: {
    playerId: string;
    declaredRank: NormalRank;
    count: number;
  } | null;
  lastPlayPlayerCardCount: number;
  pileCount: number;
  pileDeclaredRank: NormalRank | null;
  rankRule: RankRule;
  jokerCountInGame: number;
  canCallTrombon: boolean;
}

export type BotDecision =
  | { action: 'trombon' }
  | { action: 'play'; cardIds: string[]; declaredRank: NormalRank };

function pickRandom<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

/**
 * Fair, server-side bot decision engine.
 * Only inspects the bot's own hand and public table state (never opponents' hands or face-down pile).
 */
export function decideBotAction(input: BotDecisionInput): BotDecision {
  const {
    hand,
    lastPlay,
    lastPlayPlayerCardCount,
    pileCount,
    pileDeclaredRank,
    rankRule,
    jokerCountInGame,
    canCallTrombon,
  } = input;

  // 1. Decide whether to challenge the previous play
  if (canCallTrombon && lastPlay) {
    const myMatchingCount = hand.filter((c) => c.rank === lastPlay.declaredRank).length;

    // Mathematically impossible to be truthful if bot holds too many of that rank
    if (myMatchingCount + lastPlay.count > 4 + jokerCountInGame) {
      if (Math.random() < 0.95) {
        return { action: 'trombon' };
      }
    }

    // Strongly challenge if opponent just emptied their hand to prevent an easy win
    if (lastPlayPlayerCardCount === 0 && Math.random() < 0.75) {
      return { action: 'trombon' };
    }

    // Suspicion scales with number of cards claimed (kept moderate so pots build naturally)
    let challengeChance =
      lastPlay.count === 3 ? 0.22 : lastPlay.count === 2 ? 0.11 : 0.06;

    // Be slightly more cautious when the pile is huge
    if (pileCount >= 10) {
      challengeChance *= 0.7;
    }

    if (Math.random() < challengeChance) {
      return { action: 'trombon' };
    }
  }

  // 2. Otherwise choose 1-3 cards to play
  const maxPlay = Math.min(3, hand.length);
  if (maxPlay <= 0) {
    // Defensive fallback (should never happen because engine skips empty-hand turns)
    return { action: 'trombon' };
  }

  // Whenever the pot already has an active rank, EVERY player MUST play as that locked rank (or bluff)
  if (pileDeclaredRank !== null) {
    const exactMatches = hand.filter((c) => c.rank === pileDeclaredRank);
    const jokers = hand.filter((c) => c.rank === 'JOKER');
    const truthfulPool = [...exactMatches, ...jokers];

    if (truthfulPool.length > 0 && Math.random() < 0.95) {
      const chosen = truthfulPool.slice(0, Math.min(maxPlay, truthfulPool.length));
      return {
        action: 'play',
        cardIds: chosen.map((c) => c.id),
        declaredRank: pileDeclaredRank,
      };
    }

    // No matching cards (or chooses to bluff): bluff 1-2 cards declaring the required pile rank
    const bluffCount = Math.min(maxPlay, Math.random() < 0.7 ? 1 : 2);
    const shuffled = [...hand].sort(() => Math.random() - 0.5);
    const bluffCards = shuffled.slice(0, bluffCount);
    return {
      action: 'play',
      cardIds: bluffCards.map((c) => c.id),
      declaredRank: pileDeclaredRank,
    };
  }

  // Free declaration mode (or empty pile)
  const shouldPlayTruthfully = Math.random() < 0.72;

  if (shouldPlayTruthfully) {
    const groups = new Map<NormalRank, Card[]>();
    const jokers: Card[] = [];

    for (const card of hand) {
      if (card.rank === 'JOKER') {
        jokers.push(card);
        continue;
      }
      const list = groups.get(card.rank) ?? [];
      list.push(card);
      groups.set(card.rank, list);
    }

    const sortedGroups = Array.from(groups.entries()).sort((a, b) => b[1].length - a[1].length);
    if (sortedGroups.length > 0) {
      const [rank, cards] = sortedGroups[0];
      const count = Math.min(maxPlay, cards.length);
      return {
        action: 'play',
        cardIds: cards.slice(0, count).map((c) => c.id),
        declaredRank: rank,
      };
    }

    // Only Jokers left
    return {
      action: 'play',
      cardIds: [jokers[0].id],
      declaredRank: 'A',
    };
  }

  // Bluff: play 1 or 2 cards declaring a random normal rank
  const bluffCount = Math.min(maxPlay, Math.random() < 0.65 ? 1 : 2);
  const shuffledHand = [...hand].sort(() => Math.random() - 0.5);
  const chosenCards = shuffledHand.slice(0, bluffCount);
  const fakeRank = pickRandom(NORMAL_RANKS);

  return {
    action: 'play',
    cardIds: chosenCards.map((c) => c.id),
    declaredRank: fakeRank,
  };
}
