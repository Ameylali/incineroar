'use client';

import {
  CalendarOutlined,
  CopyOutlined,
  HistoryOutlined,
  TrophyOutlined,
} from '@ant-design/icons';
import {
  Alert,
  App,
  Button,
  Collapse,
  Empty,
  Flex,
  Skeleton,
  Tag,
  theme,
} from 'antd';
import Text from 'antd/es/typography/Text';
import { useId, useState } from 'react';

import {
  useRestoreTeamVersionMutation,
  useTeamVersionsQuery,
} from '@/src/hooks/team-queries';
import useCopyToClipboard from '@/src/hooks/useCopyToClipboard';
import { TeamVersionService } from '@/src/services/pokemon/team-versions';
import { StatSystem } from '@/src/types/api';
import { tintedStyle } from '@/src/utils/style';

import VersionChanges from './VersionChanges';
import VersionPaste from './VersionPaste';
import VersionRecord from './VersionRecord';
import VersionsChart from './VersionsChart';
import VersionsSummary from './VersionsSummary';
import VersionTeam from './VersionTeam';

const teamVersionService = new TeamVersionService();

interface TeamVersionsProps {
  teamId: string;
  statSystem: StatSystem;
}

const TeamVersions = ({ teamId, statSystem }: TeamVersionsProps) => {
  const { data, isPending, isError, isRefetching, refetch } =
    useTeamVersionsQuery(teamId);
  const restore = useRestoreTeamVersionMutation(teamId);
  const { modal } = App.useApp();
  const copy = useCopyToClipboard();
  const { token } = theme.useToken();
  const itemIds = useId();
  // The open versions, until a newer version opens on its own
  const [open, setOpen] = useState<{ newest?: number; keys: string[] }>({
    keys: [],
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

  const newest = data[0].version;
  const activeKeys = open.newest === newest ? open.keys : [String(newest)];
  const itemId = (version: number) => `${itemIds}-v${version}`;

  const openVersion = (version: number) => {
    const key = String(version);
    const opening = !activeKeys.includes(key);
    if (opening) setOpen({ newest, keys: [...activeKeys, key] });
    const item = document.getElementById(itemId(version));
    item
      ?.querySelector<HTMLElement>('.ant-collapse-header')
      ?.focus({ preventScroll: true });
    const reduceMotion = window.matchMedia?.(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    // The last versions can only scroll to the top once they are open
    window.setTimeout(
      () =>
        item?.scrollIntoView?.({
          behavior: reduceMotion ? 'auto' : 'smooth',
          block: 'start',
        }),
      opening ? parseFloat(token.motionDurationMid) * 1000 : 0,
    );
  };

  const trends = teamVersionService.trends(data);
  const best = teamVersionService.best(data);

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
      {data.length > 1 && <VersionsSummary summaries={data} />}
      <VersionsChart summaries={data} onSelect={openVersion} />
      {data.length === 1 && (
        <Alert
          type="info"
          showIcon
          message="Changing the paste of this team saves a new version. Battles keep the version they were played with, so each version gets its own record."
        />
      )}
      <Collapse
        activeKey={activeKeys}
        onChange={(keys) => setOpen({ newest, keys })}
        items={data.map((summary) => ({
          key: String(summary.version),
          id: itemId(summary.version),
          className: 'scroll-mt-4',
          label: (
            <Flex wrap gap="small" align="center" justify="space-between">
              <Flex wrap gap="small" align="center">
                <Text strong>{`v${summary.version}`}</Text>
                {summary.isCurrent && (
                  // colorPrimary is too dark for text on its own tint
                  <Tag style={tintedStyle(token.colorPrimaryActive)}>
                    Current
                  </Tag>
                )}
                {summary.version === best && (
                  <Tag
                    icon={<TrophyOutlined aria-hidden />}
                    style={tintedStyle(token.colorWarning)}
                  >
                    Best
                  </Tag>
                )}
                {summary.createdAt && (
                  <Text type="secondary">
                    <CalendarOutlined aria-hidden />{' '}
                    {new Date(summary.createdAt).toLocaleDateString()}
                  </Text>
                )}
                <VersionTeam data={summary.data} changes={summary.changes} />
              </Flex>
              <VersionRecord
                record={summary.record}
                trend={trends.get(summary.version)}
              />
            </Flex>
          ),
          children: (
            <Flex vertical gap="small">
              <VersionChanges summary={summary} statSystem={statSystem} />
              {summary.data === undefined ? (
                <Text type="secondary">
                  This paste is no longer kept, only its record.
                </Text>
              ) : (
                <VersionPaste
                  paste={summary.data.trim()}
                  actions={
                    <>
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
                    </>
                  }
                />
              )}
            </Flex>
          ),
        }))}
      />
    </Flex>
  );
};

export default TeamVersions;
