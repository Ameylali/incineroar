import { CalculatorOutlined } from '@ant-design/icons';
import { Button, Col, Row, theme } from 'antd';
import Text from 'antd/es/typography/Text';
import React from 'react';

import { ActionKeyWords } from '@/src/services/pokemon/battle';
import { type Action } from '@/src/types/api';
import { capitalize } from '@/src/utils/string';

interface PokemonNameProps {
  player?: Action['player'];
  pokemon: string;
}

const PokemonName = ({ player: playerProp, pokemon }: PokemonNameProps) => {
  const { token } = theme.useToken();

  const PLAYER_COLOR_MAP: Record<string, string> = {
    p1: token.colorPlayerP1,
    p2: token.colorPlayerP2,
  };

  const player =
    (pokemon.includes(':') ? pokemon.split(':')[0] : undefined) ?? playerProp;

  if (pokemon === '') return <Text>-</Text>;

  if (!player) {
    return <Text>{pokemon}</Text>;
  }

  return (
    <Text style={{ color: PLAYER_COLOR_MAP[player] ?? token.colorWhite }} code>
      {pokemon}
    </Text>
  );
};

const KEYWORDS = Object.values(ActionKeyWords);
// Longest first, so that "ability changed" wins over "changed"
const KEYWORD_WORDS = KEYWORDS.map((keyword) => keyword.split(' ')).sort(
  (a, b) => b.length - a.length,
);

const tokenize = (text: string) => {
  const words = text.split(' ');
  const tokens: string[] = [];
  for (let index = 0; index < words.length; ) {
    const length =
      KEYWORD_WORDS.find((keyword) =>
        keyword.every((word, offset) => words[index + offset] === word),
      )?.length ?? 1;
    tokens.push(words.slice(index, index + length).join(' '));
    index += length;
  }
  return tokens;
};

const formatText = (text: string) => {
  const { token } = theme.useToken();
  const tokenized = tokenize(text);
  const formatted: React.ReactNode[] = [];
  let flags: {
    prevTokenWasItem?: boolean;
    prevTokenWasMove?: boolean;
    prevTokenWasAbility?: boolean;
  } = {};

  for (const textToken of tokenized) {
    if (KEYWORDS.includes(textToken)) {
      formatted.push(
        <Text strong style={{ color: token.colorKeyword }}>
          {textToken}
        </Text>,
      );
    } else {
      if (
        flags.prevTokenWasItem ||
        flags.prevTokenWasMove ||
        flags.prevTokenWasAbility
      ) {
        formatted.push(<Text code>{textToken}</Text>);
      } else {
        formatted.push(textToken);
      }
    }
    flags = {};
    if (textToken.startsWith('item:')) {
      flags.prevTokenWasItem = true;
    }
    if (textToken.startsWith('move:')) {
      flags.prevTokenWasMove = true;
    }
    if (textToken.startsWith('ability:')) {
      flags.prevTokenWasAbility = true;
    }
    formatted.push(<span> </span>);
  }

  void formatted.pop(); // Remove last space
  return formatted;
};

const ActionName = ({ name }: { name: string }) => {
  return <Text>{formatText(name)}</Text>;
};

interface ActionProps {
  action: Action;
  /** Opens the damage calculator at this move */
  onCalc?: () => void;
}

const Action = ({ action, onCalc }: ActionProps) => {
  const user = action.user.split(':').pop();
  // On narrow screens the name and targets move to their own lines
  return (
    <Row className="mb-2 md:mb-0">
      <Col xs={2} md={2}>
        <Text>{`${action.index + 1}.`}</Text>
      </Col>
      <Col xs={14} md={5}>
        <PokemonName player={action.player} pokemon={action.user} />
      </Col>
      <Col xs={8} md={2}>
        <Text>{capitalize(action.type)}</Text>
      </Col>
      <Col xs={{ span: 22, offset: 2 }} md={{ span: 10, offset: 0 }}>
        <ActionName name={action.name} />
        {onCalc && action.type === 'move' && user && (
          <Button
            type="text"
            size="small"
            className="ml-1"
            icon={<CalculatorOutlined />}
            aria-label={`Calc ${action.name} from ${user}`}
            title="Calc this move"
            onClick={onCalc}
          />
        )}
      </Col>
      <Col xs={{ span: 22, offset: 2 }} md={{ span: 5, offset: 0 }}>
        <ul>
          {action.targets.map((val, index) => (
            <li key={index}>
              <PokemonName player={action.player} pokemon={val} />
            </li>
          ))}
        </ul>
      </Col>
    </Row>
  );
};

export default Action;
