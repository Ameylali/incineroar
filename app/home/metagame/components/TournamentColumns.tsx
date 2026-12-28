import { TableProps } from 'antd';
import Link from 'next/link';

import { Tournament } from '@/src/types/api';
import { isOptimisticRecord } from '@/src/utils/optimistic-update';

export const TOURNAMENT_COLUMNS: TableProps<Tournament>['columns'] = [
  {
    title: 'Tournament',
    dataIndex: 'name',
    key: 'name',
    render: (name, tournament) =>
      isOptimisticRecord(tournament) ? (
        <span>{tournament.name} (Saving...)</span>
      ) : (
        <Link href={`/home/metagame/${tournament.id}`}>{name}</Link>
      ),
  },
  {
    title: 'Season',
    dataIndex: 'season',
    key: 'season',
  },
  {
    title: 'Format',
    dataIndex: 'format',
    key: 'format',
  },
];
