import { QueryClient } from '@tanstack/react-query';
import { ItemClient, MoveClient, PokemonClient } from 'pokenode-ts';

import { isClientError } from './http-errors';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // a 4xx answer won't change on a retry, so show it right away
      retry: (failureCount, error) => !isClientError(error) && failureCount < 3,
    },
  },
});

export const pokemonClient = new PokemonClient();

export const itemClient = new ItemClient();

export const moveClient = new MoveClient();
