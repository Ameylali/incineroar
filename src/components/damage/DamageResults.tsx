import { ExperimentOutlined, FileAddOutlined } from '@ant-design/icons';
import { Button, Card, Checkbox, Flex, Tag, theme } from 'antd';
import Text from 'antd/es/typography/Text';

import type { DamageResult } from '@/src/services/pokemon/damage';

/** What is left of its HP after the hit, from the best to the worst roll */
export const HpBar = ({ percent }: { percent: [number, number] }) => {
  const { token } = theme.useToken();
  const [low, high] = percent.map((each) => Math.min(Math.max(each, 0), 100));
  const left = 100 - high;
  const color =
    left > 50
      ? token.colorSuccess
      : left > 20
        ? token.colorWarning
        : token.colorError;
  const label = `Leaves ${Math.round(100 - high)}–${Math.round(100 - low)}% HP`;
  return (
    <div
      role="img"
      aria-label={label}
      title={label}
      className="flex h-2 w-full overflow-hidden rounded"
      style={{ background: token.colorFillSecondary }}
    >
      <div style={{ width: `${left}%`, background: color }} />
      <div style={{ width: `${high - low}%`, background: `${color}66` }} />
    </div>
  );
};

export const percentText = ([low, high]: [number, number]) =>
  `${low} – ${high}%`;

const andList = (names: string[]) =>
  names.length > 1
    ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
    : names[0];

/** Why a calculation used Scarlet/Violet's rules */
export const scarletVioletNote = (names: string[]) =>
  `The calculator's Champions data doesn't have ${andList(names)} yet, so it uses Scarlet/Violet's data and rules, with the same stats`;

/** Marks a calculation that used Scarlet/Violet's rules */
export const ScarletVioletTag = ({ names }: { names?: string[] }) =>
  names?.length ? (
    <Tag bordered={false} title={scarletVioletNote(names)}>
      Scarlet/Violet rules
    </Tag>
  ) : null;

export interface MoveResult {
  move: string;
  /** Undefined when the calculator doesn't know the move */
  result?: DamageResult;
  /** A status move, listed only when "Calc this move" opened it */
  status?: boolean;
}

interface ResultRowProps extends MoveResult {
  /** The move "Calc this move" opened */
  highlighted: boolean;
  crit: boolean;
  onCrit: (crit: boolean) => void;
  onHelper: () => void;
  onAddToNotes?: (line: string) => void;
}

const ResultRow = ({
  move,
  result,
  status,
  highlighted,
  crit,
  onCrit,
  onHelper,
  onAddToNotes,
}: ResultRowProps) => {
  const { token } = theme.useToken();
  const name = result?.move ?? move;
  return (
    <li
      className="list-none rounded p-2"
      style={
        highlighted
          ? {
              background: `${token.colorPrimary}26`,
              boxShadow: `inset 3px 0 0 ${token.colorPrimary}`,
            }
          : undefined
      }
    >
      <Flex vertical gap={4}>
        <Flex gap="small" align="center" justify="space-between" wrap>
          <Flex gap={4} align="center" wrap>
            <Text strong>{name}</Text>
            {result && <Tag bordered={false}>{result.category}</Tag>}
            <ScarletVioletTag names={result?.fromScarletViolet} />
            {highlighted && <Tag color="gold">This move</Tag>}
          </Flex>
          {result && !result.zero && (
            <Text strong>{percentText(result.percent)}</Text>
          )}
        </Flex>
        {status ? (
          <Text type="secondary">A status move: it does no damage</Text>
        ) : !result ? (
          <Text type="secondary">{`The calculator doesn't know ${move}`}</Text>
        ) : result.zero ? (
          <Text type="secondary">No damage</Text>
        ) : (
          <>
            <HpBar percent={result.percent} />
            <Text>{result.koText}</Text>
            <Text type="secondary" className="text-xs" copyable>
              {result.desc}
            </Text>
          </>
        )}
        {result && (
          <Flex gap="small" align="center" wrap>
            <Checkbox
              aria-label={`${name} crits`}
              checked={crit}
              onChange={({ target }) => onCrit(target.checked)}
            >
              Crit
            </Checkbox>
            {!result.zero && (
              <Button
                size="small"
                icon={<ExperimentOutlined />}
                aria-label={`Spread helper for ${name}`}
                onClick={onHelper}
              >
                Spreads
              </Button>
            )}
            {onAddToNotes && (
              <Button
                size="small"
                icon={<FileAddOutlined />}
                aria-label={`Add ${name} to notes`}
                onClick={() => onAddToNotes(result.desc)}
              >
                Notes
              </Button>
            )}
          </Flex>
        )}
      </Flex>
    </li>
  );
};

interface ResultListProps {
  title: string;
  results: MoveResult[];
  /** Why there is nothing to show */
  empty: string;
  highlight?: string;
  crits: Set<string>;
  onCrit: (move: string, crit: boolean) => void;
  onHelper: (move: string) => void;
  onAddToNotes?: (line: string) => void;
}

export const ResultList = ({
  title,
  results,
  empty,
  highlight,
  crits,
  onCrit,
  onHelper,
  onAddToNotes,
}: ResultListProps) => (
  <Card size="small" title={title} aria-live="polite">
    {results.length === 0 ? (
      <Text type="secondary">{empty}</Text>
    ) : (
      <ul className="m-0 flex flex-col gap-1 p-0">
        {results.map(({ move, result, status }) => (
          <ResultRow
            key={move}
            move={move}
            result={result}
            status={status}
            highlighted={!!highlight && (result?.move ?? move) === highlight}
            crit={crits.has(result?.move ?? move)}
            onCrit={(crit) => onCrit(result?.move ?? move, crit)}
            onHelper={() => onHelper(result?.move ?? move)}
            onAddToNotes={onAddToNotes}
          />
        ))}
      </ul>
    )}
  </Card>
);
