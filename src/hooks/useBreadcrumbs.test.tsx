import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { Breadcrumb } from 'antd';
import axios from 'axios';
import { usePathname } from 'next/navigation';

import useBreadcrumbs from './useBreadcrumbs';

jest.mock('next/navigation', () => ({ usePathname: jest.fn() }));
jest.mock('axios', () => ({
  get: jest.fn(),
  isAxiosError:
    jest.requireActual<typeof import('axios')>('axios').isAxiosError,
}));

const Breadcrumbs = () => <Breadcrumb items={useBreadcrumbs()} />;

const renderAt = (pathname: string) => {
  jest.mocked(usePathname).mockReturnValue(pathname);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <Breadcrumbs />
    </QueryClientProvider>,
  );
};

const responses = (data: Record<string, unknown>) =>
  jest.spyOn(axios, 'get').mockImplementation((url: string) => {
    const response = data[url];
    return response instanceof Error
      ? Promise.reject(response)
      : Promise.resolve({ data: response });
  });

const httpError = (status: number) =>
  Object.assign(new Error(`Status ${status}`), {
    isAxiosError: true,
    response: { status },
  });

const linkOf = (text: string) => screen.getByText(text).closest('a');

describe('useBreadcrumbs', () => {
  afterEach(() => jest.restoreAllMocks());

  it('links every section but the current one', () => {
    renderAt('/home/teams');

    expect(linkOf('Home')).toHaveAttribute('href', '/home');
    expect(screen.getByText('My teams')).toBeInTheDocument();
    expect(linkOf('My teams')).toBeNull();
  });

  it('shows names instead of ids', async () => {
    responses({
      '/api/user/training/t1': { training: { name: 'Regionals prep' } },
      '/api/user/training/t1/battle/b1': { battle: { name: 'Game 1' } },
    });
    renderAt('/home/training/t1/b1');

    expect(screen.getAllByText('…')).toHaveLength(2);
    expect(await screen.findByText('Game 1')).toBeInTheDocument();
    expect(linkOf('Regionals prep')).toHaveAttribute(
      'href',
      '/home/training/t1',
    );
    expect(linkOf('Training')).toHaveAttribute('href', '/home/training');
    expect(linkOf('Game 1')).toBeNull();
  });

  it.each([
    { pathname: '/home/teams/x1', status: 404, title: 'Not found' },
    { pathname: '/home/metagame/x1', status: 500, title: 'Unavailable' },
  ])(
    'says "$title" when the record answers $status',
    async ({ pathname, status, title }) => {
      jest.spyOn(console, 'error').mockImplementation(() => {});
      jest.spyOn(axios, 'get').mockRejectedValue(httpError(status));
      renderAt(pathname);

      expect(await screen.findByText(title)).toBeInTheDocument();
    },
  );
});
