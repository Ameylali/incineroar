import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { App } from 'antd';

import { Team } from '@/src/types/api';

import Page from './page';

const mockDeleteTeam = jest.fn();

const team = (overrides: Partial<Team> = {}): Team => ({
  id: 'team-1',
  name: 'Sun offense',
  description: '',
  data: '',
  season: 2026,
  format: 'reg f',
  tags: [],
  parsedTeam: [],
  statSystem: 'evs',
  createdAt: '2026-01-01T00:00:00.000Z',
  version: 1,
  ...overrides,
});

jest.mock('../../../src/hooks/useUserQuery', () => ({
  __esModule: true,
  default: () => ({
    isLoading: false,
    data: {
      teams: [
        team(),
        team({
          id: 'team-2',
          name: 'Rain balance',
          data: 'Pelipper @ Damp Rock\nAbility: Drizzle\n\n',
        }),
      ],
    },
  }),
}));

jest.mock('../../../src/hooks/team-queries', () => ({
  useDeleteTeamMutation: (id: string) => ({
    mutate: () => {
      mockDeleteTeam(id);
    },
    isPending: false,
  }),
}));

jest.mock('./components/TeamModals', () => ({
  EditTeamModal: () => null,
  ImportTeamModal: () => null,
}));

jest.mock('../../../src/components/TeamPreview', () => ({
  __esModule: true,
  default: () => null,
}));

const CONFIRM_TITLE = { selector: '.ant-modal-confirm-title' };

const openAction = async (name: string, action: string) => {
  fireEvent.mouseEnter(screen.getByLabelText(`Actions for ${name}`));
  fireEvent.click(await screen.findByText(action));
};

const openDelete = (name: string) => openAction(name, 'Delete');

const renderPage = () =>
  render(
    <App>
      <Page />
    </App>,
  );

describe('Teams page', () => {
  beforeEach(() => {
    mockDeleteTeam.mockClear();
  });

  it('asks for confirmation before deleting a team', async () => {
    renderPage();
    await openDelete('Rain balance');

    expect(
      await screen.findByText('Delete Rain balance?', CONFIRM_TITLE),
    ).toBeInTheDocument();
    expect(mockDeleteTeam).not.toHaveBeenCalled();

    fireEvent.click(
      document.querySelector(
        '.ant-modal-confirm-btns .ant-btn-dangerous',
      ) as HTMLElement,
    );
    await waitFor(() => expect(mockDeleteTeam).toHaveBeenCalledTimes(1));
    expect(mockDeleteTeam).toHaveBeenCalledWith('team-2');
  });

  it('keeps the team when the deletion is cancelled', async () => {
    renderPage();
    await openDelete('Sun offense');
    await screen.findByText('Delete Sun offense?', CONFIRM_TITLE);

    fireEvent.click(screen.getByText('Cancel'));

    await waitFor(() =>
      expect(
        screen.queryByText('Delete Sun offense?', CONFIRM_TITLE),
      ).not.toBeInTheDocument(),
    );
    expect(mockDeleteTeam).not.toHaveBeenCalled();
  });

  it('copies the team as a Showdown paste', async () => {
    const writeText = jest.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    renderPage();

    fireEvent.mouseEnter(screen.getByLabelText('Actions for Rain balance'));
    const copy = await screen.findByText('Copy Showdown paste');
    await act(async () => {
      fireEvent.click(copy);
      await writeText.mock.results[0]?.value;
    });

    expect(
      await screen.findByText('Team copied as a Showdown paste'),
    ).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith(
      'Pelipper @ Damp Rock\nAbility: Drizzle',
    );
  });
});
