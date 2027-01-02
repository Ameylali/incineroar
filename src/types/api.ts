import { type PokemonSet } from '@/src/services/pokemon';

/** Pokémon Champions replaced EVs with stat points (SP) */
export type StatSystem = 'evs' | 'sp';

export interface Team {
  id: string;
  data: string;
  season: number;
  format: string;
  tags: string[];
  name: string;
  description: string;
  parsedTeam: Partial<PokemonSet>[];
  statSystem: StatSystem;
  createdAt: string;
  /** Goes up by one each time a changed paste is saved as a new version */
  version: number;
  /** When the current version was saved; unset until the first new version */
  versionCreatedAt?: string;
}

type TeamVirtuals = 'parsedTeam' | 'statSystem';
type TeamVersionFields = 'version' | 'versionCreatedAt';

export type CreateTeamData = Omit<
  Team,
  'id' | TeamVirtuals | TeamVersionFields | 'createdAt'
>;
export type UpdateTeamData = Omit<
  Team,
  TeamVirtuals | TeamVersionFields | 'createdAt'
> & {
  /** Keep the saved paste as an earlier version, if the paste changed */
  newVersion?: boolean;
};

/** A paste the team had, numbered from 1 */
export interface TeamVersion {
  version: number;
  data: string;
  createdAt: string;
}

export interface BattleRecord {
  battles: number;
  wins: number;
  losses: number;
  ties: number;
}

export interface TeamVersionResults extends BattleRecord {
  version: number;
}

export interface SetChange {
  field: 'item' | 'ability' | 'nature' | 'teraType' | 'moves' | 'evs' | 'ivs';
  /** For moves, the moves taken out */
  from?: string;
  /** For moves, the moves put in */
  to?: string;
}

export interface PokemonChange {
  species: string;
  change: 'added' | 'removed' | 'changed';
  fields: SetChange[];
}

export interface TeamVersionSummary {
  version: number;
  isCurrent: boolean;
  /** Unset for versions older than the kept ones */
  data?: string;
  createdAt?: string;
  /** What changed from the version before, when both are kept */
  changes?: PokemonChange[];
  record: BattleRecord;
}

type Role = 'user' | 'admin';

export interface User {
  id: string;
  username: string;
  password: string;
  teams: Team[];
  trainings: Training[];
  createdAt: string;
  role: Role;
}

export type SignUpData = Pick<User, 'username' | 'password'>;

export type SignInData = Pick<SignUpData, 'username' | 'password'>;

export type ChangePasswordData = {
  currentPassword: string;
  newPassword: string;
};

export type UnsensitiveUserData = Pick<User, 'username' | 'id' | 'role'>;

export type ExposedUser = Omit<User, 'password' | 'trainings'>;

export interface ErrorResponse {
  message: string;
}

export interface TournamentTeam {
  player: string;
  data: string;
  team: Partial<PokemonSet>[];
}

export interface Tournament {
  id: string;
  name: string;
  season: number;
  format: string;
  teams: TournamentTeam[];
  statSystem: StatSystem;
  createdAt: string;
}

export type CreateTournamentData = Omit<
  Tournament,
  'teams' | 'statSystem' | 'createdAt' | 'id'
> & {
  teams: Omit<TournamentTeam, 'team'>[];
};

export interface Usage<T = string> {
  value: T;
  percentage: number;
}

export interface EvUsage {
  stat: keyof PokemonSet['evs'];
  values: Usage<number>[];
  average: number;
}

export interface PokemonAnalytics {
  species: string;
  usage: number;
  abilities: Usage[];
  items: Usage[];
  moves: Usage[];
  teraTypes: Usage[];
  evs: EvUsage[];
}

export interface TeamAnalytics {
  usage: number;
  pokemon: string[];
}

export interface AnalyticsResponse {
  totalTeamsCount: number;
  pokemon: PokemonAnalytics[];
  cores: Record<number, TeamAnalytics[]>;
}

/** What changes a set's Speed besides its spread */
export interface SpeedBuild {
  /**
   * A held item that changes its Speed or the form it battles in. With
   * Unburden, any item it can lose: the first one seen stands for them all
   */
  item?: string;
  /** An ability that can change its Speed */
  ability?: string;
}

export interface PokemonUsage {
  species: string;
  /** The share of the teams with it */
  usage: number;
  /**
   * Its most common Speed builds, with their share of its sets. Builds on a
   * smaller share than `MIN_BUILD_SHARE` are left out, so it can have none
   */
  builds: (SpeedBuild & { share: number })[];
}

