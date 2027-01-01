import { Alert, Flex } from 'antd';
import { useState } from 'react';

import type {
  CalcField,
  CalcPokemon,
  DamageService,
} from '@/src/services/pokemon/damage';
import { DamageServiceFactory } from '@/src/services/pokemon/damage';
import { SpreadHelperFactory } from '@/src/services/pokemon/spread-helper';

import CombinedDamage from './CombinedDamage';
import { MoveResult, ResultList } from './DamageResults';
import FieldPanel from './FieldPanel';
import PokemonPanel, { ANY_PREFIX } from './PokemonPanel';
import SpreadHelperDrawer, { AppliedSpread } from './SpreadHelperDrawer';
import {
  CalcFieldState,
  CalcOption,
  CalcScenario,
  CalcSideId,
  DamageCalculatorProps,
  otherSide,
} from './types';

const SIDES: CalcSideId[] = ['mine', 'theirs'];

const bySide = <T,>(make: (side: CalcSideId) => T): Record<CalcSideId, T> => ({
  mine: make('mine'),
  theirs: make('theirs'),
});

/** The option as the calculator starts it: holding the Mega Stone it used */
export const prepare = (
  option: CalcOption,
  service: DamageService,
): CalcPokemon => {
  const set = { ...option.set };
  if (option.megaForme && !service.megaForme(set)) {
    set.item = service.megaStone(set.species, option.megaForme) ?? set.item;
  }
  set.mega ??= !!service.megaForme(set);
  return set;
};

const anyOption = (key: string): CalcOption => {
  const species = key.slice(ANY_PREFIX.length);
  return { key, name: species, set: { species, spread: 'auto' } };
};

const initialField = (
  scenario: CalcScenario | undefined,
  doubles: boolean | undefined,
): CalcFieldState => {
  const { attackerSide, defenderSide, ...global } = scenario?.field ?? {};
  const side = scenario?.attackerSide ?? 'mine';
  return {
    ...global,
    doubles: global.doubles ?? doubles ?? true,
    sides: {
      [side]: attackerSide ?? {},
      [otherSide(side)]: defenderSide ?? {},
    } as CalcFieldState['sides'],
  };
};

/**
 * Both sides' Pokémon, their builds and state, the field, and the damage
 * each does to the other
 */
