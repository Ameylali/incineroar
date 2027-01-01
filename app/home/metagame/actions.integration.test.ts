import { revalidateTag } from 'next/cache';
import { cookies } from 'next/headers';

import TournamentRepository from '@/src/db/models/tournament';
import UserRepository from '@/src/db/models/user';
import { cookieStoreFor, setupJwtKeys } from '@/src/test-utils/auth';
import { setupTestDatabase } from '@/src/test-utils/database';

import { createTournament } from './actions';

jest.mock('next/headers', () => ({ cookies: jest.fn() }));
jest.mock('next/cache', () => ({ revalidateTag: jest.fn() }));

describe('createTournament', () => {
  setupTestDatabase();
  setupJwtKeys();

  const signIn = async (username: string, role: 'user' | 'admin') => {
    const { id } = await new UserRepository().create(
      { username, password: 'a-test-password' },
      role,
    );
    jest
      .mocked(cookies)
      .mockResolvedValue(await cookieStoreFor({ id, username, role }));
  };
  const addTournament = () => {
    const form = new FormData();
    form.set('name', 'Regional');
    form.set('season', '2025');
    form.set('format', 'Regulation I');
    form.set('source', 'pokedata');
    form.set('data', '[]');
    return createTournament({ success: false, data: {} as never }, form);
  };

  it('is only allowed for admins', async () => {
    await signIn('player', 'user');

    expect(await addTournament()).toMatchObject({
      success: false,
      error: 'Unauthorized',
    });
    expect((await new TournamentRepository().getAll()).totalItems).toBe(0);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("expires the cached tournament reads once it's added", async () => {
    await signIn('admin', 'admin');

    expect(await addTournament()).toEqual({ success: true });
    expect((await new TournamentRepository().getAll()).totalItems).toBe(1);
    expect(revalidateTag).toHaveBeenCalledWith('tournaments', { expire: 0 });
  });
});
