import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App, ConfigProvider } from 'antd';

import { UserKeys } from '@/src/constants/query-keys';
import { StatSystem, TeamVersionSummary } from '@/src/types/api';
import { theme } from '@/src/utils/theme';

import TeamVersions from './TeamVersions';

const mockGet = jest.fn();
const mockPost = jest.fn();
jest.mock('axios', () => ({
  get: (...args: unknown[]) => mockGet(...args) as unknown,
  post: (...args: unknown[]) => mockPost(...args) as unknown,
  isAxiosError:
    jest.requireActual<typeof import('axios')>('axios').isAxiosError,
}));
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
  [...container.querySelectorAll('.ant-collapse-item-active dt')].map(
    (label) => [label.textContent, label.nextElementSibling?.textContent],
  );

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
    // tinted with the theme's purple, not antd's light green preset
    expect(screen.getByText('Current').style.color).toBe('rgb(200, 134, 222)');
    expect(screen.getByText('Current')).not.toHaveClass('ant-tag-green');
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

  it('charts the win rate of each version with results, oldest first', async () => {
    respondWith(judgedVersions);
    renderVersions();

    await screen.findByText('Win rate by version');
    const points = [
      ...document.querySelectorAll<HTMLButtonElement>('figure button'),
    ];
    expect(points.map((point) => point.getAttribute('aria-label'))).toEqual([
      'v1: 40% wins, 2W 3L, 5 battles',
      'v2: 67% wins, 4W 2L, 6 battles',
      'v3: 50% wins, 3W 3L, 6 battles',
      'v4: 50% wins, 3W 3L, 6 battles',
    ]);
    // a column each, as high as the win rate
    expect([points[0].style.left, points[0].style.top]).toEqual([
      '12.5%',
      '60%',
    ]);
    expect([points[3].style.left, points[3].style.top]).toEqual([
      '87.5%',
      '50%',
    ]);
    // colored as the record, as the 40% of v1 is bad and the 67% of v2 good
    const dot = (point: HTMLElement) => point.lastElementChild as HTMLElement;
    expect(dot(points[0]).style.background).toBe('rgb(255, 77, 79)');
    expect(dot(points[1]).style.background).toBe('rgb(82, 196, 26)');
    expect(dot(points[2]).style.background).toBe('rgb(250, 173, 20)');
  });

  it('leaves out the chart until two versions have results', async () => {
    respondWith(versions);
    renderVersions();

    await screen.findByText('Current');
    expect(screen.queryByText('Win rate by version')).toBeNull();
  });

  it('charts the newest versions, small samples hollow', async () => {
    const many = Array.from({ length: 22 }, (_, index) => ({
      version: index + 1,
      isCurrent: index === 21,
      record: index === 21 ? record(1, 0) : record(3, 2),
    })).reverse();
    respondWith(many);
    renderVersions();

    await screen.findByText('Win rate by version');
    const points = document.querySelectorAll('figure button');
    expect(points).toHaveLength(20);
    expect(points[0]).toHaveAttribute(
      'aria-label',
      'v3: 60% wins, 3W 2L, 5 battles',
    );
    expect((points[19].lastElementChild as HTMLElement).style.background).toBe(
      'rgb(18, 18, 26)',
    );
    expect(
      screen.getByText('Showing the newest 20 of 22 versions with results.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'Hollow points have fewer than 5 battles with a result.',
      ),
    ).toBeInTheDocument();
  });

  it('opens and scrolls to the version of a point', async () => {
    // jsdom doesn't scroll
    const scrollIntoView = jest.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    respondWith(judgedVersions);
    renderVersions();

    fireEvent.click(
      await screen.findByLabelText('v2: 67% wins, 4W 2L, 6 battles'),
    );

    const header = (version: number) =>
      screen
        .getByText(`v${version}`, { selector: '.ant-collapse-header *' })
        .closest('.ant-collapse-header');
    expect(header(2)).toHaveAttribute('aria-expanded', 'true');
    expect(header(4)).toHaveAttribute('aria-expanded', 'true');
    expect(header(2)).toHaveFocus();
    // once it is open
    await waitFor(() =>
      expect(scrollIntoView).toHaveBeenCalledWith({
        behavior: 'smooth',
        block: 'start',
      }),
    );
    expect(scrollIntoView.mock.contexts[0]).toBe(
      header(2)?.closest('.ant-collapse-item'),
    );
    delete (Element.prototype as Partial<Element>).scrollIntoView;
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
    mockPost.mockResolvedValue({ data: { team: {} } });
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
    expect(mockPost).toHaveBeenCalledWith('/api/user/team/team-1/restore', {
      version: 2,
    });
    await waitFor(() => expect(mockGet).toHaveBeenCalledTimes(2));
    // only the new current version is open
    await waitFor(() =>
      expect(fieldChanges(document.body)).toEqual([
        ['Item', 'Sitrus Berry → Safety Goggles'],
      ]),
    );
    const open = document.querySelectorAll(
      '.ant-collapse-header[aria-expanded="true"]',
    );
    expect(open).toHaveLength(1);
    expect(open[0]).toHaveTextContent(/^v4Current/);
  });

  it('says why a version could not be restored', async () => {
    mockPost.mockRejectedValue({
      isAxiosError: true,
      response: { status: 404, data: { message: 'Team version not found' } },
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

  it("says a version could not be restored when the server can't say why", async () => {
    mockPost.mockRejectedValue({
      isAxiosError: true,
      response: { status: 500, data: { message: 'Unexpected error' } },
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
    mockPost.mockResolvedValue({ data: { team: {} } });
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
    mockPost.mockReturnValue(new Promise(() => {}));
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
