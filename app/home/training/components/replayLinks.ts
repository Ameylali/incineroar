import {
  MAX_BATTLE_LOG_LENGTH,
  MAX_BATTLE_NAME_LENGTH,
  MAX_REPLAY_LINKS_PER_IMPORT,
} from '@/src/constants/training-limits';
import { ImportBattlesFormData } from '@/src/types/form';

import { getPlayerTag, toShowdownId } from './showdownLog';

const REPLAY_HOST = 'replay.pokemonshowdown.com';
// a format and a number, maybe a server first and a password last
const REPLAY_ID = /^[a-z0-9]+(-[a-z0-9]+)+$/;
const MAX_REPLAY_ID_LENGTH = 150;
export const REPLAY_FETCH_TIMEOUT_MS = 15_000;

type ImportedBattle = ImportBattlesFormData['battles'][number];

export interface ReplayLink {
  line: number;
  id: string;
}

interface Replay {
  format: string;
  players: string[];
  log: string;
  uploadtime: number;
}

/** A message for the user, about one link. */
export class ReplayLinkError extends Error {}

/** The replay ID in a link such as https://replay.pokemonshowdown.com/gen9vgc2025regi-123 */
export const getReplayId = (link: string): string | undefined => {
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(link) ? link : `https://${link}`);
  } catch {
    return undefined;
  }
  if (url.hostname !== REPLAY_HOST || url.port || url.username) {
    return undefined;
  }
  const id = url.pathname
    .slice(1)
    .replace(/\/$/, '')
    .replace(/\.(json|log)$/, '')
    .toLowerCase();
  return id.length <= MAX_REPLAY_ID_LENGTH && REPLAY_ID.test(id)
    ? id
    : undefined;
};

/** One link per line. Blank lines and repeated replays are skipped. */
export const parseReplayLinks = (
  text = '',
): { links: ReplayLink[]; error?: string } => {
  const links: ReplayLink[] = [];
  const invalidLines: number[] = [];
  text.split(/\r?\n/).forEach((link, index) => {
    if (!link.trim()) return;
    const id = getReplayId(link.trim());
    if (!id) invalidLines.push(index + 1);
    else if (!links.some((other) => other.id === id)) {
      links.push({ line: index + 1, id });
    }
  });
  if (invalidLines.length === 1) {
    return { links, error: `Line ${invalidLines[0]} is not a replay link` };
  }
  if (invalidLines.length > 1) {
    return {
      links,
      error: `Lines ${invalidLines.join(', ')} are not replay links`,
    };
  }
  if (links.length > MAX_REPLAY_LINKS_PER_IMPORT) {
    return {
      links,
      error: `Import at most ${MAX_REPLAY_LINKS_PER_IMPORT} links at a time`,
    };
  }
  return { links };
};

const isReplay = (data: unknown): data is Replay => {
  if (typeof data !== 'object' || data === null) return false;
  const { format, players, log, uploadtime } = data as Record<string, unknown>;
  return (
    typeof format === 'string' &&
    typeof log === 'string' &&
    log.length > 0 &&
    typeof uploadtime === 'number' &&
    Array.isArray(players) &&
    players.length >= 2 &&
    players.every((player) => typeof player === 'string')
  );
};

const fetchReplay = async (id: string, signal: AbortSignal) => {
  const timedOut = 'Showdown did not answer in time';
  let response: Response;
  try {
    // the browser asks Showdown, which allows it; the server never fetches
    response = await fetch(`https://${REPLAY_HOST}/${id}.json`, {
      signal,
      credentials: 'omit',
      redirect: 'error',
    });
  } catch {
    throw new ReplayLinkError(
      signal.aborted ? timedOut : 'could not reach Showdown',
    );
  }
  if (response.status === 404) {
    throw new ReplayLinkError('replay not found');
  }
  if (!response.ok) {
    throw new ReplayLinkError(
      `Showdown answered with error ${response.status}`,
    );
  }
  const data: unknown = await response.json().catch(() => undefined);
  if (!isReplay(data)) {
    throw new ReplayLinkError(signal.aborted ? timedOut : 'not a replay');
  }
  return data;
};

const twoDigits = (value: number) => String(value).padStart(2, '0');

/** The name Showdown gives a downloaded replay, so both imports match. */
export const replayName = ({ format, uploadtime, players }: Replay) => {
  const day = new Date(uploadtime * 1000);
  return [
    format.replace(/[^A-Za-z0-9]/g, '') || 'Battle',
    day.getFullYear(),
    twoDigits(day.getMonth() + 1),
    twoDigits(day.getDate()),
    ...players.slice(0, 2).map(toShowdownId),
  ]
    .join('-')
    .slice(0, MAX_BATTLE_NAME_LENGTH);
};

const toBattle = (
  id: string,
  replay: Replay,
  username?: string,
): ImportedBattle => {
  // the line endings the battle log has when it comes from a form
  const data = replay.log.replace(/\r?\n/g, '\r\n');
  if (data.length > MAX_BATTLE_LOG_LENGTH) {
    throw new ReplayLinkError(
      `the battle log is longer than ${MAX_BATTLE_LOG_LENGTH} characters`,
    );
  }
  return {
    name: replayName(replay),
    data,
    playerTag: getPlayerTag(data, username),
    notes: `[Showdown replay](https://${REPLAY_HOST}/${id})`,
  };
};

/** Fetches every replay, and reports each link that failed by its line. */
export const fetchReplayBattles = async (
  links: ReplayLink[],
  username: string | undefined,
  signal: AbortSignal,
) => {
  const results = await Promise.allSettled(
    links.map(async ({ id }) =>
      toBattle(id, await fetchReplay(id, signal), username),
    ),
  );
  const battles: ImportedBattle[] = [];
  const errors: string[] = [];
  results.forEach((result, index) => {
    if (result.status === 'fulfilled') {
      battles.push(result.value);
      return;
    }
    const reason: unknown = result.reason;
    const message =
      reason instanceof ReplayLinkError
        ? reason.message
        : 'could not be imported';
    errors.push(`Line ${links[index].line}: ${message}`);
  });
  return { battles, errors };
};
