import { UndoOutlined } from '@ant-design/icons';
import {
  Alert,
  Button,
  Card,
  Collapse,
  Flex,
  InputNumber,
  Select,
  Switch,
  Tag,
} from 'antd';
import Text from 'antd/es/typography/Text';
import { ReactNode, useMemo } from 'react';

import type {
  CalcPokemon,
  DamageService,
  StatusName,
} from '@/src/services/pokemon/damage';
import { DAMAGE_PRESETS } from '@/src/services/pokemon/damage';
import { NATURE_NAMES, type StatID } from '@/src/services/pokemon/speed';
import { toPokeApiName } from '@/src/utils/pokeapi-names';
import { natureLabel, STAT_NAMES } from '@/src/utils/stat-labels';
import { toId } from '@/src/utils/string';

import PokemonSprite from '../PokemonSprite';
import { scarletVioletNote } from './DamageResults';
import {
  BuildPart,
  CalcOption,
  CalcSideId,
  CalcSource,
  SOURCE_LABELS,
} from './types';

type Stat = StatID | 'hp';
const STATS: Stat[] = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
const STAGES: StatID[] = ['atk', 'def', 'spa', 'spd', 'spe'];

const CUSTOM = 'custom';
export const ANY_PREFIX = 'any:';

const STATUSES: { value: StatusName; label: string }[] = [
  { value: '', label: 'Healthy' },
  { value: 'brn', label: 'Burned' },
  { value: 'par', label: 'Paralyzed' },
  { value: 'psn', label: 'Poisoned' },
  { value: 'tox', label: 'Badly poisoned' },
  { value: 'slp', label: 'Asleep' },
  { value: 'frz', label: 'Frozen' },
];

const NATURE_OPTIONS = NATURE_NAMES.map((name) => ({
  value: name,
  label: natureLabel(name),
}));

/** "Your", "Their": how its fields are labelled */
export const OWNER: Record<CalcSideId, string> = {
  mine: 'Your',
  theirs: 'Their',
};

const SourceTag = ({ source }: { source?: CalcSource }) =>
  source ? (
    <Tag bordered={false} className="ms-1 me-0">
      {SOURCE_LABELS[source]}
    </Tag>
  ) : null;

const Field = ({
  label,
  source,
  children,
  className = 'min-w-[9rem] flex-1',
}: {
  label: string;
  source?: CalcSource;
  children: ReactNode;
  className?: string;
}) => (
  <Flex vertical className={className}>
    <span>
      <Text type="secondary">{label}</Text>
      <SourceTag source={source} />
    </span>
    {children}
  </Flex>
);

/** Its spread to edit: the preset's, or none for the worst case */
export const customSpread = (set: CalcPokemon, service: DamageService) => {
  if (!set.spread) return { evs: set.evs ?? {}, nature: set.nature };
  const preset = set.spread === 'auto' ? 'none' : set.spread;
  const spread = service.presetSpread(preset, set);
  return {
    evs: spread.evs,
    nature: preset === 'none' && set.nature ? set.nature : spread.nature,
  };
};

// The automatic spread is the strongest: the worst case in a rival, the best
// in one of yours
const presetLabel = (spread: CalcPokemon['spread'], side: CalcSideId) =>
  spread === 'auto' && side === 'mine'
    ? 'Best case'
    : DAMAGE_PRESETS.find(({ value }) => value === spread)?.label;

const signed = (value: number) => (value > 0 ? `+${value}` : `${value}`);

/** "Max physical attack · Adamant · Choice Band · +1 Atk · Burned" */
export const buildSummary = (
  set: CalcPokemon,
  service: DamageService,
  side: CalcSideId,
) => {
  const { evs, nature } = customSpread(set, service);
  const spread = set.spread
    ? presetLabel(set.spread, side)
    : STATS.filter((stat) => evs[stat])
        .map((stat) => `${evs[stat]} ${STAT_NAMES[stat]}`)
        .join(' / ') || 'No investment';
  const mega = set.mega ? service.megaForme(set) : undefined;
  const status = STATUSES.find(({ value }) => value && value === set.status);
  return [
    spread,
    (set.spread !== 'auto' || set.natureKnown) && service.names.nature(nature),
    mega ?? service.names.item(set.item),
    !mega && service.names.ability(set.ability),
    service.hasTera &&
      set.terastallized &&
      set.teraType &&
      `Tera ${set.teraType}`,
    ...STAGES.filter((stat) => set.boosts?.[stat]).map(
      (stat) => `${signed(set.boosts![stat]!)} ${STAT_NAMES[stat]}`,
    ),
    status?.label,
    set.hpPercent !== undefined &&
      set.hpPercent < 100 &&
      `${set.hpPercent}% HP`,
  ]
    .filter(Boolean)
    .join(' · ');
};

