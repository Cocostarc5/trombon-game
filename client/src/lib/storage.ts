import { AVATAR_PRESETS } from '@trombon/shared';

export interface StoredProfile {
  sessionToken: string | null;
  username: string;
  avatar: string;
  soundEnabled: boolean;
  soundVolume: number;
}

const KEYS = {
  sessionToken: 'trombon_session_token',
  username: 'trombon_username',
  avatar: 'trombon_avatar',
  soundEnabled: 'trombon_sound_enabled',
  soundVolume: 'trombon_sound_volume',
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

  return {
    sessionToken: safeGet(KEYS.sessionToken),
    username: safeGet(KEYS.username) || `Player${randomSuffix}`,
    avatar: validAvatar,
    soundEnabled: safeGet(KEYS.soundEnabled) !== 'false',
    soundVolume,
  };
}

export function saveSessionToken(token: string): void {
  safeSet(KEYS.sessionToken, token);
}

export function saveProfile(partial: Partial<StoredProfile>): void {
  if (partial.sessionToken !== undefined && partial.sessionToken !== null) {
    safeSet(KEYS.sessionToken, partial.sessionToken);
  }
  if (partial.username !== undefined) safeSet(KEYS.username, partial.username);
  if (partial.avatar !== undefined) safeSet(KEYS.avatar, partial.avatar);
  if (partial.soundEnabled !== undefined) {
    safeSet(KEYS.soundEnabled, String(partial.soundEnabled));
  }
  if (partial.soundVolume !== undefined) {
    safeSet(KEYS.soundVolume, String(partial.soundVolume));
  }
}
