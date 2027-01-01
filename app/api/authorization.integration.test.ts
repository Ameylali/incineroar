import TournamentRepository from '@/src/db/models/tournament';
import UserRepository from '@/src/db/models/user';
import { callRoute, createAccount, type RouteCall } from '@/src/test-utils/api';
import { setupJwtKeys } from '@/src/test-utils/auth';
import { setupTestDatabase } from '@/src/test-utils/database';

import * as tournamentById from './tournament/[id]/route';
import * as tournamentFormats from './tournament/formats/route';
import * as tournaments from './tournament/route';
import * as formatUsage from './tournament/usage/route';
import * as password from './user/me/password/route';
import * as me from './user/me/route';
import * as teamRestore from './user/team/[id]/restore/route';
import * as teamById from './user/team/[id]/route';
import * as teamVersions from './user/team/[id]/versions/route';
import * as teams from './user/team/route';
import * as analyze from './user/training/[trainingId]/analyze/route';
import * as battleById from './user/training/[trainingId]/battle/[battleId]/route';
import * as battles from './user/training/[trainingId]/battle/route';
import * as trainingById from './user/training/[trainingId]/route';
import * as analytics from './user/training/analytics/route';
import * as trainings from './user/training/route';

// no session cookie, so the routes read the Authorization header
jest.mock('next/headers', () => ({
  cookies: () => Promise.resolve({ get: () => undefined }),
}));
jest.mock('next/cache', () =>
  jest.requireActual<typeof import('../../src/test-utils/next-cache')>(
    '../../src/test-utils/next-cache',
  ),
);

