import { cookies } from 'next/headers';

import UserRepository from '@/src/db/models/user';
import { cookieStoreFor, setupJwtKeys } from '@/src/test-utils/auth';
import { setupTestDatabase } from '@/src/test-utils/database';

import { changePassword } from './actions';

jest.mock('next/headers', () => ({ cookies: jest.fn() }));

const password = 'a-test-password';
const EMPTY = { currentPassword: '', newPassword: '' };

const submit = (currentPassword: string, newPassword: string) => {
  const form = new FormData();
  form.set('currentPassword', currentPassword);
  form.set('newPassword', newPassword);
  return changePassword({ success: false, data: EMPTY }, form);
};

describe('changePassword', () => {
  setupTestDatabase();
  setupJwtKeys();

  const signIn = async (username: string) => {
    const { id } = await new UserRepository().create({ username, password });
    jest
      .mocked(cookies)
      .mockResolvedValue(await cookieStoreFor({ id, username, role: 'user' }));
    return id;
  };

  it('changes the password of the signed-in user', async () => {
    const id = await signIn('Rosa');

    expect(await submit(password, 'a-new-password')).toEqual({
      success: true,
    });
    expect(
      await new UserRepository().exists({
        username: 'Rosa',
        password: 'a-new-password',
      }),
    ).toMatchObject({ id });
  });

  it('keeps the password when the current one is wrong, without echoing it', async () => {
    await signIn('Nate');

    expect(await submit('not-my-password', 'a-new-password')).toEqual({
      success: false,
      data: EMPTY,
      errors: {
        currentPassword: { errors: ['Current password is incorrect'] },
      },
    });
    expect(
      await new UserRepository().exists({ username: 'Nate', password }),
    ).toBeDefined();
  });

  it('validates the new password like sign-up does', async () => {
    await signIn('Hugh');

    expect(await submit(password, '123')).toEqual({
      success: false,
      data: EMPTY,
      errors: {
        newPassword: { errors: ['Password must be at least 6 characters'] },
      },
    });
  });

  it('needs a session', async () => {
    jest
      .mocked(cookies)
      .mockResolvedValue({ get: () => undefined } as unknown as Awaited<
        ReturnType<typeof cookies>
      >);

    expect(await submit(password, 'a-new-password')).toMatchObject({
      success: false,
      error: 'Could not change the password. Try again later',
    });
  });
});
