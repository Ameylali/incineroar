import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App, ConfigProvider } from 'antd';

import { UserKeys } from '@/src/constants/query-keys';
import { StatSystem, TeamVersionSummary } from '@/src/types/api';
import { theme } from '@/src/utils/theme';

import { restoreTeamVersion } from '../actions';
import TeamVersions from './TeamVersions';

const mockGet = jest.fn();
jest.mock('axios', () => ({
  get: (...args: unknown[]) => mockGet(...args) as unknown,
}));
jest.mock('../actions', () => ({ restoreTeamVersion: jest.fn() }));
jest.mock('../../../../src/hooks/useItemQuery', () => ({
  __esModule: true,
  default: (name?: string) => ({
    data: name
      ? { sprites: { default: `https://items.test/${name}.png` } }
      : undefined,
  }),
}));
jest.mock('../../../../src/hooks/usePokemonQuery', () => ({
  __esModule: true,
  default: (name?: string) => ({
    data: name
      ? { sprites: { front_default: `https://sprites.test/${name}.png` } }
      : undefined,
  }),
}));

const SUN = 'Incineroar @ Sitrus Berry\nAbility: Intimidate\n- Fake Out';
const NO_BATTLES = { battles: 0, wins: 0, losses: 0, ties: 0 };

const versions: TeamVersionSummary[] = [
  {
    version: 3,
    isCurrent: true,
    data: `${SUN}\n`,
    createdAt: '2026-02-03T00:00:00.000Z',
    changes: [
      {
        species: 'Incineroar',
        change: 'changed',
        fields: [
          { field: 'item', from: 'Safety Goggles', to: 'Sitrus Berry' },
          { field: 'teraType', from: 'Grass', to: 'Ghost' },
          { field: 'moves', from: 'Knock Off', to: 'Will-O-Wisp, Protect' },
          { field: 'evs', from: '32 HP', to: '32 HP / 2 Atk' },
          { field: 'ivs', to: '0 Spe' },
        ],
      },
      { species: 'Amoonguss', change: 'added', fields: [] },
    ],
    record: { battles: 6, wins: 3, losses: 2, ties: 1 },
  },
  {
    version: 2,
    isCurrent: false,
    data: 'Incineroar @ Safety Goggles\n- Fake Out',
    createdAt: '2026-02-02T00:00:00.000Z',
    changes: [],
    record: NO_BATTLES,
  },
  {
    version: 1,
    isCurrent: false,
    record: { battles: 2, wins: 0, losses: 0, ties: 0 },
  },
];

const record = (wins: number, losses: number) => ({
  battles: wins + losses,
  wins,
  losses,
  ties: 0,
});

/** Four versions with enough battles to judge: 40%, 67%, 50% and 50% */
const judgedVersions: TeamVersionSummary[] = [
  record(2, 3),
  record(4, 2),
  record(3, 3),
  record(3, 3),
]
  .map((versionRecord, index) => ({
    version: index + 1,
    isCurrent: index === 3,
    record: versionRecord,
  }))
  .reverse();

/** Each changed field of the open versions, with what it changed to */
const fieldChanges = (container: HTMLElement) =>
  [...container.querySelectorAll('dt')].map((label) => [
    label.textContent,
    label.nextElementSibling?.textContent,
  ]);

const CONFIRM_TITLE = { selector: '.ant-modal-confirm-title' };

const respondWith = (summaries: TeamVersionSummary[]) =>
  mockGet.mockResolvedValue({ data: { versions: summaries } });

const renderVersions = (statSystem: StatSystem = 'evs') => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const result = render(
    <QueryClientProvider client={client}>
      <ConfigProvider theme={theme}>
        <App>
          <TeamVersions teamId="team-1" statSystem={statSystem} />
        </App>
      </ConfigProvider>
    </QueryClientProvider>,
  );
  return { ...result, client };
};

const restore = async (version: number) => {
  fireEvent.click(await screen.findByText(`v${version}`));
  fireEvent.click(await screen.findByText('Restore'));
  await screen.findByText(`Restore v${version}?`, CONFIRM_TITLE);
  fireEvent.click(
    document.querySelector<HTMLButtonElement>(
      '.ant-modal-confirm-btns .ant-btn-primary',
    )!,
  );
};

