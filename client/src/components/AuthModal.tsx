import React, { useState } from 'react';
import { X, LogIn, UserPlus, LogOut, ShieldCheck, Trophy, Flame } from 'lucide-react';
import { AuthUser } from '@trombon/shared';
import { apiLogin, apiRegister } from '../lib/api';

interface AuthModalProps {
  currentUser: AuthUser | null;
  defaultAvatar: string;
  onAuthSuccess: (token: string, user: AuthUser) => void;
  onLogout: () => void;
  onClose: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  currentUser,
  defaultAvatar,
  onAuthSuccess,
  onLogout,
  onClose,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res =
        mode === 'login'
          ? await apiLogin(username, password)
          : await apiRegister(username, password, defaultAvatar);
      onAuthSuccess(res.token, res.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  if (currentUser) {
    const winRate =
      currentUser.gamesPlayed > 0
        ? Math.round((currentUser.wins / currentUser.gamesPlayed) * 100)
        : 0;

    return (
      <div className="modal-backdrop" onClick={onClose}>
        <div className="modal-card modal-compact" onClick={(e) => e.stopPropagation()}>
          <div className="modal-header">
            <h2>My Account</h2>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
              <X size={20} />
            </button>
          </div>

          <div className="account-summary">
            <div className="account-avatar-big">{currentUser.avatar}</div>
            <div className="account-name-row">
              <strong>{currentUser.username}</strong>
              {currentUser.role === 'admin' && (
                <span className="admin-badge">
                  <ShieldCheck size={12} /> ADMIN
                </span>
              )}
            </div>
            <div className="account-stats-grid">
              <div className="acct-stat">
                <Trophy size={16} />
                <strong>{currentUser.wins}</strong>
                <span>Wins</span>
              </div>
              <div className="acct-stat">
                <strong>{currentUser.gamesPlayed}</strong>
                <span>Games</span>
              </div>
              <div className="acct-stat">
                <strong>{winRate}%</strong>
                <span>Win Rate</span>
              </div>
              <div className="acct-stat">
                <Flame size={16} />
                <strong>{currentUser.burnedSets}</strong>
                <span>Burns</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            className="btn-secondary full-width"
            onClick={() => {
              onLogout();
              onClose();
            }}
          >
            <LogOut size={16} />
            <span>Log Out</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modal-compact" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Account Login</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <p className="muted-text" style={{ marginTop: 0 }}>
          Optional: create an account to keep your username and appear on the leaderboard.
        </p>

        <div className="segmented-row" style={{ marginBottom: 14 }}>
          <button
            type="button"
            className={`seg-btn ${mode === 'login' ? 'active' : ''}`}
            onClick={() => {
              setMode('login');
              setError(null);
            }}
          >
            Log In
          </button>
          <button
            type="button"
            className={`seg-btn ${mode === 'register' ? 'active' : ''}`}
            onClick={() => {
              setMode('register');
              setError(null);
            }}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-form">
          <label className="form-label">
            <span>Username</span>
            <input
              type="text"
              className="text-input"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              minLength={2}
              maxLength={18}
              placeholder="Your username"
              required
              autoFocus
            />
          </label>

          <label className="form-label">
            <span>Password</span>
            <input
              type="password"
              className="text-input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={4}
              placeholder="At least 4 characters"
              required
            />
          </label>

          {error && <div className="form-error">{error}</div>}

          <button type="submit" className="btn-primary full-width" disabled={submitting}>
            {mode === 'login' ? <LogIn size={17} /> : <UserPlus size={17} />}
            <span>
              {submitting
                ? 'Please wait...'
                : mode === 'login'
                  ? 'Log In'
                  : 'Create Account'}
            </span>
          </button>
        </form>
      </div>
    </div>
  );
};
