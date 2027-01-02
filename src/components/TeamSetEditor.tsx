import { SaveOutlined, UndoOutlined } from '@ant-design/icons';
import {
  Button,
  Card,
  Collapse,
  Flex,
  InputNumber,
  Popconfirm,
  Select,
  Slider,
  Tag,
} from 'antd';
import Text from 'antd/es/typography/Text';
import { Fragment, useMemo } from 'react';

import { useAllItemsQuery } from '../hooks/pokemon-queries';
import { PokemonSet } from '../services/pokemon';
import {
  differingChanges,
  SetChanges,
  STAT_KEYS,
  StatKey,
  withSetChanges,
} from '../services/pokemon/set-changes';
import SpeedService, {
  NATURE_NAMES,
  natureEffect,
} from '../services/pokemon/speed';
import { StatSystem } from '../types/api';
import { fromPokeApiName } from '../utils/pokeapi-names';
import { natureLabel } from '../utils/stat-labels';
import { toId } from '../utils/string';
import PokemonSprite from './PokemonSprite';

const UNITS: Record<StatSystem, string> = { evs: 'EVs', sp: 'SP' };

const STAT_LABELS: Record<StatKey, string> = {
  hp: 'HP',
  atk: 'Attack',
  def: 'Defense',
  spa: 'Sp. Atk',
  spd: 'Sp. Def',
  spe: 'Speed',
};

const TERA_TYPES = [
  'Normal',
  'Fire',
  'Water',
  'Electric',
  'Grass',
  'Ice',
  'Fighting',
  'Poison',
  'Ground',
  'Flying',
  'Psychic',
  'Bug',
  'Rock',
  'Ghost',
  'Dragon',
  'Dark',
  'Steel',
  'Fairy',
  'Stellar',
].map((type) => ({ value: type, label: type }));

const speedEffect = (nature: string) => {
  const effect = natureEffect(nature);
  if (effect?.raised === 'spe') return 'Raise Speed';
  if (effect?.lowered === 'spe') return 'Lower Speed';
  return 'Keep Speed';
};

const NATURE_OPTIONS = ['Raise Speed', 'Keep Speed', 'Lower Speed'].map(
  (label) => ({
    label,
    title: label,
    options: NATURE_NAMES.filter((name) => speedEffect(name) === label).map(
      (name) => ({ value: name, label: natureLabel(name) }),
    ),
  }),
);

// Held items that change its Speed as it holds them
const SPEED_ITEMS = ['Choice Scarf', 'Iron Ball'];

/** A number of one of its forms, as the preview changes it and as it was */
export interface Readout {
  label: string;
  now?: number;
  was?: number;
}

export interface TeamMember {
  /** Keys its changes */
  key: string;
  name: string;
  /** The form to show the sprite of */
  form: string;
  /** As the team has it */
  set: Partial<PokemonSet>;
  /** Its abilities, as PokéAPI names them */
  abilities: string[];
  readouts: Readout[];
}

interface SetEditorProps {
  member: TeamMember;
  changes: SetChanges;
  service: SpeedService;
  statSystem: StatSystem;
  items: { value: string; label: string }[] | undefined;
  itemsState: { isLoading: boolean; isError: boolean; refetch: () => void };
  onChange: (changes: SetChanges) => void;
}

