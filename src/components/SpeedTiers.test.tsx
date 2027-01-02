import { act, fireEvent, render, screen } from '@testing-library/react';

import { PokemonSet } from '../services/pokemon';
import TeamService from '../services/pokemon/team';
import { StatSystem } from '../types/api';
import { GET_FORMAT_USAGE, GET_TOURNAMENT_FORMATS } from '../types/endpoints';
import Matchups from './matchups/Matchups';

interface MockPokemon {
  // atk, def, spa, spd, spe
  stats: number[];
  types: string[];
  ability?: string;
  /** The form PokéAPI gives for the species */
  form?: string;
}

const POKEDEX: Record<string, MockPokemon> = {
  'flutter mane': { stats: [55, 55, 135, 135, 135], types: ['ghost', 'fairy'] },
  incineroar: { stats: [115, 90, 80, 90, 60], types: ['fire', 'dark'] },
  grimmsnarl: { stats: [120, 65, 95, 75, 60], types: ['dark', 'fairy'] },
  venusaur: { stats: [82, 83, 100, 100, 80], types: ['grass', 'poison'] },
  'venusaur-mega': {
    stats: [100, 123, 122, 120, 80],
    types: ['grass', 'poison'],
    ability: 'thick-fat',
  },
  swampert: { stats: [110, 90, 85, 90, 60], types: ['water', 'ground'] },
  'swampert-mega': {
    stats: [150, 110, 95, 110, 70],
    types: ['water', 'ground'],
    ability: 'swift-swim',
  },
  meowstic: {
    stats: [48, 76, 83, 81, 104],
    types: ['psychic'],
    form: 'meowstic-male',
  },
  'meowstic-male-mega': { stats: [48, 76, 83, 81, 124], types: ['psychic'] },
  'terapagos-terastal': { stats: [95, 110, 105, 110, 85], types: ['normal'] },
  'landorus-therian': {
    stats: [145, 90, 105, 80, 91],
    types: ['ground', 'flying'],
  },
  hawlucha: {
    stats: [92, 75, 74, 63, 118],
    types: ['fighting', 'flying'],
    ability: 'unburden',
  },
};
const STAT_NAMES = [
  'attack',
  'defense',
  'special-attack',
  'special-defense',
  'speed',
];

const mockRefetch = jest.fn();
let mockPending: string[] = [];
const mockQuery = (name: string) => {
  if (mockPending.includes(name)) return { isLoading: true, isError: false };
  const pokemon = POKEDEX[name];
  if (!pokemon) return { isError: true, refetch: mockRefetch };
  const { stats, types, ability, form = name } = pokemon;
  return {
    isError: false,
    data: {
      name: form,
      species: { name },
      abilities: ability ? [{ ability: { name: ability } }] : [],
      stats: stats.map((base_stat, index) => ({
        base_stat,
        stat: { name: STAT_NAMES[index] },
      })),
      types: types.map((type) => ({ type: { name: type } })),
    },
  };
};

jest.mock('../hooks/usePokemonQuery', () => ({
  __esModule: true,
  default: () => ({ data: undefined }),
  usePokemonQueries: (names: string[]) => names.map(mockQuery),
}));
jest.mock('../hooks/pokemon-queries', () => ({
  useAllPokemonQuery: () => ({
    data: [
      'landorus-incarnate',
      'landorus-therian',
      'meowstic-male-mega',
      'swampert-mega',
      'venusaur-mega',
    ],
  }),
  useAllItemsQuery: () => ({ data: ['sitrus-berry', 'venusaurite'] }),
}));

interface MockUsage {
  data?: GET_FORMAT_USAGE;
  isError?: boolean;
  isFetching?: boolean;
}
const mockUsageRefetch = jest.fn();
// Every format's ranking, unless it has its own
let mockUsage: MockUsage = {};
let mockUsageByFormat: Record<string, MockUsage> = {};
const mockUsageQueries = jest.fn((formats: string[]) =>
  formats.map((format) => ({
    refetch: mockUsageRefetch,
    ...(mockUsageByFormat[format] ?? mockUsage),
  })),
);
const mockFormatsRefetch = jest.fn();
let mockFormats: {
  data?: GET_TOURNAMENT_FORMATS;
  isLoading?: boolean;
  isError?: boolean;
} = {};
jest.mock('../hooks/tournament-queries', () => ({
  useFormatUsageQueries: (formats: string[]) => mockUsageQueries(formats),
  useTournamentFormatsQuery: () => ({
    refetch: mockFormatsRefetch,
    ...mockFormats,
  }),
}));

