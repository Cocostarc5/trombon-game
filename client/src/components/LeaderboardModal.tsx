import React, { useCallback, useEffect, useState } from 'react';
import { X, Trophy, RefreshCw, ShieldCheck } from 'lucide-react';
import { LeaderboardEntry } from '@trombon/shared';
import { apiGetLeaderboard } from '../lib/api';

interface LeaderboardModalProps {
  onClose: () => void;
}

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({ onClose }) => {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const rows = await apiGetLeaderboard();
      setEntries(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load leaderboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const rankMedal = (rank: number) => {
    if (rank === 1) return '🥇';
    if (rank === 2) return '🥈';
    if (rank === 3) return '🥉';
    return `#${rank}`;
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modal-wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="title-with-icon">
            <Trophy size={22} className="gold-icon" /> Leaderboard
          </h2>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="icon-btn"
              onClick={() => void load()}
              title="Refresh leaderboard"
            >
              <RefreshCw size={16} className={loading ? 'spin' : ''} />
            </button>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
              <X size={20} />
            </button>
          </div>
        </div>

        {error && <div className="form-error">{error}</div>}

        {loading && entries.length === 0 ? (
          <div className="lb-empty">Loading leaderboard...</div>
        ) : entries.length === 0 ? (
          <div className="lb-empty">
            No registered players yet. Create an account and win a match to claim #1!
          </div>
        ) : (
          <div className="lb-table-wrap">
            <table className="lb-table">
              <thead>
                <tr>
                  <th>Rank</th>
                  <th>Player</th>
                  <th>Wins</th>
                  <th>Games</th>
                  <th>Win %</th>
                  <th>Burns</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry) => (
                  <tr key={entry.username} className={entry.rank <= 3 ? `lb-top-${entry.rank}` : ''}>
                    <td className="lb-rank">{rankMedal(entry.rank)}</td>
                    <td className="lb-player">
                      <span className="lb-avatar">{entry.avatar}</span>
                      <span>{entry.username}</span>
                      {entry.role === 'admin' && (
                        <span className="admin-badge">
                          <ShieldCheck size={11} /> ADMIN
                        </span>
                      )}
                    </td>
                    <td className="lb-wins">{entry.wins}</td>
                    <td>{entry.gamesPlayed}</td>
                    <td>{entry.winRate}%</td>
                    <td>{entry.burnedSets}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
