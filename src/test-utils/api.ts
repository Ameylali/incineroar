import { NextRequest } from 'next/server';

import UserRepository from '../db/models/user';
import { User } from '../types/api';
import { sessionTokenFor } from './auth';

type Handler = (req: NextRequest, ctx: never) => Promise<Response>;

export interface RouteCall {
  handler: Handler;
  method?: string;
  params?: Record<string, string>;
  query?: string;
  body?: unknown;
  rawBody?: string;
}

export const callRoute = (
  { handler, method = 'GET', params = {}, query = '', ...rest }: RouteCall,
  token?: string,
) =>
  handler(
    new NextRequest(`http://localhost/api${query}`, {
      method,
      headers: token ? { authorization: `Bearer ${token}` } : {},
      body:
        rest.rawBody ??
        (rest.body === undefined ? undefined : JSON.stringify(rest.body)),
    }),
    { params: Promise.resolve(params) } as never,
  );

export const createAccount = async (
  username: string,
  role: User['role'] = 'user',
) => {
  const { id } = await new UserRepository().create(
    { username, password: 'a-test-password' },
    role,
  );
  const token = await sessionTokenFor({ id, username, role });
  return { id, token };
};
