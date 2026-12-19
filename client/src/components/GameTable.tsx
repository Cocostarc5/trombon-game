import React, { useEffect, useMemo, useState } from 'react';
import {
  Flame,
  LogOut,
  Megaphone,
  Send,
  ShieldCheck,
  Volume2,
  VolumeX,
  Clock,
  Layers,
} from 'lucide-react';
import {
  BurnEventPayload,
  ClientRoomState,
  MAX_CARDS_PER_PLAY,
  NormalRank,
  formatRankLabel,
} from '@trombon/shared';
import { sound } from '../lib/sound';
import { PlayingCard } from './PlayingCard';
import { RankPickerModal } from './RankPickerModal';
import { ChallengeBanner } from './ChallengeBanner';
import { BurnToast } from './BurnToast';
import { EventLog } from './EventLog';
import { VictoryScreen } from './VictoryScreen';

interface GameTableProps {
  state: ClientRoomState;
  burnToast: BurnEventPayload | null;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onPlayCards: (cardIds: string[], declaredRank: NormalRank) => Promise<boolean>;
  onCallTrombon: () => void;
  onPlayAgain: () => void;
  onLeave: () => void;
}

export const GameTable: React.FC<GameTableProps> = ({
  state,
  burnToast,
  soundEnabled,
  onToggleSound,
  onPlayCards,
  onCallTrombon,
  onPlayAgain,
  onLeave,
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [rankPickerOpen, setRankPickerOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  // Tick timer smoothly every 250ms while a turn deadline is active
  useEffect(() => {
    if (!state.turnDeadline || state.phase !== 'PLAYING') return;
    const interval = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(interval);
  }, [state.turnDeadline, state.phase]);

  // Clear selection if cards leave hand (e.g. turn timeout or burn)
  useEffect(() => {
    const validSet = new Set(state.myHand.map((c) => c.id));
    setSelectedIds((prev) => prev.filter((id) => validSet.has(id)));
  }, [state.myHand]);

  const myPlayer = useMemo(
    () => state.players.find((p) => p.id === state.myId),
    [state.players, state.myId]
  );

  // Order opponents clockwise starting after me
  const opponents = useMemo(() => {
    const myIdx = state.players.findIndex((p) => p.id === state.myId);
    if (myIdx === -1) return state.players;
    const ordered = [];
    for (let i = 1; i < state.players.length; i++) {
      ordered.push(state.players[(myIdx + i) % state.players.length]);
    }
    return ordered;
  }, [state.players, state.myId]);

  const isMyTurn = state.phase === 'PLAYING' && state.currentTurnPlayerId === state.myId;
  const prevTurnRef = React.useRef(false);
  useEffect(() => {
    if (isMyTurn && !prevTurnRef.current) {
      sound.turnStart();
    }
    prevTurnRef.current = isMyTurn;
  }, [isMyTurn]);
  const remainingSec = state.turnDeadline
    ? Math.max(0, Math.ceil((state.turnDeadline - now) / 1000))
    : 0;
  const timerPct = state.turnDeadline
    ? Math.max(0, Math.min(100, ((state.turnDeadline - now) / state.config.turnDurationMs) * 100))
    : 0;

  const toggleCard = (id: string) => {
    if (!isMyTurn || myPlayer?.isEliminated) return;
    sound.cardSelect();
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= MAX_CARDS_PER_PLAY) return prev;
      return [...prev, id];
    });
  };

  const handleConfirmRank = async (rank: NormalRank) => {
    setRankPickerOpen(false);
    const ok = await onPlayCards(selectedIds, rank);
    if (ok) {
      setSelectedIds([]);
    }
  };

  const handlePlayClick = () => {
    if (selectedIds.length === 0) return;
    if (requiredRank !== null) {
      void handleConfirmRank(requiredRank);
      return;
    }
    setRankPickerOpen(true);
  };

  const lastPlayText = state.lastPlay
    ? `${state.lastPlay.playerName}: ${
        state.lastPlay.count === 1 ? 'One' : state.lastPlay.count === 2 ? 'Two' : 'Three'
      } ${formatRankLabel(state.lastPlay.declaredRank, state.lastPlay.count)}`
    : 'Pile is empty — lead any rank!';

  const requiredRank = state.pileDeclaredRank;

  // Never allow the rank picker to stay open when the pot rank is already locked or it's not your turn
  useEffect(() => {
    if (requiredRank !== null || !isMyTurn) {
      setRankPickerOpen(false);
    }
  }, [requiredRank, isMyTurn]);

  return (
    <div className="table-shell">
      {/* Top Bar */}
      <header className="table-topbar">
        <div className="topbar-left">
          <span className="brand-mini">TROMBON</span>
          <span className="room-chip">ROOM {state.code}</span>
          <span className="stat-chip" title="Cards permanently burned">
            <Flame size={14} /> {state.burnedTotal} burned
          </span>
          {state.jokerCountInGame > 0 && (
            <span className="stat-chip chip-joker" title="Wild Jokers in deck">
              🃏 {state.jokerCountInGame} wild
            </span>
          )}
        </div>
        <div className="topbar-right">
          <button
            type="button"
            className="icon-btn"
            onClick={onToggleSound}
            title={soundEnabled ? 'Mute sound' : 'Unmute sound'}
          >
            {soundEnabled ? <Volume2 size={18} /> : <VolumeX size={18} />}
          </button>
          <button type="button" className="btn-secondary btn-sm" onClick={onLeave}>
            <LogOut size={15} />
            <span>Leave</span>
          </button>
        </div>
      </header>

      {/* Main Layout */}
      <div className="table-layout">
        <div className="table-main">
          {/* Opponents Row */}
          <div className="opponents-row">
            {opponents.map((opp) => {
              const isTurn =
                state.phase === 'PLAYING' && state.currentTurnPlayerId === opp.id;
              return (
                <div
                  key={opp.id}
                  className={[
                    'opponent-seat',
                    isTurn ? 'seat-active' : '',
                    opp.isEliminated ? 'seat-eliminated' : '',
                    !opp.isConnected ? 'seat-offline' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  <div className="opp-avatar">{opp.avatar}</div>
                  <div className="opp-info">
                    <div className="opp-name">
                      {opp.username}
                      {opp.isAdmin && <span className="admin-badge-sm">ADMIN</span>}
                      {opp.isBot && <span className="bot-badge-sm">BOT</span>}
                      {!opp.isConnected && <span className="opp-dc"> (DC)</span>}
                    </div>
                    <div className="opp-cards-meta">
                      {opp.isEliminated ? (
                        <span className="elim-badge">
                          <ShieldCheck size={13} /> Safe (#{opp.finishRank})
                        </span>
                      ) : (
                        <>
                          <Layers size={13} /> {opp.cardCount}{' '}
                          {opp.cardCount === 1 ? 'card' : 'cards'}
                        </>
                      )}
                    </div>
                  </div>
                  {isTurn && (
                    <div className="opp-timer-bar">
                      <div
                        className="opp-timer-fill"
                        style={{ width: `${timerPct}%` }}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Center Felt Table & Pile */}
          <div className="felt-center">
            <div className="pile-area">
              <div className="pile-stack">
                {state.pileCount === 0 ? (
                  <div className="pile-empty-slot">EMPTY</div>
                ) : (
                  <>
                    {Array.from({ length: Math.min(state.pileCount, 5) }).map((_, i) => (
                      <PlayingCard
                        key={i}
                        faceDown
                        small
                        style={{
                          position: 'absolute',
                          transform: `translate(${(i - 2) * 3}px, ${(i - 2) * -2}px) rotate(${(i - 2) * 4}deg)`,
                        }}
                      />
                    ))}
                    <span className="pile-count-badge">{state.pileCount}</span>
                  </>
                )}
              </div>

              <div className="pile-callout">
                <div className="pile-callout-label">
                  {state.lastPlay ? 'LAST ANNOUNCEMENT' : 'CENTER PILE'}
                </div>
                <div className="pile-callout-text">{lastPlayText}</div>
                {requiredRank !== null ? (
                  <div className="pot-locked-badge">
                    🔒 POT LOCKED: {formatRankLabel(requiredRank, 2).toUpperCase()} — play 1–3 cards as{' '}
                    <strong>{formatRankLabel(requiredRank, 2)}</strong> (lie if you don&apos;t have any!)
                  </div>
                ) : (
                  <div className="pot-new-badge">
                    ✨ NEW POT —{' '}
                    {isMyTurn ? 'Choose any rank to start!' : 'Waiting for leader to set pot...'}
                  </div>
                )}
                {state.phase === 'PLAYING' && state.turnDeadline && (
                  <div className={`turn-timer-pill ${remainingSec <= 7 ? 'timer-urgent' : ''}`}>
                    <Clock size={14} />
                    <span>{remainingSec}s</span>
                    <span>
                      {isMyTurn
                        ? 'Your turn!'
                        : `${
                            state.players.find((p) => p.id === state.currentTurnPlayerId)
                              ?.username ?? ''
                          }'s turn`}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Action Bar */}
          <div className="action-bar">
            <button
              type="button"
              className="btn-trombon"
              disabled={!state.canCallTrombon}
              onClick={onCallTrombon}
            >
              <Megaphone size={20} />
              <span>CALL TROMBON!</span>
            </button>

            <button
              type="button"
              className="btn-primary btn-play"
              disabled={!isMyTurn || selectedIds.length === 0 || myPlayer?.isEliminated}
              onClick={handlePlayClick}
            >
              <Send size={18} />
              <span>
                {requiredRank !== null && selectedIds.length > 0
                  ? `PLAY ${selectedIds.length} AS ${formatRankLabel(requiredRank, selectedIds.length).toUpperCase()}`
                  : `PLAY ${selectedIds.length > 0 ? `${selectedIds.length} ` : ''}CARD${selectedIds.length === 1 ? '' : 'S'}`}
              </span>
            </button>
          </div>

          {/* My Hand */}
          <div className={`my-hand-dock ${isMyTurn ? 'dock-active' : ''}`}>
            <div className="my-hand-header">
              <span>
                {myPlayer?.avatar} <strong>{myPlayer?.username}</strong> (You) —{' '}
                {myPlayer?.isEliminated ? (
                  <span className="elim-badge">
                    <ShieldCheck size={14} /> Safe (#{myPlayer.finishRank})
                  </span>
                ) : (
                  `${state.myHand.length} card${state.myHand.length === 1 ? '' : 's'}`
                )}
              </span>
              {isMyTurn && !myPlayer?.isEliminated && (
                <span className="turn-hint">
                  Select 1–3 cards ({selectedIds.length}/{MAX_CARDS_PER_PLAY})
                </span>
              )}
            </div>

            <div className="hand-cards-row">
              {state.myHand.length === 0 ? (
                <div className="hand-empty-msg">
                  {myPlayer?.isEliminated
                    ? 'You cleared your hand! Watching remaining players...'
                    : 'Waiting for opponent to accept or challenge your final play!'}
                </div>
              ) : (
                state.myHand.map((card) => (
                  <PlayingCard
                    key={card.id}
                    card={card}
                    selected={selectedIds.includes(card.id)}
                    disabled={!isMyTurn || myPlayer?.isEliminated}
                    onClick={() => toggleCard(card.id)}
                  />
                ))
              )}
            </div>
          </div>
        </div>

        <EventLog events={state.eventLog} />
      </div>

      {rankPickerOpen && (
        <RankPickerModal
          selectedCount={selectedIds.length}
          requiredRank={requiredRank}
          onSelect={handleConfirmRank}
          onClose={() => setRankPickerOpen(false)}
        />
      )}

      {state.phase === 'REVEALING' && state.reveal && (
        <ChallengeBanner reveal={state.reveal} />
      )}

      {burnToast && <BurnToast burn={burnToast} />}

      {state.phase === 'FINISHED' && (
        <VictoryScreen
          state={state}
          onPlayAgain={onPlayAgain}
          onMainMenu={onLeave}
        />
      )}
    </div>
  );
};
