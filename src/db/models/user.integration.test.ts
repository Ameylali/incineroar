import { setupTestDatabase } from '@/src/test-utils/database';
import { CreateTeamData } from '@/src/types/api';

import { TeamNotFoundError } from './team';
import UserRepository, { UserAlreadyExistsError } from './user';

const password = 'a-test-password';

const team: CreateTeamData = {
  name: 'Sun',
  season: 2025,
  format: 'Regulation I',
  description: '',
  tags: [],
  data: 'Incineroar @ Safety Goggles\nAbility: Intimidate\n- Fake Out',
};

describe('UserRepository', () => {
  setupTestDatabase();

  const signUp = (username: string) =>
    new UserRepository().create({ username, password });

  it('creates an account with a default training that can sign in', async () => {
    const { id } = await signUp('Ash');
    const users = new UserRepository();

    expect(await users.exists({ username: 'Ash', password })).toEqual({
      id,
      username: 'Ash',
      role: 'user',
    });
    expect(
      await users.exists({ username: 'Ash', password: 'wrong' }),
    ).toBeUndefined();
    expect(await users.getTrainings(id)).toMatchObject([
      { name: 'Quick battles', isDefault: true },
    ]);
  });

  it('rejects a username that is already taken, without keeping the password', async () => {
    await signUp('Serena');

    const error = await signUp('serena').catch((e: unknown) => e);

    expect(error).toBeInstanceOf(UserAlreadyExistsError);
    // errors are logged with all their properties
    expect(JSON.stringify(error)).not.toContain(password);
  });

  it('matches usernames exactly, ignoring case', async () => {
    const { id } = await signUp('Dawnstar');
    const users = new UserRepository();

    expect(await users.exists({ username: 'Dawn', password })).toBeUndefined();
    expect(await users.exists({ username: 'dawnstar', password })).toEqual({
      id,
      username: 'Dawnstar',
      role: 'user',
    });
    await expect(signUp('Dawn')).resolves.toMatchObject({ username: 'Dawn' });
  });

  it('only lets the owner delete a team', async () => {
    const users = new UserRepository();
    const owner = await signUp('Misty');
    const other = await signUp('Brock');
    const { id: teamId } = await users.addNewTeam(owner.id, team);

    await expect(users.deleteTeam(other.id, teamId)).rejects.toBeInstanceOf(
      TeamNotFoundError,
    );
    expect(await users.getTeamById(owner.id, teamId)).toMatchObject({
      name: 'Sun',
    });

    await users.deleteTeam(owner.id, teamId);
    await expect(users.getTeamById(owner.id, teamId)).rejects.toBeInstanceOf(
      TeamNotFoundError,
    );
  });
});
