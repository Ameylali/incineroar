import { act, fireEvent, render, screen } from '@testing-library/react';
import { App } from 'antd';
import { Suspense } from 'react';

import { Team } from '@/src/types/api';

import Page from './page';

const team: Team = {
  id: 'team-1',
  name: 'Sun offense',
  description: '',
  data: '\nTorkoal @ Charcoal\nAbility: Drought\n\n',
  season: 2026,
  format: 'reg f',
  tags: [],
  parsedTeam: [],
  statSystem: 'evs',
  createdAt: '2026-01-01T00:00:00.000Z',
  version: 1,
};

let mockTeam = team;

jest.mock('../../../../src/hooks/team-queries', () => ({
  useTeamQuery: () => ({ data: mockTeam }),
  useSaveTeamVersionMutation: () => ({ mutate: jest.fn(), isPending: false }),
}));

const renderPage = async () => {
  const params = Promise.resolve({ id: 'team-1' });
  await act(async () => {
    render(
      <App>
        <Suspense fallback={null}>
          <Page params={params} searchParams={Promise.resolve({})} />
        </Suspense>
      </App>,
    );
    await params;
  });
};

jest.mock('../../../../src/hooks/usePokemonQuery', () => ({
  __esModule: true,
  default: () => ({ data: undefined }),
  usePokemonQueries: (names: string[]) =>
    names.map((name) => ({
      data: {
        name,
        species: { name },
        abilities: [],
        stats: [{ base_stat: 60, stat: { name: 'speed' } }],
        types: [{ type: { name: 'fire' } }],
      },
    })),
}));
jest.mock('../../../../src/hooks/pokemon-queries', () => ({
  useAllPokemonQuery: () => ({ data: [] }),
}));
jest.mock('../../../../src/hooks/tournament-queries', () => ({
  useFormatUsageQueries: () => [],
  useTournamentFormatsQuery: () => ({ data: undefined }),
}));
jest.mock('../../../../src/hooks/useItemQuery', () => ({
  __esModule: true,
  default: () => ({ data: undefined }),
}));

jest.mock('../../../../src/components/MarkdownText', () => ({
  __esModule: true,
  default: () => null,
}));

jest.mock('../components/TeamVersions', () => ({
  __esModule: true,
  default: ({ teamId, statSystem }: { teamId: string; statSystem: string }) => (
    <p>{`Versions of ${teamId} in ${statSystem}`}</p>
  ),
}));

describe('Team page', () => {
  it('copies the team as a Showdown paste', async () => {
    const writeText = jest.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    mockTeam = team;
    await renderPage();

    fireEvent.click(await screen.findByText('Copy Showdown paste'));

    expect(
      await screen.findByText('Team copied as a Showdown paste'),
    ).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith(
      'Torkoal @ Charcoal\nAbility: Drought',
    );
  });

  it('shows stat points for a Pokémon Champions team', async () => {
    mockTeam = {
      ...team,
      format: 'reg m-b',
      parsedTeam: [{ species: 'Incineroar', evs: { hp: 32 } as never }],
      statSystem: 'sp',
    };
    await renderPage();

    expect(await screen.findByText('SP:')).toBeInTheDocument();
    expect(screen.getByLabelText('hp SP')).toBeInTheDocument();
  });

  it('shows the speed tiers of the team in its stat system, in Matchups', async () => {
    mockTeam = {
      ...team,
      format: 'reg m-b',
      parsedTeam: [{ species: 'incineroar', evs: { spe: 32 } as never }],
      statSystem: 'sp',
    };
    await renderPage();

    fireEvent.click(screen.getByText('Matchups'));

    // 60 base + 32 SP + 20
    expect(await screen.findByText('112')).toBeInTheDocument();
    expect(screen.getByText('Top 50 of reg m-b')).toBeInTheDocument();
  });

  it('shows the versions of the team in their own tab', async () => {
    mockTeam = { ...team, statSystem: 'sp' };
    await renderPage();

    fireEvent.click(screen.getByText('Versions'));

    expect(
      await screen.findByText('Versions of team-1 in sp'),
    ).toBeInTheDocument();
  });
});
