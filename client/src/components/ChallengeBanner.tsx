import React from 'react';
import { RevealPayload, formatRankLabel } from '@trombon/shared';
import { PlayingCard } from './PlayingCard';

interface ChallengeBannerProps {
  reveal: RevealPayload;
}

export const ChallengeBanner: React.FC<ChallengeBannerProps> = ({ reveal }) => {
  const count = reveal.actualCards.length;
  const word = count === 1 ? 'One' : count === 2 ? 'Two' : 'Three';

  return (
    <div className="reveal-overlay">
      <div className={`reveal-card ${reveal.wasBluff ? 'reveal-bluff' : 'reveal-truth'}`}>
        <div className="reveal-stamp">
          {reveal.wasBluff ? 'BLUFF CAUGHT!' : 'TELLING THE TRUTH!'}
        </div>

        <p className="reveal-sub">
          <strong>{reveal.challengerName}</strong> called <span>TROMBON!</span> on{' '}
          <strong>{reveal.accusedName}</strong>
        </p>
        <p className="reveal-claim">
          Claimed: <strong>{word} {formatRankLabel(reveal.declaredRank, count)}</strong>
        </p>

        <div className="reveal-cards-row">
          {reveal.actualCards.map((card, i) => (
            <PlayingCard
              key={card.id}
              card={card}
              animateIn
              style={{ animationDelay: `${i * 90}ms` }}
            />
          ))}
        </div>

        <div className="reveal-penalty">
          <strong>{reveal.penaltyPlayerName}</strong> takes the pile ({reveal.pileSize}{' '}
          card{reveal.pileSize === 1 ? '' : 's'})!
        </div>
      </div>
    </div>
  );
};
