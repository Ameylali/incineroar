import TournamentRepository from '@/src/db/models/tournament';
import UserRepository from '@/src/db/models/user';
import { callRoute, createAccount, type RouteCall } from '@/src/test-utils/api';
import { setupJwtKeys } from '@/src/test-utils/auth';
import { setupTestDatabase } from '@/src/test-utils/database';

import * as auth from './auth/route';
import * as tournamentById from './tournament/[id]/route';
import * as tournaments from './tournament/route';
import * as teamById from './user/team/[id]/route';
import * as teams from './user/team/route';
import * as battleById from './user/training/[trainingId]/battle/[battleId]/route';
import * as battles from './user/training/[trainingId]/battle/route';
import * as trainingById from './user/training/[trainingId]/route';
import * as trainings from './user/training/route';

jest.mock('next/headers', () => ({
  cookies: () => Promise.resolve({ get: () => undefined }),
}));

const MISSING_ID = '0'.repeat(24);

describe('API error statuses', () => {
  setupTestDatabase();
  setupJwtKeys();

  let token: string;
  let trainingId: string;

  beforeAll(async () => {
    const admin = await createAccount('admin', 'admin');
    token = admin.token;
    trainingId = (await new UserRepository().getTrainings(admin.id))[0].id;
  });

  it.each([
    ['POST /auth', auth.POST],
    ['POST /user/team', teams.POST],
    ['POST /user/training', trainings.POST],
    ['POST .../battle', battles.POST],
    ['POST /tournament', tournaments.POST],
  ])('%s rejects malformed JSON', async (_name, handler) => {
    const response = await callRoute(
      { handler, method: 'POST', params: { trainingId }, rawBody: '{"name":' },
      token,
    );

    expect(response.status).toBe(400);
  });

  it.each<[string, () => RouteCall]>([
    ['team', () => ({ handler: teamById.DELETE, params: { id: MISSING_ID } })],
    [
      'training',
      () => ({
        handler: trainingById.DELETE,
        params: { trainingId: MISSING_ID },
      }),
    ],
    [
      'battle',
      () => ({
        handler: battleById.DELETE,
        params: { trainingId, battleId: MISSING_ID },
      }),
    ],
    [
      'tournament',
      () => ({ handler: tournamentById.DELETE, params: { id: MISSING_ID } }),
    ],
  ])('answers 404 when the %s to delete is missing', async (_name, request) => {
    const response = await callRoute({ ...request(), method: 'DELETE' }, token);

    expect(response.status).toBe(404);
  });

  it('answers 404 for a malformed tournament id', async () => {
    const request = { handler: tournamentById.GET, params: { id: 'abc' } };

    expect((await callRoute(request, token)).status).toBe(404);
  });

  it.each(['limit=abc', 'limit=0', 'limit=1.5', 'offset=-1'])(
    'rejects the tournament filter %s',
    async (filter) => {
      const request = { handler: tournaments.GET, query: `?${filter}` };

      expect((await callRoute(request, token)).status).toBe(400);
    },
  );

  it('accepts valid tournament filters', async () => {
    await new TournamentRepository().create({
      name: 'Regional',
      season: 2025,
      format: 'Regulation I',
      teams: [],
    });
    const request = {
      handler: tournaments.GET,
      query: '?limit=10&offset=0',
    };

    const response = await callRoute(request, token);

    expect(await response.json()).toMatchObject({ totalItems: 1 });
  });
});
