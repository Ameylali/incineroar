import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, screen, waitFor } from '@testing-library/react';
import { App } from 'antd';
import axios from 'axios';
import { PropsWithChildren } from 'react';

import { UserKeys } from '../constants/query-keys';
import { Team } from '../types/api';
import { useRestoreTeamVersionMutation } from './team-queries';

jest.mock('axios', () => ({
  post: jest.fn(),
  isAxiosError:
    jest.requireActual<typeof import('axios')>('axios').isAxiosError,
}));

const team: Team = {
  id: 'team',
  name: 'Sun',
  season: 2026,
  format: 'reg i',
  tags: [],
  parsedTeam: [],
  statSystem: 'evs',
  data: 'Torkoal @ Charcoal',
  description: '',
  createdAt: '',
  version: 3,
};

const notFound = (message: string) =>
  Object.assign(new Error('Not found'), {
    isAxiosError: true,
    response: { status: 404, data: { message } },
  });

describe('team mutations', () => {
  let client: QueryClient;
  const Wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={client}>
      <App>{children}</App>
    </QueryClientProvider>
  );
  // The queries that show the team, cached as the team page has them
  const cacheTeam = () => {
    client.setQueryData(UserKeys.team('team'), team);
    client.setQueryData(UserKeys.teamVersions('team'), []);
    client.setQueryData(UserKeys.me(), {});
  };
  const invalidated = () =>
    [UserKeys.team('team'), UserKeys.teamVersions('team'), UserKeys.me()].map(
      (key) => client.getQueryState(key)?.isInvalidated,
    );

  beforeEach(() => {
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    client.clear();
    jest.restoreAllMocks();
  });

  describe('useRestoreTeamVersionMutation', () => {
    const restore = (version: number) => {
      const { result } = renderHook(
        () => useRestoreTeamVersionMutation('team'),
        { wrapper: Wrapper },
      );
      act(() => result.current.mutate(version));
      return result;
    };

    it('restores the version and refetches the team', async () => {
      cacheTeam();
      const post = jest
        .spyOn(axios, 'post')
        .mockResolvedValue({ data: { team } });

      const result = restore(1);

      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(post).toHaveBeenCalledWith('/api/user/team/team/restore', {
        version: 1,
      });
      expect(
        await screen.findByText('v1 is the current paste again'),
      ).toBeInTheDocument();
      expect(invalidated()).toEqual([true, true, true]);
    });

    it('says what is missing, and refetches the team', async () => {
      cacheTeam();
      jest
        .spyOn(axios, 'post')
        .mockRejectedValue(notFound('Team version not found'));

      const result = restore(7);

      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(
        await screen.findByText('Team version not found'),
      ).toBeInTheDocument();
      expect(invalidated()).toEqual([true, true, true]);
    });

    it('asks to try again when the restore fails otherwise', async () => {
      jest.spyOn(axios, 'post').mockRejectedValue(new Error('Network Error'));

      const result = restore(1);

      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(
        await screen.findByText('Could not restore this version. Try again'),
      ).toBeInTheDocument();
    });
  });
});
