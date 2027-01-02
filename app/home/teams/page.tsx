'use client';

import { MoreOutlined } from '@ant-design/icons';
import { App, Button, Col, Dropdown, Row, Table, TableProps } from 'antd';
import Link from 'next/link';
import { useState } from 'react';

import TableEmpty from '@/src/components/TableEmpty';
import TeamPreview from '@/src/components/TeamPreview';
import { useDeleteTeamMutation } from '@/src/hooks/team-queries';
import useCopyToClipboard from '@/src/hooks/useCopyToClipboard';
import useUserQuery from '@/src/hooks/useUserQuery';
import { Team } from '@/src/types/api';
import { withKeys } from '@/src/utils/antd-adapters';
import { isOptimisticRecord } from '@/src/utils/optimistic-update';

import { EditTeamModal, ImportTeamModal } from './components/TeamModals';

const TeamsTable = Table<Team>;

interface ActionsMenuProps {
  team: Team;
  onEdit: (team: Team) => void;
}

const ActionsMenu = ({ team, onEdit }: ActionsMenuProps) => {
  const { mutate, isPending } = useDeleteTeamMutation(team.id);
  const { modal } = App.useApp();
  const copy = useCopyToClipboard();
  if (isOptimisticRecord(team)) return <span>Saving...</span>;
  const confirmDelete = () => {
    void modal.confirm({
      title: `Delete ${team.name}?`,
      content: 'This cannot be undone.',
      okText: 'Delete',
      okButtonProps: { danger: true },
      onOk: () => mutate(),
    });
  };
  return (
    <Dropdown
      menu={{
        items: [
          { label: 'Edit', key: 'edit', onClick: () => onEdit(team) },
          {
            label: 'Copy Showdown paste',
            key: 'copy',
            onClick: () =>
              void copy(team.data.trim(), 'Team copied as a Showdown paste'),
          },
          { label: 'Delete', key: 'delete', onClick: confirmDelete },
        ],
      }}
    >
      <Button
        shape="circle"
        icon={<MoreOutlined />}
        aria-label={`Actions for ${team.name}`}
        disabled={isPending}
      />
    </Dropdown>
  );
};

const Page = () => {
  const { isLoading, data } = useUserQuery();
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editTeam, setEditTeam] = useState<Team | null>(null);

  const closeModal = () => {
    setIsEditModalOpen(false);
    setEditTeam(null);
  };

  const onEdit = (team: Team) => {
    setEditTeam(team);
    setIsEditModalOpen(true);
  };
  const COLUMNS: TableProps<Team>['columns'] = [
    {
      title: 'Name',
      dataIndex: 'name',
      key: 'name',
      render: (name, team) =>
        isOptimisticRecord(team) ? (
          <span>{team.name} (Saving...)</span>
        ) : (
          <Link href={`/home/teams/${team.id}`}>{name}</Link>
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
      title: 'Preview',
      dataIndex: 'parsedTeam',
      key: 'preview',
      render: (team: Team['parsedTeam']) => <TeamPreview team={team} />,
    },
    {
      title: 'Actions',
      key: 'acions',
      render: (_, team) => <ActionsMenu team={team} onEdit={onEdit} />,
    },
  ];

  return (
    <>
      <Row className="mb-3">
        <Col>
          <ImportTeamModal />
        </Col>
      </Row>
      <Row>
        <Col span={24}>
          <TeamsTable
            loading={isLoading}
            columns={COLUMNS}
            dataSource={withKeys(
              [...data.teams].sort((a, b) =>
                b.createdAt.localeCompare(a.createdAt),
              ),
            )}
            locale={{
              emptyText: (
                <TableEmpty description='No teams yet. Use "Import team" to add one.' />
              ),
            }}
          />
        </Col>
      </Row>
      {editTeam && (
        <EditTeamModal
          isOpen={isEditModalOpen}
          closeModal={closeModal}
          team={editTeam}
        />
      )}
    </>
  );
};

export default Page;
