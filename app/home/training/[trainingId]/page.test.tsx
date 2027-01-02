import { act, render, screen } from '@testing-library/react';
import { Suspense } from 'react';

import { Battle, Training } from '../../../../src/types/api';
import Page from './page';

const battle = (name: string, createdAt: string): Battle => ({
  id: name,
  name,
  notes: '',
  turns: [],
  createdAt,
});

const mockTraining: Training = {
  id: 'training-1',
  isDefault: false,
  name: 'Regionals prep',
  description: 'Practice',
  createdAt: '2026-01-01T00:00:00.000Z',
  battles: [
    battle('Oldest', '2026-01-02T00:00:00.000Z'),
    battle('Newest', '2026-01-04T00:00:00.000Z'),
    battle('Middle', '2026-01-03T00:00:00.000Z'),
  ],
};

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
}));
jest.mock('../../../../src/hooks/training-queries', () => ({
  useTrainingQuery: () => ({ data: { training: mockTraining } }),
}));
jest.mock('../../../../src/components/MarkdownText', () => ({
  __esModule: true,
  default: ({ children }: { children: string }) => <p>{children}</p>,
}));
jest.mock('../components/ImportBattle', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('../components/NewBattle', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('../components/TrainingModals', () => ({
  EditTrainingModal: () => null,
}));
jest.mock('../components/TrainingsOrBattlesTable', () => ({
  __esModule: true,
  default: ({ trainingsAndBattles }: { trainingsAndBattles: Battle[] }) => (
    <ol aria-label="Battle list">
      {trainingsAndBattles.map(({ id, name }) => (
        <li key={id}>{name}</li>
      ))}
    </ol>
  ),
}));

describe('Training page', () => {
  it('lists battles newest first without reordering the cached training', async () => {
    const params = Promise.resolve({ trainingId: 'training-1' });
    await act(async () => {
      render(
        <Suspense>
          <Page params={params} searchParams={Promise.resolve({})} />
        </Suspense>,
      );
      await params;
    });

    const list = await screen.findByLabelText('Battle list');
    expect(
      [...list.querySelectorAll('li')].map((li) => li.textContent),
    ).toEqual(['Newest', 'Middle', 'Oldest']);
    expect(mockTraining.battles.map(({ name }) => name)).toEqual([
      'Oldest',
      'Newest',
      'Middle',
    ]);
  });
});
