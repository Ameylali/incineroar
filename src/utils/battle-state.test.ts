import BattleParserFactory from '@/src/services/pokemon/battle';
import { CalcNamesFactory } from '@/src/services/pokemon/calc-names';
import { Battle } from '@/src/types/api';

import { battleKnowledge } from './battle-knowledge';
import { isDoublesFormat, moveMomentAt } from './battle-state';

const parse = (lines: string[]) =>
  BattleParserFactory.getParser(
    'showdown-sim-protocol',
    CalcNamesFactory.forGeneration(9),
  ).parse({ name: 'Game 1', playerTag: 'p1' } as never, [
    '|player|p1|me|1|',
    '|player|p2|rival|2|',
    '|tier|[Gen 9] VGC 2025 Reg I',
    '|start',
    '|switch|p1a: Zard|Charizard, L50, M|100/100',
    '|switch|p1b: Farigiraf|Farigiraf, L50, F|100/100',
    '|switch|p2a: Urshifu|Urshifu-Rapid-Strike, L50, M|100/100',
    '|switch|p2b: Amoonguss|Amoonguss, L50, F|100/100',
    '|turn|1',
    ...lines,
    // the last turn's actions are kept when the battle ends
    '|win|me',
  ]) as Pick<Battle, 'turns' | 'teamSheets' | 'format'>;

/** The moment of the last time the move was used */
const momentOf = (lines: string[], move: string) => {
  const battle = parse(lines);
  const knowledge = battleKnowledge(battle);
  for (let turn = battle.turns.length - 1; turn >= 0; turn--) {
    const action = battle.turns[turn].actions.findLastIndex(
      ({ type, name }) => type === 'move' && name === move,
    );
    if (action !== -1) {
      return moveMomentAt(battle, knowledge, turn, action);
    }
  }
  throw new Error(`${move} wasn't used`);
};

const heatWave = '|move|p1a: Zard|Heat Wave|p2a: Urshifu|[spread] p2a,p2b';
const surgingStrikes = '|move|p2a: Urshifu|Surging Strikes|p1a: Zard';

