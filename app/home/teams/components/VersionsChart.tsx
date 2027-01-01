'use client';

import { Card, Flex, theme, Tooltip } from 'antd';
import Text from 'antd/es/typography/Text';
import { ReactNode } from 'react';

import {
  MAX_CHARTED_VERSIONS,
  MIN_DECIDED_BATTLES,
  TeamVersionService,
  VersionWinRate,
} from '@/src/services/pokemon/team-versions';
import { TeamVersionSummary } from '@/src/types/api';

import { useToneColor } from './VersionRecord';

const teamVersionService = new TeamVersionService();

const PLOT_HEIGHT = 176;
// Wide enough for a point to be a 24px target and its label to fit
const MIN_COLUMN_WIDTH = 44;
const Y_TICKS = [100, 50, 0];

const percent = (winRate: number) => Math.round(winRate * 100);

const pointLabel = ({ version, winRate, record }: VersionWinRate) => {
  const { wins, losses, ties, battles } = record;
  const results = `${wins}W ${losses}L${ties ? ` ${ties}T` : ''}`;
  return `v${version}: ${percent(winRate)}% wins, ${results}, ${battles} ${battles === 1 ? 'battle' : 'battles'}`;
};

/** The plot area, leaving room above for the labels of points at 100% */
const Plot = ({ children }: { children: ReactNode }) => (
  <div className="relative" style={{ height: PLOT_HEIGHT }}>
    <div className="absolute inset-x-0 top-6 bottom-2">{children}</div>
  </div>
);

interface VersionsChartProps {
  summaries: TeamVersionSummary[];
  onSelect: (version: number) => void;
}

/**
 * The win rate of each version with results, as a line from the oldest to
 * the newest, over bands for the good (55% and up) and bad (below 45%)
 * records. Selecting a point opens its version.
 */
const VersionsChart = ({ summaries, onSelect }: VersionsChartProps) => {
  const { token } = theme.useToken();
  const toneColor = useToneColor();
  const withResults = teamVersionService.winRates(summaries, Infinity);
  if (withResults.length < 2) return null;
  const points = withResults.slice(-MAX_CHARTED_VERSIONS);

  const columns = points.length;
  const y = (winRate: number) => (1 - winRate) * 100;
  const hasSmallSamples = points.some(
    ({ record }) => teamVersionService.tone(record) === 'small',
  );

  return (
    <Card size="small" title="Win rate by version">
      <figure className="m-0" aria-label="Win rate by version">
        <div className="flex gap-2">
          <div aria-hidden className="w-9 shrink-0 text-xs">
            <Plot>
              {Y_TICKS.map((tick) => (
                <span
                  key={tick}
                  className="absolute right-0 -translate-y-1/2"
                  style={{
                    top: `${100 - tick}%`,
                    color: token.colorTextSecondary,
                  }}
                >
                  {`${tick}%`}
                </span>
              ))}
            </Plot>
          </div>
          <div className="min-w-0 flex-1 overflow-x-auto">
            <div style={{ minWidth: columns * MIN_COLUMN_WIDTH }}>
              <Plot>
                <div aria-hidden>
                  <div
                    className="absolute inset-x-0 top-0"
                    style={{
                      height: '45%',
                      background: `${token.colorChartWin}14`,
                    }}
                  />
                  <div
                    className="absolute inset-x-0 bottom-0"
                    style={{
                      height: '45%',
                      background: `${token.colorChartLose}14`,
                    }}
                  />
                  <div
                    className="absolute inset-x-0 top-1/2 border-t border-dashed"
                    style={{ borderColor: token.colorTextSecondary }}
                  />
                  <svg
                    className="absolute inset-0 h-full w-full overflow-visible"
                    viewBox={`0 0 ${columns} 100`}
                    preserveAspectRatio="none"
                  >
                    <polyline
                      points={points
                        .map(({ winRate }, i) => `${i + 0.5},${y(winRate)}`)
                        .join(' ')}
                      fill="none"
                      stroke={token.colorTextSecondary}
                      strokeWidth={2}
                      vectorEffect="non-scaling-stroke"
                    />
                  </svg>
                </div>
                {points.map((point, i) => {
                  const tone = teamVersionService.tone(point.record);
                  const color = toneColor(tone);
                  return (
                    <Tooltip key={point.version} title={pointLabel(point)}>
                      <button
                        type="button"
                        aria-label={pointLabel(point)}
                        className="absolute flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0"
                        style={{
                          left: `${((i + 0.5) / columns) * 100}%`,
                          top: `${y(point.winRate)}%`,
                        }}
                        onClick={() => onSelect(point.version)}
                      >
                        <span
                          aria-hidden
                          className="absolute bottom-full text-xs whitespace-nowrap"
                          style={{ color }}
                        >
                          {`${percent(point.winRate)}%`}
                        </span>
                        <span
                          aria-hidden
                          className="block h-3 w-3 rounded-full border-2 border-solid"
                          style={{
                            borderColor: color,
                            background:
                              tone === 'small' ? token.colorBgContainer : color,
                          }}
                        />
                      </button>
                    </Tooltip>
                  );
                })}
              </Plot>
              <div
                aria-hidden
                className="grid text-center text-xs"
                style={{
                  gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
                  color: token.colorTextSecondary,
                }}
              >
                {points.map(({ version }) => (
                  <span key={version}>{`v${version}`}</span>
                ))}
              </div>
            </div>
          </div>
        </div>
        <Flex component="figcaption" vertical className="mt-2">
          <Text type="secondary">Select a point to open its version.</Text>
          {withResults.length > points.length && (
            <Text type="secondary">
              {`Showing the newest ${points.length} of ${withResults.length} versions with results.`}
            </Text>
          )}
          {hasSmallSamples && (
            <Text type="secondary">
              {`Hollow points have fewer than ${MIN_DECIDED_BATTLES} battles with a result.`}
            </Text>
          )}
        </Flex>
      </figure>
    </Card>
  );
};

export default VersionsChart;
