import { fireEvent, render, screen } from '@testing-library/react';

import { PokemonSet } from '../services/pokemon';
import { StatSystem } from '../types/api';
import SpeedTiers from './SpeedTiers';

const BASE_STATS: Record<string, [number[], string[]]> = {
  // atk, def, spa, spd, spe
  'flutter mane': [
    [55, 55, 135, 135, 135],
    ['ghost', 'fairy'],
  ],
  incineroar: [
    [115, 90, 80, 90, 60],
    ['fire', 'dark'],
  ],
  grimmsnarl: [
    [120, 65, 95, 75, 60],
    ['dark', 'fairy'],
  ],
  venusaur: [
    [82, 83, 100, 100, 80],
    ['grass', 'poison'],
  ],
  'landorus-therian': [
    [145, 90, 105, 80, 91],
    ['ground', 'flying'],
  ],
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
  const pokemon = BASE_STATS[name];
  if (!pokemon) return { isError: true, refetch: mockRefetch };
  const [stats, types] = pokemon;
  return {
    isError: false,
    data: {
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
    data: ['landorus-incarnate', 'landorus-therian', 'pikachu'],
  }),
}));

const rows = (container: HTMLElement) =>
  [...container.querySelectorAll('.ant-list-item')].map(
    (row) => row.textContent,
  );

// The hidden accessibility list repeats option values, so pick the visible one
const choose = (select: string, option: string) => {
  fireEvent.mouseDown(screen.getByLabelText(select, { selector: 'input' }));
  const item = [
    ...document.querySelectorAll('.ant-select-item-option-content'),
  ].find((each) => each.textContent === option);
  fireEvent.click(item!);
};

const renderTiers = (
  team: Partial<PokemonSet>[],
  statSystem: StatSystem = 'evs',
) => render(<SpeedTiers team={team} statSystem={statSystem} />);

const fastest = {
  nature: 'Timid',
  evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 252 },
};

describe('SpeedTiers', () => {
  beforeEach(() => {
    mockPending = [];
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

    fireEvent.click(screen.getByText('×2'));
    fireEvent.click(screen.getByText('×2/3'));
    fireEvent.click(screen.getByText('Trick Room: slowest first'));

    expect(rows(container)).toEqual([
      '53incineroar×2/3: -1',
      '80incineroar',
      '136flutter mane×2/3: -1',
      '205flutter mane',
    ]);
  });

  it('flags speed ties between Pokémon', () => {
    renderTiers([{ species: 'incineroar' }, { species: 'grimmsnarl' }]);

    expect(screen.getAllByText('Tie')).toHaveLength(4);
  });

  it('compares with a spread of another Pokémon, until removed', () => {
    const { container } = renderTiers([{ species: 'incineroar' }]);
    fireEvent.click(screen.getByText('×2'));

    choose('Pokémon to compare with', 'landorus-therian');
    fireEvent.click(screen.getByText('Compare'));

    expect(rows(container)).toEqual([
      '157landorus-therianFastest',
      '80incineroar',
    ]);

    fireEvent.click(
      screen.getByLabelText('Stop comparing with landorus-therian (Fastest)'),
    );

    expect(rows(container)).toEqual(['80incineroar']);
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

  it('compares with stat point spreads in Champions', () => {
    const { container } = renderTiers([], 'sp');

    choose('Its Speed spread', 'Slowest: no SP, -Spe nature');
    choose('Pokémon to compare with', 'landorus-therian');
    fireEvent.click(screen.getByText('Compare'));

    // (91 + 20) * 0.9
    expect(rows(container)).toContain('99landorus-therianSlowest');
  });

  it('lists the Pokémon it found and retries the others', () => {
    const { container } = renderTiers([
      { species: 'missingno' },
      { species: 'incineroar' },
    ]);
    fireEvent.click(screen.getByText('×2'));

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
    fireEvent.click(screen.getByText('×2'));

    expect(rows(container)).toEqual(['80incineroar']);
    expect(screen.getByText('Loading 1 more Pokémon…')).toBeInTheDocument();
  });

  it('says when there is nothing to compare', () => {
    renderTiers([{ name: 'a set without species' }]);

    expect(screen.getByText('No Pokémon to compare')).toBeInTheDocument();
  });
});
