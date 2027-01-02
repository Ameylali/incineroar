import { AxiosError, AxiosResponse } from 'axios';

import { ignoreNotFound, isClientError, isNotFoundError } from './http-errors';

const httpError = (status?: number) =>
  new AxiosError(
    'Request failed',
    undefined,
    undefined,
    undefined,
    status === undefined ? undefined : ({ status } as AxiosResponse),
  );

describe('http-errors', () => {
  it.each`
    case                     | error                            | notFound | client
    ${'404'}                 | ${httpError(404)}                | ${true}  | ${true}
    ${'400'}                 | ${httpError(400)}                | ${false} | ${true}
    ${'499'}                 | ${httpError(499)}                | ${false} | ${true}
    ${'500'}                 | ${httpError(500)}                | ${false} | ${false}
    ${'no response'}         | ${httpError()}                   | ${false} | ${false}
    ${'non HTTP error'}      | ${new Error('boom')}             | ${false} | ${false}
    ${'plain status object'} | ${{ response: { status: 404 } }} | ${false} | ${false}
  `(
    'classifies $case: not found $notFound, client error $client',
    ({
      error,
      notFound,
      client,
    }: {
      error: unknown;
      notFound: boolean;
      client: boolean;
    }) => {
      expect(isNotFoundError(error)).toBe(notFound);
      expect(isClientError(error)).toBe(client);
    },
  );

  it('ignores a 404 and rethrows anything else', () => {
    expect(() => ignoreNotFound(httpError(404))).not.toThrow();

    const serverError = httpError(500);
    expect(() => ignoreNotFound(serverError)).toThrow(serverError);
  });
});
