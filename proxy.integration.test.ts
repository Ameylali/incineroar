import { cookies } from 'next/headers';
import { NextRequest } from 'next/server';

import { cookieStoreFor, setupJwtKeys } from '@/src/test-utils/auth';

import proxy from './proxy';

jest.mock('next/headers', () => ({ cookies: jest.fn() }));

type CookieStore = Awaited<ReturnType<typeof cookies>>;

const deleteCookie = jest.fn();

const signedIn = async (jwt?: string) => {
  const store = jwt
    ? ({ get: () => ({ name: 'jwt', value: jwt }) } as unknown as CookieStore)
    : // the proxy reads the token only, so the account need not be stored
      await cookieStoreFor({ id: '1', username: 'ash', role: 'user' }, 'stamp');
  jest.mocked(cookies).mockResolvedValue({ ...store, delete: deleteCookie });
};

const signedOut = () =>
  jest.mocked(cookies).mockResolvedValue({
    get: () => undefined,
  } as unknown as CookieStore);

/** Where the proxy sends the request: a redirect path, or its status. */
const visit = async (path: string) => {
  const response = await proxy(new NextRequest(`http://localhost${path}`));
  const location = response.headers.get('location');
  return location ? new URL(location).pathname : response.status;
};

describe('proxy', () => {
  setupJwtKeys();

  const environment = process.env.NEXT_PUBLIC_ENVIRONMENT;
  afterEach(() => {
    process.env.NEXT_PUBLIC_ENVIRONMENT = environment;
  });

  it('keeps visitors without a session out of /home', async () => {
    signedOut();

    expect(await visit('/home/teams')).toBe('/auth');
    expect(await visit('/auth')).toBe(200);
  });

  it('lets a valid session in and skips the sign-in page', async () => {
    await signedIn();

    expect(await visit('/home/teams')).toBe(200);
    expect(await visit('/auth')).toBe('/home');
  });

  it('drops a session it can not verify', async () => {
    await signedIn('not-a-token');

    expect(await visit('/home')).toBe('/auth');
    expect(deleteCookie).toHaveBeenCalledWith('jwt');
  });

  it.each(['prod', 'qa'])('hides /dev in %s', async (name) => {
    process.env.NEXT_PUBLIC_ENVIRONMENT = name;

    expect(await visit('/dev')).toBe(404);
  });
});