describe('moveMomentAt', () => {
  it('names the attacker, its first target and the move', () => {
    const moment = momentOf([heatWave], 'Heat Wave');

    expect(moment).toMatchObject({
      move: 'Heat Wave',
      attacker: {
        side: 'p1',
        pokemon: { species: 'charizard' },
        boosts: {},
        terastallized: false,
        mega: false,
      },
      defender: { side: 'p2', pokemon: { species: 'urshifu-rapid-strike' } },
      field: { doubles: true, attackerSide: {}, defenderSide: {} },
      crit: false,
    });
  });

  it('is only for moves', () => {
    const battle = parse([heatWave]);

    expect(moveMomentAt(battle, battleKnowledge(battle), 0, 0)).toBeUndefined();
  });

  it('has no defender when the move targeted none', () => {
    const moment = momentOf(['|move|p1a: Zard|Protect|p1a: Zard'], 'Protect');

    expect(moment?.defender?.pokemon.species).toBe('charizard');
    expect(
      momentOf(['|move|p1a: Zard|Tailwind|'], 'Tailwind')?.defender,
    ).toBeUndefined();
  });

  it('keeps the weather, terrain and Gravity until they end', () => {
    const during = momentOf(
      [
        '|-weather|SunnyDay|[from] ability: Drought|[of] p1a: Zard',
        '|-fieldstart|move: Grassy Terrain|[from] ability: Grassy Surge|[of] p2a: Urshifu',
        '|-fieldstart|move: Gravity',
        '|turn|2',
        heatWave,
      ],
      'Heat Wave',
    );
    const after = momentOf(
      [
        '|-weather|RainDance',
        '|-fieldstart|move: Psychic Terrain',
        '|-fieldstart|move: Gravity',
        '|-weather|none',
        '|-fieldend|move: Psychic Terrain',
        '|-fieldend|move: Gravity',
        heatWave,
      ],
      'Heat Wave',
    );

    expect(during?.field).toMatchObject({
      weather: 'Sun',
      terrain: 'Grassy',
      gravity: true,
    });
    expect(after?.field).not.toHaveProperty('weather');
    expect(after?.field).not.toHaveProperty('terrain');
    expect(after?.field).not.toHaveProperty('gravity');
  });

  it('keeps a terrain when another one ends', () => {
    const moment = momentOf(
      [
        '|-fieldstart|move: Grassy Terrain',
        '|-fieldend|move: Psychic Terrain',
        heatWave,
      ],
      'Heat Wave',
    );

    expect(moment?.field.terrain).toBe('Grassy');
  });

  it("puts each side's screens on the attacker's or the defender's side", () => {
    const lines = [
      '|-sidestart|p2: rival|Reflect',
      '|-sidestart|p2: rival|move: Light Screen',
      '|-sidestart|p1: me|move: Aurora Veil',
      '|-sideend|p2: rival|Reflect',
    ];

    expect(momentOf([...lines, heatWave], 'Heat Wave')?.field).toMatchObject({
      attackerSide: { auroraVeil: true },
      defenderSide: { lightScreen: true, reflect: false },
    });
    expect(
      momentOf([...lines, surgingStrikes], 'Surging Strikes')?.field,
    ).toMatchObject({
      attackerSide: { lightScreen: true },
      defenderSide: { auroraVeil: true },
    });
    expect(
      momentOf([...lines, '|-swapsideconditions', heatWave], 'Heat Wave')
        ?.field,
    ).toMatchObject({
      attackerSide: { lightScreen: true },
      defenderSide: { auroraVeil: true },
    });
  });

  it('is helped by a Helping Hand on the attacker earlier in the turn', () => {
    const helped = [
      '|move|p1b: Farigiraf|Helping Hand|p1a: Zard',
      '|-singleturn|p1a: Zard|Helping Hand|[of] p1b: Farigiraf',
    ];

    expect(
      momentOf([...helped, heatWave], 'Heat Wave')?.field.attackerSide,
    ).toEqual({ helpingHand: true });
    expect(
      momentOf([...helped, surgingStrikes], 'Surging Strikes')?.field
        .attackerSide,
    ).toEqual({});
    expect(
      momentOf([...helped, '|turn|2', heatWave], 'Heat Wave')?.field
        .attackerSide,
    ).toEqual({});
  });

  it("adds up each Pokémon's boosts, whoever caused them", () => {
    const moment = momentOf(
      [
        '|-boost|p1a: Zard|spa|1',
        '|-boost|p1a: Zard|spa|2',
        '|-unboost|p2a: Urshifu|atk|1|[from] ability: Intimidate|[of] p1b: Farigiraf',
        '|-unboost|p2a: Urshifu|def|1',
        '|-boost|p2a: Urshifu|atk|2|[from] ability: Defiant',
        heatWave,
      ],
      'Heat Wave',
    );

    expect(moment?.attacker.boosts).toEqual({ spa: 3 });
    expect(moment?.defender?.boosts).toEqual({ atk: 1, def: -1 });
  });

  it('caps boosts at ±6 and sets them', () => {
    const moment = momentOf(
      [
        '|-setboost|p2a: Urshifu|atk|6|[from] move: Belly Drum',
        '|-boost|p2a: Urshifu|atk|2',
        '|-unboost|p2a: Urshifu|def|12',
        surgingStrikes,
      ],
      'Surging Strikes',
    );

    expect(moment?.attacker.boosts).toEqual({ atk: 6, def: -6 });
  });

  it('clears boosts, some or all, and when the Pokémon switches out', () => {
    const boosted = [
      '|-boost|p1a: Zard|spa|2',
      '|-unboost|p1a: Zard|spd|1',
      '|-boost|p2a: Urshifu|atk|2',
      '|-unboost|p2a: Urshifu|def|1',
    ];

    const clearedAll = momentOf(
      [...boosted, '|-clearallboost', heatWave],
      'Heat Wave',
    );
    expect(clearedAll?.attacker.boosts).toEqual({});
    expect(clearedAll?.defender?.boosts).toEqual({});

    const cleared = momentOf(
      [...boosted, '|-clearboost|p1a: Zard', heatWave],
      'Heat Wave',
    );
    expect(cleared?.attacker.boosts).toEqual({});
    expect(cleared?.defender?.boosts).toEqual({ atk: 2, def: -1 });

    expect(
      momentOf(
        [...boosted, '|-clearnegativeboost|p1a: Zard', heatWave],
        'Heat Wave',
      )?.attacker.boosts,
    ).toEqual({ spa: 2 });
    expect(
      momentOf(
        [
          ...boosted,
          '|-clearpositiveboost|p2a: Urshifu|p1a: Zard|move: Spectral Thief',
          heatWave,
        ],
        'Heat Wave',
      )?.defender?.boosts,
    ).toEqual({ def: -1 });
    expect(
      momentOf([...boosted, '|-invertboost|p1a: Zard', heatWave], 'Heat Wave')
        ?.attacker.boosts,
    ).toEqual({ spa: -2, spd: 1 });

    const switched = momentOf(
      [
        ...boosted,
        '|switch|p1a: Inci|Incineroar, L50, M|100/100',
        '|turn|2',
        '|switch|p1a: Zard|Charizard, L50, M|100/100',
        heatWave,
      ],
      'Heat Wave',
    );
    expect(switched?.attacker.boosts).toEqual({});
    expect(switched?.defender?.boosts).toEqual({ atk: 2, def: -1 });
  });

  it('swaps and copies boosts', () => {
    const boosted = [
      '|-boost|p1a: Zard|spa|2',
      '|-boost|p2a: Urshifu|atk|2',
      '|-unboost|p2a: Urshifu|spa|1',
      '|-unboost|p2a: Urshifu|def|1',
    ];

    const swappedSome = momentOf(
      [
        ...boosted,
        '|-swapboost|p1a: Zard|p2a: Urshifu|atk, spa|[from] move: Power Swap',
        heatWave,
      ],
      'Heat Wave',
    );
    expect(swappedSome?.attacker.boosts).toEqual({ atk: 2, spa: -1 });
    expect(swappedSome?.defender?.boosts).toEqual({ spa: 2, def: -1 });

    const swappedAll = momentOf(
      [
        ...boosted,
        '|-swapboost|p1a: Zard|p2a: Urshifu|[from] move: Heart Swap',
        heatWave,
      ],
      'Heat Wave',
    );
    expect(swappedAll?.attacker.boosts).toEqual({ atk: 2, spa: -1, def: -1 });
    expect(swappedAll?.defender?.boosts).toEqual({ spa: 2 });

    const copied = momentOf(
      [
        ...boosted,
        '|-copyboost|p1a: Zard|p2a: Urshifu|[from] move: Psych Up',
        heatWave,
      ],
      'Heat Wave',
    );
    expect(copied?.attacker.boosts).toEqual({ atk: 2, spa: -1, def: -1 });
    expect(copied?.defender?.boosts).toEqual({ atk: 2, spa: -1, def: -1 });
  });

  it('keeps a status until it is cured, even through a switch', () => {
    const statused = [
      '|-status|p1a: Zard|brn',
      '|-status|p2a: Urshifu|par|[from] item: Flame Orb',
    ];

    const moment = momentOf(
      [
        ...statused,
        '|switch|p1a: Inci|Incineroar, L50, M|100/100',
        '|turn|2',
        '|switch|p1a: Zard|Charizard, L50, M|100/100',
        heatWave,
      ],
      'Heat Wave',
    );
    expect(moment?.attacker.status).toBe('brn');
    expect(moment?.defender?.status).toBe('par');

    const cured = momentOf(
      [
        ...statused,
        '|-curestatus|p1a: Zard|brn|[msg]',
        '|-curestatus|p2a: Urshifu|par|[from] ability: Natural Cure',
        heatWave,
      ],
      'Heat Wave',
    );
    expect(cured?.attacker.status).toBeUndefined();
    expect(cured?.defender?.status).toBeUndefined();

    const team = momentOf(
      [
        ...statused,
        '|-cureteam|p1b: Farigiraf|[from] move: Aromatherapy',
        heatWave,
      ],
      'Heat Wave',
    );
    expect(team?.attacker.status).toBeUndefined();
    expect(team?.defender?.status).toBe('par');
  });

  it('is Terastallized or Mega Evolved only after it happened', () => {
    const lines = [
      heatWave,
      surgingStrikes,
      '|turn|2',
      '|-mega|p1a: Zard|Charizard|Charizardite Y',
      '|detailschange|p1a: Zard|Charizard-Mega-Y, L50, M',
      '|-terastallize|p2a: Urshifu|Water',
    ];

    const battle = parse([...lines, heatWave, surgingStrikes]);
    const knowledge = battleKnowledge(battle);
    const [before, after] = battle.turns
      .flatMap(({ actions }, turn) =>
        actions.map(({ name }, action) => ({ name, turn, action })),
      )
      .filter(({ name }) => name === 'Heat Wave')
      .map(({ turn, action }) => moveMomentAt(battle, knowledge, turn, action));

    expect(before?.attacker).toMatchObject({ mega: false });
    expect(before?.defender).toMatchObject({ terastallized: false });
    expect(after?.attacker).toMatchObject({ mega: true });
    expect(after?.attacker.forme).toBeUndefined();
    expect(after?.defender).toMatchObject({ terastallized: true });
  });

  it('keeps the forme it changed into, by its ability', () => {
    const moment = momentOf(
      [
        '|switch|p2b: Minior|Minior-Meteor, L50|100/100',
        '|turn|2',
        '|-formechange|p2b: Minior|Minior||[from] ability: Shields Down',
        '|move|p2b: Minior|Acrobatics|p1a: Zard',
      ],
      'Acrobatics',
    );

    expect(moment?.attacker.pokemon.species).toBe('minior-meteor');
    expect(moment?.attacker.forme).toBe('minior');
  });

  it('crits when the log says so before the next move', () => {
    expect(momentOf([heatWave, '|-crit|p2a: Urshifu'], 'Heat Wave')?.crit).toBe(
      true,
    );
    expect(
      momentOf([heatWave, '|-crit|p2b: Amoonguss'], 'Heat Wave')?.crit,
    ).toBe(false);
    expect(
      momentOf(
        [
          heatWave,
          '|move|p1b: Farigiraf|Psychic|p2a: Urshifu',
          '|-crit|p2a: Urshifu',
        ],
        'Heat Wave',
      )?.crit,
    ).toBe(false);
  });
});

describe('isDoublesFormat', () => {
  it.each([
    [undefined, true],
    ['[Gen 9] VGC 2025 Reg I', true],
    ['[Gen 9] Champions VGC', true],
    ['[Gen 9] Doubles OU', true],
    ['Regulation M-A', true],
    ['[Gen 9] Random Battle', false],
    ['[Gen 9] OU', false],
    ['[Gen 9] Ubers', false],
  ])('%s is doubles: %s', (format, doubles) => {
    expect(isDoublesFormat(format)).toBe(doubles);
  });
});
