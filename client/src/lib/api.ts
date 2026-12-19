import { AdminUserSummary, AuthUser, LeaderboardEntry } from '@trombon/shared';

const BASE_URL = (import.meta.env.VITE_SERVER_URL ?? '').trim().replace(/\/+$/, '');

async function request<T>(
  path: string,
  options: RequestInit = {},
  authToken?: string | null
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) ?? {}),
  };
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers,
  });

  const data = (await res.json()) as T & { ok?: boolean; error?: string };
  if (!res.ok || data.ok === false) {
    throw new Error(data.error ?? `Request failed (${res.status})`);
  }
  return data;
}

export async function apiRegister(
  username: string,
  password: string,
  avatar: string
): Promise<{ token: string; user: AuthUser }> {
  const res = await request<{ ok: true; token: string; user: AuthUser }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ username, password, avatar }),
  });
  return { token: res.token, user: res.user };
}

export async function apiLogin(
  username: string,
  password: string
): Promise<{ token: string; user: AuthUser }> {
  const res = await request<{ ok: true; token: string; user: AuthUser }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
  return { token: res.token, user: res.user };
}

export async function apiMe(authToken: string): Promise<AuthUser> {
  const res = await request<{ ok: true; user: AuthUser }>('/api/auth/me', {}, authToken);
  return res.user;
}

export async function apiGetLeaderboard(): Promise<LeaderboardEntry[]> {
  const res = await request<{ ok: true; entries: LeaderboardEntry[] }>('/api/leaderboard');
  return res.entries;
}

export async function apiAdminListUsers(authToken: string): Promise<AdminUserSummary[]> {
  const res = await request<{ ok: true; users: AdminUserSummary[] }>(
    '/api/admin/users',
    {},
    authToken
  );
  return res.users;
}

export async function apiAdminResetPassword(
  authToken: string,
  username: string,
  newPassword: string
): Promise<void> {
  await request<{ ok: true }>(
    '/api/admin/reset-password',
    {
      method: 'POST',
      body: JSON.stringify({ username, newPassword }),
    },
    authToken
  );
}

export async function apiAdminDeleteUser(
  authToken: string,
  username: string
): Promise<void> {
  await request<{ ok: true }>(
    `/api/admin/users/${encodeURIComponent(username)}`,
    {
      method: 'DELETE',
    },
    authToken
  );
}
