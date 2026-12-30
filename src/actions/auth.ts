import { JOSEError } from 'jose/errors';
import { cookies } from 'next/headers';
import { NextRequest } from 'next/server';
import { z, ZodType } from 'zod';

import DBConnection from '../db/DBConnection';
import UserRepository from '../db/models/user';
import AuthService, { TOKEN_LIFETIME_SECONDS } from '../services/auth';
import { SignInData, UnsensitiveUserData } from '../types/api';

// Looser than the sign-up rules: seeded accounts do not follow them
export const signInDataSchema = z.object({
  username: z.string().trim().min(1).max(100),
  password: z.string().min(1).max(200),
}) satisfies ZodType<SignInData>;

const readSessionToken = async (req?: NextRequest) => {
  const authService = new AuthService();
  const cookieStore = await cookies();
  let jwt = cookieStore.get('jwt')?.value;
  if (!jwt && req) {
    const authHeader = req.headers.get('authorization');
    jwt = authHeader?.match(/^Bearer (.+)$/i)?.[1];
  }
  if (!jwt) {
    throw new UnauthenticatedError();
  }
  const verifyResult = await authService.verifyUserJwt(jwt).catch((error) => {
    // expired or unreadable tokens are thrown: the user has to sign in again
    throw error instanceof JOSEError ? new UnauthenticatedError() : error;
  });
  if (!verifyResult.verified || !verifyResult.user) {
    throw new UnauthorizedError();
  }
  return { user: verifyResult.user, stamp: verifyResult.stamp };
};

/**
 * Checks the session token only, so its claims can be outdated. Use it where a
 * database query is not worth it; anything that reads or writes data needs
 * verifyUserAuth.
 */
export const verifySessionToken = async (
  req?: NextRequest,
): Promise<UnsensitiveUserData> => (await readSessionToken(req)).user;

/**
 * The signed-in account as stored now: deleted and demoted users lose access,
 * and so do sessions signed in with a password that has since changed.
 */
export const verifyUserAuth = async (
  req?: NextRequest,
): Promise<UnsensitiveUserData> => {
  const { user, stamp } = await readSessionToken(req);
  await DBConnection.connect();
  const session = await new UserRepository().findSession(user.id);
  if (!session || session.stamp !== stamp) {
    throw new UnauthenticatedError();
  }
  return session.account;
};

export const authenticateUser = async (userCredentials: SignInData) => {
  await DBConnection.connect();
  const userRepo = new UserRepository();
  const session = await userRepo.exists(userCredentials);
  if (session === undefined) {
    throw new UnauthorizedError();
  }
  const authService = new AuthService();
  return await authService.createUserJwt(session.account, session.stamp);
};

/** Keeps the browser signed in with jwt. */
export const setSessionCookie = async (jwt: string) => {
  const cookieStore = await cookies();
  cookieStore.set('jwt', jwt, {
    httpOnly: true,
    // browsers treat http://localhost as secure, so local builds still work
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: TOKEN_LIFETIME_SECONDS,
  });
};

export class UnauthenticatedError extends Error {}
export class UnauthorizedError extends Error {}
