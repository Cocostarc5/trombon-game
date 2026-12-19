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

type ModalType = 'none' | 'create' | 'join' | 'rules' | 'settings';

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
        connected={client.connected}
        onPlay={() => client.joinMatchmaking()}
        onPlayBots={() => void client.playWithBots(3)}
        onCreateRoom={() => setModal('create')}
        onJoinRoom={() => setModal('join')}
        onRandomMatch={() => client.joinMatchmaking()}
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
