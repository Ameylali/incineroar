import { HTMLElement, parse, TextNode } from 'node-html-parser';
import { z } from 'zod';

import DBConnection from '../db/DBConnection';
import TournamentRepository from '../db/models/tournament';
import { acquireTournamentImportLock } from '../db/tournament-import-lock';
import EmailService from '../services/email';
import { PokedataRawData } from '../services/pokemon/tournament';
import TournamentFormatService, {
  ResolveTournamentFormat,
  TournamentFormatEvent,
} from '../services/pokemon/tournament-format';
import { Tournament } from '../types/api';
import { fetchRawData } from '../utils/fetch';
import { capitalize } from '../utils/string';
import { createTournamentWithAuth } from './tournament';

const POKEDATA_URL = 'https://pokedata.ovh/standingsVGC';
const POKEDATA_NEW_URL = 'https://www.pokedata.ovh/standings2';

const fetchTournamentData = async (url: string, signal?: AbortSignal) => {
  signal?.throwIfAborted();
  const data = signal
    ? await fetchRawData(url, 3, signal)
    : await fetchRawData(url);
  signal?.throwIfAborted();
  return data;
};

class TournamentImportError extends Error {
  constructor(count: number) {
    super(`Tournament import failed with ${count} error(s)`);
  }
}

class UnknownDivisionError extends Error {
  constructor(value: string, id: string) {
    super(`Unknown division ${value} for tournament ${id}`);
  }
}

const rosterSchema = z.array(
  z.object({
    n: z.string().min(1),
    d: z.string(),
    tl: z.array(
      z.tuple([
        z.string().regex(/^\d+$/),
        z.string(),
        z.string().nullable(),
        z.string().nullable(),
        z.string().nullable(),
        z.string(),
        z.string().nullable(),
        z.array(z.string()),
      ]),
    ),
  }),
);

const divisions = {
  Junior: { code: 'J', name: 'Juniors' },
  Senior: { code: 'S', name: 'Seniors' },
  Master: { code: 'M', name: 'Masters' },
} as const;

const parseDivision = (value: string, id: string) => {
  const parts = value.split('-').map((part) => part.trim());
  const selected = parts.map((part) => {
    const key = part === 'Masters' ? 'Master' : part;
    if (!Object.hasOwn(divisions, key)) {
      throw new UnknownDivisionError(value, id);
    }
    return divisions[key as keyof typeof divisions];
  });
  if (
    new Set(selected.map((division) => division.code)).size !== selected.length
  ) {
    throw new Error(`Duplicate division ${value} for tournament ${id}`);
  }
  const highest = [...selected].sort(
    (a, b) => ['J', 'S', 'M'].indexOf(b.code) - ['J', 'S', 'M'].indexOf(a.code),
  )[0];
  return {
    codes: selected.map((division) => division.code),
    name: selected.length === 1 ? highest.name : `${highest.name} (${value})`,
  };
};

const eventKey = (title: string, date: string) => {
  const match = date.match(/^([A-Za-z]+)\s+0?(\d{1,2}).*,\s*(\d{4})$/);
  if (!match) throw new Error(`Unrecognized tournament date: ${date}`);
  const normalizedTitle = title
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\bvideo games?\b|\bvg\b/g, 'vgc')
    .replace(/\bchampionships\b/g, 'championship')
    .replace(/\s+/g, ' ')
    .trim();
  return `${normalizedTitle}|${match[1].toLowerCase()}|${Number(match[2])}|${match[3]}`;
};

type LegacyEvent = TournamentFormatEvent & { id: string };

