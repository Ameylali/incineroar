import { fireEvent, render, screen } from '@testing-library/react';
import { AxiosError, AxiosResponse } from 'axios';

import { UnsensitiveUserData } from '@/src/types/api';
import { queryClient } from '@/src/utils/query-clients';

import AppLayout from './AppLayout';

const mockUserQuery = jest.fn();
const mockSignOut = jest.fn();
const mockEndRejectedSession = jest.fn();
const mockPush = jest.fn();
let mockPathname = '/home';

jest.mock('../../../src/hooks/useUserQuery', () => ({
  ...jest.requireActual<object>('../../../src/hooks/useUserQuery'),
  useClientUserQuery: () => mockUserQuery() as unknown,
}));

jest.mock('../../actions', () => ({
  signOut: () => mockSignOut() as unknown,
  endRejectedSession: () => mockEndRejectedSession() as unknown,
}));

jest.mock('../../../src/hooks/useBreadcrumbs', () => ({
  __esModule: true,
  default: () => [],
}));

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
  usePathname: () => mockPathname,
}));

const httpError = (status: number) =>
  new AxiosError('Request failed', String(status), undefined, undefined, {
    status,
  } as AxiosResponse);

const userQuery = (overrides: object = {}) => ({
  data: undefined,
  isLoading: false,
  error: null,
  refetch: jest.fn(),
  ...overrides,
});

const user = (role: UnsensitiveUserData['role']): UnsensitiveUserData => ({
  id: 'u1',
  username: 'ash',
  role,
});

// jsdom matches no breakpoint, so the layout is the phone one with a drawer
const openMenu = () => fireEvent.click(screen.getByLabelText('Open menu'));

const selectedItems = () =>
  Array.from(
    document.querySelectorAll('.ant-menu-item-selected'),
    (item) => item.textContent,
  );

describe('AppLayout', () => {
  let clearCache: jest.SpyInstance;

  beforeEach(() => {
    clearCache = jest.spyOn(queryClient, 'clear');
    mockPathname = '/home';
  });

  afterEach(() => {
    clearCache.mockRestore();
  });

  it('shows a skeleton instead of the page while the account loads', () => {
    mockUserQuery.mockReturnValue(userQuery({ isLoading: true }));

    render(<AppLayout>Team list</AppLayout>);

    expect(screen.queryByText('Team list')).toBeNull();
    expect(document.querySelector('.ant-skeleton')).not.toBeNull();
  });

  it.each([401, 403])(
    'ends the session and drops cached data when the server answers %i',
    (status) => {
      mockUserQuery.mockReturnValue(userQuery({ error: httpError(status) }));

      render(<AppLayout>Team list</AppLayout>);

      expect(screen.queryByText('Team list')).toBeNull();
      expect(clearCache).toHaveBeenCalled();
      expect(mockEndRejectedSession).toHaveBeenCalledTimes(1);
    },
  );

  it('offers to retry or sign out when the account cannot be loaded', () => {
    const refetch = jest.fn();
    mockUserQuery.mockReturnValue(
      userQuery({ error: httpError(500), refetch }),
    );

    render(<AppLayout>Team list</AppLayout>);

    expect(screen.getByText('Could not load your account')).toBeInTheDocument();
    expect(mockEndRejectedSession).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText('Try again'));
    expect(refetch).toHaveBeenCalledTimes(1);

    expect(clearCache).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Sign out'));
    expect(clearCache).toHaveBeenCalledTimes(1);
    expect(mockSignOut).toHaveBeenCalledTimes(1);
  });

  it('renders the page with the navigation for a signed in user', () => {
    mockUserQuery.mockReturnValue(userQuery({ data: user('user') }));

    render(<AppLayout>Team list</AppLayout>);

    expect(screen.getByText('Team list')).toBeInTheDocument();
    openMenu();
    expect(screen.queryByText('Admin')).toBeNull();

    fireEvent.click(screen.getByText('Training'));
    expect(mockPush).toHaveBeenCalledWith('/home/training');

    openMenu();
    fireEvent.click(screen.getByText('Account'));
    expect(mockPush).toHaveBeenCalledWith('/home/account');
  });

  it('adds the admin menu for admins', () => {
    mockUserQuery.mockReturnValue(userQuery({ data: user('admin') }));

    render(<AppLayout>Team list</AppLayout>);
    openMenu();

    expect(screen.getByText('Admin')).toBeInTheDocument();
  });

  it('selects only the menu item of the current page', () => {
    mockUserQuery.mockReturnValue(userQuery({ data: user('user') }));
    const { rerender } = render(<AppLayout>Team list</AppLayout>);
    const goTo = (pathname: string) => {
      mockPathname = pathname;
      rerender(<AppLayout>Team list</AppLayout>);
    };
    openMenu();
    expect(selectedItems()).toEqual([]);

    fireEvent.click(screen.getByText('Teams'));
    goTo('/home/teams');
    expect(selectedItems()).toEqual(['Teams']);

    // Account is in the other menu
    fireEvent.click(screen.getByText('Account'));
    goTo('/home/account');
    expect(selectedItems()).toEqual(['Account']);

    goTo('/home/training/a-training-id');
    expect(selectedItems()).toEqual(['Training']);
  });

  it('selects the admin metagame page under Admin, not Metagame', () => {
    mockUserQuery.mockReturnValue(userQuery({ data: user('admin') }));
    mockPathname = '/home/metagame/admin';

    render(<AppLayout>Team list</AppLayout>);
    openMenu();
    fireEvent.click(screen.getByText('Admin'));

    expect(selectedItems()).toEqual(['Metagame']);
    expect(screen.getByText('Admin').closest('.ant-menu-submenu')).toHaveClass(
      'ant-menu-submenu-selected',
    );
  });
});
