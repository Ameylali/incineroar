import { generateKeyPairSync } from 'node:crypto';

import type { cookies } from 'next/headers';

import UserRepository from '@/src/db/models/user';
import AuthService from '@/src/services/auth';
import { UnsensitiveUserData } from '@/src/types/api';

export const setupJwtKeys = () => {
  beforeAll(() => {
    const { privateKey, publicKey } = generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });
    process.env.JWT_PRIVATE_KEY = privateKey;
    process.env.JWT_PUBLIC_KEY = publicKey;
  });
};

/** The token that signing in issues to a stored account. */
export const sessionTokenFor = async (user: UnsensitiveUserData) => {
  const session = await new UserRepository().findSession(user.id);
  if (!session) throw new Error(`No account with id ${user.id}`);
  return new AuthService().createUserJwt(user, session.stamp);
};

/**
 * The cookie store of a signed-in user, for tests that mock next/headers.
 * Without a stamp, the user must be stored.
 */
export const cookieStoreFor = async (
  user: UnsensitiveUserData,
  stamp?: string,
) => {
  const jwt =
    stamp === undefined
      ? await sessionTokenFor(user)
      : await new AuthService().createUserJwt(user, stamp);
  return {
    get: (name: string) => (name === 'jwt' ? { name, value: jwt } : undefined),
  } as Awaited<ReturnType<typeof cookies>>;
};
