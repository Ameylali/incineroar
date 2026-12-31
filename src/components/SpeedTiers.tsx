import { CloseOutlined, PlusOutlined } from '@ant-design/icons';
import {
  Alert,
  Button,
  Checkbox,
  Flex,
  List,
  Select,
  Skeleton,
  Switch,
  Tag,
} from 'antd';
import Item from 'antd/es/list/Item';
import Text from 'antd/es/typography/Text';
import { Pokemon } from 'pokenode-ts';
import { useMemo, useState } from 'react';

import { useAllPokemonQuery } from '../hooks/pokemon-queries';
import { usePokemonQueries } from '../hooks/usePokemonQuery';
import { PokemonSet } from '../services/pokemon';
import SpeedService, {
  hasSpeedItem,
  SPEED_GROUPS,
  SpeedPokemon,
  SpeedTier,
  SpreadPreset,
  StatID,
  Stats,
} from '../services/pokemon/speed';
import { StatSystem } from '../types/api';
import PokemonSprite from './PokemonSprite';
import TableEmpty from './TableEmpty';

const POKEAPI_STATS: Record<StatID, string> = {
  atk: 'attack',
  def: 'defense',
  spa: 'special-attack',
  spd: 'special-defense',
  spe: 'speed',
};

const baseStatsOf = ({ stats }: Pokemon) =>
  Object.fromEntries(
    Object.entries(POKEAPI_STATS).map(([id, name]) => [
      id,
      stats.find(({ stat }) => stat.name === name)?.base_stat ?? 0,
    ]),
  ) as Stats;

const PRESETS: {
  value: SpreadPreset;
  label: string;
  spread: Record<StatSystem, string>;
}[] = [
  {
    value: 'fastest',
    label: 'Fastest',
    spread: { evs: '252 EVs, +Spe nature', sp: '32 SP, +Spe nature' },
  },
  {
    value: 'max',
    label: 'Max',
    spread: { evs: '252 EVs, neutral nature', sp: '32 SP, neutral nature' },
  },
  {
    value: 'neutral',
    label: 'Neutral',
    spread: { evs: 'no EVs, neutral nature', sp: 'no SP, neutral nature' },
  },
  {
    value: 'slowest',
    label: 'Slowest',
    spread: { evs: 'no EVs, 0 IVs, -Spe nature', sp: 'no SP, -Spe nature' },
  },
];

const presetLabel = (preset: SpreadPreset) =>
  PRESETS.find(({ value }) => value === preset)?.label;

interface Comparison {
  key: string;
  species: string;
  preset: SpreadPreset;
}

interface Entry {
  key: string;
  species: string;
  set: Partial<PokemonSet>;
}

const DEFAULT_GROUPS = ['x2'];

const TierRow = ({
  tier,
  preset,
}: {
  tier: SpeedTier;
  preset?: SpreadPreset;
}) => {
  const { name, set } = tier.pokemon;
  const keepsItem =
    hasSpeedItem(set) && !tier.modifiers.some((each) => each.withoutItem);
  return (
    <Item>
      <Flex gap="middle" align="center" className="w-full">
        <Text strong className="w-[3rem] shrink-0 text-right text-lg">
          {tier.speed}
        </Text>
        <div className="shrink-0">
          <PokemonSprite pokemon={name} width={40} height={40} />
        </div>
        <Flex vertical className="min-w-0">
          <Flex gap={4} wrap align="center">
            <Text>{name}</Text>
            {preset && <Tag>{presetLabel(preset)}</Tag>}
            {keepsItem && <Tag>{set.item}</Tag>}
            {tier.tie && <Tag color="gold">Tie</Tag>}
          </Flex>
          {tier.group && (
            <Text type="secondary">
              {`${tier.group.label}: ${tier.modifiers.map((each) => each.name).join(', ')}`}
            </Text>
          )}
        </Flex>
      </Flex>
    </Item>
  );
};

interface SpeedTiersProps {
  team: Partial<PokemonSet>[];
  statSystem: StatSystem;
}

