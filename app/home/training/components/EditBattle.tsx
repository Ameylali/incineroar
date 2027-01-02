import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  CalculatorOutlined,
  MinusCircleOutlined,
  PlusOutlined,
} from '@ant-design/icons';
import { useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  App,
  AutoComplete,
  AutoCompleteProps,
  Button,
  Card,
  Flex,
  Form,
  FormListFieldData,
  Input,
  Select,
  SelectProps,
  Tabs,
} from 'antd';
import ErrorList from 'antd/es/form/ErrorList';
import { useWatch } from 'antd/es/form/Form';
import FormItem from 'antd/es/form/FormItem';
import FormList from 'antd/es/form/FormList';
import Text from 'antd/es/typography/Text';
import { FormInstance } from 'antd/lib';
import { FormListProps } from 'antd/lib/form';
import {
  createContext,
  ReactNode,
  useContext,
  useEffect,
  useMemo,
  useState,
  useTransition,
} from 'react';

import { optimisticBattles } from '@/src/hooks/optimistic-mutations';
import {
  useAllAbilitiesQuery,
  useAllItemsQuery,
  useAllMovesQuery,
  useAllPokemonQuery,
} from '@/src/hooks/pokemon-queries';
import useFormAction, { getValidateStatus } from '@/src/hooks/useFormAction';
import AutocompleteService from '@/src/services/autocomplete';
import { ActionKeyWords } from '@/src/services/pokemon/battle';
import { Action, Battle, Team, Turn } from '@/src/types/api';
import { EditBattleFormData } from '@/src/types/form';
import { toOptions } from '@/src/utils/antd-adapters';
import { battleResultLabel } from '@/src/utils/battle-result';
import { isOptimisticRecord } from '@/src/utils/optimistic-update';

import FormatInput from '../../components/FormatInput';
import { editBattle } from '../actions';
import {
  BattleCalculatorPanel,
  CalcBattle,
  useCalcPanel,
} from './BattleCalculator';

const BattleForm = Form<EditBattleFormData>;
const BattleFormItem = FormItem<EditBattleFormData>;
const ActionFormItem = FormItem<Action[]>;
const defaultAction: Action = {
  index: 0,
  name: '',
  type: 'move',
  user: '',
  targets: [],
};

interface IEditBattleFormContext {
  pokemonAutocomplete?: AutocompleteService;
  moveAutocomplete?: AutocompleteService;
  abilityAutocomplete?: AutocompleteService;
  actionNameAutocomplete?: AutocompleteService;
  form?: FormInstance<EditBattleFormData>;
  baseP1Pokemon?: string[];
  baseP2Pokemon?: string[];
  /** Opens the damage calculator at a move of the turns */
  onCalc?: (turnPosition: number, actionPosition: number) => void;
}

const EditBattleFormContext = createContext<IEditBattleFormContext>({});

interface PokemonInputProps
  extends Omit<AutoCompleteProps, 'value' | 'onChange'> {
  player?: Action['player'] | null;
  value?: string;
  onChange?: (value: string) => void;
}

const noEmptyListRule: Exclude<FormListProps['rules'], undefined>[0] = {
  validator: async (_, value: unknown[]) => {
    if (!value || value.length === 0) {
      return Promise.reject(new Error('At least one item is required'));
    }
  },
};

const filterPokemonByPlayer = (
  actions: Action[],
  player: Exclude<Action['player'], undefined>,
) => {
  const users = actions
    .filter(
      (action) =>
        action.user.startsWith(`${player}:`) || action.player === player,
    )
    .map((action) => action.user.replace(`${player}:`, ''));
  const targets = actions
    .flatMap((action) => {
      if (action.player === player && action.type === 'switch') {
        return action.targets.map((target) => `${player}:${target}`);
      }
      return action.targets;
    })
    .filter((target) => target.startsWith(`${player}:`))
    .map((target) => target.replace(`${player}:`, ''));
  return Array.from(new Set([...users, ...targets]));
};

