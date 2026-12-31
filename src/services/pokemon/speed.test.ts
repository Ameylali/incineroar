import SpeedService, {
  differingChanges,
  NATURE_NAMES,
  natureEffect,
  SPEED_GROUPS,
  SPEED_MODIFIERS,
  SpeedGroup,
  SpeedModifier,
  SpeedPokemon,
  StatCalculatorFactory,
  withSpeedChanges,
} from './speed';

const modifier = (id: string) =>
  SPEED_MODIFIERS.find((each) => each.id === id) as SpeedModifier;
const group = (label: string) =>
  SPEED_GROUPS.find((each) => each.label === label) as SpeedGroup;
const names = (modifiers: SpeedModifier[]) => modifiers.map(({ name }) => name);

const pokemon = (
  key: string,
  spe: number,
  set: SpeedPokemon['set'] = {},
  overrides: Partial<SpeedPokemon> = {},
): SpeedPokemon => ({
  key,
  name: key,
  baseStats: { atk: 100, def: 100, spa: 100, spd: 100, spe },
  types: ['normal'],
  set,
  ...overrides,
});

const evs = (spe: number) => ({
  hp: 0,
  atk: 0,
  def: 0,
  spa: 0,
  spd: 0,
  spe,
});

describe('StatCalculatorFactory', () => {
  describe('with EVs', () => {
    const calculator = StatCalculatorFactory.getCalculator('evs');

    it.each([
      ['Timid 252', { nature: 'Timid', evs: evs(252) }, 205],
      ['neutral 252', { nature: 'Serious', evs: evs(252) }, 187],
      ['no EVs', {}, 155],
      ['lowercase natures', { nature: 'jolly' }, 170],
      ['Brave, 0 IVs', { nature: 'Brave', ivs: { ...evs(31), spe: 0 } }, 126],
    ])('gives base 135 Speed %s', (_, set, speed) => {
      expect(calculator.stat(135, 'spe', set)).toBe(speed);
    });

    it('adjusts higher levels down to 50 and keeps lower ones', () => {
      expect(calculator.stat(135, 'spe', { level: 100 })).toBe(155);
      expect(calculator.stat(135, 'spe', { level: 1 })).toBe(8);
    });

    it.each([
      ['fastest', 167],
      ['max', 152],
      ['neutral', 120],
      ['slowest', 94],
    ] as const)('gives base 100 the %s preset Speed', (preset, speed) => {
      expect(calculator.stat(100, 'spe', calculator.preset(preset))).toBe(
        speed,
      );
    });
  });

  describe('with stat points', () => {
    const calculator = StatCalculatorFactory.getCalculator('sp');

    it('adds each stat point to the stat, whatever the level and IVs', () => {
      expect(
        calculator.stat(135, 'spe', { nature: 'Timid', evs: evs(32) }),
      ).toBe(205);
      expect(calculator.stat(135, 'spe', { evs: evs(1) })).toBe(156);
      expect(calculator.stat(135, 'spe', { level: 100, ivs: evs(0) })).toBe(
        155,
      );
    });

    it.each([
      ['fastest', 167],
      ['max', 152],
      ['neutral', 120],
      ['slowest', 108],
    ] as const)('gives base 100 the %s preset Speed', (preset, speed) => {
      expect(calculator.stat(100, 'spe', calculator.preset(preset))).toBe(
        speed,
      );
    });
  });
});

describe('SPEED_GROUPS', () => {
  it('groups the modifiers that multiply Speed by the same amount', () => {
    expect(SPEED_GROUPS.map(({ label }) => label)).toEqual([
      '×2',
      '×1.5',
      '×2/3',
      '×1/2',
      '×1/4',
    ]);
    expect(names(group('×2').modifiers)).toEqual(
      expect.arrayContaining(['Tailwind', '+2', 'Unburden', 'Chlorophyll']),
    );
    expect(names(group('×1/2').modifiers)).toEqual(
      expect.arrayContaining(['-2', 'Paralysis', 'Iron Ball']),
    );
  });
});

