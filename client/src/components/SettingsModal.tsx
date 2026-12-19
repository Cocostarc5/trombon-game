import React, { useState } from 'react';
import { X, Volume2, VolumeX } from 'lucide-react';
import { AVATAR_PRESETS } from '@trombon/shared';
import { StoredProfile } from '../lib/storage';
import { sound } from '../lib/sound';

interface SettingsModalProps {
  profile: StoredProfile;
  onSave: (updates: Partial<StoredProfile>) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ profile, onSave, onClose }) => {
  const [username, setUsername] = useState(profile.username);
  const [avatar, setAvatar] = useState(profile.avatar);
  const [soundEnabled, setSoundEnabled] = useState(profile.soundEnabled);
  const [soundVolume, setSoundVolume] = useState(profile.soundVolume);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = username.trim().slice(0, 18) || profile.username;
    onSave({ username: cleaned, avatar, soundEnabled, soundVolume });
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Settings</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={20} />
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
              maxLength={18}
              minLength={2}
              placeholder="Enter your name"
              required
            />
          </label>

          <div className="form-label">
            <span>Avatar</span>
            <div className="avatar-grid">
              {AVATAR_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className={`avatar-choice ${avatar === preset ? 'selected' : ''}`}
                  onClick={() => {
                    setAvatar(preset);
                    sound.cardSelect();
                  }}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div className="form-row">
            <span>Sound Effects</span>
            <button
              type="button"
              className={`toggle-btn ${soundEnabled ? 'active' : ''}`}
              onClick={() => setSoundEnabled((v) => !v)}
            >
              {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
              <span>{soundEnabled ? 'On' : 'Muted'}</span>
            </button>
          </div>

          <label className="form-label">
            <span>Volume ({Math.round(soundVolume * 100)}%)</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={soundVolume}
              disabled={!soundEnabled}
              onChange={(e) => setSoundVolume(Number(e.target.value))}
              className="range-input"
            />
          </label>

          <div className="modal-actions">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                sound.configure(soundEnabled, soundVolume);
                sound.trombonCall();
              }}
            >
              Test Horn
            </button>
            <button type="submit" className="btn-primary">
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
