import { generateKeyPairSync } from 'node:crypto';

import type { cookies } from 'next/headers';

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

/** The cookie store of a signed-in user, for tests that mock next/headers. */
export const cookieStoreFor = async (user: UnsensitiveUserData) => {
  const jwt = await new AuthService().createUserJwt(user);
  return {
    get: (name: string) => (name === 'jwt' ? { name, value: jwt } : undefined),
  } as Awaited<ReturnType<typeof cookies>>;
};