const usePokemonAutocomplete = (
  value?: string,
  player?: Action['player'] | null | 'all',
) => {
  const { pokemonAutocomplete, form, baseP1Pokemon, baseP2Pokemon } =
    useContext(EditBattleFormContext);
  const baseOptions = useMemo(
    () =>
      player === 'p1'
        ? (baseP1Pokemon ?? [])
        : player === 'p2'
          ? (baseP2Pokemon ?? [])
          : [
              ...(baseP1Pokemon?.map((name) => `p1:${name}`) ?? []),
              ...(baseP2Pokemon?.map((name) => `p2:${name}`) ?? []),
            ],
    [player, baseP1Pokemon, baseP2Pokemon],
  );
  const [options, setOptions] = useState<string[]>([]);
  const [, startTransition] = useTransition();

  return {
    baseOptions,
    form,
    options,
    setOptions,
    startTransition,
    pokemonAutocomplete,
  };
};

const withTagOnChange = (
  newValue: string,
  prevValue?: string,
  onChange?: (value: string) => void,
) => {
  if (
    prevValue?.includes(':') &&
    !prevValue.startsWith(newValue) &&
    !newValue.includes(':')
  ) {
    const [prefix] = prevValue.split(':');
    onChange?.(`${prefix}:${newValue}`);
    return;
  }
  onChange?.(newValue);
};

const getOptions = ({
  searchText,
  player,
  form,
  pokemonAutocomplete,
}: {
  searchText: string;
  player?: Action['player'] | null | 'all';
  form?: FormInstance<EditBattleFormData>;
  pokemonAutocomplete?: AutocompleteService;
}) => {
  const pokemonP1 = filterPokemonByPlayer(
    (form?.getFieldValue('turns') as Turn[])?.flatMap((turn) => turn.actions) ??
      [],
    'p1',
  );
  const pokemonP2 = filterPokemonByPlayer(
    (form?.getFieldValue('turns') as Turn[])?.flatMap((turn) => turn.actions) ??
      [],
    'p2',
  );
  const list: string[] = [];
  const playerTag = searchText.includes(':')
    ? searchText.split(':')[0]
    : player;
  const searchPokemon = searchText.replace(`${playerTag}:`, '');
  if (playerTag === 'p1' || playerTag === 'all') {
    list.push(
      ...pokemonP1
        .filter((name) => pokemonAutocomplete?.hasWord(name) ?? false)
        .map((name) => (playerTag === 'all' ? 'p1:' : '') + name),
    );
  }
  if (playerTag === 'p2' || playerTag === 'all') {
    list.push(
      ...pokemonP2
        .filter((name) => pokemonAutocomplete?.hasWord(name) ?? false)
        .map((name) => (playerTag === 'all' ? 'p2' : '') + name),
    );
  }
  if (pokemonAutocomplete && searchPokemon.length >= 2) {
    list.push(...(pokemonAutocomplete.getSuggestions(searchPokemon) ?? []));
  }
  return Array.from(new Set(list));
};

interface PokemonMultiSelectProps
  extends Omit<SelectProps, 'value' | 'onChange'> {
  value?: string[];
  onChange?: (value: string[]) => void;
}

const PokemonMultiSelect = ({
  value,
  onChange,
  ...props
}: PokemonMultiSelectProps) => {
  const {
    setOptions,
    startTransition,
    baseOptions,
    options,
    pokemonAutocomplete,
    form,
  } = usePokemonAutocomplete('', 'all');

  const onSearch: SelectProps['onSearch'] = (searchText) => {
    startTransition(() => {
      const tag = searchText.includes(':') ? searchText.split(':')[0] : null;
      const list = getOptions({
        searchText,
        form,
        pokemonAutocomplete,
      });
      if (tag) {
        for (let i = 0; i < list.length; i++) {
          list[i] = `${tag}:${list[i]}`;
        }
      }
      setOptions(list);
    });
  };

  return (
    <Select
      {...props}
      mode="tags"
      placeholder="Enter targets"
      className="w-[200px]"
      value={value}
      onChange={onChange}
      options={toOptions(options.length > 0 ? options : baseOptions)}
      onSearch={onSearch}
      virtual
    />
  );
};

const PokemonInput = ({
  player,
  value,
  onChange,
  ...props
}: PokemonInputProps) => {
  const {
    setOptions,
    startTransition,
    baseOptions,
    options,
    pokemonAutocomplete,
    form,
  } = usePokemonAutocomplete(value, player);

  const onSearch: SelectProps['onSearch'] = (searchText) => {
    startTransition(() => {
      const list = getOptions({
        searchText,
        player,
        pokemonAutocomplete,
        form,
      });
      setOptions(list);
    });
  };

  return (
    <AutoComplete
      {...props}
      value={value}
      onChange={(val) => withTagOnChange(val as string, value, onChange)}
      options={toOptions(options.length > 0 ? options : baseOptions)}
      onSearch={onSearch}
      className="min-w-[200px]"
      autoFocus
      virtual
    />
  );
};

