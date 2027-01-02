import { QueryClient, QueryObserver } from '@tanstack/react-query';

import { MetagameKeys, TrainingKeys, UserKeys } from '../constants/query-keys';
import { Battle, ExposedUser, Team, Tournament, Training } from '../types/api';
import {
  GET_BATTLE,
  GET_TOURNAMENTS,
  GET_TRAINING,
  GET_TRAININGS,
} from '../types/endpoints';
import {
  optimisticBattles,
  optimisticTeam,
  optimisticTournament,
  optimisticTraining,
} from './optimistic-mutations';

const team = (id: string): Team => ({
  id,
  name: id,
  description: '',
  data: '',
  format: '',
  season: 2026,
  tags: [],
  parsedTeam: [],
  statSystem: 'evs',
  createdAt: '',
  version: 1,
});
const battle = (id: string): Battle => ({
  id,
  name: id,
  notes: '',
  turns: [],
  createdAt: '',
});
const training = (id: string): Training => ({
  id,
  name: id,
  description: '',
  isDefault: false,
  battles: [battle('b')],
  createdAt: '',
});
const tournament = (id: string): Tournament => ({
  id,
  name: id,
  season: 2026,
  format: '',
  teams: [],
  statSystem: 'evs',
  createdAt: '',
});

describe('optimistic mutations', () => {
  let client: QueryClient;
  beforeEach(() => {
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData<ExposedUser>(UserKeys.me(), {
      id: 'user',
      username: 'user',
      role: 'user',
      createdAt: '',
      teams: [team('a'), team('b')],
    });
    client.setQueryData<GET_TRAININGS>(TrainingKeys.trainings(), {
      trainings: [training('t')],
    });
    client.setQueryData<GET_TRAINING>(TrainingKeys.training('t'), {
      training: training('t'),
    });
    client.setQueryData<GET_BATTLE>(TrainingKeys.battle('t', 'b'), {
      battle: battle('b'),
    });
  });
  afterEach(() => client.clear());

  it('updates team lists and details immediately and rolls back failed edits', async () => {
    client.setQueryData(UserKeys.team('a'), team('a'));
    const edited = { ...team('a'), name: 'Edited' };
    const update = await optimisticTeam(client, 'a', edited);
    expect(client.getQueryData<ExposedUser>(UserKeys.me())?.teams[0].name).toBe(
      'Edited',
    );
    expect(client.getQueryData<Team>(UserKeys.team('a'))?.name).toBe('Edited');
    await update.settle(false);
    expect(client.getQueryData<ExposedUser>(UserKeys.me())?.teams[0].name).toBe(
      'a',
    );
    expect(client.getQueryData<Team>(UserKeys.team('a'))?.name).toBe('a');
  });

  it('refreshes the versions of a team once its edit settles', async () => {
    client.setQueryData(UserKeys.teamVersions('a'), []);
    const update = await optimisticTeam(client, 'a', {
      ...team('a'),
      data: 'Pelipper @ Damp Rock',
    });

    await update.settle(true);

    expect(
      client.getQueryState(UserKeys.teamVersions('a'))?.isInvalidated,
    ).toBe(true);
  });

  it.each([true, false])(
    'preserves another deletion when the first settles with %s',
    async (success) => {
      const first = await optimisticTeam(client, 'a');
      const second = await optimisticTeam(client, 'b');
      expect(client.getQueryData<ExposedUser>(UserKeys.me())?.teams).toEqual(
        [],
      );
      await first.settle(success);
      expect(
        client
          .getQueryData<ExposedUser>(UserKeys.me())
          ?.teams.map(({ id }) => id),
      ).toEqual(success ? [] : ['a']);
      expect(client.getQueryState(UserKeys.me())?.isInvalidated).toBe(false);
      await second.settle(false);
      expect(
        client
          .getQueryData<ExposedUser>(UserKeys.me())
          ?.teams.map(({ id }) => id),
      ).toEqual(success ? ['b'] : ['a', 'b']);
    },
  );

  it('preserves a later successful update when an earlier request fails', async () => {
    const first = await optimisticTeam(client, 'a', {
      ...team('a'),
      name: 'First',
    });
    const second = await optimisticTeam(client, 'a', {
      ...team('a'),
      name: 'Second',
    });
    await second.settle(true);
    await first.settle(false);
    expect(client.getQueryData<ExposedUser>(UserKeys.me())?.teams[0].name).toBe(
      'Second',
    );
  });

  it('updates battles in every training cache and rolls back deletion', async () => {
    const deletion = await optimisticBattles(client, 't', [{ id: 'b' }]);
    expect(
      client.getQueryData<GET_TRAINING>(TrainingKeys.training('t'))?.training
        .battles,
    ).toEqual([]);
    expect(
      client.getQueryData<GET_TRAININGS>(TrainingKeys.trainings())?.trainings[0]
        .battles,
    ).toEqual([]);
    await deletion.settle(false);
    const edit = await optimisticBattles(client, 't', [
      { id: 'b', battle: { ...battle('b'), notes: 'Updated' } },
    ]);
    expect(
      client.getQueryData<GET_BATTLE>(TrainingKeys.battle('t', 'b'))?.battle
        .notes,
    ).toBe('Updated');
    await edit.settle(false);
    expect(
      client.getQueryData<GET_BATTLE>(TrainingKeys.battle('t', 'b'))?.battle
        .notes,
    ).toBe('');
  });

  it('keeps a pending battle import when editing its training', async () => {
    const imported = await optimisticBattles(client, 't', [
      { id: 'optimistic:new', battle: battle('optimistic:new') },
    ]);
    const edited = await optimisticTraining(client, 't', {
      ...training('t'),
      name: 'Edited',
    });
    expect(
      client.getQueryData<GET_TRAINING>(TrainingKeys.training('t'))?.training
        .battles,
    ).toHaveLength(2);
    await imported.settle(false);
    expect(
      client.getQueryData<GET_TRAINING>(TrainingKeys.training('t'))?.training
        .name,
    ).toBe('Edited');
    expect(
      client.getQueryData<GET_TRAINING>(TrainingKeys.training('t'))?.training
        .battles,
    ).toHaveLength(1);
    await edited.settle(true);
  });

  it('rolls back newly created trainings and multi-battle imports', async () => {
    const created = await optimisticTraining(
      client,
      'optimistic:t',
      training('optimistic:t'),
    );
    expect(
      client.getQueryData<GET_TRAININGS>(TrainingKeys.trainings())?.trainings,
    ).toHaveLength(2);
    await created.settle(false);
    const imported = await optimisticBattles(client, 't', [
      { id: 'optimistic:1', battle: battle('optimistic:1') },
      { id: 'optimistic:2', battle: battle('optimistic:2') },
    ]);
    expect(
      client.getQueryData<GET_TRAINING>(TrainingKeys.training('t'))?.training
        .battles,
    ).toHaveLength(3);
    await imported.settle(false);
    expect(
      client.getQueryData<GET_TRAINING>(TrainingKeys.training('t'))?.training
        .battles,
    ).toEqual([battle('b')]);
    const deleted = await optimisticTraining(client, 't');
    expect(
      client.getQueryData<GET_TRAININGS>(TrainingKeys.trainings())?.trainings,
    ).toEqual([]);
    await deleted.settle(false);
    expect(
      client.getQueryData<GET_TRAININGS>(TrainingKeys.trainings())?.trainings,
    ).toHaveLength(1);
  });

  it('updates all tournament page totals without inserting into later pages', async () => {
    const first = MetagameKeys.tournaments({ limit: 1, offset: 0 });
    const second = MetagameKeys.tournaments({ limit: 1, offset: 1 });
    client.setQueryData<GET_TOURNAMENTS>(first, {
      tournaments: [tournament('a')],
      totalItems: 2,
    });
    client.setQueryData<GET_TOURNAMENTS>(second, {
      tournaments: [tournament('b')],
      totalItems: 2,
    });
    const created = await optimisticTournament(
      client,
      'optimistic:c',
      tournament('optimistic:c'),
    );
    expect(client.getQueryData<GET_TOURNAMENTS>(first)).toEqual({
      tournaments: [tournament('optimistic:c')],
      totalItems: 3,
    });
    expect(client.getQueryData<GET_TOURNAMENTS>(second)).toEqual({
      tournaments: [tournament('b')],
      totalItems: 3,
    });
    await created.settle(false);
    const deleted = await optimisticTournament(client, 'a');
    expect(client.getQueryData<GET_TOURNAMENTS>(first)).toEqual({
      tournaments: [],
      totalItems: 1,
    });
    expect(client.getQueryData<GET_TOURNAMENTS>(second)?.totalItems).toBe(1);
    await deleted.settle(false);
    expect(client.getQueryData<GET_TOURNAMENTS>(first)?.tournaments).toEqual([
      tournament('a'),
    ]);
  });

  it('replaces temporary records with authoritative server data after success', async () => {
    const serverData: GET_TRAININGS = { trainings: [training('server')] };
    const observer = new QueryObserver(client, {
      queryKey: TrainingKeys.trainings(),
      queryFn: () => Promise.resolve(serverData),
      staleTime: Infinity,
    });
    const unsubscribe = observer.subscribe(() => {});
    const update = await optimisticTraining(
      client,
      'optimistic:t',
      training('optimistic:t'),
    );
    expect(
      client.getQueryData<GET_TRAININGS>(TrainingKeys.trainings())?.trainings[0]
        .id,
    ).toBe('optimistic:t');
    await update.settle(true);
    expect(client.getQueryData(TrainingKeys.trainings())).toEqual(serverData);
    unsubscribe();
  });

  it('does not restore private caches cleared during a pending request', async () => {
    const update = await optimisticTeam(client, 'a');
    client.clear();
    await update.settle(false);
    expect(client.getQueryData(UserKeys.me())).toBeUndefined();
  });

  it('refreshes a cancelled initial query that had no cached data', async () => {
    const key = MetagameKeys.tournaments();
    const result: GET_TOURNAMENTS = {
      tournaments: [tournament('server')],
      totalItems: 1,
    };
    const fetch = jest
      .fn()
      .mockImplementationOnce(() => new Promise<GET_TOURNAMENTS>(() => {}))
      .mockResolvedValue(result);
    const observer = new QueryObserver(client, {
      queryKey: key,
      queryFn: fetch,
    });
    const unsubscribe = observer.subscribe(() => {});
    const update = await optimisticTournament(
      client,
      'optimistic:new',
      tournament('optimistic:new'),
    );
    expect(client.getQueryData(key)).toBeUndefined();
    await update.settle(true);
    expect(client.getQueryData(key)).toEqual(result);
    unsubscribe();
  });
});