/** A value, and the share of a Pokémon's sets with it */
export interface ValueShare {
  value: string;
  share: number;
}

/**
 * What a Pokémon's tournament sets have most often, most common first.
 * Tournament sheets have no spreads or natures
 */
export interface CommonSet {
  species: string;
  /** How many teams had it */
  teams: number;
  items: ValueShare[];
  abilities: ValueShare[];
  teraTypes: ValueShare[];
  moves: ValueShare[];
}

/** A format tournaments were played in, however each typed it */
export interface FormatSummary {
  /** Its most common spelling */
  format: string;
  tournaments: number;
}

type ActionType = 'move' | 'switch' | 'effect' | 'ability';
type BattleResult = 'win' | 'loose' | 'tie';
type Player = 'p1' | 'p2' | 'p3' | 'p4';
// eslint-disable-next-line @typescript-eslint/no-redundant-type-constituents
type ActionActor = `${Player}:${string}` | string;

export interface Action {
  index: number;
  player?: Player;
  type: ActionType;
  name: string;
  user: ActionActor;
  targets: ActionActor[];
}

export interface Turn {
  index: number;
  actions: Action[];
}

/** A Pokémon as a battle's team preview or open team sheet showed it */
export interface TeamSheetMember {
  species: string;
  item?: string;
  ability?: string;
  moves?: string[];
  nature?: string;
  teraType?: string;
  level?: number;
}

/** A side's team: its species from team preview, or its sets from an open team sheet, without spreads */
export interface TeamSheet {
  source: 'team-preview' | 'open-team-sheet';
  members: TeamSheetMember[];
}

/** Each side's team sheet; p1 is always the user */
export type TeamSheets = Partial<Record<'p1' | 'p2', TeamSheet>>;

export interface Battle {
  id: string;
  name: string;
  result?: BattleResult;
  team?: Team;
  /** The version of `team` the battle was played with; unset means 1 */
  teamVersion?: number;
  season?: number;
  format?: string;
  notes: string;
  turns: Turn[];
  /** Only on battles imported from logs that have them */
  teamSheets?: TeamSheets;
  createdAt: string;
}

export type CreateActionData = Omit<Action, 'id'>;

export type CreateTurnData = Omit<Turn, 'id' | 'actions'> & {
  actions: CreateActionData[];
};

export type CreateBattleData = Omit<Battle, 'id' | 'createdAt' | 'turns'> & {
  turns: CreateTurnData[];
};

export interface Training extends Pick<Battle, 'team' | 'season' | 'format'> {
  id: string;
  isDefault: boolean;
  name: string;
  description: string;
  battles: Battle[];
  createdAt: string;
}

export type CreateTrainingData = Omit<
  Training,
  'id' | 'isDefault' | 'battles' | 'createdAt'
>;

export interface BattleResultAnalytics {
  result: string;
  count: number;
}

export interface MatchupAnalytics {
  pokemon: string[];
  results: BattleResultAnalytics[];
  pairings?: MatchupAnalytics[];
  usageCount: number;
}

export interface PokemonKoOrFaintAnalytics {
  matchups: {
    pokemon: string;
    count: number;
  }[];
  count: number;
}

export interface PerformanceAnalytics {
  ko: PokemonKoOrFaintAnalytics;
  faint: PokemonKoOrFaintAnalytics;
  // TODO: Implement damage analytics
  damage: unknown;
}

export interface BattleMovesAnalytics {
  move: string;
  averageUsage: number;
  averageUsageByMatch: number;
}

export interface BattlePokemonAnalytics {
  pokemon: string;
  performance: PerformanceAnalytics;
  usageCount: number;
  moves: BattleMovesAnalytics[];
}

export interface TurnMap {
  turn: number;
  count: number;
}

export interface PokemonKeyActionAnalytics {
  name: string;
  pokemonUsage: {
    pokemon: string;
    count: number;
  }[];
  actionUsage: {
    action: string;
    count: number;
  }[];
}

export interface KeyActionsAnalytics {
  kos: TurnMap[];
  faints: TurnMap[];
  switches: TurnMap[];
  pokemonKeyActions: {
    byMe: PokemonKeyActionAnalytics[];
    byRival: PokemonKeyActionAnalytics[];
  };
}

export interface TrainingAnalytics {
  matchups: {
    all: MatchupAnalytics[];
    openings: MatchupAnalytics[];
  };
  pokemon: BattlePokemonAnalytics[];
  keyActions: KeyActionsAnalytics;
}
