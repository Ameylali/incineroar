import { revalidateTag } from 'next/cache';

/** Tags the server's cached reads of the stored tournaments */
export const TOURNAMENTS_CACHE_TAG = 'tournaments';

/**
 * Expires the cached reads of the stored tournaments once they change, so the
 * next read computes them again. Next keeps the cache, so only a request or a
 * server action can expire it.
 */
export const expireTournamentReads = () =>
  revalidateTag(TOURNAMENTS_CACHE_TAG, { expire: 0 });
