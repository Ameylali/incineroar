import { BattleMetadata, ShowdownSimProtocolParser } from './battle';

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
    ])('should log $command', ({ lines, actions }) => {
      const battle = parser.parse(metadata, defaultLines(lines));
      expect(battle.turns[0].actions).toMatchObject(actions);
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

    // TODO: Medium priority
    it.todo('should log heal cure team');
    it.todo('should log item');
    it.todo('should log enditem');

    // TODO: Low priority
    it.todo('should log z-move');
    it.todo('should log dynamax');
    it.todo('should log inverboost');
    it.todo('should log swapboost');
    it.todo('should log clearboost');
    it.todo('should log clearallboost');
    it.todo('should log clearpositiveboost');
    it.todo('should log clearnegativeboost');
    it.todo('should log copyboost');
    it.todo('should log swapsideconditions');
    it.todo('should log endability');
    it.todo('should log transform');
    it.todo('should log burst');
  });
});