describe('SpeedService', () => {
  const service = new SpeedService('sp');
  // 205 Speed
  const fast = pokemon('fast', 135, { nature: 'Timid', evs: evs(32) });

  describe('speed', () => {
    it.each([
      ['plus1', 307],
      ['minus1', 136],
      ['plus2', 410],
      ['minus2', 102],
      ['tailwind', 410],
      ['swamp', 51],
      ['paralysis', 102],
    ])('applies %s', (id, speed) => {
      expect(service.speed(fast, modifier(id))).toBe(speed);
    });

    it('chains the held item with the modifier', () => {
      const scarf = { ...fast, set: { ...fast.set, item: 'Choice Scarf' } };

      expect(service.speed(scarf)).toBe(307);
      expect(service.speed(scarf, modifier('tailwind'))).toBe(615);
    });

    it('halves Speed for paralysis after the other modifiers', () => {
      // 103 Speed
      const scarf = pokemon('scarf', 83, { item: 'Choice Scarf' });

      expect(service.speed(scarf, modifier('paralysis'))).toBe(77);
      expect(service.speed(scarf, modifier('minus2'))).toBe(76);
    });

    it('leaves the held item out once Unburden applies', () => {
      const unburden = pokemon('unburden', 100, {
        ability: 'Unburden',
        item: 'Iron Ball',
      });

      expect(service.speed(unburden)).toBe(60);
      expect(service.speed(unburden, modifier('unburden'))).toBe(240);
    });

    it('caps Speed at 10000', () => {
      expect(service.speed(pokemon('fastest', 6000), modifier('plus2'))).toBe(
        10000,
      );
    });

    it("spreads presets in the team's stat system", () => {
      expect(service.speed(pokemon('a', 100, service.preset('slowest')))).toBe(
        108,
      );
      expect(
        new SpeedService('evs').speed(
          pokemon('a', 100, new SpeedService('evs').preset('slowest')),
        ),
      ).toBe(94);
    });
  });

  describe('applies', () => {
    it('needs the ability for ability modifiers', () => {
      const swimmer = pokemon('swimmer', 100, { ability: 'Swift Swim' });

      expect(service.applies(modifier('swiftswim'), swimmer)).toBe(true);
      expect(service.applies(modifier('chlorophyll'), swimmer)).toBe(false);
    });

    it('needs Speed to be the highest stat for Protosynthesis', () => {
      const baseStats = { atk: 55, def: 55, spa: 135, spd: 135, spe: 135 };
      const booster = (set: SpeedPokemon['set']) =>
        pokemon(
          'booster',
          135,
          { ability: 'Protosynthesis', ...set },
          {
            baseStats,
          },
        );

      expect(
        service.applies(
          modifier('protosynthesis'),
          booster({ nature: 'Timid', evs: evs(32) }),
        ),
      ).toBe(true);
      // Speed ties with Special Attack, which Showdown picks first
      expect(service.applies(modifier('protosynthesis'), booster({}))).toBe(
        false,
      );
    });

    it('needs an item to lose for Unburden', () => {
      expect(
        service.applies(
          modifier('unburden'),
          pokemon('a', 100, { ability: 'Unburden', item: 'Sitrus Berry' }),
        ),
      ).toBe(true);
      expect(
        service.applies(
          modifier('unburden'),
          pokemon('a', 100, { ability: 'Unburden' }),
        ),
      ).toBe(false);
    });

    it('tries items only on Pokémon without a Speed item', () => {
      expect(
        service.applies(
          modifier('choicescarf'),
          pokemon('a', 100, { item: 'Life Orb' }),
        ),
      ).toBe(true);
      expect(
        service.applies(
          modifier('choicescarf'),
          pokemon('a', 100, { item: 'Iron Ball' }),
        ),
      ).toBe(false);
    });

    it.each([
      ['an Electric type', {}, { types: ['electric', 'flying'] }],
      ['Limber', { ability: 'Limber' }, {}],
      ['Quick Feet', { ability: 'Quick Feet' }, {}],
    ])('does not paralyze %s', (_, set, overrides) => {
      expect(
        service.applies(
          modifier('paralysis'),
          pokemon('a', 100, set, overrides),
        ),
      ).toBe(false);
    });
  });

  describe('tiers', () => {
    it("gives one tier to a group's modifiers that reach the same Speed", () => {
      const unburden = pokemon('unburden', 100, {
        ability: 'Unburden',
        item: 'Sitrus Berry',
      });

      const [own, doubled] = service.tiers(unburden, [group('×2')]);

      expect(own).toMatchObject({ speed: 120, modifiers: [] });
      expect(doubled.speed).toBe(240);
      expect(names(doubled.modifiers)).toEqual(['Tailwind', '+2', 'Unburden']);
    });

    it('splits a group whose modifiers round differently', () => {
      const scarf = pokemon('scarf', 83, { item: 'Choice Scarf' });

      const [own, ...halved] = service.tiers(scarf, [group('×1/2')]);

      expect(own.speed).toBe(154);
      expect(halved.map((tier) => [tier.speed, names(tier.modifiers)])).toEqual(
        [
          [76, ['-2']],
          [77, ['Paralysis']],
        ],
      );
    });
  });

  describe('ladder', () => {
    const slow = pokemon('slow', 100);
    const alsoSlow = pokemon('alsoSlow', 100);

    it('sorts fastest first and flags ties between Pokémon', () => {
      const ladder = service.ladder([slow, fast, alsoSlow], {
        groups: [group('×2')],
      });

      expect(
        ladder.map((tier) => [tier.pokemon.key, tier.speed, tier.tie]),
      ).toEqual([
        ['fast', 410, false],
        ['slow', 240, true],
        ['alsoSlow', 240, true],
        ['fast', 205, false],
        ['slow', 120, true],
        ['alsoSlow', 120, true],
      ]);
      expect(ladder[0].group?.label).toBe('×2');
      expect(ladder[3].group).toBeUndefined();
    });

    it('gives each Pokémon its own groups', () => {
      const ladder = service.ladder([slow, fast], {
        groups: ({ key }) => (key === 'slow' ? [group('×2')] : []),
      });

      expect(ladder.map((tier) => [tier.pokemon.key, tier.speed])).toEqual([
        ['slow', 240],
        ['fast', 205],
        ['slow', 120],
      ]);
    });

    it('sorts slowest first under Trick Room', () => {
      const ladder = service.ladder([fast, slow], { trickRoom: true });

      expect(ladder.map((tier) => tier.speed)).toEqual([120, 205]);
    });

    it("doesn't tie a Pokémon with its other form", () => {
      const mega = pokemon('slow-mega', 100, {}, { formOf: 'slow' });

      const ladder = service.ladder([slow, mega]);

      expect(ladder.map((tier) => [tier.speed, tier.tie])).toEqual([
        [120, false],
        [120, false],
      ]);
      expect(service.ladder([slow, mega, alsoSlow])[1].tie).toBe(true);
    });
  });
});

