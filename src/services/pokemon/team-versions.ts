import { PokemonSet, Sets } from '@pkmn/sets';

import {
  BattleRecord,
  PokemonChange,
  SetChange,
  TeamVersion,
  TeamVersionResults,
  TeamVersionSummary,
} from '@/src/types/api';
import { normalizeSpeciesName, toId } from '@/src/utils/string';

import { normalizePaste } from './team';

type StatsTable = PokemonSet['evs'];
type ImportedSet = Partial<PokemonSet> & { species: string };

const STAT_LABELS: [keyof StatsTable, string][] = [
  ['hp', 'HP'],
  ['atk', 'Atk'],
  ['def', 'Def'],
  ['spa', 'SpA'],
  ['spd', 'SpD'],
  ['spe', 'Spe'],
];

const NO_BATTLES: BattleRecord = { battles: 0, wins: 0, losses: 0, ties: 0 };

const GOOD_WIN_RATE = 0.55;
const EVEN_WIN_RATE = 0.45;
/** Records with fewer battles with a result are too small to judge */
export const MIN_DECIDED_BATTLES = 5;

export type RecordTone = 'none' | 'small' | 'good' | 'even' | 'bad';

/** At most this many versions are charted, the newest ones */
export const MAX_CHARTED_VERSIONS = 20;

/** The win rate of a version with battles with a result */
export interface VersionWinRate {
  version: number;
  winRate: number;
  record: BattleRecord;
}

/** How a version's win rate moved from an earlier one, in points */
export interface VersionTrend {
  versus: number;
  points: number;
}

/** "252 HP / 4 Atk", leaving out the stats at their default */
const spread = (stats: StatsTable | undefined, defaultValue: number) =>
  STAT_LABELS.filter(([stat]) => stats && stats[stat] !== defaultValue)
    .map(([stat, label]) => `${stats?.[stat]} ${label}`)
    .join(' / ') || undefined;

const change = (
  field: SetChange['field'],
  from?: string,
  to?: string,
): SetChange[] =>
  toId(from) === toId(to)
    ? []
    : [{ field, from: from || undefined, to: to || undefined }];

/** The moves taken out and put in, in the order of each set */
const moveChanges = (from: string[], to: string[]): SetChange[] => {
  const fromIds = new Set(from.map(toId));
  const toIds = new Set(to.map(toId));
  const removed = from.filter((move) => !toIds.has(toId(move)));
  const added = to.filter((move) => !fromIds.has(toId(move)));
  return removed.length || added.length
    ? [
        {
          field: 'moves',
          from: removed.join(', ') || undefined,
          to: added.join(', ') || undefined,
        },
      ]
    : [];
};

const setChanges = (from: ImportedSet, to: ImportedSet): SetChange[] => [
  ...change('item', from.item, to.item),
  ...change('ability', from.ability, to.ability),
  ...change('nature', from.nature, to.nature),
  ...change('teraType', from.teraType, to.teraType),
  ...moveChanges(from.moves ?? [], to.moves ?? []),
  ...change('evs', spread(from.evs, 0), spread(to.evs, 0)),
  ...change('ivs', spread(from.ivs, 31), spread(to.ivs, 31)),
];

const importSets = (paste: string): ImportedSet[] =>
  normalizePaste(paste)
    .split('\n\n')
    .flatMap((text) => {
      const set = Sets.importSet(text);
      return set?.species ? [{ ...set, species: set.species }] : [];
    });

const speciesId = (set: ImportedSet) => toId(normalizeSpeciesName(set.species));

const decidedBattles = ({ wins, losses, ties }: BattleRecord) =>
  wins + losses + ties;

export class TeamVersionService {
  /**
   * What changed between two pastes of a team. Sets pair up by species, in
   * order, so a reordered team has no changes.
   */
  changes(previous: string, next: string): PokemonChange[] {
    const unpaired = importSets(previous);
    const changes: PokemonChange[] = [];
    for (const set of importSets(next)) {
      const index = unpaired.findIndex(
        (candidate) => speciesId(candidate) === speciesId(set),
      );
      if (index === -1) {
        changes.push({ species: set.species, change: 'added', fields: [] });
        continue;
      }
      const [paired] = unpaired.splice(index, 1);
      const fields = setChanges(paired, set);
      if (fields.length) {
        changes.push({ species: set.species, change: 'changed', fields });
      }
    }
    return [
      ...changes,
      ...unpaired.map(
        (set): PokemonChange => ({
          species: set.species,
          change: 'removed',
          fields: [],
        }),
      ),
    ];
  }

