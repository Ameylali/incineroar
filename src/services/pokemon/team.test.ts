import TeamService from './team';

const service = new TeamService();

const CHAMPIONS_PASTE = `Incineroar @ Sitrus Berry
Ability: Intimidate
Level: 50
EVs: 32 HP / 2 Atk / 32 SpD
Careful Nature
- Fake Out

Sinistcha @ Rocky Helmet
Ability: Hospitality
EVs: 32 HP / 32 Def / 2 SpA
Bold Nature
- Rage Powder`;

const EV_PASTE = `Incineroar @ Sitrus Berry
Ability: Intimidate
EVs: 252 HP / 4 Atk / 252 SpD
Careful Nature
- Fake Out

Amoonguss @ Rocky Helmet
Ability: Regenerator
EVs: 4 HP
- Spore`;

describe('TeamService.statSystem', () => {
  const champions = service.parseTeam(CHAMPIONS_PASTE);
  const evs = service.parseTeam(EV_PASTE);

  it.each([
    '[Gen 9 Champions] VGC 2026 Reg M-D',
    'gen9championsvgc2026regmd',
    'reg m-b',
    'Regulation Set M-A',
    'VGC 2026 Reg M',
  ])('reads %s as stat points, whatever the spreads', (format) => {
    expect(service.statSystem(evs, format)).toBe('sp');
  });

  it.each(['reg h', 'Regulation I', 'gen9vgc2025regh', 'vgc 2024 series 12'])(
    'reads %s as EVs, whatever the spreads',
    (format) => {
      expect(service.statSystem(champions, format)).toBe('evs');
    },
  );

  it.each([
    ['spreads within the SP limits', CHAMPIONS_PASTE, 'sp'],
    ['a spread above 32 in a stat', EV_PASTE, 'evs'],
    [
      'a spread above 66 in total',
      'Incineroar\nEVs: 32 HP / 32 Atk / 4 Spe\n- Fake Out',
      'evs',
    ],
    ['no spreads', 'Incineroar\nAbility: Intimidate\n- Fake Out', 'evs'],
    ['an empty spread', 'Incineroar\nEVs: 0 HP\n- Fake Out', 'evs'],
  ])('falls back to the spreads for %s', (_name, paste, system) => {
    for (const format of [undefined, '', 'Regionals Mexico City']) {
      expect(service.statSystem(service.parseTeam(paste), format)).toBe(system);
    }
  });

  it('skips blocks that are not sets', () => {
    expect(service.statSystemOfSets([undefined, ...champions])).toBe('sp');
  });
});

describe('TeamService.samePaste', () => {
  it('ignores spacing, line endings and extra blank lines', () => {
    const respaced = `\r\n  ${EV_PASTE.replaceAll('\n\n', '\r\n \r\n\r\n').replaceAll('\n', '  \n')}\n\n`;

    expect(service.samePaste(EV_PASTE, respaced)).toBe(true);
  });

  it('tells apart pastes with different sets or set breaks', () => {
    expect(service.samePaste(EV_PASTE, CHAMPIONS_PASTE)).toBe(false);
    expect(service.samePaste(EV_PASTE, EV_PASTE.replace('\n\n', '\n'))).toBe(
      false,
    );
  });
});

describe('TeamService.editSets', () => {
  const paste = `Incineroar @ Sitrus Berry  
Ability: Intimidate  
Level: 50  
Tera Type: Grass  
EVs: 252 HP / 4 Atk / 252 SpD  
Careful Nature  
IVs: 0 Spe  
- Fake Out  
- Knock Off

Chompy (Garchomp) (F) @ Choice Scarf
Ability: Rough Skin
Shiny: Yes
EVs: 252 Atk / 4 SpD / 252 Spe
Jolly Nature
- Earthquake`;

  it('rewrites the sets it edits, as the paste spells them, and keeps the others', () => {
    const indexes: number[] = [];

    const edited = service.editSets(paste, (set, index) => {
      indexes.push(index);
      return index === 1
        ? { ...set, item: undefined, nature: 'Adamant' }
        : undefined;
    });

    expect(indexes).toEqual([0, 1]);
    expect(edited).toBe(`${paste.split('\n\n')[0]}

Chompy (Garchomp) (F)
Ability: Rough Skin
Shiny: Yes
EVs: 252 Atk / 4 SpD / 252 Spe
Adamant Nature
- Earthquake`);
  });

  it('keeps the breaks and line endings of the paste', () => {
    const windows = `${paste.replaceAll('\n', '\r\n')}\r\n\r\n\r\njust a note`;

    const edited = service.editSets(windows, (set, index) =>
      index === 0 ? { ...set, ivs: { ...set.ivs!, spe: 31 } } : undefined,
    );

    expect(edited).toBe(
      windows.replace(
        /^[^]*?- Knock Off/,
        [
          'Incineroar @ Sitrus Berry',
          'Ability: Intimidate',
          'Level: 50',
          'Tera Type: Grass',
          'EVs: 252 HP / 4 Atk / 252 SpD',
          'Careful Nature',
          '- Fake Out',
          '- Knock Off',
        ].join('\r\n'),
      ),
    );
    expect(edited.replaceAll('\r\n', '')).not.toMatch(/\r|\n/);
  });

  it('leaves blocks that are not sets alone', () => {
    const notes = `\n${paste}\n\n`;
    const edit = jest.fn((set: object) => ({ ...set, item: 'Leftovers' }));

    const edited = service.editSets(notes, edit);

    // a set that starts with a blank line is not read, as in parseTeam
    expect(edit).toHaveBeenCalledTimes(1);
    expect(edited).toBe(notes.replace('Choice Scarf', 'Leftovers'));
  });
});
