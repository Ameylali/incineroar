import UserRepository from '@/src/db/models/user';
import { callRoute, createAccount } from '@/src/test-utils/api';
import { setupJwtKeys } from '@/src/test-utils/auth';
import { setupTestDatabase } from '@/src/test-utils/database';

import { GET as getMe } from '../route';
import { PUT } from './route';

// no session cookie, so the route reads the Authorization header
jest.mock('next/headers', () => ({
  cookies: () => Promise.resolve({ get: () => undefined }),
}));

// createAccount signs up with this password
const password = 'a-test-password';

describe('PUT /api/user/me/password', () => {
  setupTestDatabase();
  setupJwtKeys();

  const put = (token: string, body: unknown) =>
    callRoute({ handler: PUT, method: 'PUT', body }, token);

  it('changes the password, and only the returned token stays valid', async () => {
    const { id, token } = await createAccount('cheren');

    const response = await put(token, {
      currentPassword: password,
      newPassword: 'a-new-password',
    });

    expect(response.status).toBe(200);
    const { jwt } = (await response.json()) as { jwt: string };
    expect(
      await new UserRepository().exists({
        username: 'cheren',
        password: 'a-new-password',
      }),
    ).toMatchObject({ account: { id } });
    const me = (bearer: string) => callRoute({ handler: getMe }, bearer);
    expect((await me(token)).status).toBe(401);
    expect(await (await me(jwt)).json()).toMatchObject({
      user: { id, username: 'cheren' },
    });
  });

  it('answers 403 when the current password is wrong', async () => {
    const { token } = await createAccount('bianca');

    const response = await put(token, {
      currentPassword: 'not-my-password',
      newPassword: 'a-new-password',
    });

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      message: 'Current password is incorrect',
    });
  });

  it.each([
    [
      'a short new password',
      'alder',
      { currentPassword: password, newPassword: '1' },
    ],
    ['no current password', 'iris', { newPassword: 'a-new-password' }],
    ['no body', 'drayden', undefined],
  ])('answers 400 to %s', async (_case, username, body) => {
    const { token } = await createAccount(username);

    expect((await put(token, body)).status).toBe(400);
  });
});
