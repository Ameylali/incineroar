import BattleParserFactory from '@/src/services/pokemon/battle';
import { CalcNamesFactory } from '@/src/services/pokemon/calc-names';
import { Battle, CommonSet } from '@/src/types/api';
import {
  battleKnowledge,
  KnownPokemon,
  SideKnowledge,
  speciesKey,
} from '@/src/utils/battle-knowledge';

import { knownOptions, myOptions, scenarioAt, speciesName } from './options';

const known = (fields: Partial<KnownPokemon>): KnownPokemon => ({
  species: 'incineroar',
  appeared: true,
  moves: [],
  formes: [],
  ...fields,
});

const share = (...values: string[]) =>
  values.map((value) => ({ value, share: 1 }));

const commonSet = (fields: Partial<CommonSet>): CommonSet => ({
  species: 'Incineroar',
  teams: 10,
  items: [],
  abilities: [],
  teraTypes: [],
  moves: [],
  ...fields,
});

describe('speciesName', () => {
  it('capitalizes each word of a species', () => {
    expect(speciesName('urshifu-rapid-strike')).toBe('Urshifu-Rapid-Strike');
    expect(speciesName('incineroar')).toBe('Incineroar');
    expect(speciesName('flutter mane')).toBe('Flutter Mane');
  });
});

describe('knownOptions', () => {
  const rival: SideKnowledge = {
    pokemon: [
      known({
        species: 'amoonguss',
        appeared: false,
        sheet: {
          species: 'Amoonguss',
          item: 'Rocky Helmet',
          nature: 'Bold',
          level: 50,
        },
      }),
      known({
        species: 'charizard',
        moves: ['Heat Wave'],
        ability: 'Solar Power',
        mega: 'charizard-mega-y',
      }),
    ],
  };
  const common = [
    commonSet({
      species: 'Charizard',
      items: share('Charizardite Y'),
      teraTypes: share('Fire'),
      moves: share('Protect', 'Heat Wave'),
    }),
  ];

  it('lists the Pokémon that came out first, with a note on the others', () => {
    expect(
      knownOptions(rival).map(({ key, name, note }) => ({ key, name, note })),
    ).toEqual([
      { key: speciesKey('charizard'), name: 'Charizard', note: undefined },
      {
        key: speciesKey('amoonguss'),
        name: 'Amoonguss',
        note: 'It never came out',
      },
    ]);
  });

  it('takes the sheet, then what it revealed, then common sets', () => {
    const [charizard, amoonguss] = knownOptions(rival, common);

    expect(charizard).toMatchObject({
      set: {
        species: 'charizard',
        spread: 'auto',
        item: 'Charizardite Y',
        ability: 'Solar Power',
        teraType: 'Fire',
        moves: ['Heat Wave', 'Protect'],
      },
      sources: {
        spread: 'preset',
        item: 'common',
        ability: 'revealed',
        teraType: 'common',
      },
      moveSources: ['revealed', 'common'],
      megaForme: 'charizard-mega-y',
    });
    expect(charizard.set.natureKnown).toBeUndefined();
    expect(amoonguss).toMatchObject({
      set: {
        nature: 'Bold',
        natureKnown: true,
        item: 'Rocky Helmet',
        level: 50,
      },
      sources: { spread: 'preset', nature: 'sheet', item: 'sheet' },
    });
    expect(amoonguss.megaForme).toBeUndefined();
  });
});

