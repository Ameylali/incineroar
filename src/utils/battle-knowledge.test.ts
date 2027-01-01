import BattleParserFactory from '@/src/services/pokemon/battle';
import { CalcNamesFactory } from '@/src/services/pokemon/calc-names';
import { Battle, CommonSet } from '@/src/types/api';

import {
  battleKnowledge,
  commonSetOf,
  knownBuild,
  KnownPokemon,
} from './battle-knowledge';

const parse = (lines: string[], playerTag: 'p1' | 'p2' = 'p1') =>
  BattleParserFactory.getParser(
    'showdown-sim-protocol',
    CalcNamesFactory.forGeneration(9),
  ).parse({ name: 'Game 1', playerTag } as never, [
    '|player|p1|me|1|',
    '|player|p2|rival|2|',
    ...lines,
    // the last turn's actions are kept when the battle ends
    '|win|me',
  ]) as Pick<Battle, 'turns' | 'teamSheets'>;

const known = (
  knowledge: ReturnType<typeof battleKnowledge>,
  side: 'p1' | 'p2',
  species: string,
) => knowledge[side].pokemon.find((pokemon) => pokemon.species === species);

const preview = [
  '|poke|p1|Charizard, L50, M|',
  '|poke|p1|Torkoal, L50, M|',
  '|poke|p1|Farigiraf, L50, F|',
  '|poke|p2|Urshifu-*, L50, M|',
  '|poke|p2|Amoonguss, L50, F|',
  '|poke|p2|Dragonite, L50, M|',
  '|poke|p2|Rillaboom, L50, M|',
  '|poke|p2|Incineroar, L50, M|',
  '|start',
  '|switch|p1a: Zard|Charizard, L50, M|100/100',
  '|switch|p1b: Farigiraf|Farigiraf, L50, F|100/100',
  '|switch|p2a: Urshifu|Urshifu-Rapid-Strike, L50, M|100/100',
  '|switch|p2b: Amoonguss|Amoonguss, L50, F|100/100',
  '|turn|1',
];

