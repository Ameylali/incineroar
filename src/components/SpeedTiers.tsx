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
  theme,
} from 'antd';
import Item from 'antd/es/list/Item';
import Text from 'antd/es/typography/Text';
import { Pokemon } from 'pokenode-ts';
import { useMemo, useState } from 'react';

import { useAllPokemonQuery } from '../hooks/pokemon-queries';
import { useFormatUsageQuery } from '../hooks/tournament-queries';
import { usePokemonQueries } from '../hooks/usePokemonQuery';
import { PokemonSet } from '../services/pokemon';
import { MIN_BUILD_SHARE } from '../services/pokemon/metagame';
import SpeedService, {
  hasSpeedItem,
  needsItemToLose,
  SPEED_GROUPS,
  SpeedPokemon,
  SpeedTier,
  SpreadPreset,
  StatID,
  Stats,
} from '../services/pokemon/speed';
import { SpeedBuild, StatSystem } from '../types/api';
import {
  battleForm,
  isMegaStone,
  megaFormNames,
  toPokeApiName,
} from '../utils/pokeapi-names';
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

const PRESETS: Record<
  SpreadPreset,
  { label: string; spread: Record<StatSystem, string> }
> = {
  fastest: {
    label: 'Fastest',
    spread: { evs: '252 EVs, +Spe nature', sp: '32 SP, +Spe nature' },
  },
  max: {
    label: 'Max',
    spread: { evs: '252 EVs, neutral nature', sp: '32 SP, neutral nature' },
  },
  neutral: {
    label: 'Neutral',
    spread: { evs: 'no EVs, neutral nature', sp: 'no SP, neutral nature' },
  },
  slowest: {
    label: 'Slowest',
    spread: { evs: 'no EVs, 0 IVs, -Spe nature', sp: 'no SP, -Spe nature' },
  },
};

interface Comparison {
  key: string;
  species: string;
  preset: SpreadPreset;
}

interface Label {
  text: string;
  color?: string;
  /** Not true of its Mega, like its ability and Mega Stone */
  beforeMega?: boolean;
}

type Side = 'team' | 'others';

const SIDES: { side: Side; label: string }[] = [
  { side: 'team', label: 'Your team' },
  { side: 'others', label: 'Others' },
];

interface Entry {
  key: string;
  side: Side;
  /** Shared by the forms and builds of one Pokémon */
  formOf?: string;
  /** As the team or the Pokédex names it */
  name: string;
  /** The form it battles in, to look up on PokéAPI */
  form: string;
  set: Partial<PokemonSet>;
  labels: Label[];
  /** It's the Mega of the Pokémon it's a form of */
  mega?: boolean;
}

const entryOf = (
  side: Side,
  key: string,
  name: string,
  set: Partial<PokemonSet>,
  labels: Label[] = [],
): Entry => {
  const form = battleForm(toPokeApiName(name), set.item);
  return {
    key,
    side,
    name,
    form: form?.name ?? name,
    set,
    labels: form ? [...labels, { text: form.label }] : labels,
  };
};

type Row = SpeedPokemon & Pick<Entry, 'side' | 'form' | 'labels'>;

const percent = (share: number) =>
  share < 0.005 ? '<1%' : `${Math.round(share * 100)}%`;

const count = (amount: number, noun: string) =>
  `${amount.toLocaleString('en-US')} ${noun}${amount === 1 ? '' : 's'}`;

// A Speed item shows as held, and a form's item as the form
const buildLabels = ({ item, ability }: SpeedBuild): Label[] => [
  ...(ability ? [{ text: ability, beforeMega: true }] : []),
  ...(item && isMegaStone(item) ? [{ text: item, beforeMega: true }] : []),
  // Unlike its builds with an item, it never gets Unburden's boost
  ...(!item && needsItemToLose({ ability }) ? [{ text: 'No item' }] : []),
];

const DEFAULT_GROUPS: Record<Side, string[]> = {
  team: ['x2'],
  others: ['x2'],
};

interface TierRowProps {
  tier: SpeedTier<Row>;
  /** Set the team apart from the others */
  highlight: boolean;
}

