import React from 'react';
import { Loader2, Users, X } from 'lucide-react';
import { MatchmakingStatusPayload } from '@trombon/shared';

interface MatchmakingModalProps {
  status: MatchmakingStatusPayload;
  onCancel: () => void;
}

export const MatchmakingModal: React.FC<MatchmakingModalProps> = ({ status, onCancel }) => {
  const progress = Math.min(100, Math.round((status.queueCount / status.requiredPlayers) * 100));

  return (
    <div className="modal-backdrop">
      <div className="modal-card modal-compact match-modal">
        <div className="match-spinner-wrap">
          <Loader2 size={44} className="spin" />
        </div>
        <h2>Finding Players...</h2>
        <p className="muted-text">
          As soon as {status.requiredPlayers} players are in queue, the match starts automatically!
        </p>

        <div className="queue-meter">
          <div className="queue-bar" style={{ width: `${progress}%` }} />
        </div>

        <div className="queue-count">
          <Users size={18} />
          <span>
            {status.queueCount} / {status.requiredPlayers} players ready
          </span>
        </div>

        <button type="button" className="btn-secondary full-width" onClick={onCancel}>
          <X size={16} />
          <span>Cancel Search</span>
        </button>
      </div>
    </div>
  );
};
