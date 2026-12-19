import React, { useState } from 'react';
import { X } from 'lucide-react';
import { ChallengeMode, DEFAULT_GAME_CONFIG, GameConfig, RankRule } from '@trombon/shared';

interface CreateRoomModalProps {
  onCreate: (isPrivate: boolean, config: Partial<GameConfig>) => Promise<boolean>;
  onClose: () => void;
}

export const CreateRoomModal: React.FC<CreateRoomModalProps> = ({ onCreate, onClose }) => {
  const [maxPlayers, setMaxPlayers] = useState(DEFAULT_GAME_CONFIG.maxPlayers);
  const [turnDurationSec, setTurnDurationSec] = useState(30);
  const [rankRule, setRankRule] = useState<RankRule>(DEFAULT_GAME_CONFIG.rankRule);
  const [challengeMode, setChallengeMode] = useState<ChallengeMode>(
    DEFAULT_GAME_CONFIG.challengeMode
  );
  const [extraJokers, setExtraJokers] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const ok = await onCreate(true, {
      maxPlayers,
      turnDurationMs: turnDurationSec * 1000,
      rankRule,
      challengeMode,
      includeExtraJokersInEvenGames: extraJokers,
    });
    setSubmitting(false);
    if (ok) onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Create Private Room</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-form">
          <div className="form-label">
            <span>Max Players ({maxPlayers})</span>
            <div className="segmented-row">
              {[4, 5, 6, 7, 8].map((n) => (
                <button
                  key={n}
                  type="button"
                  className={`seg-btn ${maxPlayers === n ? 'active' : ''}`}
                  onClick={() => setMaxPlayers(n)}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          <div className="form-label">
            <span>Turn Timer</span>
            <div className="segmented-row">
              {[15, 30, 45, 60].map((sec) => (
                <button
                  key={sec}
                  type="button"
                  className={`seg-btn ${turnDurationSec === sec ? 'active' : ''}`}
                  onClick={() => setTurnDurationSec(sec)}
                >
                  {sec}s
                </button>
              ))}
            </div>
          </div>

          <div className="form-label">
            <span>Rank Declaration Rule</span>
            <div className="segmented-row">
              <button
                type="button"
                className={`seg-btn ${rankRule === 'free' ? 'active' : ''}`}
                onClick={() => setRankRule('free')}
              >
                Free Any Rank
              </button>
              <button
                type="button"
                className={`seg-btn ${rankRule === 'match_pile' ? 'active' : ''}`}
                onClick={() => setRankRule('match_pile')}
              >
                Match Pile Rank
              </button>
            </div>
          </div>

          <div className="form-label">
            <span>Who Can Call TROMBON?</span>
            <div className="segmented-row">
              <button
                type="button"
                className={`seg-btn ${challengeMode === 'next_player' ? 'active' : ''}`}
                onClick={() => setChallengeMode('next_player')}
              >
                Next Player
              </button>
              <button
                type="button"
                className={`seg-btn ${challengeMode === 'any_player' ? 'active' : ''}`}
                onClick={() => setChallengeMode('any_player')}
              >
                Any Player
              </button>
            </div>
          </div>

          <label className="form-row checkbox-row">
            <span>Add wild Jokers even when deck divides evenly</span>
            <input
              type="checkbox"
              checked={extraJokers}
              onChange={(e) => setExtraJokers(e.target.checked)}
            />
          </label>

          <button type="submit" className="btn-primary full-width" disabled={submitting}>
            {submitting ? 'Creating Room...' : 'Create Room & Get Code'}
          </button>
        </form>
      </div>
    </div>
  );
};
