'use client';

import { CopyOutlined, HistoryOutlined } from '@ant-design/icons';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Alert, App, Button, Collapse, Empty, Flex, Skeleton, Tag } from 'antd';
import Text from 'antd/es/typography/Text';

import { UserKeys } from '@/src/constants/query-keys';
import { useTeamVersionsQuery } from '@/src/hooks/team-queries';
import useCopyToClipboard from '@/src/hooks/useCopyToClipboard';
import { TeamVersionService } from '@/src/services/pokemon/team-versions';
import {
  BattleRecord,
  PokemonChange,
  SetChange,
  StatSystem,
  TeamVersionSummary,
} from '@/src/types/api';

import { restoreTeamVersion } from '../actions';

const teamVersionService = new TeamVersionService();

const FIELD_LABELS: Record<SetChange['field'], string> = {
  item: 'Item',
  ability: 'Ability',
  nature: 'Nature',
  teraType: 'Tera Type',
  moves: 'Moves',
  evs: 'EVs',
  ivs: 'IVs',
};

const fieldLabel = (field: SetChange['field'], statSystem: StatSystem) =>
  field === 'evs' && statSystem === 'sp' ? 'SP' : FIELD_LABELS[field];

const recordText = (record: BattleRecord) => {
  if (!record.battles) return 'No battles';
  const battles = `${record.battles} ${record.battles === 1 ? 'battle' : 'battles'}`;
  const winRate = teamVersionService.winRate(record);
  if (winRate === undefined) return `${battles}, no results yet`;
  const ties = record.ties ? ` ${record.ties}T` : '';
  return `${battles} · ${Math.round(winRate * 100)}% wins (${record.wins}W ${record.losses}L${ties})`;
};

interface ChangesProps {
  summary: TeamVersionSummary;
  statSystem: StatSystem;
}

const Change = ({
  change,
  statSystem,
}: {
  change: PokemonChange;
  statSystem: StatSystem;
}) => {
  if (change.change !== 'changed') {
    return <li>{`${change.species} ${change.change}`}</li>;
  }
  return (
    <li>
      {change.species}
      <ul className="pl-5">
        {change.fields.map(({ field, from, to }) => (
          <li key={field}>
            {`${fieldLabel(field, statSystem)}: ${from ?? 'none'} → ${to ?? 'none'}`}
          </li>
        ))}
      </ul>
    </li>
  );
};

const Changes = ({ summary, statSystem }: ChangesProps) => {
  const { version, changes, data } = summary;
  if (version === 1 && data !== undefined) {
    return <Text type="secondary">The first version</Text>;
  }
  if (!changes) return null;
  if (!changes.length) {
    return <Text type="secondary">{`Same sets as v${version - 1}`}</Text>;
  }
  return (
    <div>
      <Text type="secondary">{`Since v${version - 1}:`}</Text>
      <ul className="pl-5">
        {changes.map((change) => (
          <Change
            key={`${change.change}-${change.species}`}
            change={change}
            statSystem={statSystem}
          />
        ))}
      </ul>
    </div>
  );
};

interface TeamVersionsProps {
  teamId: string;
  statSystem: StatSystem;
}

const TeamVersions = ({ teamId, statSystem }: TeamVersionsProps) => {
  const { data, isPending, isError, isRefetching, refetch } =
    useTeamVersionsQuery(teamId);
  const queryClient = useQueryClient();
  const { message, modal } = App.useApp();
  const copy = useCopyToClipboard();
  const restore = useMutation({
    mutationFn: async (version: number) => {
      const result = await restoreTeamVersion({ id: teamId, version });
      if (!result.success) {
        throw new Error(
          [result.error].flat().find(Boolean) ??
            'Could not restore this version. Try again',
        );
      }
    },
    onSuccess: (_data, version) =>
      void message.success(`v${version} is the current paste again`),
    onError: (error) => {
      console.error('Failed to restore team version', error);
      void message.error(error.message);
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: UserKeys.team(teamId),
          exact: true,
        }),
        queryClient.invalidateQueries({
          queryKey: UserKeys.teamVersions(teamId),
          exact: true,
        }),
        queryClient.invalidateQueries({ queryKey: UserKeys.me() }),
      ]),
  });

  if (isPending) return <Skeleton active />;
  if (isError) {
    return (
      <Alert
        type="error"
        showIcon
        message="Could not load the versions of this team"
        action={
          <Button
            size="small"
            loading={isRefetching}
            onClick={() => void refetch()}
          >
            Retry
          </Button>
        }
      />
    );
  }
  if (!data.length) return <Empty description="No versions yet" />;

  const confirmRestore = (version: number) =>
    void modal.confirm({
      title: `Restore v${version}?`,
      content:
        'Its paste becomes the current one, saved as a new version. The current paste stays in this list.',
      okText: 'Restore',
      onOk: () => restore.mutate(version),
    });

  return (
    <Flex vertical gap="middle">
      {data.length === 1 && (
        <Alert
          type="info"
          showIcon
          message="Changing the paste of this team saves a new version. Battles keep the version they were played with, so each version gets its own record."
        />
      )}
      <Collapse
        // opens the newest version again once a new one is saved
        key={data[0].version}
        defaultActiveKey={[String(data[0].version)]}
        items={data.map((summary) => ({
          key: String(summary.version),
          label: (
            <Flex wrap gap="small" align="center">
              <Text strong>{`v${summary.version}`}</Text>
              {summary.isCurrent && <Tag color="green">Current</Tag>}
              {summary.createdAt && (
                <Text type="secondary">
                  {new Date(summary.createdAt).toLocaleDateString()}
                </Text>
              )}
              <Text>{recordText(summary.record)}</Text>
            </Flex>
          ),
          children: (
            <Flex vertical gap="small">
              <Changes summary={summary} statSystem={statSystem} />
              {summary.data === undefined ? (
                <Text type="secondary">
                  This paste is no longer kept, only its record.
                </Text>
              ) : (
                <>
                  <pre className="m-0 max-h-80 overflow-auto text-sm break-words whitespace-pre-wrap">
                    {summary.data.trim()}
                  </pre>
                  <Flex wrap gap="small">
                    <Button
                      icon={<CopyOutlined />}
                      onClick={() =>
                        void copy(
                          summary.data?.trim() ?? '',
                          `v${summary.version} copied as a Showdown paste`,
                        )
                      }
                    >
                      Copy paste
                    </Button>
                    {!summary.isCurrent && (
                      <Button
                        icon={<HistoryOutlined />}
                        loading={
                          restore.isPending &&
                          restore.variables === summary.version
                        }
                        disabled={restore.isPending}
                        onClick={() => confirmRestore(summary.version)}
                      >
                        Restore
                      </Button>
                    )}
                  </Flex>
                </>
              )}
            </Flex>
          ),
        }))}
      />
    </Flex>
  );
};

export default TeamVersions;
