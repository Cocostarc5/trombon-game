import React, { useState } from 'react';
import { X, ArrowRight } from 'lucide-react';

interface JoinRoomModalProps {
  onJoin: (code: string) => Promise<boolean>;
  onClose: () => void;
}

export const JoinRoomModal: React.FC<JoinRoomModalProps> = ({ onJoin, onClose }) => {
  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = code.trim().toUpperCase();
    if (cleaned.length < 4) return;
    setSubmitting(true);
    const ok = await onJoin(cleaned);
    setSubmitting(false);
    if (ok) onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modal-compact" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Join Private Room</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-form">
          <label className="form-label">
            <span>Enter 6-Character Invite Code</span>
            <input
              type="text"
              className="code-input"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
              placeholder="ABC123"
              autoFocus
              required
            />
          </label>

          <button
            type="submit"
            className="btn-primary full-width"
            disabled={submitting || code.trim().length < 4}
          >
            <span>{submitting ? 'Joining...' : 'Join Table'}</span>
            <ArrowRight size={18} />
          </button>
        </form>
      </div>
    </div>
  );
};
