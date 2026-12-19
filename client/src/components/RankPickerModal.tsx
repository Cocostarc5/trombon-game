import React from 'react';
import { X } from 'lucide-react';
import { NORMAL_RANKS, NormalRank, formatRankLabel } from '@trombon/shared';

interface RankPickerModalProps {
  selectedCount: number;
  requiredRank: NormalRank | null;
  onSelect: (rank: NormalRank) => void;
  onClose: () => void;
}

export const RankPickerModal: React.FC<RankPickerModalProps> = ({
  selectedCount,
  requiredRank,
  onSelect,
  onClose,
}) => {
  const word = selectedCount === 1 ? 'One' : selectedCount === 2 ? 'Two' : 'Three';

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modal-compact" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Declare Your Play</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <p className="muted-text center-text">
          You placed <strong>{selectedCount}</strong> card{selectedCount === 1 ? '' : 's'} face
          down. Announce: <strong>&quot;{word} ...&quot;</strong>
        </p>

        <div className="rank-grid">
          {NORMAL_RANKS.map((rank) => {
            const disabled = requiredRank !== null && rank !== requiredRank;
            return (
              <button
                key={rank}
                type="button"
                className={`rank-btn ${requiredRank === rank ? 'rank-required' : ''}`}
                disabled={disabled}
                onClick={() => onSelect(rank)}
                title={`${word} ${formatRankLabel(rank, selectedCount)}`}
              >
                {rank}
              </button>
            );
          })}
        </div>

        <button type="button" className="btn-secondary full-width" onClick={onClose}>
          Cancel
        </button>
      </div>
    </div>
  );
};
