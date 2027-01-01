'use client';

import { EyeInvisibleOutlined, EyeOutlined } from '@ant-design/icons';
import { Button, Flex } from 'antd';
import { ReactNode, useId, useState } from 'react';

interface VersionPasteProps {
  paste: string;
  // Buttons shown next to the toggle, whether the paste is shown or not
  actions: ReactNode;
}

const VersionPaste = ({ paste, actions }: VersionPasteProps) => {
  const [shown, setShown] = useState(false);
  const id = useId();

  return (
    <Flex vertical gap="small">
      <Flex wrap gap="small">
        <Button
          icon={shown ? <EyeInvisibleOutlined /> : <EyeOutlined />}
          aria-expanded={shown}
          aria-controls={shown ? id : undefined}
          onClick={() => setShown(!shown)}
        >
          {shown ? 'Hide paste' : 'Show paste'}
        </Button>
        {actions}
      </Flex>
      {shown && (
        <pre
          id={id}
          className="m-0 max-h-80 overflow-auto text-sm break-words whitespace-pre-wrap"
        >
          {paste}
        </pre>
      )}
    </Flex>
  );
};

export default VersionPaste;
