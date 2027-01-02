// Ranked-battle windows are estimates, not proof of tournament rules. Update
// this table when formats change; dates are inclusive and use local event dates.
// https://bulbapedia.bulbagarden.net/wiki/Ranked_Battles_Seasons_in_Pok%C3%A9mon_Scarlet_and_Violet
// https://bulbapedia.bulbagarden.net/wiki/Ranked_Battles_Seasons_in_Pok%C3%A9mon_Sword_and_Shield
// https://www.pokemon.com/us/news/regulation-set-m-b-kicks-off-a-new-ranked-battles-season-and-battle-pass-in-pokemon-champions
// https://www.pokemon.com/us/news/get-ready-for-regulation-set-m-c-in-pokemon-champions
const FORMAT_TIMELINE: {
  start: string;
  end: string;
  format: string | number;
}[] = [
  { start: '2019-11-15', end: '2019-12-31', format: 1 },
  { start: '2020-01-01', end: '2020-02-29', format: 2 },
  { start: '2020-03-01', end: '2020-04-30', format: 3 },
  { start: '2020-05-01', end: '2020-06-30', format: 4 },
  { start: '2020-07-01', end: '2020-08-31', format: 5 },
  { start: '2020-09-01', end: '2020-10-31', format: 6 },
  { start: '2020-11-01', end: '2021-01-31', format: 7 },
  { start: '2021-02-01', end: '2021-04-30', format: 8 },
  { start: '2021-05-01', end: '2021-07-31', format: 9 },
  { start: '2021-08-01', end: '2021-10-31', format: 10 },
  { start: '2021-11-01', end: '2022-01-31', format: 11 },
  { start: '2022-02-01', end: '2022-08-31', format: 12 },
  { start: '2022-09-01', end: '2022-10-31', format: 13 },
  { start: '2022-12-02', end: '2023-01-31', format: 'reg a' },
  { start: '2023-02-01', end: '2023-03-31', format: 'reg b' },
  { start: '2023-04-01', end: '2023-06-30', format: 'reg c' },
  { start: '2023-07-01', end: '2023-09-30', format: 'reg d' },
  { start: '2023-10-01', end: '2024-01-03', format: 'reg e' },
  { start: '2024-01-04', end: '2024-04-30', format: 'reg f' },
  { start: '2024-05-01', end: '2024-08-31', format: 'reg g' },
  { start: '2024-09-01', end: '2025-01-05', format: 'reg h' },
  { start: '2025-01-06', end: '2025-04-30', format: 'reg g' },
  { start: '2025-05-01', end: '2025-08-31', format: 'reg i' },
  { start: '2025-09-01', end: '2026-01-04', format: 'reg j' },
  { start: '2026-01-05', end: '2026-03-31', format: 'reg i' },
  { start: '2026-06-16', end: '2026-09-01', format: 'reg m-b' },
  { start: '2026-09-08', end: '2026-12-01', format: 'reg m-c' },
];

const MONTHS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
];

const calendarDate = (year: number, month: number, day: number) => {
  const date = new Date(Date.UTC(year, month, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month ||
    date.getUTCDate() !== day
  ) {
    return undefined;
  }
  return date.toISOString().slice(0, 10);
};

const startDate = (value: string) => {
  const match = value
    .trim()
    .match(
      /^([a-z]+)\s+(\d{1,2})(?:\s*[-–—]\s*(?:([a-z]+)\s+)?(\d{1,2}))?,\s*(\d{4})$/i,
    );
  if (!match) return undefined;
  const startMonth = MONTHS.indexOf(match[1].toLowerCase());
  const endMonth = match[3]
    ? MONTHS.indexOf(match[3].toLowerCase())
    : startMonth;
  if (startMonth < 0 || endMonth < 0) return undefined;
  const endYear = Number(match[5]);
  const startYear = endMonth < startMonth ? endYear - 1 : endYear;
  const start = calendarDate(startYear, startMonth, Number(match[2]));
  const end = calendarDate(endYear, endMonth, Number(match[4] ?? match[2]));
  return start && end && start <= end ? start : undefined;
};

/** Formats are typed by hand: "Regulation Set M-D", "Reg M-D" and "reg md" match */
export const formatKey = (format: string) =>
  format
    .toLowerCase()
    .replace(/regulation(?:\s*set)?/g, 'reg')
    .replace(/[^a-z0-9]/g, '');

// "Reg I", "Regulation Set M-A", "reg ma"
const REGULATION = /\breg(?:ulation)?(?:\s*set)?[\s-]*([a-z](?:-?[a-z])?)\b/i;

/**
 * The regulation a format names, as tournaments are filed under it: a
 * battle's "[Gen 9] VGC 2025 Reg I (Bo3)" is "Reg I". The format itself when
 * it names none.
 */
export const tournamentFormatOf = (format: string) => {
  const regulation = REGULATION.exec(format)?.[1];
  return regulation ? `Reg ${regulation.toUpperCase()}` : format;
};

export type TournamentFormatEvent = { title: string; date: string };
export type ResolveTournamentFormat = (
  title: string,
  date: string,
) => Promise<string>;

export default class TournamentFormatService {
  constructor(
    private readonly options: {
      onError: (message: string) => void;
      signal?: AbortSignal;
    },
  ) {}

  guess(event: TournamentFormatEvent): Promise<string> {
    return Promise.resolve().then(() => {
      this.options.signal?.throwIfAborted();
      const date = startDate(event.date);
      const matches = date
        ? new Set(
            FORMAT_TIMELINE.filter(
              ({ start, end }) => start <= date && date <= end,
            ).map(({ format }) =>
              typeof format === 'number'
                ? `vgc ${date.slice(0, 4)} series ${format}`
                : format,
            ),
          )
        : new Set<string>();

      if (matches.size !== 1) {
        const message = `Could not determine format for ${event.title} (${event.date}): ${!date ? 'invalid tournament date' : matches.size ? 'overlapping format windows' : 'no matching format window'}`;
        console.error(message);
        this.options.onError(message);
        return 'unknown';
      }

      const format = [...matches][0];
      console.log(
        `Guessed format for ${event.title} (${event.date}): ${format}`,
      );
      return format;
    });
  }
}
