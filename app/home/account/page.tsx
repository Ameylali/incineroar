'use client';

import { Flex } from 'antd';
import Text from 'antd/es/typography/Text';
import Title from 'antd/es/typography/Title';

import useUserQuery from '@/src/hooks/useUserQuery';

import ChangePasswordForm from './components/ChangePasswordForm';

const Page = () => {
  const { data: user } = useUserQuery();

  return (
    <Flex vertical gap="middle">
      <div>
        <Title level={2}>Account</Title>
        <Text>
          Signed in as <Text strong>{user.username}</Text>
        </Text>
      </div>
      <ChangePasswordForm />
    </Flex>
  );
};

export default Page;
