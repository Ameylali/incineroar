import { Flex } from 'antd';

import PokemonSprite from '@/src/components/PokemonSprite';
import { type PokemonSet } from '@/src/services/pokemon';

interface TeamPreviewProps {
  team: Partial<PokemonSet>[];
}

const TeamPreview = ({ team }: TeamPreviewProps) => {
  return (
    <Flex wrap className="min-w-30">
      {team.map((pokemon, index) => (
        <div key={index} className="relative h-10 w-10">
          <PokemonSprite
            pokemon={pokemon?.species}
            width="100%"
            height="100%"
          />
        </div>
      ))}
    </Flex>
  );
};

export default TeamPreview;
