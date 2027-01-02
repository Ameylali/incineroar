import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, screen, waitFor } from '@testing-library/react';
import { App } from 'antd';
import axios from 'axios';
import { PropsWithChildren, Suspense } from 'react';

import {
  useCommonSetsQueries,
  useDeleteTournamentMutation,
  useFormatUsageQueries,
  useTournamentFormatsQuery,
  useTournamentsQuery,
} from './tournament-queries';
import {
  useBulkTrainingAnalysisQuery,
  useDeleteBattleMutation,
  useDeleteTrainingMutation,
} from './training-queries';

jest.mock('axios', () => ({
  get: jest.fn(),
  delete: jest.fn(),
  isAxiosError:
    jest.requireActual<typeof import('axios')>('axios').isAxiosError,
}));

const httpError = (status: number) =>
  Object.assign(new Error(`Status ${status}`), {
    isAxiosError: true,
    response: { status },
  });

describe('query hooks', () => {
  let client: QueryClient;
  const Wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={client}>
      <App>
        <Suspense fallback={null}>{children}</Suspense>
      </App>
    </QueryClientProvider>
  );

  beforeEach(() => {
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    client.clear();
    jest.restoreAllMocks();
  });

  describe.each([
    {
      record: 'training',
      useDelete: () => useDeleteTrainingMutation('t1'),
      url: '/api/user/training/t1',
    },
    {
      record: 'battle',
      useDelete: () => useDeleteBattleMutation('t1', 'b1'),
      url: '/api/user/training/t1/battle/b1',
    },
    {
      record: 'tournament',
      useDelete: () => useDeleteTournamentMutation('m1'),
      url: '/api/tournament/m1',
    },
  ])('deleting a $record', ({ record, useDelete, url }) => {
    it('calls its endpoint', async () => {
      const remove = jest.spyOn(axios, 'delete').mockResolvedValue({});
      const { result } = renderHook(useDelete, { wrapper: Wrapper });

      act(() => result.current.mutate());

      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(remove).toHaveBeenCalledWith(url);
    });

    it('succeeds when it is already gone', async () => {
      jest.spyOn(axios, 'delete').mockRejectedValue(httpError(404));
      const { result } = renderHook(useDelete, { wrapper: Wrapper });

      act(() => result.current.mutate());

      await waitFor(() => expect(result.current.isSuccess).toBe(true));
    });

    it('tells the user when it fails', async () => {
      jest.spyOn(axios, 'delete').mockRejectedValue(httpError(500));
      const { result } = renderHook(useDelete, { wrapper: Wrapper });

      act(() => result.current.mutate());

      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(
        await screen.findByText(`Could not delete ${record}. Try again`),
      ).toBeInTheDocument();
    });
  });

  describe('useTournamentsQuery', () => {
    it.each([
      { params: undefined, url: '/api/tournament?' },
      { params: { limit: 10, offset: 0 }, url: '/api/tournament?limit=10' },
      {
        params: { limit: 10, offset: 20 },
        url: '/api/tournament?limit=10&offset=20',
      },
    ])('requests $url', async ({ params, url }) => {
      const get = jest
        .spyOn(axios, 'get')
        .mockResolvedValue({ data: { tournaments: [], total: 0 } });
      const { result } = renderHook(() => useTournamentsQuery(params), {
        wrapper: Wrapper,
      });

      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(get).toHaveBeenCalledWith(url);
    });
  });

  describe('useFormatUsageQueries', () => {
    it('asks for the ranking of each format added', async () => {
      const usage = { tournaments: 1, teams: 1, pokemon: [] };
      const get = jest.spyOn(axios, 'get').mockResolvedValue({ data: usage });
      const { result, rerender } = renderHook(
        ({ formats }) => useFormatUsageQueries(formats),
        { wrapper: Wrapper, initialProps: { formats: [] as string[] } },
      );
      expect(result.current).toEqual([]);

      rerender({ formats: ['reg m-d', 'Reg I'] });

      await waitFor(() =>
        expect(result.current.map(({ data }) => data)).toEqual([usage, usage]),
      );
      expect(get).toHaveBeenCalledTimes(2);
      expect(get).toHaveBeenCalledWith('/api/tournament/usage', {
        params: { format: 'reg m-d' },
      });
      expect(get).toHaveBeenCalledWith('/api/tournament/usage', {
        params: { format: 'Reg I' },
      });
    });
  });

  describe('useCommonSetsQueries', () => {
    it('asks for the common sets of each format', async () => {
      const sets = { tournaments: 1, teams: 1, sets: [] };
      const get = jest.spyOn(axios, 'get').mockResolvedValue({ data: sets });
      const { result } = renderHook(
        () => useCommonSetsQueries(['reg m-d', 'Reg I']),
        { wrapper: Wrapper },
      );

      await waitFor(() =>
        expect(result.current.map(({ data }) => data)).toEqual([sets, sets]),
      );
      expect(get).toHaveBeenCalledWith('/api/tournament/common-sets', {
        params: { format: 'reg m-d' },
      });
      expect(get).toHaveBeenCalledWith('/api/tournament/common-sets', {
        params: { format: 'Reg I' },
      });
    });
  });

  describe('useTournamentFormatsQuery', () => {
    it('asks for the formats tournaments were played in', async () => {
      const formats = { formats: [{ format: 'Reg I', tournaments: 2 }] };
      const get = jest.spyOn(axios, 'get').mockResolvedValue({ data: formats });
      const { result } = renderHook(() => useTournamentFormatsQuery(), {
        wrapper: Wrapper,
      });

      await waitFor(() => expect(result.current.data).toEqual(formats));
      expect(get).toHaveBeenCalledWith('/api/tournament/formats');
    });
  });

  describe('useBulkTrainingAnalysisQuery', () => {
    it('asks for every selected training at once', async () => {
      const analysis = { analysis: { pokemon: [] } };
      const get = jest
        .spyOn(axios, 'get')
        .mockResolvedValue({ data: analysis });
      const { result } = renderHook(
        () => useBulkTrainingAnalysisQuery(['t1', 't2']),
        { wrapper: Wrapper },
      );

      await waitFor(() => expect(result.current?.data).toEqual(analysis));
      expect(get).toHaveBeenCalledWith(
        '/api/user/training/analytics?ids=t1,t2',
      );
    });

    it('returns an empty analysis without a request when nothing is selected', async () => {
      const get = jest.spyOn(axios, 'get');
      const { result } = renderHook(() => useBulkTrainingAnalysisQuery([]), {
        wrapper: Wrapper,
      });

      await waitFor(() =>
        expect(result.current?.data.analysis.pokemon).toEqual([]),
      );
      expect(get).not.toHaveBeenCalled();
    });
  });
});
