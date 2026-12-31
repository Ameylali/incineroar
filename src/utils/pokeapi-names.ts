// Showdown species whose form PokéAPI spells differently
const POKEAPI_NAMES: Record<string, string> = {
  'darmanitan-galar': 'darmanitan-galar-standard',
  'greninja-bond': 'greninja-battle-bond',
  'maushold-four': 'maushold-family-of-four',
  'minior-meteor': 'minior-red-meteor',
  'necrozma-dawn-wings': 'necrozma-dawn',
  'necrozma-dusk-mane': 'necrozma-dusk',
  // normalizeSpeciesName reads their -F and -M as genders
  'nidoran-female': 'nidoran-f',
  'nidoran-male': 'nidoran-m',
  'ogerpon-cornerstone': 'ogerpon-cornerstone-mask',
  'ogerpon-hearthflame': 'ogerpon-hearthflame-mask',
  'ogerpon-wellspring': 'ogerpon-wellspring-mask',
  // Terastallized Ogerpon keeps the stats of its mask
  'ogerpon-teal-tera': 'ogerpon',
  'ogerpon-cornerstone-tera': 'ogerpon-cornerstone-mask',
  'ogerpon-hearthflame-tera': 'ogerpon-hearthflame-mask',
  'ogerpon-wellspring-tera': 'ogerpon-wellspring-mask',
  'rockruff-dusk': 'rockruff-own-tempo',
  'squawkabilly-blue': 'squawkabilly-blue-plumage',
  'squawkabilly-white': 'squawkabilly-white-plumage',
  'squawkabilly-yellow': 'squawkabilly-yellow-plumage',
  'tauros-paldea-aqua': 'tauros-paldea-aqua-breed',
  'tauros-paldea-blaze': 'tauros-paldea-blaze-breed',
  'tauros-paldea-combat': 'tauros-paldea-combat-breed',
};

// PokéAPI only lists the species for forms that change the look, or only the
// type (Arceus and Silvally), so they share its stats
const SPECIES_FORM =
  /^(alcremie|arceus|burmy|deerling|flabebe|florges|furfrou|gastrodon|genesect|polteageist|poltchageist|sawsbuck|shellos|silvally|sinistcha|sinistea|unown|vivillon)-|^(floette)-(?:blue|orange|white|yellow)$/;
const PIKACHU_CAP =
  /^pikachu-(?:alola|hoenn|kalos|original|partner|sinnoh|unova|world)$/;

/** The name PokéAPI knows a Showdown species by: "Mr. Rime" is "mr-rime" */
export const toPokeApiName = (species: string) => {
  const name = species
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[.:%'’]/g, '')
    .trim()
    .replace(/\s+/g, '-');
  if (POKEAPI_NAMES[name]) return POKEAPI_NAMES[name];
  const form = SPECIES_FORM.exec(name);
  if (form) return form[1] ?? form[2];
  return PIKACHU_CAP.test(name) ? `${name}-cap` : name;
};
