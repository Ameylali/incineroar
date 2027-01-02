import {
  fireEvent,
  render as baseRender,
  screen,
} from '@testing-library/react';
import { ConfigProvider, Tabs } from 'antd';

import {
  BattlePokemonAnalytics,
  MatchupAnalytics,
  TrainingAnalytics,
} from '@/src/types/api';
import { theme } from '@/src/utils/theme';

import {
  TrainingMatchupAnalyticsTable,
  TrainingPokemonKeyActionsTable,
  TrainingPokemonKoOrFaintAnalyticsTable,
  TrainingPokemonMovesAnalyticsTable,
} from './Analytics';
import { createAnalyticsTabItems, NoBattlesAlert } from './AnalyticsTabs';

jest.mock('../../../../src/hooks/usePokemonQuery', () => ({
  __esModule: true,
  default: (name?: string) => ({
    data: name
      ? { sprites: { front_default: `https://sprites.test/${name}.png` } }
      : undefined,
  }),
}));

const matchup = (overrides: Partial<MatchupAnalytics> = {}) => ({
  pokemon: ['Incineroar', 'Rillaboom'],
  results: [
    { result: 'loose', count: 1 },
    { result: 'win', count: 6 },
    { result: 'tie', count: 1 },
  ],
  usageCount: 8,
  ...overrides,
});

const pokemon = (
  overrides: Partial<BattlePokemonAnalytics> = {},
): BattlePokemonAnalytics => ({
  pokemon: 'Incineroar',
  usageCount: 4,
  moves: [{ move: 'Fake Out', averageUsage: 0.5, averageUsageByMatch: 1.25 }],
  performance: {
    ko: { count: 3, matchups: [{ pokemon: 'Flutter Mane', count: 2 }] },
    faint: { count: 1, matchups: [] },
    damage: null,
  },
  ...overrides,
});

const analysis = (
  overrides: Partial<TrainingAnalytics> = {},
): TrainingAnalytics => ({
  matchups: { all: [matchup()], openings: [] },
  pokemon: [pokemon()],
  keyActions: {
    kos: [],
    faints: [],
    switches: [],
    pokemonKeyActions: { byMe: [], byRival: [] },
  },
  ...overrides,
});

// The charts read the app's custom color tokens
const render = (node: React.ReactElement) =>
  baseRender(node, {
    wrapper: ({ children }) => (
      <ConfigProvider theme={theme}>{children}</ConfigProvider>
    ),
  });

const barSegments = (container: HTMLElement) =>
  [...container.querySelectorAll<HTMLDivElement>('div[title]')].map(
    (segment) => [segment.title, segment.textContent],
  );

describe('NoBattlesAlert', () => {
  it('explains the empty analysis until there are battles', () => {
    const { rerender } = render(
      <NoBattlesAlert
        analysis={analysis({ matchups: { all: [], openings: [] } })}
      />,
    );
    expect(screen.getByText('No battles to analyze yet')).toBeInTheDocument();

    rerender(<NoBattlesAlert analysis={analysis()} />);
    expect(screen.queryByText('No battles to analyze yet')).toBeNull();
  });
});

describe('TrainingMatchupAnalyticsTable', () => {
  it('charts results wins first and labels only the wide segments', () => {
    const { results } = matchup();
    const { container } = render(
      <TrainingMatchupAnalyticsTable matchups={[matchup({ results })]} />,
    );

    expect(screen.getByAltText('incineroar')).toBeInTheDocument();
    expect(screen.getByAltText('rillaboom')).toBeInTheDocument();
    expect(barSegments(container)).toEqual([
      ['win: 6', '75%'],
      ['tie: 1', ''],
      ['loss: 1', ''],
    ]);
    expect(results.map(({ result }) => result)).toEqual([
      'loose',
      'win',
      'tie',
    ]);
  });

  it('draws no chart for a matchup without results', () => {
    const { container } = render(
      <TrainingMatchupAnalyticsTable matchups={[matchup({ results: [] })]} />,
    );

    expect(barSegments(container)).toEqual([]);
  });

  it('expands a matchup into its pairings', () => {
    render(
      <TrainingMatchupAnalyticsTable
        matchups={[
          matchup({
            pairings: [matchup({ pokemon: ['Amoonguss'], usageCount: 3 })],
          }),
        ]}
      />,
    );
    expect(screen.queryByAltText('amoonguss')).toBeNull();

    fireEvent.click(screen.getByLabelText('Expand row'));

    expect(screen.getByAltText('amoonguss')).toBeInTheDocument();
  });
});

