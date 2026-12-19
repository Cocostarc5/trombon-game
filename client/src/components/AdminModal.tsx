import React, { useCallback, useEffect, useState } from 'react';
import { X, ShieldCheck, KeyRound, Trash2, RefreshCw, Search } from 'lucide-react';
import { AdminUserSummary } from '@trombon/shared';
import {
  apiAdminDeleteUser,
  apiAdminListUsers,
  apiAdminResetPassword,
} from '../lib/api';

interface AdminModalProps {
  authToken: string;
  adminUsername: string;
  onClose: () => void;
}

export const AdminModal: React.FC<AdminModalProps> = ({
  authToken,
  adminUsername,
  onClose,
}) => {
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [resetTarget, setResetTarget] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await apiAdminListUsers(authToken);
      setUsers(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load accounts.');
    } finally {
      setLoading(false);
    }
  }, [authToken]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleReset = async (target: string) => {
    setError(null);
    setNotice(null);
    try {
      await apiAdminResetPassword(authToken, target, newPassword);
      setNotice(`Password reset for "${target}". Share the new password with them.`);
      setResetTarget(null);
      setNewPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password reset failed.');
    }
  };

  const handleDelete = async (target: string) => {
    setError(null);
    setNotice(null);
    try {
      await apiAdminDeleteUser(authToken, target);
      setNotice(`Deleted account "${target}".`);
      void load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const filtered = users.filter((u) =>
    u.username.toLowerCase().includes(search.trim().toLowerCase())
  );

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modal-wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="title-with-icon">
            <ShieldCheck size={22} className="gold-icon" /> Admin Panel ({adminUsername})
          </h2>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="icon-btn" onClick={() => void load()} title="Refresh">
              <RefreshCw size={16} className={loading ? 'spin' : ''} />
            </button>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
              <X size={20} />
            </button>
          </div>
        </div>

        <p className="muted-text" style={{ marginTop: 0 }}>
          Passwords are securely hashed (never stored in plaintext). Use{' '}
          <strong>Reset Password</strong> if a player forgets theirs.
        </p>

        <div className="admin-search-row">
          <Search size={16} />
          <input
            type="text"
            className="text-input"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search accounts..."
          />
        </div>

        {error && <div className="form-error">{error}</div>}
        {notice && <div className="form-success">{notice}</div>}

        <div className="admin-users-list">
          {filtered.map((u) => (
            <div key={u.username} className="admin-user-row">
              <div className="admin-user-info">
                <span className="lp-avatar">{u.avatar}</span>
                <div>
                  <div className="admin-user-name">
                    <strong>{u.username}</strong>
                    {u.role === 'admin' && (
                      <span className="admin-badge">
                        <ShieldCheck size={11} /> ADMIN
                      </span>
                    )}
                  </div>
                  <div className="muted-text" style={{ fontSize: '0.76rem' }}>
                    {u.wins}W / {u.gamesPlayed}G • Joined{' '}
                    {new Date(u.createdAt).toLocaleDateString()}
                  </div>
                </div>
              </div>

              <div className="admin-user-actions">
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => {
                    setResetTarget(resetTarget === u.username ? null : u.username);
                    setNewPassword('');
                  }}
                >
                  <KeyRound size={14} />
                  <span>Reset Password</span>
                </button>
                {u.username.toLowerCase() !== adminUsername.toLowerCase() && (
                  <button
                    type="button"
                    className="bot-remove-btn"
                    onClick={() => void handleDelete(u.username)}
                    title={`Delete ${u.username}`}
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>

              {resetTarget === u.username && (
                <div className="admin-reset-box">
                  <input
                    type="text"
                    className="text-input"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter new password (min 4 chars)"
                    minLength={4}
                  />
                  <button
                    type="button"
                    className="btn-primary btn-sm"
                    disabled={newPassword.length < 4}
                    onClick={() => void handleReset(u.username)}
                  >
                    Save
                  </button>
                </div>
              )}
            </div>
          ))}
          {filtered.length === 0 && (
            <div className="lb-empty">No accounts match your search.</div>
          )}
        </div>
      </div>
    </div>
  );
};
