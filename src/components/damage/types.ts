import type {
  CalcField,
  CalcPokemon,
  SideConditions,
} from '@/src/services/pokemon/damage';
import type { StatSystem } from '@/src/types/api';

/** Where a build, or part of it, came from */
export type CalcSource =
  | 'team'
  | 'current-team'
  | 'sheet'
  | 'revealed'
  | 'common'
  | 'preset';

export const SOURCE_LABELS: Record<CalcSource, string> = {
  team: 'Team',
  'current-team': 'Current team',
  sheet: 'Team sheet',
  revealed: 'Revealed',
  common: 'Common build',
  preset: 'Preset',
};

export type BuildPart = 'spread' | 'item' | 'ability' | 'teraType' | 'nature';

/** A Pokémon the calculator offers for a side */
export interface CalcOption {
  key: string;
  /** As the page names it */
  name: string;
  set: CalcPokemon;
  /** Where each part of its build came from */
  sources?: Partial<Record<BuildPart, CalcSource>>;
  /** Where each of its moves came from, in the set's order */
  moveSources?: CalcSource[];
  /** The Mega it became, when the battle showed it but not its stone */
  megaForme?: string;
  /** About the build: "It never came out" */
  note?: string;
}

export type CalcSideId = 'mine' | 'theirs';

/** A field, with each side's conditions by whose side it is */
export interface CalcFieldState
  extends Omit<CalcField, 'attackerSide' | 'defenderSide'> {
  sides: Record<CalcSideId, SideConditions>;
}

/** What "Calc this move" opens: a move, as it was used */
export interface CalcScenario {
  /** Changes for each new scenario */
  id: string;
  attackerSide: CalcSideId;
  /** The options' keys */
  attacker: string;
  defender?: string;
  move: string;
  /** Its state then: boosts, status, Tera and Mega */
  attackerState?: Partial<CalcPokemon>;
  defenderState?: Partial<CalcPokemon>;
  field?: CalcField;
  crit?: boolean;
}

export interface DamageCalculatorProps {
  statSystem: StatSystem;
  options: Record<CalcSideId, CalcOption[]>;
  /** What each side is called: "Your team", "Rival" */
  labels?: Partial<Record<CalcSideId, string>>;
  /** Doubles unless false */
  doubles?: boolean;
  scenario?: CalcScenario;
  /** Adds a result's description to the battle's notes */
  onAddToNotes?: (line: string) => void;
}

export const otherSide = (side: CalcSideId): CalcSideId =>
  side === 'mine' ? 'theirs' : 'mine';
