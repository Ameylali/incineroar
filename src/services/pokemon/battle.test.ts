import BattleParserFactory, {
  BattleMetadata,
  ShowdownSimProtocolParser,
} from './battle';
import { CalcNamesFactory } from './calc-names';

const defaultLines = (lines: string[]) => {
  return [
    '|start',
    '|',
    '|player|p1|usernamePlayerA|169|1051',
    '|player|p2|usernamePlayerB|pokekid|1040',
    '|turn|1',
    ...lines,
    '|win|usernamePlayerA',
  ];
};

describe('BattleParser', () => {
  beforeEach(() => {});

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('ShowdownSimProtocolParser', () => {
    const parser = new ShowdownSimProtocolParser();
    const metadata: BattleMetadata = {
      name: '',
      notes: '',
      playerTag: 'p1',
    };

    beforeAll(() => {});

    it('should resolve winner', () => {
      const linesWin = defaultLines([]);
      const battleA = parser.parse(metadata, linesWin);
      expect(battleA.result).toEqual('win');

      const linesLoose = [
        '|start',
        '|',
        '|player|p1|usernamePlayerA|169|1051',
        '|player|p2|usernamePlayerB|pokekid|1040',
        '|win|usernamePlayerB',
      ];
      const battleB = parser.parse(metadata, linesLoose);
      expect(battleB.result).toEqual('loose');
    });

    it('should handle inverting sides', () => {
      const lines = [
        '|start',
        '|',
        '|player|p1|usernamePlayerA|169|1051',
        '|player|p2|usernamePlayerB|pokekid|1040',
        '|win|usernamePlayerB',
      ];
      const battleB = parser.parse({ ...metadata, playerTag: 'p2' }, lines);
      expect(battleB.result).toEqual('win');
    });

    it('should resolve tie', () => {
      const lines = [
        '|start',
        '|',
        '|player|p1|usernamePlayerA|169|1051',
        '|player|p2|usernamePlayerB|pokekid|1040',
        '|tie',
      ];
      const battle = parser.parse(metadata, lines);
      expect(battle.result).toEqual('tie');
    });

    it('should log move with targets', () => {
      const lines = defaultLines(['|move|p2a: PokemonB|move A|p1a: PokemonA']);
      const battle = parser.parse(metadata, lines);
      const moveAction = battle.turns[0].actions[0];
      expect(moveAction.type).toEqual('move');
      expect(moveAction.player).toEqual('p2');
      expect(moveAction.name).toEqual('move A');
      expect(moveAction.user).toEqual('PokemonB');
      expect(moveAction.targets).toMatchObject(['p1:PokemonA']);
    });

    it('should inferr move target from damage command', () => {
      const lines = defaultLines([
        '|move|p1a: PokemonA|earthquake|',
        '|-damage|p2a: PokemonB|86\/249 ps',
      ]);
      const battle = parser.parse(metadata, lines);
      const moveAction = battle.turns[0].actions[0];
      expect(moveAction.type).toEqual('move');
      expect(moveAction.player).toEqual('p1');
      expect(moveAction.name).toEqual('earthquake');
      expect(moveAction.user).toEqual('PokemonA');
      expect(moveAction.targets).toMatchObject(['p2:PokemonB']);
    });

    it('should log pokemon detailschange', () => {
      const lines = defaultLines([
        '|detailschange|p1a: PokemonA|NewForme-PokemonA, L50, M, shiny',
        '|move|p1a: PokemonA|earthquake|',
      ]);
      const battle = parser.parse(metadata, lines);
      const megaevolutionAction = battle.turns[0].actions[0];
      expect(megaevolutionAction.type).toEqual('effect');
      expect(megaevolutionAction.player).toEqual('p1');
      expect(megaevolutionAction.name).toEqual('changed its forme to');
      expect(megaevolutionAction.user).toEqual('PokemonA');
      expect(megaevolutionAction.targets).toMatchObject(['newforme-pokemona']);
    });

    it('should log pokemon forme change from ability', () => {
      const lines = defaultLines([
        '|-formechange|p1a: Minior|Minior-Meteor||[from] ability: Shields Down',
      ]);
      const battle = parser.parse(metadata, lines);
      const abilityAction = battle.turns[0].actions[0];
      expect(abilityAction.player).toEqual('p1');
      expect(abilityAction.type).toEqual('ability');
      expect(abilityAction.name).toEqual('Shields Down');
      expect(abilityAction.user).toEqual('Minior');
      expect(abilityAction.targets).toMatchObject(['minior-meteor']);
    });

    it('should log fainted pokemon', () => {
      const lines = defaultLines([
        '|move|p1a: Bulbasaur|Mafic Leaf|p2a: Pikachu',
        '|faint|p2a: Pikachu',
      ]);
      const battle = parser.parse(metadata, lines);
      const abilityAction = battle.turns[0].actions[1];
      expect(abilityAction.type).toEqual('effect');
      expect(abilityAction.name).toEqual('fainted by');
      expect(abilityAction.user).toEqual('p2:Pikachu');
      expect(abilityAction.targets).toMatchObject(['p1:Bulbasaur']);
    });

    it('should log inflicted status', () => {
      const lines = defaultLines(['|-status|p1a: Tauros|psn']);
      const battle = parser.parse(metadata, lines);
      const action = battle.turns[0].actions[0];
      expect(action.type).toEqual('effect');
      expect(action.name).toEqual('psn affected');
      expect(action.user).toEqual('');
      expect(action.targets).toMatchObject(['p1:Tauros']);
    });

    it('should log inflicted status from ability', () => {
      const lines = defaultLines([
        '|-status|p1a: Tauros|burn|[from] ability: Flame body|[of] p2b: Volcarona',
      ]);
      const battle = parser.parse(metadata, lines);
      const action = battle.turns[0].actions[0];
      expect(action.type).toEqual('ability');
      expect(action.name).toEqual('Flame body caused burn affected');
      expect(action.user).toEqual('p2:Volcarona');
      expect(action.targets).toMatchObject(['p1:Tauros']);
    });

    it('should log boost change', () => {
      const lines = defaultLines([' |-boost|p1a: Quaquaval|spd|1']);
      const battle = parser.parse(metadata, lines);
      const action = battle.turns[0].actions[0];
      expect(action.type).toEqual('effect');
      expect(action.name).toEqual('spd increased by 1');
      expect(action.user).toEqual('p1:Quaquaval');
      expect(action.targets).toMatchObject([]);
    });

    it('should log boost change from ability', () => {
      const lines = defaultLines([
        ' |-unboost|p1a: Quaquaval|atk|1|[from] ability: Intimidate|[of] p2b: Incineroar',
      ]);
      const battle = parser.parse(metadata, lines);
      const action = battle.turns[0].actions[0];
      expect(action.type).toEqual('ability');
      expect(action.name).toEqual('Intimidate caused atk decreased by 1 to');
      expect(action.user).toEqual('p2:Incineroar');
      expect(action.targets).toMatchObject(['p1:Quaquaval']);
    });

    it('should log weather change from ability', () => {
      const lines = defaultLines([
        '|-weather|RainDance|[from] ability: Drizzle|[of] p1a: Pelipper',
      ]);
      const battle = parser.parse(metadata, lines);
      const action = battle.turns[0].actions[0];
      expect(action.type).toEqual('ability');
      expect(action.name).toEqual('Drizzle set weather RainDance');
      expect(action.user).toEqual('p1:Pelipper');
      expect(action.targets).toMatchObject([]);
    });

    it('should log field change from ability', () => {
      const lines = defaultLines([
        '|-fieldstart|move: Grassy Terrain|[from] ability: Grassy Surge|[of] p2b: Rillaboom',
      ]);
      const battle = parser.parse(metadata, lines);
      const action = battle.turns[0].actions[0];
      expect(action.type).toEqual('ability');
      expect(action.name).toEqual(
        'Grassy Surge caused move: Grassy Terrain started',
      );
      expect(action.user).toEqual('p2:Rillaboom');
      expect(action.targets).toMatchObject([]);
    });

    it('should log critical move with user', () => {
      const lines = defaultLines([
        '|move|p2a: PokemonB|move A|p1a: PokemonA',
        '|-crit|p1a: PokemonA',
      ]);
      const battle = parser.parse(metadata, lines);
      const moveAction = battle.turns[0].actions[0];
      expect(moveAction.type).toEqual('move');
      expect(moveAction.player).toEqual('p2');
      expect(moveAction.name).toEqual('move A');
      expect(moveAction.user).toEqual('PokemonB');
      expect(moveAction.targets).toMatchObject(['p1:PokemonA']);

      const critAction = battle.turns[0].actions[1];
      expect(critAction.type).toEqual('effect');
      expect(critAction.name).toEqual('critical hit');
      expect(critAction.user).toEqual('PokemonB');
      expect(critAction.targets).toMatchObject(['p1:PokemonA']);
    });

    it('should log heal from item', () => {
      const lines = defaultLines([
        '|-heal|p1a: Muk|8\/100|[from] item: Leftovers',
      ]);
      const battle = parser.parse(metadata, lines);
      const action = battle.turns[0].actions[0];
      expect(action.type).toEqual('effect');
      expect(action.name).toEqual('item: Leftovers caused heal');
      expect(action.user).toEqual('');
      expect(action.targets).toMatchObject(['p1:Muk']);
    });

    it('should log heal from ability', () => {
      const lines = defaultLines([
        '|-heal|p1a: Muk|8\/100|[from] ability: Water absorb|[of] p1b: Vaporeon',
      ]);
      const battle = parser.parse(metadata, lines);
      const action = battle.turns[0].actions[0];
      expect(action.type).toEqual('ability');
      expect(action.name).toEqual('Water absorb caused heal');
      // NOTE: For some reason of parameter is being ignored
      expect(action.user).toEqual('');
      expect(action.targets).toMatchObject(['p1:Muk']);
    });

    it('should log the healed Pokémon when the heal has no source', () => {
      const lines = defaultLines([
        '|move|p2a: Amoonguss|Pollen Puff|p2b: Incineroar',
        '|-heal|p2b: Incineroar|100\/100',
      ]);
      const battle = parser.parse(metadata, lines);
      expect(battle.turns[0].actions[1]).toMatchObject({
        type: 'effect',
        name: 'heal',
        user: '',
        targets: ['p2:Incineroar'],
      });
    });

    it('should log teratype', () => {
      const lines = defaultLines(['|-terastallize|p1a: Dragonite|Steel|']);
      const battle = parser.parse(metadata, lines);
      const action = battle.turns[0].actions[0];
      expect(action.type).toEqual('effect');
      expect(action.name).toEqual('terastallize to Steel');
      expect(action.user).toEqual('p1:Dragonite');
      expect(action.targets).toMatchObject([]);
    });

    it('should log pokemon switch', () => {
      const lines = defaultLines([
        '|switch|p1a: Ursaluna|Ursaluna-Bloodmoon, L50, M, 100\/100|',
        '|switch|p1a: Dragonite|Dragonite, L50, M, 100\/100|',
      ]);
      const battle = parser.parse(metadata, lines);
      const switchAction1 = battle.turns[0].actions[0];
      expect(switchAction1.player).toEqual('p1');
      expect(switchAction1.type).toEqual('switch');
      expect(switchAction1.name).toEqual('to');
      expect(switchAction1.user).toEqual('');
      expect(switchAction1.targets).toMatchObject(['ursaluna-bloodmoon']);

      const switchAction2 = battle.turns[0].actions[1];
      expect(switchAction2.player).toEqual('p1');
      expect(switchAction2.type).toEqual('switch');
      expect(switchAction2.name).toEqual('to');
      expect(switchAction2.user).toEqual('ursaluna-bloodmoon');
      expect(switchAction2.targets).toMatchObject(['dragonite']);
    });

    it('should log side conditions on the inverted side', () => {
      const lines = defaultLines([
        '|-sidestart|p2: usernamePlayerB|move: Tailwind',
        '|-sideend|p1: usernamePlayerA|move: Reflect',
      ]);
      const battle = parser.parse({ ...metadata, playerTag: 'p2' }, lines);
      expect(battle.turns[0].actions).toMatchObject([
        { name: 'move: Tailwind started for p1: usernamePlayerB' },
        { name: 'move: Reflect ended for p2: usernamePlayerA' },
      ]);
    });

    it('should normalize gendered species suffix and casing', () => {
      const lines = defaultLines([
        '|switch|p1a: Indeedee|Indeedee-F, L50, F, 100\/100|',
        '|switch|p2a: Pikachu|Pikachu-M, L50, M, 100\/100|',
      ]);
      const battle = parser.parse(metadata, lines);
      const switchAction1 = battle.turns[0].actions[0];
      expect(switchAction1.targets).toMatchObject(['indeedee-female']);

      const switchAction2 = battle.turns[0].actions[1];
      expect(switchAction2.targets).toMatchObject(['pikachu-male']);
    });

    it('should log pokemon switch when sides are inverted', () => {
      const lines = defaultLines([
        '|switch|p1a: Ursaluna|Ursaluna-Bloodmoon, L50, M, 100\/100|',
        '|switch|p1a: Dragonite|Dragonite, L50, M, 100\/100|',
      ]);
      const battle = parser.parse({ ...metadata, playerTag: 'p2' }, lines);
      const switchAction1 = battle.turns[0].actions[0];
      expect(switchAction1.player).toEqual('p2');
      expect(switchAction1.type).toEqual('switch');
      expect(switchAction1.name).toEqual('to');
      expect(switchAction1.user).toEqual('');
      expect(switchAction1.targets).toMatchObject(['ursaluna-bloodmoon']);

      const switchAction2 = battle.turns[0].actions[1];
      expect(switchAction2.player).toEqual('p2');
      expect(switchAction2.type).toEqual('switch');
      expect(switchAction2.name).toEqual('to');
      expect(switchAction2.user).toEqual('ursaluna-bloodmoon');
      expect(switchAction2.targets).toMatchObject(['dragonite']);
    });

    it('should log ability change', () => {
      const lines = defaultLines([
        '|-ability|p1a: Primarina|Torrent|[from] ability: Neutralizing Gas',
      ]);
      const battle = parser.parse(metadata, lines);
      const action = battle.turns[0].actions[0];
      expect(action.type).toEqual('effect');
      expect(action.name).toEqual(
        'ability changed to Torrent due to Neutralizing Gas',
      );
      expect(action.user).toEqual('p1:Primarina');
      expect(action.targets).toMatchObject([]);
    });

    it('should log megaevolution from |-mega| command', () => {
      const lines = defaultLines([
        '|-mega|p1a: Lucario|Mega-Lucario, L50, M, shiny',
      ]);
      const battle = parser.parse(metadata, lines);
      const megaevolutionAction = battle.turns[0].actions[0];
      expect(megaevolutionAction.type).toEqual('effect');
      expect(megaevolutionAction.player).toEqual('p1');
      expect(megaevolutionAction.name).toEqual('megaevolved');
      expect(megaevolutionAction.user).toEqual('Lucario');
      expect(megaevolutionAction.targets).toMatchObject(['mega-lucario']);
    });

    it('should log primal', () => {
      const lines = defaultLines(['|-primal|p1a: Groundon']);
      const battle = parser.parse(metadata, lines);
      const megaevolutionAction = battle.turns[0].actions[0];
      expect(megaevolutionAction.type).toEqual('effect');
      expect(megaevolutionAction.name).toEqual('reverted to its primal forme');
      expect(megaevolutionAction.user).toEqual('p1:Groundon');
      expect(megaevolutionAction.targets).toMatchObject([]);
    });

    it('should split actions by turn', () => {
      const lines = defaultLines([
        '|move|p1a: Incineroar|Fake Out|p2a: Amoonguss',
        '|turn|2',
        '|move|p2a: Amoonguss|Spore|p1a: Incineroar',
      ]);
      const battle = parser.parse(metadata, lines);
      expect(battle.turns).toMatchObject([
        { index: 0, actions: [{ name: 'Fake Out', user: 'Incineroar' }] },
        { index: 1, actions: [{ name: 'Spore', user: 'Amoonguss' }] },
      ]);
    });

    it('should accept a raw log string', () => {
      const log = defaultLines([
        '|move|p1a: Incineroar|Fake Out|p2a: Amoonguss',
      ]).join('\r\n');
      const battle = parser.parse(metadata, log);
      expect(battle.result).toEqual('win');
      expect(battle.turns[0].actions[0].name).toEqual('Fake Out');
    });

    it.each([
      {
        command: 'damage from an ability',
        lines: [
          '|-damage|p1a: Muk|50/100|[from] ability: Rough Skin|[of] p2a: Garchomp',
        ],
        actions: [
          {
            type: 'ability',
            name: 'Rough Skin inflicted damage to',
            user: 'p2:Garchomp',
            targets: ['p1:Muk'],
          },
        ],
      },
      {
        command: 'drag',
        lines: [
          '|switch|p1a: Ursaluna|Ursaluna, L50, M|',
          '|drag|p1a: Dragonite|Dragonite, L50, M, 100/100|',
        ],
        actions: [
          { type: 'switch', player: 'p1', user: '', targets: ['ursaluna'] },
          {
            type: 'switch',
            player: 'p1',
            user: 'ursaluna',
            targets: ['dragonite'],
          },
        ],
      },
      {
        command: 'replace',
        lines: [
          '|switch|p2a: Zoroark|Incineroar, L50, M|',
          '|replace|p2a: Zoroark|Zoroark-Hisui, L50, M',
        ],
        actions: [
          { type: 'switch', targets: ['incineroar'] },
          {
            type: 'effect',
            name: 'illusion ended',
            user: 'p2:incineroar',
            targets: ['zoroark-hisui'],
          },
        ],
      },
      {
        command: 'cant',
        lines: [
          '|cant|p1a: Snorlax|slp',
          '|cant|p2a: Bruxish|ability: Dazzling|Fake Out',
        ],
        actions: [
          {
            type: 'effect',
            name: 'cant not perform previous action due to slp',
            user: 'p1:Snorlax',
          },
          {
            type: 'ability',
            name: 'cant not Fake Out due to Dazzling',
            user: 'p2:Bruxish',
          },
        ],
      },
      {
        command: 'faint without a previous move',
        lines: ['|faint|p2a: Pikachu'],
        actions: [{ name: 'fainted by', user: 'p2:Pikachu', targets: [] }],
      },
      {
        command: '-fail',
        lines: [
          '|move|p1a: Incineroar|Fake Out|p2a: Amoonguss',
          '|-fail|p2a: Amoonguss|Fake Out',
        ],
        actions: [
          { type: 'move' },
          {
            type: 'effect',
            name: 'failed to Fake Out against',
            user: 'Incineroar',
            player: 'p1',
            targets: ['p2:Amoonguss'],
          },
        ],
      },
      {
        command: '-block',
        lines: [
          '|-block|p2a: Bruxish|ability: Dazzling|Fake Out|p1a: Incineroar',
        ],
        actions: [
          {
            type: 'ability',
            name: 'Dazzling blocked Fake Out from',
            user: 'p2:Bruxish',
            targets: ['p1:Incineroar'],
          },
        ],
      },
      {
        command: '-miss',
        lines: [
          '|move|p1a: Garchomp|Rock Slide|p2a: Charizard',
          '|-miss|p1a: Garchomp|p2a: Charizard',
        ],
        actions: [
          { type: 'move' },
          {
            type: 'effect',
            name: 'missed Rock Slide against',
            user: 'p1:Garchomp',
            targets: ['p2:Charizard'],
          },
        ],
      },
      {
        command: '-curestatus',
        lines: [
          '|-curestatus|p1a: Tauros|psn|[msg]',
          '|-curestatus|p1a: Tauros|slp|[from] ability: Natural Cure',
        ],
        actions: [
          { type: 'effect', name: 'cured from psn', user: 'p1:Tauros' },
          {
            type: 'ability',
            name: 'Natural Cure cured slp',
            targets: ['p1:Tauros'],
          },
        ],
      },
      {
        command: '-unboost and -setboost',
        lines: [
          '|-unboost|p2a: Amoonguss|atk|1|[from] ability: Intimidate|[of] p1a: Incineroar',
          '|-unboost|p2a: Amoonguss|spe|1',
          '|-setboost|p1a: Azumarill|atk|6|[from] move: Belly Drum',
        ],
        actions: [
          {
            type: 'ability',
            name: 'Intimidate caused atk decreased by 1 to',
            user: 'p1:Incineroar',
            targets: ['p2:Amoonguss'],
          },
          { name: 'spe decreased by 1', user: 'p2:Amoonguss', targets: [] },
          {
            type: 'effect',
            name: 'move: Belly Drum caused atk changed to 6 to',
            targets: ['p1:Azumarill'],
          },
        ],
      },
      {
        command: 'weather upkeep and end',
        lines: ['|-weather|RainDance|[upkeep]', '|-weather|none'],
        actions: [{ type: 'effect', name: 'weather ended' }],
      },
      {
        command: 'side and field conditions',
        lines: [
          '|-sidestart|p1: usernamePlayerA|move: Tailwind',
          '|-sideend|p1: usernamePlayerA|move: Tailwind',
          '|-fieldend|move: Trick Room',
        ],
        actions: [
          { name: 'move: Tailwind started for p1: usernamePlayerA' },
          { name: 'move: Tailwind ended for p1: usernamePlayerA' },
          { name: 'move: Trick Room ended' },
        ],
      },
      {
        command: 'volatile effects',
        lines: [
          '|-start|p1a: Azumarill|Substitute',
          '|-end|p1a: Azumarill|Substitute',
          '|-start|p1a: Heatran|ability: Flash Fire',
        ],
        actions: [
          {
            type: 'effect',
            name: 'Substitute started on',
            targets: ['p1:Azumarill'],
          },
          { name: 'Substitute ended on', targets: ['p1:Azumarill'] },
          {
            type: 'ability',
            name: 'Flash Fire started on',
            targets: ['p1:Heatran'],
          },
        ],
      },
      {
        command: 'abilities, activations, Z moves and multi-hits',
        lines: [
          '|-ability|p2a: Pressure User|Pressure',
          '|-activate|p1a: Incineroar|move: Protect',
          '|-activate|p2a: Froslass|ability: Cursed Body',
          '|-zpower|p1a: Incineroar',
          '|-hitcount|p1a: Cinccino|5',
        ],
        actions: [
          { type: 'ability', name: 'Pressure', user: 'p2:Pressure User' },
          { type: 'effect', name: 'activated Protect', user: 'p1:Incineroar' },
          {
            type: 'ability',
            name: 'activated Cursed Body',
            user: 'p2:Froslass',
          },
          { type: 'effect', name: 'used Z move', user: 'p1:Incineroar' },
          { type: 'effect', name: 'hit 5 times', user: 'p1:Cinccino' },
        ],
      },
      {
        command: 'heal cure team',
        lines: ['|-cureteam|p1a: Blissey|[from] move: HealBell'],
        actions: [
          {
            type: 'effect',
            name: 'cured the team due to move: HealBell',
            user: 'p1:Blissey',
            targets: [],
          },
        ],
      },
      {
        command: 'item',
        lines: [
          '|-item|p1a: Rillaboom|Air Balloon',
          '|-item|p2a: Amoonguss|Rocky Helmet|[from] ability: Frisk|[of] p1a: Farigiraf|[identify]',
          '|-item|p1a: Gholdengo|Choice Scarf|[from] move: Trick',
          '|-item|p2a: Weavile|Life Orb|[from] ability: Pickpocket|[of] p1a: Urshifu',
        ],
        actions: [
          {
            type: 'effect',
            name: 'revealed item Air Balloon',
            user: 'p1:Rillaboom',
            targets: [],
          },
          {
            type: 'ability',
            name: 'Frisk revealed item Rocky Helmet of',
            user: 'p1:Farigiraf',
            targets: ['p2:Amoonguss'],
          },
          {
            type: 'effect',
            name: 'got item Choice Scarf due to move: Trick',
            user: 'p1:Gholdengo',
            targets: [],
          },
          {
            type: 'ability',
            name: 'Pickpocket got item Life Orb from',
            user: 'p2:Weavile',
            targets: ['p1:Urshifu'],
          },
        ],
      },
      {
        command: 'enditem',
        lines: [
          '|-enditem|p1a: Amoonguss|Sitrus Berry|[eat]',
          '|-enditem|p2a: Incineroar|Safety Goggles|[from] move: Knock Off|[of] p1a: Rillaboom',
          '|-enditem|p2a: Dragonite|Sitrus Berry|[from] stealeat|[move] Bug Bite|[of] p1a: Volcarona',
          '|-enditem|p1a: Kingambit|Focus Sash',
          '|-enditem|p2a: Garchomp|Yache Berry|[weaken]',
          '|-enditem|p2a: Rillaboom|Leftovers|[silent]|[from] move: Thief|[of] p1a: Sneasler',
        ],
        actions: [
          {
            type: 'effect',
            name: 'ate item Sitrus Berry',
            user: 'p1:Amoonguss',
            targets: [],
          },
          {
            type: 'effect',
            name: 'move: Knock Off removed item Safety Goggles from',
            user: 'p1:Rillaboom',
            targets: ['p2:Incineroar'],
          },
          {
            name: 'Bug Bite removed item Sitrus Berry from',
            user: 'p1:Volcarona',
            targets: ['p2:Dragonite'],
          },
          { name: 'lost item Focus Sash', user: 'p1:Kingambit', targets: [] },
          { name: 'ate item Yache Berry', user: 'p2:Garchomp', targets: [] },
        ],
      },
      {
        command: 'z-move',
        lines: [
          '|-zpower|p1a: Pikachu',
          '|move|p1a: Pikachu|Catastropika|p2a: Snorlax',
          '|-zbroken|p2a: Snorlax',
        ],
        actions: [
          { name: 'used Z move', user: 'p1:Pikachu' },
          { type: 'move', name: 'Catastropika', targets: ['p2:Snorlax'] },
          {
            type: 'effect',
            name: 'failed to fully protect itself',
            user: 'p2:Snorlax',
            targets: [],
          },
        ],
      },
      {
        command: 'dynamax',
        lines: [
          '|-start|p1a: Charizard|Dynamax|Gmax',
          '|-start|p2a: Venusaur|Dynamax|',
          '|-end|p1a: Charizard|Dynamax',
        ],
        actions: [
          {
            type: 'effect',
            name: 'gigantamaxed',
            user: 'p1:Charizard',
            targets: [],
          },
          { name: 'dynamaxed', user: 'p2:Venusaur', targets: [] },
          { name: 'dynamax ended', user: 'p1:Charizard', targets: [] },
        ],
      },
      {
        command: 'invertboost',
        lines: ['|-invertboost|p2a: Dragonite|[from] move: Topsy-Turvy'],
        actions: [
          {
            type: 'effect',
            name: 'boosts inverted due to move: Topsy-Turvy',
            user: 'p2:Dragonite',
            targets: [],
          },
        ],
      },
      {
        command: 'swapboost',
        lines: [
          '|-swapboost|p1a: Shuckle|p2a: Azumarill|atk, spa|[from] move: Power Swap',
          '|-swapboost|p1a: Manaphy|p2a: Dragonite|[from] move: Heart Swap',
        ],
        actions: [
          {
            type: 'effect',
            name: 'swapped atk, spa boosts with',
            user: 'p1:Shuckle',
            targets: ['p2:Azumarill'],
          },
          {
            name: 'swapped boosts with',
            user: 'p1:Manaphy',
            targets: ['p2:Dragonite'],
          },
        ],
      },
      {
        command: 'clearboost',
        lines: ['|-clearboost|p2a: Dragonite'],
        actions: [
          { name: 'boosts cleared', user: 'p2:Dragonite', targets: [] },
        ],
      },
      {
        command: 'clearallboost',
        lines: ['|-clearallboost'],
        actions: [
          { type: 'effect', name: 'all boosts cleared', user: '', targets: [] },
        ],
      },
      {
        command: 'clearpositiveboost',
        lines: [
          '|-clearpositiveboost|p2a: Dragonite|p1a: Marshadow|move: Spectral Thief',
        ],
        actions: [
          {
            type: 'effect',
            name: 'Spectral Thief cleared positive boosts of',
            user: 'p1:Marshadow',
            targets: ['p2:Dragonite'],
          },
        ],
      },
      {
        command: 'clearnegativeboost',
        lines: ['|-clearnegativeboost|p1a: Kingambit|[silent]'],
        actions: [
          {
            name: 'negative boosts cleared',
            user: 'p1:Kingambit',
            targets: [],
          },
        ],
      },
      {
        command: 'copyboost',
        lines: [
          '|-copyboost|p1a: Flamigo|p1b: Indeedee|[from] ability: Costar',
        ],
        actions: [
          {
            type: 'ability',
            name: 'copied boosts from',
            user: 'p1:Flamigo',
            targets: ['p1:Indeedee'],
          },
        ],
      },
      {
        command: 'swapsideconditions',
        lines: [
          '|-swapsideconditions',
          '|-activate|p1a: Cinderace|move: Court Change',
        ],
        actions: [
          { name: 'side conditions swapped', user: '', targets: [] },
          { name: 'activated Court Change', user: 'p1:Cinderace' },
        ],
      },
      {
        command: 'endability',
        lines: [
          '|-endability|p2a: Rillaboom|[from] move: Gastro Acid',
          '|-endability|p2a: Kingambit|Supreme Overlord|[from] move: Core Enforcer',
        ],
        actions: [
          {
            type: 'effect',
            name: 'ability suppressed due to move: Gastro Acid',
            user: 'p2:Rillaboom',
          },
          {
            name: 'Supreme Overlord ability suppressed due to move: Core Enforcer',
            user: 'p2:Kingambit',
          },
        ],
      },
      {
        command: 'transform',
        lines: [
          '|-transform|p1a: Ditto|p2a: Incineroar|[from] ability: Imposter',
          '|-transform|p2a: Mew|p1a: Garchomp',
        ],
        actions: [
          {
            type: 'ability',
            name: 'Imposter transformed into',
            user: 'p1:Ditto',
            targets: ['p2:Incineroar'],
          },
          {
            type: 'effect',
            name: 'transformed into',
            user: 'p2:Mew',
            targets: ['p1:Garchomp'],
          },
        ],
      },
      {
        command: 'burst',
        lines: [
          '|-burst|p1a: Necrozma|Necrozma-Ultra|Ultranecrozium Z',
          '|move|p1a: Necrozma|Photon Geyser|p2a: Incineroar',
        ],
        actions: [
          {
            type: 'effect',
            name: 'ultra burst into',
            player: 'p1',
            user: 'Necrozma',
            targets: ['necrozma-ultra'],
          },
          { type: 'move', user: 'necrozma-ultra' },
        ],
      },
    ])('should log $command', ({ lines, actions }) => {
      const battle = parser.parse(metadata, defaultLines(lines));
      expect(battle.turns[0].actions).toMatchObject(actions);
    });

    it('should fall back to unknown when a line misses its pokemon', () => {
      const battle = parser.parse(
        metadata,
        defaultLines([
          '|-zbroken|',
          '|-cureteam|',
          '|-item|',
          '|-item||Rocky Helmet|[identify]',
          '|-item||Life Orb|[of] p1a: Urshifu',
          '|-enditem||Safety Goggles|[of] p1a: Rillaboom',
          '|-endability||none',
          '|-transform|',
          '|-invertboost|',
          '|-clearpositiveboost|||ability: Foo',
          '|-swapboost|',
          '|-copyboost|',
        ]),
      );
      expect(battle.turns[0].actions).toMatchObject([
        { name: 'failed to fully protect itself', user: 'unknown' },
        { name: 'cured the team', user: 'unknown' },
        { name: 'revealed item unknown', user: 'unknown' },
        {
          name: 'unknown revealed item Rocky Helmet of',
          user: '',
          targets: ['unknown'],
        },
        {
          name: 'unknown got item Life Orb from',
          user: 'unknown',
          targets: ['p1:Urshifu'],
        },
        {
          name: 'unknown removed item Safety Goggles from',
          user: 'p1:Rillaboom',
          targets: ['unknown'],
        },
        { name: 'ability suppressed', user: 'unknown' },
        { name: 'transformed into', user: 'unknown', targets: ['unknown'] },
        { name: 'boosts inverted', user: 'unknown' },
        {
          type: 'ability',
          name: 'Foo cleared positive boosts of',
          user: 'unknown',
          targets: ['unknown'],
        },
        { name: 'swapped boosts with', user: 'unknown', targets: ['unknown'] },
        { name: 'copied boosts from', user: 'unknown', targets: ['unknown'] },
      ]);
    });

    it('should invert both sides of an item removal', () => {
      const battle = parser.parse(
        { ...metadata, playerTag: 'p2' },
        defaultLines([
          '|-enditem|p2a: Incineroar|Safety Goggles|[from] move: Knock Off|[of] p1a: Rillaboom',
        ]),
      );
      expect(battle.turns[0].actions).toMatchObject([
        { user: 'p2:Rillaboom', targets: ['p1:Incineroar'] },
      ]);
    });

    describe('malformed logs', () => {
      let warn: jest.SpyInstance;
      beforeEach(() => {
        warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
      });
      afterEach(() => warn.mockRestore());

      it('should skip a line it can not parse and keep going', () => {
        const lines = defaultLines([
          '|switch|p1a: Incineroar|',
          '|move|p1a: Incineroar|Fake Out|p2a: Amoonguss',
        ]);
        const battle = parser.parse(metadata, lines);
        expect(battle.turns[0].actions).toMatchObject([{ name: 'Fake Out' }]);
        expect(warn).toHaveBeenCalledWith(
          'Failed to parse line',
          expect.any(Error),
        );
      });

      it('should skip sides it can not invert', () => {
        const lines = defaultLines(['|move|p3a: Incineroar|Fake Out|']);
        const battle = parser.parse({ ...metadata, playerTag: 'p2' }, lines);
        expect(battle.turns[0].actions).toEqual([]);
      });

      it('should warn about actions after the last turn', () => {
        const battle = parser.parse(metadata, [
          '|player|p1|usernamePlayerA|169|1051',
          '|turn|1',
          '|move|p1a: Incineroar|Fake Out|p2a: Amoonguss',
        ]);
        expect(battle.turns).toEqual([]);
        expect(battle.result).toBeUndefined();
        expect(warn).toHaveBeenCalledWith('Some actions were not assigned');
      });
    });

    describe('format', () => {
      it('takes the format from the log', () => {
        const battle = parser.parse(metadata, [
          '|tier|[Gen 9 Champions] VGC 2026 Reg M-A',
          ...defaultLines([]),
        ]);
        expect(battle.format).toBe('[Gen 9 Champions] VGC 2026 Reg M-A');
      });

      it('skips formats too long to edit', () => {
        const battle = parser.parse(metadata, [
          `|tier|${'x'.repeat(51)}`,
          ...defaultLines([]),
        ]);
        expect(battle).not.toHaveProperty('format');
      });

      it('has no format when the log has none', () => {
        const battle = parser.parse(metadata, ['|tier|', ...defaultLines([])]);
        expect(battle).not.toHaveProperty('format');
      });
    });

    describe('team sheets', () => {
      // real open team sheets: Reg I has Tera types, Champions has natures
      const regIP1 =
        '|showteam|p1|Ursaluna-Bloodmoon||LifeOrb|MindsEye|EarthPower,HyperVoice,BloodMoon,Protect|||M|||50|,,,,,Normal]Bronzong||MentalHerb|Levitate|TrickRoom,Hypnosis,Protect,PsychicNoise||||||50|,,,,,Water';
      const championsP2 =
        '|showteam|p2|Rotom-Wash||SitrusBerry|Levitate|WillOWisp,Thunderbolt,HydroPump,VoltSwitch|Bold|||||50|]Aegislash||SpellTag|StanceChange|WideGuard,KingsShield,ShadowSneak,IronHead|Brave||F|||50|';
      const named = new ShowdownSimProtocolParser(
        CalcNamesFactory.forGeneration(9),
      );

      it('keeps each side team preview', () => {
        const battle = parser.parse(metadata, [
          '|poke|p1|Incineroar, L50, M|',
          '|poke|p2|Indeedee-F, L50, F|item',
          ...defaultLines([]),
        ]);
        expect(battle.teamSheets).toEqual({
          p1: {
            source: 'team-preview',
            members: [{ species: 'incineroar', level: 50 }],
          },
          p2: {
            source: 'team-preview',
            members: [{ species: 'indeedee-female', level: 50 }],
          },
        });
      });

      it('swaps the sides when the user is p2', () => {
        const battle = parser.parse({ ...metadata, playerTag: 'p2' }, [
          '|poke|p1|Incineroar, L50|',
          ...defaultLines([]),
        ]);
        expect(battle.teamSheets).toEqual({
          p2: {
            source: 'team-preview',
            members: [{ species: 'incineroar', level: 50 }],
          },
        });
      });

      it('resolves the formes team preview hides from the switches', () => {
        const battle = parser.parse(metadata, [
          '|poke|p2|Urshifu-*, L50|',
          '|poke|p2|Zacian-*, L50|',
          ...defaultLines([
            '|switch|p2a: Fishy|Urshifu-Rapid-Strike, L50|100/100',
          ]),
        ]);
        expect(battle.teamSheets?.p2?.members).toEqual([
          { species: 'urshifu-rapid-strike', level: 50 },
          { species: 'zacian', level: 50 },
        ]);
      });

      it('keeps at most six members', () => {
        const pokes = Array.from(
          { length: 7 },
          (_, i) => `|poke|p1|Pokemon${i}, L50|`,
        );
        const battle = parser.parse(metadata, [...pokes, ...defaultLines([])]);
        expect(battle.teamSheets?.p1?.members).toHaveLength(6);
      });

      it('replaces the preview with the open team sheet, in canonical names', () => {
        const battle = named.parse(metadata, [
          '|poke|p1|Ursaluna-Bloodmoon, L50, M|',
          '|poke|p1|Bronzong, L50|',
          regIP1,
          championsP2,
          '|poke|p2|Rotom-Wash, L50|',
          ...defaultLines([]),
        ]);
        expect(battle.teamSheets).toEqual({
          p1: {
            source: 'open-team-sheet',
            members: [
              {
                species: 'ursaluna-bloodmoon',
                item: 'Life Orb',
                ability: "Mind's Eye",
                moves: ['Earth Power', 'Hyper Voice', 'Blood Moon', 'Protect'],
                teraType: 'Normal',
                level: 50,
              },
              {
                species: 'bronzong',
                item: 'Mental Herb',
                ability: 'Levitate',
                moves: ['Trick Room', 'Hypnosis', 'Protect', 'Psychic Noise'],
                teraType: 'Water',
                level: 50,
              },
            ],
          },
          p2: {
            source: 'open-team-sheet',
            members: [
              {
                species: 'rotom-wash',
                item: 'Sitrus Berry',
                ability: 'Levitate',
                moves: [
                  'Will-O-Wisp',
                  'Thunderbolt',
                  'Hydro Pump',
                  'Volt Switch',
                ],
                nature: 'Bold',
                level: 50,
              },
              {
                species: 'aegislash',
                item: 'Spell Tag',
                ability: 'Stance Change',
                moves: [
                  'Wide Guard',
                  "King's Shield",
                  'Shadow Sneak',
                  'Iron Head',
                ],
                nature: 'Brave',
                level: 50,
              },
            ],
          },
        });
      });

      it('keeps the names as packed without a name resolver', () => {
        const battle = parser.parse(metadata, [
          championsP2,
          ...defaultLines([]),
        ]);
        expect(battle.teamSheets?.p2?.members[0].moves?.[0]).toBe(
          'Will O Wisp',
        );
      });

      it('finds the species of nicknamed sets in the preview', () => {
        const battle = named.parse(metadata, [
          '|poke|p1|Rotom-Wash, L50|',
          '|showteam|p1|Washy|RotomWash|SitrusBerry|Levitate|WillOWisp,Uturn|Bold|||||50|',
          ...defaultLines([]),
        ]);
        expect(battle.teamSheets?.p1?.members).toEqual([
          expect.objectContaining({
            species: 'rotom-wash',
            moves: ['Will-O-Wisp', 'U-turn'],
          }),
        ]);
      });

      it('ignores other sides and sheets it can not read', () => {
        const battle = parser.parse(metadata, [
          '|poke|p3|Incineroar, L50|',
          '|poke|p1|',
          '|showteam|p2|',
          ...defaultLines([]),
        ]);
        expect(battle).not.toHaveProperty('teamSheets');
      });

      it('has no team sheets when the log has none', () => {
        const battle = parser.parse(metadata, defaultLines([]));
        expect(battle).not.toHaveProperty('teamSheets');
      });

      it('builds parsers with a name resolver', () => {
        const battle = BattleParserFactory.getParser(
          'showdown-sim-protocol',
          CalcNamesFactory.forGeneration(9),
        ).parse(metadata, [championsP2, ...defaultLines([])]);
        expect(battle.teamSheets?.p2?.members[0].moves?.[0]).toBe(
          'Will-O-Wisp',
        );
      });
    });
  });
});
