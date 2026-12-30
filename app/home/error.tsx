'use client';

import { useQueryErrorResetBoundary } from '@tanstack/react-query';
import { Button, Result } from 'antd';
import Title from 'antd/es/typography/Title';
import { Route } from 'next';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';

import { isNotFoundError } from '@/src/utils/http-errors';

const Error = ({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) => {
  const { reset: resetQueries } = useQueryErrorResetBoundary();
  const router = useRouter();
  const section = usePathname().split('/')[2];
  const restAll = () => {
    resetQueries();
    reset();
  };

  useEffect(() => {
    console.error(error);
  }, [error]);

  if (isNotFoundError(error)) {
    return (
      <Result
        status="404"
        title="Not found"
        subTitle="It may have been deleted, or the link is wrong."
        extra={
          <Button
            type="primary"
            onClick={() => router.push(`/home/${section}` as Route)}
          >
            Back to {section}
          </Button>
        }
      />
    );
  }

  return (
    <>
      <Title level={2}>Something went wrong!</Title>
      <Button type="primary" onClick={() => restAll()}>
        Try again
      </Button>
    </>
  );
};

export default Error;
