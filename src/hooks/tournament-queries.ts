import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
  useSuspenseQuery,
} from '@tanstack/react-query';
import { App } from 'antd';
import axios from 'axios';

import { MetagameKeys } from '../constants/query-keys';
import {
  GET_FORMAT_USAGE,
  GET_TOURNAMENT,
  GET_TOURNAMENTS,
  PaginationParams,
} from '../types/endpoints';
import { ignoreNotFound } from '../utils/http-errors';
import { optimisticTournament } from './optimistic-mutations';

const getAllTournaments = async (params?: PaginationParams) => {
  const searchParams = new URLSearchParams();
  if (params?.limit) searchParams.append('limit', params.limit.toString());
  if (params?.offset) searchParams.append('offset', params.offset.toString());

  const result = await axios.get<GET_TOURNAMENTS>(
    `/api/tournament?${searchParams.toString()}`,
  );
  return result.data;
};

const getFormatUsage = async (format: string) => {
  const result = await axios.get<GET_FORMAT_USAGE>('/api/tournament/usage', {
    params: { format },
  });
  return result.data;
};

const deleteTournament = async (id: string) => {
  await axios.delete(`/api/tournament/${id}`).catch(ignoreNotFound);
};

const getTournament = async (id: string) => {
  const result = await axios.get<GET_TOURNAMENT>(`/api/tournament/${id}`);
  return result.data;
};

export const tournamentQueryOptions = (id: string) =>
  queryOptions({
    queryKey: MetagameKeys.tournament(id),
    queryFn: () => getTournament(id),
    staleTime: Infinity,
  });

export const useTournamentQuery = (id: string) => {
  return useSuspenseQuery(tournamentQueryOptions(id));
};

export const useDeleteTournamentMutation = (id: string) => {
  const queryClient = useQueryClient();
  const { message } = App.useApp();
  return useMutation({
    mutationFn: () => deleteTournament(id),
    onMutate: () => optimisticTournament(queryClient, id),
    onError: (error) => {
      console.error('Failed to delete tournament', error);
      void message.error('Could not delete tournament. Try again');
    },
    onSettled: (_data, error, _variables, update) => update?.settle(!error),
  });
};

export const useTournamentsQuery = (params?: PaginationParams) => {
  return useQuery({
    queryKey: MetagameKeys.tournaments(params),
    queryFn: () => getAllTournaments(params),
  });
};

/** The Pokémon on the most tournament teams in a format, once enabled */
export const useFormatUsageQuery = (format: string, enabled: boolean) =>
  useQuery({
    queryKey: MetagameKeys.usage(format),
    queryFn: () => getFormatUsage(format),
    enabled,
    // the server keeps a format's ranking for an hour
    staleTime: 60 * 60 * 1000,
  });
