'use client';

import { DeleteOutlined } from '@ant-design/icons';
import { App, Button, Col, Row, Table, TableProps } from 'antd';
import { redirect } from 'next/navigation';

import {
  useDeleteTournamentMutation,
  useTournamentsQuery,
} from '@/src/hooks/tournament-queries';
import { usePagination } from '@/src/hooks/usePagination';
import useUserQuery from '@/src/hooks/useUserQuery';
import { Tournament } from '@/src/types/api';
import { withKeys } from '@/src/utils/antd-adapters';
import { isOptimisticRecord } from '@/src/utils/optimistic-update';

import AddTournament from '../components/AddTournament';
import { TOURNAMENT_COLUMNS } from '../components/TournamentColumns';
import TournamentsEmpty from '../components/TournamentsEmpty';

const TournamentsTable = Table<Tournament>;

interface ActionsMenuProps {
  tournament: Tournament;
}

const ActionsMenu = ({ tournament }: ActionsMenuProps) => {
  const { mutate, isPending } = useDeleteTournamentMutation(tournament.id);
  const { modal } = App.useApp();
  const confirmDelete = () => {
    void modal.confirm({
      title: `Delete ${tournament.name}?`,
      content: 'This cannot be undone.',
      okText: 'Delete',
      okButtonProps: { danger: true },
      onOk: () => mutate(),
    });
  };
  return (
    <Button
      shape="circle"
      icon={<DeleteOutlined />}
      aria-label={`Delete ${tournament.name}`}
      onClick={confirmDelete}
      disabled={isPending || isOptimisticRecord(tournament)}
    />
  );
};

const COLUMNS: TableProps<Tournament>['columns'] = [
  ...(TOURNAMENT_COLUMNS ?? []),
  {
    title: 'Actions',
    key: 'acions',
    render: (_, tournament) => <ActionsMenu tournament={tournament} />,
  },
];

const Page = () => {
  const { paginationParams, handleTableChange, paginationProps } =
    usePagination<Tournament>();
  const { isLoading, isError, isFetching, data, refetch } =
    useTournamentsQuery(paginationParams);
  const { data: user } = useUserQuery();

  if (user.role !== 'admin') {
    redirect('/home/metagame');
  }

  return (
    <>
      <Row className="mb-3">
        <Col>
          <AddTournament />
        </Col>
      </Row>
      <Row>
        <Col span={24}>
          <TournamentsTable
            loading={isLoading || (isError && isFetching)}
            columns={COLUMNS}
            dataSource={data && withKeys(data.tournaments)}
            locale={{
              emptyText: (
                <TournamentsEmpty
                  isError={isError}
                  onRetry={() => void refetch()}
                  emptyDescription={
                    'No tournaments yet. Use "Add tournament" to import one.'
                  }
                />
              ),
            }}
            pagination={{
              ...paginationProps,
              total: data?.totalItems || 0,
            }}
            onChange={handleTableChange}
          />
        </Col>
      </Row>
    </>
  );
};

export default Page;
