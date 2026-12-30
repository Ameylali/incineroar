'use client';

import {
  DotChartOutlined,
  FileDoneOutlined,
  LinkOutlined,
  LogoutOutlined,
  MenuOutlined,
  ReconciliationOutlined,
  UserOutlined,
} from '@ant-design/icons';
import {
  Breadcrumb,
  Button,
  Col,
  Drawer,
  Flex,
  Layout,
  Menu,
  MenuProps,
  Result,
  Row,
  Skeleton,
} from 'antd';
import { Content, Header } from 'antd/es/layout/layout';
import Sider from 'antd/es/layout/Sider';
import Title from 'antd/es/typography/Title';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import { PropsWithChildren, ReactNode, useEffect, useState } from 'react';

import foLabsLogo from '@/public/fo-labs.svg';
import pokeballIcon from '@/public/pokeball.svg';
import useBreadcrumbs from '@/src/hooks/useBreadcrumbs';
import useIsMobile from '@/src/hooks/useIsMobile';
import {
  isSessionRejected,
  useClientUserQuery,
} from '@/src/hooks/useUserQuery';
import { queryClient } from '@/src/utils/query-clients';

import { endRejectedSession, signOut } from '../../actions';

const menuPaths = {
  teams: '/home/teams',
  metagame: '/home/metagame',
  training: '/home/training',
  tools: '/home/tools',
  'admin-metagame': '/home/metagame/admin',
  account: '/home/account',
} as const;

// Both menus select the item of the current page, so only one item is ever
// selected. The longest path wins: /home/metagame/admin is Admin > Metagame
const selectedMenuKeys = (pathname: string) =>
  Object.entries(menuPaths)
    .filter(([, path]) => pathname === path || pathname.startsWith(`${path}/`))
    .sort(([, a], [, b]) => b.length - a.length)
    .slice(0, 1)
    .map(([key]) => key);

// The body background is light unless the OS prefers dark, so states shown
// outside the app shell need their own themed background
const FullPage = ({ children }: PropsWithChildren) => (
  <Layout className="h-dvh">
    <Content className="p-3">{children}</Content>
  </Layout>
);

const ContentLayout = ({ children }: PropsWithChildren) => {
  const breadcrumbs = useBreadcrumbs();

  return (
    <Flex vertical gap={30} className="h-full">
      {breadcrumbs.length > 1 && (
        <section>
          <Row>
            <Col>
              <Breadcrumb items={breadcrumbs} />
            </Col>
          </Row>
        </section>
      )}
      <section className="h-full overflow-y-auto" tabIndex={0}>
        {children}
      </section>
    </Flex>
  );
};

const AppLayout = ({ children }: Readonly<{ children: ReactNode }>) => {
  const [collapsed, setCollapsed] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const isMobile = useIsMobile();
  const router = useRouter();
  const pathname = usePathname();
  const { data: user, isLoading, error, refetch } = useClientUserQuery();
  const sessionRejected = isSessionRejected(error);

  useEffect(() => {
    if (sessionRejected) {
      queryClient.clear();
      void endRejectedSession();
    }
  }, [sessionRejected]);

  const handleSignOut = () => {
    queryClient.clear();
    void signOut();
  };

  if (isLoading || sessionRejected) {
    return (
      <FullPage>
        <Skeleton active />
      </FullPage>
    );
  }

  if (!user) {
    return (
      <FullPage>
        <Result
          status="error"
          title="Could not load your account"
          subTitle="Check your connection and try again."
          extra={[
            <Button key="retry" type="primary" onClick={() => void refetch()}>
              Try again
            </Button>,
            <Button key="signout" onClick={handleSignOut}>
              Sign out
            </Button>,
          ]}
        />
      </FullPage>
    );
  }

  const UpperMenuItems: MenuProps['items'] = [
    {
      label: 'Teams',
      key: 'teams',
      icon: <Image src={pokeballIcon as string} alt="pokeball" width={14} />,
      onClick: () => router.push(menuPaths.teams),
    },
    {
      label: 'Metagame',
      key: 'metagame',
      icon: <DotChartOutlined />,
      onClick: () => router.push(menuPaths.metagame),
    },
    {
      label: 'Training',
      key: 'training',
      icon: <ReconciliationOutlined />,
      onClick: () => router.push(menuPaths.training),
    },
    {
      label: 'Other Tools',
      key: 'tools',
      icon: <LinkOutlined />,
      onClick: () => router.push(menuPaths.tools),
    },
    user.role === 'admin'
      ? {
          label: 'Admin',
          key: 'team-judge',
          icon: <FileDoneOutlined />,
          children: [
            {
              label: 'Metagame',
              key: 'admin-metagame',
              onClick: () => router.push(menuPaths['admin-metagame']),
            },
          ],
        }
      : null,
  ];

  const LowerMenuItems: MenuProps['items'] = [
    {
      label: 'Account',
      key: 'account',
      icon: <UserOutlined />,
      onClick: () => router.push(menuPaths.account),
    },
    {
      label: 'Sign out',
      key: 'signout',
      icon: <LogoutOutlined />,
      onClick: handleSignOut,
    },
  ];

  const closeMenu = () => setIsMenuOpen(false);
  const selectedKeys = selectedMenuKeys(pathname);
  const upperMenu = (
    <Menu
      theme="light"
      mode="inline"
      items={UpperMenuItems}
      selectedKeys={selectedKeys}
      onClick={closeMenu}
    />
  );
  const lowerMenu = (
    <Menu
      theme="light"
      mode="inline"
      items={LowerMenuItems}
      selectedKeys={selectedKeys}
      onClick={closeMenu}
    />
  );

  // Only the navigation differs between layouts, so the page is not remounted
  // (and does not lose unsaved input) when a phone is rotated
  return (
    <Layout className={`flex h-dvh ${isMobile ? 'flex-col' : 'flex-row'}`}>
      {isMobile ? (
        <Header className="flex items-center gap-2">
          <Button
            type="text"
            icon={<MenuOutlined />}
            aria-label="Open menu"
            onClick={() => setIsMenuOpen(true)}
          />
          <Title className="m-0 text-lg text-white">FakeOut Labs</Title>
        </Header>
      ) : (
        <Sider
          width={180}
          collapsible
          collapsed={collapsed}
          onCollapse={(value) => setCollapsed(value)}
        >
          <Flex vertical justify="space-between" className="h-full">
            <Flex vertical className="pt-2">
              {collapsed ? (
                <Image
                  className="self-center"
                  src={foLabsLogo as string}
                  alt="fakeout labs"
                  width={30}
                />
              ) : (
                <Title className="ml-3 text-white">FakeOut Labs</Title>
              )}
              {upperMenu}
            </Flex>
            <Flex vertical>{lowerMenu}</Flex>
          </Flex>
        </Sider>
      )}
      <Layout>
        <Content className="h-full p-3">
          <ContentLayout>{children}</ContentLayout>
        </Content>
      </Layout>
      {isMobile && (
        <Drawer
          title="FakeOut Labs"
          placement="left"
          width={240}
          open={isMenuOpen}
          onClose={closeMenu}
          styles={{ body: { padding: 0 } }}
        >
          <Flex vertical justify="space-between" className="h-full">
            {upperMenu}
            {lowerMenu}
          </Flex>
        </Drawer>
      )}
    </Layout>
  );
};

export default AppLayout;