describe('TrainingPokemonMovesAnalyticsTable', () => {
  it('shows move usage as a percentage and the expected uses per match', () => {
    render(
      <TrainingPokemonMovesAnalyticsTable pokemonAnalytics={[pokemon()]} />,
    );

    fireEvent.click(screen.getByLabelText('Expand row'));

    expect(screen.getByText('Fake Out')).toBeInTheDocument();
    expect(screen.getByText('50.00%')).toBeInTheDocument();
    expect(screen.getByText('1.25')).toBeInTheDocument();
  });
});

describe('TrainingPokemonKoOrFaintAnalyticsTable', () => {
  it('totals KOs and breaks them down by the Pokémon knocked out', () => {
    render(
      <TrainingPokemonKoOrFaintAnalyticsTable
        pokemonAnalytics={[pokemon()]}
        columnTitle="KOs"
        dataIndex="ko"
      />,
    );

    expect(screen.getByText('Total KOs')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Expand row'));

    expect(screen.getByText('Flutter Mane')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
  });

  it('does not offer to expand a Pokémon that never fainted', () => {
    const { container } = render(
      <TrainingPokemonKoOrFaintAnalyticsTable
        pokemonAnalytics={[pokemon()]}
        columnTitle="Faints"
        dataIndex="faint"
      />,
    );

    // antd keeps a hidden placeholder button in rows that cannot expand
    expect(screen.getByLabelText('Expand row')).toHaveClass(
      'ant-table-row-expand-icon-spaced',
    );
    expect(container.querySelector('.ant-table-expanded-row')).toBeNull();
  });
});

describe('TrainingPokemonKeyActionsTable', () => {
  it('lists the Pokémon used for a key action, most used first', async () => {
    const pokemonUsage = [
      { pokemon: 'Farigiraf', count: 1 },
      { pokemon: 'Indeedee', count: 4 },
    ];
    render(
      <TrainingPokemonKeyActionsTable
        pokemonKeyActions={[
          { name: 'Trick Room', pokemonUsage, actionUsage: [] },
        ]}
      />,
    );

    fireEvent.click(screen.getByText('View Pokemon usage'));

    const items = await screen.findAllByText(/^(Farigiraf|Indeedee): \d$/);
    expect(items.map((item) => item.textContent)).toEqual([
      'Indeedee: 4',
      'Farigiraf: 1',
    ]);
    expect(pokemonUsage.map(({ pokemon }) => pokemon)).toEqual([
      'Farigiraf',
      'Indeedee',
    ]);
  });
});

describe('createAnalyticsTabItems', () => {
  const TAB = '[role=tab]';

  it('groups the analysis into matchup, Pokémon and key action tabs', () => {
    render(<Tabs items={createAnalyticsTabItems(analysis())} />);

    const tab = (name: string) => screen.getByText(name, { selector: TAB });
    expect(tab('All Matches')).toBeInTheDocument();
    expect(screen.queryByText('Faints', { selector: TAB })).toBeNull();

    fireEvent.click(tab('Pokemon'));
    expect(tab('Faints')).toBeInTheDocument();

    fireEvent.click(tab('Key Actions'));
    expect(tab('My pokemon key actions')).toBeInTheDocument();
  });
});
