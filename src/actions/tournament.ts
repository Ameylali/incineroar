import { unstable_cache } from 'next/cache';
import z, { ZodType } from 'zod';

import DBConnection from '@/src/db/DBConnection';
import TournamentRepository from '@/src/db/models/tournament';
import MetagameService from '@/src/services/pokemon/metagame';
import TeamService from '@/src/services/pokemon/team';
import TournamentParserFactory, {
  PokedataRawData,
} from '@/src/services/pokemon/tournament';
import { formatKey } from '@/src/services/pokemon/tournament-format';
import { TupleUnion } from '@/src/types';
import { GET_FORMAT_USAGE } from '@/src/types/endpoints';
import { AddTournamentFormData } from '@/src/types/form';
import { validators } from '@/src/utils/validators';

import { fetchRawData } from '../utils/fetch';

const tournamentDataSources: TupleUnion<AddTournamentFormData['source']> = [
  'pokedata',
  'pokedata_url',
];

const addTournamentFormDataSchema = z.object({
  name: validators.tournamentName,
  source: z.union(
    tournamentDataSources.map((val) => z.literal(val)),
    'Invalid data source',
  ),
  data: z.string().min(1, 'Data must be at least 1 characters'),
  season: validators.season,
  format: validators.format,
}) satisfies ZodType<AddTournamentFormData>;

export const validateCreateTournamentData = (data: unknown) => {
  return addTournamentFormDataSchema.safeParse(data);
};

export const createTournamentWithAuth = async (
  tournamentData: AddTournamentFormData,
  options?: { strict?: boolean; signal?: AbortSignal },
) => {
  options?.signal?.throwIfAborted();
  await DBConnection.connect();
  options?.signal?.throwIfAborted();

  const tournamentRepo = new TournamentRepository();
  const processedData = { ...tournamentData };

  if (tournamentData.source === 'pokedata_url') {
    // Fetch pokedata from URL
    const response: unknown = options?.signal
      ? await fetchRawData(tournamentData.data, 3, options.signal)
      : await fetchRawData(tournamentData.data);

    processedData.data =
      typeof response === 'string' ? response : JSON.stringify(response);
    processedData.source = 'pokedata';
  }

  options?.signal?.throwIfAborted();
  const parser = TournamentParserFactory.getParser(
    processedData.source as 'pokedata',
  );
  const createData = await parser.parse(
    processedData,
    JSON.parse(processedData.data) as PokedataRawData[],
    options,
  );

  options?.signal?.throwIfAborted();
  const tournament = await tournamentRepo.create(createData);
  return tournament;
};

/** The Pokémon on the most tournament teams in a format */
export const getFormatUsage = async (
  format: string,
): Promise<GET_FORMAT_USAGE> => {
  await DBConnection.connect();
  const { tournaments, teams } =
    await new TournamentRepository().getTeamsOfFormat(format);
  const teamService = new TeamService();
  return {
    tournaments,
    teams: teams.length,
    pokemon: new MetagameService().topPokemon(
      teams.map((team) => teamService.parseTeam(team)),
    ),
  };
};

// Ranking a format parses all of its teams, so each ranking is kept for an
// hour: tournaments imported meanwhile show up within the hour
const cachedFormatUsage = unstable_cache(
  (key: string) => getFormatUsage(key),
  ['format-usage'],
  { revalidate: 60 * 60 },
);

export const getCachedFormatUsage = (format: string) =>
  cachedFormatUsage(formatKey(format));
