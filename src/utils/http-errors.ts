import { isAxiosError } from 'axios';

const responseStatus = (error: unknown) =>
  isAxiosError(error) ? error.response?.status : undefined;

export const isNotFoundError = (error: unknown) =>
  responseStatus(error) === 404;

// For deletes: something that's already gone doesn't need restoring in the UI
export const ignoreNotFound = (error: unknown) => {
  if (!isNotFoundError(error)) throw error;
};

export const isClientError = (error: unknown) => {
  const status = responseStatus(error);
  return status !== undefined && status >= 400 && status < 500;
};
