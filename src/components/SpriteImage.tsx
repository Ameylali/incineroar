import { FileImageOutlined } from '@ant-design/icons';
import { Tooltip } from 'antd';
import Image from 'next/image';
import { useState } from 'react';

interface SpriteImageProps {
  src?: string | null;
  title: string;
  width: number | string;
  height: number | string;
}

const SpriteImage = ({ src, title, width, height }: SpriteImageProps) => {
  const [failedSrc, setFailedSrc] = useState<string>();

  if (!src || src === failedSrc) {
    return (
      <Tooltip title={title}>
        <FileImageOutlined aria-label={title} style={{ fontSize: width }} />
      </Tooltip>
    );
  }
  return (
    <div style={{ width, height, position: 'relative' }}>
      <Image
        src={src}
        alt={title}
        title={title}
        sizes={`${width}px`}
        quality={100}
        fill
        style={{ objectFit: 'contain' }}
        onError={() => setFailedSrc(src)}
      />
    </div>
  );
};

export default SpriteImage;