interface ActionNameAutocomplteteProps
  extends Omit<AutoCompleteProps, 'value' | 'onChange'> {
  value?: string;
  onChange?: (value: string) => void;
  type?: Action['type'];
}

const ActionNameAutocomplete = ({
  value,
  onChange,
  type,
  ...props
}: ActionNameAutocomplteteProps) => {
  const { actionNameAutocomplete, moveAutocomplete, abilityAutocomplete } =
    useContext(EditBattleFormContext);
  const [options, setOptions] = useState<string[]>([]);
  const [, startTransition] = useTransition();

  const onSearch: SelectProps['onSearch'] = (searchText) => {
    startTransition(() => {
      if (type === 'move' && moveAutocomplete) {
        const list = moveAutocomplete.getSuggestions(searchText) ?? [];
        setOptions(list);
        return;
      }
      if (type === 'ability' && abilityAutocomplete) {
        const list = abilityAutocomplete.getSuggestions(searchText) ?? [];
        setOptions(list);
        return;
      }
      if (actionNameAutocomplete) {
        const list = actionNameAutocomplete.getSuggestions(searchText) ?? [];
        setOptions(list);
        return;
      }
    });
  };

  return (
    <AutoComplete
      {...props}
      value={value}
      onChange={onChange}
      options={toOptions(options)}
      onSearch={onSearch}
      className="min-w-[200px]"
    />
  );
};

interface ActionFormFieldsProps {
  index: number;
  name: FormListFieldData['name'];
  namePrefix?: (string | number)[];
  remove: () => void;
  move: (from: number, to: number) => void;
}

const typeOptions: SelectProps['options'] = [
  {
    value: 'move',
  },
  {
    value: 'effect',
  },
  {
    value: 'ability',
  },
  {
    value: 'switch',
  },
];
const playerOptions: SelectProps['options'] = [
  {
    value: null,
  },
  {
    value: 'p1',
  },
  {
    value: 'p2',
  },
];

interface ReorderControlsProps {
  label: string;
  index: number;
  remove: () => void;
  move: (from: number, to: number) => void;
}

const ReorderControls = ({
  label,
  index,
  remove,
  move,
}: ReorderControlsProps) => {
  const itemName = `${label} ${index + 1}`;
  return (
    <Flex gap={2}>
      <Button
        type="text"
        size="small"
        icon={<ArrowUpOutlined />}
        aria-label={`Move ${itemName} up`}
        onClick={() => move(index, index - 1)}
      />
      <Button
        type="text"
        size="small"
        icon={<ArrowDownOutlined />}
        aria-label={`Move ${itemName} down`}
        onClick={() => move(index, index + 1)}
      />
      <Button
        type="text"
        size="small"
        icon={<MinusCircleOutlined />}
        aria-label={`Remove ${itemName}`}
        onClick={remove}
      />
    </Flex>
  );
};

const ActionFormFields = ({
  namePrefix,
  name: baseName,
  remove,
  move,
  index,
}: ActionFormFieldsProps) => {
  const { form, onCalc } = useContext(EditBattleFormContext);
  const player = useWatch(
    [...(namePrefix ?? []), baseName, 'player'],
    form,
  ) as Action['player'];
  const type = useWatch(
    [...(namePrefix ?? []), baseName, 'type'],
    form,
  ) as Action['type'];
  const user = useWatch([...(namePrefix ?? []), baseName, 'user'], form) as
    | string
    | undefined;
  const moveName = useWatch([...(namePrefix ?? []), baseName, 'name'], form) as
    | string
    | undefined;
  // the turns' list field, whose name is the turn's position
  const turnPosition = namePrefix?.[1];

  return (
    <Flex justify="space-between" wrap="wrap">
      <ActionFormItem name={[baseName, 'index']} hidden>
        <Input />
      </ActionFormItem>
      <ActionFormItem name={[baseName, 'player']} label="Player">
        <Select
          className="min-w-[80px]"
          options={playerOptions}
          aria-label="player input"
        />
      </ActionFormItem>
      <ActionFormItem name={[baseName, 'user']} label="User">
        <PokemonInput player={player} aria-label="user input" />
      </ActionFormItem>
      <ActionFormItem name={[baseName, 'type']}>
        <Select options={typeOptions} aria-label="type input" />
      </ActionFormItem>
      <ActionFormItem name={[baseName, 'name']} label="Name">
        <ActionNameAutocomplete type={type} aria-label="name input" />
      </ActionFormItem>
      <ActionFormItem name={[baseName, 'targets']} label="Targets">
        <PokemonMultiSelect aria-label="targets input" />
      </ActionFormItem>
      <FormItem>
        <Flex gap={2}>
          {onCalc &&
            type === 'move' &&
            user &&
            moveName &&
            typeof turnPosition === 'number' && (
              <Button
                type="text"
                size="small"
                icon={<CalculatorOutlined />}
                aria-label={`Calc ${moveName} from ${user.split(':').pop()}`}
                title="Calc this move"
                onClick={() => onCalc(turnPosition, baseName)}
              />
            )}
          <ReorderControls
            label="action"
            index={index}
            remove={remove}
            move={move}
          />
        </Flex>
      </FormItem>
    </Flex>
  );
};

