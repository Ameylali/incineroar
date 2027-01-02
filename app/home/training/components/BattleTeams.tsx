import { Card, Col, Flex, Row, Tag } from 'antd';
import Text from 'antd/es/typography/Text';

import { speciesName } from '@/src/components/damage/options';
import PokemonSprite from '@/src/components/PokemonSprite';
import { TeamSheet } from '@/src/types/api';
import {
  BattleKnowledge,
  knownBuild,
  KnownPokemon,
  Side,
} from '@/src/utils/battle-knowledge';

const SHEET_LABELS: Record<TeamSheet['source'], string> = {
  'open-team-sheet': 'Open team sheet',
  'team-preview': 'Team preview',
};

const SIDES: { side: Side; title: string }[] = [
  { side: 'p1', title: 'Your team' },
  { side: 'p2', title: "Rival's team" },
];

const KnownPokemonRow = ({ pokemon }: { pokemon: KnownPokemon }) => {
  const { item, ability, teraType, moves } = knownBuild(pokemon);
  const name = speciesName(pokemon.species);
  const details = [
    item?.value,
    ability?.value,
    teraType && `Tera ${teraType.value}`,
  ].filter(Boolean);
  return (
    <li className="flex list-none items-start gap-2">
      <div
        className="h-10 w-10 shrink-0"
        style={pokemon.appeared ? undefined : { filter: 'grayscale(1)' }}
      >
        <PokemonSprite pokemon={pokemon.species} width="100%" height="100%" />
      </div>
      <Flex vertical gap={2} className="min-w-0">
        <Flex gap={4} align="center" wrap>
          <Text strong>{name}</Text>
          {pokemon.mega && (
            <Tag bordered={false}>{speciesName(pokemon.mega)}</Tag>
          )}
          {!pokemon.appeared && <Tag bordered={false}>{"Didn't come out"}</Tag>}
        </Flex>
        {details.length > 0 && (
          <Text type="secondary" className="text-xs">
            {details.join(' · ')}
          </Text>
        )}
        {moves.length > 0 && (
          <Text className="text-xs">
            {moves.map(({ value }) => value).join(' · ')}
          </Text>
        )}
      </Flex>
    </li>
  );
};

/**
 * Each side's Pokémon: its team sheet or preview, and what the turns showed
 * of them
 */
const BattleTeams = ({ knowledge }: { knowledge: BattleKnowledge }) => (
  <Row gutter={[8, 8]}>
    {SIDES.map(({ side, title }) => {
      const { pokemon, sheet } = knowledge[side];
      return (
        <Col key={side} xs={24} md={12}>
          <Card
            size="small"
            title={title}
            extra={sheet && <Tag bordered={false}>{SHEET_LABELS[sheet]}</Tag>}
            className="h-full"
          >
            {pokemon.length ? (
              <ul aria-label={title} className="m-0 flex flex-col gap-2 p-0">
                {pokemon.map((known) => (
                  <KnownPokemonRow key={known.species} pokemon={known} />
                ))}
              </ul>
            ) : (
              <Text type="secondary">No Pokémon showed yet</Text>
            )}
          </Card>
        </Col>
      );
    })}
  </Row>
);

export default BattleTeams;
