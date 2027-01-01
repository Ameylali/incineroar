import { act, render, screen } from '@testing-library/react';
import { App } from 'antd';
import { Suspense } from 'react';

import { PokemonSet } from '@/src/services/pokemon';
import { Action, Battle } from '@/src/types/api';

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

let mockBattle: Battle;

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
jest.mock('../../../../../src/components/TeamPreview', () => ({
  __esModule: true,
  default: ({ team }: { team: Partial<PokemonSet>[] }) => (
    <p>{`Team: ${team.map(({ species }) => species).join(', ')}`}</p>
  ),
}));
jest.mock('../../../../../src/components/MarkdownText', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('../../components/Turn', () => ({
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

const pickedTeam = (label: string) =>
  screen.getByText(label).parentElement?.textContent;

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

    expect(pickedTeam('My picked team:')).toBe(
      'My picked team:Team: Incineroar, Rillaboom',
    );
    expect(pickedTeam('Rival picked team:')).toBe(
      'Rival picked team:Team: Amoonguss, Flutter Mane',
    );
  });

  it("takes untagged users and targets as the acting player's", async () => {
    await renderPage(
      battleWith([
        action({ player: 'p2', user: 'Urshifu', targets: ['Incineroar'] }),
        action({ type: 'effect', user: 'p1:', targets: [''] }),
      ]),
    );

    expect(pickedTeam('My picked team:')).toBe('My picked team:Team: ');
    expect(pickedTeam('Rival picked team:')).toBe(
      'Rival picked team:Team: Urshifu, Incineroar',
    );
  });
});
