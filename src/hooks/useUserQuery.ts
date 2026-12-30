import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import axios from 'axios';

import { UserKeys } from '../constants/query-keys';
import { GET_ME } from '../types/endpoints';

const getUser = async () => {
  const result = await axios.get<GET_ME>('/api/user/me');
  return result.data.user;
};

export const isSessionRejected = (error: unknown) =>
  axios.isAxiosError(error) && [401, 403].includes(error.response?.status ?? 0);

const queryOptions = {
  queryKey: UserKeys.me(),
  queryFn: getUser,
  retry: (failureCount: number, error: Error) =>
    !isSessionRejected(error) && failureCount < 3,
};

export const useClientUserQuery = () => {
  return useQuery({
    ...queryOptions,
  });
};

const useUserQuery = () => {
  return useSuspenseQuery({
    ...queryOptions,
  });
};

export default useUserQuery;
