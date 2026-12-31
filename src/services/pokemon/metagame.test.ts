import MetagameService, { speedBuildOf } from './metagame';

const set = (species: string, item?: string, ability?: string) => ({
  species,
  item,
  ability,
});

describe('speedBuildOf', () => {
  it.each([
    [set('garchomp', 'Choice Scarf', 'Rough Skin'), { item: 'Choice Scarf' }],
    [set('garchomp', 'Garchompite', 'Rough Skin'), { item: 'Garchompite' }],
    [set('zacian', 'Rusted Sword', 'Intrepid Sword'), { item: 'Rusted Sword' }],
    [
      set('flutter mane', 'Booster Energy', 'Protosynthesis'),
      { ability: 'Protosynthesis' },
    ],
    [
      set('hawlucha', 'White Herb', 'Unburden'),
      { item: 'White Herb', ability: 'Unburden' },
    ],
    [set('hawlucha', undefined, 'Unburden'), { ability: 'Unburden' }],
    [set('dusclops', 'Eviolite', 'Frisk'), {}],
    [set('zamazenta', 'Rusted Sword', 'Dauntless Shield'), {}],
    [{ species: 'incineroar' }, {}],
  ])('keeps what changes the Speed of %p', (pokemon, build) => {
    expect(speedBuildOf(pokemon)).toEqual(build);
  });
});

describe('MetagameService', () => {
  describe('topPokemon', () => {
    it('ranks the Pokémon on the most teams, then by name', () => {
      const service = new MetagameService({ top: 3 });
      const teams = [
        [set('incineroar'), set('rillaboom')],
        [set('incineroar'), set('amoonguss')],
        [set('rillaboom'), set('amoonguss'), set('incineroar')],
        [set('tornadus'), set('incineroar')],
      ];

      expect(
        service.topPokemon(teams).map(({ species, usage }) => [species, usage]),
      ).toEqual([
        ['incineroar', 1],
        ['amoonguss', 0.5],
        ['rillaboom', 0.5],
      ]);
    });

    it("counts a Pokémon once per team and skips sets it couldn't read", () => {
      const teams = [
        [set('incineroar'), set('incineroar'), undefined, {}],
        [set('rillaboom')],
      ];

      expect(new MetagameService().topPokemon(teams)).toEqual([
        { species: 'incineroar', usage: 0.5, builds: [{ share: 1 }] },
        { species: 'rillaboom', usage: 0.5, builds: [{ share: 1 }] },
      ]);
    });

    it('groups sets by what changes their Speed, as first written', () => {
      const teams = [
        'Booster Energy',
        'Choice Scarf',
        'choice scarf',
        'Choice Specs',
      ].map((item) => [set('flutter mane', item, 'Protosynthesis')]);

      expect(new MetagameService().topPokemon(teams)[0].builds).toEqual([
        { ability: 'Protosynthesis', share: 0.5 },
        { item: 'Choice Scarf', ability: 'Protosynthesis', share: 0.5 },
      ]);
    });

    it('counts every item Unburden can lose as one build', () => {
      const teams = [
        'White Herb',
        'Grassy Seed',
        'Choice Scarf',
        undefined,
      ].map((item) => [set('hawlucha', item, 'Unburden')]);

      expect(new MetagameService().topPokemon(teams)[0].builds).toEqual([
        { item: 'White Herb', ability: 'Unburden', share: 0.5 },
        { item: 'Choice Scarf', ability: 'Unburden', share: 0.25 },
        { ability: 'Unburden', share: 0.25 },
      ]);
    });

    it('keeps up to three builds on at least a quarter of its sets', () => {
      const garchomp = (count: number, item?: string) =>
        Array.from({ length: count }, () => [set('garchomp', item)]);
      const teams = [
        ...garchomp(2, 'Choice Scarf'),
        ...garchomp(2, 'Garchompite'),
        ...garchomp(2, 'Iron Ball'),
        ...garchomp(2),
      ];

      expect(new MetagameService().topPokemon(teams)[0].builds).toEqual([
        { item: 'Choice Scarf', share: 0.25 },
        { item: 'Garchompite', share: 0.25 },
        { item: 'Iron Ball', share: 0.25 },
      ]);
    });

    it('drops builds under a quarter of its sets', () => {
      const tornadus = (item: string) => [set('tornadus', item)];
      const teams = [
        ...['Choice Scarf', 'Choice Scarf', 'Focus Sash'].map(tornadus),
        ...['Iron Ball', 'Covert Cloak', 'Power Anklet'].map(tornadus),
        ...['Macho Brace', 'Power Band'].map(tornadus),
      ];

      expect(new MetagameService().topPokemon(teams)[0].builds).toEqual([
        { item: 'Choice Scarf', share: 0.25 },
        { share: 0.25 },
      ]);
    });

    it('lists no build when even its most common is under a quarter', () => {
      const teams = [
        'Choice Scarf',
        'Iron Ball',
        'Power Anklet',
        'Macho Brace',
        'Focus Sash',
      ].map((item) => [set('tornadus', item)]);

      expect(new MetagameService().topPokemon(teams)).toEqual([
        { species: 'tornadus', usage: 1, builds: [] },
      ]);
    });

    it('ranks nothing without teams', () => {
      expect(new MetagameService().topPokemon([])).toEqual([]);
    });
  });
});
