import z, { ZodType } from 'zod';

import DBConnection from '@/src/db/DBConnection';
import TournamentRepository from '@/src/db/models/tournament';
import TournamentParserFactory, {
  PokedataRawData,
} from '@/src/services/pokemon/tournament';
import { TupleUnion } from '@/src/types';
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
