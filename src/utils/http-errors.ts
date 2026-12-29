import { isAxiosError } from 'axios';

const responseStatus = (error: unknown) =>
  isAxiosError(error) ? error.response?.status : undefined;

export const isNotFoundError = (error: unknown) =>
  responseStatus(error) === 404;

export const isClientError = (error: unknown) => {
  const status = responseStatus(error);
  return status !== undefined && status >= 400 && status < 500;
};
