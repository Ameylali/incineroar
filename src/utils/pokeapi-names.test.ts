import {
  battleForm,
  fromPokeApiName,
  isMegaStone,
  megaFormNames,
  toPokeApiName,
} from './pokeapi-names';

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

describe('megaFormNames', () => {
  it.each([
    ['Venusaurite', 'venusaur', 'venusaur', ['venusaur-mega']],
    ['Charizardite X', 'charizard', 'charizard', ['charizard-mega-x']],
    ['absolite z', 'absol', 'absol', ['absol-mega-z']],
    [
      'Meowsticite',
      'meowstic-male',
      'meowstic',
      ['meowstic-male-mega', 'meowstic-mega'],
    ],
  ])('names the Megas of %s on %s', (item, pokemon, species, names) => {
    expect(megaFormNames(item, pokemon, species)).toEqual(names);
  });

  it.each([undefined, 'Leftovers', 'Eviolite', 'Black Augurite'])(
    "doesn't Mega Evolve with %s",
    (item) => {
      expect(megaFormNames(item, 'scyther', 'scyther')).toEqual([]);
    },
  );
});

describe('battleForm', () => {
  it.each([
    ['terapagos', undefined, 'terapagos-terastal'],
    ['zacian', 'Rusted Sword', 'zacian-crowned'],
    ['zamazenta', 'Rusted Shield', 'zamazenta-crowned'],
  ])('battles %s with %s as %s', (pokemon, item, name) => {
    expect(battleForm(pokemon, item)?.name).toBe(name);
  });

  it.each([
    ['zacian', 'Life Orb'],
    ['zamazenta', undefined],
    ['incineroar', 'Sitrus Berry'],
  ])('battles %s with %s as itself', (pokemon, item) => {
    expect(battleForm(pokemon, item)).toBeUndefined();
  });
});

describe('fromPokeApiName', () => {
  it.each([
    ['choice-scarf', 'Choice Scarf'],
    ['rough-skin', 'Rough Skin'],
    ['charizardite-x', 'Charizardite X'],
    ['rusted-sword', 'Rusted Sword'],
  ])('reads %s as %s', (name, read) => {
    expect(fromPokeApiName(name)).toBe(read);
  });

  it('reads Mega Stones as Mega Stones', () => {
    expect(isMegaStone(fromPokeApiName('charizardite-y'))).toBe(true);
  });
});
