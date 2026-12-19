import React, { useState } from 'react';
import { AlertCircle, X } from 'lucide-react';
import { useGameClient } from './hooks/useGameClient';
import { MainMenu } from './components/MainMenu';
import { HowToPlayModal } from './components/HowToPlayModal';
import { SettingsModal } from './components/SettingsModal';
import { CreateRoomModal } from './components/CreateRoomModal';
import { JoinRoomModal } from './components/JoinRoomModal';
import { MatchmakingModal } from './components/MatchmakingModal';
import { RoomLobby } from './components/RoomLobby';
import { GameTable } from './components/GameTable';
import { AuthModal } from './components/AuthModal';
import { LeaderboardModal } from './components/LeaderboardModal';
import { AdminModal } from './components/AdminModal';
import { MusicPlayer } from './components/MusicPlayer';

type ModalType = 'none' | 'create' | 'join' | 'rules' | 'settings' | 'auth' | 'leaderboard' | 'admin';

export const App: React.FC = () => {
  const client = useGameClient();
  const [modal, setModal] = useState<ModalType>('none');

  const renderContent = () => {
    if (client.roomState) {
      if (client.roomState.phase === 'WAITING') {
        return (
          <RoomLobby
            state={client.roomState}
            onStart={client.startGame}
            onLeave={client.leaveRoom}
            onAddBot={client.addBot}
            onRemoveBot={client.removeBot}
          />
        );
      }

      return (
        <GameTable
          state={client.roomState}
          burnToast={client.burnToast}
          soundEnabled={client.profile.soundEnabled}
          onToggleSound={() =>
            client.updateProfile({ soundEnabled: !client.profile.soundEnabled })
          }
          onPlayCards={client.playCards}
          onCallTrombon={client.callTrombon}
          onPlayAgain={client.startGame}
          onLeave={client.leaveRoom}
        />
      );
    }

    return (
      <MainMenu
        profile={client.profile}
        authUser={client.authUser}
        connected={client.connected}
        onPlay={() => client.joinMatchmaking()}
        onPlayBots={() => void client.playWithBots(3)}
        onCreateRoom={() => setModal('create')}
        onJoinRoom={() => setModal('join')}
        onRandomMatch={() => client.joinMatchmaking()}
        onLeaderboard={() => setModal('leaderboard')}
        onAuth={() => setModal('auth')}
        onAdmin={() => setModal('admin')}
        onHowToPlay={() => setModal('rules')}
        onSettings={() => setModal('settings')}
      />
    );
  };

  return (
    <div className="app-root">
      {renderContent()}

      {modal === 'create' && (
        <CreateRoomModal
          onCreate={client.createRoom}
          onClose={() => setModal('none')}
        />
      )}

      {modal === 'join' && (
        <JoinRoomModal onJoin={client.joinRoom} onClose={() => setModal('none')} />
      )}

      {modal === 'rules' && <HowToPlayModal onClose={() => setModal('none')} />}

      {modal === 'settings' && (
        <SettingsModal
          profile={client.profile}
          onSave={client.updateProfile}
          onClose={() => setModal('none')}
        />
      )}

      {modal === 'auth' && (
        <AuthModal
          currentUser={client.authUser}
          defaultAvatar={client.profile.avatar}
          onAuthSuccess={client.handleAuthSuccess}
          onLogout={client.handleLogout}
          onClose={() => setModal('none')}
        />
      )}

      {modal === 'leaderboard' && (
        <LeaderboardModal onClose={() => setModal('none')} />
      )}

      {modal === 'admin' && client.authUser?.role === 'admin' && client.profile.authToken && (
        <AdminModal
          authToken={client.profile.authToken}
          adminUsername={client.authUser.username}
          onClose={() => setModal('none')}
        />
      )}

      <MusicPlayer
        volume={client.profile.musicVolume}
        muted={client.profile.musicMuted}
        onVolumeChange={(v) =>
          client.updateProfile({ musicVolume: v, musicMuted: v === 0 })
        }
        onToggleMute={() =>
          client.updateProfile({ musicMuted: !client.profile.musicMuted })
        }
      />

      {client.matchmaking.inQueue && (
        <MatchmakingModal
          status={client.matchmaking}
          onCancel={client.leaveMatchmaking}
        />
      )}

      {client.errorToast && (
        <div className="error-toast" role="alert">
          <AlertCircle size={18} />
          <span>{client.errorToast}</span>
          <button
            type="button"
            className="toast-close"
            onClick={client.dismissError}
            aria-label="Dismiss error"
          >
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  );
};

export default App;