interface TurnsTabsProps {
  fields: FormListFieldData[];
  add: (defaultValue?: Turn, insertIndex?: number) => void;
  remove: (index: number | number[]) => void;
  move: (from: number, to: number) => void;
  activeTabKey: string;
  setActiveTabKey: (key: string) => void;
}

const TurnsTabs = ({
  fields,
  add,
  remove,
  move,
  activeTabKey,
  setActiveTabKey,
}: TurnsTabsProps) => {
  const handleAddTurn = () => {
    const newIndex = fields.length;
    add(defaultTurn);
    setActiveTabKey(newIndex.toString());
  };

  const handleRemoveTurn = (index: number) => {
    if (activeTabKey === index.toString()) {
      if (fields.length > 1) {
        if (index === 0) {
          setActiveTabKey('0');
        } else {
          setActiveTabKey((index - 1).toString());
        }
      }
    } else if (parseInt(activeTabKey) > index) {
      setActiveTabKey((parseInt(activeTabKey) - 1).toString());
    }
    remove(index);
  };

  const tabItems = fields.map((field, index) => ({
    key: index.toString(),
    label: `Turn ${index + 1}`,
    children:
      Number(activeTabKey) === index ? (
        <TurnFormFields
          namePrefix={['turns']}
          name={field.name}
          index={index}
          remove={() => handleRemoveTurn(index)}
          move={move}
          showMoveButtons={false}
        />
      ) : null,
    closable: fields.length > 1,
  }));

  const onEdit = (
    targetKey: React.MouseEvent | React.KeyboardEvent | string,
    action: 'add' | 'remove',
  ) => {
    if (action === 'remove' && typeof targetKey === 'string') {
      handleRemoveTurn(parseInt(targetKey));
    }
  };

  const validActiveKey =
    fields.length > 0
      ? parseInt(activeTabKey) < fields.length
        ? activeTabKey
        : '0'
      : '0';

  return (
    <Tabs
      type="editable-card"
      activeKey={validActiveKey}
      onChange={setActiveTabKey}
      onEdit={onEdit}
      items={tabItems}
      hideAdd
      // antd's add button sits inside the tab list, where only tabs belong
      renderTabBar={(props, DefaultTabBar) => (
        <div className="mb-4 flex items-center gap-2">
          <DefaultTabBar {...props} className="mb-0 min-w-0 flex-1" />
          <Button
            icon={<PlusOutlined />}
            aria-label="Add turn"
            onClick={handleAddTurn}
          />
        </div>
      )}
    />
  );
};

interface TurnFormFieldsProps {
  name: FormListFieldData['name'];
  namePrefix?: (string | number)[];
  index: number;
  remove: () => void;
  move: (from: number, to: number) => void;
  showMoveButtons?: boolean;
}

