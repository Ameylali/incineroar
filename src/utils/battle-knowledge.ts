import { type PokemonSet } from '@/src/services/pokemon';
import { Action, Battle } from '@/src/types/api';

/** "p2:amoonguss" is p2's; an untagged name is the acting player's */
export const actorOf = (actor: string, player: Action['player']) => {
  const [side, species] = actor.includes(':')
    ? actor.split(':')
    : [player, actor];
  return { side, species };
};

/** Each side's Pokémon, in the order the turns name them */
export const pickedTeams = (battle: Battle) => {
  const teams: Record<'p1' | 'p2', Set<string>> = {
    p1: new Set(),
    p2: new Set(),
  };
  battle.turns.forEach((turn) => {
    turn.actions.forEach((action) => {
      [action.user, ...action.targets].forEach((actor) => {
        const { side, species } = actorOf(actor, action.player);
        if (side === 'p1' || side === 'p2') teams[side].add(species);
      });
    });
  });
  const team = (side: 'p1' | 'p2') =>
    Array.from(teams[side])
      .filter((species) => species && species.length > 0)
      .map((species) => ({ species })) as PokemonSet[];
  return { teamP1: team('p1'), teamP2: team('p2') };
};