export interface PokemonPanelProps {
  side: CalcSideId;
  /** "Your team", "Rival" */
  title: string;
  options: CalcOption[];
  option?: CalcOption;
  set?: CalcPokemon;
  /** What the user changed of the option's set */
  overrides: Partial<CalcPokemon>;
  service: DamageService;
  onPick: (key: string) => void;
  onChange: (changes: Partial<CalcPokemon>) => void;
  onReset: () => void;
}

const PokemonPanel = ({
  side,
  title,
  options,
  option,
  set,
  overrides,
  service,
  onPick,
  onChange,
  onReset,
}: PokemonPanelProps) => {
  const owner = OWNER[side];
  const { catalog } = service;
  const { perStat, total } = service.limits;
  const unit = service.statSystem === 'evs' ? 'EVs' : 'SP';
  const edited = Object.keys(overrides).length > 0;
  // A part the user changed no longer comes from where the option's did
  const overridden: Record<BuildPart, (keyof CalcPokemon)[]> = {
    spread: ['spread', 'evs'],
    nature: ['nature', 'spread'],
    item: ['item'],
    ability: ['ability'],
    teraType: ['teraType'],
  };
  const sources = Object.fromEntries(
    Object.entries(option?.sources ?? {}).filter(
      ([part]) =>
        !overridden[part as BuildPart].some((field) => field in overrides),
    ),
  ) as Partial<Record<BuildPart, CalcSource>>;
  const moveSources = 'moves' in overrides ? [] : (option?.moveSources ?? []);

  const pickerOptions = useMemo(
    () => [
      {
        label: title,
        title,
        options: options.map(({ key, name }) => ({ value: key, label: name })),
      },
      {
        label: 'Any Pokémon',
        title: 'Any Pokémon',
        options: catalog.species.map((species) => ({
          value: `${ANY_PREFIX}${species}`,
          label: species,
        })),
      },
    ],
    [catalog.species, options, title],
  );
  const moveOptions = useMemo(
    () => catalog.moves.map((move) => ({ value: move, label: move })),
    [catalog.moves],
  );
  const itemOptions = useMemo(
    () => catalog.items.map((item) => ({ value: item, label: item })),
    [catalog.items],
  );
  const abilityOptions = useMemo(() => {
    const own = service.names.ability(set?.ability);
    return [
      ...(own ? [own] : []),
      ...catalog.abilities.filter((ability) => ability !== own),
    ].map((ability) => ({ value: ability, label: ability }));
  }, [catalog.abilities, service, set?.ability]);
  const typeOptions = useMemo(
    () => catalog.types.map((type) => ({ value: type, label: type })),
    [catalog.types],
  );

  const header = (
    <Flex gap="small" align="center" className="min-w-0">
      <div className="shrink-0">
        <PokemonSprite
          pokemon={
            set &&
            toPokeApiName(
              (set.mega && service.megaForme(set)) ||
                service.names.species(set.species) ||
                set.species,
            )
          }
          width={40}
          height={40}
        />
      </div>
      <Select
        showSearch
        className="min-w-0 flex-1"
        optionFilterProp="label"
        aria-label={`${owner} Pokémon`}
        placeholder="Pick a Pokémon"
        value={option?.key}
        onChange={onPick}
        options={pickerOptions}
      />
    </Flex>
  );
  const reset = (
    <Button
      size="small"
      icon={<UndoOutlined />}
      disabled={!edited}
      aria-label={`Reset ${owner.toLowerCase()} Pokémon`}
      onClick={onReset}
    />
  );

  if (!set) {
    return (
      <Card size="small" title={header}>
        <Text type="secondary">{`Pick ${owner.toLowerCase()} Pokémon`}</Text>
      </Card>
    );
  }
  const known = service.names.species(set.species);
  if (!known) {
    return (
      <Card size="small" title={header}>
        <Alert
          type="warning"
          showIcon
          message={`The calculator doesn't know ${option?.name ?? set.species} in this format`}
        />
      </Card>
    );
  }

  const spread = customSpread(set, service);
  const preset = set.spread && set.spread !== 'auto' ? spread : undefined;
  const shown = set.spread ? preset : spread;
  const invested = STATS.reduce(
    (sum, stat) => sum + (shown?.evs[stat] ?? 0),
    0,
  );
  const changeStat = (stat: Stat, value: number | null) => {
    if (value === null) return;
    onChange({
      spread: undefined,
      evs: { ...spread.evs, [stat]: value },
      nature: spread.nature,
    });
  };
  const mega = service.megaForme(set);
  const moves = [0, 1, 2, 3].map((slot) => set.moves?.[slot]);
  const lacking = service.fromScarletViolet([set]);

  const editor = (
    <Flex vertical gap="small">
      <Flex gap="small" wrap>
        <Field label="Spread" source={sources.spread}>
          <Select
            aria-label={`${owner} spread`}
            value={set.spread ?? CUSTOM}
            onChange={(value: string) =>
              onChange(
                value === CUSTOM
                  ? { spread: undefined, ...spread }
                  : { spread: value as CalcPokemon['spread'] },
              )
            }
            options={[
              ...DAMAGE_PRESETS.map(({ value }) => ({
                value,
                label: presetLabel(value, side),
              })),
              { value: CUSTOM, label: 'Custom' },
            ]}
          />
        </Field>
        <Field label="Nature" source={sources.nature}>
          <Select
            showSearch
            optionFilterProp="label"
            aria-label={`${owner} nature`}
            disabled={set.spread === 'auto' && !set.natureKnown}
            placeholder="From the spread"
            value={
              shown?.nature ??
              (set.natureKnown ? service.names.nature(set.nature) : undefined)
            }
            onChange={(nature: string) =>
              onChange(
                set.spread
                  ? { nature, natureKnown: true }
                  : { nature, spread: undefined },
              )
            }
            options={NATURE_OPTIONS}
          />
        </Field>
      </Flex>
      {set.spread === 'auto' && (
        <Text type="secondary">
          {"Most attack when it attacks, most bulk when it's hit"}
        </Text>
      )}
      <table className="w-full border-collapse text-center">
        <thead>
          <tr>
            <th scope="col" className="text-left font-normal">
              <Text type="secondary">Stat</Text>
            </th>
            <th scope="col" className="font-normal">
              <Text type="secondary">{unit}</Text>
            </th>
            {service.statSystem === 'evs' && (
              <th scope="col" className="font-normal">
                <Text type="secondary">IVs</Text>
              </th>
            )}
            <th scope="col" className="font-normal">
              <Text type="secondary">Stage</Text>
            </th>
          </tr>
        </thead>
        <tbody>
          {STATS.map((stat) => (
            <tr key={stat}>
              <th scope="row" className="pr-1 text-left font-normal">
                {STAT_NAMES[stat]}
              </th>
              <td className="p-0.5">
                <InputNumber
                  size="small"
                  className="w-full max-w-[4.5rem]"
                  min={0}
                  max={perStat}
                  precision={0}
                  aria-label={`${owner} ${STAT_NAMES[stat]} ${unit}`}
                  placeholder={set.spread === 'auto' ? 'auto' : undefined}
                  value={shown?.evs[stat] ?? null}
                  onChange={(value) => changeStat(stat, value)}
                />
              </td>
              {service.statSystem === 'evs' && (
                <td className="p-0.5">
                  <InputNumber
                    size="small"
                    className="w-full max-w-[4rem]"
                    min={0}
                    max={31}
                    precision={0}
                    aria-label={`${owner} ${STAT_NAMES[stat]} IVs`}
                    value={set.ivs?.[stat] ?? 31}
                    onChange={(value) =>
                      value !== null &&
                      onChange({ ivs: { ...set.ivs, [stat]: value } })
                    }
                  />
                </td>
              )}
              <td className="p-0.5">
                {stat !== 'hp' && (
                  <InputNumber
                    size="small"
                    className="w-full max-w-[4rem]"
                    min={-6}
                    max={6}
                    precision={0}
                    aria-label={`${owner} ${STAT_NAMES[stat]} stage`}
                    value={set.boosts?.[stat] ?? 0}
                    onChange={(value) =>
                      value !== null &&
                      onChange({ boosts: { ...set.boosts, [stat]: value } })
                    }
                  />
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {shown && (
        <Text type={invested > total ? 'warning' : 'secondary'}>
          {`${invested} of ${total} ${unit}${invested > total ? `, ${invested - total} over` : ''}`}
        </Text>
      )}
      <Flex gap="small" wrap>
        <Field label="Item" source={sources.item}>
          <Select
            showSearch
            allowClear
            optionFilterProp="label"
            aria-label={`${owner} item`}
            placeholder="No item"
            value={service.names.item(set.item)}
            onChange={(item?: string) => onChange({ item, mega: undefined })}
            options={itemOptions}
          />
        </Field>
        <Field label="Ability" source={sources.ability}>
          <Select
            showSearch
            allowClear
            optionFilterProp="label"
            aria-label={`${owner} ability`}
            placeholder="Its first ability"
            value={service.names.ability(set.ability)}
            onChange={(ability?: string) => onChange({ ability })}
            options={abilityOptions}
          />
        </Field>
      </Flex>
      <Flex gap="middle" wrap align="center">
        {mega && (
          <Flex gap="small" align="center">
            <Switch
              size="small"
              aria-label={`${owner} Mega Evolution`}
              checked={!!set.mega}
              onChange={(checked) => onChange({ mega: checked })}
            />
            <Text>{mega}</Text>
          </Flex>
        )}
        {service.hasTera && (
          <Flex gap="small" align="center" wrap>
            <Select
              allowClear
              size="small"
              className="w-[7.5rem]"
              aria-label={`${owner} Tera type`}
              placeholder="Tera type"
              value={
                catalog.types.find(
                  (type) => toId(type) === toId(set.teraType),
                ) ?? undefined
              }
              onChange={(teraType?: string) =>
                onChange({
                  teraType,
                  ...(!teraType && { terastallized: false }),
                })
              }
              options={typeOptions}
            />
            <SourceTag source={sources.teraType} />
            <Switch
              size="small"
              aria-label={`${owner} Terastallized`}
              disabled={!set.teraType}
              checked={!!set.terastallized}
              onChange={(terastallized) => onChange({ terastallized })}
            />
            <Text>Terastallized</Text>
          </Flex>
        )}
      </Flex>
      <Flex gap="small" wrap>
        <Field label="Status">
          <Select
            aria-label={`${owner} status`}
            value={set.status ?? ''}
            onChange={(status: StatusName) => onChange({ status })}
            options={STATUSES}
          />
        </Field>
        <Field label="HP" className="w-[6rem]">
          <InputNumber
            min={0}
            max={100}
            precision={0}
            suffix="%"
            aria-label={`${owner} HP percent`}
            value={set.hpPercent ?? 100}
            onChange={(hpPercent) =>
              hpPercent !== null && onChange({ hpPercent })
            }
          />
        </Field>
      </Flex>
      <Flex vertical gap={4}>
        <Text type="secondary">Moves</Text>
        <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
          {moves.map((move, slot) => (
            <Flex key={slot} gap={4} align="center">
              <Select
                showSearch
                allowClear
                className="min-w-0 flex-1"
                optionFilterProp="label"
                aria-label={`${owner} move ${slot + 1}`}
                placeholder="No move"
                value={service.names.move(move) ?? move}
                onChange={(next?: string) => {
                  const changed = [...moves];
                  changed[slot] = next;
                  onChange({
                    moves: changed.filter((each): each is string => !!each),
                  });
                }}
                options={moveOptions}
              />
              {move && <SourceTag source={moveSources[slot]} />}
            </Flex>
          ))}
        </div>
      </Flex>
    </Flex>
  );

  return (
    <Card size="small" title={header} extra={reset}>
      <Flex vertical gap="small">
        {option?.note && <Text type="secondary">{option.note}</Text>}
        {lacking.length > 0 && (
          <Alert type="info" showIcon message={scarletVioletNote(lacking)} />
        )}
        <Collapse
          ghost
          size="small"
          className="-mx-2"
          items={[
            {
              key: 'build',
              label: (
                <span>
                  <Text strong>Build</Text>
                  <Text type="secondary">{` · ${buildSummary(set, service, side)}`}</Text>
                </span>
              ),
              children: editor,
            },
          ]}
        />
      </Flex>
    </Card>
  );
};

export default PokemonPanel;