const SetEditor = ({
  member: { name, form, set, abilities, readouts },
  changes,
  service,
  statSystem,
  items,
  itemsState,
  onChange,
}: SetEditorProps) => {
  const edited = Object.keys(changes).length > 0;
  const preview = withSetChanges(set, changes);
  const { perStat, total } = service.limits;
  const unit = UNITS[statSystem];
  const invested = service.invested(preview);
  const change = (next: SetChanges) =>
    onChange(differingChanges(set, { ...changes, ...next }));
  const invest = (stat: StatKey, value: number) =>
    change({ evs: { ...changes.evs, [stat]: value } });
  const changeIV = (stat: StatKey, value: number) =>
    change({ ivs: { ...changes.ivs, [stat]: value } });
  const withIVs = statSystem === 'evs';

  const nature = NATURE_NAMES.find(
    (each) => toId(each) === toId(preview.nature),
  );
  const itemOptions = useMemo(() => {
    const own = set.item ? [set.item] : [];
    const taken = new Set([...own, ...SPEED_ITEMS].map(toId));
    return [
      { value: '', label: 'No item' },
      ...own.map((item) => ({ value: item, label: item })),
      {
        label: 'Change Speed',
        title: 'Change Speed',
        options: SPEED_ITEMS.filter(
          (item) => toId(item) !== toId(set.item),
        ).map((item) => ({ value: item, label: item })),
      },
      ...(items
        ? [
            {
              label: 'All items',
              title: 'All items',
              options: items.filter(({ value }) => !taken.has(toId(value))),
            },
          ]
        : []),
    ];
  }, [items, set.item]);
  // Its own ability, as the set spells it, then the others it can have
  const abilityOptions = [set.ability, ...abilities.map(fromPokeApiName)]
    .filter(
      (each, index, all): each is string =>
        !!each &&
        all.findIndex((other) => toId(other) === toId(each)) === index,
    )
    .map((each) => ({ value: each, label: each }));
  const ability = abilityOptions.find(
    ({ value }) => toId(value) === toId(preview.ability),
  )?.value;

  return (
    <Card
      size="small"
      title={
        <Flex gap="small" align="center">
          <PokemonSprite pokemon={form} width={32} height={32} />
          <span className="truncate">{name}</span>
          {edited && <Tag color="blue">Edited</Tag>}
        </Flex>
      }
      extra={
        <Button
          size="small"
          icon={<UndoOutlined />}
          disabled={!edited}
          aria-label={`Reset ${name}`}
          onClick={() => onChange({})}
        >
          Reset
        </Button>
      }
    >
      <Flex vertical gap="small">
        <Flex gap="middle" wrap aria-live="polite">
          {readouts.map(({ label, now, was }) => (
            <Text key={label}>
              {`${label} `}
              <Text strong>{now ?? '—'}</Text>
              {edited && was !== now && (
                <Text type="secondary">{` (was ${was ?? '—'})`}</Text>
              )}
            </Text>
          ))}
        </Flex>
        <div
          className={`grid items-center gap-x-2 ${withIVs ? 'grid-cols-[4rem_minmax(0,1fr)_4.5rem_3.5rem]' : 'grid-cols-[4rem_minmax(0,1fr)_4.5rem]'}`}
        >
          <span />
          <Text type="secondary" className="col-span-2">
            {unit}
          </Text>
          {withIVs && <Text type="secondary">IVs</Text>}
          {STAT_KEYS.map((stat) => {
            const label = `${name} ${STAT_LABELS[stat]}`;
            return (
              <Fragment key={stat}>
                <Text>{STAT_LABELS[stat]}</Text>
                <Slider
                  className="min-w-0"
                  min={0}
                  max={perStat}
                  step={statSystem === 'evs' ? 4 : 1}
                  value={preview.evs?.[stat] ?? 0}
                  onChange={(value) => invest(stat, value)}
                  ariaLabelForHandle={`${label} ${unit} slider`}
                />
                <InputNumber
                  min={0}
                  max={perStat}
                  precision={0}
                  aria-label={`${label} ${unit}`}
                  value={preview.evs?.[stat] ?? 0}
                  onChange={(value) => value !== null && invest(stat, value)}
                />
                {withIVs && (
                  <InputNumber
                    min={0}
                    max={31}
                    precision={0}
                    aria-label={`${label} IV`}
                    value={preview.ivs?.[stat] ?? 31}
                    onChange={(iv) => iv !== null && changeIV(stat, iv)}
                  />
                )}
              </Fragment>
            );
          })}
        </div>
        <Text type={invested > total ? 'warning' : 'secondary'}>
          {`${invested} of ${total} ${unit} in all stats${invested > total ? `, ${invested - total} over` : ''}`}
        </Text>
        <Flex gap="small" wrap>
          <Flex vertical className="min-w-[10rem] flex-1">
            <Text type="secondary">Nature</Text>
            <Select
              showSearch
              optionFilterProp="label"
              aria-label={`${name} nature`}
              placeholder="Neutral"
              value={nature}
              onChange={(next: string) => change({ nature: next })}
              options={NATURE_OPTIONS}
            />
          </Flex>
        </Flex>
        <Flex gap="small" wrap>
          <Flex vertical className="min-w-[10rem] flex-1">
            <Text type="secondary">Item</Text>
            <Select
              showSearch
              optionFilterProp="label"
              aria-label={`${name} item`}
              value={preview.item ?? ''}
              onChange={(item: string) => change({ item })}
              options={itemOptions}
              loading={itemsState.isLoading}
              notFoundContent={
                itemsState.isLoading ? (
                  <Text type="secondary">Loading items…</Text>
                ) : itemsState.isError ? (
                  <Flex gap="small" align="center" justify="space-between">
                    <Text type="danger">{"Couldn't load the items"}</Text>
                    <Button size="small" onClick={itemsState.refetch}>
                      Retry
                    </Button>
                  </Flex>
                ) : (
                  <Text type="secondary">No item matches</Text>
                )
              }
            />
          </Flex>
          <Flex vertical className="min-w-[10rem] flex-1">
            <Text type="secondary">Ability</Text>
            <Select
              aria-label={`${name} ability`}
              placeholder="No ability"
              value={ability}
              onChange={(next: string) => change({ ability: next })}
              options={abilityOptions}
            />
          </Flex>
          {withIVs && (
            <Flex vertical className="min-w-[10rem] flex-1">
              <Text type="secondary">Tera type</Text>
              <Select
                showSearch
                optionFilterProp="label"
                aria-label={`${name} Tera type`}
                placeholder="Its first type"
                value={
                  TERA_TYPES.find(
                    ({ value }) => toId(value) === toId(preview.teraType),
                  )?.value
                }
                onChange={(teraType: string) => change({ teraType })}
                options={TERA_TYPES}
              />
            </Flex>
          )}
        </Flex>
      </Flex>
    </Card>
  );
};

