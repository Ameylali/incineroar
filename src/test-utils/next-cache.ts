// Next's data cache, kept in memory: it only exists in a Next server
const entries = new Map<string, { tags: string[]; value: unknown }>();

export const unstable_cache =
  <A extends unknown[], R>(
    fn: (...args: A) => R,
    keyParts: string[] = [],
    { tags = [] }: { tags?: string[] } = {},
  ) =>
  (...args: A): R => {
    const key = JSON.stringify([keyParts, args]);
    if (!entries.has(key)) entries.set(key, { tags, value: fn(...args) });
    return entries.get(key)!.value as R;
  };

export const revalidateTag = jest.fn((tag: string) => {
  for (const [key, entry] of entries) {
    if (entry.tags.includes(tag)) entries.delete(key);
  }
});

export const clearCache = () => entries.clear();
