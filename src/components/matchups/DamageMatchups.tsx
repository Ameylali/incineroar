import { CalculatorOutlined, CloseOutlined } from '@ant-design/icons';
import {
  Alert,
  Button,
  Card,
  Flex,
  List,
  Radio,
  Segmented,
  Skeleton,
  Tag,
  theme,
} from 'antd';
import Item from 'antd/es/list/Item';
import Text from 'antd/es/typography/Text';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';

import { useCommonSetsQueries } from '../../hooks/tournament-queries';
import { usePokemonQueries } from '../../hooks/usePokemonQuery';
import { PokemonSet } from '../../services/pokemon';
import {
  CalcField,
  CalcPokemon,
  DamageResult,
  DamageService,
  DamageServiceFactory,
} from '../../services/pokemon/damage';
import {
  slotsOf,
  STAT_KEYS,
  StatKey,
  TeamSlot,
  withSetChanges,
} from '../../services/pokemon/set-changes';
import SpeedService, { SpreadPreset } from '../../services/pokemon/speed';
import { formatKey } from '../../services/pokemon/tournament-format';
import { speciesKey } from '../../utils/battle-knowledge';
import { isDoublesFormat } from '../../utils/battle-state';
import { battleForm, toPokeApiName } from '../../utils/pokeapi-names';
import DamageCalculator, { prepare } from '../damage/DamageCalculator';
import { ScarletVioletTag } from '../damage/DamageResults';
import { knownOptions, teamOptions } from '../damage/options';
import { CalcOption } from '../damage/types';
import PokemonSprite from '../PokemonSprite';
import TableEmpty from '../TableEmpty';
import TeamSetEditor, { Readout, TeamMember } from '../TeamSetEditor';
import OpponentPicker, { percent, SPEED_PRESETS } from './OpponentPicker';
import { MatchupViewProps } from './types';

const STAT_LABELS: Record<StatKey, string> = {
  hp: 'HP',
  atk: 'Atk',
  def: 'Def',
  spa: 'SpA',
  spd: 'SpD',
  spe: 'Spe',
};

type Sort = 'threat' | 'usage';

const SORTS: { value: Sort; label: string }[] = [
  { value: 'threat', label: 'Biggest threat' },
  { value: 'usage', label: 'Most used' },
];

const PAGE_SIZE = 10;

/** A Pokémon the team is compared with, in its most common build */
interface Rival {
  key: string;
  species: string;
  /** The format of the top 50 it's from, if it isn't the team's */
  format?: string;
  /** Its Speed spread */
  preset: SpreadPreset;
  /** The share of the format's teams with it */
  usage?: number;
  /** Its build, with the worst case spread for the team */
  option: CalcOption;
}

/** What the rows are calculated from, as plain data */
interface MatchupInput {
  member: CalcPokemon;
  /** The member's set, for its Speed */
  memberSet: Partial<PokemonSet>;
  rivals: { key: string; set: CalcPokemon; preset: SpreadPreset }[];
  field: CalcField;
}

interface Matchup {
  /** The team member's best move into it */
  mine?: DamageResult;
  /** Its best common move into the team member */
  theirs?: DamageResult;
  /** The calculator knows both Pokémon */
  known: boolean;
  speeds?: { mine: number; theirs: number };
}

const speedOf = (
  service: DamageService,
  speedService: SpeedService,
  set: CalcPokemon,
  spread: Partial<PokemonSet>,
) => {
  const mega = set.mega ? service.megaForme(set) : undefined;
  const baseStats = service.baseStats(mega ?? set.species);
  return (
    baseStats &&
    speedService.speed({
      key: set.species,
      name: set.species,
      baseStats,
      types: [],
      set: { ...spread, item: set.item },
    })
  );
};

const matchupsOf = (
  service: DamageService,
  speedService: SpeedService,
  { member, memberSet, rivals, field }: MatchupInput,
): Map<string, Matchup> => {
  const mySpeed = speedOf(service, speedService, member, memberSet);
  return new Map(
    rivals.map(({ key, set, preset }) => {
      const known =
        !!service.names.species(member.species) &&
        !!service.names.species(set.species);
      const theirSpeed = speedOf(
        service,
        speedService,
        set,
        speedService.preset(preset),
      );
      return [
        key,
        {
          known,
          mine: service.bestMove(member, set, field),
          theirs: service.bestMove(set, member, field),
          ...(mySpeed !== undefined &&
            theirSpeed !== undefined && {
              speeds: { mine: mySpeed, theirs: theirSpeed },
            }),
        },
      ];
    }),
  );
};

