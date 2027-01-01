import { type CalcPokemon, DamageServiceFactory } from './damage';
import { SpreadHelperFactory } from './spread-helper';

const gen9 = SpreadHelperFactory.forStatSystem('evs');
const champions = SpreadHelperFactory.forStatSystem('sp');
const damage = DamageServiceFactory.forStatSystem('evs');

const chiYu: CalcPokemon = { species: 'chi-yu', spread: 'special-attack' };
const amoonguss: CalcPokemon = { species: 'amoonguss', nature: 'Sassy' };

describe('SpreadHelper', () => {
  describe('minToSurvive', () => {
    it('finds the least HP and defence that survive every roll', () => {
      const [suggestion, ...others] = gen9.minToSurvive(
        chiYu,
        amoonguss,
        'Heat Wave',
      );

      expect(others).toEqual([]);
      expect(suggestion).toMatchObject({
        nature: 'Sassy',
        evs: { hp: 28, atk: 0, def: 0, spa: 0, spd: 180, spe: 0 },
        invested: { hp: 28, spd: 180 },
        spent: 208,
      });
      expect(suggestion.result.range[1]).toBeLessThan(
        suggestion.result.defenderHP,
      );
      const survives = (hp: number, spd: number) => {
        const hit = damage.calculate(
          chiYu,
          { ...amoonguss, evs: { hp, spd } },
          'Heat Wave',
        )!;
        return hit.range[1] < hit.defenderHP;
      };
      expect(survives(28, 176)).toBe(false);
      expect(survives(24, 180)).toBe(false);
    });

    it('lets the highest roll through when asked', () => {
      expect(
        gen9.minToSurvive(chiYu, amoonguss, 'Heat Wave', { target: 'most' }),
      ).toMatchObject([{ invested: { hp: 0, spd: 180 }, spent: 180 }]);
    });

    it('tries the nature that raises the defence, keeping what it lowered', () => {
      expect(
        gen9.minToSurvive(
          { species: 'garchomp', spread: 'physical-attack' },
          {
            species: 'flutter-mane',
            nature: 'Timid',
            evs: { spa: 252, spe: 252 },
          },
          'Earthquake',
        ),
      ).toMatchObject([{ nature: 'Bold', invested: { hp: 0, def: 0 } }]);
    });

    it('invests in stat points one at a time in Champions', () => {
      expect(
        champions.minToSurvive(
          { species: 'garchomp', spread: 'physical-attack' },
          {
            species: 'incineroar',
            nature: 'Adamant',
            evs: { atk: 32, spe: 2 },
          },
          'Earthquake',
        ),
      ).toMatchObject([
        { nature: 'Impish', invested: { hp: 0, def: 0 }, spent: 0 },
        {
          nature: 'Adamant',
          evs: { hp: 0, atk: 32, def: 9, spa: 0, spd: 0, spe: 2 },
          spent: 9,
        },
      ]);
    });

    it('suggests nothing when no spread survives, or the move is unknown', () => {
      const incineroar: CalcPokemon = {
        species: 'incineroar',
        nature: 'Adamant',
        evs: { atk: 252 },
      };
      const urshifu: CalcPokemon = {
        species: 'urshifu-rapid-strike',
        spread: 'physical-attack',
      };

      expect(gen9.minToSurvive(urshifu, incineroar, 'Surging Strikes')).toEqual(
        [],
      );
      expect(gen9.minToSurvive(urshifu, incineroar, 'Nope')).toEqual([]);
    });
  });

  describe('minToKO', () => {
    const serious: CalcPokemon = {
      species: 'chi-yu',
      nature: 'Serious',
      evs: { hp: 252 },
    };

    it('finds the least attack that KOs on every roll', () => {
      expect(gen9.minToKO(serious, amoonguss, 'Heat Wave')).toMatchObject([
        {
          nature: 'Modest',
          evs: { hp: 252, atk: 0, def: 0, spa: 180, spd: 0, spe: 0 },
          invested: { spa: 180 },
          spent: 180,
          result: { koText: 'guaranteed KO' },
        },
      ]);
    });

    it('lets the lowest roll miss when asked', () => {
      expect(
        gen9.minToKO(serious, amoonguss, 'Heat Wave', { target: 'most' }),
      ).toMatchObject([
        { invested: { spa: 164 }, result: { koText: '93.8% chance to KO' } },
      ]);
    });

    it('puts the cheapest nature first', () => {
      expect(
        gen9.minToKO(
          { species: 'incineroar', nature: 'Serious', evs: { hp: 252 } },
          {
            species: 'gholdengo',
            nature: 'Modest',
            evs: { spa: 252, spe: 252 },
          },
          'Flare Blitz',
        ),
      ).toMatchObject([
        { nature: 'Adamant', spent: 0 },
        { nature: 'Serious', spent: 4 },
      ]);
    });

    it('needs less to KO in more hits', () => {
      const kingambit: CalcPokemon = {
        species: 'kingambit',
        nature: 'Serious',
        evs: { hp: 252 },
      };
      const flutterMane: CalcPokemon = {
        species: 'flutter-mane',
        nature: 'Timid',
        evs: { spa: 252, spe: 252 },
      };

      expect(
        gen9.minToKO(kingambit, flutterMane, 'Kowtow Cleave'),
      ).toMatchObject([{ nature: 'Adamant', invested: { atk: 236 } }]);
      expect(
        gen9.minToKO(kingambit, flutterMane, 'Kowtow Cleave', { hits: 2 }),
      ).toMatchObject([{ spent: 0 }, { spent: 0 }]);
    });

    it('suggests nothing for Foul Play, or an unknown move', () => {
      expect(gen9.minToKO(serious, amoonguss, 'Foul Play')).toEqual([]);
      expect(gen9.minToKO(serious, amoonguss, 'Nope')).toEqual([]);
    });
  });

  it('builds one helper per stat system', () => {
    expect(SpreadHelperFactory.forStatSystem('evs')).toBe(gen9);
    expect(gen9.damage).toBe(damage);
  });
});
