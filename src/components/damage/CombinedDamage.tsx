import { FileAddOutlined } from '@ant-design/icons';
import { Button, Collapse, Flex, Segmented, Select } from 'antd';
import Text from 'antd/es/typography/Text';
import { useState } from 'react';

import type {
  CalcField,
  CalcPokemon,
  CombinedResult,
  DamageService,
} from '@/src/services/pokemon/damage';

import { HpBar, percentText } from './DamageResults';
import { CalcOption, CalcSideId } from './types';

/** "252+ Atk Incineroar Flare Blitz + 252 SpA Flutter Mane Moonblast vs. …" */
export const combinedLine = (combined: CombinedResult) => {
  const setups = combined.results.map(({ desc }) => desc.split(': ')[0]);
  const attacks = setups.map((setup, index) =>
    index < setups.length - 1 ? setup.split(' vs. ')[0] : setup,
  );
  const [low, high] = combined.range;
  return `${attacks.join(' + ')}: ${low}-${high} (${combined.percent[0]} - ${combined.percent[1]}%) -- ${combined.koText}`;
};

interface CombinedDamageProps {
  service: DamageService;
  sides: Record<
    CalcSideId,
    { title: string; options: CalcOption[]; picked?: string; set?: CalcPokemon }
  >;
  fieldFor: (side: CalcSideId) => CalcField;
  crits: Record<CalcSideId, Set<string>>;
  onAddToNotes?: (line: string) => void;
}

/** Two attacks from one side into the other's Pokémon, one after the other */
const CombinedDamage = ({
  service,
  sides,
  fieldFor,
  crits,
  onAddToNotes,
}: CombinedDamageProps) => {
  const [side, setSide] = useState<CalcSideId>('mine');
  const [firstMove, setFirstMove] = useState<string>();
  const [partnerKey, setPartnerKey] = useState<string>();
  const [partnerMove, setPartnerMove] = useState<string>();
  const attacking = sides[side];
  const defender = sides[side === 'mine' ? 'theirs' : 'mine'].set;
  const partners = attacking.options.filter(
    ({ key }) => key !== attacking.picked,
  );
  const partner = partners.find(({ key }) => key === partnerKey);
  const movesOf = (set?: CalcPokemon) =>
    (set?.moves ?? []).flatMap((move) => {
      const name = service.names.move(move);
      return name && service.moveCategory(name) !== 'Status'
        ? [{ value: name, label: name }]
        : [];
    });
  const first = movesOf(attacking.set).some(({ value }) => value === firstMove)
    ? firstMove
    : undefined;
  const second = movesOf(partner?.set).some(
    ({ value }) => value === partnerMove,
  )
    ? partnerMove
    : undefined;
  const combined =
    attacking.set && defender && partner && first && second
      ? service.combined(
          [
            {
              attacker: attacking.set,
              move: first,
              options: { crit: crits[side].has(first) },
            },
            { attacker: partner.set, move: second },
          ],
          defender,
          fieldFor(side),
        )
      : undefined;

  return (
    <Collapse
      size="small"
      items={[
        {
          key: 'combined',
          label: 'Combined damage',
          children: (
            <Flex vertical gap="small">
              <Segmented
                aria-label="Attacking side"
                value={side}
                onChange={(value) => setSide(value as CalcSideId)}
                options={[
                  { value: 'mine', label: sides.mine.title },
                  { value: 'theirs', label: sides.theirs.title },
                ]}
              />
              <Flex gap="small" wrap>
                <Select
                  className="min-w-[10rem] flex-1"
                  aria-label="First move"
                  placeholder="First attacker's move"
                  value={first}
                  onChange={setFirstMove}
                  options={movesOf(attacking.set)}
                />
                <Select
                  className="min-w-[10rem] flex-1"
                  aria-label="Second attacker"
                  placeholder="+ second attacker"
                  value={partner?.key}
                  onChange={setPartnerKey}
                  options={partners.map(({ key, name }) => ({
                    value: key,
                    label: name,
                  }))}
                  notFoundContent={
                    <Text type="secondary">No other Pokémon on this side</Text>
                  }
                />
                <Select
                  className="min-w-[10rem] flex-1"
                  aria-label="Second move"
                  placeholder="Second attacker's move"
                  disabled={!partner}
                  value={second}
                  onChange={setPartnerMove}
                  options={movesOf(partner?.set)}
                />
              </Flex>
              {combined ? (
                <Flex vertical gap={4} aria-live="polite">
                  <Flex gap="small" justify="space-between" wrap>
                    <Text strong>{combined.koText}</Text>
                    <Text strong>{percentText(combined.percent)}</Text>
                  </Flex>
                  <HpBar percent={combined.percent} />
                  {combined.sitrus && (
                    <Text type="secondary">
                      Its Sitrus Berry heals it once between the hits
                    </Text>
                  )}
                  {onAddToNotes && (
                    <Button
                      size="small"
                      className="self-start"
                      icon={<FileAddOutlined />}
                      aria-label="Add combined damage to notes"
                      onClick={() => onAddToNotes(combinedLine(combined))}
                    >
                      Notes
                    </Button>
                  )}
                </Flex>
              ) : (
                <Text type="secondary">
                  Pick two damaging moves to see if they KO together
                </Text>
              )}
            </Flex>
          ),
        },
      ]}
    />
  );
};

export default CombinedDamage;
