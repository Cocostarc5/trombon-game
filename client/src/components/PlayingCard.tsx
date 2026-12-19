import React from 'react';
import { Card } from '@trombon/shared';

interface PlayingCardProps {
  card?: Card;
  faceDown?: boolean;
  selected?: boolean;
  disabled?: boolean;
  small?: boolean;
  animateIn?: boolean;
  onClick?: () => void;
  style?: React.CSSProperties;
}

const SUIT_SYMBOL: Record<string, string> = {
  spades: '♠',
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
};

export const PlayingCard: React.FC<PlayingCardProps> = ({
  card,
  faceDown = false,
  selected = false,
  disabled = false,
  small = false,
  animateIn = false,
  onClick,
  style,
}) => {
  const classes = [
    'playing-card',
    faceDown ? 'card-back' : 'card-face',
    selected ? 'card-selected' : '',
    disabled ? 'card-disabled' : '',
    small ? 'card-small' : '',
    animateIn ? 'card-animate-in' : '',
    onClick && !disabled ? 'card-clickable' : '',
  ]
    .filter(Boolean)
    .join(' ');

  if (faceDown || !card) {
    return (
      <div className={classes} style={style} aria-label="Face-down card">
        <div className="card-back-pattern">
          <span className="card-back-emblem">T</span>
        </div>
      </div>
    );
  }

  if (card.rank === 'JOKER') {
    return (
      <button
        type="button"
        className={`${classes} card-joker`}
        onClick={disabled ? undefined : onClick}
        style={style}
        aria-label="Wild Joker"
      >
        <div className="card-corner card-corner-top">
          <span className="card-rank-joker">★</span>
        </div>
        <div className="card-center-joker">
          <span className="joker-icon">🃏</span>
          <span className="joker-label">WILD</span>
        </div>
        <div className="card-corner card-corner-bottom">
          <span className="card-rank-joker">★</span>
        </div>
      </button>
    );
  }

  const isRed = card.suit === 'hearts' || card.suit === 'diamonds';
  const symbol = card.suit ? SUIT_SYMBOL[card.suit] : '';

  return (
    <button
      type="button"
      className={`${classes} ${isRed ? 'card-red' : 'card-black'}`}
      onClick={disabled ? undefined : onClick}
      style={style}
      aria-label={`${card.rank} of ${card.suit}`}
    >
      <div className="card-corner card-corner-top">
        <span className="card-rank">{card.rank}</span>
        <span className="card-suit-sm">{symbol}</span>
      </div>
      <div className="card-center">{symbol}</div>
      <div className="card-corner card-corner-bottom">
        <span className="card-rank">{card.rank}</span>
        <span className="card-suit-sm">{symbol}</span>
      </div>
    </button>
  );
};