const hitsToKO = (koText: string) => {
  const hits = /\b(O|\d+)HKO\b/.exec(koText)?.[1];
  return hits === 'O' ? 1 : hits ? Number(hits) : undefined;
};

interface DamageLineProps {
  label: string;
  result?: DamageResult;
  /** A KO is good for the team */
  ours: boolean;
  empty: string;
}

const DamageLine = ({ label, result, ours, empty }: DamageLineProps) => {
  if (!result) {
    return (
      <Text type="secondary">
        {`${label}: `}
        {empty}
      </Text>
    );
  }
  const hits = hitsToKO(result.koText);
  const color =
    hits === 1 ? (ours ? 'green' : 'red') : hits === 2 ? 'gold' : undefined;
  const [low, high] = result.percent;
  return (
    <Flex gap={4} wrap align="center">
      <Text>
        <Text type="secondary">{`${label}: `}</Text>
        {`${result.move} `}
        <Text strong>{`${low}–${high}%`}</Text>
      </Text>
      {result.koText && (
        <Tag color={color}>{result.koText.split(' after ')[0]}</Tag>
      )}
    </Flex>
  );
};

const SpeedLine = ({
  speeds,
  preset,
}: {
  speeds?: Matchup['speeds'];
  preset: SpreadPreset;
}) => {
  if (!speeds) return null;
  const { mine, theirs } = speeds;
  const [color, text] =
    mine > theirs
      ? ['green', 'You move first']
      : mine < theirs
        ? ['red', 'It moves first']
        : ['gold', 'Speed tie'];
  return (
    <Flex gap={4} wrap align="center">
      <Tag color={color}>{text}</Tag>
      <Text type="secondary">
        {`${mine} vs ${theirs} Speed (${SPEED_PRESETS[preset].label})`}
      </Text>
    </Flex>
  );
};

const formOf = (species: string, item?: string) =>
  battleForm(toPokeApiName(species), item)?.name ?? species;

/**
 * The damage each team member does to the Pokémon it's compared with, and
 * takes from them, as they play most often in tournaments
 */