const SpeedTiers = ({ team, statSystem }: SpeedTiersProps) => {
  const service = useMemo(() => new SpeedService(statSystem), [statSystem]);
  const [groupIds, setGroupIds] = useState(DEFAULT_GROUPS);
  const [trickRoom, setTrickRoom] = useState(false);
  const [comparisons, setComparisons] = useState<Comparison[]>([]);
  const [species, setSpecies] = useState<string>();
  const [preset, setPreset] = useState<SpreadPreset>('fastest');
  const { data: allPokemon } = useAllPokemonQuery();
  const speciesOptions = useMemo(
    () => allPokemon?.map((name) => ({ value: name, label: name })),
    [allPokemon],
  );

  const entries: Entry[] = [
    ...team.flatMap((set, index) =>
      set.species ? [{ key: `team-${index}`, species: set.species, set }] : [],
    ),
    ...comparisons.map(({ key, species, preset }) => ({
      key,
      species,
      set: service.preset(preset),
    })),
  ];
  const presets = new Map(comparisons.map(({ key, preset }) => [key, preset]));
  const queries = usePokemonQueries(entries.map((entry) => entry.species));
  const found = entries.flatMap((entry, index): SpeedPokemon[] => {
    const { data } = queries[index];
    return data
      ? [
          {
            key: entry.key,
            name: entry.species,
            baseStats: baseStatsOf(data),
            types: data.types.map(({ type }) => type.name),
            set: entry.set,
          },
        ]
      : [];
  });
  const failed = entries.filter((_, index) => queries[index].isError);
  const loading = queries.filter((query) => query.isLoading).length;
  const ladder = service.ladder(found, {
    groups: SPEED_GROUPS.filter(({ id }) => groupIds.includes(id)),
    trickRoom,
  });

  const compare = (name: string) => {
    const key = `compare-${name}-${preset}`;
    if (!comparisons.some((comparison) => comparison.key === key)) {
      setComparisons([...comparisons, { key, species: name, preset }]);
    }
    setSpecies(undefined);
  };

  return (
    <Flex vertical gap="middle">
      <Checkbox.Group
        value={groupIds}
        onChange={setGroupIds}
        aria-label="Speed modifiers"
      >
        <Flex vertical gap="small">
          {SPEED_GROUPS.map((group) => (
            <Checkbox key={group.id} value={group.id}>
              <Text strong>{group.label}</Text>{' '}
              <Text type="secondary">
                {group.modifiers.map((each, index) => (
                  <span key={each.id} title={each.detail}>
                    {index ? ', ' : ''}
                    {each.name}
                  </span>
                ))}
              </Text>
            </Checkbox>
          ))}
        </Flex>
      </Checkbox.Group>
      <Flex gap="small" align="center">
        <Switch
          id="trick-room"
          checked={trickRoom}
          onChange={setTrickRoom}
          size="small"
        />
        <label htmlFor="trick-room">Trick Room: slowest first</label>
      </Flex>
      <Flex gap="small" wrap>
        <Select
          showSearch
          allowClear
          className="min-w-[12rem] flex-1"
          placeholder="Compare with a Pokémon"
          aria-label="Pokémon to compare with"
          loading={!allPokemon}
          value={species}
          onChange={setSpecies}
          options={speciesOptions}
        />
        <Select
          className="min-w-[12rem] flex-1"
          aria-label="Its Speed spread"
          value={preset}
          onChange={setPreset}
          options={PRESETS.map(({ value, label, spread }) => ({
            value,
            label: `${label}: ${spread[statSystem]}`,
          }))}
        />
        <Button
          icon={<PlusOutlined />}
          disabled={!species}
          onClick={species ? () => compare(species) : undefined}
        >
          Compare
        </Button>
      </Flex>
      {comparisons.length > 0 && (
        <Flex gap="small" wrap>
          {comparisons.map((comparison) => (
            <Button
              key={comparison.key}
              size="small"
              icon={<CloseOutlined />}
              iconPosition="end"
              aria-label={`Stop comparing with ${comparison.species} (${presetLabel(comparison.preset)})`}
              onClick={() =>
                setComparisons(
                  comparisons.filter(({ key }) => key !== comparison.key),
                )
              }
            >
              {`${comparison.species} · ${presetLabel(comparison.preset)}`}
            </Button>
          ))}
        </Flex>
      )}
      {failed.length > 0 && (
        <Alert
          type="warning"
          showIcon
          message={`Couldn't load the base stats of ${failed.map((entry) => entry.species).join(', ')}`}
          action={
            <Button
              size="small"
              onClick={() =>
                queries.forEach((query) => {
                  if (query.isError) void query.refetch();
                })
              }
            >
              Retry
            </Button>
          }
        />
      )}
      {loading > 0 && found.length === 0 ? (
        <Skeleton active />
      ) : (
        <List
          dataSource={ladder}
          rowKey="key"
          footer={
            loading > 0 ? (
              <Text type="secondary">{`Loading ${loading} more Pokémon…`}</Text>
            ) : undefined
          }
          locale={{
            emptyText: <TableEmpty description="No Pokémon to compare" />,
          }}
          renderItem={(tier) => (
            <TierRow tier={tier} preset={presets.get(tier.pokemon.key)} />
          )}
        />
      )}
    </Flex>
  );
};

export default SpeedTiers;
