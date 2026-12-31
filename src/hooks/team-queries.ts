import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
  useSuspenseQuery,
} from '@tanstack/react-query';
import { App } from 'antd';
import axios from 'axios';

import { UserKeys } from '../constants/query-keys';
import { RestoreTeamVersionData, Team, TeamVersionSummary } from '../types/api';
import { GET_TEAM, GET_TEAM_VERSIONS } from '../types/endpoints';
import { FormActionState } from '../types/form';
import { ignoreNotFound } from '../utils/http-errors';
import { optimisticTeam } from './optimistic-mutations';

const getTeam = async (id: string): Promise<Team> => {
  const result = await axios.get<GET_TEAM>(`/api/user/team/${id}`);
  return result.data.team;
};

const getTeamVersions = async (id: string): Promise<TeamVersionSummary[]> => {
  const result = await axios.get<GET_TEAM_VERSIONS>(
    `/api/user/team/${id}/versions`,
  );
  return result.data.versions;
};

const deleteTeam = async (teamId: string) => {
  await axios.delete(`/api/user/team/${teamId}`).catch(ignoreNotFound);
};

export const useDeleteTeamMutation = (teamId: string) => {
  const queryClient = useQueryClient();
  const { message } = App.useApp();
  return useMutation({
    mutationFn: () => deleteTeam(teamId),
    onMutate: () => optimisticTeam(queryClient, teamId),
    onError: (error) => {
      console.error('Failed to delete team', error);
      void message.error('Could not delete team. Try again');
    },
    onSettled: (_data, error, _variables, update) => update?.settle(!error),
  });
};

export const teamQueryOptions = (id: string) =>
  queryOptions({
    queryKey: UserKeys.team(id),
    queryFn: () => getTeam(id),
    staleTime: 1000 * 60 * 60, // 1 hour
  });

export const useTeamQuery = (id: string) => {
  return useSuspenseQuery(teamQueryOptions(id));
};

export const useTeamVersionsQuery = (id: string) =>
  useQuery({
    queryKey: UserKeys.teamVersions(id),
    queryFn: () => getTeamVersions(id),
  });

/**
 * `restore` is the server action. Like `useFormAction`, the hook takes it as a
 * parameter: server actions live in app/, which src/ doesn't import.
 */
export const useRestoreTeamVersionMutation = (
  teamId: string,
  restore: (
    data: RestoreTeamVersionData,
  ) => Promise<FormActionState<RestoreTeamVersionData>>,
) => {
  const queryClient = useQueryClient();
  const { message } = App.useApp();
  return useMutation({
    mutationFn: async (version: number) => {
      const result = await restore({ id: teamId, version });
      if (!result.success) {
        throw new Error(
          [result.error].flat().find(Boolean) ??
            'Could not restore this version. Try again',
        );
      }
    },
    onSuccess: (_data, version) =>
      void message.success(`v${version} is the current paste again`),
    onError: (error) => {
      console.error('Failed to restore team version', error);
      void message.error(error.message);
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: UserKeys.team(teamId),
          exact: true,
        }),
        queryClient.invalidateQueries({
          queryKey: UserKeys.teamVersions(teamId),
          exact: true,
        }),
        queryClient.invalidateQueries({ queryKey: UserKeys.me() }),
      ]),
  });
};