const TurnFormFields = ({
  namePrefix,
  name: baseName,
  index,
  remove,
  move,
  showMoveButtons = true,
}: TurnFormFieldsProps) => {
  return (
    <Card>
      <Flex className="mb-3" justify="space-between">
        <Text>{`Turn ${index + 1}`}</Text>
        {showMoveButtons && (
          <ReorderControls
            label="turn"
            index={index}
            remove={remove}
            move={move}
          />
        )}
      </Flex>
      <FormItem name={[baseName, 'index']} hidden>
        <Input />
      </FormItem>
      <FormList name={[baseName, 'actions']} rules={[noEmptyListRule]}>
        {(fields, { add, remove, move }, { errors }) => (
          <>
            {fields.map(({ key, name }, index) => (
              <ActionFormFields
                index={index}
                key={key}
                namePrefix={[...(namePrefix ?? []), baseName, 'actions']}
                name={name}
                remove={() => remove(name)}
                move={move}
              />
            ))}
            <FormItem>
              <Button
                type="dashed"
                block
                onClick={() => add(defaultAction)}
                icon={<PlusOutlined />}
              >
                Add action
              </Button>
            </FormItem>
            <ErrorList errors={errors} />
          </>
        )}
      </FormList>
    </Card>
  );
};

const resultOptions = [
  {
    value: null,
  },
  {
    value: 'win',
  },
  {
    value: 'loose',
    label: battleResultLabel('loose'),
  },
  {
    value: 'tie',
  },
];

const defaultTurn: Turn = {
  index: 0,
  actions: [defaultAction],
};

/** The form's turns, with what an action being typed may still lack */
const completeTurns = (turns: Turn[] | undefined): Turn[] =>
  (turns ?? []).map((turn, index) => ({
    index: turn?.index ?? index,
    actions: (turn?.actions ?? []).map((action, actionIndex) => ({
      ...action,
      index: action?.index ?? actionIndex,
      type: action?.type ?? 'effect',
      user: action?.user ?? '',
      name: action?.name ?? '',
      targets: action?.targets ?? [],
    })),
  }));

/** Enter in the calculator's inputs would submit the battle's form */
const keepEnterInCalculator = (event: React.KeyboardEvent) => {
  if (event.key === 'Enter' && event.target instanceof HTMLInputElement) {
    event.preventDefault();
  }
};

const useActionNameAutocomplete = (): AutocompleteService => {
  const { data: allItems } = useAllItemsQuery();

  const actionNameAutocomplete = useMemo(() => {
    const data: string[] = [];
    if (allItems) {
      data.push(...allItems.map((item) => `item:${item}`));
    }
    const keyWords = [
      ActionKeyWords.FAINTED,
      `${ActionKeyWords.WEATHER} ended`,
      ActionKeyWords.CRIT,
      ActionKeyWords.Z_MOVE,
      ActionKeyWords.MEGA,
      ActionKeyWords.FORME,
      ActionKeyWords.DYNAMAX,
      ActionKeyWords.GIGANTAMAX,
      `dynamax ${ActionKeyWords.ENDED}`,
      `${ActionKeyWords.BURST} into`,
      `${ActionKeyWords.TRANSFORMED} into`,
      `${ActionKeyWords.CURED} the team`,
      `revealed ${ActionKeyWords.ITEM}`,
      `ate ${ActionKeyWords.ITEM}`,
      `lost ${ActionKeyWords.ITEM}`,
      `ability ${ActionKeyWords.SUPPRESSED}`,
      `boosts ${ActionKeyWords.INVERTED}`,
      `boosts ${ActionKeyWords.CLEARED}`,
      `all boosts ${ActionKeyWords.CLEARED}`,
      `negative boosts ${ActionKeyWords.CLEARED}`,
      `${ActionKeyWords.SWAPPED} boosts with`,
      `${ActionKeyWords.COPIED} boosts from`,
      `side conditions ${ActionKeyWords.SWAPPED}`,
    ];
    data.push(...keyWords);
    const STATUSES = ['slp', 'par', 'frz', 'brn', 'psn', 'tox', 'confusion'];
    STATUSES.forEach((status) => {
      data.push(`${status} ${ActionKeyWords.AFFECTED}`);
      data.push(`${ActionKeyWords.CURED} ${status}`);
    });
    const WEATHERS = ['sun', 'rain', 'sandstorm', 'hail'];
    WEATHERS.forEach((weather) => {
      data.push(`${ActionKeyWords.WEATHER} ${weather}`);
    });
    const TYPES = [
      'normal',
      'fire',
      'water',
      'electric',
      'grass',
      'ice',
      'fighting',
      'poison',
      'ground',
      'flying',
      'psychic',
      'bug',
      'rock',
      'ghost',
      'dragon',
      'dark',
      'steel',
      'fairy',
      'stellar',
    ];
    TYPES.forEach((type) => {
      data.push(`${ActionKeyWords.TERA} ${type}`);
    });
    const STATS = ['atk', 'def', 'spa', 'spd', 'spe', 'accuracy', 'evasion'];
    STATS.forEach((stat) => {
      [1, 2, 3, 4, 5, 6].forEach((stage) => {
        data.push(`${stat} ${ActionKeyWords.BOOST_INCREASED} ${stage}`);
        data.push(`${stat} ${ActionKeyWords.BOOST_CHANGED} ${stage}`);
        data.push(`${stat} ${ActionKeyWords.BOOST_DECREASED} ${stage}`);
      });
    });
    const EFFECTS = [
      'gravity',
      'grassy terrain',
      'misty terrain',
      'electric terrain',
      'psychic terrain',
      'trick room',
      'tailwind',
      'reflect',
      'light screen',
      'safeguard',
      'substitute',
      'leech seed',
      'heal block',
      'perish song',
      'encore',
      'disable',
      'aqua ring',
      'focus energy',
      'ingrain',
      'wish',
      'nightmare',
      'curse',
    ];
    EFFECTS.forEach((effect) => {
      data.push(`${effect} ${ActionKeyWords.STARTED}`);
      data.push(`${effect} ${ActionKeyWords.ENDED}`);
    });
    return new AutocompleteService(data);
  }, [allItems]);

  return actionNameAutocomplete;
};

