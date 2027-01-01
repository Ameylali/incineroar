/**
 * Constants for training analysis limits and constraints
 */

/**
 * Maximum number of battles that can be analyzed in bulk operations
 * This limit is imposed to prevent performance issues and memory constraints
 */
export const MAX_BULK_ANALYSIS_BATTLES = 10000;

/**
 * Battle size limits, set well above any real battle. Pokémon Showdown ties a
 * battle after turn 1000, so no replay has more turns.
 */
export const MAX_TURNS_PER_BATTLE = 1000;
export const MAX_ACTIONS_PER_TURN = 200;
export const MAX_ACTION_TEXT_LENGTH = 200;
export const MAX_BATTLES_PER_IMPORT = 100;
/** Each link is a request to Showdown from the user's browser. */
export const MAX_REPLAY_LINKS_PER_IMPORT = 20;
export const MAX_BATTLE_NAME_LENGTH = 100;
export const MAX_BATTLE_NOTES_LENGTH = 5000;

/** VGC battle logs are 5,000 to 9,000 characters with CRLF line endings. */
export const MAX_BATTLE_LOG_LENGTH = 20000;

/** Showdown's formats, as "[Gen 9 Champions] VGC 2026 Reg M-A", fit */
export const MAX_BATTLE_FORMAT_LENGTH = 50;

/** A team sheet shows a whole team, and no set has more moves */
export const MAX_TEAM_SHEET_MEMBERS = 6;
export const MAX_TEAM_SHEET_MOVES = 4;
