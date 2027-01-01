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
import { Fragment, useMemo, useState } from 'react';

import { useAllPokemonQuery } from '../hooks/pokemon-queries';
import { useSaveTeamVersionMutation } from '../hooks/team-queries';
import {
  useFormatUsageQueries,
  useTournamentFormatsQuery,
} from '../hooks/tournament-queries';
import { usePokemonQueries } from '../hooks/usePokemonQuery';
import { PokemonSet } from '../services/pokemon';
import { MIN_BUILD_SHARE } from '../services/pokemon/metagame';
import SpeedService, {
  hasSpeedItem,
  needsItemToLose,
  SPEED_GROUPS,
  SpeedChanges,
  SpeedPokemon,
  SpeedTier,
  SpreadPreset,
  StatID,
  Stats,
  withSpeedChanges,
} from '../services/pokemon/speed';
import TeamService from '../services/pokemon/team';
import { formatKey } from '../services/pokemon/tournament-format';
import { SpeedBuild, StatSystem } from '../types/api';
import {
  battleForm,
  isMegaStone,
  megaFormNames,
  toPokeApiName,
} from '../utils/pokeapi-names';
import { toId } from '../utils/string';
import PokemonSprite from './PokemonSprite';
import TableEmpty from './TableEmpty';
import TeamSpeedEditor, { SpeedReadout, TeamMember } from './TeamSpeedEditor';

const POKEAPI_STATS: Record<StatID, string> = {
  atk: 'attack',
  def: 'defense',
  spa: 'special-attack',
  spd: 'special-defense',
  spe: 'speed',
};

const teamService = new TeamService();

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

/** A format's top 50, compared with a spread */
interface Top {
  format: string;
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
  /** A team set as it was before the preview changed it, not on the ladder */
  original?: boolean;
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

type Row = SpeedPokemon & Pick<Entry, 'side' | 'form' | 'labels' | 'original'>;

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

const EDITED: Label = { text: 'Edited', color: 'blue' };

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
  teamId: string;
  /** The team's paste, that the preview's changes are saved to */
  paste: string;
  /** The paste's sets */
  team: Partial<PokemonSet>[];
  statSystem: StatSystem;
  /** The team's format, whose tournaments give the top 50 to compare with */
  format: string;
}

