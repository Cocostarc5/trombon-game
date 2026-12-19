import React from 'react';
import {
  Play,
  PlusCircle,
  KeyRound,
  Shuffle,
  BookOpen,
  Settings,
  Wifi,
  WifiOff,
  Bot,
  Trophy,
  LogIn,
  ShieldCheck,
} from 'lucide-react';
import { AuthUser } from '@trombon/shared';
import { StoredProfile } from '../lib/storage';
import { PlayingCard } from './PlayingCard';

interface MainMenuProps {
  profile: StoredProfile;
  authUser: AuthUser | null;
  connected: boolean;
  onPlay: () => void;
  onPlayBots: () => void;
  onCreateRoom: () => void;
  onJoinRoom: () => void;
  onRandomMatch: () => void;
  onLeaderboard: () => void;
  onAuth: () => void;
  onAdmin: () => void;
  onHowToPlay: () => void;
  onSettings: () => void;
}

export const MainMenu: React.FC<MainMenuProps> = ({
  profile,
  authUser,
  connected,
  onPlay,
  onPlayBots,
  onCreateRoom,
  onJoinRoom,
  onRandomMatch,
  onLeaderboard,
  onAuth,
  onAdmin,
  onHowToPlay,
  onSettings,
}) => {
  return (
    <div className="menu-shell">
      <div className="menu-glow menu-glow-1" />
      <div className="menu-glow menu-glow-2" />

      <header className="menu-topbar">
        <div className={`status-pill ${connected ? 'status-online' : 'status-offline'}`}>
          {connected ? <Wifi size={14} /> : <WifiOff size={14} />}
          <span>{connected ? 'LIVE SERVER' : 'CONNECTING...'}</span>
        </div>

        <div className="topbar-actions">
          {authUser?.role === 'admin' && (
            <button type="button" className="admin-pill-btn" onClick={onAdmin}>
              <ShieldCheck size={14} />
              <span>ADMIN</span>
            </button>
          )}
          <button type="button" className="auth-pill-btn" onClick={onAuth}>
            <LogIn size={14} />
            <span>{authUser ? authUser.username : 'LOGIN'}</span>
          </button>
          <button className="profile-pill" onClick={onSettings} type="button">
            <span className="profile-avatar">{profile.avatar}</span>
            <span className="profile-name">{profile.username}</span>
            <Settings size={14} className="profile-gear" />
          </button>
        </div>
      </header>

      <main className="menu-center">
        <div className="hero-cards" aria-hidden="true">
          <PlayingCard
            card={{ id: 'demo-1', rank: 'K', suit: 'spades' }}
            style={{ transform: 'rotate(-16deg) translateY(10px)' }}
          />
          <PlayingCard
            card={{ id: 'demo-2', rank: 'JOKER' }}
            style={{ transform: 'rotate(0deg) translateY(-8px)', zIndex: 2 }}
          />
          <PlayingCard
            card={{ id: 'demo-3', rank: 'A', suit: 'hearts' }}
            style={{ transform: 'rotate(16deg) translateY(10px)' }}
          />
        </div>

        <h1 className="hero-title">
          TROM<span className="hero-accent">BON</span>
        </h1>
        <p className="hero-subtitle">
          Bluff bold. Call lies. Burn four-of-a-kind. Real-time online multiplayer.
        </p>

        <div className="menu-grid">
          <button
            type="button"
            className="menu-btn menu-btn-primary"
            onClick={onPlay}
            disabled={!connected}
          >
            <Play size={20} fill="currentColor" />
            <span>PLAY</span>
          </button>

          <button
            type="button"
            className="menu-btn menu-btn-bot"
            onClick={onPlayBots}
            disabled={!connected}
          >
            <Bot size={20} />
            <span>PLAY VS BOTS</span>
          </button>

          <button
            type="button"
            className="menu-btn menu-btn-gold"
            onClick={onCreateRoom}
            disabled={!connected}
          >
            <PlusCircle size={20} />
            <span>CREATE ROOM</span>
          </button>

          <button
            type="button"
            className="menu-btn"
            onClick={onJoinRoom}
            disabled={!connected}
          >
            <KeyRound size={20} />
            <span>JOIN ROOM</span>
          </button>

          <button
            type="button"
            className="menu-btn"
            onClick={onRandomMatch}
            disabled={!connected}
          >
            <Shuffle size={20} />
            <span>RANDOM MATCHMAKING</span>
          </button>

          <button type="button" className="menu-btn" onClick={onLeaderboard}>
            <Trophy size={18} className="gold-icon" />
            <span>LEADERBOARD</span>
          </button>

          <button type="button" className="menu-btn menu-btn-ghost" onClick={onHowToPlay}>
            <BookOpen size={18} />
            <span>HOW TO PLAY</span>
          </button>

          <button type="button" className="menu-btn menu-btn-ghost" onClick={onSettings}>
            <Settings size={18} />
            <span>SETTINGS</span>
          </button>
        </div>
      </main>
    </div>
  );
};
