import React from 'react';
import { Flame } from 'lucide-react';
import { BurnEventPayload, formatRankLabel } from '@trombon/shared';

interface BurnToastProps {
  burn: BurnEventPayload;
}

export const BurnToast: React.FC<BurnToastProps> = ({ burn }) => {
  const label = burn.ranks.map((r) => `Four ${formatRankLabel(r, 4)}`).join(' & ');
  return (
    <div className="burn-toast" role="status">
      <Flame size={22} className="burn-icon" />
      <div>
        <strong>AUTO-BURN!</strong>
        <span>
          {burn.playerName} burned {label}!
        </span>
      </div>
    </div>
  );
};
