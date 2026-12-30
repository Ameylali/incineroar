'use client';

import '@ant-design/v5-patch-for-react-19';

import { StyleProvider } from '@ant-design/cssinjs';
import { IconProvider } from '@ant-design/icons';
import { AntdRegistry } from '@ant-design/nextjs-registry';
import { QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import { App } from 'antd';
import ConfigProvider from 'antd/es/config-provider';
import { ReactNode } from 'react';

import { queryClient } from '@/src/utils/query-clients';
import { theme } from '@/src/utils/theme';

// antd only configures the older icon package it ships with, not the app's
const iconConfig = { layer: 'antd' };

const Providers = ({ children }: { children: ReactNode }) => (
  <AntdRegistry>
    <QueryClientProvider client={queryClient}>
      {/* above ConfigProvider, which reads it to layer antd's own icon styles */}
      <StyleProvider layer>
        <ConfigProvider theme={theme}>
          <IconProvider value={iconConfig}>
            <App component={false}>{children}</App>
          </IconProvider>
        </ConfigProvider>
      </StyleProvider>
      {process.env.NEXT_PUBLIC_ENVIRONMENT === 'dev' && <ReactQueryDevtools />}
    </QueryClientProvider>
  </AntdRegistry>
);

export default Providers;
