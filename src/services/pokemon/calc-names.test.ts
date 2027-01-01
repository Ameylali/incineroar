import { calcGenerationNum, CalcNamesFactory } from './calc-names';

describe('calcGenerationNum', () => {
  it('reads stat points as Champions, generation 0, and EVs as Gen 9', () => {
    expect(calcGenerationNum('sp')).toBe(0);
    expect(calcGenerationNum('evs')).toBe(9);
  });
});

describe('CalcNames', () => {
  const gen9 = CalcNamesFactory.forStatSystem('evs');
  const champions = CalcNamesFactory.forStatSystem('sp');

  it.each([
    ['tornadus-incarnate', 'Tornadus'],
    ['landorus-therian', 'Landorus-Therian'],
    ['urshifu-single-strike', 'Urshifu'],
    ['urshifu-rapid-strike', 'Urshifu-Rapid-Strike'],
    ['indeedee-female', 'Indeedee-F'],
    ['Indeedee-F', 'Indeedee-F'],
    ['ogerpon-wellspring-mask', 'Ogerpon-Wellspring'],
    ['ogerpon', 'Ogerpon'],
    ['maushold-family-of-four', 'Maushold-Four'],
    ['mr-rime', 'Mr. Rime'],
    ['Mr. Rime', 'Mr. Rime'],
    ['flutter mane', 'Flutter Mane'],
    ['sinistcha', 'Sinistcha'],
    ['calyrex-shadow', 'Calyrex-Shadow'],
    ['Urshifu-*', 'Urshifu'],
  ])('resolves the species %s as %s', (name, species) => {
    expect(gen9.species(name)).toBe(species);
  });

  it('knows only the Champions roster in generation 0', () => {
    expect(champions.species('dragonite-mega')).toBe('Dragonite-Mega');
    expect(champions.species('incineroar')).toBe('Incineroar');
    expect(champions.species('amoonguss')).toBeUndefined();
    expect(gen9.species('amoonguss')).toBe('Amoonguss');
  });

  it('leaves unknown or missing species undefined', () => {
    expect(gen9.species('not-a-pokemon')).toBeUndefined();
    expect(gen9.species(undefined)).toBeUndefined();
    expect(gen9.species('')).toBeUndefined();
  });

  it('resolves moves, items, abilities and natures however they are spelled', () => {
    expect(gen9.move('Kings Shield')).toBe("King's Shield");
    expect(gen9.move('Will O Wisp')).toBe('Will-O-Wisp');
    expect(gen9.move('Uturn')).toBe('U-turn');
    expect(gen9.item('choice-scarf')).toBe('Choice Scarf');
    expect(gen9.ability('Minds Eye')).toBe("Mind's Eye");
    expect(gen9.nature('timid')).toBe('Timid');
    expect(gen9.move('Not a move')).toBeUndefined();
    expect(gen9.item(undefined)).toBeUndefined();
    expect(gen9.ability('')).toBeUndefined();
    expect(gen9.nature(undefined)).toBeUndefined();
  });

  it('builds one set of names per generation', () => {
    expect(CalcNamesFactory.forGeneration(9)).toBe(gen9);
    expect(CalcNamesFactory.forGeneration(0)).toBe(champions);
  });
});