describe('battleKnowledge', () => {
  it("lists each side's team sheet, then any other Pokémon that came out", () => {
    const knowledge = battleKnowledge(
      parse([...preview, '|switch|p2b: Zoroark|Zoroark-Hisui, L50, M|50/100']),
    );

    expect(knowledge.p2.sheet).toBe('team-preview');
    expect(
      knowledge.p2.pokemon.map(({ species, appeared }) => [species, appeared]),
    ).toEqual([
      ['urshifu-rapid-strike', true],
      ['amoonguss', true],
      ['dragonite', false],
      ['rillaboom', false],
      ['incineroar', false],
      ['zoroark-hisui', true],
    ]);
    expect(known(knowledge, 'p2', 'dragonite')?.sheet).toEqual({
      species: 'dragonite',
      level: 50,
    });
  });

  it('lists the Pokémon that came out when a battle has no sheets', () => {
    const knowledge = battleKnowledge(
      parse([
        '|start',
        '|switch|p1a: Torkoal|Torkoal, L50, M|100/100',
        '|switch|p2a: Indeedee|Indeedee-F, L50, F|100/100',
        '|turn|1',
        '|move|p2a: Indeedee|Follow Me|p2a: Indeedee',
      ]),
    );

    expect(knowledge.p1).toEqual({
      pokemon: [{ species: 'torkoal', appeared: true, moves: [], formes: [] }],
      sheet: undefined,
    });
    expect(knowledge.p2.pokemon).toEqual([
      {
        species: 'indeedee-female',
        appeared: true,
        moves: ['Follow Me'],
        formes: [],
      },
    ]);
  });

  it('keeps p1 as the user when the user played as p2', () => {
    const knowledge = battleKnowledge(
      parse(
        [
          '|poke|p1|Amoonguss, L50, F|',
          '|poke|p2|Torkoal, L50, M|',
          '|start',
          '|switch|p2a: Torkoal|Torkoal, L50, M|100/100',
          '|switch|p1a: Amoonguss|Amoonguss, L50, F|100/100',
          '|turn|1',
          '|move|p2a: Torkoal|Eruption|p1a: Amoonguss',
        ],
        'p2',
      ),
    );

    expect(knowledge.p1.pokemon.map(({ species }) => species)).toEqual([
      'torkoal',
    ]);
    expect(known(knowledge, 'p1', 'torkoal')?.moves).toEqual(['Eruption']);
    expect(known(knowledge, 'p2', 'amoonguss')?.appeared).toBe(true);
  });

  it('keeps the moves each Pokémon used, once each, without Struggle', () => {
    const knowledge = battleKnowledge(
      parse([
        ...preview,
        '|move|p2a: Urshifu|Surging Strikes|p1a: Zard',
        '|move|p2b: Amoonguss|Spore|p1b: Farigiraf',
        '|turn|2',
        '|move|p2a: Urshifu|Aqua Jet|p1a: Zard',
        '|move|p2a: Urshifu|Surging Strikes|p1b: Farigiraf',
        '|move|p2b: Amoonguss|Struggle|p1a: Zard',
      ]),
    );

    expect(known(knowledge, 'p2', 'urshifu-rapid-strike')?.moves).toEqual([
      'Surging Strikes',
      'Aqua Jet',
    ]);
    expect(known(knowledge, 'p2', 'amoonguss')?.moves).toEqual(['Spore']);
  });

  it('keeps Tera types and Megas, with the Mega as its base Pokémon', () => {
    const knowledge = battleKnowledge(
      parse([
        ...preview,
        '|-mega|p1a: Zard|Charizard|Charizardite Y',
        '|detailschange|p1a: Zard|Charizard-Mega-Y, L50, M',
        '|-terastallize|p2a: Urshifu|Water',
        '|move|p1a: Zard|Heat Wave|p2a: Urshifu|[spread] p2a,p2b',
        '|turn|2',
        '|-terastallize|p2a: Urshifu|Fire',
      ]),
    );

    expect(knowledge.p1.pokemon.map(({ species }) => species)).toEqual([
      'charizard',
      'torkoal',
      'farigiraf',
    ]);
    expect(known(knowledge, 'p1', 'charizard')).toMatchObject({
      mega: 'charizard-mega-y',
      moves: ['Heat Wave'],
      formes: [],
    });
    expect(known(knowledge, 'p2', 'urshifu-rapid-strike')?.teraType).toBe(
      'Water',
    );
  });

  it('keeps other formes as the Pokémon that changed into them', () => {
    const knowledge = battleKnowledge(
      parse([
        '|start',
        '|switch|p1a: Minior|Minior, L50|100/100',
        '|switch|p2a: Palafin|Palafin, L50, M|100/100',
        '|turn|1',
        '|-formechange|p1a: Minior|Minior-Meteor|[from] ability: Shields Down',
        '|detailschange|p2a: Palafin|Palafin-Hero, L50, M',
      ]),
    );

    expect(knowledge.p1.pokemon).toEqual([
      {
        species: 'minior',
        appeared: true,
        moves: [],
        ability: 'Shields Down',
        formes: ['minior-meteor'],
      },
    ]);
    expect(knowledge.p2.pokemon).toEqual([
      {
        species: 'palafin',
        appeared: true,
        moves: [],
        formes: ['palafin-hero'],
      },
    ]);
  });

  it('keeps the item each Pokémon came in with, whoever showed it', () => {
    const knowledge = battleKnowledge(
      parse([
        ...preview,
        '|-item|p2b: Amoonguss|Rocky Helmet|[from] ability: Frisk|[of] p1b: Farigiraf|[identify]',
        '|-item|p1a: Zard|Air Balloon',
        '|-enditem|p2a: Urshifu|Focus Sash',
        '|-enditem|p1b: Farigiraf|Sitrus Berry|[eat]',
        '|turn|2',
        '|switch|p2a: Incin|Incineroar, L50, M|100/100',
        '|switch|p2b: Rilla|Rillaboom, L50, M|100/100',
        '|-enditem|p2a: Incin|Safety Goggles|[from] move: Knock Off|[of] p1a: Zard',
        '|-heal|p2b: Rilla|100/100|[from] item: Leftovers',
        '|-damage|p1a: Zard|50/100|[from] item: Rocky Helmet|[of] p2b: Rilla',
      ]),
    );

    const items = (side: 'p1' | 'p2') =>
      knowledge[side].pokemon.map(({ species, item }) => [species, item]);
    expect(items('p1')).toEqual([
      ['charizard', 'Air Balloon'],
      ['torkoal', undefined],
      ['farigiraf', 'Sitrus Berry'],
    ]);
    expect(items('p2')).toEqual([
      ['urshifu-rapid-strike', 'Focus Sash'],
      ['amoonguss', 'Rocky Helmet'],
      ['dragonite', undefined],
      ['rillaboom', 'Leftovers'],
      ['incineroar', 'Safety Goggles'],
    ]);
  });

  it('skips the items a Pokémon took or was given', () => {
    const knowledge = battleKnowledge(
      parse([
        ...preview,
        '|-item|p2a: Urshifu|Life Orb|[from] ability: Pickpocket|[of] p1a: Zard',
        '|-enditem|p2a: Urshifu|Life Orb',
        '|-item|p1b: Farigiraf|Choice Scarf|[from] move: Trick',
        '|-item|p1b: Farigiraf|Choice Scarf',
      ]),
    );

    expect(known(knowledge, 'p1', 'charizard')?.item).toBe('Life Orb');
    expect(known(knowledge, 'p2', 'urshifu-rapid-strike')?.item).toBe(
      undefined,
    );
    expect(known(knowledge, 'p1', 'farigiraf')?.item).toBe(undefined);
  });

  it('keeps the ability each Pokémon showed first, from its own effects', () => {
    const knowledge = battleKnowledge(
      parse([
        ...preview,
        // someone else's ability, or one it no longer has
        '|-endability|p1b: Farigiraf|[from] ability: Neutralizing Gas',
        '|cant|p1a: Zard|ability: Armor Tail|Fake Out|[of] p2b: Amoonguss',
        '|-ability|p2a: Urshifu|Unseen Fist',
        '|-item|p2b: Amoonguss|Rocky Helmet|[from] ability: Frisk|[of] p1b: Farigiraf|[identify]',
        '|-heal|p2b: Amoonguss|100/100|[from] ability: Regenerator|[of] p1a: Zard',
        '|-activate|p1a: Zard|ability: Solar Power',
        '|turn|2',
        '|switch|p1a: Torkoal|Torkoal, L50, M|100/100',
        '|-weather|SunnyDay|[from] ability: Drought|[of] p1a: Torkoal',
        '|switch|p2b: Incin|Incineroar, L50, M|100/100',
        '|switch|p2a: Rilla|Rillaboom, L50, M|100/100',
        '|-ability|p2a: Rilla|Intimidate|[from] ability: Trace|[of] p2b: Incin',
        '|-ability|p2b: Incin|Intimidate|boost',
        '|-boost|p2a: Rilla|atk|1|[from] ability: Defiant',
      ]),
    );

    const abilities = (side: 'p1' | 'p2') =>
      knowledge[side].pokemon.map(({ species, ability }) => [species, ability]);
    expect(abilities('p1')).toEqual([
      ['charizard', 'Solar Power'],
      ['torkoal', 'Drought'],
      ['farigiraf', 'Frisk'],
    ]);
    expect(abilities('p2')).toEqual([
      ['urshifu-rapid-strike', 'Unseen Fist'],
      ['amoonguss', 'Regenerator'],
      ['dragonite', undefined],
      ['rillaboom', 'Defiant'],
      ['incineroar', 'Intimidate'],
    ]);
  });

  it('keeps open team sheets', () => {
    const knowledge = battleKnowledge(
      parse([
        '|showteam|p2|Rotom-Wash||SitrusBerry|Levitate|WillOWisp,Thunderbolt,HydroPump,VoltSwitch|Bold|||||50|]Aegislash||SpellTag|StanceChange|WideGuard,KingsShield,ShadowSneak,IronHead|Brave||F|||50|',
        '|start',
        '|switch|p2a: Rotom|Rotom-Wash, L50|100/100',
      ]),
    );

    expect(knowledge.p2.sheet).toBe('open-team-sheet');
    expect(known(knowledge, 'p2', 'rotom-wash')).toMatchObject({
      appeared: true,
      sheet: {
        item: 'Sitrus Berry',
        moves: ['Will-O-Wisp', 'Thunderbolt', 'Hydro Pump', 'Volt Switch'],
      },
    });
    expect(known(knowledge, 'p2', 'aegislash')?.appeared).toBe(false);
  });
});

