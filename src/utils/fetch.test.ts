import axios from 'axios';
import { ChildProcess, execFile } from 'child_process';

import { fetchRawData } from './fetch';

jest.mock('axios', () => {
  const get = jest.fn();
  return { __esModule: true, default: { get, create: () => ({ get }) } };
});
jest.mock('child_process', () => ({
  ...jest.requireActual<typeof import('child_process')>('child_process'),
  execFile: jest.fn(),
}));

describe('tournament fetch cancellation', () => {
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

  it('rejects an already cancelled request without fetching', async () => {
    const controller = new AbortController();
    const reason = new Error('Cancelled');
    controller.abort(reason);

    await expect(
      fetchRawData('https://example.com', 3, controller.signal),
    ).rejects.toBe(reason);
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

    await expect(
      fetchRawData('https://example.com', 3, controller.signal),
    ).rejects.toBe(reason);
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

    await expect(
      fetchRawData('https://example.com', 3, controller.signal),
    ).rejects.toBe(reason);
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

    await expect(
      fetchRawData('https://example.com', 3, controller.signal),
    ).rejects.toBe(reason);
    expect(getMock).toHaveBeenCalledTimes(1);
    expect(execFile).toHaveBeenCalledTimes(1);
  });
});