  /**
   * Each version with a paste or battles, newest first. Battles count for the
   * version they were played with, and versions older than the kept ones
   * have no paste.
   */
  summarize(
    versions: TeamVersion[],
    results: TeamVersionResults[],
  ): TeamVersionSummary[] {
    const current = Math.max(0, ...versions.map(({ version }) => version));
    const kept = new Map(versions.map((version) => [version.version, version]));
    const records = new Map(
      results.map(({ version, battles, wins, losses, ties }) => [
        version,
        { battles, wins, losses, ties },
      ]),
    );
    return [...new Set([...kept.keys(), ...records.keys()])]
      .filter((version) => version >= 1 && version <= current)
      .sort((a, b) => b - a)
      .map((version) => {
        const saved = kept.get(version);
        const previous = kept.get(version - 1);
        return {
          version,
          isCurrent: version === current,
          data: saved?.data,
          createdAt: saved?.createdAt,
          changes:
            saved && previous
              ? this.changes(previous.data, saved.data)
              : undefined,
          record: records.get(version) ?? { ...NO_BATTLES },
        };
      });
  }

  /** Wins out of the battles with a result, or undefined when there are none */
  winRate(record: BattleRecord): number | undefined {
    const decided = decidedBattles(record);
    return decided ? record.wins / decided : undefined;
  }

  /**
   * How a record reads: good from 55% wins, even from 45%, bad below, or
   * small with too few battles with a result to judge.
   */
  tone(record: BattleRecord): RecordTone {
    const winRate = this.winRate(record);
    if (winRate === undefined) return 'none';
    if (decidedBattles(record) < MIN_DECIDED_BATTLES) return 'small';
    if (winRate >= GOOD_WIN_RATE) return 'good';
    return winRate >= EVEN_WIN_RATE ? 'even' : 'bad';
  }

  /**
   * The trend of each version with enough battles to judge, against the
   * nearest older one that has them too, in the rounded points shown.
   */
  trends(summaries: TeamVersionSummary[]): Map<number, VersionTrend> {
    const trends = new Map<number, VersionTrend>();
    let previous: { version: number; percent: number } | undefined;
    for (const { version, winRate } of this.judged(summaries).reverse()) {
      const percent = Math.round(winRate * 100);
      if (previous) {
        trends.set(version, {
          versus: previous.version,
          points: percent - previous.percent,
        });
      }
      previous = { version, percent };
    }
    return trends;
  }

  /**
   * The version with the highest win rate of those with enough battles to
   * judge, once two have them. Ties go to the one with more battles with a
   * result, then to the newest.
   */
  best(summaries: TeamVersionSummary[]): number | undefined {
    const judged = this.judged(summaries);
    if (judged.length < 2) return undefined;
    return judged.sort(
      (a, b) =>
        b.winRate - a.winRate || b.decided - a.decided || b.version - a.version,
    )[0].version;
  }

  /**
   * The win rate of each version with battles with a result, oldest first,
   * keeping the newest ones up to the limit.
   */
  winRates(
    summaries: TeamVersionSummary[],
    limit = MAX_CHARTED_VERSIONS,
  ): VersionWinRate[] {
    return summaries
      .flatMap(({ version, record }) => {
        const winRate = this.winRate(record);
        return winRate === undefined ? [] : [{ version, winRate, record }];
      })
      .sort((a, b) => a.version - b.version)
      .slice(-limit);
  }

  /** The record of all the versions together */
  total(summaries: TeamVersionSummary[]): BattleRecord {
    return summaries.reduce(
      (total, { record }) => ({
        battles: total.battles + record.battles,
        wins: total.wins + record.wins,
        losses: total.losses + record.losses,
        ties: total.ties + record.ties,
      }),
      { ...NO_BATTLES },
    );
  }

  /** The versions with enough battles with a result to judge, as given */
  private judged(summaries: TeamVersionSummary[]) {
    return summaries.flatMap(({ version, record }) => {
      const winRate = this.winRate(record);
      return winRate === undefined || this.tone(record) === 'small'
        ? []
        : [{ version, winRate, decided: decidedBattles(record) }];
    });
  }
}
