import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from 'antd';

import { Battle, Training } from '@/src/types/api';

import TrainingsOrBattlesTable from './TrainingsOrBattlesTable';

const mockDeleteTraining = jest.fn();
const mockDeleteBattle = jest.fn();
const mockPush = jest.fn();

jest.mock('../../../../src/hooks/training-queries', () => ({
  useDeleteTrainingMutation: () => ({
    mutate: mockDeleteTraining,
    isPending: false,
  }),
  useDeleteBattleMutation: () => ({
    mutate: mockDeleteBattle,
    isPending: false,
  }),
}));

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
}));

const training = (overrides: Partial<Training> = {}): Training => ({
  id: 't1',
  name: 'Regionals prep',
  description: '',
  isDefault: false,
  battles: [],
  createdAt: '',
  ...overrides,
});

const battle = (overrides: Partial<Battle> = {}): Battle => ({
  id: 'b1',
  name: 'Bo3 vs Rain',
  notes: '',
  turns: [],
  createdAt: '',
  ...overrides,
});

const renderTable = (
  props: Partial<Parameters<typeof TrainingsOrBattlesTable>[0]> = {},
) =>
  render(
    <App>
      <TrainingsOrBattlesTable
        onEditTraining={jest.fn()}
        training={training({ id: 'parent' })}
        trainingsAndBattles={[]}
        emptyDescription="No trainings yet"
        {...props}
      />
    </App>,
  );

const CONFIRM_TITLE = { selector: '.ant-modal-confirm-title' };

const openActions = async (name: string) => {
  fireEvent.mouseEnter(screen.getByLabelText(`Actions for ${name}`));
  return screen.findByText('Delete');
};

describe('TrainingsOrBattlesTable', () => {
  it('shows the empty description when there is nothing to list', () => {
    renderTable();

    expect(screen.getByText('No trainings yet')).toBeInTheDocument();
  });

  it('labels each row and links trainings and battles to their pages', () => {
    renderTable({ trainingsAndBattles: [training(), battle()] });

    expect(
      screen.getByText('Training', { selector: 'td' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Battle', { selector: 'td' })).toBeInTheDocument();
    expect(screen.getByText('Regionals prep').closest('a')).toHaveAttribute(
      'href',
      '/home/training/t1',
    );
    expect(screen.getByText('Bo3 vs Rain').closest('a')).toHaveAttribute(
      'href',
      '/home/training/parent/b1',
    );
  });

  it('shows records that are still saving without a link or actions', () => {
    renderTable({
      trainingsAndBattles: [training({ id: 'optimistic:1' })],
    });

    const name = screen.getByText('Regionals prep (Saving...)');
    expect(name.closest('a')).toBeNull();
    expect(screen.getByLabelText('Actions for Regionals prep')).toBeDisabled();
  });

  it('deletes a training only after confirmation', async () => {
    renderTable({ trainingsAndBattles: [training()] });

    fireEvent.click(await openActions('Regionals prep'));
    expect(
      await screen.findByText('Delete Regionals prep?', CONFIRM_TITLE),
    ).toBeInTheDocument();
    expect(mockDeleteTraining).not.toHaveBeenCalled();

    const confirm = document.querySelector<HTMLButtonElement>(
      '.ant-modal-confirm-btns .ant-btn-dangerous',
    );
    fireEvent.click(confirm!);

    await waitFor(() => expect(mockDeleteTraining).toHaveBeenCalledTimes(1));
  });

  it('keeps the training when the confirmation is cancelled', async () => {
    renderTable({ trainingsAndBattles: [training()] });

    fireEvent.click(await openActions('Regionals prep'));
    await screen.findByText('Delete Regionals prep?', CONFIRM_TITLE);
    fireEvent.click(screen.getByText('Cancel'));

    await waitFor(() =>
      expect(
        screen.queryByText('Delete Regionals prep?', CONFIRM_TITLE),
      ).toBeNull(),
    );
    expect(mockDeleteTraining).not.toHaveBeenCalled();
  });

  it('opens the battle editor from the battle menu', async () => {
    renderTable({ trainingsAndBattles: [battle()] });

    await openActions('Bo3 vs Rain');
    fireEvent.click(screen.getByText('Quick edit'));

    expect(mockPush).toHaveBeenCalledWith(
      '/home/training/parent/b1?edit=true&quick=true',
    );
    expect(mockDeleteBattle).not.toHaveBeenCalled();
  });

  it('passes only selectable trainings to the selection handler', () => {
    const onSelectionChange = jest.fn();
    const regular = training();
    renderTable({
      enableRowSelection: true,
      onSelectionChange,
      trainingsAndBattles: [
        training({ id: 'default', name: 'Default', isDefault: true }),
        regular,
        battle(),
      ],
    });

    expect(screen.getByLabelText('Select Default')).toBeDisabled();
    expect(screen.getByLabelText('Select Bo3 vs Rain')).toBeDisabled();

    fireEvent.click(screen.getByLabelText('Select all trainings'));

    expect(onSelectionChange).toHaveBeenCalledWith(
      [1],
      [expect.objectContaining({ id: 't1' })],
    );
  });
});