const commonSet = (fields: Partial<CommonSet> = {}): CommonSet => ({
  species: 'incineroar',
  teams: 10,
  items: [{ value: 'Sitrus Berry', share: 0.5 }],
  abilities: [{ value: 'Intimidate', share: 1 }],
  teraTypes: [{ value: 'Ghost', share: 0.6 }],
  moves: ['Fake Out', 'Knock Off', 'Parting Shot', 'Flare Blitz', 'U-turn'].map(
    (value) => ({ value, share: 0.5 }),
  ),
  ...fields,
});

const pokemon = (fields: Partial<KnownPokemon> = {}): KnownPokemon => ({
  species: 'incineroar',
  appeared: true,
  moves: [],
  formes: [],
  ...fields,
});

describe('knownBuild', () => {
  it('takes the team sheet first, then the battle, then the common set', () => {
    expect(
      knownBuild(
        pokemon({
          sheet: {
            species: 'incineroar',
            level: 50,
            nature: 'Careful',
            ability: 'Blaze',
            moves: ['Fake Out', 'Knock Off'],
          },
          item: 'Safety Goggles',
          ability: 'Intimidate',
          moves: ['knockoff', 'Will-O-Wisp'],
        }),
        commonSet(),
      ),
    ).toEqual({
      species: 'incineroar',
      level: 50,
      nature: { value: 'Careful', source: 'sheet' },
      item: { value: 'Safety Goggles', source: 'revealed' },
      ability: { value: 'Blaze', source: 'sheet' },
      teraType: { value: 'Ghost', source: 'common' },
      moves: [
        { value: 'Fake Out', source: 'sheet' },
        { value: 'Knock Off', source: 'sheet' },
        { value: 'Will-O-Wisp', source: 'revealed' },
        { value: 'Parting Shot', source: 'common' },
      ],
    });
  });

  it('keeps its Mega, and has only the species when nothing is known', () => {
    expect(knownBuild(pokemon({ mega: 'incineroar-mega' }))).toEqual({
      species: 'incineroar',
      moves: [],
      mega: 'incineroar-mega',
    });
  });
});

describe('commonSetOf', () => {
  it('finds the common set of a species however either spells it', () => {
    const sets = [
      commonSet(),
      commonSet({ species: 'Indeedee-F' }),
      commonSet({ species: 'urshifu-rapid-strike' }),
    ];

    expect(commonSetOf('indeedee-female', sets)).toBe(sets[1]);
    expect(commonSetOf('Urshifu-Rapid-Strike', sets)).toBe(sets[2]);
    expect(commonSetOf('amoonguss', sets)).toBeUndefined();
    expect(commonSetOf('amoonguss')).toBeUndefined();
  });
});
