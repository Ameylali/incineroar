import { fireEvent, render, screen } from '@testing-library/react';

import { PokemonSet } from '../../services/pokemon';
import { CommonSet, StatSystem } from '../../types/api';
import { GET_COMMON_SETS, GET_FORMAT_USAGE } from '../../types/endpoints';
import Matchups from './Matchups';

jest.mock('../../hooks/usePokemonQuery', () => ({
  __esModule: true,
  default: () => ({ data: undefined }),
  usePokemonQueries: (names: string[]) =>
    names.map(() => ({ data: undefined })),
}));
jest.mock('../../hooks/pokemon-queries', () => ({
  useAllPokemonQuery: () => ({ data: ['amoonguss', 'flutter-mane'] }),
  useAllItemsQuery: () => ({ data: ['choice-scarf', 'sitrus-berry'] }),
}));

const USAGE: GET_FORMAT_USAGE = {
  tournaments: 1,
  teams: 10,
  pokemon: [
    { species: 'amoonguss', usage: 0.6, builds: [{ share: 1 }] },
    {
      species: 'flutter mane',
      usage: 0.3,
      builds: [{ item: 'Choice Specs', share: 1 }],
    },
    { species: 'sneasler', usage: 0.2, builds: [{ share: 1 }] },
    { species: 'fakemon', usage: 0.1, builds: [{ share: 1 }] },
  ],
};

// Another format's top 50, with a Pokémon on few of its teams
const OTHER_USAGE: GET_FORMAT_USAGE = {
  tournaments: 2,
  teams: 300,
  pokemon: [{ species: 'amoonguss', usage: 0.004, builds: [{ share: 1 }] }],
};

const commonSet = (
  species: string,
  item: string,
  ability: string,
  moves: string[],
): CommonSet => ({
  species,
  teams: 5,
  items: [{ value: item, share: 1 }],
  abilities: [{ value: ability, share: 1 }],
  teraTypes: [],
  moves: moves.map((value) => ({ value, share: 1 })),
});

const COMMON_SETS: GET_COMMON_SETS = {
  tournaments: 1,
  teams: 10,
  sets: [
    commonSet('amoonguss', 'Rocky Helmet', 'Regenerator', [
      'Spore',
      'Rage Powder',
      'Pollen Puff',
      'Protect',
    ]),
    commonSet('flutter mane', 'Choice Specs', 'Protosynthesis', [
      'Moonblast',
      'Shadow Ball',
      'Dazzling Gleam',
    ]),
  ],
};

const mockSetsRefetch = jest.fn();
let mockCommonSets: {
  data?: GET_COMMON_SETS;
  isLoading?: boolean;
  isError?: boolean;
} = {};
jest.mock('../../hooks/tournament-queries', () => ({
  useFormatUsageQueries: (formats: string[]) =>
    formats.map((format) => ({
      data: format === 'Reg I' ? OTHER_USAGE : USAGE,
      refetch: jest.fn(),
    })),
  useTournamentFormatsQuery: () => ({
    data: { formats: [{ format: 'Reg I', tournaments: 2 }] },
  }),
  useCommonSetsQueries: (formats: string[]) =>
    formats.map(() => ({ refetch: mockSetsRefetch, ...mockCommonSets })),
}));
jest.mock('../../hooks/team-queries', () => ({
  useSaveTeamVersionMutation: () => ({ mutate: jest.fn(), isPending: false }),
}));

const TEAM: Partial<PokemonSet>[] = [
  {
    species: 'Incineroar',
    item: 'Sitrus Berry',
    ability: 'Intimidate',
    nature: 'Adamant',
    evs: { hp: 252, atk: 252, def: 0, spa: 0, spd: 4, spe: 0 },
    moves: ['Fake Out', 'Flare Blitz', 'Knock Off', 'Parting Shot'],
  },
  {
    species: 'Garchomp',
    item: 'Choice Scarf',
    ability: 'Rough Skin',
    nature: 'Jolly',
    evs: { hp: 4, atk: 252, def: 0, spa: 0, spd: 0, spe: 252 },
    moves: ['Earthquake', 'Dragon Claw', 'Rock Slide', 'Stomping Tantrum'],
  },
];

const rows = (container: HTMLElement) =>
  [...container.querySelectorAll('.ant-list-item')].map(
    (row) => row.textContent,
  );

const names = (container: HTMLElement) =>
  [...container.querySelectorAll('.ant-list-item')].map(
    (row) => row.querySelector('strong')?.textContent,
  );

const renderMatchups = (team = TEAM, statSystem: StatSystem = 'evs') =>
  render(
    <Matchups
      teamId="team-1"
      paste=""
      team={team}
      statSystem={statSystem}
      format="reg m-d"
    />,
  );

