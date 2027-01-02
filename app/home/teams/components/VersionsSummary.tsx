import { Card, Col, Row, Statistic } from 'antd';
import Text from 'antd/es/typography/Text';

import { TeamVersionService } from '@/src/services/pokemon/team-versions';
import { TeamVersionSummary } from '@/src/types/api';

import { useToneColor } from './VersionRecord';

const teamVersionService = new TeamVersionService();

interface VersionsSummaryProps {
  summaries: TeamVersionSummary[];
}

/** The versions, battles and win rate of the team, and its best version */
const VersionsSummary = ({ summaries }: VersionsSummaryProps) => {
  const toneColor = useToneColor();
  const total = teamVersionService.total(summaries);
  const winRate = teamVersionService.winRate(total);
  const bestVersion = teamVersionService.best(summaries);
  const best = summaries.find(({ version }) => version === bestVersion);
  const bestWinRate = best && teamVersionService.winRate(best.record);

  return (
    <Card size="small">
      <Row gutter={[16, 16]}>
        <Col xs={12} sm={6}>
          <Statistic title="Versions" value={summaries.length} />
        </Col>
        <Col xs={12} sm={6}>
          <Statistic title="Battles" value={total.battles} />
        </Col>
        <Col xs={12} sm={6}>
          <Statistic
            title="Win rate"
            value={winRate === undefined ? '–' : Math.round(winRate * 100)}
            suffix={winRate === undefined ? undefined : '%'}
            valueStyle={{ color: toneColor(teamVersionService.tone(total)) }}
          />
          {winRate !== undefined && (
            <Text type="secondary">
              {`${total.wins}W ${total.losses}L${total.ties ? ` ${total.ties}T` : ''}`}
            </Text>
          )}
        </Col>
        <Col xs={12} sm={6}>
          <Statistic
            title="Best version"
            value={best ? `v${best.version}` : '–'}
            suffix={
              bestWinRate === undefined
                ? undefined
                : `· ${Math.round(bestWinRate * 100)}%`
            }
          />
        </Col>
      </Row>
    </Card>
  );
};

export default VersionsSummary;
