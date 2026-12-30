import { Empty } from 'antd';
import { PropsWithChildren } from 'react';

const TableEmpty = ({
  description,
  children,
}: PropsWithChildren<{ description: string }>) => (
  <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={description}>
    {children}
  </Empty>
);

export default TableEmpty;
