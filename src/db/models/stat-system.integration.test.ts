import mongoose from 'mongoose';

import { setupTestDatabase } from '@/src/test-utils/database';

import TournamentRepository from './tournament';
import UserRepository from './user';

const CHAMPIONS_SET =
  'Incineroar @ Sitrus Berry\nAbility: Intimidate\nEVs: 32 HP / 2 Atk / 32 SpD\n- Fake Out';
const EV_SET =
  'Incineroar @ Sitrus Berry\nAbility: Intimidate\nEVs: 252 HP / 4 Atk / 252 SpD\n- Fake Out';

describe('statSystem', () => {
  setupTestDatabase();

  it('reads a team from its format first, then from its spreads', async () => {
    const users = new UserRepository();
    const { id } = await users.create({
      username: 'Ash',
      password: 'a-test-password',
    });
    const add = (format: string, data: string) =>
      users.addNewTeam(id, {
        name: format,
        season: 2026,
        format,
        description: '',
        tags: [],
        data,
      });

    const champions = await add('reg m-b', EV_SET);
    const guessed = await add('VGC 2026', CHAMPIONS_SET);
    const evs = await add('VGC 2026', EV_SET);

    expect(champions.statSystem).toBe('sp');
    expect(guessed.statSystem).toBe('sp');
    expect(evs.statSystem).toBe('evs');
    expect((await users.getTeamById(id, guessed.id)).statSystem).toBe('sp');
    const stored = await mongoose.connection.collection('teams').findOne();
    expect(stored).not.toHaveProperty('statSystem');
  });

  it('reads a tournament from its format first, then from its teams', async () => {
    const tournaments = new TournamentRepository();
    const add = (format: string, ...sets: string[]) =>
      tournaments.create({
        name: format,
        season: 2026,
        format,
        teams: sets.map((data, index) => ({ player: `p${index}`, data })),
      });

    const champions = await add('reg m-c', EV_SET);
    const guessed = await add('unknown', CHAMPIONS_SET, CHAMPIONS_SET);
    const mixed = await add('unknown', CHAMPIONS_SET, EV_SET);

    expect(champions.statSystem).toBe('sp');
    expect((await tournaments.getById(guessed.id)).statSystem).toBe('sp');
    expect(mixed.statSystem).toBe('evs');
  });
});
