import { importPKCS8, SignJWT } from 'jose';
import { cookies } from 'next/headers';
import { NextRequest } from 'next/server';

import AuthService from '@/src/services/auth';
import { setupJwtKeys } from '@/src/test-utils/auth';

import { UnauthenticatedError, verifyUserAuth } from './auth';

jest.mock('next/headers', () => ({ cookies: jest.fn() }));

const user = { id: 'user-id', username: 'lyra', role: 'user' as const };

const verifyHeader = (authorization: string) =>
  verifyUserAuth(
    new NextRequest('http://localhost/api/user/me', {
      headers: { authorization },
    }),
  );

describe('verifyUserAuth', () => {
  setupJwtKeys();

  beforeEach(() => {
    jest.mocked(cookies).mockResolvedValue({
      get: () => undefined,
    } as unknown as Awaited<ReturnType<typeof cookies>>);
  });

  it('only reads Bearer tokens from the authorization header', async () => {
    const jwt = await new AuthService().createUserJwt(user);

    await expect(verifyHeader(`Bearer ${jwt}`)).resolves.toMatchObject(user);
    await expect(verifyHeader(`Token: ${jwt}`)).rejects.toThrow(
      UnauthenticatedError,
    );
  });

  it('treats an expired token as not authenticated', async () => {
    const jwt = await new SignJWT({ user })
      .setProtectedHeader({ alg: 'RS256' })
      .setIssuer('INCINEROAR')
      .setAudience('INCINEROAR')
      .setExpirationTime('-1m')
      .sign(await importPKCS8(process.env.JWT_PRIVATE_KEY!, 'RS256'));

    await expect(verifyHeader(`Bearer ${jwt}`)).rejects.toThrow(
      UnauthenticatedError,
    );
  });
});
