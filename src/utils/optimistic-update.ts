import { Query, QueryClient, QueryFilters } from '@tanstack/react-query';

type Layer = {
  update: (data: unknown) => unknown;
  pending: boolean;
};
type Entry = { base: unknown; layers: Layer[]; query: Query };

const clients = new WeakMap<QueryClient, Map<string, Entry>>();

export const isOptimisticRecord = ({ id }: { id: string }) =>
  id.startsWith('optimistic:');

export const optimisticId = () => `optimistic:${crypto.randomUUID()}`;

export type OptimisticUpdate = {
  patch: <T>(filter: QueryFilters, update: (data: T) => T) => void;
  settle: (success: boolean) => Promise<void>;
};

export const beginOptimisticUpdate = async (
  client: QueryClient,
  filters: QueryFilters[],
): Promise<OptimisticUpdate> => {
  await Promise.all(filters.map((filter) => client.cancelQueries(filter)));
  let entries = clients.get(client);
  if (!entries) {
    entries = new Map();
    clients.set(client, entries);
  }
  const layers = new Map<string, { entry: Entry; layer: Layer }>();
  const queries = new Map(
    filters.flatMap((filter) =>
      client
        .getQueryCache()
        .findAll(filter)
        .map((query) => [query.queryHash, query]),
    ),
  );
  for (const [hash, query] of queries) {
    if (query.state.data === undefined) continue;
    let entry = entries.get(hash);
    if (!entry || entry.query !== query) {
      entry = { base: query.state.data, layers: [], query };
      entries.set(hash, entry);
    }
    const layer: Layer = { update: (data) => data, pending: true };
    entry.layers.push(layer);
    layers.set(hash, { entry, layer });
  }
  const render = (entry: Entry) =>
    entry.layers.reduce((data, layer) => layer.update(data), entry.base);
  let settled = false;
  return {
    patch<T>(filter: QueryFilters, update: (data: T) => T) {
      for (const query of client.getQueryCache().findAll(filter)) {
        const item = layers.get(query.queryHash);
        if (!item || item.entry.query !== query || settled) continue;
        item.layer.update = (data) => update(data as T);
        client.setQueryData(query.queryKey, render(item.entry));
      }
    },
    async settle(success) {
      if (settled) return;
      settled = true;
      for (const [hash, { entry, layer }] of layers) {
        if (client.getQueryCache().get(hash) !== entry.query) {
          if (entries.get(hash) === entry) entries.delete(hash);
          continue;
        }
        layer.pending = false;
        if (!success) entry.layers.splice(entry.layers.indexOf(layer), 1);
        // Fold only completed leading layers, preserving concurrent updates.
        while (entry.layers.length && !entry.layers[0].pending) {
          entry.base = entry.layers.shift()!.update(entry.base);
        }
        const query = queries.get(hash)!;
        client.setQueryData(query.queryKey, render(entry));
        if (!entry.layers.length) {
          entries.delete(hash);
        }
      }
      const refresh = new Map(
        filters.flatMap((filter) =>
          client
            .getQueryCache()
            .findAll(filter)
            .map((query) => [query.queryHash, query]),
        ),
      );
      await Promise.all(
        [...refresh.values()]
          .filter((query) => !entries.has(query.queryHash))
          .map((query) =>
            client.invalidateQueries({ queryKey: query.queryKey, exact: true }),
          ),
      );
    },
  };
};
