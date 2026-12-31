import { Flex, Tag, theme } from 'antd';
import Text from 'antd/es/typography/Text';

import ResultsBar from '@/src/components/ResultsBar';
import {
  RecordTone,
  TeamVersionService,
} from '@/src/services/pokemon/team-versions';
import { BattleRecord } from '@/src/types/api';
import { tintedStyle } from '@/src/utils/style';

const teamVersionService = new TeamVersionService();

const battlesText = (battles: number) =>
  `${battles} ${battles === 1 ? 'battle' : 'battles'}`;

export const useToneColor = () => {
  const { token } = theme.useToken();
  const colors: Record<RecordTone, string> = {
    good: token.colorChartWin,
    even: token.colorChartTie,
    bad: token.colorChartLose,
    small: token.colorTextSecondary,
    none: token.colorTextSecondary,
  };
  return (tone: RecordTone) => colors[tone];
};

export const WinRateTag = ({ record }: { record: BattleRecord }) => {
  const toneColor = useToneColor();
  const winRate = teamVersionService.winRate(record);
  if (winRate === undefined) return null;
  return (
    <Tag
      className="m-0"
      style={tintedStyle(toneColor(teamVersionService.tone(record)))}
    >
      {`${Math.round(winRate * 100)}% wins`}
    </Tag>
  );
};

/** The record of a version: a results bar, its win rate and the counts */
const VersionRecord = ({ record }: { record: BattleRecord }) => {
  const { battles, wins, losses, ties } = record;
  if (!battles) return <Text type="secondary">No battles</Text>;
  if (teamVersionService.winRate(record) === undefined) {
    return (
      <Text type="secondary">{`${battlesText(battles)}, no results yet`}</Text>
    );
  }
  return (
    <Flex wrap gap="small" align="center">
      <ResultsBar
        results={[
          { result: 'win', count: wins },
          { result: 'tie', count: ties },
          { result: 'loose', count: losses },
        ].filter(({ count }) => count)}
      />
      <WinRateTag record={record} />
      <Text type="secondary">
        {`${wins}W ${losses}L${ties ? ` ${ties}T` : ''} · ${battlesText(battles)}`}
      </Text>
      {teamVersionService.tone(record) === 'small' && (
        <Text type="secondary" italic>
          small sample
        </Text>
      )}
    </Flex>
  );
};

export default VersionRecord;
