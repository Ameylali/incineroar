import { theme } from 'antd';
import { useMemo } from 'react';

import { BattleResultAnalytics } from '@/src/types/api';
import { battleResultLabel } from '@/src/utils/battle-result';
import { getReadableTextColor } from '@/src/utils/style';

interface ResultsBarProps {
  results: BattleResultAnalytics[];
}

const resultOrder = { win: 0, tie: 1, loose: 2, unknown: 3 };

const ResultsBar = ({ results }: ResultsBarProps) => {
  const { token } = theme.useToken();
  const totalCount = results.reduce((sum, result) => sum + result.count, 0);

  // Sort results to ensure consistent ordering (wins first, losses last)
  const sortedResults = useMemo(
    () =>
      [...results].sort(
        (a, b) =>
          (resultOrder[a.result as keyof typeof resultOrder] ?? 4) -
          (resultOrder[b.result as keyof typeof resultOrder] ?? 4),
      ),
    [results],
  );

  const segments = useMemo(() => {
    return sortedResults.map((result, index) => {
      const percentage = (result.count / totalCount) * 100;
      const cumulativePercent = sortedResults.reduce((sum, r, i) => {
        if (i < index) {
          return sum + (r.count / totalCount) * 100;
        }
        return sum;
      }, 0);
      const color =
        result.result === 'win'
          ? token.colorChartWin
          : result.result === 'loose'
            ? token.colorChartLose
            : result.result === 'tie'
              ? token.colorChartTie
              : token.colorChartNeutral;

      const segment = (
        <div
          key={result.result}
          style={{
            position: 'absolute',
            left: `${cumulativePercent}%`,
            width: `${percentage}%`,
            height: '100%',
            backgroundColor: color,
            borderRadius:
              index === 0
                ? '4px 0 0 4px'
                : index === sortedResults.length - 1
                  ? '0 4px 4px 0'
                  : '0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '10px',
            color: getReadableTextColor(color as `#${string}`),
          }}
          title={`${battleResultLabel(result.result)}: ${result.count}`}
        >
          {percentage > 15 ? `${percentage.toFixed(0)}%` : ''}
        </div>
      );

      return segment;
    });
  }, [sortedResults, totalCount, token]);

  if (totalCount === 0) return null;

  return (
    <div style={{ position: 'relative', width: '100px', height: '20px' }}>
      {segments}
    </div>
  );
};

export default ResultsBar;