const DamageCalculator = ({
  statSystem,
  options,
  labels,
  doubles,
  scenario,
  onAddToNotes,
}: DamageCalculatorProps) => {
  const service = DamageServiceFactory.forStatSystem(statSystem);
  const helper = SpreadHelperFactory.forStatSystem(statSystem);
  const titles = {
    mine: labels?.mine ?? 'Your team',
    theirs: labels?.theirs ?? 'Rival',
  };
  const scenarioMove =
    scenario && (service.names.move(scenario.move) ?? scenario.move);

  const [picked, setPicked] = useState<Record<CalcSideId, string | undefined>>(
    () =>
      bySide((side) =>
        !scenario
          ? undefined
          : side === scenario.attackerSide
            ? scenario.attacker
            : scenario.defender,
      ),
  );
  const [overrides, setOverrides] = useState<
    Record<CalcSideId, Partial<CalcPokemon>>
  >(() =>
    bySide((side) =>
      !scenario
        ? {}
        : ((side === scenario.attackerSide
            ? scenario.attackerState
            : scenario.defenderState) ?? {}),
    ),
  );
  const [field, setField] = useState(() => initialField(scenario, doubles));
  const [crits, setCrits] = useState<Record<CalcSideId, Set<string>>>(() =>
    bySide(
      (side) =>
        new Set(
          scenario?.crit && side === scenario.attackerSide
            ? [scenarioMove!]
            : [],
        ),
    ),
  );
  const [helperFor, setHelperFor] = useState<{
    side: CalcSideId;
    move: string;
  }>();

  const chosen = bySide((side) => {
    const key = picked[side];
    if (key?.startsWith(ANY_PREFIX)) return anyOption(key);
    return (
      options[side].find((option) => option.key === key) ?? options[side][0]
    );
  });
  const sets = bySide((side) => {
    const option = chosen[side];
    return option && { ...prepare(option, service), ...overrides[side] };
  });
  const known = bySide(
    (side) => !!sets[side] && !!service.names.species(sets[side].species),
  );

  const fieldFor = (side: CalcSideId): CalcField => {
    const { sides, ...global } = field;
    return {
      ...global,
      attackerSide: sides[side],
      defenderSide: sides[otherSide(side)],
    };
  };

  /** The move "Calc this move" opened, while its attacker is still picked */
  const highlight = (side: CalcSideId) =>
    scenario &&
    side === scenario.attackerSide &&
    chosen[side]?.key === scenario.attacker
      ? scenarioMove
      : undefined;

  const results = bySide((side): MoveResult[] => {
    const attacker = sets[side];
    const defender = sets[otherSide(side)];
    if (!attacker || !defender || !known[side] || !known[otherSide(side)]) {
      return [];
    }
    const highlighted = highlight(side);
    const moves = attacker.moves ?? [];
    const names = moves.map((move) => service.names.move(move) ?? move);
    return [
      ...moves,
      ...(highlighted && !names.includes(highlighted) ? [highlighted] : []),
    ].flatMap((move): MoveResult[] => {
      const name = service.names.move(move);
      if (name && service.moveCategory(name) === 'Status') {
        return name === highlighted ? [{ move: name, status: true }] : [];
      }
      return [
        {
          move,
          result: service.calculate(attacker, defender, move, fieldFor(side), {
            crit: crits[side].has(name ?? move),
          }),
        },
      ];
    });
  });

  const emptyText = (side: CalcSideId) => {
    const attacker = chosen[side];
    const defender = chosen[otherSide(side)];
    if (!attacker || !defender) return 'Pick both Pokémon';
    if (!known[side] || !known[otherSide(side)]) {
      return "The calculator doesn't know one of these Pokémon";
    }
    return `${attacker.name} has no damaging moves`;
  };

  const pick = (side: CalcSideId, key: string) => {
    setPicked((current) => ({ ...current, [side]: key }));
    setOverrides((current) => ({ ...current, [side]: {} }));
  };
  const change = (side: CalcSideId, changes: Partial<CalcPokemon>) =>
    setOverrides((current) => ({
      ...current,
      [side]: { ...current[side], ...changes },
    }));
  const setCrit = (side: CalcSideId, move: string, crit: boolean) =>
    setCrits((current) => {
      const next = new Set(current[side]);
      if (crit) next.add(move);
      else next.delete(move);
      return { ...current, [side]: next };
    });
  const applySpread = (side: CalcSideId, spread: AppliedSpread) => {
    change(side, {
      spread: undefined,
      evs: spread.evs,
      nature: spread.nature,
      natureKnown: true,
    });
    setHelperFor(undefined);
  };

  const direction = (side: CalcSideId) =>
    `${chosen[side]?.name ?? titles[side]} → ${chosen[otherSide(side)]?.name ?? titles[otherSide(side)]}`;

  const helperRequest =
    helperFor && sets[helperFor.side] && sets[otherSide(helperFor.side)]
      ? {
          move: helperFor.move,
          attacker: sets[helperFor.side],
          defender: sets[otherSide(helperFor.side)],
          attackerName: chosen[helperFor.side].name,
          defenderName: chosen[otherSide(helperFor.side)].name,
          field: fieldFor(helperFor.side),
          options: { crit: crits[helperFor.side].has(helperFor.move) },
        }
      : undefined;

  return (
    <Flex vertical gap="middle">
      {!options.mine.length && !options.theirs.length && (
        <Alert
          type="info"
          showIcon
          message="No known Pokémon yet: pick any Pokémon to calculate with"
        />
      )}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {SIDES.map((side) => (
          <PokemonPanel
            key={side}
            side={side}
            title={titles[side]}
            options={options[side]}
            option={chosen[side]}
            set={sets[side]}
            overrides={overrides[side]}
            service={service}
            onPick={(key) => pick(side, key)}
            onChange={(changes) => change(side, changes)}
            onReset={() =>
              setOverrides((current) => ({ ...current, [side]: {} }))
            }
          />
        ))}
      </div>
      <FieldPanel field={field} onChange={setField} />
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {SIDES.map((side) => (
          <ResultList
            key={side}
            title={direction(side)}
            results={results[side]}
            empty={emptyText(side)}
            highlight={highlight(side)}
            crits={crits[side]}
            onCrit={(move, crit) => setCrit(side, move, crit)}
            onHelper={(move) => setHelperFor({ side, move })}
            onAddToNotes={onAddToNotes}
          />
        ))}
      </div>
      <CombinedDamage
        service={service}
        sides={bySide((side) => ({
          title: titles[side],
          options: options[side].map((option) =>
            option.key === chosen[side]?.key
              ? { ...option, set: sets[side] }
              : { ...option, set: prepare(option, service) },
          ),
          picked: chosen[side]?.key,
          set: known[side] ? sets[side] : undefined,
        }))}
        fieldFor={fieldFor}
        crits={crits}
        onAddToNotes={onAddToNotes}
      />
      {helperRequest && (
        <SpreadHelperDrawer
          helper={helper}
          request={helperRequest}
          onApply={(role, spread) =>
            applySpread(
              role === 'attacker'
                ? helperFor!.side
                : otherSide(helperFor!.side),
              spread,
            )
          }
          onClose={() => setHelperFor(undefined)}
        />
      )}
    </Flex>
  );
};

export default DamageCalculator;