const SpeedTiers = ({
  teamId,
  paste,
  team,
  statSystem,
  format,
}: SpeedTiersProps) => {
  const service = useMemo(() => new SpeedService(statSystem), [statSystem]);
  // The groups that apply to the team, and to the others
  const [groupIds, setGroupIds] = useState(DEFAULT_GROUPS);
  const [trickRoom, setTrickRoom] = useState(false);
  const [comparisons, setComparisons] = useState<Comparison[]>([]);
  const [tops, setTops] = useState<Top[]>([]);
  const [species, setSpecies] = useState<string>();
  const [preset, setPreset] = useState<SpreadPreset>('fastest');
  const [otherFormat, setOtherFormat] = useState<string>();
  // The preview's changes to each team set, by its place and species
  const [changes, setChanges] = useState<Record<string, SpeedChanges>>({});
  const saveVersion = useSaveTeamVersionMutation(teamId);
  const { data: allPokemon, isLoading: loadingPokedex } = useAllPokemonQuery();
  // In the order they were added
  const topFormats = [...new Set(tops.map((top) => top.format))];
  const usages = useFormatUsageQueries(topFormats);
  const usageOf = (topFormat: string) =>
    usages[topFormats.indexOf(topFormat)] as
      | (typeof usages)[number]
      | undefined;
  const formats = useTournamentFormatsQuery();
  const otherFormats = useMemo(
    () =>
      formats.data?.formats.filter(
        (each) => formatKey(each.format) !== formatKey(format),
      ),
    [formats.data, format],
  );
  const pokedex = useMemo(() => new Set(allPokemon), [allPokemon]);
  const speciesOptions = useMemo(
    () => allPokemon?.map((name) => ({ value: name, label: name })),
    [allPokemon],
  );

  const members = team.flatMap((set, index) =>
    set.species
      ? [
          {
            index,
            key: `${index}-${toId(set.species)}`,
            species: set.species,
            set,
          },
        ]
      : [],
  );
  const baseEntries = [
    ...members.flatMap(({ index, key, species, set }): Entry[] => {
      const edited = changes[key];
      if (!edited) return [entryOf('team', `team-${index}`, species, set)];
      return [
        entryOf(
          'team',
          `team-${index}`,
          species,
          withSpeedChanges(set, edited),
          [EDITED],
        ),
        {
          ...entryOf('team', `original-${index}`, species, set),
          original: true,
        },
      ];
    }),
    ...comparisons.map(({ key, species, preset }) =>
      entryOf('others', key, species, service.preset(preset), [
        { text: PRESETS[preset].label },
      ]),
    ),
    ...tops.flatMap((top) =>
      (usageOf(top.format)?.data?.pokemon ?? []).flatMap((pokemon) =>
        pokemon.builds.map(({ share, ...build }, index) => ({
          ...entryOf(
            'others',
            `top-${top.format}-${top.preset}-${pokemon.species}-${index}`,
            pokemon.species,
            { ...service.preset(top.preset), ...build },
            [
              { text: PRESETS[top.preset].label },
              ...(top.format === format ? [] : [{ text: top.format }]),
              ...buildLabels(build),
              { text: `${percent(pokemon.usage * share)} of teams` },
            ],
          ),
          // One Pokémon in several formats never ties with itself
          formOf: `top-${top.preset}-${pokemon.species}`,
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
    const { key, side, formOf, mega, name, form, set, labels, original } =
      entry;
    return [
      {
        key,
        side,
        formOf,
        name,
        form,
        labels,
        original,
        baseStats: baseStatsOf(data),
        types: data.types.map(({ type }) => type.name),
        // A Mega has its own ability
        set: mega ? { ...set, ability: data.abilities[0]?.ability.name } : set,
      },
    ];
  });
  const highlight = found.some(({ side }) => side === 'others');
  const failed = entries.filter(
    ({ original }, index) => !original && queries[index].isError,
  );
  // The top 50 whose builds are all too rare to list
  const unlistedOf = (topFormat: string) =>
    (usageOf(topFormat)?.data?.pokemon ?? [])
      .filter(({ builds }) => builds.length === 0)
      .map(({ species }) => species);
  const loading = entries.filter(
    ({ original }, index) => !original && queries[index].isLoading,
  ).length;
  const groupsOf = (side: Side) =>
    SPEED_GROUPS.filter(({ id }) => groupIds[side].includes(id));
  const groups = { team: groupsOf('team'), others: groupsOf('others') };
  const ladder = service.ladder(
    found.filter(({ original }) => !original),
    {
      groups: ({ side }) => groups[side],
      trickRoom,
    },
  );

  const speedOf = (key: string) => {
    const row = found.find((each) => each.key === key);
    return row && service.speed(row);
  };
  const teamMembers = members.map(
    ({ index, key, species, set }): TeamMember => {
      // Before the changes, or now if there are none
      const before = changes[key] ? 'original' : 'team';
      const readout = (label: string, suffix: string): SpeedReadout => ({
        label,
        now: speedOf(`team-${index}${suffix}`),
        was: speedOf(`${before}-${index}${suffix}`),
      });
      const at = entries.findIndex((entry) => entry.key === `team-${index}`);
      const hasMega = entries.some(({ key: each }) =>
        [`team-${index}-mega`, `${before}-${index}-mega`].includes(each),
      );
      return {
        key,
        name: species,
        form: entries[at].form,
        set,
        abilities:
          queries[at].data?.abilities.map(({ ability }) => ability.name) ?? [],
        speeds: [
          readout('Speed', ''),
          ...(hasMega ? [readout('Mega', '-mega')] : []),
        ],
      };
    },
  );

  const saveChanges = () => {
    const saved = changes;
    const edits = new Map(
      members.flatMap(({ index, key }) =>
        saved[key] ? [[index, saved[key]] as const] : [],
      ),
    );
    const edited = teamService.editSets(paste, (set, index) => {
      const edit = edits.get(index);
      return edit && withSpeedChanges(set, edit);
    });
    saveVersion.mutate(edited, {
      // The team has them now, unless they changed as it saved
      onSuccess: () =>
        setChanges((current) => (current === saved ? {} : current)),
    });
  };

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

  const added = (topFormat: string) =>
    tops.some((top) => top.format === topFormat && top.preset === preset);
  const addTop = (topFormat: string) =>
    setTops([...tops, { format: topFormat, preset }]);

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
      <TeamSpeedEditor
        members={teamMembers}
        changes={changes}
        service={service}
        statSystem={statSystem}
        onChange={setChanges}
        onSave={saveChanges}
        saving={saveVersion.isPending}
      />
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
          loading={usageOf(format)?.isFetching}
          disabled={added(format)}
          onClick={() => addTop(format)}
        >
          {`Top 50 of ${format}`}
        </Button>
        <Select
          showSearch
          allowClear
          className="min-w-[12rem] flex-1"
          placeholder="Another format"
          aria-label="Another format"
          loading={formats.isLoading}
          value={otherFormat}
          onChange={setOtherFormat}
          options={otherFormats?.map((each) => ({
            value: each.format,
            label: `${each.format} · ${count(each.tournaments, 'tournament')}`,
          }))}
          notFoundContent={
            formats.isLoading ? (
              <Text type="secondary">Loading formats…</Text>
            ) : formats.isError ? (
              <Flex gap="small" align="center" justify="space-between">
                <Text type="danger">{"Couldn't load the formats"}</Text>
                <Button size="small" onClick={() => void formats.refetch()}>
                  Retry
                </Button>
              </Flex>
            ) : (
              <TableEmpty description="No other format has tournament teams" />
            )
          }
        />
        <Button
          icon={<PlusOutlined />}
          loading={otherFormat ? usageOf(otherFormat)?.isFetching : false}
          disabled={!otherFormat || added(otherFormat)}
          onClick={otherFormat ? () => addTop(otherFormat) : undefined}
        >
          {`Top 50 of ${otherFormat ?? 'another format'}`}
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
          {tops.map((top) => (
            <Button
              key={`${top.format}-${top.preset}`}
              size="small"
              icon={<CloseOutlined />}
              iconPosition="end"
              aria-label={`Stop comparing with the top 50 of ${top.format} (${PRESETS[top.preset].label})`}
              onClick={() => setTops(tops.filter((each) => each !== top))}
            >
              {`Top 50 of ${top.format} · ${PRESETS[top.preset].label}`}
            </Button>
          ))}
        </Flex>
      )}
      {topFormats.map((topFormat) => {
        const usage = usageOf(topFormat);
        const unlisted = unlistedOf(topFormat);
        return (
          <Fragment key={topFormat}>
            {usage?.isError && (
              <Alert
                type="warning"
                showIcon
                message={`Couldn't load the top 50 of ${topFormat}`}
                action={
                  <Button size="small" onClick={() => void usage.refetch()}>
                    Retry
                  </Button>
                }
              />
            )}
            {usage?.data &&
              (usage.data.pokemon.length > 0 ? (
                <Text type="secondary">
                  {`The ${usage.data.pokemon.length} most used Pokémon in ${topFormat} on ${count(usage.data.teams, 'team')} from ${count(usage.data.tournaments, 'tournament')}`}
                </Text>
              ) : (
                <Alert
                  type="info"
                  showIcon
                  message={`No tournament teams in ${topFormat} yet`}
                />
              ))}
            {unlisted.length > 0 && (
              <Text type="secondary">
                {`Not listed, as no build is on ${percent(MIN_BUILD_SHARE)} of ${unlisted.length === 1 ? 'its' : 'their'} sets: ${unlisted.join(', ')}`}
              </Text>
            )}
          </Fragment>
        );
      })}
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
