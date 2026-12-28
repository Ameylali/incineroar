'use client';

import '@ant-design/v5-patch-for-react-19';

import { StyleProvider } from '@ant-design/cssinjs';
import { AntdRegistry } from '@ant-design/nextjs-registry';
import { QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import { App } from 'antd';
import ConfigProvider from 'antd/es/config-provider';
import { ReactNode } from 'react';

import { queryClient } from '@/src/utils/query-clients';
import { theme } from '@/src/utils/theme';

const Providers = ({ children }: { children: ReactNode }) => (
  <AntdRegistry>
    <QueryClientProvider client={queryClient}>
      <ConfigProvider theme={theme}>
        <StyleProvider layer>
          <App component={false}>{children}</App>
        </StyleProvider>
      </ConfigProvider>
      {process.env.NEXT_PUBLIC_ENVIRONMENT === 'dev' && <ReactQueryDevtools />}
    </QueryClientProvider>
  </AntdRegistry>
);

export default Providers;
