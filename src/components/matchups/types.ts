import { MatchupOpponents } from '../../hooks/useMatchupOpponents';
import { PokemonSet } from '../../services/pokemon';
import { StatSystem } from '../../types/api';
import { SetPreview } from '../TeamSetEditor';

/** What each Matchups view, Speed or Damage, is given */
export interface MatchupViewProps {
  /** The paste's sets */
  team: Partial<PokemonSet>[];
  statSystem: StatSystem;
  /** The team's format */
  format: string;
  opponents: MatchupOpponents;
  preview: SetPreview;
}
