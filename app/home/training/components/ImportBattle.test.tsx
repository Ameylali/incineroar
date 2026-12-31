import { encode } from '@razr/formdata';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { App } from 'antd';

import { Training } from '@/src/types/api';
import { ImportBattlesFormData } from '@/src/types/form';
import { itShouldContainFormItems } from '@/src/utils/jest';
import { QueryClientWrap } from '@/src/utils/jest-ui';

import { importBattles } from '../actions';
import { ImportBattlesModal } from './ImportBattle';
import { REPLAY_FETCH_TIMEOUT_MS } from './replayLinks';

jest.mock('@razr/formdata', () => ({
  encode: jest.fn(),
}));

jest.mock('../actions', () => ({
  importBattles: jest.fn(),
}));

const training: Training = {
  id: '',
  name: '',
  createdAt: '',
  description: '',
  isDefault: false,
  battles: [],
};

const Component = ({ closeModal = () => {} }: { closeModal?: () => void }) => {
  return (
    <ImportBattlesModal
      isOpen={true}
      closeModal={closeModal}
      training={training}
    />
  );
};

describe('ImportBattle', () => {
  const formData: ImportBattlesFormData = {
    source: 'showdown-sim-protocol',
    trainingId: '',
    battles: [],
  };

  itShouldContainFormItems({
    formData,
    formName: 'importBattles',
    component: (
      <QueryClientWrap>
        <Component />
      </QueryClientWrap>
    ),
  });

  it('reports a file that is not a replay instead of importing it', async () => {
    render(
      <App>
        <QueryClientWrap>
          <Component />
        </QueryClientWrap>
      </App>,
    );
    const file = new File(['<p>Notes</p>'], 'notes.html', {
      type: 'text/html',
    });

    fireEvent.change(document.querySelector('input[type="file"]')!, {
      target: { files: [file] },
    });
    await screen.findByText('notes.html');
    fireEvent.click(screen.getByText('Import'));

    expect(
      await screen.findByText('notes.html is not a Showdown replay'),
    ).toBeInTheDocument();
    expect(importBattles).not.toHaveBeenCalled();
  });

  // A required Select also puts aria-required on its wrapper, which has no role
  it('prefills the only source instead of marking it required', async () => {
    render(
      <App>
        <QueryClientWrap>
          <Component />
        </QueryClientWrap>
      </App>,
    );

    expect(await screen.findByTitle('Showdown')).toBeInTheDocument();
    expect(document.querySelector('[aria-required]')).toBeNull();
  });
});

describe('ImportBattle from Showdown replay links', () => {
  const ID = 'gen9vgc2025regi-2736621563';
  const LINK = `https://replay.pokemonshowdown.com/${ID}`;
  const replay = {
    id: ID,
    format: '[Gen 9] VGC 2025 Reg I',
    players: ['Jay Why 96', 'scrubblord22'],
    log: '|player|p1|Jay Why 96|1|\n|player|p2|scrubblord22|2|\n|turn|1',
    uploadtime: Date.UTC(2026, 11, 30, 12) / 1000,
  };
  const fetchMock = jest.fn<
    Promise<Partial<Response>>,
    [string, RequestInit]
  >();
  // like fetch, it only settles when the request is aborted
  const pendingFetch = (_url: string, { signal }: RequestInit) =>
    new Promise<Partial<Response>>((_resolve, reject) => {
      signal?.addEventListener('abort', () =>
        reject(new DOMException('Aborted', 'AbortError')),
      );
    });

  const renderModal = (closeModal?: () => void) =>
    render(
      <App>
        <QueryClientWrap>
          <Component closeModal={closeModal} />
        </QueryClientWrap>
      </App>,
    );
  const importLinks = (links: string) => {
    fireEvent.change(screen.getByLabelText('Username'), {
      target: { value: 'scrubblord22' },
    });
    fireEvent.change(screen.getByLabelText('Links'), {
      target: { value: links },
    });
    fireEvent.click(screen.getByText('Import'));
  };
  const importButton = () => screen.getByText('Import').closest('button');

  beforeAll(() => {
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  afterAll(() => {
    // jsdom has no fetch of its own
    delete (global as { fetch?: unknown }).fetch;
  });

  beforeEach(() => {
    fetchMock.mockReset();
    jest
      .mocked(encode)
      .mockImplementation((value) => ({ value }) as unknown as FormData);
    jest.mocked(importBattles).mockResolvedValue({ success: true });
  });

  afterEach(() => localStorage.clear());

  it('imports the replays behind the links along with the files', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve(replay),
    });
    const closeModal = jest.fn();
    renderModal(closeModal);
    const file = new File(
      ['<div class="battle-log-data">|player|p2|scrubblord22|</div>'],
      'Gen9VGC-file.html',
      { type: 'text/html' },
    );
    fireEvent.change(document.querySelector('input[type="file"]')!, {
      target: { files: [file] },
    });
    await screen.findByText('Gen9VGC-file.html');

    importLinks(LINK);

    await waitFor(() => expect(closeModal).toHaveBeenCalled());
    expect(fetchMock).toHaveBeenCalledWith(`${LINK}.json`, expect.anything());
    const sent = jest.mocked(encode).mock.calls[0][0] as ImportBattlesFormData;
    expect(sent).not.toHaveProperty('replayLinks');
    expect(sent.battles).toEqual([
      {
        name: 'Gen9VGC-file',
        data: '|player|p2|scrubblord22|',
        playerTag: 'p2',
      },
      {
        name: 'Gen9VGC2025RegI-2026-12-30-jaywhy96-scrubblord22',
        data: replay.log.replaceAll('\n', '\r\n'),
        playerTag: 'p2',
        notes: `[Showdown replay](${LINK})`,
      },
    ]);
  });

  it('names the lines that are not replay links, without asking Showdown', async () => {
    renderModal();

    importLinks(`${LINK}\nhttps://example.com/battle`);

    expect(
      await screen.findByText('Line 2 is not a replay link'),
    ).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(importBattles).not.toHaveBeenCalled();
  });

  it('shows the links Showdown could not give, and imports nothing', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 404 });
    renderModal();

    importLinks(LINK);

    expect(
      await screen.findByText('Line 1: replay not found'),
    ).toBeInTheDocument();
    expect(importButton()).not.toHaveClass('ant-btn-loading');
    expect(importBattles).not.toHaveBeenCalled();
  });

  it('waits for Showdown, and stops asking when the modal closes', async () => {
    fetchMock.mockImplementation(pendingFetch);
    const { unmount } = renderModal();

    importLinks(LINK);

    await waitFor(() => expect(importButton()).toHaveClass('ant-btn-loading'));
    expect(screen.getByText('Cancel').closest('button')).toBeEnabled();
    const { signal } = fetchMock.mock.calls[0][1];
    unmount();
    expect(signal?.aborted).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(importBattles).not.toHaveBeenCalled();
  });

  it('gives up when Showdown takes too long', async () => {
    jest.useFakeTimers();
    try {
      fetchMock.mockImplementation(pendingFetch);
      renderModal();

      importLinks(LINK);
      await waitFor(() => expect(fetchMock).toHaveBeenCalled());
      act(() => jest.advanceTimersByTime(REPLAY_FETCH_TIMEOUT_MS));

      expect(
        await screen.findByText('Line 1: Showdown did not answer in time'),
      ).toBeInTheDocument();
      expect(importBattles).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });
});
