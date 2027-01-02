import { QueryClient } from '@tanstack/react-query';

import { MetagameKeys, TrainingKeys, UserKeys } from '../constants/query-keys';
import { Battle, ExposedUser, Team, Tournament, Training } from '../types/api';
import {
  GET_BATTLE,
  GET_TOURNAMENTS,
  GET_TRAINING,
  GET_TRAININGS,
} from '../types/endpoints';
import {
  beginOptimisticUpdate,
  OptimisticUpdate,
} from '../utils/optimistic-update';

const replace = <T extends { id: string }>(
  items: T[],
  id: string,
  value?: T,
) =>
  value
    ? items.some((item) => item.id === id)
      ? items.map((item) => (item.id === id ? value : item))
      : [value, ...items]
    : items.filter((item) => item.id !== id);

export const optimisticTeam = async (
  client: QueryClient,
  id: string,
  team?: Team,
): Promise<OptimisticUpdate> => {
  const update = await beginOptimisticUpdate(client, [
    { queryKey: UserKeys.me() },
    { queryKey: UserKeys.team(id), exact: true },
    // a new paste adds a version
    { queryKey: UserKeys.teamVersions(id), exact: true },
  ]);
  update.patch<ExposedUser>({ queryKey: UserKeys.me() }, (user) => ({
    ...user,
    teams: replace(user.teams, id, team),
  }));
  if (team) {
    update.patch<Team>(
      { queryKey: UserKeys.team(id), exact: true },
      () => team,
    );
  }
  return update;
};

export const optimisticTraining = async (
  client: QueryClient,
  id: string,
  training?: Training,
) => {
  const update = await beginOptimisticUpdate(client, [
    { queryKey: TrainingKeys.trainings() },
    { queryKey: TrainingKeys.training(id) },
    { queryKey: ['bulk-training-analysis'] },
  ]);
  const change = (existing: Training) =>
    training ? { ...training, battles: existing.battles } : existing;
  update.patch<GET_TRAININGS>(
    { queryKey: TrainingKeys.trainings() },
    (data) => ({
      ...data,
      trainings:
        training && data.trainings.some((item) => item.id === id)
          ? data.trainings.map((item) => (item.id === id ? change(item) : item))
          : replace(data.trainings, id, training),
    }),
  );
  if (training) {
    update.patch<GET_TRAINING>(
      { queryKey: TrainingKeys.training(id), exact: true },
      (data) => ({ ...data, training: change(data.training) }),
    );
  }
  return update;
};

export const optimisticBattles = async (
  client: QueryClient,
  trainingId: string,
  battles: { id: string; battle?: Battle }[],
) => {
  const update = await beginOptimisticUpdate(client, [
    { queryKey: TrainingKeys.trainings() },
    { queryKey: TrainingKeys.training(trainingId) },
    { queryKey: ['bulk-training-analysis'] },
  ]);
  const changeTraining = (training: Training): Training => ({
    ...training,
    battles: battles.reduce(
      (items, { id, battle }) => replace(items, id, battle),
      training.battles,
    ),
  });
  update.patch<GET_TRAININGS>(
    { queryKey: TrainingKeys.trainings() },
    (data) => ({
      ...data,
      trainings: data.trainings.map((training) =>
        training.id === trainingId ? changeTraining(training) : training,
      ),
    }),
  );
  update.patch<GET_TRAINING>(
    { queryKey: TrainingKeys.training(trainingId), exact: true },
    (data) => ({ ...data, training: changeTraining(data.training) }),
  );
  for (const { id, battle } of battles) {
    if (!battle) continue;
    update.patch<GET_BATTLE>(
      { queryKey: TrainingKeys.battle(trainingId, id), exact: true },
      (data) => ({ ...data, battle }),
    );
  }
  return update;
};

export const optimisticTournament = async (
  client: QueryClient,
  id: string,
  tournament?: Tournament,
) => {
  const update = await beginOptimisticUpdate(client, [
    { queryKey: MetagameKeys.tournaments() },
    { queryKey: MetagameKeys.tournament(id) },
  ]);
  for (const [key] of client.getQueriesData<GET_TOURNAMENTS>({
    queryKey: MetagameKeys.tournaments(),
  })) {
    const params = key[1];
    const offset =
      typeof params === 'object' && params && 'offset' in params
        ? Number(params.offset)
        : 0;
    const limit =
      typeof params === 'object' && params && 'limit' in params
        ? Number(params.limit)
        : undefined;
    update.patch<GET_TOURNAMENTS>({ queryKey: key, exact: true }, (data) => ({
      ...data,
      tournaments: tournament
        ? offset === 0
          ? replace(data.tournaments, id, tournament).slice(0, limit)
          : data.tournaments
        : replace(data.tournaments, id),
      totalItems: Math.max(0, data.totalItems + (tournament ? 1 : -1)),
    }));
  }
  return update;
};
