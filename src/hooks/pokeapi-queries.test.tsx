import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { AxiosError, AxiosResponse } from 'axios';
import { PropsWithChildren } from 'react';

import useItemQuery from './useItemQuery';
import usePokemonQuery, { usePokemonQueries } from './usePokemonQuery';

type Lookup = (nameOrId: string | number) => Promise<unknown>;
const mockSpeciesByName = jest.fn<ReturnType<Lookup>, Parameters<Lookup>>();
const mockPokemonByName = jest.fn<ReturnType<Lookup>, Parameters<Lookup>>();
const mockPokemonById = jest.fn<ReturnType<Lookup>, Parameters<Lookup>>();
const mockItemByName = jest.fn<ReturnType<Lookup>, Parameters<Lookup>>();
jest.mock('../utils/query-clients', () => ({
  pokemonClient: {
    getPokemonSpeciesByName: (name: string) => mockSpeciesByName(name),
    getPokemonByName: (name: string) => mockPokemonByName(name),
    getPokemonById: (id: number) => mockPokemonById(id),
  },
  itemClient: { getItemByName: (name: string) => mockItemByName(name) },
}));

const notFound = () =>
  new AxiosError('Not found', '404', undefined, undefined, {
    status: 404,
  } as AxiosResponse);

describe('PokeAPI queries', () => {
  let client: QueryClient;
  const Wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );

  beforeEach(() => {
    client = new QueryClient({
      defaultOptions: { queries: { retryDelay: 0 } },
    });
  });

  afterEach(() => client.clear());

  describe('usePokemonQuery', () => {
    it('finds the default form through the species', async () => {
      mockSpeciesByName.mockResolvedValue({ id: 987 });
      mockPokemonById.mockResolvedValue({ id: 987 });
      const { result } = renderHook(() => usePokemonQuery('Flutter Mane'), {
        wrapper: Wrapper,
      });

      await waitFor(() => expect(result.current.data).toEqual({ id: 987 }));
      expect(mockSpeciesByName).toHaveBeenCalledWith('flutter-mane');
    });

    it('falls back to the pokemon name for alternate forms', async () => {
      mockSpeciesByName.mockRejectedValue(notFound());
      mockPokemonByName.mockResolvedValue({ id: 10191 });
      mockPokemonById.mockResolvedValue({ id: 10191 });
      const { result } = renderHook(
        () => usePokemonQuery('Urshifu Rapid Strike'),
        { wrapper: Wrapper },
      );

      await waitFor(() => expect(result.current.data).toEqual({ id: 10191 }));
      expect(mockPokemonByName).toHaveBeenCalledWith('urshifu-rapid-strike');
    });

    it('uses the PokéAPI name of a Showdown form', async () => {
      mockSpeciesByName.mockRejectedValue(notFound());
      mockPokemonByName.mockResolvedValue({ id: 10274 });
      mockPokemonById.mockResolvedValue({ id: 10274 });
      const { result } = renderHook(
        () => usePokemonQuery('ogerpon-wellspring'),
        { wrapper: Wrapper },
      );

      await waitFor(() => expect(result.current.data).toEqual({ id: 10274 }));
      expect(mockPokemonByName).toHaveBeenCalledWith('ogerpon-wellspring-mask');
    });

    it('fails for an unknown pokemon', async () => {
      mockSpeciesByName.mockRejectedValue(notFound());
      mockPokemonByName.mockRejectedValue(notFound());
      const { result } = renderHook(() => usePokemonQuery('Missingno'), {
        wrapper: Wrapper,
      });

      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(result.current.error?.message).toBe(
        'Pokemon with name missingno not found',
      );
    });

    it('waits for a name', () => {
      const { result } = renderHook(() => usePokemonQuery(undefined), {
        wrapper: Wrapper,
      });

      expect(result.current.fetchStatus).toBe('idle');
      expect(mockSpeciesByName).not.toHaveBeenCalled();
    });
  });

  describe('usePokemonQueries', () => {
    it('looks each Pokémon up, in the same cache as usePokemonQuery', async () => {
      mockSpeciesByName.mockImplementation((name) =>
        name === 'flutter-mane'
          ? Promise.resolve({ id: 987 })
          : Promise.reject(notFound()),
      );
      mockPokemonByName.mockRejectedValue(notFound());
      mockPokemonById.mockResolvedValue({ id: 987 });
      const { result } = renderHook(
        () => ({
          one: usePokemonQuery('flutter mane'),
          all: usePokemonQueries(['flutter mane', 'missingno']),
        }),
        { wrapper: Wrapper },
      );

      await waitFor(() => expect(result.current.all[1].isError).toBe(true));
      expect(result.current.all[0].data).toEqual({ id: 987 });
      expect(result.current.one.data).toEqual({ id: 987 });
      expect(mockSpeciesByName).toHaveBeenCalledWith('missingno');
      expect(
        mockSpeciesByName.mock.calls.filter(
          ([name]) => name === 'flutter-mane',
        ),
      ).toHaveLength(1);
    });
  });

  describe('usePokemonQueries, given a name twice', () => {
    it('looks it up once, and gives it for both', async () => {
      const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
      mockSpeciesByName.mockImplementation((name) =>
        Promise.resolve({ id: name === 'flutter-mane' ? 987 : 727 }),
      );
      mockPokemonById.mockImplementation((id) => Promise.resolve({ id }));
      const { result } = renderHook(
        () => usePokemonQueries(['flutter mane', 'incineroar', 'flutter mane']),
        { wrapper: Wrapper },
      );

      await waitFor(() =>
        expect(result.current.map(({ data }) => data)).toEqual([
          { id: 987 },
          { id: 727 },
          { id: 987 },
        ]),
      );
      expect(warn).not.toHaveBeenCalledWith(
        expect.stringContaining('Duplicate Queries'),
      );
      warn.mockRestore();
    });
  });

  describe('useItemQuery', () => {
    it('looks the item up by its API name', async () => {
      mockItemByName.mockResolvedValue({ name: 'choice-scarf' });
      const { result } = renderHook(() => useItemQuery('Choice Scarf'), {
        wrapper: Wrapper,
      });

      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(mockItemByName).toHaveBeenCalledWith('choice-scarf');
    });
  });
});
