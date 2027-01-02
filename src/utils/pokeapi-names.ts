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

const MEGA_STONE = /ite(?: ([xyz]))?$/i;
// Held items whose name ends like a Mega Stone's
const NOT_MEGA_STONES = /^(?:black augurite|eviolite)$/i;

export const isMegaStone = (item?: string) =>
  !!item && MEGA_STONE.test(item) && !NOT_MEGA_STONES.test(item);

/**
 * The PokéAPI names of the Mega a Pokémon holding this item could Mega Evolve
 * into, its form's first: Meowstic (meowstic-male, of species meowstic)
 * holding Meowsticite is meowstic-male-mega.
 */
export const megaFormNames = (
  item: string | undefined,
  pokemon: string,
  species: string,
) => {
  const stone = item && isMegaStone(item) ? MEGA_STONE.exec(item) : null;
  if (!stone) return [];
  const mega = stone[1] ? `mega-${stone[1].toLowerCase()}` : 'mega';
  return [...new Set([`${pokemon}-${mega}`, `${species}-${mega}`])];
};

interface BattleForm {
  /** Its PokéAPI name */
  name: string;
  label: string;
}

const BATTLE_FORMS: Record<string, BattleForm & { item?: string }> = {
  terapagos: { name: 'terapagos-terastal', label: 'Terastal' },
  zacian: { name: 'zacian-crowned', label: 'Crowned', item: 'rusted sword' },
  zamazenta: {
    name: 'zamazenta-crowned',
    label: 'Crowned',
    item: 'rusted shield',
  },
};

/**
 * The form a Pokémon battles in when it isn't the one its set names, by
 * PokéAPI name: Terapagos takes its Terastal Form as it enters, and Zacian and
 * Zamazenta holding their Rusted item are Crowned
 */
export const battleForm = (
  pokemon: string,
  item?: string,
): BattleForm | undefined => {
  const form = BATTLE_FORMS[pokemon];
  return form && (!form.item || form.item === item?.toLowerCase())
    ? { name: form.name, label: form.label }
    : undefined;
};

/** How a PokéAPI name reads: choice-scarf is Choice Scarf */
export const fromPokeApiName = (name: string) =>
  name
    .split('-')
    .filter(Boolean)
    .map((word) => `${word.charAt(0).toUpperCase()}${word.slice(1)}`)
    .join(' ');
