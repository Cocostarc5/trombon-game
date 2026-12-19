import React from 'react';
import { Crown, RotateCcw, Home, ShieldCheck, AlertTriangle } from 'lucide-react';
import { ClientRoomState } from '@trombon/shared';

interface VictoryScreenProps {
  state: ClientRoomState;
  onPlayAgain: () => void;
  onMainMenu: () => void;
}

export const VictoryScreen: React.FC<VictoryScreenProps> = ({
  state,
  onPlayAgain,
  onMainMenu,
}) => {
  const isHost = state.myId === state.hostId;
  const winnerId = state.eliminatedOrder[0];
  const winner = state.players.find((p) => p.id === winnerId);

  const eliminatedPlayers = state.eliminatedOrder
    .map((id) => state.players.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  const remainingPlayers = state.players.filter((p) =>
    state.remainingPlayerIds.includes(p.id)
  );

  return (
    <div className="modal-backdrop">
      <div className="modal-card modal-wide victory-card">
        <div className="victory-crown">
          <Crown size={48} />
        </div>
        <h2 className="victory-title">Game Over!</h2>
        {winner ? (
          <p className="victory-winner">
            <span className="victory-avatar">{winner.avatar}</span>{' '}
            <strong>{winner.username}</strong> emptied their hand first and wins!
          </p>
        ) : (
          <p className="victory-winner">Match concluded.</p>
        )}

        <div className="victory-columns">
          <div className="victory-section">
            <h3>
              <ShieldCheck size={16} /> Eliminated (Safe)
            </h3>
            {eliminatedPlayers.length === 0 ? (
              <p className="muted-text">None</p>
            ) : (
              eliminatedPlayers.map((p, idx) => (
                <div key={p.id} className={`victory-row ${idx === 0 ? 'row-winner' : ''}`}>
                  <span className="v-rank">#{idx + 1}</span>
                  <span className="v-avatar">{p.avatar}</span>
                  <span className="v-name">
                    {p.username} {p.id === state.myId ? '(You)' : ''}
                    {p.isBot && <span className="bot-badge-sm">BOT</span>}
                  </span>
                  <span className="v-cards">0 cards</span>
                </div>
              ))
            )}
          </div>

          <div className="victory-section">
            <h3>
              <AlertTriangle size={16} /> Remaining With Cards
            </h3>
            {remainingPlayers.map((p) => (
              <div key={p.id} className="victory-row row-remaining">
                <span className="v-avatar">{p.avatar}</span>
                <span className="v-name">
                  {p.username} {p.id === state.myId ? '(You)' : ''}
                  {p.isBot && <span className="bot-badge-sm">BOT</span>}
                </span>
                <span className="v-cards">
                  {p.cardCount} card{p.cardCount === 1 ? '' : 's'}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="victory-stats">
          Cards permanently burned: <strong>{state.burnedTotal}</strong>
        </div>

        <div className="modal-actions victory-actions">
          <button type="button" className="btn-secondary" onClick={onMainMenu}>
            <Home size={18} />
            <span>Main Menu</span>
          </button>
          {isHost ? (
            <button type="button" className="btn-primary" onClick={onPlayAgain}>
              <RotateCcw size={18} />
              <span>Play Again</span>
            </button>
          ) : (
            <span className="muted-text">Waiting for host to restart...</span>
          )}
        </div>
      </div>
    </div>
  );
};