interface MockSaveOptions {
  onSuccess: () => void;
}
const mockSave = jest.fn<void, [string, MockSaveOptions]>();
let mockSaving = false;
jest.mock('../hooks/team-queries', () => ({
  useSaveTeamVersionMutation: () => ({
    mutate: mockSave,
    isPending: mockSaving,
  }),
}));

const USAGE: GET_FORMAT_USAGE = {
  tournaments: 1,
  teams: 10,
  pokemon: [
    {
      species: 'flutter mane',
      usage: 0.5,
      builds: [{ share: 0.6 }, { item: 'Choice Scarf', share: 0.4 }],
    },
    {
      species: 'venusaur',
      usage: 0.2,
      builds: [{ item: 'Venusaurite', ability: 'Chlorophyll', share: 1 }],
    },
  ],
};

const FORMATS: GET_TOURNAMENT_FORMATS = {
  formats: [
    { format: 'Regulation Set M-D', tournaments: 3 },
    { format: 'Reg I', tournaments: 12 },
    { format: 'Reg H', tournaments: 1 },
  ],
};

const rows = (container: HTMLElement) =>
  [...container.querySelectorAll('.ant-list-item')].map(
    (row) => row.textContent,
  );

// The hidden accessibility list repeats option values, so pick the visible one
const choose = (select: string, option: string, search?: string) => {
  const input = screen.getByLabelText(select, { selector: 'input' });
  fireEvent.mouseDown(input);
  if (search) fireEvent.change(input, { target: { value: search } });
  const item = [
    ...document.querySelectorAll('.ant-select-item-option-content'),
  ].find((each) => each.textContent === option);
  fireEvent.click(item!);
};

// Leaves each Pokémon's own Speed only
const withoutModifiers = () => {
  fireEvent.click(screen.getByLabelText('×2 for your team'));
  fireEvent.click(screen.getByLabelText('×2 for others'));
};

const renderTiers = (
  team: Partial<PokemonSet>[],
  statSystem: StatSystem = 'evs',
  paste = '',
) =>
  render(
    <Matchups
      teamId="team-1"
      paste={paste}
      team={team}
      statSystem={statSystem}
      format="reg m-d"
    />,
  );

const fastest = {
  nature: 'Timid',
  evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 252 },
};

