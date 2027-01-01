import { queryOptions, useQueries, useQuery } from '@tanstack/react-query';
import { AxiosError } from 'axios';

import { PokemonKeys } from '../constants/query-keys';
import { toPokeApiName } from '../utils/pokeapi-names';
import { pokemonClient } from '../utils/query-clients';

const tryGetPokemonSpeciesByName = async (name: string) => {
  try {
    return await pokemonClient.getPokemonSpeciesByName(name);
  } catch (error) {
    if (error instanceof AxiosError && error.response?.status === 404) {
      return null;
    }
    throw error;
  }
};

const tryGetPokemonByName = async (name: string) => {
  try {
    return await pokemonClient.getPokemonByName(name);
  } catch (error) {
    if (error instanceof AxiosError && error.response?.status === 404) {
      return null;
    }
    throw error;
  }
};

const getPokemon = async (rawName?: string) => {
  if (!rawName) {
    throw new Error('Can not fetch pokemon. Missing pokemon name');
  }
  const name = toPokeApiName(rawName);
  const species = await tryGetPokemonSpeciesByName(name);
  if (species) {
    return await pokemonClient.getPokemonById(species.id);
  }
  const pokemon = await tryGetPokemonByName(name);
  if (!pokemon) {
    throw new Error(`Pokemon with name ${name} not found`);
  }
  return await pokemonClient.getPokemonById(pokemon.id);
};

const pokemonQuery = (name?: string) =>
  queryOptions({
    enabled: !!name,
    queryKey: PokemonKeys.pokemon(name),
    queryFn: () => getPokemon(name),
    staleTime: Infinity,
    retry: 3,
  });

const usePokemonQuery = (name?: string) => useQuery(pokemonQuery(name));

/**
 * One query per name, in the same cache as usePokemonQuery. A name given
 * twice is looked up once, as React Query warns of duplicate queries.
 */
export const usePokemonQueries = (names: string[]) => {
  const unique = [...new Set(names)];
  const queries = useQueries({
    queries: unique.map((name) => pokemonQuery(name)),
  });
  return names.map((name) => queries[unique.indexOf(name)]);
};

export default usePokemonQuery;
