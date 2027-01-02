import { useMemo, useState } from 'react';

import { SpreadPreset } from '../services/pokemon/speed';
import { formatKey } from '../services/pokemon/tournament-format';
import { SpeedBuild } from '../types/api';
import { useAllPokemonQuery } from './pokemon-queries';
import {
  useFormatUsageQueries,
  useTournamentFormatsQuery,
} from './tournament-queries';

/** Another Pokémon, with a Speed spread */
export interface Comparison {
  key: string;
  species: string;
  preset: SpreadPreset;
}

/** A format's top 50, with a Speed spread */
export interface Top {
  format: string;
  preset: SpreadPreset;
}

/** A Pokémon the team is compared with */
export interface Opponent {
  key: string;
  species: string;
  preset: SpreadPreset;
  /** Its top 50 build: what changes its Speed */
  build?: SpeedBuild;
  /** The format of the top 50 it's from */
  format?: string;
  /** The share of that format's teams with it, in this build */
  usage?: number;
  /** Shared by its builds, in every format */
  formOf?: string;
}

/**
 * The Pokémon a team is compared with: any Pokémon with a spread, and the
 * top 50 of its format or of others
 */
export const useMatchupOpponents = (format: string) => {
  const [comparisons, setComparisons] = useState<Comparison[]>([]);
  const [tops, setTops] = useState<Top[]>([]);
  const [species, setSpecies] = useState<string>();
  const [preset, setPreset] = useState<SpreadPreset>('fastest');
  const [otherFormat, setOtherFormat] = useState<string>();
  const { data: allPokemon, isLoading: loadingPokedex } = useAllPokemonQuery();
  // In the order they were added
  const topFormats = [...new Set(tops.map((top) => top.format))];
  const usages = useFormatUsageQueries(topFormats);
  const usageOf = (topFormat: string) =>
    usages[topFormats.indexOf(topFormat)] as
      | (typeof usages)[number]
      | undefined;
  const formats = useTournamentFormatsQuery();
  const otherFormats = useMemo(
    () =>
      formats.data?.formats.filter(
        (each) => formatKey(each.format) !== formatKey(format),
      ),
    [formats.data, format],
  );
  const pokedex = useMemo(() => new Set(allPokemon), [allPokemon]);
  const speciesOptions = useMemo(
    () => allPokemon?.map((name) => ({ value: name, label: name })),
    [allPokemon],
  );

  const opponents: Opponent[] = [
    ...comparisons.map(({ key, species, preset }) => ({
      key,
      species,
      preset,
    })),
    ...tops.flatMap((top) =>
      (usageOf(top.format)?.data?.pokemon ?? []).flatMap((pokemon) =>
        pokemon.builds.map(({ share, ...build }, index) => ({
          key: `top-${top.format}-${top.preset}-${pokemon.species}-${index}`,
          species: pokemon.species,
          preset: top.preset,
          build,
          format: top.format,
          usage: pokemon.usage * share,
          // One Pokémon in several formats never ties with itself
          formOf: `top-${top.preset}-${pokemon.species}`,
        })),
      ),
    ),
  ];

  const compare = (name: string) => {
    const key = `compare-${name}-${preset}`;
    if (!comparisons.some((comparison) => comparison.key === key)) {
      setComparisons([...comparisons, { key, species: name, preset }]);
    }
    setSpecies(undefined);
  };
  const removeComparison = (key: string) =>
    setComparisons(comparisons.filter((each) => each.key !== key));

  const added = (topFormat: string) =>
    tops.some((top) => top.format === topFormat && top.preset === preset);
  const addTop = (topFormat: string) =>
    setTops([...tops, { format: topFormat, preset }]);
  const removeTop = (top: Top) => setTops(tops.filter((each) => each !== top));

  return {
    /** The team's format */
    format,
    opponents,
    comparisons,
    tops,
    topFormats,
    usageOf,
    formats,
    otherFormats,
    pokedex,
    speciesOptions,
    loadingPokedex,
    species,
    setSpecies,
    preset,
    setPreset,
    otherFormat,
    setOtherFormat,
    compare,
    removeComparison,
    added,
    addTop,
    removeTop,
  };
};

export type MatchupOpponents = ReturnType<typeof useMatchupOpponents>;
