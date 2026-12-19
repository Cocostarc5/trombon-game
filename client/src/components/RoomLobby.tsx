import React, { useState } from 'react';
import { Copy, Check, Crown, Play, LogOut, Users, Bot, X } from 'lucide-react';
import { ClientRoomState, MIN_PLAYERS } from '@trombon/shared';

interface RoomLobbyProps {
  state: ClientRoomState;
  onStart: () => void;
  onLeave: () => void;
  onAddBot: () => void;
  onRemoveBot: (botId: string) => void;
}

export const RoomLobby: React.FC<RoomLobbyProps> = ({
  state,
  onStart,
  onLeave,
  onAddBot,
  onRemoveBot,
}) => {
  const [copied, setCopied] = useState(false);
  const isHost = state.myId === state.hostId;
  const canStart = state.players.length >= MIN_PLAYERS;
  const canAddBot = isHost && state.players.length < state.config.maxPlayers;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(state.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="lobby-shell">
      <div className="lobby-card">
        <div className="lobby-header">
          <div>
            <span className="lobby-eyebrow">
              {state.isPrivate ? 'PRIVATE ROOM' : 'PUBLIC MATCH'}
            </span>
            <h2>Waiting Room</h2>
          </div>
          <button type="button" className="btn-secondary" onClick={onLeave}>
            <LogOut size={16} />
            <span>Leave</span>
          </button>
        </div>

        <div className="invite-box">
          <div>
            <span className="invite-label">SHARE INVITE CODE</span>
            <div className="invite-code">{state.code}</div>
          </div>
          <button type="button" className="btn-gold" onClick={handleCopy}>
            {copied ? <Check size={18} /> : <Copy size={18} />}
            <span>{copied ? 'Copied!' : 'Copy Code'}</span>
          </button>
        </div>

        <div className="lobby-meta">
          <span>
            <Users size={15} /> {state.players.length} / {state.config.maxPlayers} players
          </span>
          <span>Timer: {Math.round(state.config.turnDurationMs / 1000)}s</span>
          <span>
            Rank: {state.config.rankRule === 'free' ? 'Free Declaration' : 'Match Pile Rank'}
          </span>
          <span>
            Challenge:{' '}
            {state.config.challengeMode === 'next_player' ? 'Next Player' : 'Any Player'}
          </span>
        </div>

        <div className="lobby-players">
          {state.players.map((p) => (
            <div
              key={p.id}
              className={`lobby-player ${p.id === state.myId ? 'is-me' : ''} ${!p.isConnected ? 'is-offline' : ''}`}
            >
              <span className="lp-avatar">{p.avatar}</span>
              <span className="lp-name">
                {p.username} {p.id === state.myId ? <em className="you-tag">(You)</em> : null}
              </span>
              {p.isAdmin && <span className="admin-badge-sm">ADMIN</span>}
              {p.isBot && (
                <span className="bot-badge">
                  <Bot size={12} /> BOT
                </span>
              )}
              {p.isHost && (
                <span className="host-badge">
                  <Crown size={13} /> Host
                </span>
              )}
              {isHost && p.isBot && (
                <button
                  type="button"
                  className="bot-remove-btn"
                  onClick={() => onRemoveBot(p.id)}
                  title="Remove bot"
                  aria-label={`Remove ${p.username}`}
                >
                  <X size={14} />
                </button>
              )}
              {!p.isConnected && <span className="offline-badge">Reconnecting</span>}
            </div>
          ))}
        </div>

        <div className="lobby-footer">
          {isHost ? (
            <div className="lobby-host-actions">
              <button
                type="button"
                className="btn-secondary"
                onClick={onAddBot}
                disabled={!canAddBot}
              >
                <Bot size={18} />
                <span>+ Add Bot</span>
              </button>
              <button
                type="button"
                className="btn-primary btn-lg lobby-start-btn"
                onClick={onStart}
                disabled={!canStart}
              >
                <Play size={20} fill="currentColor" />
                <span>
                  {canStart
                    ? `Start Game (${state.players.length} Players)`
                    : `Need ${MIN_PLAYERS - state.players.length} more (${state.players.length}/${MIN_PLAYERS})`}
                </span>
              </button>
            </div>
          ) : (
            <div className="waiting-host-banner">
              {canStart
                ? 'Ready! Waiting for the host to start the game...'
                : `Waiting for more players (${state.players.length}/${MIN_PLAYERS} minimum)...`}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