interface SetEditorsProps {
  members: TeamMember[];
  changes: Record<string, SetChanges>;
  service: SpeedService;
  statSystem: StatSystem;
  onChange: (changes: Record<string, SetChanges>) => void;
  /** Saves the changes to the team, as a new version */
  onSave: () => void;
  saving: boolean;
}

/** The preview's changes, shared by the views that show what they do */
export type SetPreview = Pick<
  SetEditorsProps,
  'changes' | 'onChange' | 'onSave' | 'saving'
>;

// Loads the items only once the preview opens
const SetEditors = ({
  members,
  changes,
  service,
  statSystem,
  onChange,
  onSave,
  saving,
}: SetEditorsProps) => {
  const allItems = useAllItemsQuery();
  const items = useMemo(
    () =>
      allItems.data
        ?.map((name) => fromPokeApiName(name))
        .sort((a, b) => a.localeCompare(b))
        .map((item) => ({ value: item, label: item })),
    [allItems.data],
  );
  const edited = members.filter(({ key }) => changes[key]);
  const changeOf = (key: string, next: SetChanges) => {
    const others = Object.fromEntries(
      Object.entries(changes).filter(([each]) => each !== key),
    );
    onChange(
      Object.keys(next).length > 0 ? { ...others, [key]: next } : others,
    );
  };

  return (
    <Flex vertical gap="middle">
      <Flex gap="small" align="center" justify="space-between" wrap>
        <Text type="secondary">
          Change a set to see what it would do. Nothing is saved until you
          update the team.
        </Text>
        <Flex gap="small" wrap>
          <Button
            size="small"
            icon={<UndoOutlined />}
            disabled={edited.length === 0 || saving}
            onClick={() => onChange({})}
          >
            Reset all
          </Button>
          <Popconfirm
            title="Update the team?"
            description="Your changes become its new version. The current paste stays in Versions."
            okText="Save version"
            onConfirm={onSave}
            disabled={edited.length === 0}
          >
            <Button
              size="small"
              type="primary"
              icon={<SaveOutlined />}
              disabled={edited.length === 0}
              loading={saving}
            >
              Update team
            </Button>
          </Popconfirm>
        </Flex>
      </Flex>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {members.map((member) => (
          <SetEditor
            key={member.key}
            member={member}
            changes={changes[member.key] ?? {}}
            service={service}
            statSystem={statSystem}
            items={items}
            itemsState={{
              isLoading: allItems.isLoading,
              isError: allItems.isError,
              refetch: () => void allItems.refetch(),
            }}
            onChange={(next) => changeOf(member.key, next)}
          />
        ))}
      </div>
    </Flex>
  );
};

/** Previews changes to the team's sets, and saves them as a new version */
const TeamSetEditor = (props: SetEditorsProps) => {
  const edited = props.members.filter(({ key }) => props.changes[key]).length;
  if (props.members.length === 0) return null;
  return (
    <Collapse
      size="small"
      items={[
        {
          key: 'preview',
          label: 'Try changes to your team',
          extra: edited > 0 && <Tag color="blue">{`${edited} edited`}</Tag>,
          children: <SetEditors {...props} />,
        },
      ]}
    />
  );
};

export default TeamSetEditor;
