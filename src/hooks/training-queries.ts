import {
  queryOptions,
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from '@tanstack/react-query';
import { App } from 'antd';
import axios from 'axios';

import { TrainingKeys } from '../constants/query-keys';
import {
  DELETE_BATTLE,
  GET_BATTLE,
  GET_TRAINING,
  GET_TRAINING_ANALYSIS,
  GET_TRAININGS,
} from '../types/endpoints';
import { ignoreNotFound } from '../utils/http-errors';
import { optimisticBattles, optimisticTraining } from './optimistic-mutations';

const getAllTrainings = async () => {
  const result = await axios.get<GET_TRAININGS>('/api/user/training');
  return result.data;
};

const deleteTraining = async (id: string) => {
  await axios.delete(`/api/user/training/${id}`).catch(ignoreNotFound);
};

const getTraining = async (id: string) => {
  const result = await axios.get<GET_TRAINING>(`/api/user/training/${id}`);
  return result.data;
};

const getBattle = async (trainingId: string, battleId: string) => {
  const result = await axios.get<GET_BATTLE>(
    `/api/user/training/${trainingId}/battle/${battleId}`,
  );
  return result.data;
};

const deleteBattle = async (trainingId: string, battleId: string) => {
  await axios
    .delete<DELETE_BATTLE>(
      `/api/user/training/${trainingId}/battle/${battleId}`,
    )
    .catch(ignoreNotFound);
};

const getTrainingAnalysis = async (trainingId: string) => {
  const result = await axios.get<GET_TRAINING_ANALYSIS>(
    `/api/user/training/${trainingId}/analyze`,
  );
  return result.data;
};

const getBulkTrainingAnalysis = async (trainingIds: string[]) => {
  if (trainingIds.length === 0) {
    // Return empty analysis structure for empty selection
    return {
      analysis: {
        matchups: { all: [], openings: [] },
        pokemon: [],
        keyActions: {
          kos: [],
          faints: [],
          switches: [],
          pokemonKeyActions: { byMe: [], byRival: [] },
        },
      },
    };
  }

  const idsParam = trainingIds.join(',');
  const result = await axios.get<GET_TRAINING_ANALYSIS>(
    `/api/user/training/analytics?ids=${idsParam}`,
  );
  return result.data;
};

export const useTrainingAnalysisQuery = (trainingId: string) => {
  return useSuspenseQuery({
    queryKey: TrainingKeys.trainingAnalysis(trainingId),
    queryFn: () => getTrainingAnalysis(trainingId),
    staleTime: Infinity,
  });
};

export const useBulkTrainingAnalysisQuery = (trainingIds: string[]) => {
  return useSuspenseQuery({
    queryKey: ['bulk-training-analysis', trainingIds],
    queryFn: () => getBulkTrainingAnalysis(trainingIds),
    staleTime: Infinity,
  });
};

export const useDeleteBattleMutation = (
  trainingId: string,
  battleId: string,
) => {
  const queryClient = useQueryClient();
  const { message } = App.useApp();
  return useMutation({
    mutationFn: () => deleteBattle(trainingId, battleId),
    onMutate: () =>
      optimisticBattles(queryClient, trainingId, [{ id: battleId }]),
    onError: (error) => {
      console.error('Failed to delete battle', error);
      void message.error('Could not delete battle. Try again');
    },
    onSettled: (_data, error, _variables, update) => update?.settle(!error),
  });
};

export const battleQueryOptions = (trainingId: string, battleId: string) =>
  queryOptions({
    queryKey: TrainingKeys.battle(trainingId, battleId),
    queryFn: () => getBattle(trainingId, battleId),
    staleTime: Infinity,
  });

export const useBattleQuery = (trainingId: string, battleId: string) => {
  return useSuspenseQuery(battleQueryOptions(trainingId, battleId));
};

export const trainingQueryOptions = (id: string) =>
  queryOptions({
    queryKey: TrainingKeys.training(id),
    queryFn: () => getTraining(id),
    staleTime: Infinity,
  });

export const useTrainingQuery = (id: string) => {
  return useSuspenseQuery(trainingQueryOptions(id));
};

export const useDeleteTrainingMutation = (id: string) => {
  const queryClient = useQueryClient();
  const { message } = App.useApp();
  return useMutation({
    mutationFn: () => deleteTraining(id),
    onMutate: () => optimisticTraining(queryClient, id),
    onError: (error) => {
      console.error('Failed to delete training', error);
      void message.error('Could not delete training. Try again');
    },
    onSettled: (_data, error, _variables, update) => update?.settle(!error),
  });
};

export const useTrainigsQuery = () => {
  return useSuspenseQuery({
    queryKey: TrainingKeys.trainings(),
    queryFn: getAllTrainings,
    staleTime: Infinity,
  });
};
