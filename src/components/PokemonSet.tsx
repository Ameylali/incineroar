import { Col, Flex, List, Progress, Row } from 'antd';
import Item from 'antd/es/list/Item';
import Text from 'antd/es/typography/Text';
import Title from 'antd/es/typography/Title';

import { PokemonSet as PokemonSetType } from '@/src/services/pokemon';
import { STAT_POINT_LIMITS } from '@/src/services/pokemon/team';
import { StatSystem } from '@/src/types/api';

import ItemSprite from './ItemSprite';
import PokemonSprite from './PokemonSprite';
import TypeBadge from './TypeBadge';

const SPREADS = {
  evs: { label: 'Evs', unit: 'EVs', max: 252 },
  sp: { label: 'SP', unit: 'SP', max: STAT_POINT_LIMITS.perStat },
} as const;

const StatSpread = ({
  value,
  stat,
  statSystem,
}: {
  value?: number;
  stat: string;
  statSystem: StatSystem;
}) => {
  const { unit, max } = SPREADS[statSystem];
  return (
    <Item>
      <Flex gap={2} className="w-full">
        <Text className="w-[2rem]">{stat}</Text>
        <Progress
          percent={((value ?? 0) / max) * 100}
          showInfo={false}
          aria-label={`${stat} ${unit}`}
        />
        <Text className="w-[2rem] text-right">{value ?? ''}</Text>
      </Flex>
    </Item>
  );
};

interface PokemonSetProps {
  pokemon: Partial<PokemonSetType>;
  statSystem?: StatSystem;
}

const PokemonSet = ({ pokemon, statSystem = 'evs' }: PokemonSetProps) => {
  const properties = [
    { label: 'Ability', value: pokemon.ability },
    { label: 'Item', value: pokemon.item },
    { label: 'Nature', value: pokemon.nature },
    // Pokémon Champions has no Terastallization
    ...(statSystem === 'sp'
      ? []
      : [{ label: 'Tera type', value: <TypeBadge type={pokemon.teraType} /> }]),
  ];
  const evsList = Object.keys(pokemon.evs ?? {}).map((key) => ({
    stat: key,
    value: pokemon.evs?.[key as keyof PokemonSetType['evs']],
  }));
  return (
    <div className="p-3">
      <Row>
        <Col span={6}>
          <ItemSprite item={pokemon.item} width={30} height={30} />
          <Flex
            justify="center"
            align="center"
            style={{ width: '100%', height: '100%' }}
          >
            <PokemonSprite
              pokemon={pokemon.species}
              width="100%"
              height="100%"
            />
          </Flex>
        </Col>
        <Col span={18}>
          <Title level={3}>{pokemon.species ?? ''}</Title>
          <List
            dataSource={properties}
            renderItem={({ label, value }) => (
              <Item>
                <Text>
                  {`${label}: `}
                  {value ?? ''}
                </Text>
              </Item>
            )}
          />
        </Col>
      </Row>
      <Row wrap={false}>
        <Col flex="4rem">
          {/* Same vertical padding as the list items beside it */}
          <Text className="block py-3">Moves:</Text>
        </Col>
        <Col flex="1">
          <List
            itemLayout="horizontal"
            dataSource={pokemon.moves || []}
            renderItem={(move) => <Item>{move}</Item>}
          ></List>
        </Col>
      </Row>
      <Row wrap={false}>
        <Col flex="4rem">
          <Text className="block py-3">{`${SPREADS[statSystem].label}:`}</Text>
        </Col>
        <Col flex="1">
          <List
            itemLayout="horizontal"
            dataSource={evsList || []}
            renderItem={({ stat, value }) => (
              <StatSpread stat={stat} value={value} statSystem={statSystem} />
            )}
          ></List>
        </Col>
      </Row>
    </div>
  );
};

export default PokemonSet;
