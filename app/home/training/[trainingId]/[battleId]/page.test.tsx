import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { App } from 'antd';
import { Suspense } from 'react';

import { Action, Battle, Team } from '@/src/types/api';

import Page from './page';

const action = (fields: Partial<Action>): Action => ({
  index: 0,
  type: 'move',
  name: 'Protect',
  user: '',
  targets: [],
  ...fields,
});

const battleWith = (actions: Action[]): Battle => ({
  id: 'battle-1',
  name: 'Game 1',
  notes: '',
  turns: [{ index: 1, actions }],
  createdAt: '2026-01-01T00:00:00.000Z',
});

const PASTE = `Incineroar @ Safety Goggles
Ability: Intimidate
Level: 50
EVs: 252 HP / 252 Atk / 4 SpD
Adamant Nature
- Fake Out
- Flare Blitz
- Knock Off
- Parting Shot`;

const TEAM = {
  id: 'team-1',
  name: 'Sun',
  parsedTeam: [{ species: 'Incineroar', moves: ['Fake Out'] }],
  statSystem: 'evs',
} as Team;

let mockBattle: Battle;
let mockVersions: { data?: { version: number; data?: string }[] };
let mockCommonSets: { data?: unknown; isError: boolean }[];

jest.mock('next/navigation', () => ({
  usePathname: () => '/home/training/training-1/battle-1',
  useRouter: () => ({ replace: jest.fn() }),
}));
jest.mock('../../../../../src/hooks/training-queries', () => ({
  useBattleQuery: () => ({ data: { battle: mockBattle } }),
}));
jest.mock('../../../../../src/hooks/useUserQuery', () => ({
  __esModule: true,
  default: () => ({ data: { teams: [] } }),
}));
jest.mock('../../../../../src/hooks/team-queries', () => ({
  useTeamVersionsQuery: () => ({ isPending: false, ...mockVersions }),
}));
jest.mock('../../../../../src/hooks/tournament-queries', () => ({
  useCommonSetsQueries: () => mockCommonSets,
}));
jest.mock('../../../../../src/hooks/usePokemonQuery', () => ({
  __esModule: true,
  default: () => ({ data: undefined }),
}));
jest.mock('../../../../../src/components/MarkdownText', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('../../components/EditBattle', () => ({
  __esModule: true,
  default: () => null,
}));

const renderPage = async (battle: Battle) => {
  mockBattle = battle;
  const params = Promise.resolve({
    trainingId: 'training-1',
    battleId: 'battle-1',
  });
  const searchParams = Promise.resolve({});
  await act(async () => {
    render(
      <App>
        <Suspense fallback={null}>
          <Page params={params} searchParams={searchParams} />
        </Suspense>
      </App>,
    );
    await params;
    await searchParams;
  });
};

const team = (label: string) =>
  Array.from(
    screen.getByLabelText(label).querySelectorAll('li strong'),
    ({ textContent }) => textContent,
  );

beforeEach(() => {
  mockVersions = { data: [{ version: 1, data: PASTE }] };
  mockCommonSets = [];
});

describe('battle page', () => {
  it("shows each side's Pokémon in the order they appear", async () => {
    await renderPage(
      battleWith([
        action({
          player: 'p1',
          user: 'p1:Incineroar',
          targets: ['p2:Amoonguss', 'p2:Flutter Mane'],
        }),
        action({ player: 'p2', user: 'p2:Amoonguss', targets: [] }),
        action({
          player: 'p1',
          user: 'p1:Rillaboom',
          targets: ['p1:Incineroar'],
        }),
      ]),
    );

    expect(team('Your team')).toEqual(['Incineroar', 'Rillaboom']);
    expect(team("Rival's team")).toEqual(['Amoonguss', 'Flutter Mane']);
  });

  it("takes untagged users and targets as the acting player's", async () => {
    await renderPage(
      battleWith([
        action({ player: 'p2', user: 'Urshifu', targets: ['Incineroar'] }),
        action({ type: 'effect', user: 'p1:', targets: [''] }),
      ]),
    );

    expect(screen.getByText('No Pokémon showed yet')).toBeInTheDocument();
    expect(team("Rival's team")).toEqual(['Urshifu', 'Incineroar']);
  });

  it("shows the rival's sheet, with what the turns revealed", async () => {
    await renderPage({
      ...battleWith([
        action({
          player: 'p2',
          user: 'p2:Amoonguss',
          name: 'Spore',
          targets: ['p1:Incineroar'],
        }),
      ]),
      teamSheets: {
        p2: {
          source: 'open-team-sheet',
          members: [
            {
              species: 'Flutter Mane',
              item: 'Booster Energy',
              ability: 'Protosynthesis',
              teraType: 'Fairy',
              moves: ['Moonblast', 'Shadow Ball'],
            },
            { species: 'Amoonguss' },
          ],
        },
      },
    });

    const rival = screen.getByLabelText("Rival's team");
    expect(team("Rival's team")).toEqual(['Flutter Mane', 'Amoonguss']);
    expect(screen.getByText('Open team sheet')).toBeInTheDocument();
    expect(
      within(rival).getByText('Booster Energy · Protosynthesis · Tera Fairy'),
    ).toBeInTheDocument();
    expect(
      within(rival).getByText('Moonblast · Shadow Ball'),
    ).toBeInTheDocument();
    expect(within(rival).getByText('Spore')).toBeInTheDocument();
    expect(within(rival).getAllByText("Didn't come out")).toHaveLength(1);
  });

  const flareBlitz = () =>
    battleWith([
      action({
        player: 'p1',
        user: 'p1:Incineroar',
        name: 'Flare Blitz',
        targets: ['p2:Flutter Mane'],
      }),
      action({ player: 'p2', type: 'switch', user: 'p2:Amoonguss' }),
    ]);

  it('opens the damage calculator with the battle version of the team', async () => {
    await renderPage({ ...flareBlitz(), team: TEAM });

    expect(screen.queryByText('Incineroar → Flutter Mane')).toBeNull();
    fireEvent.click(screen.getByText('Damage calculator'));

    const results = await screen.findByText('Incineroar → Flutter Mane');
    expect(results).toBeInTheDocument();
    // the version's moves, rather than the team's as it is now
    expect(screen.getByText('Knock Off')).toBeInTheDocument();
  });

  it('calcs a move of the turns as it was used', async () => {
    await renderPage({ ...flareBlitz(), team: TEAM });

    expect(screen.queryByLabelText('Calc Amoonguss from Amoonguss')).toBeNull();
    fireEvent.click(screen.getByLabelText('Calc Flare Blitz from Incineroar'));

    expect(await screen.findByText('This move')).toBeInTheDocument();
    expect(screen.getByText('Incineroar → Flutter Mane')).toBeInTheDocument();
  });

  it("says when it couldn't load what tournament teams run", async () => {
    mockCommonSets = [{ isError: true }];
    await renderPage(flareBlitz());

    fireEvent.click(screen.getByText('Damage calculator'));

    expect(
      await screen.findByText(/Couldn't load what tournament teams run/),
    ).toBeInTheDocument();
  });
});
