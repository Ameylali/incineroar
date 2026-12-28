import { Layout } from 'antd';
import { Content } from 'antd/es/layout/layout';
import { Metadata } from 'next';

import { privateMetadata } from '@/src/utils/seo';

export const metadata: Metadata = {
  ...privateMetadata,
  title: 'Sign in',
  description:
    'Sign in to FakeOut Labs to manage your Pokémon teams and training battles.',
};

const LoginLayout = ({ children }: LayoutProps<'/auth'>) => {
  return (
    <Layout>
      <Content className="h-dvh p-5">{children}</Content>
    </Layout>
  );
};

export default LoginLayout;
