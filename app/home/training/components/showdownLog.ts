export type PlayerTag = 'p1' | 'p2';

/** Showdown's `toID`: usernames compare by their letters and digits only. */
export const toShowdownId = (text: string) =>
  text.toLowerCase().replace(/[^a-z0-9]+/g, '');

/** The side that `username` played in the battle log, p1 when it is not p2. */
export const getPlayerTag = (log: string, username?: string): PlayerTag => {
  const id = toShowdownId(username ?? '');
  if (!id) return 'p1';
  for (const [, name] of log.matchAll(/^\|player\|p2\|([^|\r\n]*)/gm)) {
    if (toShowdownId(name) === id) return 'p2';
  }
  return 'p1';
};
