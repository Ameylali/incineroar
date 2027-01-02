import { CheckOutlined } from '@ant-design/icons';
import { Button, Drawer, Flex, Segmented } from 'antd';
import Text from 'antd/es/typography/Text';
import Title from 'antd/es/typography/Title';
import { useMemo, useState } from 'react';

import type {
  CalcField,
  CalcPokemon,
  MoveOptions,
} from '@/src/services/pokemon/damage';
import type {
  RollTarget,
  SpreadHelper,
  SpreadSuggestion,
} from '@/src/services/pokemon/spread-helper';
import { natureLabel, STAT_NAMES } from '@/src/utils/stat-labels';

import { percentText } from './DamageResults';

export interface HelperRequest {
  move: string;
  attacker: CalcPokemon;
  defender: CalcPokemon;
  /** The names to show */
  attackerName: string;
  defenderName: string;
  field: CalcField;
  options: MoveOptions;
}

export type AppliedSpread = Pick<SpreadSuggestion, 'evs' | 'nature'>;

const investedText = (suggestion: SpreadSuggestion, unit: string) =>
  Object.entries(suggestion.invested)
    .map(
      ([stat, value]) =>
        `${value} ${STAT_NAMES[stat as keyof typeof STAT_NAMES]}`,
    )
    .join(' / ') || `No ${unit}`;

interface SuggestionRowProps {
  suggestion: SpreadSuggestion;
  unit: string;
  outcome: string;
  onApply: () => void;
}

const SuggestionRow = ({
  suggestion,
  unit,
  outcome,
  onApply,
}: SuggestionRowProps) => (
  <li className="list-none">
    <Flex gap="small" align="center" justify="space-between">
      <Flex vertical className="min-w-0">
        <Text strong>{investedText(suggestion, unit)}</Text>
        <Text type="secondary">
          {`${natureLabel(suggestion.nature)} · ${suggestion.spent} ${unit}`}
        </Text>
        <Text type="secondary">{outcome}</Text>
      </Flex>
      <Button
        size="small"
        icon={<CheckOutlined />}
        aria-label={`Apply ${investedText(suggestion, unit)}, ${suggestion.nature}`}
        onClick={onApply}
      >
        Apply
      </Button>
    </Flex>
  </li>
);

interface SpreadHelperDrawerProps {
  helper: SpreadHelper;
  request: HelperRequest;
  onApply: (role: 'attacker' | 'defender', spread: AppliedSpread) => void;
  onClose: () => void;
}

const SpreadHelperDrawer = ({
  helper,
  request,
  onApply,
  onClose,
}: SpreadHelperDrawerProps) => {
  const [target, setTarget] = useState<RollTarget>('all');
  const [hits, setHits] = useState(1);
  const unit = helper.damage.statSystem === 'evs' ? 'EVs' : 'SP';
  const { move, attackerName, defenderName } = request;

  // each is a few hundred calculations
  const survive = useMemo(
    () =>
      helper.minToSurvive(request.attacker, request.defender, request.move, {
        ...request.options,
        field: request.field,
        target,
      }),
    [helper, request, target],
  );
  const ko = useMemo(
    () =>
      helper.minToKO(request.attacker, request.defender, request.move, {
        ...request.options,
        field: request.field,
        target,
        hits,
      }),
    [helper, request, target, hits],
  );

  return (
    <Drawer
      open
      title={`Spreads for ${move}`}
      onClose={onClose}
      width="min(26rem, 100vw)"
    >
      <Flex vertical gap="middle">
        <Text type="secondary">
          The least to invest, with its nature or one raising the stat. Other
          stats stay as they are.
        </Text>
        <Segmented
          aria-label="Rolls to count"
          value={target}
          onChange={(value) => setTarget(value as RollTarget)}
          options={[
            { value: 'all', label: 'Every roll' },
            { value: 'most', label: '15 of 16 rolls' },
          ]}
        />
        <section>
          <Title level={5}>{`${defenderName} survives`}</Title>
          {survive.length === 0 ? (
            <Text type="secondary">No spread survives this hit</Text>
          ) : (
            <ul className="m-0 flex flex-col gap-2 p-0">
              {survive.map((suggestion) => (
                <SuggestionRow
                  key={suggestion.nature}
                  suggestion={suggestion}
                  unit={unit}
                  outcome={`Takes ${percentText(suggestion.result.percent)}`}
                  onApply={() => onApply('defender', suggestion)}
                />
              ))}
            </ul>
          )}
        </section>
        <section>
          <Flex gap="small" align="center" justify="space-between" wrap>
            <Title level={5} className="!mb-0">
              {`${attackerName} KOs`}
            </Title>
            <Segmented
              size="small"
              aria-label="Hits to KO in"
              value={hits}
              onChange={(value) => setHits(value)}
              options={[
                { value: 1, label: 'OHKO' },
                { value: 2, label: '2HKO' },
              ]}
            />
          </Flex>
          {ko.length === 0 ? (
            <Text type="secondary">No spread KOs with this move</Text>
          ) : (
            <ul className="m-0 mt-2 flex flex-col gap-2 p-0">
              {ko.map((suggestion) => (
                <SuggestionRow
                  key={suggestion.nature}
                  suggestion={suggestion}
                  unit={unit}
                  outcome={suggestion.result.koText}
                  onApply={() => onApply('attacker', suggestion)}
                />
              ))}
            </ul>
          )}
        </section>
      </Flex>
    </Drawer>
  );
};

export default SpreadHelperDrawer;
