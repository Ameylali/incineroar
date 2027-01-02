import { MoreOutlined } from '@ant-design/icons';
import { App, Button, Dropdown, MenuProps, Table, TableProps } from 'antd';
import { Route } from 'next';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Key } from 'react';

import TableEmpty from '@/src/components/TableEmpty';
import {
  useDeleteBattleMutation,
  useDeleteTrainingMutation,
} from '@/src/hooks/training-queries';
import { Battle, Training } from '@/src/types/api';
import { withKeys } from '@/src/utils/antd-adapters';
import { isOptimisticRecord } from '@/src/utils/optimistic-update';

const TableComponent = Table<Training | Battle>;

interface BattleActionsMenuProps {
  training: Training;
  battle: Battle;
}

const BattleActionsMenu = ({ training, battle }: BattleActionsMenuProps) => {
  const { mutate, isPending } = useDeleteBattleMutation(training.id, battle.id);
  const router = useRouter();
  const ITEMS: MenuProps['items'] = [
    {
      label: 'Edit',
      key: 'edit',
      onClick: () =>
        router.push(`/home/training/${training.id}/${battle.id}?edit=true`),
    },
    {
      label: 'Quick edit',
      key: 'quick-edit',
      onClick: () =>
        router.push(
          `/home/training/${training.id}/${battle.id}?edit=true&quick=true`,
        ),
    },
    {
      label: 'Delete',
      key: 'delete',
      onClick: () => mutate(),
    },
  ];

  return (
    <Dropdown menu={{ items: ITEMS }}>
      <Button
        shape="circle"
        icon={<MoreOutlined />}
        aria-label={`Actions for ${battle.name}`}
        disabled={isPending || isOptimisticRecord(battle)}
      />
    </Dropdown>
  );
};

interface TrainingActionsMenuProps {
  training: Training;
  onEditTraining: (training: Training) => void;
}

const TrainingActionsMenu = ({
  training,
  onEditTraining,
}: TrainingActionsMenuProps) => {
  const { mutate, isPending } = useDeleteTrainingMutation(training.id);
  const { modal } = App.useApp();
  const confirmDelete = () => {
    void modal.confirm({
      title: `Delete ${training.name}?`,
      content: 'Its battles will be deleted too. This cannot be undone.',
      okText: 'Delete',
      okButtonProps: { danger: true },
      onOk: () => mutate(),
    });
  };
  const ITEMS: MenuProps['items'] = [
    {
      label: 'Edit',
      key: 'edit',
      onClick: () => onEditTraining(training),
    },
    {
      label: 'Delete',
      key: 'delete',
      onClick: confirmDelete,
    },
  ];

  return (
    <Dropdown menu={{ items: ITEMS }}>
      <Button
        shape="circle"
        icon={<MoreOutlined />}
        aria-label={`Actions for ${training.name}`}
        disabled={isPending || isOptimisticRecord(training)}
      />
    </Dropdown>
  );
};

interface TrainingsOrBattlesTableProps {
  onEditTraining: (trainings: Training) => void;
  trainingsAndBattles: (Training | Battle)[];
  isLoading?: boolean;
  training: Training;
  emptyDescription: string;
  enableRowSelection?: boolean;
  selectedRowKeys?: Key[];
  onSelectionChange?: (
    selectedRowKeys: Key[],
    selectedRows: Training[],
  ) => void;
}

const TrainingsOrBattlesTable = ({
  onEditTraining,
  training,
  trainingsAndBattles,
  isLoading,
  emptyDescription,
  enableRowSelection = false,
  selectedRowKeys = [],
  onSelectionChange,
}: TrainingsOrBattlesTableProps) => {
  const getTrainingOrBattlePath = (
    trainingOrBattle: Training | Battle,
  ): Route => {
    if (!('turns' in trainingOrBattle)) {
      return `/home/training/${trainingOrBattle.id}` as Route;
    }
    return `/home/training/${training?.id}/${trainingOrBattle.id}` as Route;
  };

  const COLUMNS: TableProps<Training | Battle>['columns'] = [
    {
      title: 'Type',
      key: 'type',
      render: (_, trainingOrBattle) =>
        'turns' in trainingOrBattle ? 'Battle' : 'Training',
    },
    {
      title: 'Training',
      dataIndex: 'name',
      key: 'name',
      render: (name, trainingOrBattle) =>
        isOptimisticRecord(trainingOrBattle) ? (
          <span>{trainingOrBattle.name} (Saving...)</span>
        ) : (
          <Link href={getTrainingOrBattlePath(trainingOrBattle)}>{name}</Link>
        ),
    },
    {
      title: 'Season',
      dataIndex: 'season',
      key: 'season',
      responsive: ['md'],
    },
    {
      title: 'Format',
      dataIndex: 'format',
      key: 'format',
      responsive: ['md'],
    },
    {
      title: 'Actions',
      key: 'acions',
      render: (_, trainingOrBattle) =>
        'turns' in trainingOrBattle ? (
          <BattleActionsMenu training={training} battle={trainingOrBattle} />
        ) : (
          <TrainingActionsMenu
            onEditTraining={onEditTraining}
            training={trainingOrBattle}
          />
        ),
    },
  ];

  const rowSelection: TableProps<Training | Battle>['rowSelection'] =
    enableRowSelection
      ? {
          type: 'checkbox',
          selectedRowKeys,
          onChange: (selectedRowKeys, selectedRows) => {
            // Filter only trainings (not battles) and exclude default trainings
            const trainingRows = selectedRows.filter(
              (row): row is Training => !('turns' in row) && !row.isDefault,
            );
            onSelectionChange?.(selectedRowKeys, trainingRows);
          },
          getCheckboxProps: (record) => ({
            // Disable selection for battles and default trainings
            disabled:
              'turns' in record ||
              record.isDefault ||
              isOptimisticRecord(record),
            name: record.name,
            'aria-label': `Select ${record.name}`,
          }),
          getTitleCheckboxProps: () => ({
            'aria-label': 'Select all trainings',
          }),
        }
      : undefined;

  return (
    <TableComponent
      loading={isLoading}
      columns={COLUMNS}
      dataSource={withKeys(trainingsAndBattles)}
      rowSelection={rowSelection}
      locale={{ emptyText: <TableEmpty description={emptyDescription} /> }}
    />
  );
};

export default TrainingsOrBattlesTable;
