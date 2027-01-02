import { natureEffect, type StatID } from '@/src/services/pokemon/speed';

export const STAT_NAMES: Record<StatID | 'hp', string> = {
  hp: 'HP',
  atk: 'Atk',
  def: 'Def',
  spa: 'SpA',
  spd: 'SpD',
  spe: 'Spe',
};

/** "Jolly (+Spe, −SpA)", or "Serious (neutral)" */
export const natureLabel = (nature: string) => {
  const effect = natureEffect(nature);
  return effect
    ? `${nature} (+${STAT_NAMES[effect.raised]}, −${STAT_NAMES[effect.lowered]})`
    : `${nature} (neutral)`;
};
