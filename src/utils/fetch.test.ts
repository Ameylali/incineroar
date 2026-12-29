import axios from 'axios';
import { ChildProcess, execFile } from 'child_process';

import { DisallowedUrlError } from './errors';
import { fetchRawData } from './fetch';

const url = 'https://pokedata.ovh/standingsVGC';

jest.mock('axios', () => {
  const get = jest.fn();
  return { __esModule: true, default: { get, create: () => ({ get }) } };
});
jest.mock('child_process', () => ({
  ...jest.requireActual<typeof import('child_process')>('child_process'),
  execFile: jest.fn(),
}));

const response = (status: number, data = '', location?: string) => ({
  status,
  data,
  headers: { location },
});

// without the custom promisify of execFile, the second argument is the result
const curlOutput = (stdout: string) => {
  jest
    .mocked(execFile)
    .mockImplementationOnce((_file, _args, _options, callback) => {
      callback?.(null, { stdout } as unknown as string, '');
      return new ChildProcess();
    });
};

describe('fetchRawData', () => {
  let getMock: jest.SpiedFunction<typeof axios.get>;
  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    getMock = jest.spyOn(axios, 'get');
    getMock.mockReset();
    jest.mocked(execFile).mockReset();
  });
  afterEach(() => jest.restoreAllMocks());

  it.each([
    'http://pokedata.ovh/standingsVGC',
    'https://pokedata.ovh.example.com/',
    'https://pokedata.ovh:8443/',
    'https://127.0.0.1/',
    'file:///etc/passwd',
    'not a url',
  ])('does not request %s', async (disallowed) => {
    await expect(fetchRawData(disallowed)).rejects.toThrow(DisallowedUrlError);
    expect(getMock).not.toHaveBeenCalled();
    expect(execFile).not.toHaveBeenCalled();
  });

  it('follows redirects that stay on Pokedata', async () => {
    getMock
      .mockResolvedValueOnce(response(301, '', '/standingsVGC/'))
      .mockResolvedValueOnce(response(200, 'standings'));

    await expect(fetchRawData(url)).resolves.toBe('standings');
    expect(getMock).toHaveBeenLastCalledWith(`${url}/`, expect.anything());
  });

  it('does not follow redirects to other hosts', async () => {
    getMock.mockResolvedValueOnce(response(302, '', 'http://127.0.0.1/'));

    await expect(fetchRawData(url)).rejects.toThrow(DisallowedUrlError);
    expect(getMock).toHaveBeenCalledTimes(1);
    expect(execFile).not.toHaveBeenCalled();
  });

  it('checks the redirects of the curl fallback too', async () => {
    getMock.mockRejectedValueOnce(new Error('Network error'));
    curlOutput('moved\nhttps://example.com/');

    await expect(fetchRawData(url)).rejects.toThrow(DisallowedUrlError);
    expect(getMock).toHaveBeenCalledTimes(1);
    expect(execFile).toHaveBeenCalledTimes(1);
  });

  it('returns the page fetched by the curl fallback', async () => {
    getMock.mockRejectedValueOnce(new Error('Network error'));
    curlOutput('first line\nsecond line\n');

    await expect(fetchRawData(url)).resolves.toBe('first line\nsecond line');
  });

  it('rejects an already cancelled request without fetching', async () => {
    const controller = new AbortController();
    const reason = new Error('Cancelled');
    controller.abort(reason);

    await expect(fetchRawData(url, 3, controller.signal)).rejects.toBe(reason);
    expect(getMock).not.toHaveBeenCalled();
    expect(execFile).not.toHaveBeenCalled();
  });

  it('does not fall back to curl or retry after axios is cancelled', async () => {
    const controller = new AbortController();
    const reason = new Error('Cancelled');
    getMock.mockImplementationOnce(() => {
      controller.abort(reason);
      return Promise.reject(new Error('Request aborted'));
    });

    await expect(fetchRawData(url, 3, controller.signal)).rejects.toBe(reason);
    expect(getMock).toHaveBeenCalledTimes(1);
    expect(execFile).not.toHaveBeenCalled();
  });

  it('passes cancellation to curl and does not retry its aborted request', async () => {
    const controller = new AbortController();
    const reason = new Error('Cancelled');
    getMock.mockRejectedValueOnce(new Error('Network error'));
    jest
      .mocked(execFile)
      .mockImplementationOnce((_file, _args, _options, callback) => {
        controller.abort(reason);
        callback?.(new Error('Curl aborted'), '', '');
        return new ChildProcess();
      });

    await expect(fetchRawData(url, 3, controller.signal)).rejects.toBe(reason);
    expect(execFile).toHaveBeenCalledTimes(1);
    expect(execFile).toHaveBeenCalledWith(
      'curl',
      expect.any(Array),
      { maxBuffer: 20 * 1024 * 1024, signal: controller.signal },
      expect.any(Function),
    );
    expect(getMock).toHaveBeenCalledTimes(1);
  });

  it('cancels the retry delay without starting another request', async () => {
    const controller = new AbortController();
    const reason = new Error('Cancelled');
    getMock.mockRejectedValueOnce(new Error('Network error'));
    jest
      .mocked(execFile)
      .mockImplementationOnce((_file, _args, _options, callback) => {
        callback?.(new Error('Curl failed'), '', '');
        return new ChildProcess();
      });
    jest.spyOn(console, 'log').mockImplementation((message: unknown) => {
      if (typeof message === 'string' && message.startsWith('Waiting')) {
        queueMicrotask(() => controller.abort(reason));
      }
    });

    await expect(fetchRawData(url, 3, controller.signal)).rejects.toBe(reason);
    expect(getMock).toHaveBeenCalledTimes(1);
    expect(execFile).toHaveBeenCalledTimes(1);
  });
});
