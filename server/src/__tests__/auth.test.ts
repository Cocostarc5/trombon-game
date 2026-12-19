import { describe, expect, it } from 'vitest';
import { AccountStore, hashPassword, verifyPassword } from '../auth/AccountStore';

describe('AccountStore, Admin & Leaderboard', () => {
  it('hashes passwords securely and never matches wrong passwords', () => {
    const hashed = hashPassword('super-secret-123');
    expect(hashed).not.toContain('super-secret-123');
    expect(verifyPassword('super-secret-123', hashed)).toBe(true);
    expect(verifyPassword('wrong-password', hashed)).toBe(false);
  });

  it('seeds admin Robi, registers players, tracks leaderboard, and lets admin reset passwords', () => {
    const store = new AccountStore({ filePath: null });
    store.seedAdmin('Robi', 'test-admin-secret');

    const adminLogin = store.login('Robi', 'test-admin-secret');
    expect(adminLogin.ok).toBe(true);
    expect(adminLogin.user?.role).toBe('admin');
    expect(adminLogin.user?.username).toBe('Robi');

    // Duplicate registration of Robi is blocked (case-insensitive)
    expect(store.register('robi', '1234', '🎭').ok).toBe(false);

    // Register normal players
    const alice = store.register('Alice', 'alice123', '🦊');
    const bob = store.register('Bob', 'bob123', '🐺');
    expect(alice.ok).toBe(true);
    expect(bob.ok).toBe(true);

    // Guest cannot claim reserved username
    expect(store.isUsernameReserved('Robi')).toBe(true);
    expect(store.isUsernameReserved('Alice')).toBe(true);
    expect(store.isUsernameReserved('Alice', alice.token)).toBe(false);
    expect(store.isUsernameReserved('RandomGuest')).toBe(false);

    // Record game results -> bots ignored
    store.recordGameResult([
      { username: 'Alice', isWinner: true, burnedSets: 2, isBot: false },
      { username: 'Bob', isWinner: false, burnedSets: 1, isBot: false },
      { username: 'Bot Bluff', isWinner: false, burnedSets: 0, isBot: true },
    ]);

    const board = store.getLeaderboard();
    expect(board[0].username).toBe('Alice');
    expect(board[0].wins).toBe(1);
    expect(board[0].winRate).toBe(100);
    expect(board.find((e) => e.username === 'Bot Bluff')).toBeUndefined();

    // Non-admin cannot access admin endpoints
    expect(store.adminListUsers(alice.token!).ok).toBe(false);
    expect(store.adminResetPassword(alice.token!, 'Bob', 'hacked').ok).toBe(false);

    // Admin Robi can list users & reset Bob's password
    const usersList = store.adminListUsers(adminLogin.token!);
    expect(usersList.ok).toBe(true);
    expect(usersList.users?.length).toBe(3);

    expect(store.adminResetPassword(adminLogin.token!, 'Bob', 'newbob999').ok).toBe(true);
    expect(store.login('Bob', 'bob123').ok).toBe(false);
    expect(store.login('Bob', 'newbob999').ok).toBe(true);
  });
});