describe('natures', () => {
  it('names all 25, with the stats each raises and lowers', () => {
    expect(new Set(NATURE_NAMES).size).toBe(25);
    expect(NATURE_NAMES).toEqual(expect.arrayContaining(['Timid', 'Quirky']));
    expect(natureEffect('Timid')).toEqual({ raised: 'spe', lowered: 'atk' });
    expect(natureEffect('quiet')).toEqual({ raised: 'spa', lowered: 'spe' });
    expect(natureEffect('Serious')).toBeUndefined();
    expect(natureEffect(undefined)).toBeUndefined();
  });
});

describe('investment limits', () => {
  it('allows 252 EVs a stat and 510 in all, or 32 and 66 stat points', () => {
    expect(new SpeedService('evs').limits).toEqual({
      perStat: 252,
      total: 510,
    });
    expect(new SpeedService('sp').limits).toEqual({ perStat: 32, total: 66 });
  });

  it('adds up what every stat, HP included, is invested in', () => {
    const service = new SpeedService('evs');
    expect(service.invested({ evs: { ...evs(252), hp: 252, atk: 4 } })).toBe(
      508,
    );
    expect(service.invested({})).toBe(0);
  });
});

describe('speed changes', () => {
  const service = new SpeedService('evs');
  // 135 Speed with no investment
  const set = {
    species: 'flutter mane',
    nature: 'Modest',
    item: 'Booster Energy',
    ability: 'Protosynthesis',
    evs: { ...evs(0), hp: 252, spa: 252 },
  };
  const speedWith = (changes: Parameters<typeof withSpeedChanges>[1]) =>
    service.speed(pokemon('flutter', 115, withSpeedChanges(set, changes)));

  it('changes the Speed investment, keeping the other stats', () => {
    const changed = withSpeedChanges(set, { investment: 252 });

    expect(changed.evs).toEqual({ ...evs(252), hp: 252, spa: 252 });
    expect(speedWith({})).toBe(135);
    expect(speedWith({ investment: 252 })).toBe(167);
  });

  it('changes the nature, Speed IV and item', () => {
    expect(speedWith({ nature: 'Timid' })).toBe(148);
    expect(speedWith({ nature: 'Brave', iv: 0 })).toBe(108);
    expect(speedWith({ item: 'Choice Scarf' })).toBe(202);
  });

  it('takes the item away, and changes the ability', () => {
    const changed = withSpeedChanges(set, { item: '', ability: 'Unburden' });

    expect(changed.item).toBeUndefined();
    expect(changed.ability).toBe('Unburden');
  });

  it('keeps only the changes that differ from the set, however spelled', () => {
    expect(
      differingChanges(set, {
        investment: 0,
        iv: 31,
        nature: 'modest',
        item: 'booster-energy',
        ability: 'Protosynthesis',
      }),
    ).toEqual({});
    expect(
      differingChanges(set, { investment: 4, nature: 'Timid', item: '' }),
    ).toEqual({ investment: 4, nature: 'Timid', item: '' });
  });
});