interface QuickActionFormFieldsProps
  extends Pick<ActionFormFieldsProps, 'name' | 'namePrefix' | 'index'> {
  player?: Action['player'];
}

const QuickActionFormFields = ({
  name: baseName,
  player,
}: QuickActionFormFieldsProps) => {
  return (
    <Flex justify="space-between" wrap="wrap">
      <ActionFormItem name={[baseName, 'index']} hidden>
        <Input />
      </ActionFormItem>
      <ActionFormItem name={[baseName, 'player']} label="Player">
        <Select
          className="min-w-[80px]"
          options={playerOptions}
          aria-label="player input"
        />
      </ActionFormItem>
      <ActionFormItem name={[baseName, 'user']} label="User" hidden>
        <PokemonInput player={player} aria-label="user input" />
      </ActionFormItem>
      <ActionFormItem name={[baseName, 'type']}>
        <Select options={typeOptions} aria-label="type input" />
      </ActionFormItem>
      <ActionFormItem name={[baseName, 'name']} label="Name" hidden>
        <ActionNameAutocomplete aria-label="name input" />
      </ActionFormItem>
      <ActionFormItem name={[baseName, 'targets']} label="Targets">
        <PokemonMultiSelect aria-label="targets input" />
      </ActionFormItem>
    </Flex>
  );
};
type QuickTurnFormFieldsProps = Pick<
  TurnFormFieldsProps,
  'name' | 'namePrefix'
>;

const QuickTurnFormFields = ({
  name: baseName,
  namePrefix,
}: QuickTurnFormFieldsProps) => {
  const ActionLabel: Record<number, ReactNode | undefined> = {
    0: <Text>My opening</Text>,
    2: <Text>Rival&apos;s opening</Text>,
    4: <Text>My back</Text>,
    6: <Text>Rival&apos;s back</Text>,
  };
  return (
    <Card>
      <Flex className="mb-3" justify="space-between">
        <Text>Quick battle</Text>
      </Flex>
      <FormItem name={[baseName, 'index']} hidden>
        <Input />
      </FormItem>
      <FormList name={[baseName, 'actions']} rules={[noEmptyListRule]}>
        {(fields, {}, { errors }) => (
          <>
            {fields.map(({ key, name }, index) => (
              <>
                {ActionLabel[index]}
                <QuickActionFormFields
                  key={key}
                  namePrefix={[...(namePrefix ?? []), baseName, 'actions']}
                  name={name}
                  index={index}
                />
              </>
            ))}
            <ErrorList errors={errors} />
          </>
        )}
      </FormList>
    </Card>
  );
};

interface EditBattleProps {
  trainingId: string;
  battle: Battle;
  teams: Team[];
  onCancel: () => void;
  onSuccess?: () => void;
  isQuickEdit?: boolean;
}

