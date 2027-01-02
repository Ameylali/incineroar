import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react';
import { App } from 'antd';
import axios from 'axios';
import { PropsWithChildren } from 'react';

import { createBattle } from '../../app/home/training/actions';
import NewBattle from '../../app/home/training/components/NewBattle';
import { TrainingKeys, UserKeys } from '../constants/query-keys';
import { ExposedUser, Training } from '../types/api';
import { GET_TRAINING } from '../types/endpoints';
import { useDeleteTeamMutation } from './team-queries';

jest.mock('axios', () => ({
  delete: jest.fn(),
  isAxiosError:
    jest.requireActual<typeof import('axios')>('axios').isAxiosError,
}));
jest.mock('../../app/home/training/actions', () => ({
  createBattle: jest.fn(),
}));

const training: Training = {
  id: 't',
  name: 'Training',
  description: '',
  isDefault: false,
  battles: [],
  createdAt: '',
};

const user: ExposedUser = {
  id: 'user',
  username: 'user',
  role: 'user',
  createdAt: '',
  teams: [
    {
      id: 'team',
      name: 'Team',
      season: 2026,
      format: '',
      tags: [],
      parsedTeam: [],
      statSystem: 'evs',
      data: '',
      description: '',
      createdAt: '',
      version: 1,
    },
  ],
};

describe('async mutation UI', () => {
  let client: QueryClient;
  const Wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={client}>
      <App>{children}</App>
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

  it('removes a team before DELETE resolves and restores it on network failure', async () => {
    client.setQueryData(UserKeys.me(), user);
    let reject!: (error: Error) => void;
    const deleteRequest = jest.spyOn(axios, 'delete').mockImplementation(
      () =>
        new Promise((_resolve, fail) => {
          reject = fail;
        }),
    );
    const { result } = renderHook(() => useDeleteTeamMutation('team'), {
      wrapper: Wrapper,
    });
    act(() => result.current.mutate());
    await waitFor(() => expect(deleteRequest).toHaveBeenCalledTimes(1));
    expect(client.getQueryData<ExposedUser>(UserKeys.me())?.teams).toEqual([]);
    act(() => reject(new Error('Network unavailable')));
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(client.getQueryData(UserKeys.me())).toEqual(user);
    expect(
      await screen.findByText('Could not delete team. Try again'),
    ).toBeInTheDocument();
  });

  it('keeps a team removed if the server says it is already gone', async () => {
    client.setQueryData(UserKeys.me(), user);
    jest.spyOn(axios, 'delete').mockRejectedValue(
      Object.assign(new Error('Not found'), {
        isAxiosError: true,
        response: { status: 404 },
      }),
    );
    const { result } = renderHook(() => useDeleteTeamMutation('team'), {
      wrapper: Wrapper,
    });
    act(() => result.current.mutate());
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(client.getQueryData<ExposedUser>(UserKeys.me())?.teams).toEqual([]);
  });

  it('adds a temporary battle immediately and rolls back server-reported failure', async () => {
    client.setQueryData<GET_TRAINING>(TrainingKeys.training('t'), { training });
    let resolve!: (value: Awaited<ReturnType<typeof createBattle>>) => void;
    jest.mocked(createBattle).mockImplementation(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    );
    const onError = jest.fn();
    render(
      <Wrapper>
        <NewBattle trainingId="t" onError={onError} />
      </Wrapper>,
    );
    fireEvent.click(screen.getByText('New battle'));
    await waitFor(() => expect(createBattle).toHaveBeenCalledTimes(1));
    const pending = client.getQueryData<GET_TRAINING>(
      TrainingKeys.training('t'),
    )?.training.battles;
    expect(pending).toHaveLength(1);
    expect(pending?.[0].id).toMatch(/^optimistic:/);
    act(() => resolve({ battle: null, message: 'Battle limit exceeded' }));
    await waitFor(() =>
      expect(onError).toHaveBeenCalledWith('Battle limit exceeded'),
    );
    await waitFor(() =>
      expect(
        client.getQueryData<GET_TRAINING>(TrainingKeys.training('t'))?.training
          .battles,
      ).toEqual([]),
    );
  });
});
