import {
  type CalcPokemon,
  DamageService,
  DamageServiceFactory,
} from './damage';

const gen9 = DamageServiceFactory.forStatSystem('evs');
const champions = DamageServiceFactory.forStatSystem('sp');

const flutterMane: CalcPokemon = {
  species: 'flutter-mane',
  nature: 'Timid',
  evs: { hp: 4, spa: 252, spe: 252 },
  item: 'Booster Energy',
  ability: 'Protosynthesis',
  moves: ['Moonblast', 'Shadow Ball', 'Protect', 'Icy Wind'],
};

const incineroar: CalcPokemon = {
  species: 'incineroar',
  spread: 'auto',
  item: 'Sitrus Berry',
  ability: 'Intimidate',
};

describe('DamageService', () => {
  describe('calculate', () => {
    it('calculates a move with the sets as they are', () => {
      const result = gen9.calculate(flutterMane, incineroar, 'moonblast');

      expect(result).toMatchObject({
        move: 'Moonblast',
        category: 'Special',
        range: [66, 78],
        percent: [32.6, 38.6],
        defenderHP: 202,
        defenderMaxHP: 202,
        koText: '97.9% chance to 3HKO',
        zero: false,
      });
      expect(result?.rolls).toHaveLength(16);
      expect(result?.desc).toBe(
        '252 SpA Flutter Mane Moonblast vs. 252 HP / 252+ SpD Incineroar: 66-78 (32.6 - 38.6%) -- 97.9% chance to 3HKO',
      );
    });

    it('gives the worst case the most attack, or bulk, in the move’s category', () => {
      const physical = gen9.calculate(
        { species: 'incineroar', spread: 'auto' },
        { species: 'flutter-mane', spread: 'auto' },
        'Flare Blitz',
      );
      const special = gen9.calculate(
        { species: 'incineroar', spread: 'auto' },
        { species: 'flutter-mane', spread: 'auto' },
        'Overheat',
      );

      expect(physical?.desc).toContain(
        '252+ Atk Incineroar Flare Blitz vs. 252 HP / 252+ Def Flutter Mane',
      );
      expect(special?.desc).toContain(
        '252+ SpA Incineroar Overheat vs. 252 HP / 252+ SpD Flutter Mane',
      );
    });

    it('does no damage with status moves and immunities, without throwing', () => {
      const status = gen9.calculate(flutterMane, incineroar, 'Protect');
      const immune = gen9.calculate(
        { species: 'rillaboom', spread: 'auto' },
        { species: 'gholdengo', spread: 'auto' },
        'Fake Out',
      );

      expect(status).toMatchObject({
        category: 'Status',
        range: [0, 0],
        koText: '',
        zero: true,
      });
      expect(immune).toMatchObject({
        category: 'Physical',
        range: [0, 0],
        zero: true,
        desc: 'Rillaboom Fake Out vs. Gholdengo: no damage',
      });
    });

    it('knows nothing of unknown species and moves', () => {
      expect(
        gen9.calculate({ species: 'missingno' }, incineroar, 'Tackle'),
      ).toBeUndefined();
      expect(
        gen9.calculate(flutterMane, incineroar, 'Not a move'),
      ).toBeUndefined();
    });

    it('takes the defender’s remaining HP into account', () => {
      const result = gen9.calculate(
        flutterMane,
        { ...incineroar, hpPercent: 50 },
        'Moonblast',
      );

      expect(result).toMatchObject({
        defenderHP: 101,
        defenderMaxHP: 202,
        koText: 'guaranteed 2HKO',
      });
    });

    it('adds up the hits of multi-hit moves in each roll', () => {
      const urshifu: CalcPokemon = {
        species: 'urshifu-rapid-strike',
        spread: 'auto',
      };
      const strikes = gen9.calculate(urshifu, incineroar, 'Surging Strikes')!;

      expect(strikes.range).toEqual([180, 216]);
      expect(strikes.rolls).toHaveLength(16);
      expect(strikes.rolls[0]).toBe(180);
      expect(strikes.rolls[15]).toBe(216);
    });

    it('hits as many times as asked', () => {
      const maushold: CalcPokemon = { species: 'maushold', spread: 'auto' };
      const four = gen9.calculate(
        maushold,
        incineroar,
        'Population Bomb',
        {},
        { hits: 4 },
      )!;
      const ten = gen9.calculate(maushold, incineroar, 'Population Bomb')!;

      expect(ten.range[0]).toBeGreaterThan(four.range[1]);
    });

    it('only terastallizes in Gen 9', () => {
      const tera = { ...flutterMane, teraType: 'fairy', terastallized: true };

      expect(gen9.calculate(tera, incineroar, 'Moonblast')?.desc).toContain(
        'Tera Fairy Flutter Mane',
      );
      expect(
        champions.calculate(
          {
            species: 'sylveon',
            spread: 'auto',
            teraType: 'Fairy',
            terastallized: true,
          },
          { species: 'incineroar', spread: 'auto' },
          'Hyper Voice',
        )?.desc,
      ).not.toContain('Tera');
    });

    it('Mega Evolves with its Mega Stone, taking the Mega’s ability', () => {
      const camerupt: CalcPokemon = {
        species: 'camerupt',
        item: 'Cameruptite',
        spread: 'special-attack',
      };
      const target: CalcPokemon = { species: 'incineroar', spread: 'none' };

      expect(champions.megaForme(camerupt)).toBe('Camerupt-Mega');
      expect(
        champions.calculate({ ...camerupt, mega: true }, target, 'Heat Wave')
          ?.desc,
      ).toBe(
        '32+ SpA Sheer Force Camerupt-Mega Heat Wave vs. 0 HP / 0 SpD Incineroar: 51-61 (30 - 35.8%) -- 41.4% chance to 3HKO',
      );
      expect(
        champions.calculate(camerupt, target, 'Heat Wave')?.desc,
      ).toContain('32+ SpA Camerupt Heat Wave');
      expect(
        champions.megaForme({ species: 'camerupt', item: 'Leftovers' }),
      ).toBeUndefined();
    });

    it('applies the field, each side from its own point of view', () => {
      const field = {
        weather: 'Sun' as const,
        defenderSide: { lightScreen: true },
      };
      const plain = gen9.calculate(
        { species: 'incineroar', spread: 'auto' },
        { species: 'amoonguss', spread: 'auto' },
        'Flamethrower',
      )!;
      const sunny = gen9.calculate(
        { species: 'incineroar', spread: 'auto' },
        { species: 'amoonguss', spread: 'auto' },
        'Flamethrower',
        field,
      )!;

      expect(sunny.desc).toContain('in Sun');
      expect(sunny.desc).toContain('Light Screen');
      expect(DamageService.swapSides(field)).toEqual({
        weather: 'Sun',
        attackerSide: { lightScreen: true },
        defenderSide: undefined,
      });
      expect(plain.desc).not.toContain('Sun');
    });
  });

  describe('presetSpread', () => {
    it('puts the rest in HP for attack presets', () => {
      expect(
        gen9.presetSpread('physical-attack', { species: 'incineroar' }),
      ).toEqual({
        evs: { hp: 4, atk: 252, def: 0, spa: 0, spd: 0, spe: 252 },
        nature: 'Adamant',
      });
      expect(
        champions.presetSpread('special-attack', { species: 'incineroar' }),
      ).toEqual({
        evs: { hp: 2, atk: 0, def: 0, spa: 32, spd: 0, spe: 32 },
        nature: 'Modest',
      });
    });

    it('lowers the lower attacking stat for bulk presets', () => {
      expect(
        gen9.presetSpread('special-bulk', { species: 'flutter-mane' }),
      ).toEqual({
        evs: { hp: 252, atk: 0, def: 4, spa: 0, spd: 252, spe: 0 },
        nature: 'Calm',
      });
      expect(
        gen9.presetSpread('physical-bulk', { species: 'incineroar' }),
      ).toMatchObject({ nature: 'Impish' });
    });

    it('keeps a known nature', () => {
      expect(
        gen9.presetSpread('physical-bulk', {
          species: 'incineroar',
          nature: 'Careful',
          natureKnown: true,
        }),
      ).toMatchObject({ nature: 'Careful' });
      expect(
        gen9.presetSpread('physical-bulk', {
          species: 'incineroar',
          nature: 'Careful',
        }),
      ).toMatchObject({ nature: 'Impish' });
    });

    it('invests nothing with no preset', () => {
      expect(gen9.presetSpread('none', { species: 'incineroar' })).toEqual({
        evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
        nature: 'Serious',
      });
    });
  });

  describe('bestMove', () => {
    it('picks the move that takes the most HP, skipping those that do none', () => {
      expect(gen9.bestMove(flutterMane, incineroar)?.move).toBe('Moonblast');
      expect(
        gen9.bestMove({ ...flutterMane, moves: ['Protect'] }, incineroar),
      ).toBeUndefined();
    });
  });

  describe('combined', () => {
    const flutter: CalcPokemon = {
      species: 'flutter-mane',
      spread: 'special-attack',
    };
    const urshifu: CalcPokemon = {
      species: 'urshifu',
      spread: 'physical-attack',
    };
    const attacks = [
      { attacker: flutter, move: 'Moonblast' },
      { attacker: urshifu, move: 'Wicked Blow' },
    ];
    const target: CalcPokemon = { species: 'incineroar', spread: 'none' };

    it('adds up the attacks, with every pair of rolls', () => {
      const result = gen9.combined(attacks, target)!;

      expect(result.results.map((hit) => hit.range)).toEqual([
        [100, 118],
        [59, 69],
      ]);
      expect(result).toMatchObject({
        range: [159, 187],
        percent: [93.5, 110],
        defenderHP: 170,
        defenderMaxHP: 170,
        // 165 of the 256 pairs of rolls take 170 HP or more
        koChance: 165 / 256,
        koText: '64.5% chance to KO',
        sitrus: false,
      });
    });

    it('heals it once with its Sitrus Berry at half HP or less', () => {
      const result = gen9.combined(attacks, {
        ...target,
        item: 'Sitrus Berry',
      })!;

      expect(result).toMatchObject({
        range: [159, 187],
        koChance: 0,
        koText: 'no KO',
        sitrus: true,
      });
    });

    it('breaks Multiscale after the first hit', () => {
      const moonblast = { attacker: flutter, move: 'Moonblast' };
      const result = gen9.combined([moonblast, moonblast], {
        species: 'dragonite',
        spread: 'none',
        ability: 'Multiscale',
      })!;

      expect(result.results[0].desc).toContain('Multiscale');
      expect(result.results[1].desc).not.toContain('Multiscale');
      expect(result.koText).toBe('guaranteed KO');
    });

    it('starts from its remaining HP', () => {
      expect(
        gen9.combined([attacks[0]], { ...target, hpPercent: 30 }),
      ).toMatchObject({ defenderHP: 51, koText: 'guaranteed KO' });
    });

    it('knows nothing without attacks, or with an unknown one', () => {
      expect(gen9.combined([], target)).toBeUndefined();
      expect(
        gen9.combined([{ attacker: flutter, move: 'Nope' }], target),
      ).toBeUndefined();
    });
  });

  it('knows each stat system’s limits and moves', () => {
    expect(gen9.limits).toEqual({ perStat: 252, total: 510 });
    expect(champions.limits).toEqual({ perStat: 32, total: 66 });
    expect(gen9.moveCategory('u-turn')).toBe('Physical');
    expect(gen9.moveCategory('nope')).toBeUndefined();
    expect(gen9.moveStats('Body Press')).toMatchObject({
      offensive: 'def',
      defensive: 'def',
    });
    expect(gen9.moveStats('Psyshock')).toMatchObject({
      category: 'Special',
      offensive: 'spa',
      defensive: 'def',
    });
    expect(gen9.moveStats('Foul Play')?.targetsAttack).toBe(true);
    expect(gen9.baseStats('nope')).toBeUndefined();
  });

  it('gives its stats, in its Mega forme once it Mega Evolves', () => {
    expect(gen9.statsOf(flutterMane)).toEqual({
      hp: 131,
      atk: 67,
      def: 75,
      spa: 187,
      spd: 155,
      spe: 205,
    });
    const venusaur: CalcPokemon = { species: 'venusaur', item: 'Venusaurite' };
    expect(gen9.statsOf(venusaur)?.def).toBe(103);
    expect(gen9.statsOf({ ...venusaur, mega: true })?.def).toBe(143);
    expect(gen9.statsOf({ species: 'missingno-fake' })).toBeUndefined();
  });

  it('finds the Mega Stone for a Mega forme', () => {
    expect(gen9.megaStone('charizard', 'charizard-mega-y')).toBe(
      'Charizardite Y',
    );
    expect(champions.megaStone('Floette-Eternal', 'floette-mega')).toBe(
      'Floettite',
    );
    expect(gen9.megaStone('charizard', 'charizard')).toBeUndefined();
    expect(gen9.megaStone('nope', 'charizard-mega-y')).toBeUndefined();
  });

  it('lists what it knows, sorted, once', () => {
    const { catalog } = champions;

    expect(catalog.species).toContain('Charizard-Mega-Y');
    // Scarlet/Violet's, which Champions' data lacks
    expect(catalog.species).toContain('Amoonguss');
    expect(new Set(catalog.species).size).toBe(catalog.species.length);
    expect(catalog.moves).toContain('Fake Out');
    expect(catalog.items).toContain('Sitrus Berry');
    expect(catalog.abilities).toContain('Intimidate');
    expect(catalog.types).not.toContain('???');
    expect(catalog.types).toContain('Fairy');
    expect(catalog.moves).toEqual(
      [...catalog.moves].sort((a, b) => a.localeCompare(b)),
    );
    expect(champions.catalog).toBe(catalog);
  });

  describe("what Champions' data lacks", () => {
    const regieleki: CalcPokemon = {
      species: 'regieleki',
      nature: 'Timid',
      ability: 'Transistor',
      evs: { hp: 2, spa: 32, spe: 32 },
    };
    const bulkyIncineroar: CalcPokemon = {
      species: 'incineroar',
      nature: 'Careful',
      evs: { hp: 32, spd: 32 },
    };
    // the EVs that give the same stats
    const asEvs = (set: CalcPokemon, evs: CalcPokemon['evs']) => ({
      ...set,
      evs,
    });

    it("calculates with Scarlet/Violet's rules and the same stats", () => {
      const result = champions.calculate(
        regieleki,
        bulkyIncineroar,
        'Thunderbolt',
      );
      const sameStats = gen9.calculate(
        asEvs(regieleki, { hp: 12, spa: 252, spe: 252 }),
        asEvs(bulkyIncineroar, { hp: 252, spd: 252 }),
        'Thunderbolt',
      );

      // Transistor, which Champions' rules don't know yet
      expect(result?.range).toEqual([66, 78]);
      expect(result?.range).toEqual(sameStats?.range);
      expect(result?.fromScarletViolet).toEqual(['Regieleki', 'Transistor']);
      expect(result?.desc).toBe(
        '32 SpA Transistor Regieleki Thunderbolt vs. 32 HP / 32+ SpD Incineroar: 66-78 (32.6 - 38.6%) -- 97.9% chance to 3HKO',
      );
      expect(sameStats?.fromScarletViolet).toBeUndefined();
      expect(champions.statsOf(regieleki)).toEqual({
        hp: 157,
        atk: 108,
        def: 70,
        spa: 152,
        spd: 70,
        spe: 277,
      });
    });

    it("keeps Champions' rules when its data has everything", () => {
      const result = champions.calculate(
        bulkyIncineroar,
        { species: 'garchomp' },
        'Flare Blitz',
      );

      expect(result?.range).toBeDefined();
      expect(result?.fromScarletViolet).toBeUndefined();
    });

    it("keeps Champions' data for a move it has", () => {
      const attacker = { species: 'incineroar', nature: 'Modest' };

      // Apple Acid has 90 power in Champions, 80 in Scarlet/Violet
      expect(
        champions.calculate(
          { ...attacker, evs: { spa: 32 } },
          regieleki,
          'Apple Acid',
        )?.range,
      ).toEqual([71, 84]);
      expect(
        gen9.calculate(
          { ...attacker, evs: { spa: 252 } },
          asEvs(regieleki, { hp: 12, spa: 252, spe: 252 }),
          'Apple Acid',
        )?.range,
      ).toEqual([62, 74]);
    });

    it('names what it lacks, and Mega Evolves with it', () => {
      expect(
        champions.fromScarletViolet(
          [{ species: 'incineroar', item: 'Choice Specs' }],
          ['Thunder Cage', 'Flare Blitz'],
        ),
      ).toEqual(['Choice Specs', 'Thunder Cage']);
      expect(champions.moveStats('Thunder Cage')?.category).toBe('Special');
      expect(
        champions.megaForme({ species: 'heatran', item: 'Heatranite' }),
      ).toBe('Heatran-Mega');
      expect(champions.megaStone('heatran', 'Heatran-Mega')).toBe('Heatranite');
      expect(gen9.fromScarletViolet([regieleki])).toEqual([]);
    });
  });

  it('builds one service per stat system', () => {
    expect(DamageServiceFactory.forStatSystem('evs')).toBe(gen9);
    expect(DamageServiceFactory.forStatSystem('sp')).toBe(champions);
  });
});