const DamageMatchups = ({
  team,
  statSystem,
  format,
  opponents,
  preview,
}: MatchupViewProps) => {
  const { token } = theme.useToken();
  const service = useMemo(
    () => DamageServiceFactory.forStatSystem(statSystem),
    [statSystem],
  );
  const speedService = useMemo(
    () => new SpeedService(statSystem),
    [statSystem],
  );
  const { changes } = preview;
  const [memberKey, setMemberKey] = useState<string>();
  const [sort, setSort] = useState<Sort>('threat');
  const [calc, setCalc] = useState<{ member: string; rival: string }>();
  const calcRef = useRef<HTMLDivElement>(null);

  const slots = slotsOf(team).map((slot) => ({
    ...slot,
    set: withSetChanges(slot.set, changes[slot.key] ?? {}),
    original: slot.set,
  }));
  const calcSetOf = (set: Partial<PokemonSet>) =>
    prepare(teamOptions([set], 'team')[0], service);
  const member = slots.find(({ key }) => key === memberKey) ?? slots[0];

  // Each opponent's build is what tournament teams in its format run
  const setFormats = [
    ...new Set(opponents.opponents.map((each) => each.format ?? format)),
  ];
  const commonSets = useCommonSetsQueries(setFormats);
  const setsOf = (setFormat: string) =>
    commonSets[setFormats.indexOf(setFormat)]?.data?.sets;
  const loadingSets = commonSets.some(({ isLoading }) => isLoading);
  const failedSets = setFormats.filter(
    (_, index) => commonSets[index]?.isError,
  );

  // One row a Pokémon, whatever its Speed builds
  const rivals = [
    ...new Map(
      opponents.opponents.map((opponent): [string, Rival] => {
        const rivalFormat = opponent.format ?? format;
        const key = `${formatKey(rivalFormat)}-${opponent.preset}-${speciesKey(opponent.species)}`;
        const [option] = knownOptions(
          {
            pokemon: [
              {
                species: opponent.species,
                appeared: true,
                moves: [],
                formes: [],
              },
            ],
          },
          setsOf(rivalFormat),
        );
        const usage = opponent.format
          ? opponents
              .usageOf(opponent.format)
              ?.data?.pokemon.find(
                ({ species }) => species === opponent.species,
              )?.usage
          : undefined;
        return [
          key,
          {
            key,
            species: opponent.species,
            ...(opponent.format &&
              formatKey(opponent.format) !== formatKey(format) && {
                format: opponent.format,
              }),
            preset: opponent.preset,
            ...(usage !== undefined && { usage }),
            option: { ...option, key, name: opponent.species },
          },
        ];
      }),
    ).values(),
  ];

  const input = member
    ? JSON.stringify({
        member: calcSetOf(member.set),
        memberSet: member.set,
        rivals: rivals.map(({ key, option, preset }) => ({
          key,
          set: prepare(option, service),
          preset,
        })),
        field: { doubles: isDoublesFormat(format) },
      } satisfies MatchupInput)
    : '';
  // Typing in the preview stays quick while the rows catch up
  const deferred = useDeferredValue(input);
  const matchups = useMemo(
    () =>
      deferred
        ? matchupsOf(
            service,
            speedService,
            JSON.parse(deferred) as MatchupInput,
          )
        : new Map<string, Matchup>(),
    [service, speedService, deferred],
  );
  const stale = deferred !== input;

  const threat = (rival: Rival) =>
    matchups.get(rival.key)?.theirs?.percent[1] ?? -1;
  const usage = (rival: Rival) => rival.usage ?? -1;
  const sorted = [...rivals].sort((a, b) =>
    sort === 'threat'
      ? threat(b) - threat(a) || usage(b) - usage(a)
      : usage(b) - usage(a) || threat(b) - threat(a),
  );

  const memberQueries = usePokemonQueries(
    slots.map(({ species, set }) => formOf(species, set.item)),
  );
  const teamMembers = slots.map(
    ({ key, species, set, original }, index): TeamMember => {
      const now = service.statsOf(calcSetOf(set));
      const was = service.statsOf(calcSetOf(original));
      return {
        key,
        name: species,
        form: formOf(species, set.item),
        set: original,
        abilities:
          memberQueries[index].data?.abilities.map(
            ({ ability }) => ability.name,
          ) ?? [],
        readouts: STAT_KEYS.map(
          (stat): Readout => ({
            label: STAT_LABELS[stat],
            now: now?.[stat],
            was: was?.[stat],
          }),
        ),
      };
    },
  );

  const calcMember = slots.find(({ key }) => key === calc?.member);
  const calcRival = rivals.find(({ key }) => key === calc?.rival);
  // The calculator starts from the pair, with the preview's changes
  const calcOptionsOf = (calcMember: TeamSlot, calcRival: Rival) => {
    const mine = teamOptions(
      slots.map(({ set }) => set),
      'team',
    );
    const first = speciesKey(calcMember.species);
    // each Pokémon once, whatever its Speed spread
    const pokemonOf = (rival: Rival) =>
      `${rival.format ?? ''}-${speciesKey(rival.species)}`;
    const theirs = new Map(
      rivals.map((rival) => [
        pokemonOf(rival),
        {
          ...rival.option,
          name: rival.format
            ? `${rival.species} (${rival.format})`
            : rival.species,
        },
      ]),
    );
    const chosen = theirs.get(pokemonOf(calcRival));
    return {
      mine: [
        ...mine.filter(({ key }) => key === first),
        ...mine.filter(({ key }) => key !== first),
      ],
      theirs: [
        ...(chosen ? [{ ...chosen, key: calcRival.key }] : []),
        ...[...theirs]
          .filter(([key]) => key !== pokemonOf(calcRival))
          .map(([, option]) => option),
      ],
    };
  };

  useEffect(() => {
    if (calc) calcRef.current?.scrollIntoView?.({ behavior: 'smooth' });
  }, [calc]);

  if (slots.length === 0) {
    return <TableEmpty description="This team has no Pokémon to compare" />;
  }

  return (
    <Flex vertical gap="middle">
      <Text type="secondary">
        {
          "Your best move into each Pokémon, and its best common move into you. Its spread is the worst case for you: the most attack when it hits, the most bulk when it's hit."
        }
      </Text>
      <Radio.Group
        aria-label="Your Pokémon"
        optionType="button"
        buttonStyle="solid"
        value={member.key}
        onChange={({ target }) => setMemberKey(target.value as string)}
        options={slots.map(({ key, species }) => ({
          value: key,
          label: species,
        }))}
      />
      <TeamSetEditor
        members={teamMembers}
        service={speedService}
        statSystem={statSystem}
        {...preview}
      />
      <OpponentPicker opponents={opponents} statSystem={statSystem} />
      {failedSets.length > 0 && (
        <Alert
          type="warning"
          showIcon
          message={`Couldn't load what tournament teams run in ${failedSets.join(', ')}: those Pokémon have no items or moves`}
          action={
            <Button
              size="small"
              onClick={() =>
                commonSets.forEach((query) => {
                  if (query.isError) void query.refetch();
                })
              }
            >
              Retry
            </Button>
          }
        />
      )}
      {rivals.length > 0 && (
        <Flex gap="small" align="center" wrap>
          <Text type="secondary">Sort by</Text>
          <Segmented
            aria-label="Sort by"
            value={sort}
            onChange={(value) => setSort(value)}
            options={SORTS}
          />
        </Flex>
      )}
      {loadingSets && rivals.length > 0 ? (
        <Skeleton active />
      ) : (
        <List
          style={{ opacity: stale ? 0.6 : 1 }}
          dataSource={sorted}
          rowKey="key"
          pagination={
            sorted.length > PAGE_SIZE && {
              pageSize: PAGE_SIZE,
              size: 'small',
              showSizeChanger: false,
            }
          }
          locale={{
            emptyText: (
              <TableEmpty description="Compare with a Pokémon or a top 50 to see the damage" />
            ),
          }}
          renderItem={(rival) => {
            const matchup = matchups.get(rival.key);
            const { item } = rival.option.set;
            const unknown = matchup && !matchup.known;
            return (
              <Item style={{ paddingInline: token.paddingSM }}>
                <Flex gap="middle" align="center" className="w-full">
                  <div className="shrink-0">
                    <PokemonSprite
                      pokemon={formOf(rival.species, item)}
                      width={40}
                      height={40}
                    />
                  </div>
                  <Flex vertical gap={2} className="min-w-0 flex-1">
                    <Flex gap={4} wrap align="center">
                      <Text strong>{rival.species}</Text>
                      {rival.format && <Tag>{rival.format}</Tag>}
                      {item && <Tag>{item}</Tag>}
                      {rival.usage !== undefined && (
                        <Tag>{`${percent(rival.usage)} of teams`}</Tag>
                      )}
                      <ScarletVioletTag
                        names={[
                          ...new Set([
                            ...(matchup?.mine?.fromScarletViolet ?? []),
                            ...(matchup?.theirs?.fromScarletViolet ?? []),
                          ]),
                        ]}
                      />
                    </Flex>
                    {unknown ? (
                      <Text type="secondary">
                        {"The calculator doesn't know this Pokémon"}
                      </Text>
                    ) : (
                      <>
                        <DamageLine
                          label="You hit"
                          result={matchup?.mine}
                          ours
                          empty="No damaging move"
                        />
                        <DamageLine
                          label="It hits"
                          result={matchup?.theirs}
                          ours={false}
                          empty={
                            rival.option.set.moves?.length
                              ? 'No damaging move'
                              : 'No common moves known'
                          }
                        />
                        <SpeedLine
                          speeds={matchup?.speeds}
                          preset={rival.preset}
                        />
                      </>
                    )}
                  </Flex>
                  <Button
                    size="small"
                    icon={<CalculatorOutlined />}
                    aria-label={`Calc ${member.species} vs ${rival.species}`}
                    onClick={() =>
                      setCalc({ member: member.key, rival: rival.key })
                    }
                  >
                    Calc
                  </Button>
                </Flex>
              </Item>
            );
          }}
        />
      )}
      {calc && calcMember && calcRival && (
        <div ref={calcRef} className="scroll-mt-4">
          <Card
            size="small"
            title={`${calcMember.species} vs ${calcRival.species}`}
            extra={
              <Button
                size="small"
                type="text"
                icon={<CloseOutlined />}
                aria-label="Close the calculator"
                onClick={() => setCalc(undefined)}
              />
            }
          >
            <DamageCalculator
              key={`${calc.member}-${calc.rival}`}
              statSystem={statSystem}
              options={calcOptionsOf(calcMember, calcRival)}
              labels={{ mine: 'Your team', theirs: 'Opponents' }}
              doubles={isDoublesFormat(format)}
            />
          </Card>
        </div>
      )}
    </Flex>
  );
};

export default DamageMatchups;