const escapeText = (text: string) =>
  text
    .replace(/&/g, '&amp;')
    .replace(/\u00a0/g, '&nbsp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

// Legacy titles become tournament names, so they are serialized exactly as the
// DOM's innerHTML did when they were first imported
const legacyTitle = (html: string) =>
  parse(html)
    .querySelector('h2')
    ?.childNodes.map((node) =>
      node instanceof TextNode ? escapeText(node.text) : node.toString(),
    )
    .join('');

const legacyEvents = (document: HTMLElement) => {
  const events = new Map<string, LegacyEvent[]>();
  for (const button of document.querySelectorAll('button')) {
    const id = button
      .getAttribute('onclick')
      ?.match(/location\.href='(\d+)\/'/)?.[1];
    if (!id) continue;
    const text = button.textContent?.trim().replace(/\s+/g, ' ') ?? '';
    const separator = text.lastIndexOf(' - ');
    if (separator < 0)
      throw new Error(`Missing date for legacy tournament ${id}`);
    const title = text.slice(0, separator);
    const date = text.slice(separator + 3);
    const key = eventKey(title, date);
    events.set(key, [...(events.get(key) ?? []), { id, title, date }]);
  }
  return events;
};

const enrichTournamentFormat = async (
  tournament: Tournament,
  event: TournamentFormatEvent,
  repository: TournamentRepository,
  resolveFormat: ResolveTournamentFormat,
  errors: string[],
  signal?: AbortSignal,
) => {
  signal?.throwIfAborted();
  if (tournament.format !== 'unknown') return;
  try {
    const format = await resolveFormat(event.title, event.date);
    signal?.throwIfAborted();
    if (format !== 'unknown') {
      await repository.updateUnknownFormat(tournament.id, format);
    }
  } catch (error) {
    signal?.throwIfAborted();
    const message = `Failed to update format for ${tournament.name}: ${error instanceof Error ? error.message : String(error)}`;
    console.error(message);
    errors.push(message);
  }
};

const importNewTournaments = async (
  legacy: Map<string, LegacyEvent[]>,
  cachedLegacyPages: Map<string, string>,
  legacyAliases: Map<string, Set<string>>,
  ambiguousLegacyIds: Set<string>,
  errors: string[],
  resolveFormat: ResolveTournamentFormat,
  signal?: AbortSignal,
): Promise<Tournament[]> => {
  const html = await fetchTournamentData(`${POKEDATA_NEW_URL}/`, signal);
  const document = parse(html);
  const cards = document.querySelectorAll('.tournament.vg');
  if (!cards.length)
    throw new Error('No VGC tournaments found on new standings page');

  const currentKeys = new Map<string, number>();
  for (const card of cards) {
    signal?.throwIfAborted();
    const title = card.querySelector('.title')?.textContent?.trim();
    const date = card.querySelector('.dates')?.textContent?.trim();
    if (!title || !date)
      throw new Error('Invalid tournament card on new standings page');
    const key = eventKey(title, date);
    currentKeys.set(key, (currentKeys.get(key) ?? 0) + 1);
  }

  await DBConnection.connect();
  const repository = new TournamentRepository();
  const created: Tournament[] = [];

  for (const card of cards) {
    const title = card.querySelector('.title')?.textContent?.trim();
    const date = card.querySelector('.dates')?.textContent?.trim();
    const id = card.querySelector('input[name="id"]')?.getAttribute('value');
    if (!title || !date || !id || !/^\d+$/.test(id)) {
      throw new Error('Invalid tournament card on new standings page');
    }

    const key = eventKey(title, date);
    const matches = (legacy.get(key) ?? []).map((event) => event.id);
    if (matches.length > 1 || (currentKeys.get(key) ?? 0) > 1) {
      const error = matches.length
        ? `Ambiguous legacy tournament match for ${title}: ${matches.join(', ')}`
        : `Ambiguous current tournament match for ${title}: ${id}`;
      console.error(error);
      errors.push(error);
      for (const id of matches) ambiguousLegacyIds.add(id);
      continue;
    }
    const detailHtml = await fetchTournamentData(
      `${POKEDATA_NEW_URL}/${id}`,
      signal,
    );
    const divisionInputs = parse(detailHtml).querySelectorAll(
      '.division input[name="division"]',
    );
    if (!divisionInputs.length) {
      throw new Error(`No divisions found for tournament ${id}`);
    }

    const legacyId = matches[0];
    let tournamentTitle = `${title} 's Standings - ${date}`;
    if (legacyId) {
      let legacyHtml = cachedLegacyPages.get(legacyId);
      if (legacyHtml === undefined) {
        legacyHtml = await fetchTournamentData(
          `${POKEDATA_URL}/${legacyId}`,
          signal,
        );
        cachedLegacyPages.set(legacyId, legacyHtml);
      }
      const heading = legacyTitle(legacyHtml);
      if (!heading)
        throw new Error(`Missing legacy title for tournament ${legacyId}`);
      tournamentTitle = heading;
    }

    const missing: { codes: string[]; name: string; legacyNames: string[] }[] =
      [];
    for (const input of divisionInputs) {
      let division: ReturnType<typeof parseDivision>;
      try {
        division = parseDivision(input.getAttribute('value') ?? '', id);
      } catch (error) {
        if (!(error instanceof UnknownDivisionError)) throw error;
        console.error(error.message);
        errors.push(error.message);
        continue;
      }
      const name = `${tournamentTitle} - ${division.name}`;
      const currentName = `${title} 's Standings - ${date} - ${division.name}`;
      const legacyNames =
        legacyId && division.codes.length > 1
          ? division.codes.map((code) => {
              const label = Object.values(divisions).find(
                (item) => item.code === code,
              )!.name;
              return `${tournamentTitle} - ${label}`;
            })
          : [];

      const registerAliases = () => {
        for (const legacyName of legacyNames.length ? legacyNames : [name]) {
          const aliases = legacyAliases.get(legacyName) ?? new Set<string>();
          aliases.add(name);
          aliases.add(currentName);
          legacyAliases.set(legacyName, aliases);
        }
      };
      if (legacyId && !legacyNames.length) registerAliases();
      const existing =
        (await repository.findByName(name)) ??
        (currentName !== name
          ? await repository.findByName(currentName)
          : null);
      if (existing) {
        await enrichTournamentFormat(
          existing,
          { title, date },
          repository,
          resolveFormat,
          errors,
          signal,
        );
        if (legacyId) registerAliases();
        continue;
      }

      const existingDivisionNames: string[] = [];
      for (const legacyName of legacyNames) {
        if (await repository.findByName(legacyName)) {
          existingDivisionNames.push(legacyName);
        }
        const currentDivisionName = `${title} 's Standings - ${date}${legacyName.slice(tournamentTitle.length)}`;
        if (await repository.findByName(currentDivisionName)) {
          existingDivisionNames.push(currentDivisionName);
          const aliases = legacyAliases.get(legacyName) ?? new Set<string>();
          aliases.add(currentDivisionName);
          legacyAliases.set(legacyName, aliases);
        }
      }
      if (existingDivisionNames.length) {
        const error = `Combined division ${name} overlaps existing individual divisions: ${existingDivisionNames.join(', ')}`;
        console.error(error);
        errors.push(error);
        continue;
      }
      missing.push({ codes: division.codes, name, legacyNames });
    }
    if (!missing.length) continue;

    try {
      const response: unknown = await fetchTournamentData(
        `${POKEDATA_NEW_URL}/RosterData/${id}.json`,
        signal,
      );
      const roster = rosterSchema.parse(
        typeof response === 'string' ? JSON.parse(response) : response,
      );
      for (const division of missing) {
        signal?.throwIfAborted();
        const players = roster.filter((player) =>
          division.codes.includes(player.d),
        );
        if (!players.length || players.some((player) => !player.tl.length)) {
          throw new Error(
            `Missing team data for ${division.name} in tournament ${id}`,
          );
        }
        const data: PokedataRawData[] = players.map((player) => ({
          name: player.n,
          decklist: player.tl.map(
            ([pokemonId, , , teraType, ability, , item, moves]) => ({
              id: pokemonId,
              teratype: teraType ?? undefined,
              ability: ability ?? undefined,
              item: item ?? undefined,
              badges: moves,
            }),
          ),
        }));
        const year = title.match(/\d{4}/)?.[0];
        const tournament = await createTournamentWithAuth(
          {
            name: division.name,
            season: year ? Number(year) : new Date().getFullYear(),
            format: await resolveFormat(title, date),
            source: 'pokedata',
            data: JSON.stringify(data),
          },
          { strict: true, signal },
        );
        created.push(tournament);
        for (const legacyName of division.legacyNames) {
          const aliases = legacyAliases.get(legacyName) ?? new Set<string>();
          aliases.add(division.name);
          legacyAliases.set(legacyName, aliases);
        }
      }
    } catch (err) {
      signal?.throwIfAborted();
      console.error(`Failed to import tournament ${id}`, err);
      errors.push(
        `Failed to import tournament ${id}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }
  return created;
};

const notifyImportFailure = async (errors: string[]) => {
  try {
    const emailService = new EmailService();
    await emailService.sendEmail({
      to: process.env.ADMIN_EMAIL!,
      from: process.env.ADMIN_EMAIL!,
      subject: '[Ameylali - FakeOutLabs] Tournament import failed',
      body: errors.join('\n'),
    });
  } catch (err) {
    // notification failures must never mask the original import error
    console.error('Failed to send import failure notification email', err);
  }
};

const tryImportTournament = async (
  index: number,
  errors: string[],
  cachedLegacyPages: Map<string, string>,
  legacyAliases: Map<string, Set<string>>,
  event: TournamentFormatEvent,
  resolveFormat: ResolveTournamentFormat,
  signal?: AbortSignal,
): Promise<Tournament[]> => {
  signal?.throwIfAborted();
  console.log(`Trying to import tournament with id: ${index}`);
  const id = String(index).padStart(7, '0');

  const htmlData =
    cachedLegacyPages.get(id) ??
    (await fetchTournamentData(`${POKEDATA_URL}/${id}`, signal));
  const title = legacyTitle(htmlData);
  if (title === undefined) {
    const error = `Title not found for tournament ${id}`;
    console.error(error);
    errors.push(error);
    return [];
  }

  console.log(title);

  if (title.length === 0) {
    const error = `Empty title for tournament ${id}`;
    console.error(error);
    errors.push(error);
    return [];
  }

  const year = title?.match(/\d{4}/)?.[0];

  await DBConnection.connect();
  const tournamentRepo = new TournamentRepository();

  const createdTournaments = [];

  for (const category of ['juniors', 'seniors', 'masters']) {
    signal?.throwIfAborted();
    const url = `${POKEDATA_URL}/${id}/${category}/${id}_${capitalize(category)}.json`;
    const name = `${title} - ${capitalize(category)}`;
    const existingTournament = await tournamentRepo.findByName(name);
    let aliasTournament: Tournament | null = null;
    if (!existingTournament) {
      for (const alias of legacyAliases.get(name) ?? []) {
        aliasTournament = await tournamentRepo.findByName(alias);
        if (aliasTournament) {
          break;
        }
      }
    }

    const existing = existingTournament ?? aliasTournament;
    if (existing) {
      await enrichTournamentFormat(
        existing,
        event,
        tournamentRepo,
        resolveFormat,
        errors,
        signal,
      );
      console.log(`${name} tournament already exists`);
      continue;
    }

    try {
      const tournament = await createTournamentWithAuth(
        {
          name,
          season: year ? Number(year) : new Date().getFullYear(),
          format: await resolveFormat(event.title, event.date),
          source: 'pokedata_url',
          data: url,
        },
        { strict: true, signal },
      );
      createdTournaments.push(tournament);
    } catch (err) {
      signal?.throwIfAborted();
      console.error(`Failed to import ${url}`, err);
      errors.push(
        `Failed to import ${url}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  return createdTournaments;
};

type TournamentImportOptions = {
  signal?: AbortSignal;
};

const runTournamentImport = async (
  options: TournamentImportOptions,
): Promise<Tournament[]> => {
  console.log('Fetching tournament data...');

  const errors: string[] = [];
  const createdTournaments: Tournament[] = [];
  const formatService = new TournamentFormatService({
    onError: (message) => errors.push(message),
    signal: options.signal,
  });
  const guesses = new Map<string, Promise<string>>();
  const resolveFormat: ResolveTournamentFormat = (title, date) => {
    options.signal?.throwIfAborted();
    const key = eventKey(title, date);
    let guess = guesses.get(key);
    if (!guess) {
      guess = formatService.guess({ title, date });
      guesses.set(key, guess);
    }
    return guess;
  };

  try {
    const htmlData = await fetchTournamentData(POKEDATA_URL, options.signal);
    const document = parse(htmlData);
    const ids = document
      .querySelectorAll('button')
      .map(
        (button) =>
          button
            .getAttribute('onclick')
            ?.match(/location\.href='(\d+)\/'/)?.[1],
      )
      .filter((id): id is string => id !== undefined);
    if (ids.length === 0)
      throw new Error('No tournament buttons found on the page');

    const cachedLegacyPages = new Map<string, string>();
    const legacyAliases = new Map<string, Set<string>>();
    const ambiguousLegacyIds = new Set<string>();
    const legacy = legacyEvents(document);
    const legacyById = new Map(
      [...legacy.values()].flat().map((event) => [event.id, event]),
    );
    createdTournaments.push(
      ...(await importNewTournaments(
        legacy,
        cachedLegacyPages,
        legacyAliases,
        ambiguousLegacyIds,
        errors,
        resolveFormat,
        options.signal,
      )),
    );

    for (let i = 0; i < ids.length; i += 5) {
      options.signal?.throwIfAborted();
      const batch = ids
        .slice(i, i + 5)
        .filter((id) => !ambiguousLegacyIds.has(id));
      await Promise.all(
        batch.map(async (id) => {
          if (!cachedLegacyPages.has(id)) {
            cachedLegacyPages.set(
              id,
              await fetchTournamentData(
                `${POKEDATA_URL}/${id}`,
                options.signal,
              ),
            );
          }
        }),
      );
      for (const id of batch) {
        const event = legacyById.get(id);
        if (!event) throw new Error(`Missing legacy event metadata for ${id}`);
        createdTournaments.push(
          ...(await tryImportTournament(
            Number(id),
            errors,
            cachedLegacyPages,
            legacyAliases,
            event,
            resolveFormat,
            options.signal,
          )),
        );
      }
    }

    options.signal?.throwIfAborted();
    if (errors.length > 0) {
      throw new TournamentImportError(errors.length);
    }
  } catch (err) {
    options.signal?.throwIfAborted();
    if (!(err instanceof TournamentImportError)) {
      errors.push(
        `Fatal error during tournament import: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
    console.error('Tournament import failed', err);
    throw err;
  } finally {
    if (errors.length > 0 && !options.signal?.aborted) {
      await notifyImportFailure(errors);
    }
  }

  return createdTournaments;
};

export const importTournamentData = async (
  options: TournamentImportOptions = {},
): Promise<Tournament[]> => {
  options.signal?.throwIfAborted();
  const release = await acquireTournamentImportLock();
  let failed = false;
  try {
    options.signal?.throwIfAborted();
    return await runTournamentImport(options);
  } catch (error) {
    failed = true;
    throw error;
  } finally {
    try {
      await release();
    } catch (error) {
      if (!failed) throw error;
      console.error('Failed to release tournament import lock', error);
    }
  }
};
