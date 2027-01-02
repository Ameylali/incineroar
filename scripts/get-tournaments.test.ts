import { importTournamentData } from '../src/actions/scrap';
import DBConnection from '../src/db/DBConnection';

jest.mock('../src/actions/scrap', () => ({
  importTournamentData: jest.fn(),
}));
jest.mock('../src/db/DBConnection', () => ({
  __esModule: true,
  default: { close: jest.fn() },
}));

describe('local tournament import shutdown', () => {
  const importMock = jest.mocked(importTournamentData);
  const handlers = new Map<string, () => void>();
  const originalExitCode = process.exitCode;
  let closeMock: jest.SpiedFunction<typeof DBConnection.close>;

  beforeEach(() => {
    jest.useFakeTimers();
    handlers.clear();
    process.exitCode = undefined;
    importMock.mockImplementation(
      ({ signal } = {}) =>
        new Promise((_resolve, reject) => {
          signal?.addEventListener(
            'abort',
            () => reject(new Error('Mock import cancelled')),
            { once: true },
          );
        }),
    );
    closeMock = jest.spyOn(DBConnection, 'close').mockResolvedValue();
    jest.spyOn(process, 'on').mockImplementation((event, listener) => {
      handlers.set(String(event), () => listener());
      return process;
    });
    jest.spyOn(process, 'off').mockImplementation((event) => {
      handlers.delete(String(event));
      return process;
    });
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    process.exitCode = originalExitCode;
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  const startScript = async () => {
    await jest.isolateModulesAsync(async () => {
      jest.doMock('../src/actions/scrap', () => ({
        importTournamentData: importMock,
      }));
      jest.doMock('../src/db/DBConnection', () => ({
        __esModule: true,
        default: DBConnection,
      }));
      await import('./get-tournaments');
    });
  };

  it.each([
    ['SIGINT', 130],
    ['SIGTERM', 143],
  ])(
    'cancels on %s and closes MongoDB after the import settles',
    async (signal, exitCode) => {
      await startScript();
      const handler = handlers.get(String(signal));
      if (!handler) throw new Error(`Missing ${signal} handler`);
      handler();
      await jest.advanceTimersByTimeAsync(0);

      expect(importMock.mock.calls[0][0]?.signal?.aborted).toBe(true);
      expect(process.exitCode).toBe(exitCode);
      expect(closeMock).toHaveBeenCalledTimes(1);
      expect(handlers.size).toBe(0);
      expect(jest.getTimerCount()).toBe(0);
      expect(console.log).not.toHaveBeenCalledWith('Done');
    },
  );

  it('cancels on timeout instead of exiting before cleanup', async () => {
    await startScript();
    await jest.advanceTimersByTimeAsync(300_000);

    expect(importMock.mock.calls[0][0]?.signal?.aborted).toBe(true);
    expect(process.exitCode).toBe(1);
    expect(closeMock).toHaveBeenCalledTimes(1);
    expect(handlers.size).toBe(0);
  });

  it('does not report success when cancellation arrives during import cleanup', async () => {
    importMock.mockImplementationOnce(
      ({ signal } = {}) =>
        new Promise((resolve) => {
          signal?.addEventListener('abort', () => resolve([]), { once: true });
        }),
    );
    await startScript();
    const handler = handlers.get('SIGINT');
    if (!handler) throw new Error('Missing SIGINT handler');
    handler();
    await jest.advanceTimersByTimeAsync(0);

    expect(console.log).not.toHaveBeenCalledWith('Done');
    expect(process.exitCode).toBe(130);
    expect(closeMock).toHaveBeenCalledTimes(1);
  });

  it('removes shutdown handlers and the timeout after success', async () => {
    importMock.mockResolvedValueOnce([]);
    await startScript();
    await jest.advanceTimersByTimeAsync(0);

    expect(console.log).toHaveBeenCalledWith('Done');
    expect(closeMock).toHaveBeenCalledTimes(1);
    expect(handlers.size).toBe(0);
    expect(jest.getTimerCount()).toBe(0);
    expect(process.exitCode).toBeUndefined();
  });
});
