import { NextRequest } from 'next/server';

import UserRepository from '@/src/db/models/user';
import { setupJwtKeys } from '@/src/test-utils/auth';
import { setupTestDatabase } from '@/src/test-utils/database';

import { POST } from './route';

const password = 'a-test-password';

const signIn = (body: unknown) =>
  POST(
    new NextRequest('http://localhost/api/auth', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  );

describe('POST /api/auth', () => {
  setupTestDatabase();
  setupJwtKeys();

  beforeAll(async () => {
    await new UserRepository().create({ username: 'Lyra', password });
  });

  it('returns a token', async () => {
    const response = await signIn({ username: 'lyra', password });

    expect(response.status).toBe(200);
    expect(await response.json()).toHaveProperty('jwt');
  });

  it.each([
    null,
    { username: 'Lyra' },
    { username: ['Lyra'], password },
    { username: 'Lyra', password: { $ne: '' } },
  ])('rejects %j as credentials', async (body) => {
    expect((await signIn(body)).status).toBe(400);
  });
});
