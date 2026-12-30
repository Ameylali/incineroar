import { generateKeyPair, importPKCS8, SignJWT, UnsecuredJWT } from 'jose';
import mongoose from 'mongoose';
import { cookies } from 'next/headers';
import { NextRequest } from 'next/server';

import UserRepository from '@/src/db/models/user';
import { sessionTokenFor, setupJwtKeys } from '@/src/test-utils/auth';
import { setupTestDatabase } from '@/src/test-utils/database';
import { UnsensitiveUserData } from '@/src/types/api';

import {
  UnauthenticatedError,
  UnauthorizedError,
  verifyUserAuth,
} from './auth';

jest.mock('next/headers', () => ({ cookies: jest.fn() }));

const createUser = async (username: string): Promise<UnsensitiveUserData> => {
  const { id } = await new UserRepository().create(
    { username, password: 'a-test-password' },
    'admin',
  );
  return { id, username, role: 'admin' };
};

const verifyHeader = (authorization: string) =>
  verifyUserAuth(
    new NextRequest('http://localhost/api/user/me', {
      headers: { authorization },
    }),
  );

const verifyUser = async (user: UnsensitiveUserData) =>
  verifyHeader(`Bearer ${await sessionTokenFor(user)}`);

describe('verifyUserAuth', () => {
  setupTestDatabase();
  setupJwtKeys();

  beforeEach(() => {
    jest.mocked(cookies).mockResolvedValue({
      get: () => undefined,
    } as unknown as Awaited<ReturnType<typeof cookies>>);
  });

  it('only reads Bearer tokens from the authorization header', async () => {
    const user = await createUser('lyra');
    const jwt = await sessionTokenFor(user);

    await expect(verifyHeader(`Bearer ${jwt}`)).resolves.toEqual(user);
    await expect(verifyHeader(`Token: ${jwt}`)).rejects.toThrow(
      UnauthenticatedError,
    );
  });

  it('treats an expired token as not authenticated', async () => {
    const jwt = await new SignJWT({ user: await createUser('ethan') })
      .setProtectedHeader({ alg: 'RS256' })
      .setIssuer('INCINEROAR')
      .setAudience('INCINEROAR')
      .setExpirationTime('-1m')
      .sign(await importPKCS8(process.env.JWT_PRIVATE_KEY!, 'RS256'));

    await expect(verifyHeader(`Bearer ${jwt}`)).rejects.toThrow(
      UnauthenticatedError,
    );
  });

  it('rejects tokens that our key did not sign', async () => {
    const user = await createUser('gold');
    const sign = (alg: string, key: Parameters<SignJWT['sign']>[0]) =>
      new SignJWT({ user })
        .setProtectedHeader({ alg })
        .setIssuer('INCINEROAR')
        .setAudience('INCINEROAR')
        .setExpirationTime('1h')
        .sign(key);
    const forged = [
      await sign('RS256', (await generateKeyPair('RS256')).privateKey),
      // algorithm confusion: an HMAC keyed with the public key
      await sign('HS256', new TextEncoder().encode(process.env.JWT_PUBLIC_KEY)),
      new UnsecuredJWT({ user })
        .setIssuer('INCINEROAR')
        .setAudience('INCINEROAR')
        .setExpirationTime('1h')
        .encode(),
    ];

    for (const jwt of forged) {
      await expect(verifyHeader(`Bearer ${jwt}`)).rejects.toThrow(
        UnauthorizedError,
      );
    }
  });

  it('uses the current role instead of the one in the token', async () => {
    const user = await createUser('silver');
    await mongoose.models.User.updateOne({ _id: user.id }, { role: 'user' });

    await expect(verifyUser(user)).resolves.toMatchObject({ role: 'user' });
  });

  it('rejects the token of a deleted account', async () => {
    const user = await createUser('kris');
    const jwt = await sessionTokenFor(user);
    await new UserRepository().deleteById(user.id);

    await expect(verifyHeader(`Bearer ${jwt}`)).rejects.toThrow(
      UnauthenticatedError,
    );
  });

  it('rejects tokens issued before the password changed', async () => {
    const user = await createUser('crystal');
    const jwt = await sessionTokenFor(user);
    await new UserRepository().changePassword(user.id, {
      currentPassword: 'a-test-password',
      newPassword: 'a-new-password',
    });

    await expect(verifyHeader(`Bearer ${jwt}`)).rejects.toThrow(
      UnauthenticatedError,
    );
    await expect(verifyUser(user)).resolves.toEqual(user);
  });

  it('rejects tokens issued before sessions carried a password stamp', async () => {
    const user = await createUser('marina');
    const legacy = await new SignJWT({ user })
      .setProtectedHeader({ alg: 'RS256' })
      .setIssuer('INCINEROAR')
      .setAudience('INCINEROAR')
      .setExpirationTime('1h')
      .sign(await importPKCS8(process.env.JWT_PRIVATE_KEY!, 'RS256'));

    await expect(verifyHeader(`Bearer ${legacy}`)).rejects.toThrow(
      UnauthenticatedError,
    );
  });
});