describe('SpeedTiers', () => {
  beforeEach(() => {
    mockSave.mockClear();
    mockSaving = false;
    mockPending = [];
    mockUsage = { data: USAGE };
    mockUsageByFormat = {};
    mockFormats = { data: FORMATS };
  });

  it('lists the team fastest first, under Tailwind too', () => {
    const { container } = renderTiers([
      { species: 'incineroar', item: 'Choice Scarf' },
      { species: 'flutter mane', ...fastest },
    ]);

    expect(rows(container)).toEqual([
      '410flutter mane×2: Tailwind, +2',
      '240incineroarChoice Scarf×2: Tailwind, +2',
      '205flutter mane',
      '120incineroarChoice Scarf',
    ]);
  });

  it('groups modifiers that give the same Speed', () => {
    const { container } = renderTiers([
      { species: 'venusaur', ability: 'Chlorophyll' },
    ]);

    expect(rows(container)[0]).toBe('200venusaur×2: Tailwind, +2, Chlorophyll');
  });

  it('switches modifier groups and Trick Room', () => {
    const { container } = renderTiers([
      { species: 'flutter mane', ...fastest },
      { species: 'incineroar' },
    ]);

    fireEvent.click(screen.getByLabelText('×2 for your team'));
    fireEvent.click(screen.getByLabelText('×2/3 for your team'));
    fireEvent.click(screen.getByText('Trick Room: slowest first'));

    expect(rows(container)).toEqual([
      '53incineroar×2/3: -1',
      '80incineroar',
      '136flutter mane×2/3: -1',
      '205flutter mane',
    ]);
  });

  it("adds a Mega Stone holder's Mega, with the Mega's ability", () => {
    const { container } = renderTiers([
      { species: 'swampert', item: 'Swampertite', ability: 'Torrent' },
      { species: 'flutter mane', item: 'Venusaurite' },
    ]);

    expect(rows(container)).toEqual([
      '310flutter mane×2: Tailwind, +2',
      '180swampertMega×2: Tailwind, +2, Swift Swim',
      '160swampert×2: Tailwind, +2',
      '155flutter mane',
      '90swampertMega',
      '80swampert',
    ]);
  });

  it("finds the Mega of the Pokémon's form, and doesn't tie them", () => {
    const { container } = renderTiers([
      { species: 'meowstic', item: 'Meowsticite' },
      { species: 'venusaur', item: 'Venusaurite' },
    ]);
    withoutModifiers();

    expect(rows(container)).toEqual([
      '144meowsticMega',
      '124meowstic',
      '100venusaur',
      '100venusaurMega',
    ]);
  });

  it('battles Terapagos in its Terastal Form', () => {
    const { container } = renderTiers([{ species: 'terapagos' }]);
    withoutModifiers();

    expect(rows(container)).toEqual(['105terapagosTerastal']);
  });

  it('flags speed ties between Pokémon', () => {
    renderTiers([{ species: 'incineroar' }, { species: 'grimmsnarl' }]);

    expect(screen.getAllByText('Tie')).toHaveLength(4);
  });

  it('compares with a spread of another Pokémon, until removed', () => {
    const { container } = renderTiers([{ species: 'incineroar' }]);
    withoutModifiers();

    choose('Pokémon to compare with', 'landorus-therian');
    fireEvent.click(screen.getByText('Compare'));

    expect(rows(container)).toEqual([
      '157landorus-therianFastest',
      '80incineroarYour team',
    ]);

    fireEvent.click(
      screen.getByLabelText('Stop comparing with landorus-therian (Fastest)'),
    );

    expect(rows(container)).toEqual(['80incineroar']);
  });

  it('sets the team apart once compared with others', () => {
    const { container } = renderTiers([
      { species: 'incineroar' },
      { species: 'grimmsnarl' },
    ]);
    withoutModifiers();
    const teamTags = () =>
      [...container.querySelectorAll('.ant-list-item .ant-tag')].filter(
        (tag) => tag.textContent === 'Your team',
      );
    expect(teamTags()).toHaveLength(0);

    choose('Pokémon to compare with', 'landorus-therian');
    fireEvent.click(screen.getByText('Compare'));

    expect(teamTags()).toHaveLength(2);
    const items = [...container.querySelectorAll('.ant-list-item')];
    // Its Speed is in bold, and only the team's names
    expect(
      items.map((row) =>
        [...row.querySelectorAll('strong')].map((each) => each.textContent),
      ),
    ).toEqual([['157'], ['80', 'incineroar'], ['80', 'grimmsnarl']]);
    expect((items[1] as HTMLElement).style.boxShadow).toContain('inset 3px');
    expect((items[0] as HTMLElement).style.boxShadow).toBe('');
  });

  it('applies each modifier group to the team or to the others', () => {
    const { container } = renderTiers([{ species: 'incineroar' }]);
    choose('Pokémon to compare with', 'landorus-therian');
    fireEvent.click(screen.getByText('Compare'));

    fireEvent.click(screen.getByLabelText('×2 for others'));

    expect(screen.getByLabelText('×2 for others')).not.toBeChecked();
    expect(rows(container)).toEqual([
      '160incineroarYour team×2: Tailwind, +2',
      '157landorus-therianFastest',
      '80incineroarYour team',
    ]);

    fireEvent.click(screen.getByLabelText('×2 for your team'));
    fireEvent.click(screen.getByLabelText('×2 for others'));

    expect(rows(container)).toEqual([
      '314landorus-therianFastest×2: Tailwind, +2',
      '157landorus-therianFastest',
      '80incineroarYour team',
    ]);
  });

  it('compares with each spread once', () => {
    renderTiers([]);

    choose('Pokémon to compare with', 'landorus-therian');
    fireEvent.click(screen.getByText('Compare'));
    choose('Pokémon to compare with', 'landorus-therian');
    fireEvent.click(screen.getByText('Compare'));

    expect(
      screen.getAllByLabelText(
        'Stop comparing with landorus-therian (Fastest)',
      ),
    ).toHaveLength(1);
  });

  it('compares once a Pokémon is chosen, then clears the choice', () => {
    renderTiers([]);
    const compare = () => screen.getByText('Compare').closest('button');
    expect(compare()).toBeDisabled();

    choose('Pokémon to compare with', 'landorus-therian');
    expect(compare()).toBeEnabled();
    fireEvent.click(screen.getByText('Compare'));

    expect(compare()).toBeDisabled();
    expect(
      screen.getByLabelText('Stop comparing with landorus-therian (Fastest)'),
    ).toBeInTheDocument();
  });

  it('compares with stat point spreads in Champions', () => {
    const { container } = renderTiers([], 'sp');

    choose('Their Speed spread', 'Slowest: no SP, -Spe nature');
    choose('Pokémon to compare with', 'landorus-therian');
    fireEvent.click(screen.getByText('Compare'));

    // (91 + 20) * 0.9
    expect(rows(container)).toContain('99landorus-therianSlowest');
  });

  it('compares with the most used builds of the top 50, until removed', () => {
    const { container } = renderTiers([{ species: 'incineroar' }]);
    withoutModifiers();
    expect(mockUsageQueries).toHaveBeenLastCalledWith([]);

    fireEvent.click(screen.getByText('Top 50 of reg m-d'));

    expect(mockUsageQueries).toHaveBeenLastCalledWith(['reg m-d']);
    expect(
      screen.getByText(
        'The 2 most used Pokémon in reg m-d on 10 teams from 1 tournament',
      ),
    ).toBeInTheDocument();
    // Its Mega has its own ability, and keeps neither it nor the Mega Stone
    expect(rows(container)).toEqual([
      '307flutter maneFastest20% of teamsChoice Scarf',
      '205flutter maneFastest30% of teams',
      '145venusaurFastestChlorophyllVenusaurite20% of teams',
      '145venusaurMegaFastest20% of teams',
      '80incineroarYour team',
    ]);

    fireEvent.click(
      screen.getByLabelText(
        'Stop comparing with the top 50 of reg m-d (Fastest)',
      ),
    );

    expect(rows(container)).toEqual(['80incineroar']);
  });

  it('doubles the top 50 with Unburden only when they hold an item', () => {
    mockUsage = {
      data: {
        tournaments: 1,
        teams: 10,
        pokemon: [
          {
            species: 'hawlucha',
            usage: 0.5,
            builds: [
              { item: 'White Herb', ability: 'Unburden', share: 0.6 },
              { ability: 'Unburden', share: 0.4 },
            ],
          },
        ],
      },
    };
    const { container } = renderTiers([]);

    fireEvent.click(screen.getByText('Top 50 of reg m-d'));

    // (118 * 2 + 31 + 63) / 2 + 5, then the nature
    expect(rows(container)).toEqual([
      '374hawluchaFastestUnburden30% of teams×2: Tailwind, +2, Unburden',
      '374hawluchaFastestUnburdenNo item20% of teams×2: Tailwind, +2',
      '187hawluchaFastestUnburden30% of teams',
      '187hawluchaFastestUnburdenNo item20% of teams',
    ]);
  });

  it('adds the top 50 once per spread', () => {
    const { container } = renderTiers([]);
    withoutModifiers();

    fireEvent.click(screen.getByText('Top 50 of reg m-d'));
    expect(
      screen.getByText('Top 50 of reg m-d').closest('button'),
    ).toBeDisabled();
    choose('Their Speed spread', 'Slowest: no EVs, 0 IVs, -Spe nature');
    fireEvent.click(screen.getByText('Top 50 of reg m-d'));

    expect(rows(container)).toHaveLength(8);
    // (135 + 5) * 0.9
    expect(rows(container)).toContain('126flutter maneSlowest30% of teams');
  });

  it.each([
    [['grimmsnarl'], 'its sets: grimmsnarl'],
    [['grimmsnarl', 'swampert'], 'their sets: grimmsnarl, swampert'],
  ])('names the top 50 %p without a listed build', (names, note) => {
    mockUsage = {
      data: {
        ...USAGE,
        pokemon: [
          ...USAGE.pokemon,
          ...names.map((species) => ({ species, usage: 0.1, builds: [] })),
        ],
      },
    };
    const { container } = renderTiers([]);
    withoutModifiers();

    fireEvent.click(screen.getByText('Top 50 of reg m-d'));

    expect(
      screen.getByText(`Not listed, as no build is on 25% of ${note}`),
    ).toBeInTheDocument();
    expect(rows(container)).toHaveLength(4);
  });

  it('retries the top 50 when it fails to load', () => {
    mockUsage = { isError: true };
    renderTiers([]);

    fireEvent.click(screen.getByText('Top 50 of reg m-d'));
    expect(
      screen.getByText("Couldn't load the top 50 of reg m-d"),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByText('Retry'));

    expect(mockUsageRefetch).toHaveBeenCalledTimes(1);
  });

  it('says when the format has no tournament teams', () => {
    mockUsage = { data: { tournaments: 0, teams: 0, pokemon: [] } };
    renderTiers([]);

    fireEvent.click(screen.getByText('Top 50 of reg m-d'));

    expect(
      screen.getByText('No tournament teams in reg m-d yet'),
    ).toBeInTheDocument();
  });

  it('shows the top 50 loading', () => {
    mockUsage = { isFetching: true };
    renderTiers([]);

    fireEvent.click(screen.getByText('Top 50 of reg m-d'));

    expect(screen.getByText('Top 50 of reg m-d').closest('button')).toHaveClass(
      'ant-btn-loading',
    );
  });

  it("compares with another format's top 50, tagged with it", () => {
    mockUsageByFormat = {
      'Reg I': {
        data: {
          tournaments: 12,
          teams: 300,
          pokemon: [
            { species: 'flutter mane', usage: 0.4, builds: [{ share: 1 }] },
            { species: 'hawlucha', usage: 0.1, builds: [] },
          ],
        },
      },
    };
    const { container } = renderTiers([{ species: 'grimmsnarl' }]);
    withoutModifiers();
    expect(
      screen.getByText('Top 50 of another format').closest('button'),
    ).toBeDisabled();

    fireEvent.click(screen.getByText('Top 50 of reg m-d'));
    choose('Another format', 'Reg I · 12 tournaments');
    fireEvent.click(screen.getByText('Top 50 of Reg I'));

    expect(mockUsageQueries).toHaveBeenLastCalledWith(['reg m-d', 'Reg I']);
    expect(
      screen.getByText('Top 50 of Reg I').closest('button'),
    ).toBeDisabled();
    // Each format's summary, then its note
    expect(
      [...container.querySelectorAll('.ant-typography-secondary')]
        .map((text) => text.textContent)
        .filter((text) => /^(The|Not listed)/.test(text)),
    ).toEqual([
      'The 2 most used Pokémon in reg m-d on 10 teams from 1 tournament',
      'The 2 most used Pokémon in Reg I on 300 teams from 12 tournaments',
      'Not listed, as no build is on 25% of its sets: hawlucha',
    ]);
    // The same Pokémon in two formats doesn't tie with itself
    expect(rows(container)).toEqual([
      '307flutter maneFastest20% of teamsChoice Scarf',
      '205flutter maneFastest30% of teams',
      '205flutter maneFastestReg I40% of teams',
      '145venusaurFastestChlorophyllVenusaurite20% of teams',
      '145venusaurMegaFastest20% of teams',
      '80grimmsnarlYour team',
    ]);

    fireEvent.click(
      screen.getByLabelText(
        'Stop comparing with the top 50 of Reg I (Fastest)',
      ),
    );

    expect(rows(container)).toHaveLength(5);
    expect(
      screen.getByText('Top 50 of Reg I').closest('button'),
    ).not.toBeDisabled();
  });

  it("offers every other format, but not the team's however it's typed", () => {
    renderTiers([]);

    fireEvent.mouseDown(
      screen.getByLabelText('Another format', { selector: 'input' }),
    );

    expect(
      [...document.querySelectorAll('.ant-select-item-option-content')].map(
        (option) => option.textContent,
      ),
    ).toEqual(['Reg I · 12 tournaments', 'Reg H · 1 tournament']);
  });

  it.each([
    [{ isLoading: true }, 'Loading formats…'],
    [
      { data: { formats: FORMATS.formats.slice(0, 1) } },
      'No other format has tournament teams',
    ],
  ])('says when there are no other formats to offer (%p)', (formats, text) => {
    mockFormats = formats;
    renderTiers([]);

    fireEvent.mouseDown(
      screen.getByLabelText('Another format', { selector: 'input' }),
    );

    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it('retries the formats when they fail to load', () => {
    mockFormats = { isError: true };
    renderTiers([]);

    fireEvent.mouseDown(
      screen.getByLabelText('Another format', { selector: 'input' }),
    );
    expect(screen.getByText("Couldn't load the formats")).toBeInTheDocument();
    fireEvent.click(screen.getByText('Retry'));

    expect(mockFormatsRefetch).toHaveBeenCalledTimes(1);
  });

  it('lists the Pokémon it found and retries the others', () => {
    const { container } = renderTiers([
      { species: 'missingno' },
      { species: 'incineroar' },
    ]);
    withoutModifiers();

    expect(
      screen.getByText("Couldn't load the base stats of missingno"),
    ).toBeInTheDocument();
    expect(rows(container)).toEqual(['80incineroar']);

    fireEvent.click(screen.getByText('Retry'));

    expect(mockRefetch).toHaveBeenCalledTimes(1);
  });

  it('shows a skeleton until a Pokémon loads', () => {
    mockPending = ['incineroar'];
    const { container } = renderTiers([{ species: 'incineroar' }]);

    expect(container.querySelector('.ant-skeleton')).not.toBeNull();
  });

  it('lists the loaded Pokémon while the others load', () => {
    mockPending = ['grimmsnarl'];
    const { container } = renderTiers([
      { species: 'incineroar' },
      { species: 'grimmsnarl' },
    ]);
    withoutModifiers();

    expect(rows(container)).toEqual(['80incineroar']);
    expect(screen.getByText('Loading 1 more Pokémon…')).toBeInTheDocument();
  });

  it('says when there is nothing to compare', () => {
    renderTiers([{ name: 'a set without species' }]);

    expect(screen.getByText('No Pokémon to compare')).toBeInTheDocument();
  });

  describe('previewing changes to the team', () => {
    const openPreview = () =>
      fireEvent.click(screen.getByText('Try changes to your team'));

    it('moves an edited Pokémon on the ladder, with what it was', () => {
      const { container } = renderTiers([
        { species: 'flutter mane', ...fastest },
        { species: 'incineroar' },
      ]);
      withoutModifiers();
      openPreview();
      fireEvent.change(
        screen.getByLabelText('flutter mane Speed EVs', { selector: 'input' }),
        { target: { value: '0' } },
      );

      expect(rows(container)).toEqual([
        '170flutter maneEdited',
        '80incineroar',
      ]);
      expect(screen.getByText('(was 205)')).toBeInTheDocument();
      expect(screen.getByText('1 edited')).toBeInTheDocument();
    });

    it('adds the Mega of a Mega Stone it is given', () => {
      const { container } = renderTiers([{ species: 'venusaur' }]);
      withoutModifiers();
      openPreview();
      choose('venusaur item', 'Venusaurite', 'venusaurite');

      expect(rows(container)).toEqual([
        '100venusaurEdited',
        '100venusaurMegaEdited',
      ]);
      expect(screen.getByText('(was —)')).toBeInTheDocument();
    });

    it('gives it the modifiers of the ability it is given', () => {
      const { container } = renderTiers([
        { species: 'hawlucha', item: 'Sitrus Berry', ability: 'Limber' },
      ]);
      expect(rows(container)[0]).toBe('276hawlucha×2: Tailwind, +2');
      openPreview();
      choose('hawlucha ability', 'Unburden');

      expect(rows(container)[0]).toBe(
        '276hawluchaEdited×2: Tailwind, +2, Unburden',
      );
    });

    it('resets the team', () => {
      const { container } = renderTiers([
        { species: 'flutter mane', ...fastest },
      ]);
      withoutModifiers();
      openPreview();
      choose('flutter mane nature', 'Brave (+Atk, −Spe)', 'brave');
      expect(rows(container)).toEqual(['168flutter maneEdited']);

      fireEvent.click(screen.getByText('Reset all'));
      expect(rows(container)).toEqual(['205flutter mane']);
    });

    it('drops the changes to a set the team no longer has', () => {
      const { container, rerender } = renderTiers([
        { species: 'flutter mane', ...fastest },
      ]);
      withoutModifiers();
      openPreview();
      choose('flutter mane item', 'No item');
      rerender(
        <Matchups
          teamId="team-1"
          paste=""
          team={[{ species: 'incineroar' }]}
          statSystem="evs"
          format="reg m-d"
        />,
      );

      expect(rows(container)).toEqual(['80incineroar']);
      expect(screen.queryByText('1 edited')).toBeNull();
    });

    describe('updating the team', () => {
      const PASTE = `Flutter Mane @ Booster Energy
Ability: Protosynthesis
EVs: 252 SpA / 4 SpD / 252 Spe
Timid Nature
- Moonblast

Incineroar @ Sitrus Berry  
Ability: Intimidate  
- Fake Out  `;

      const update = () => {
        fireEvent.click(screen.getByText('Update team'));
        fireEvent.click(screen.getByText('Save version'));
      };

      it('saves the paste with the changes, as the paste spells it', () => {
        renderTiers(new TeamService().parseTeam(PASTE), 'evs', PASTE);
        openPreview();
        choose('flutter mane nature', 'Modest (+SpA, −Atk)', 'modest');
        fireEvent.change(
          screen.getByLabelText('flutter mane Speed EVs', {
            selector: 'input',
          }),
          { target: { value: '100' } },
        );
        choose('flutter mane item', 'No item');

        update();

        expect(mockSave).toHaveBeenCalledWith(
          PASTE.replace(
            /^[^]*?Timid Nature/,
            [
              'Flutter Mane',
              'Ability: Protosynthesis',
              'EVs: 252 SpA / 4 SpD / 100 Spe',
              'Modest Nature',
            ].join('\n'),
          ),
          expect.anything(),
        );
      });

      it('saves the other stats and the Tera type', () => {
        renderTiers(new TeamService().parseTeam(PASTE), 'evs', PASTE);
        openPreview();
        fireEvent.change(
          screen.getByLabelText('flutter mane HP EVs', { selector: 'input' }),
          { target: { value: '4' } },
        );
        choose('flutter mane Tera type', 'Fairy', 'fairy');

        update();

        expect(mockSave.mock.lastCall![0]).toContain(
          [
            'Tera Type: Fairy',
            'EVs: 4 HP / 252 SpA / 4 SpD / 252 Spe',
            'Timid Nature',
          ].join('\n'),
        );
      });

      it('drops the changes once saved, unless they changed meanwhile', () => {
        renderTiers(new TeamService().parseTeam(PASTE), 'evs', PASTE);
        openPreview();
        choose('flutter mane item', 'No item');
        update();
        const [, saving] = mockSave.mock.lastCall!;
        fireEvent.change(
          screen.getByLabelText('incineroar Speed EVs', { selector: 'input' }),
          { target: { value: '4' } },
        );
        act(() => saving.onSuccess());
        expect(screen.getByText('2 edited')).toBeInTheDocument();

        update();
        act(() => mockSave.mock.lastCall![1].onSuccess());
        expect(screen.queryByText(/edited/)).toBeNull();
      });
    });
  });
});
