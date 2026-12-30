/**
 * @jest-environment node
 */
import { InvalidJsonError } from './errors';
import { readJsonBody } from './request';

const post = (body: string) =>
  new Request('http://localhost/api', { method: 'POST', body });

describe('readJsonBody', () => {
  it('parses a JSON body', async () => {
    await expect(readJsonBody(post('{"name":"Rain"}'))).resolves.toEqual({
      name: 'Rain',
    });
  });

  it.each(['{"name":', '', 'name=Rain'])(
    'turns the unparseable body %p into an InvalidJsonError',
    async (body) => {
      await expect(readJsonBody(post(body))).rejects.toBeInstanceOf(
        InvalidJsonError,
      );
    },
  );
});
