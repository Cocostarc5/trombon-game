import { AVATAR_PRESETS } from '@trombon/shared';

export interface StoredProfile {
  sessionToken: string | null;
  authToken: string | null;
  username: string;
  avatar: string;
  soundEnabled: boolean;
  soundVolume: number;
  musicVolume: number;
  musicMuted: boolean;
}

const KEYS = {
  sessionToken: 'trombon_session_token',
  authToken: 'trombon_auth_token',
  username: 'trombon_username',
  avatar: 'trombon_avatar',
  soundEnabled: 'trombon_sound_enabled',
  soundVolume: 'trombon_sound_volume',
  musicVolume: 'trombon_music_volume',
  musicMuted: 'trombon_music_muted',
};

function safeGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // ignore storage quota / privacy mode errors
  }
}

export function loadProfile(): StoredProfile {
  const randomSuffix = Math.floor(100 + Math.random() * 900);
  const storedAvatar = safeGet(KEYS.avatar);
  const validAvatar =
    storedAvatar && (AVATAR_PRESETS as readonly string[]).includes(storedAvatar)
      ? storedAvatar
      : AVATAR_PRESETS[Math.floor(Math.random() * AVATAR_PRESETS.length)];

  const rawVol = Number(safeGet(KEYS.soundVolume));
  const soundVolume = Number.isFinite(rawVol) && rawVol >= 0 && rawVol <= 1 ? rawVol : 0.65;
  const rawMusicVol = Number(safeGet(KEYS.musicVolume));
  const musicVolume =
    safeGet(KEYS.musicVolume) !== null && Number.isFinite(rawMusicVol) && rawMusicVol >= 0 && rawMusicVol <= 1
      ? rawMusicVol
      : 0.4;

  return {
    sessionToken: safeGet(KEYS.sessionToken),
    authToken: safeGet(KEYS.authToken),
    username: safeGet(KEYS.username) || `Player${randomSuffix}`,
    avatar: validAvatar,
    soundEnabled: safeGet(KEYS.soundEnabled) !== 'false',
    soundVolume,
    musicVolume,
    musicMuted: safeGet(KEYS.musicMuted) === 'true',
  };
}

export function saveSessionToken(token: string): void {
  safeSet(KEYS.sessionToken, token);
}

export function saveAuthToken(token: string | null): void {
  try {
    if (token) {
      window.localStorage.setItem(KEYS.authToken, token);
    } else {
      window.localStorage.removeItem(KEYS.authToken);
    }
  } catch {
    // ignore storage errors
  }
}

export function saveProfile(partial: Partial<StoredProfile>): void {
  if (partial.sessionToken !== undefined && partial.sessionToken !== null) {
    safeSet(KEYS.sessionToken, partial.sessionToken);
  }
  if (partial.authToken !== undefined) {
    saveAuthToken(partial.authToken);
  }
  if (partial.username !== undefined) safeSet(KEYS.username, partial.username);
  if (partial.avatar !== undefined) safeSet(KEYS.avatar, partial.avatar);
  if (partial.soundEnabled !== undefined) {
    safeSet(KEYS.soundEnabled, String(partial.soundEnabled));
  }
  if (partial.soundVolume !== undefined) {
    safeSet(KEYS.soundVolume, String(partial.soundVolume));
  }
  if (partial.musicVolume !== undefined) {
    safeSet(KEYS.musicVolume, String(partial.musicVolume));
  }
  if (partial.musicMuted !== undefined) {
    safeSet(KEYS.musicMuted, String(partial.musicMuted));
  }
}
