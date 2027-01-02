import { fireEvent, render, screen } from '@testing-library/react';
import { AxiosError, AxiosResponse } from 'axios';

import HomeError from './error';

const mockResetQueries = jest.fn();
const mockPush = jest.fn();

jest.mock('@tanstack/react-query', () => ({
  ...jest.requireActual<object>('@tanstack/react-query'),
  useQueryErrorResetBoundary: () => ({ reset: mockResetQueries }),
}));

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
  usePathname: () => '/home/training/t1/b1',
}));

const notFound = () =>
  new AxiosError('Not found', '404', undefined, undefined, {
    status: 404,
  } as AxiosResponse);

describe('home error boundary', () => {
  let consoleError: jest.SpyInstance;

  beforeEach(() => {
    consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    consoleError.mockRestore();
  });

  it('sends a missing record back to its section', () => {
    render(<HomeError error={notFound()} reset={jest.fn()} />);

    expect(screen.getByText('Not found')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Back to training'));

    expect(mockPush).toHaveBeenCalledWith('/home/training');
  });

  it('retries other errors by resetting the failed queries and the page', () => {
    const error = new Error('boom');
    const reset = jest.fn();
    render(<HomeError error={error} reset={reset} />);

    expect(screen.getByText('Something went wrong!')).toBeInTheDocument();
    expect(consoleError).toHaveBeenCalledWith(error);

    fireEvent.click(screen.getByText('Try again'));

    expect(mockResetQueries).toHaveBeenCalledTimes(1);
    expect(reset).toHaveBeenCalledTimes(1);
  });
});
