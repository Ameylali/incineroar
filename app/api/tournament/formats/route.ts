import { unstable_cache } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';

import { verifyUserAuth } from '@/src/actions/auth';
import { baseErrorHandler } from '@/src/actions/error-handlers';
import DBConnection from '@/src/db/DBConnection';
import TournamentRepository from '@/src/db/models/tournament';
import { ErrorResponse } from '@/src/types/api';
import { GET_TOURNAMENT_FORMATS } from '@/src/types/endpoints';
import { TOURNAMENTS_CACHE_TAG } from '@/src/utils/tournament-cache';

// Listing the formats reads every tournament, so the list is kept like each
// format's top 50
const cachedFormats = unstable_cache(
  async (): Promise<GET_TOURNAMENT_FORMATS> => ({
    formats: await new TournamentRepository().getFormats(),
  }),
  ['tournament-formats'],
  { revalidate: 60 * 60, tags: [TOURNAMENTS_CACHE_TAG] },
);

export const GET = async (
  req: NextRequest,
): Promise<NextResponse<GET_TOURNAMENT_FORMATS | ErrorResponse>> => {
  try {
    await DBConnection.connect();
    await verifyUserAuth(req);
    return NextResponse.json(await cachedFormats());
  } catch (error) {
    console.error('Failed to list the tournament formats', error);
    return baseErrorHandler(error, req);
  }
};
