import {
  QueryClient,
  queryOptions,
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
  useSuspenseQuery,
} from '@tanstack/react-query';
import { App } from 'antd';
import axios, { isAxiosError } from 'axios';

import { UserKeys } from '../constants/query-keys';
import { ErrorResponse, Team, TeamVersionSummary } from '../types/api';
import {
  GET_TEAM,
  GET_TEAM_VERSIONS,
  POST_TEAM_RESTORE,
  POST_TEAM_VERSION,
  REQ_POST_TEAM_RESTORE,
  REQ_POST_TEAM_VERSION,
} from '../types/endpoints';
import { ignoreNotFound, isNotFoundError } from '../utils/http-errors';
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

const restoreTeamVersion = async (teamId: string, version: number) => {
  const body: REQ_POST_TEAM_RESTORE = { version };
  const result = await axios.post<POST_TEAM_RESTORE>(
    `/api/user/team/${teamId}/restore`,
    body,
  );
  return result.data.team;
};

const saveTeamVersion = async (teamId: string, data: string) => {
  const body: REQ_POST_TEAM_VERSION = { data };
  const result = await axios.post<POST_TEAM_VERSION>(
    `/api/user/team/${teamId}/versions`,
    body,
  );
  return result.data.team;
};

// A 404 says what is missing: the team or the version
const versionErrorMessage = (error: unknown, fallback: string) =>
  (isAxiosError<ErrorResponse>(error) &&
    isNotFoundError(error) &&
    error.response?.data.message) ||
  fallback;

// Its paste shows on the team page, in its versions and in the user's teams
const refetchTeam = (queryClient: QueryClient, teamId: string) =>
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
  ]);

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

/** Nothing to fetch without a team: a battle may have none */
export const useTeamVersionsQuery = (id: string | undefined) =>
  useQuery({
    queryKey: UserKeys.teamVersions(id ?? ''),
    queryFn: id ? () => getTeamVersions(id) : skipToken,
  });

export const useRestoreTeamVersionMutation = (teamId: string) => {
  const queryClient = useQueryClient();
  const { message } = App.useApp();
  return useMutation({
    mutationFn: (version: number) => restoreTeamVersion(teamId, version),
    onSuccess: (_data, version) =>
      void message.success(`v${version} is the current paste again`),
    onError: (error) => {
      console.error('Failed to restore team version', error);
      void message.error(
        versionErrorMessage(error, 'Could not restore this version. Try again'),
      );
    },
    onSettled: () => refetchTeam(queryClient, teamId),
  });
};

/**
 * Makes a paste the team's current one, as a new version. It settles once
 * the team is refetched, so the page shows the saved paste by then.
 */
export const useSaveTeamVersionMutation = (teamId: string) => {
  const queryClient = useQueryClient();
  const { message } = App.useApp();
  return useMutation({
    mutationFn: (data: string) => saveTeamVersion(teamId, data),
    onSuccess: (team) =>
      void message.success(`Team updated to v${team.version}`),
    onError: (error) => {
      console.error('Failed to save team version', error);
      void message.error(
        versionErrorMessage(error, 'Could not update the team. Try again'),
      );
    },
    onSettled: () => refetchTeam(queryClient, teamId),
  });
};
