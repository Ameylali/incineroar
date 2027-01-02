import usePokemonQuery from '../hooks/usePokemonQuery';
import SpriteImage from './SpriteImage';

interface PokemonSpriteProps {
  pokemon?: string;
  width?: number | string;
  height?: number | string;
}

const PokemonSprite = ({
  pokemon,
  width = 'auto',
  height = 'auto',
}: PokemonSpriteProps) => {
  const { data } = usePokemonQuery(pokemon);

  return (
    <SpriteImage
      src={data?.sprites.front_default}
      title={pokemon || 'unknown'}
      width={width}
      height={height}
    />
  );
};

export default PokemonSprite;