const EditBattle = ({
  battle,
  teams,
  onCancel,
  trainingId,
  onSuccess,
  isQuickEdit = false,
}: EditBattleProps) => {
  const queryClient = useQueryClient();
  const [activeTabKey, setActiveTabKey] = useState('0');
  const { team: _, ...battleData } = battle;
  const quickEditBattleData = {
    ...battleData,
    turns: [
      {
        index: 0,
        actions: [0, 1, 2, 3, 4, 5, 6, 7].map((index) => ({
          index,
          user: '',
          name: '',
          type: index < 4 ? ('switch' as const) : ('effect' as const),
          targets: battleData.turns?.[0]?.actions?.[index]?.targets ?? [],
          player: index % 4 < 2 ? ('p1' as const) : ('p2' as const),
        })),
      },
    ],
  };
  const initialData: EditBattleFormData = {
    ...(isQuickEdit ? quickEditBattleData : battleData),
    teamId: battle.team?.id,
    // battles saved before team versions were played with the first one
    teamVersion: battle.team ? (battle.teamVersion ?? 1) : undefined,
    trainingId,
  };
  const { state, form, isPending, onFinish } =
    useFormAction<EditBattleFormData>(
      { success: false, data: initialData },
      editBattle,
      (values) =>
        optimisticBattles(queryClient, trainingId, [
          {
            id: battle.id,
            battle: {
              ...battle,
              ...values,
              season: values.season ? Number(values.season) : undefined,
              team: teams.find((team) => team.id === values.teamId),
            },
          },
        ]),
    );
  const { data: allPokemon } = useAllPokemonQuery();
  const { data: allMoves } = useAllMovesQuery();
  const { data: allAbilities } = useAllAbilitiesQuery();
  const pokemonAutocomplete = useMemo(
    () => new AutocompleteService(allPokemon ?? []),
    [allPokemon],
  );
  const moveAutocomplete = useMemo(
    () => new AutocompleteService(allMoves ?? []),
    [allMoves],
  );
  const abilityAutocomplete = useMemo(
    () => new AutocompleteService(allAbilities ?? []),
    [allAbilities],
  );
  const actionNameAutocomplete = useActionNameAutocomplete();
  const teamsItems: SelectProps['options'] = teams
    .filter((team) => !isOptimisticRecord(team))
    .map(({ name, id }) => ({
      label: name,
      value: id,
    }));
  const selectedTeamId = useWatch('teamId', form);
  const selectedTeam = teams.find((team) => team.id === selectedTeamId);
  const { message } = App.useApp();
  const turns = useWatch('turns', form);
  const format = useWatch('format', form);
  const teamVersion = useWatch('teamVersion', form);
  const calcBattle = useMemo<CalcBattle>(
    () => ({
      turns: completeTurns(turns),
      format: format ?? undefined,
      teamSheets: battle.teamSheets,
      team: selectedTeam,
      teamVersion: teamVersion ?? undefined,
    }),
    [turns, format, battle.teamSheets, selectedTeam, teamVersion],
  );
  const {
    open: calcOpen,
    setOpen: setCalcOpen,
    scenario,
    calcMove,
    ref: calcRef,
  } = useCalcPanel(calcBattle);

  const addToNotes = (line: string) => {
    const notes = (
      (form.getFieldValue('notes') as string | undefined) ?? ''
    ).trimEnd();
    // a list item, as Markdown joins lines of a paragraph
    form.setFieldValue('notes', `${notes}${notes ? '\n' : ''}- ${line}`);
    void message.success('Added to notes');
  };
  const versionItems: SelectProps['options'] = Array.from(
    { length: selectedTeam?.version ?? 0 },
    (_, index) => {
      const version = selectedTeam!.version - index;
      return {
        label: index === 0 ? `v${version} (current)` : `v${version}`,
        value: version,
      };
    },
  );
  const battleTeamPokemon: string[] =
    battle.team?.parsedTeam
      .map(({ species }) => species)
      .filter((p) => p !== undefined) ?? [];

  const interceptOnFinish = async (data: EditBattleFormData) => {
    // Validate the form to enforce noEmptyListRule before submission
    await form.validateFields();

    for (let i = 0; i < data.turns.length; i++) {
      const turn = data.turns[i];
      if (!turn.actions || turn.actions.length === 0) {
        setActiveTabKey(i.toString()); // Switch to the problematic turn
        return;
      }
    }

    // Set proper indices before submission
    data.turns.forEach((turn, index) => {
      turn.index = index;
      turn.actions.forEach((action, actionIndex) => {
        action.index = actionIndex;
      });
    });

    return onFinish(data);
  };

  useEffect(() => {
    if (state.success) {
      onSuccess?.();
    }
  }, [state.success, form, onSuccess, trainingId, battle]);

  return (
    <EditBattleFormContext.Provider
      value={{
        form,
        pokemonAutocomplete,
        moveAutocomplete,
        abilityAutocomplete,
        actionNameAutocomplete,
        baseP1Pokemon: [
          ...getOptions({
            searchText: '',
            player: 'p1',
            form,
            pokemonAutocomplete,
          }),
          ...battleTeamPokemon,
        ],
        baseP2Pokemon: getOptions({
          searchText: '',
          player: 'p2',
          form,
          pokemonAutocomplete,
        }),
        onCalc: calcMove,
      }}
    >
      <BattleForm
        name="editBattle"
        form={form}
        scrollToFirstError
        initialValues={initialData}
        onFinish={(values) => void interceptOnFinish(values)}
      >
        {'error' in state && (
          <FormItem>
            <Alert message={state.error} type="error" />
          </FormItem>
        )}
        <BattleFormItem name="id" hidden>
          <Input />
        </BattleFormItem>
        <BattleFormItem name="trainingId" hidden>
          <Input />
        </BattleFormItem>
        <BattleFormItem
          name="name"
          rules={[{ required: true, message: 'Please enter a name' }]}
          validateStatus={getValidateStatus(state, 'name', isPending)}
        >
          <Input placeholder="Name" />
        </BattleFormItem>
        <BattleFormItem
          name="result"
          validateStatus={getValidateStatus(state, 'result', isPending)}
        >
          <Select
            placeholder="Result"
            options={resultOptions}
            aria-label="result input"
          />
        </BattleFormItem>
        <Flex justify="space-between" wrap gap="small">
          <BattleFormItem
            name="format"
            validateStatus={getValidateStatus(state, 'format', isPending)}
          >
            <FormatInput additionalYearOptions={[{ value: null }]} />
          </BattleFormItem>
          <Flex wrap gap="small">
            <BattleFormItem name="teamId" label="Team">
              <Select
                placeholder="Team"
                className="min-w-[200px]"
                options={[{ value: null }, ...teamsItems]}
                aria-label="teams select"
                // a battle moved to another team was played with its current version
                onChange={(id?: string | null) =>
                  form.setFieldValue(
                    'teamVersion',
                    teams.find((team) => team.id === id)?.version,
                  )
                }
              />
            </BattleFormItem>
            <BattleFormItem
              name="teamVersion"
              label="Version"
              hidden={!selectedTeam}
            >
              <Select
                className="min-w-[130px]"
                options={versionItems}
                aria-label="team version select"
              />
            </BattleFormItem>
          </Flex>
        </Flex>
        <div className="mb-6" onKeyDown={keepEnterInCalculator}>
          <BattleCalculatorPanel
            ref={calcRef}
            open={calcOpen}
            onOpenChange={setCalcOpen}
            battle={calcBattle}
            scenario={scenario}
            onAddToNotes={addToNotes}
          />
        </div>
        <BattleFormItem
          name="notes"
          validateStatus={getValidateStatus(state, 'notes', isPending)}
        >
          <Input.TextArea placeholder="Notes" rows={4} />
        </BattleFormItem>
        {
          <FormList name="turns" rules={[noEmptyListRule]}>
            {(fields, { add, remove, move }, { errors }) => (
              <FormItem>
                {isQuickEdit ? (
                  fields.map(({ key, name }) => (
                    <QuickTurnFormFields key={key} name={name} />
                  ))
                ) : (
                  <TurnsTabs
                    fields={fields}
                    add={add}
                    remove={remove}
                    move={move}
                    activeTabKey={activeTabKey}
                    setActiveTabKey={setActiveTabKey}
                  />
                )}
                <ErrorList errors={errors} />
              </FormItem>
            )}
          </FormList>
        }

        <FormItem>
          <Flex gap={3}>
            <Button onClick={onCancel} disabled={isPending}>
              Cancel
            </Button>
            <Button type="primary" htmlType="submit" loading={isPending}>
              Save
            </Button>
          </Flex>
        </FormItem>
      </BattleForm>
    </EditBattleFormContext.Provider>
  );
};

export default EditBattle;