describe('myOptions', () => {
  const side: SideKnowledge = {
    pokemon: [
      known({ species: 'urshifu-rapid-strike', moves: ['Surging Strikes'] }),
      known({ species: 'incineroar', appeared: false }),
      known({ species: 'farigiraf', moves: ['Trick Room'] }),
    ],
  };
  const team = [
    {
      species: 'Incineroar',
      item: 'Safety Goggles',
      nature: 'Careful',
      evs: { hp: 252, atk: 0, def: 4, spa: 0, spd: 252, spe: 0 },
      moves: ['Fake Out', ''],
    },
    { species: 'Urshifu-Rapid-Strike', ability: 'Unseen Fist' },
  ];

  it("takes the battle's version of the team, those that came out first", () => {
    const options = myOptions({ version: team, current: [], side });

    expect(options.map(({ key }) => key)).toEqual(
      ['urshifu-rapid-strike', 'incineroar', 'farigiraf'].map(speciesKey),
    );
    expect(options[1]).toMatchObject({
      name: 'Incineroar',
      set: {
        species: 'Incineroar',
        nature: 'Careful',
        natureKnown: true,
        item: 'Safety Goggles',
        evs: team[0].evs,
        moves: ['Fake Out'],
      },
      sources: { spread: 'team', nature: 'team', item: 'team' },
      moveSources: ['team'],
      note: 'It never came out',
    });
    expect(options[0].sources).toEqual({
      spread: 'team',
      nature: 'team',
      ability: 'team',
    });
  });

  it('falls back to the team as it is now, saying so', () => {
    const options = myOptions({ current: team, side });

    expect(options[0].sources?.item).toBeUndefined();
    expect(options.slice(0, 2)).toMatchObject([
      {
        sources: { spread: 'current-team' },
        note: "The team as it is now: this battle's version wasn't found",
      },
      {
        sources: { item: 'current-team' },
        note: "The team as it is now: this battle's version wasn't found",
      },
    ]);
  });

  it('adds what the battle showed of Pokémon not on the team', () => {
    const [, , farigiraf] = myOptions({ version: team, side });

    expect(farigiraf).toMatchObject({
      key: speciesKey('farigiraf'),
      set: { spread: 'auto', moves: ['Trick Room'] },
      sources: { spread: 'preset' },
    });
    expect(myOptions({ side }).map(({ key }) => key)).toEqual(
      ['urshifu-rapid-strike', 'farigiraf', 'incineroar'].map(speciesKey),
    );
  });

  it('skips empty slots, and keeps the Tera type and the Mega it showed', () => {
    const options = myOptions({
      version: [
        {},
        { species: 'Charizard', item: 'Charizardite Y', teraType: 'Fire' },
      ],
      side: {
        pokemon: [known({ species: 'charizard', mega: 'charizard-mega-y' })],
      },
    });

    expect(options).toHaveLength(1);
    expect(options[0]).toMatchObject({
      set: { species: 'Charizard', teraType: 'Fire' },
      sources: { teraType: 'team' },
      megaForme: 'charizard-mega-y',
    });
  });
});

describe('scenarioAt', () => {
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
      '|win|me',
    ]) as Pick<Battle, 'turns' | 'teamSheets' | 'format'>;

  const scenarioOf = (lines: string[], move: string) => {
    const battle = parse(lines);
    const turn = battle.turns.length - 1;
    const action = battle.turns[turn].actions.findIndex(
      ({ type, name }) => type === 'move' && name === move,
    );
    return scenarioAt(battle, battleKnowledge(battle), turn, action);
  };

  it('opens the move with both Pokémon as they were then', () => {
    const scenario = scenarioOf(
      [
        '|-boost|p2a: Urshifu|atk|1',
        '|-status|p1a: Zard|par',
        '|turn|2',
        '|move|p2a: Urshifu|Surging Strikes|p1a: Zard',
        '|-crit|p1a: Zard',
      ],
      'Surging Strikes',
    );

    expect(scenario).toMatchObject({
      attackerSide: 'theirs',
      attacker: speciesKey('urshifu-rapid-strike'),
      defender: speciesKey('charizard'),
      move: 'Surging Strikes',
      attackerState: {
        boosts: { atk: 1 },
        status: '',
        terastallized: false,
        mega: false,
      },
      defenderState: { boosts: {}, status: 'par' },
      field: { doubles: true },
      crit: true,
    });
    expect(scenario?.id).toBe('1-0');
  });

  it('has no defender when the move targeted its own side', () => {
    const scenario = scenarioOf(
      ['|move|p1a: Zard|Protect|p1a: Zard'],
      'Protect',
    );

    expect(scenario).toMatchObject({
      attackerSide: 'mine',
      attacker: speciesKey('charizard'),
      field: { defenderSide: {} },
    });
    expect(scenario?.defender).toBeUndefined();
    expect(scenario?.defenderState).toBeUndefined();
  });

  it('opens the move in the forme its ability changed it into', () => {
    const scenario = scenarioOf(
      [
        '|switch|p2b: Minior|Minior-Meteor, L50|100/100',
        '|turn|2',
        '|-formechange|p2b: Minior|Minior||[from] ability: Shields Down',
        '|move|p2b: Minior|Acrobatics|p1a: Zard',
      ],
      'Acrobatics',
    );

    expect(scenario?.attacker).toBe(speciesKey('minior-meteor'));
    expect(scenario?.attackerState).toMatchObject({ species: 'minior' });
  });

  it('is only for moves', () => {
    const battle = parse(['|-weather|RainDance']);

    expect(scenarioAt(battle, battleKnowledge(battle), 0, 0)).toBeUndefined();
  });
});