// The hidden accessibility list repeats option values, so pick the visible one
const choose = (select: string, option: string) => {
  fireEvent.mouseDown(screen.getByLabelText(select, { selector: 'input' }));
  const item = [
    ...document.querySelectorAll('.ant-select-item-option-content'),
  ].find((each) => each.textContent === option);
  fireEvent.click(item!);
};

// The damage view loads with the calculator
const openDamage = async () => {
  fireEvent.click(screen.getByText('Damage'));
  await screen.findByLabelText('Your Pokémon');
};

const addTop = () => fireEvent.click(screen.getByText('Top 50 of reg m-d'));

describe('Matchups', () => {
  beforeEach(() => {
    mockCommonSets = { data: COMMON_SETS };
    mockSetsRefetch.mockClear();
  });

  describe('in damage', () => {
    it('gives the damage both ways and who moves first, biggest threat first', async () => {
      const { container } = renderMatchups();
      await openDamage();
      addTop();

      expect(rows(container)).toEqual([
        'flutter maneChoice Specs30% of teams' +
          'You hit: Flare Blitz 65.4–77.7%guaranteed 2HKO' +
          'It hits: Moonblast 73.2–86.6%guaranteed 2HKO' +
          'It moves first80 vs 205 Speed (Fastest)Calc',
        'amoongussRocky Helmet60% of teams' +
          'You hit: Flare Blitz 84.1–100.4%6.3% chance to OHKO' +
          'It hits: Pollen Puff 22.7–27.2%50% chance to 4HKO' +
          'It moves first80 vs 90 Speed (Fastest)Calc',
        'sneasler20% of teams' +
          'You hit: Flare Blitz 54.5–64.1%guaranteed 2HKO' +
          'It hits: No common moves known' +
          'It moves first80 vs 189 Speed (Fastest)Calc',
        "fakemon10% of teamsThe calculator doesn't know this PokémonCalc",
      ]);
    });

    it('sorts by the share of teams', async () => {
      const { container } = renderMatchups();
      await openDamage();
      addTop();

      fireEvent.click(screen.getByText('Most used'));

      expect(names(container)).toEqual([
        'amoonguss',
        'flutter mane',
        'sneasler',
        'fakemon',
      ]);
    });

    it('compares another member of the team', async () => {
      const { container } = renderMatchups();
      await openDamage();
      addTop();

      fireEvent.click(screen.getByText('Garchomp'));

      // Jolly 252 Spe Garchomp, with its Choice Scarf
      expect(rows(container)[0]).toContain('You move first253 vs 205 Speed');
      // Dragon Claw doesn't touch a Fairy type
      expect(rows(container)[0]).toContain(
        'You hit: Stomping Tantrum 41.3–48.7%guaranteed 3HKO',
      );
      expect(rows(container)[0]).toContain(
        'It hits: Moonblast 170.6–202.1%guaranteed OHKO',
      );
    });

    it('shares the preview of the team with the Speed view', async () => {
      const { container } = renderMatchups();
      fireEvent.click(screen.getByText('Try changes to your team'));
      choose('Garchomp item', 'No item');
      await openDamage();
      addTop();

      expect(screen.getByText('1 edited')).toBeInTheDocument();
      fireEvent.click(screen.getByText('Garchomp'));
      expect(rows(container)[0]).toContain('It moves first169 vs 205 Speed');
    });

    it('opens the calculator on a pair, whatever its Speed', async () => {
      renderMatchups();
      await openDamage();
      addTop();
      choose('Their Speed spread', 'Slowest: no EVs, 0 IVs, -Spe nature');
      addTop();
      expect(screen.getByText('80 vs 31 Speed (Slowest)')).toBeInTheDocument();

      // The fastest, which isn't the first of the top 50
      fireEvent.click(
        screen.getAllByLabelText('Calc Incineroar vs flutter mane')[0],
      );

      expect(
        screen.getByText('Incineroar vs flutter mane'),
      ).toBeInTheDocument();
      expect(screen.getByText('Incineroar → flutter mane')).toBeInTheDocument();

      fireEvent.click(screen.getByLabelText('Close the calculator'));
      expect(screen.queryByText('Incineroar vs flutter mane')).toBeNull();
    });

    it('compares with one Pokémon, which has no share of teams', async () => {
      const { container } = renderMatchups();
      await openDamage();

      choose('Pokémon to compare with', 'amoonguss');
      fireEvent.click(screen.getByText('Compare'));

      expect(rows(container)).toEqual([
        expect.stringMatching(/^amoongussRocky HelmetYou hit: /),
      ]);
    });

    it("compares with another format's top 50, named by its format", async () => {
      const { container } = renderMatchups();
      await openDamage();

      choose('Another format', 'Reg I · 2 tournaments');
      fireEvent.click(screen.getByText('Top 50 of Reg I'));

      expect(rows(container)).toEqual([
        expect.stringMatching(/^amoongussReg IRocky Helmet<1% of teamsYou hit/),
      ]);

      fireEvent.click(screen.getByLabelText('Calc Incineroar vs amoonguss'));
      expect(
        screen.getByText('Incineroar → amoonguss (Reg I)'),
      ).toBeInTheDocument();
    });

    it('calls a Speed tie', async () => {
      const { container } = renderMatchups([
        {
          ...TEAM[0],
          // 90 Speed, as fast as the fastest Amoonguss
          evs: { hp: 252, atk: 176, def: 0, spa: 0, spd: 4, spe: 76 },
        },
      ]);
      await openDamage();
      addTop();

      expect(rows(container)).toContainEqual(
        expect.stringContaining('Speed tie90 vs 90 Speed (Fastest)'),
      );
    });

    it('pages a long list', async () => {
      const { container } = renderMatchups();
      await openDamage();
      addTop();
      choose('Their Speed spread', 'Max: 252 EVs, neutral nature');
      addTop();
      choose('Their Speed spread', 'Neutral: no EVs, neutral nature');
      addTop();

      expect(rows(container)).toHaveLength(10);
      fireEvent.click(screen.getByTitle('2'));
      expect(rows(container)).toHaveLength(2);
    });

    it("marks what it calculates with Scarlet/Violet's rules in Champions", async () => {
      const { container } = renderMatchups(
        [
          {
            species: 'Incineroar',
            nature: 'Adamant',
            evs: { hp: 32, atk: 32, def: 0, spa: 0, spd: 2, spe: 0 },
            moves: ['Flare Blitz'],
          },
        ],
        'sp',
      );
      await openDamage();
      addTop();

      // Amoonguss isn't in the calculator's Champions data
      const amoonguss = rows(container).find((row) =>
        row?.startsWith('amoonguss'),
      );
      expect(amoonguss).toContain('Scarlet/Violet rules');
      expect(amoonguss).toContain('You hit: Flare Blitz');
      expect(
        rows(container).find((row) => row?.startsWith('fakemon')),
      ).toContain("The calculator doesn't know this Pokémon");
    });

    it('starts loading the damage view when its tab is hovered', async () => {
      renderMatchups();

      fireEvent.mouseEnter(screen.getByText('Damage'));
      fireEvent.click(screen.getByText('Damage'));

      expect(await screen.findByLabelText('Your Pokémon')).toBeInTheDocument();
    });

    it('starts loading the damage view when a tab is focused', async () => {
      const { container } = renderMatchups();

      // Not on focus inside the Speed view
      fireEvent.focus(container.querySelector('.ant-checkbox-input')!);
      fireEvent.focus(screen.getByText('Speed').closest('[role="tab"]')!);
      fireEvent.click(screen.getByText('Damage'));

      expect(await screen.findByLabelText('Your Pokémon')).toBeInTheDocument();
    });

    it('leaves the speed view when the damage tab opens', async () => {
      renderMatchups();
      expect(screen.getByText('Speed modifiers')).toBeInTheDocument();
      expect(screen.getByText('Speed').closest('[role="tab"]')).toHaveAttribute(
        'aria-selected',
        'true',
      );

      await openDamage();

      expect(
        screen.getByText('Damage').closest('[role="tab"]'),
      ).toHaveAttribute('aria-selected', 'true');
      expect(screen.queryByText('Speed modifiers')).toBeNull();
    });

    it('asks for Pokémon to compare with', async () => {
      renderMatchups();
      await openDamage();

      expect(
        screen.getByText(
          'Compare with a Pokémon or a top 50 to see the damage',
        ),
      ).toBeInTheDocument();
    });

    it('says when the team has no Pokémon', async () => {
      renderMatchups([{}]);
      fireEvent.click(screen.getByText('Damage'));

      expect(
        await screen.findByText('This team has no Pokémon to compare'),
      ).toBeInTheDocument();
    });

    it('waits for what tournament teams run', async () => {
      mockCommonSets = { isLoading: true };
      const { container } = renderMatchups();
      await openDamage();
      addTop();

      expect(container.querySelector('.ant-skeleton')).not.toBeNull();
      expect(rows(container)).toEqual([]);
    });

    it('retries what tournament teams run when it fails', async () => {
      mockCommonSets = { isError: true };
      const { container } = renderMatchups();
      await openDamage();
      addTop();

      expect(
        screen.getByText(
          "Couldn't load what tournament teams run in reg m-d: those Pokémon have no items or moves",
        ),
      ).toBeInTheDocument();
      expect(rows(container)[0]).toContain('It hits: No common moves known');

      fireEvent.click(screen.getByText('Retry'));
      expect(mockSetsRefetch).toHaveBeenCalled();
    });
  });
});
