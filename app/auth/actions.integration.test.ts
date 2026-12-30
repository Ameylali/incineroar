import { decodeJwt } from 'jose';
import { cookies } from 'next/headers';

import UserRepository from '@/src/db/models/user';
import { setupJwtKeys } from '@/src/test-utils/auth';
import { setupTestDatabase } from '@/src/test-utils/database';

import { signIn } from './actions';

jest.mock('next/headers', () => ({ cookies: jest.fn() }));
jest.mock('next/navigation', () => ({ redirect: jest.fn() }));

const password = 'a-test-password';

describe('signIn', () => {
  setupTestDatabase();
  setupJwtKeys();

  it('sets a protected cookie that expires with the token', async () => {
    jest.replaceProperty(process.env, 'NODE_ENV', 'production');
    const set = jest.fn();
    jest
      .mocked(cookies)
      .mockResolvedValue({ set } as unknown as Awaited<
        ReturnType<typeof cookies>
      >);
    await new UserRepository().create({ username: 'lyra', password });
    const formData = new FormData();
    formData.set('username', 'lyra');
    formData.set('password', password);

    await signIn(
      { success: false, data: { username: '', password } },
      formData,
    );

    const [name, jwt, options] = set.mock.calls[0] as [string, string, object];
    const { iat, exp } = decodeJwt(jwt);
    expect(name).toBe('jwt');
    expect(options).toEqual({
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      maxAge: exp! - iat!,
    });
  });
});
