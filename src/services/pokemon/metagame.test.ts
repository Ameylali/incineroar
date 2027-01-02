import MetagameService, { COMMON_SET_SIZES, speedBuildOf } from './metagame';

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

  describe('commonSets', () => {
    const full = (
      species: string,
      item: string,
      ability: string,
      teraType: string,
      moves: string[],
    ) => ({ species, item, ability, teraType, moves });

    it('keeps the most common values of each Pokémon, with their share of its sets', () => {
      const teams = [
        [
          full('incineroar', 'Sitrus Berry', 'Intimidate', 'Ghost', [
            'Fake Out',
            'Knock Off',
            'Parting Shot',
            'Flare Blitz',
          ]),
        ],
        [
          full('incineroar', 'Safety Goggles', 'Intimidate', 'Grass', [
            'Fake Out',
            'Knock Off',
            'Will-O-Wisp',
            'Protect',
          ]),
        ],
        [
          full('incineroar', 'sitrus berry', 'Blaze', 'Ghost', [
            'fake out',
            'U-turn',
            'Parting Shot',
            'Flare Blitz',
          ]),
        ],
        [full('rillaboom', 'Assault Vest', 'Grassy Surge', 'Fire', [])],
      ];

      const [incineroar, rillaboom] = new MetagameService().commonSets(teams);

      expect(incineroar).toEqual({
        species: 'incineroar',
        teams: 3,
        items: [
          { value: 'Sitrus Berry', share: 2 / 3 },
          { value: 'Safety Goggles', share: 1 / 3 },
        ],
        abilities: [
          { value: 'Intimidate', share: 2 / 3 },
          { value: 'Blaze', share: 1 / 3 },
        ],
        teraTypes: [
          { value: 'Ghost', share: 2 / 3 },
          { value: 'Grass', share: 1 / 3 },
        ],
        moves: [
          { value: 'Fake Out', share: 1 },
          { value: 'Flare Blitz', share: 2 / 3 },
          { value: 'Knock Off', share: 2 / 3 },
          { value: 'Parting Shot', share: 2 / 3 },
          { value: 'Protect', share: 1 / 3 },
          { value: 'U-turn', share: 1 / 3 },
          { value: 'Will-O-Wisp', share: 1 / 3 },
        ],
      });
      expect(rillaboom).toMatchObject({ species: 'rillaboom', teams: 1 });
    });

    it('keeps at most the common set sizes', () => {
      const teams = ['a', 'b', 'c', 'd'].map((x) => [
        full(`pokemon`, `Item ${x}`, `Ability ${x}`, `Type ${x}`, [
          `${x}1`,
          `${x}2`,
          `${x}3`,
        ]),
      ]);

      const [pokemon] = new MetagameService().commonSets(teams);

      expect(pokemon.items).toHaveLength(COMMON_SET_SIZES.items);
      expect(pokemon.abilities).toHaveLength(COMMON_SET_SIZES.abilities);
      expect(pokemon.teraTypes).toHaveLength(COMMON_SET_SIZES.teraTypes);
      expect(pokemon.moves).toHaveLength(COMMON_SET_SIZES.moves);
    });

    it('counts a set once per team and a move once per set', () => {
      const teams = [
        [
          full('incineroar', 'Sitrus Berry', 'Intimidate', 'Ghost', [
            'Fake Out',
            'fake-out',
          ]),
          full('incineroar', 'Leftovers', 'Blaze', 'Water', []),
          {},
        ],
      ];

      expect(new MetagameService().commonSets(teams)).toEqual([
        {
          species: 'incineroar',
          teams: 1,
          items: [{ value: 'Sitrus Berry', share: 1 }],
          abilities: [{ value: 'Intimidate', share: 1 }],
          teraTypes: [{ value: 'Ghost', share: 1 }],
          moves: [{ value: 'Fake Out', share: 1 }],
        },
      ]);
    });

    it('ranks the Pokémon on the most teams, up to its top', () => {
      const teams = [
        [{ species: 'incineroar' }, { species: 'amoonguss' }],
        [{ species: 'incineroar' }, { species: 'rillaboom' }],
      ];

      expect(
        new MetagameService({ top: 2 })
          .commonSets(teams)
          .map(({ species }) => species),
      ).toEqual(['incineroar', 'amoonguss']);
    });
  });
});
