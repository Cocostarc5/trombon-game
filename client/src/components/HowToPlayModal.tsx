import React from 'react';
import { X, Layers, EyeOff, Megaphone, Flame, Trophy } from 'lucide-react';

interface HowToPlayModalProps {
  onClose: () => void;
}

export const HowToPlayModal: React.FC<HowToPlayModalProps> = ({ onClose }) => {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modal-wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>How to Play Trombon</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <div className="rules-list">
          <div className="rule-item">
            <div className="rule-icon">
              <Layers size={20} />
            </div>
            <div>
              <h3>1. Deck & Wild Jokers</h3>
              <p>
                Trombon uses a standard 52-card deck for <strong>4 to 8 players</strong>. Cards
                are dealt equally. Whenever 52 does not divide evenly (e.g. 5 players),{' '}
                <strong>wild Jokers</strong> are added to balance hands. Jokers match any
                declared rank and <strong>cannot be burned</strong>.
              </p>
            </div>
          </div>

          <div className="rule-item">
            <div className="rule-icon">
              <EyeOff size={20} />
            </div>
            <div>
              <h3>2. Play 1, 2, or 3 Cards Face Down</h3>
              <p>
                The player starting a new pile picks any rank and plays 1–3 cards face down
                (for example <em>&quot;Two 2s&quot;</em>). Every next player{' '}
                <strong>must play that same rank</strong> (1–3 cards). If you don&apos;t have
                that rank, you <strong>must lie (bluff)!</strong> After someone calls{' '}
                <strong>TROMBON!</strong>, the pile clears and a new rank starts.
              </p>
            </div>
          </div>

          <div className="rule-item">
            <div className="rule-icon rule-icon-red">
              <Megaphone size={20} />
            </div>
            <div>
              <h3>3. Call TROMBON!</h3>
              <p>
                After a play, the next player (or any active player if configured in room
                settings) may shout <strong>TROMBON!</strong> to reveal the cards just played:
              </p>
              <ul>
                <li>
                  <strong>If they lied:</strong> The bluffing player takes the entire central
                  pile.
                </li>
                <li>
                  <strong>If they told the truth:</strong> The challenger takes the entire
                  central pile. (Jokers always count as truthful!)
                </li>
              </ul>
            </div>
          </div>

          <div className="rule-item">
            <div className="rule-icon rule-icon-gold">
              <Flame size={20} />
            </div>
            <div>
              <h3>4. Auto-Burn Four of a Kind</h3>
              <p>
                Whenever you hold <strong>4 cards of the same normal rank</strong> (e.g., 4
                Aces or 4 Nines), they are automatically burned and permanently removed from
                the game. <strong>Jokers never burn.</strong>
              </p>
            </div>
          </div>

          <div className="rule-item">
            <div className="rule-icon rule-icon-green">
              <Trophy size={20} />
            </div>
            <div>
              <h3>5. Game Ending</h3>
              <p>
                Players who empty their hand are safely eliminated from active play. The game
                continues until only <strong>two players remain with cards</strong>. The first
                player to empty their hand is crowned the winner!
              </p>
            </div>
          </div>
        </div>

        <button type="button" className="btn-primary full-width" onClick={onClose}>
          Got It — Let&apos;s Play!
        </button>
      </div>
    </div>
  );
};
