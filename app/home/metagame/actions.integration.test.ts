import { cookies } from 'next/headers';

import TournamentRepository from '@/src/db/models/tournament';
import UserRepository from '@/src/db/models/user';
import { cookieStoreFor, setupJwtKeys } from '@/src/test-utils/auth';
import { setupTestDatabase } from '@/src/test-utils/database';

import { createTournament } from './actions';

jest.mock('next/headers', () => ({ cookies: jest.fn() }));

describe('createTournament', () => {
  setupTestDatabase();
  setupJwtKeys();

  it('is only allowed for admins', async () => {
    const { id } = await new UserRepository().create({
      username: 'player',
      password: 'a-test-password',
    });
    jest
      .mocked(cookies)
      .mockResolvedValue(
        await cookieStoreFor({ id, username: 'player', role: 'user' }),
      );
    const form = new FormData();
    form.set('name', 'Fake regional');
    form.set('season', '2025');
    form.set('format', 'Regulation I');
    form.set('source', 'pokedata');
    form.set('data', '[]');

    const result = await createTournament(
      { success: false, data: {} as never },
      form,
    );

    expect(result).toMatchObject({ success: false, error: 'Unauthorized' });
    expect((await new TournamentRepository().getAll()).totalItems).toBe(0);
  });
});