describe('TeamVersions', () => {
  beforeEach(() => jest.clearAllMocks());

  it('shows a skeleton while the versions load', () => {
    mockGet.mockReturnValue(new Promise(() => {}));
    const { container } = renderVersions();

    expect(container.querySelector('.ant-skeleton')).toBeInTheDocument();
  });

  it('lists each version newest first, with its record and changes', async () => {
    respondWith(versions);
    const { container } = renderVersions('sp');

    expect(await screen.findByText('Current')).toBeInTheDocument();
    expect(mockGet).toHaveBeenCalledWith('/api/user/team/team-1/versions');
    expect(
      screen.getAllByText(/^v\d$/).map(({ textContent }) => textContent),
    ).toEqual(['v3', 'v2', 'v1']);
    // an even record, in the tie color
    expect(screen.getByText('50% wins').style.color).toBe('rgb(250, 173, 20)');
    expect(screen.getByText('3W 2L 1T · 6 battles')).toBeInTheDocument();
    expect(screen.queryByText('small sample')).not.toBeInTheDocument();
    expect(screen.getByText('No battles')).toBeInTheDocument();
    expect(screen.getByText('2 battles, no results yet')).toBeInTheDocument();
    // the newest starts open
    expect(fieldChanges(container)).toEqual([
      ['Item', 'Safety Goggles → Sitrus Berry'],
      ['Tera Type', 'Grass → Ghost'],
      ['Moves', 'removed Knock Offadded Will-O-Wispadded Protect'],
      ['SP', '32 HP → 32 HP / 2 Atk'],
      ['IVs', 'none → 0 Spe'],
    ]);
    expect(
      [...container.querySelectorAll('.ant-collapse-content li')].map(
        (change) =>
          `${change.querySelector('strong')?.textContent} ${change.querySelector('.ant-tag')?.textContent}`,
      ),
    ).toEqual(['Incineroar Changed', 'Amoonguss Added']);

    fireEvent.click(screen.getByText('v2'));
    expect(await screen.findByText('Same sets as v1')).toBeInTheDocument();
    fireEvent.click(screen.getByText('v1'));
    expect(
      await screen.findByText('This paste is no longer kept, only its record.'),
    ).toBeInTheDocument();
  });

  it('colors what was taken out red and what was put in green', async () => {
    respondWith(versions);
    renderVersions();

    expect(
      (await screen.findByText('Safety Goggles')).closest('del')?.style.color,
    ).toBe('rgb(255, 77, 79)');
    expect(screen.getByText('Sitrus Berry').closest('ins')?.style.color).toBe(
      'rgb(82, 196, 26)',
    );
    expect(screen.getByAltText('Sitrus Berry')).toBeInTheDocument();
    const moves = [
      ...screen
        .getByText('Moves')
        .closest('dt')!
        .nextElementSibling!.querySelectorAll('.ant-tag'),
    ].map((tag) => [tag.textContent, (tag as HTMLElement).style.color]);
    expect(moves).toEqual([
      ['removed Knock Off', 'rgb(255, 77, 79)'],
      ['added Will-O-Wisp', 'rgb(82, 196, 26)'],
      ['added Protect', 'rgb(82, 196, 26)'],
    ]);
  });

  it('greys out a win rate from fewer than 5 battles with a result', async () => {
    respondWith([
      {
        version: 1,
        isCurrent: true,
        data: SUN,
        createdAt: '2026-02-01T00:00:00.000Z',
        record: { battles: 4, wins: 3, losses: 1, ties: 0 },
      },
    ]);
    renderVersions();

    expect((await screen.findByText('75% wins')).style.color).toBe(
      'rgb(183, 174, 194)',
    );
    expect(screen.getByText('small sample')).toBeInTheDocument();
  });

  it('shows how the win rate moved from the version before', async () => {
    respondWith(judgedVersions);
    renderVersions();

    expect((await screen.findByText('+27 pts vs v1')).style.color).toBe(
      'rgb(82, 196, 26)',
    );
    expect(screen.getByText('−17 pts vs v2').style.color).toBe(
      'rgb(255, 77, 79)',
    );
    expect(screen.getByText('±0 pts vs v3')).toBeInTheDocument();
  });

  it('marks the version with the best win rate', async () => {
    respondWith(judgedVersions);
    const { container } = renderVersions();

    await screen.findByText('Best');
    const headers = [...container.querySelectorAll('.ant-collapse-header')];
    expect(
      headers.map((header) => header.textContent?.includes('Best')),
    ).toEqual([false, false, true, false]);
  });

  it('sums up the versions, their record and the best one', async () => {
    respondWith(judgedVersions);
    const { container } = renderVersions();

    await screen.findByText('Best version');
    expect(
      [...container.querySelectorAll('.ant-statistic')].map(
        ({ textContent }) => textContent,
      ),
    ).toEqual(['Versions4', 'Battles23', 'Win rate52%', 'Best versionv2· 67%']);
    // 12 wins out of 23 is even, in the tie color
    const [, , winRate] = container.querySelectorAll<HTMLElement>(
      '.ant-statistic-content',
    );
    expect(winRate.style.color).toBe('rgb(250, 173, 20)');
    expect(screen.getByText('12W 11L')).toBeInTheDocument();
  });

  it('leaves out the win rate and best version until there are results', async () => {
    respondWith(
      versions.map((summary) => ({ ...summary, record: NO_BATTLES })),
    );
    const { container } = renderVersions();

    await screen.findByText('Best version');
    expect(
      [...container.querySelectorAll('.ant-statistic')].map(
        ({ textContent }) => textContent,
      ),
    ).toEqual(['Versions3', 'Battles0', 'Win rate–', 'Best version–']);
  });

  it('shows the team of each version, ringing what changed in it', async () => {
    respondWith([
      {
        ...versions[0],
        data: `${SUN}\n\nAmoonguss @ Rocky Helmet\n- Spore\n\nRillaboom\n- Fake Out`,
      },
    ]);
    const { container } = renderVersions();

    await screen.findAllByAltText('amoonguss');
    const sprites = [
      ...container.querySelectorAll<HTMLImageElement>(
        '.ant-collapse-header img',
      ),
    ].map((sprite) => {
      const slot = sprite.parentElement!.parentElement!;
      return [sprite.alt, slot.textContent, slot.style.boxShadow];
    });
    expect(sprites).toEqual([
      ['incineroar', 'changed', 'inset 0 0 0 2px #5b8fe0'],
      ['amoonguss', 'added', 'inset 0 0 0 2px #52c41a'],
      ['rillaboom', '', ''],
    ]);
  });

  it('explains versions while the team has only one', async () => {
    respondWith([
      {
        version: 1,
        isCurrent: true,
        data: SUN,
        createdAt: '2026-02-01T00:00:00.000Z',
        record: NO_BATTLES,
      },
    ]);
    renderVersions();

    expect(
      await screen.findByText(/Changing the paste of this team saves/),
    ).toBeInTheDocument();
    expect(screen.getByText('The first version')).toBeInTheDocument();
    expect(screen.queryByText('Restore')).not.toBeInTheDocument();
  });

  it('shows an error that can be retried', async () => {
    mockGet
      .mockRejectedValueOnce(new Error('Network Error'))
      .mockResolvedValueOnce({ data: { versions } });
    renderVersions();

    expect(
      await screen.findByText('Could not load the versions of this team'),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByText('Retry'));

    expect(await screen.findByText('Current')).toBeInTheDocument();
  });

  it('keeps the paste of a version hidden until asked for', async () => {
    respondWith(versions);
    const { container } = renderVersions();

    const toggle = (await screen.findByText('Show paste')).closest('button')!;
    expect(container.querySelector('pre')).toBeNull();
    expect(toggle).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(toggle);
    expect(container.querySelector('pre')).toHaveTextContent(
      /^Incineroar @ Sitrus Berry Ability: Intimidate - Fake Out$/,
    );
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(toggle).toHaveAttribute(
      'aria-controls',
      container.querySelector('pre')!.id,
    );

    fireEvent.click(screen.getByText('Hide paste'));
    expect(container.querySelector('pre')).toBeNull();
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
  });

  it('copies a version as a Showdown paste', async () => {
    const writeText = jest.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    respondWith(versions);
    renderVersions();

    fireEvent.click(await screen.findByText('Copy paste'));

    expect(
      await screen.findByText('v3 copied as a Showdown paste'),
    ).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith(SUN);
  });

  it('restores an earlier version once confirmed, then refreshes', async () => {
    jest.mocked(restoreTeamVersion).mockResolvedValue({ success: true });
    respondWith(versions);
    renderVersions();
    await screen.findByText('Current');
    respondWith([
      {
        version: 4,
        isCurrent: true,
        data: versions[1].data,
        createdAt: '2026-02-04T00:00:00.000Z',
        changes: [
          {
            species: 'Incineroar',
            change: 'changed',
            fields: [
              { field: 'item', from: 'Sitrus Berry', to: 'Safety Goggles' },
            ],
          },
        ],
        record: NO_BATTLES,
      },
      { ...versions[0], isCurrent: false },
      ...versions.slice(1),
    ]);

    await restore(2);

    expect(
      await screen.findByText('v2 is the current paste again'),
    ).toBeInTheDocument();
    expect(restoreTeamVersion).toHaveBeenCalledWith({
      id: 'team-1',
      version: 2,
    });
    await waitFor(() => expect(mockGet).toHaveBeenCalledTimes(2));
    // only the new current version is open
    await waitFor(() =>
      expect(fieldChanges(document.body)).toEqual([
        ['Item', 'Sitrus Berry → Safety Goggles'],
      ]),
    );
    expect(screen.queryByText('Same sets as v1')).toBeNull();
  });

  it('says why a version could not be restored', async () => {
    jest.mocked(restoreTeamVersion).mockResolvedValue({
      success: false,
      data: { id: 'team-1', version: 2 },
      error: 'Team version not found',
    });
    jest.spyOn(console, 'error').mockImplementation(() => {});
    respondWith(versions);
    renderVersions();

    await restore(2);

    expect(
      await screen.findByText('Team version not found'),
    ).toBeInTheDocument();
    // the versions are read again, in case the team changed meanwhile
    await waitFor(() => expect(mockGet).toHaveBeenCalledTimes(2));
  });

  it('says a version could not be restored when the server gives no reason', async () => {
    jest.mocked(restoreTeamVersion).mockResolvedValue({
      success: false,
      data: { id: 'team-1', version: 2 },
    });
    jest.spyOn(console, 'error').mockImplementation(() => {});
    respondWith(versions);
    renderVersions();

    await restore(2);

    expect(
      await screen.findByText('Could not restore this version. Try again'),
    ).toBeInTheDocument();
  });

  it('refreshes the team and the user, not other teams, once restored', async () => {
    jest.mocked(restoreTeamVersion).mockResolvedValue({ success: true });
    respondWith(versions);
    const { client } = renderVersions();
    for (const key of [
      UserKeys.team('team-1'),
      UserKeys.team('team-2'),
      UserKeys.me(),
    ]) {
      client.setQueryData(key, {});
    }

    await restore(2);

    await waitFor(() =>
      expect(client.getQueryState(UserKeys.me())?.isInvalidated).toBe(true),
    );
    expect(client.getQueryState(UserKeys.team('team-1'))?.isInvalidated).toBe(
      true,
    );
    expect(client.getQueryState(UserKeys.team('team-2'))?.isInvalidated).toBe(
      false,
    );
  });

  it('disables restoring while a version is being restored', async () => {
    jest.mocked(restoreTeamVersion).mockReturnValue(new Promise(() => {}));
    respondWith(versions);
    renderVersions();

    await restore(2);

    await waitFor(() =>
      expect(screen.getByText('Restore').closest('button')).toBeDisabled(),
    );
    expect(screen.getByText('Restore').closest('button')).toHaveClass(
      'ant-btn-loading',
    );
  });
});
