import { toPokeApiName } from './pokeapi-names';

describe('toPokeApiName', () => {
  it.each([
    ['Flutter Mane', 'flutter-mane'],
    ['indeedee-female', 'indeedee-female'],
    ['Urshifu-Rapid-Strike', 'urshifu-rapid-strike'],
    ['Mr. Rime', 'mr-rime'],
    ['Mime Jr.', 'mime-jr'],
    ['Farfetch’d-Galar', 'farfetchd-galar'],
    ['Type: Null', 'type-null'],
    ['Flabébé', 'flabebe'],
    ["Oricorio-Pa'u", 'oricorio-pau'],
    ['Zygarde-10%', 'zygarde-10'],
  ])('spells %s as %s', (species, name) => {
    expect(toPokeApiName(species)).toBe(name);
  });

  it.each([
    ['Ogerpon-Wellspring', 'ogerpon-wellspring-mask'],
    ['Ogerpon-Teal-Tera', 'ogerpon'],
    ['Ogerpon-Hearthflame-Tera', 'ogerpon-hearthflame-mask'],
    ['Tauros-Paldea-Aqua', 'tauros-paldea-aqua-breed'],
    ['Necrozma-Dusk-Mane', 'necrozma-dusk'],
    ['Maushold-Four', 'maushold-family-of-four'],
    ['Squawkabilly-Blue', 'squawkabilly-blue-plumage'],
    ['nidoran-female', 'nidoran-f'],
  ])('maps the form %s to %s', (species, name) => {
    expect(toPokeApiName(species)).toBe(name);
  });

  it.each([
    ['Gastrodon-East', 'gastrodon'],
    ['Sinistcha-Masterpiece', 'sinistcha'],
    ['Arceus-Fairy', 'arceus'],
    ['Vivillon-High Plains', 'vivillon'],
    ['Floette-Blue', 'floette'],
  ])('looks %s up as its species, %s', (species, name) => {
    expect(toPokeApiName(species)).toBe(name);
  });

  it('keeps forms with their own stats', () => {
    expect(toPokeApiName('Floette-Eternal')).toBe('floette-eternal');
  });

  it('adds the cap to Pikachu in a cap', () => {
    expect(toPokeApiName('Pikachu-World')).toBe('pikachu-world-cap');
  });
});