describe('API authorization', () => {
  setupTestDatabase();
  setupJwtKeys();

  let owner: { id: string; token: string };
  let intruder: { id: string; token: string };
  let teamId: string;
  let trainingId: string;
  let battleId: string;

  beforeAll(async () => {
    const users = new UserRepository();
    owner = await createAccount('owner');
    intruder = await createAccount('intruder');
    teamId = (
      await users.addNewTeam(owner.id, {
        name: 'Sun',
        season: 2025,
        format: 'Regulation I',
        description: '',
        tags: [],
        data: 'Incineroar @ Safety Goggles\nAbility: Intimidate\n- Fake Out',
      })
    ).id;
    trainingId = (
      await users.addNewTraining(owner.id, { name: 'Prep', description: '' })
    ).id;
    battleId = (
      await users.addNewBattle(owner.id, trainingId, {
        name: 'Game 1',
        notes: '',
        turns: [],
      })
    ).id;
  });

  const protectedCalls: [string, RouteCall][] = [
    ['GET /user/me', { handler: me.GET }],
    ['DELETE /user/me', { handler: me.DELETE, method: 'DELETE' }],
    ['PUT /user/me/password', { handler: password.PUT, method: 'PUT' }],
    ['POST /user/team', { handler: teams.POST, method: 'POST' }],
    ['GET /user/team/[id]', { handler: teamById.GET }],
    ['DELETE /user/team/[id]', { handler: teamById.DELETE, method: 'DELETE' }],
    ['GET /user/team/[id]/versions', { handler: teamVersions.GET }],
    [
      'POST /user/team/[id]/restore',
      { handler: teamRestore.POST, method: 'POST' },
    ],
    ['GET /user/training', { handler: trainings.GET }],
    ['POST /user/training', { handler: trainings.POST, method: 'POST' }],
    ['GET /user/training/[trainingId]', { handler: trainingById.GET }],
    [
      'DELETE /user/training/[trainingId]',
      { handler: trainingById.DELETE, method: 'DELETE' },
    ],
    ['POST .../[trainingId]/battle', { handler: battles.POST, method: 'POST' }],
    ['GET .../battle/[battleId]', { handler: battleById.GET }],
    [
      'DELETE .../battle/[battleId]',
      { handler: battleById.DELETE, method: 'DELETE' },
    ],
    ['GET .../[trainingId]/analyze', { handler: analyze.GET }],
    ['GET /user/training/analytics', { handler: analytics.GET }],
    ['GET /tournament', { handler: tournaments.GET }],
    ['POST /tournament', { handler: tournaments.POST, method: 'POST' }],
    ['GET /tournament/[id]', { handler: tournamentById.GET }],
    ['GET /tournament/formats', { handler: tournamentFormats.GET }],
    [
      'GET /tournament/usage',
      { handler: formatUsage.GET, query: '?format=reg%20m-d' },
    ],
    [
      'DELETE /tournament/[id]',
      { handler: tournamentById.DELETE, method: 'DELETE' },
    ],
  ];

  it.each(protectedCalls)('%s requires a token', async (_name, request) => {
    expect((await callRoute(request)).status).toBe(401);
  });

  it('only shows a team, its versions, training, battle and analysis to their owner', async () => {
    const statusesFor = async (token: string) => {
      const requests = {
        team: { handler: teamById.GET, params: { id: teamId } },
        teamVersions: { handler: teamVersions.GET, params: { id: teamId } },
        training: { handler: trainingById.GET, params: { trainingId } },
        battle: { handler: battleById.GET, params: { trainingId, battleId } },
        analysis: { handler: analyze.GET, params: { trainingId } },
        bulkAnalysis: { handler: analytics.GET, query: `?ids=${trainingId}` },
      };
      const statuses: Record<string, number> = {};
      for (const [name, request] of Object.entries(requests)) {
        statuses[name] = (await callRoute(request, token)).status;
      }
      return statuses;
    };

    expect(await statusesFor(owner.token)).toEqual({
      team: 200,
      teamVersions: 200,
      training: 200,
      battle: 200,
      analysis: 200,
      bulkAnalysis: 200,
    });
    expect(await statusesFor(intruder.token)).toEqual({
      team: 404,
      teamVersions: 404,
      training: 404,
      battle: 404,
      analysis: 404,
      bulkAnalysis: 404,
    });
  });

  it('only lists your own trainings', async () => {
    const response = await callRoute(
      { handler: trainings.GET },
      intruder.token,
    );

    expect(await response.json()).toMatchObject({
      trainings: [{ name: 'Quick battles' }],
    });
  });

  it("can't change or delete another user's data", async () => {
    const attempts: [number, RouteCall][] = [
      [
        404,
        { handler: teamById.DELETE, method: 'DELETE', params: { id: teamId } },
      ],
      [
        404,
        {
          handler: teamRestore.POST,
          method: 'POST',
          params: { id: teamId },
          body: { version: 1 },
        },
      ],
      [
        404,
        {
          handler: battleById.DELETE,
          method: 'DELETE',
          params: { trainingId, battleId },
        },
      ],
      [
        404,
        {
          handler: trainingById.DELETE,
          method: 'DELETE',
          params: { trainingId },
        },
      ],
      [
        404,
        {
          handler: battles.POST,
          method: 'POST',
          params: { trainingId },
          body: { name: 'Injected', notes: '', turns: [] },
        },
      ],
      // linking their team to a training of your own
      [
        404,
        {
          handler: trainings.POST,
          method: 'POST',
          body: { name: 'Linked', description: '', teamId },
        },
      ],
    ];
    for (const [status, attempt] of attempts) {
      expect((await callRoute(attempt, intruder.token)).status).toBe(status);
    }

    const users = new UserRepository();
    const training = await users.getTrainingById(owner.id, trainingId);
    expect(training.battles.map(({ id }) => id)).toEqual([battleId]);
    await expect(users.getTeamById(owner.id, teamId)).resolves.toMatchObject({
      name: 'Sun',
    });
    expect(await users.getTrainings(intruder.id)).toHaveLength(1);
  });

  it('only lets admins add or delete tournaments', async () => {
    const repository = new TournamentRepository();
    const { id } = await repository.create({
      name: 'Regional',
      season: 2025,
      format: 'Regulation I',
      teams: [],
    });
    const admin = await createAccount('admin', 'admin');
    const add: RouteCall = {
      handler: tournaments.POST,
      method: 'POST',
      body: {
        name: 'Fake regional',
        season: 2025,
        format: 'Regulation I',
        source: 'pokedata',
        data: '[]',
      },
    };
    const remove: RouteCall = {
      handler: tournamentById.DELETE,
      method: 'DELETE',
      params: { id },
    };

    expect((await callRoute(add, intruder.token)).status).toBe(403);
    expect((await callRoute(remove, intruder.token)).status).toBe(403);
    expect((await repository.getAll()).totalItems).toBe(1);

    expect((await callRoute(remove, admin.token)).status).toBe(200);
    expect((await repository.getAll()).totalItems).toBe(0);
  });
});
