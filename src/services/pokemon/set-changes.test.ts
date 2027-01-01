import {
  differingChanges,
  SetChanges,
  slotsOf,
  withSetChanges,
} from './set-changes';
import SpeedService from './speed';

const spread = (overrides: Partial<Record<string, number>> = {}) => ({
  hp: 0,
  atk: 0,
  def: 0,
  spa: 0,
  spd: 0,
  spe: 0,
  ...overrides,
});

describe('set changes', () => {
  const service = new SpeedService('evs');
  // 135 Speed with no investment
  const set = {
    species: 'flutter mane',
    nature: 'Modest',
    item: 'Booster Energy',
    ability: 'Protosynthesis',
    teraType: 'Fairy',
    evs: spread({ hp: 252, spa: 252 }),
  };
  const speedWith = (changes: SetChanges) =>
    service.speed({
      key: 'flutter',
      name: 'flutter',
      baseStats: { atk: 100, def: 100, spa: 100, spd: 100, spe: 115 },
      types: ['normal'],
      set: withSetChanges(set, changes),
    });

  it('changes the investment in some stats, keeping the others', () => {
    const changed = withSetChanges(set, { evs: { spe: 252, spa: 4 } });

    expect(changed.evs).toEqual(spread({ hp: 252, spa: 4, spe: 252 }));
    expect(speedWith({})).toBe(135);
    expect(speedWith({ evs: { spe: 252 } })).toBe(167);
  });

  it('changes IVs from 31 in each stat', () => {
    const changed = withSetChanges(set, { ivs: { atk: 0 } });

    expect(changed.ivs).toEqual({
      hp: 31,
      atk: 0,
      def: 31,
      spa: 31,
      spd: 31,
      spe: 31,
    });
  });

  it('changes the nature, IVs and item', () => {
    expect(speedWith({ nature: 'Timid' })).toBe(148);
    expect(speedWith({ nature: 'Brave', ivs: { spe: 0 } })).toBe(108);
    expect(speedWith({ item: 'Choice Scarf' })).toBe(202);
  });

  it('takes the item away, and changes the ability and Tera type', () => {
    const changed = withSetChanges(set, {
      item: '',
      ability: 'Unburden',
      teraType: 'Stellar',
    });

    expect(changed.item).toBeUndefined();
    expect(changed.ability).toBe('Unburden');
    expect(changed.teraType).toBe('Stellar');
  });

  it('keeps only the changes that differ from the set, however spelled', () => {
    expect(
      differingChanges(set, {
        evs: { hp: 252, spe: 0 },
        ivs: { spe: 31 },
        nature: 'modest',
        item: 'booster-energy',
        ability: 'Protosynthesis',
        teraType: 'fairy',
      }),
    ).toEqual({});
    expect(
      differingChanges(set, {
        evs: { hp: 252, spe: 4 },
        ivs: { atk: 0, spe: 31 },
        nature: 'Timid',
        item: '',
        teraType: 'Water',
      }),
    ).toEqual({
      evs: { spe: 4 },
      ivs: { atk: 0 },
      nature: 'Timid',
      item: '',
      teraType: 'Water',
    });
  });
});

describe('slotsOf', () => {
  it('keys each set by its place and species, skipping empty ones', () => {
    const garchomp = { species: 'Garchomp', item: 'Choice Scarf' };
    const mane = { species: 'Flutter Mane' };

    expect(slotsOf([garchomp, {}, mane])).toEqual([
      { index: 0, key: '0-garchomp', species: 'Garchomp', set: garchomp },
      { index: 2, key: '2-fluttermane', species: 'Flutter Mane', set: mane },
    ]);
  });
});
