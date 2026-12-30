/**
 * @jest-environment node
 */
import { cookies } from 'next/headers';
import { NextRequest } from 'next/server';

import {
  authenticateUser,
  setSessionCookie,
  UnauthenticatedError,
  UnauthorizedError,
  verifySessionToken,
  verifyUserAuth,
} from './auth';

const account = { id: 'user-1', username: 'hilda', role: 'user' as const };
const mockVerifyUserJwt = jest.fn();
const mockFindSession = jest.fn();
const mockExists = jest.fn();
const mockCreateUserJwt = jest.fn();

jest.mock('next/headers', () => ({ cookies: jest.fn() }));
jest.mock('../db/DBConnection', () => ({
  __esModule: true,
  default: { connect: jest.fn() },
}));
jest.mock('../db/models/user', () => ({
  __esModule: true,
  default: class {
    findSession = mockFindSession;
    exists = mockExists;
  },
}));
// jose only ships ES modules
jest.mock('jose/errors', () => ({
  JOSEError: class JOSEError extends Error {},
}));
jest.mock('../services/auth', () => ({
  __esModule: true,
  TOKEN_LIFETIME_SECONDS: 604800,
  default: class {
    verifyUserJwt = mockVerifyUserJwt;
    createUserJwt = mockCreateUserJwt;
  },
}));

type CookieStore = Awaited<ReturnType<typeof cookies>>;
const set = jest.fn();

beforeEach(() => {
  jest.mocked(cookies).mockResolvedValue({
    get: () => ({ name: 'jwt', value: 'a-token' }),
    set,
  } as unknown as CookieStore);
});

describe('verifySessionToken', () => {
  const request = (authorization: string) =>
    new NextRequest('http://localhost/api', { headers: { authorization } });

  beforeEach(() => {
    jest.mocked(cookies).mockResolvedValue({
      get: () => undefined,
    } as unknown as CookieStore);
    mockVerifyUserJwt.mockResolvedValue({ verified: true, user: account });
  });

  it('reads a Bearer token when there is no session cookie', async () => {
    await expect(
      verifySessionToken(request('Bearer api-token')),
    ).resolves.toEqual(account);
    expect(mockVerifyUserJwt).toHaveBeenCalledWith('api-token');
  });

  it('needs a token', async () => {
    await expect(verifySessionToken(request('api-token'))).rejects.toThrow(
      UnauthenticatedError,
    );
  });

  it('rejects a token that does not verify', async () => {
    mockVerifyUserJwt.mockResolvedValue({ verified: false });

    await expect(verifySessionToken(request('Bearer forged'))).rejects.toThrow(
      UnauthorizedError,
    );
  });
});

describe('authenticateUser', () => {
  const credentials = { username: 'hilda', password: 'a-password' };

  it('signs the account in with the stamp of its password', async () => {
    mockExists.mockResolvedValue({ account, stamp: 'stamp' });
    mockCreateUserJwt.mockResolvedValue('a-token');

    await expect(authenticateUser(credentials)).resolves.toBe('a-token');
    expect(mockCreateUserJwt).toHaveBeenCalledWith(account, 'stamp');
  });

  it('rejects wrong credentials', async () => {
    mockExists.mockResolvedValue(undefined);

    await expect(authenticateUser(credentials)).rejects.toThrow(
      UnauthorizedError,
    );
  });
});

describe('verifyUserAuth', () => {
  it.each([
    ['the password stamp changed', 'old-stamp'],
    ['the token has no stamp', undefined],
  ])('rejects the session when %s', async (_case, stamp) => {
    mockVerifyUserJwt.mockResolvedValue({
      verified: true,
      user: account,
      stamp,
    });
    mockFindSession.mockResolvedValue({ account, stamp: 'new-stamp' });

    await expect(verifyUserAuth()).rejects.toThrow(UnauthenticatedError);
  });

  it('returns the stored account when the stamps match', async () => {
    mockVerifyUserJwt.mockResolvedValue({
      verified: true,
      user: { ...account, role: 'admin' },
      stamp: 'stamp',
    });
    mockFindSession.mockResolvedValue({ account, stamp: 'stamp' });

    await expect(verifyUserAuth()).resolves.toEqual(account);
    expect(mockFindSession).toHaveBeenCalledWith('user-1');
  });
});

describe('setSessionCookie', () => {
  const environment = process.env.NODE_ENV;
  const setEnvironment = (value: string | undefined) => {
    (process.env as Record<string, string | undefined>).NODE_ENV = value;
  };
  afterEach(() => setEnvironment(environment));

  it.each([
    ['production', true],
    ['development', false],
  ])('keeps the token away from scripts in %s', async (env, secure) => {
    setEnvironment(env);

    await setSessionCookie('a-token');

    expect(set).toHaveBeenCalledWith('jwt', 'a-token', {
      httpOnly: true,
      secure,
      sameSite: 'lax',
      maxAge: 604800,
    });
  });
});
