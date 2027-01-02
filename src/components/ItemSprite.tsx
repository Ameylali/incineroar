import useItemQuery from '../hooks/useItemQuery';
import SpriteImage from './SpriteImage';

interface ItemSpriteProps {
  item?: string;
  width?: number | string;
  height?: number | string;
}

const ItemSprite = ({
  item,
  width = 'auto',
  height = 'auto',
}: ItemSpriteProps) => {
  const { data } = useItemQuery(item);

  return (
    <SpriteImage
      src={data?.sprites.default}
      title={item || 'unknown'}
      width={width}
      height={height}
    />
  );
};

export default ItemSprite;
