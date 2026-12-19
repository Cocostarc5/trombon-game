import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AuthUser,
  BurnEventPayload,
  ClientRoomState,
  GameConfig,
  MIN_PLAYERS,
  MatchmakingStatusPayload,
  NormalRank,
  SessionInitPayload,
  SocketResponse,
} from '@trombon/shared';
import { getSocket } from '../lib/socket';
import { sound } from '../lib/sound';
import { apiMe } from '../lib/api';
import { StoredProfile, loadProfile, saveAuthToken, saveProfile, saveSessionToken } from '../lib/storage';

export function useGameClient() {
  const [profile, setProfile] = useState<StoredProfile>(() => loadProfile());
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [connected, setConnected] = useState(false);
  const [sessionReady, setSessionReady] = useState(false);
  const [roomState, setRoomState] = useState<ClientRoomState | null>(null);
  const [matchmaking, setMatchmaking] = useState<MatchmakingStatusPayload>({
    inQueue: false,
    queueCount: 0,
    requiredPlayers: MIN_PLAYERS,
  });
  const [errorToast, setErrorToast] = useState<string | null>(null);
  const [burnToast, setBurnToast] = useState<BurnEventPayload | null>(null);

  const lastPhaseRef = useRef<string | null>(null);
  const errorTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const burnTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showError = useCallback((msg: string) => {
    setErrorToast(msg);
    if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
    errorTimerRef.current = setTimeout(() => setErrorToast(null), 4000);
  }, []);

  useEffect(() => {
    sound.configure(profile.soundEnabled, profile.soundVolume);
  }, [profile.soundEnabled, profile.soundVolume]);

  useEffect(() => {
    const token = profile.authToken;
    if (!token) {
      setAuthUser(null);
      return;
    }
    let cancelled = false;
    apiMe(token)
      .then((user) => {
        if (!cancelled) {
          setAuthUser(user);
          setProfile((prev) => ({
            ...prev,
            username: user.username,
            avatar: user.avatar,
          }));
        }
      })
      .catch(() => {
        if (!cancelled) {
          saveAuthToken(null);
          setAuthUser(null);
          setProfile((prev) => ({ ...prev, authToken: null }));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [profile.authToken]);

  useEffect(() => {
    const socket = getSocket();

    const initSession = () => {
      const currentProfile = loadProfile();
      socket.emit(
        'session:init',
        {
          sessionToken: currentProfile.sessionToken ?? undefined,
          authToken: currentProfile.authToken ?? undefined,
          username: currentProfile.username,
          avatar: currentProfile.avatar,
        },
        (res: SocketResponse<SessionInitPayload>) => {
          if (res.ok && res.data) {
            saveSessionToken(res.data.sessionToken);
            setProfile((prev) => ({
              ...prev,
              sessionToken: res.data!.sessionToken,
              username: res.data!.username,
              avatar: res.data!.avatar,
            }));
            setSessionReady(true);
          }
        }
      );
    };

    const onConnect = () => {
      setConnected(true);
      initSession();
    };

    const onDisconnect = () => {
      setConnected(false);
    };

    const onRoomState = (state: ClientRoomState) => {
      const prevPhase = lastPhaseRef.current;
      lastPhaseRef.current = state.phase;

      if (state.phase === 'REVEALING' && prevPhase !== 'REVEALING' && state.reveal) {
        sound.trombonCall();
        setTimeout(() => {
          if (state.reveal?.wasBluff) {
            sound.bluffCaught();
          } else {
            sound.truthPenalty();
          }
        }, 480);
      } else if (state.phase === 'FINISHED' && prevPhase !== 'FINISHED') {
        sound.victory();
      } else if (state.phase === 'PLAYING' && prevPhase === 'WAITING') {
        sound.notification();
      }

      setRoomState(state);
      if (state.code) {
        setMatchmaking((prev) => ({ ...prev, inQueue: false }));
      }
    };

    const onBurn = (payload: BurnEventPayload) => {
      sound.burn();
      setBurnToast(payload);
      if (burnTimerRef.current) clearTimeout(burnTimerRef.current);
      burnTimerRef.current = setTimeout(() => setBurnToast(null), 3500);
    };

    const onMatchmakingStatus = (status: MatchmakingStatusPayload) => {
      setMatchmaking(status);
    };

    const onMatchmakingMatched = () => {
      sound.notification();
      setMatchmaking({
        inQueue: false,
        queueCount: 0,
        requiredPlayers: MIN_PLAYERS,
      });
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('room:state', onRoomState);
    socket.on('game:burn', onBurn);
    socket.on('matchmaking:status', onMatchmakingStatus);
    socket.on('matchmaking:matched', onMatchmakingMatched);

    if (socket.connected) {
      onConnect();
    }

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('room:state', onRoomState);
      socket.off('game:burn', onBurn);
      socket.off('matchmaking:status', onMatchmakingStatus);
      socket.off('matchmaking:matched', onMatchmakingMatched);
      if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
      if (burnTimerRef.current) clearTimeout(burnTimerRef.current);
    };
  }, []);

  const updateProfile = useCallback(
    (updates: Partial<StoredProfile>) => {
      const next = { ...profile, ...updates };
      setProfile(next);
      saveProfile(updates);
      sound.configure(next.soundEnabled, next.soundVolume);

      if (updates.username !== undefined || updates.avatar !== undefined) {
        getSocket().emit(
          'profile:update',
          { username: next.username, avatar: next.avatar },
          (res: SocketResponse<{ username: string; avatar: string }>) => {
            if (!res.ok && res.error) showError(res.error);
          }
        );
      }
    },
    [profile, showError]
  );

  const createRoom = useCallback(
    (isPrivate: boolean, config?: Partial<GameConfig>): Promise<boolean> => {
      return new Promise((resolve) => {
        getSocket().emit(
          'room:create',
          { isPrivate, config },
          (res: SocketResponse<{ code: string }>) => {
            if (!res.ok) {
              showError(res.error ?? 'Failed to create room.');
              resolve(false);
              return;
            }
            sound.notification();
            resolve(true);
          }
        );
      });
    },
    [showError]
  );

  const joinRoom = useCallback(
    (code: string): Promise<boolean> => {
      return new Promise((resolve) => {
        getSocket().emit('room:join', { code }, (res: SocketResponse<{ code: string }>) => {
          if (!res.ok) {
            showError(res.error ?? 'Could not join room.');
            resolve(false);
            return;
          }
          sound.notification();
          resolve(true);
        });
      });
    },
    [showError]
  );

  const leaveRoom = useCallback(() => {
    getSocket().emit('room:leave', () => {
      setRoomState(null);
      lastPhaseRef.current = null;
    });
  }, []);

  const startGame = useCallback(() => {
    getSocket().emit('game:start', (res: SocketResponse) => {
      if (!res.ok) {
        showError(res.error ?? 'Could not start game.');
      }
    });
  }, [showError]);

  const playCards = useCallback(
    (cardIds: string[], declaredRank: NormalRank): Promise<boolean> => {
      return new Promise((resolve) => {
        getSocket().emit('game:play', { cardIds, declaredRank }, (res: SocketResponse) => {
          if (!res.ok) {
            showError(res.error ?? 'Invalid play.');
            resolve(false);
            return;
          }
          sound.cardPlay();
          resolve(true);
        });
      });
    },
    [showError]
  );

  const callTrombon = useCallback(() => {
    getSocket().emit('game:trombon', (res: SocketResponse) => {
      if (!res.ok) {
        showError(res.error ?? 'Cannot call TROMBON right now.');
      }
    });
  }, [showError]);

  const joinMatchmaking = useCallback(() => {
    getSocket().emit('matchmaking:join', (res: SocketResponse<MatchmakingStatusPayload>) => {
      if (!res.ok) {
        showError(res.error ?? 'Could not join matchmaking.');
        return;
      }
      if (res.data) setMatchmaking(res.data);
    });
  }, [showError]);

  const leaveMatchmaking = useCallback(() => {
    getSocket().emit('matchmaking:leave', () => {
      setMatchmaking((prev) => ({ ...prev, inQueue: false }));
    });
  }, []);

  const playWithBots = useCallback(
    (botCount = 3): Promise<boolean> => {
      return new Promise((resolve) => {
        getSocket().emit(
          'room:play_bots',
          { botCount },
          (res: SocketResponse<{ code: string }>) => {
            if (!res.ok) {
              showError(res.error ?? 'Could not start bot game.');
              resolve(false);
              return;
            }
            sound.notification();
            resolve(true);
          }
        );
      });
    },
    [showError]
  );

  const addBot = useCallback(() => {
    getSocket().emit('room:add_bot', (res: SocketResponse<{ botId?: string }>) => {
      if (!res.ok) {
        showError(res.error ?? 'Could not add bot.');
      } else {
        sound.cardSelect();
      }
    });
  }, [showError]);

  const removeBot = useCallback(
    (botId: string) => {
      getSocket().emit('room:remove_bot', { botId }, (res: SocketResponse) => {
        if (!res.ok) {
          showError(res.error ?? 'Could not remove bot.');
        }
      });
    },
    [showError]
  );

  const handleAuthSuccess = useCallback((token: string, user: AuthUser) => {
    saveAuthToken(token);
    saveProfile({ username: user.username, avatar: user.avatar, authToken: token });
    setAuthUser(user);
    setProfile((prev) => ({
      ...prev,
      authToken: token,
      username: user.username,
      avatar: user.avatar,
    }));
    const current = loadProfile();
    getSocket().emit('session:init', {
      sessionToken: current.sessionToken ?? undefined,
      authToken: token,
      username: user.username,
      avatar: user.avatar,
    });
    sound.notification();
  }, []);

  const handleLogout = useCallback(() => {
    saveAuthToken(null);
    setAuthUser(null);
    setProfile((prev) => ({ ...prev, authToken: null }));
    const current = loadProfile();
    getSocket().emit('session:init', {
      sessionToken: current.sessionToken ?? undefined,
      username: current.username,
      avatar: current.avatar,
    });
  }, []);

  return {
    profile,
    authUser,
    connected,
    sessionReady,
    roomState,
    matchmaking,
    errorToast,
    burnToast,
    dismissError: () => setErrorToast(null),
    updateProfile,
    handleAuthSuccess,
    handleLogout,
    createRoom,
    joinRoom,
    leaveRoom,
    startGame,
    playCards,
    callTrombon,
    joinMatchmaking,
    leaveMatchmaking,
    playWithBots,
    addBot,
    removeBot,
  };
}
