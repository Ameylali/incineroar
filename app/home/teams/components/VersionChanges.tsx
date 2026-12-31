import { EditOutlined, MinusOutlined, PlusOutlined } from '@ant-design/icons';
import { Flex, Tag, theme } from 'antd';
import Text from 'antd/es/typography/Text';
import { Fragment, ReactNode } from 'react';

import ItemSprite from '@/src/components/ItemSprite';
import PokemonSprite from '@/src/components/PokemonSprite';
import TypeBadge from '@/src/components/TypeBadge';
import {
  PokemonChange,
  SetChange,
  StatSystem,
  TeamVersionSummary,
} from '@/src/types/api';
import { normalizeSpeciesName } from '@/src/utils/string';
import { tintedStyle } from '@/src/utils/style';

const FIELD_LABELS: Record<SetChange['field'], string> = {
  item: 'Item',
  ability: 'Ability',
  nature: 'Nature',
  teraType: 'Tera Type',
  moves: 'Moves',
  evs: 'EVs',
  ivs: 'IVs',
};

const fieldLabel = (field: SetChange['field'], statSystem: StatSystem) =>
  field === 'evs' && statSystem === 'sp' ? 'SP' : FIELD_LABELS[field];

const useChangeColors = () => {
  const { token } = theme.useToken();
  return {
    added: token.colorChartWin,
    removed: token.colorChartLose,
    changed: token.colorLink,
  };
};

const CHANGE_TAGS = {
  added: { label: 'Added', Icon: PlusOutlined },
  removed: { label: 'Removed', Icon: MinusOutlined },
  changed: { label: 'Changed', Icon: EditOutlined },
};

const MoveTags = ({
  moves,
  change,
}: {
  moves?: string;
  change: 'added' | 'removed';
}) => {
  const colors = useChangeColors();
  const { Icon } = CHANGE_TAGS[change];
  return moves?.split(', ').map((move) => (
    <Tag
      key={move}
      className="m-0"
      icon={<Icon aria-hidden />}
      style={tintedStyle(colors[change])}
    >
      <span className="sr-only">{`${change} `}</span>
      {move}
    </Tag>
  ));
};

const Value = ({
  field,
  value,
}: {
  field: SetChange['field'];
  value: string;
}) => {
  if (field === 'teraType') return <TypeBadge type={value} />;
  if (field === 'item') {
    return (
      <Flex component="span" gap={4} align="center" className="inline-flex">
        <ItemSprite item={value} width={20} height={20} />
        {value}
      </Flex>
    );
  }
  return value;
};

const FieldChange = ({ field, from, to }: SetChange) => {
  const colors = useChangeColors();
  if (field === 'moves') {
    return (
      <Flex wrap gap={4}>
        <MoveTags moves={from} change="removed" />
        <MoveTags moves={to} change="added" />
      </Flex>
    );
  }
  const side = (value: string | undefined, change: 'added' | 'removed') => {
    if (value === undefined) {
      return (
        <Text type="secondary" italic>
          none
        </Text>
      );
    }
    const Element = change === 'removed' ? 'del' : 'ins';
    return (
      <Element style={{ color: colors[change] }}>
        <Value field={field} value={value} />
      </Element>
    );
  };
  return (
    <span>
      {side(from, 'removed')}
      {' → '}
      {side(to, 'added')}
    </span>
  );
};

const Change = ({
  change: { species, change, fields },
  statSystem,
}: {
  change: PokemonChange;
  statSystem: StatSystem;
}) => {
  const { token } = theme.useToken();
  const colors = useChangeColors();
  const { label, Icon } = CHANGE_TAGS[change];
  const details: ReactNode = fields.length > 0 && (
    <dl className="m-0 mt-2 grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1">
      {fields.map((field) => (
        <Fragment key={field.field}>
          <dt>
            <Text type="secondary">{fieldLabel(field.field, statSystem)}</Text>
          </dt>
          <dd className="m-0">
            <FieldChange {...field} />
          </dd>
        </Fragment>
      ))}
    </dl>
  );
  return (
    <li
      className="rounded-lg border border-solid p-2"
      style={{ borderColor: token.colorBorderSecondary }}
    >
      <Flex wrap gap="small" align="center">
        <div className={change === 'removed' ? 'opacity-50' : undefined}>
          <PokemonSprite
            pokemon={normalizeSpeciesName(species)}
            width={32}
            height={32}
          />
        </div>
        <Text strong>{species}</Text>
        <Tag
          className="m-0"
          icon={<Icon aria-hidden />}
          style={tintedStyle(colors[change])}
        >
          {label}
        </Tag>
      </Flex>
      {details}
    </li>
  );
};

interface VersionChangesProps {
  summary: TeamVersionSummary;
  statSystem: StatSystem;
}

/** What changed in a version since the one before, Pokémon by Pokémon */
const VersionChanges = ({ summary, statSystem }: VersionChangesProps) => {
  const { version, changes, data } = summary;
  if (version === 1 && data !== undefined) {
    return <Text type="secondary">The first version</Text>;
  }
  if (!changes) return null;
  if (!changes.length) {
    return <Text type="secondary">{`Same sets as v${version - 1}`}</Text>;
  }
  return (
    <Flex vertical gap="small">
      <Text type="secondary">{`Since v${version - 1}:`}</Text>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {changes.map((change) => (
          <Change
            key={`${change.change}-${change.species}`}
            change={change}
            statSystem={statSystem}
          />
        ))}
      </ul>
    </Flex>
  );
};

export default VersionChanges;