const TierRow = ({ tier, highlight }: TierRowProps) => {
  const { token } = theme.useToken();
  const { side, name, form, set, labels } = tier.pokemon;
  const ours = highlight && side === 'team';
  const keepsItem =
    hasSpeedItem(set) && !tier.modifiers.some((each) => each.withoutItem);
  return (
    <Item
      style={{
        paddingInline: token.paddingSM,
        ...(ours && {
          background: `${token.colorPrimary}26`,
          boxShadow: `inset 3px 0 0 ${token.colorPrimary}`,
        }),
      }}
    >
      <Flex gap="middle" align="center" className="w-full">
        <Text strong className="w-[3rem] shrink-0 text-right text-lg">
          {tier.speed}
        </Text>
        <div className="shrink-0">
          <PokemonSprite pokemon={form} width={40} height={40} />
        </div>
        <Flex vertical className="min-w-0">
          <Flex gap={4} wrap align="center">
            <Text strong={ours}>{name}</Text>
            {ours && <Tag color={token.colorPrimary}>Your team</Tag>}
            {labels.map(({ text, color }) => (
              <Tag key={text} color={color}>
                {text}
              </Tag>
            ))}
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
  /** The team's format, whose tournaments give the top 50 */
  format: string;
}

const SpeedTiers = ({ team, statSystem, format }: SpeedTiersProps) => {
  const service = useMemo(() => new SpeedService(statSystem), [statSystem]);
  // The groups that apply to the team, and to the others
  const [groupIds, setGroupIds] = useState(DEFAULT_GROUPS);
  const [trickRoom, setTrickRoom] = useState(false);
  const [comparisons, setComparisons] = useState<Comparison[]>([]);
  // The spreads to compare the top 50 with
  const [tops, setTops] = useState<SpreadPreset[]>([]);
  const [species, setSpecies] = useState<string>();
  const [preset, setPreset] = useState<SpreadPreset>('fastest');
  const { data: allPokemon, isLoading: loadingPokedex } = useAllPokemonQuery();
  const usage = useFormatUsageQuery(format, tops.length > 0);
  const pokedex = useMemo(() => new Set(allPokemon), [allPokemon]);
  const speciesOptions = useMemo(
    () => allPokemon?.map((name) => ({ value: name, label: name })),
    [allPokemon],
  );

  const baseEntries = [
    ...team.flatMap((set, index) =>
      set.species ? [entryOf('team', `team-${index}`, set.species, set)] : [],
    ),
    ...comparisons.map(({ key, species, preset }) =>
      entryOf('others', key, species, service.preset(preset), [
        { text: PRESETS[preset].label },
      ]),
    ),
    ...tops.flatMap((topPreset) =>
      (usage.data?.pokemon ?? []).flatMap((pokemon) =>
        pokemon.builds.map(({ share, ...build }, index) => ({
          ...entryOf(
            'others',
            `top-${topPreset}-${pokemon.species}-${index}`,
            pokemon.species,
            { ...service.preset(topPreset), ...build },
            [
              { text: PRESETS[topPreset].label },
              ...buildLabels(build),
              { text: `${percent(pokemon.usage * share)} of teams` },
            ],
          ),
          formOf: `top-${topPreset}-${pokemon.species}`,
        })),
      ),
    ),
  ];
  const baseQueries = usePokemonQueries(baseEntries.map(({ form }) => form));
  // A Mega Stone holder's Mega is known once its own PokéAPI form is
  const megaEntries = baseEntries.flatMap((entry, index): Entry[] => {
    const { data } = baseQueries[index];
    const mega =
      data &&
      megaFormNames(entry.set.item, data.name, data.species.name).find((name) =>
        pokedex.has(name),
      );
    return mega
      ? [
          {
            ...entry,
            key: `${entry.key}-mega`,
            formOf: entry.formOf ?? entry.key,
            form: mega,
            labels: [
              { text: 'Mega', color: 'purple' },
              ...entry.labels.filter((label) => !label.beforeMega),
            ],
            mega: true,
          },
        ]
      : [];
  });
  const megaQueries = usePokemonQueries(megaEntries.map(({ form }) => form));
  const entries = [...baseEntries, ...megaEntries];
  const queries = [...baseQueries, ...megaQueries];

  const found = entries.flatMap((entry, index): Row[] => {
    const { data } = queries[index];
    if (!data) return [];
    const { key, side, formOf, mega, name, form, set, labels } = entry;
    return [
      {
        key,
        side,
        formOf,
        name,
        form,
        labels,
        baseStats: baseStatsOf(data),
        types: data.types.map(({ type }) => type.name),
        // A Mega has its own ability
        set: mega ? { ...set, ability: data.abilities[0]?.ability.name } : set,
      },
    ];
  });
  const highlight = found.some(({ side }) => side === 'others');
  const failed = entries.filter((_, index) => queries[index].isError);
  // The top 50 whose builds are all too rare to list
  const unlisted = (usage.data?.pokemon ?? [])
    .filter(({ builds }) => builds.length === 0)
    .map(({ species }) => species);
  const loading = queries.filter((query) => query.isLoading).length;
  const groupsOf = (side: Side) =>
    SPEED_GROUPS.filter(({ id }) => groupIds[side].includes(id));
  const groups = { team: groupsOf('team'), others: groupsOf('others') };
  const ladder = service.ladder(found, {
    groups: ({ side }) => groups[side],
    trickRoom,
  });

  const toggleGroup = (side: Side, id: string, checked: boolean) =>
    setGroupIds({
      ...groupIds,
      [side]: checked
        ? [...groupIds[side], id]
        : groupIds[side].filter((each) => each !== id),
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
      <table className="w-full border-collapse md:w-auto md:self-start">
        <thead>
          <tr>
            <th scope="col" className="pb-1 text-left">
              <Text strong>Speed modifiers</Text>
            </th>
            {SIDES.map(({ side, label }) => (
              <th key={side} scope="col" className="w-[5rem] pb-1">
                <Text strong>{label}</Text>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {SPEED_GROUPS.map((group) => (
            <tr key={group.id}>
              <th scope="row" className="py-1 pr-2 text-left font-normal">
                <Text strong>{group.label}</Text>{' '}
                <Text type="secondary">
                  {group.modifiers.map((each, index) => (
                    <span key={each.id} title={each.detail}>
                      {index ? ', ' : ''}
                      {each.name}
                    </span>
                  ))}
                </Text>
              </th>
              {SIDES.map(({ side, label }) => (
                <td key={side} className="py-1 text-center">
                  <Checkbox
                    aria-label={`${group.label} for ${label.toLowerCase()}`}
                    checked={groupIds[side].includes(group.id)}
                    onChange={({ target }) =>
                      toggleGroup(side, group.id, target.checked)
                    }
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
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
          loading={loadingPokedex}
          value={species}
          onChange={setSpecies}
          options={speciesOptions}
        />
        <Select
          className="min-w-[12rem] flex-1"
          aria-label="Their Speed spread"
          value={preset}
          onChange={setPreset}
          options={Object.entries(PRESETS).map(
            ([value, { label, spread }]) => ({
              value,
              label: `${label}: ${spread[statSystem]}`,
            }),
          )}
        />
        <Button
          icon={<PlusOutlined />}
          disabled={!species}
          onClick={species ? () => compare(species) : undefined}
        >
          Compare
        </Button>
        <Button
          icon={<PlusOutlined />}
          loading={usage.isFetching}
          disabled={tops.includes(preset)}
          onClick={() => setTops([...tops, preset])}
        >
          {`Top 50 of ${format}`}
        </Button>
      </Flex>
      {(comparisons.length > 0 || tops.length > 0) && (
        <Flex gap="small" wrap>
          {comparisons.map((comparison) => (
            <Button
              key={comparison.key}
              size="small"
              icon={<CloseOutlined />}
              iconPosition="end"
              aria-label={`Stop comparing with ${comparison.species} (${PRESETS[comparison.preset].label})`}
              onClick={() =>
                setComparisons(
                  comparisons.filter(({ key }) => key !== comparison.key),
                )
              }
            >
              {`${comparison.species} · ${PRESETS[comparison.preset].label}`}
            </Button>
          ))}
          {tops.map((topPreset) => (
            <Button
              key={topPreset}
              size="small"
              icon={<CloseOutlined />}
              iconPosition="end"
              aria-label={`Stop comparing with the top 50 of ${format} (${PRESETS[topPreset].label})`}
              onClick={() => setTops(tops.filter((each) => each !== topPreset))}
            >
              {`Top 50 of ${format} · ${PRESETS[topPreset].label}`}
            </Button>
          ))}
        </Flex>
      )}
      {tops.length > 0 && usage.isError && (
        <Alert
          type="warning"
          showIcon
          message={`Couldn't load the top 50 of ${format}`}
          action={
            <Button size="small" onClick={() => void usage.refetch()}>
              Retry
            </Button>
          }
        />
      )}
      {tops.length > 0 &&
        usage.data &&
        (usage.data.pokemon.length > 0 ? (
          <Text type="secondary">
            {`The ${usage.data.pokemon.length} most used Pokémon on ${count(usage.data.teams, 'team')} from ${count(usage.data.tournaments, 'tournament')}`}
          </Text>
        ) : (
          <Alert
            type="info"
            showIcon
            message={`No tournament teams in ${format} yet`}
          />
        ))}
      {tops.length > 0 && unlisted.length > 0 && (
        <Text type="secondary">
          {`Not listed, as no build is on ${percent(MIN_BUILD_SHARE)} of ${unlisted.length === 1 ? 'its' : 'their'} sets: ${unlisted.join(', ')}`}
        </Text>
      )}
      {failed.length > 0 && (
        <Alert
          type="warning"
          showIcon
          message={`Couldn't load the base stats of ${failed.map(({ form }) => form).join(', ')}`}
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
          renderItem={(tier) => <TierRow tier={tier} highlight={highlight} />}
        />
      )}
    </Flex>
  );
};

export default SpeedTiers;
