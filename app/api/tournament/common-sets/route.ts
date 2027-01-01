import { unstable_cache } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';
import z from 'zod';

import { verifyUserAuth } from '@/src/actions/auth';
import { baseErrorHandler } from '@/src/actions/error-handlers';
import DBConnection from '@/src/db/DBConnection';
import TournamentRepository from '@/src/db/models/tournament';
import MetagameService from '@/src/services/pokemon/metagame';
import TeamService from '@/src/services/pokemon/team';
import { formatKey } from '@/src/services/pokemon/tournament-format';
import { ErrorResponse } from '@/src/types/api';
import { GET_COMMON_SETS } from '@/src/types/endpoints';
import { TOURNAMENTS_CACHE_TAG } from '@/src/utils/tournament-cache';
import { validators } from '@/src/utils/validators';

const commonSetsQuerySchema = z.object({ format: validators.format });

// Enough for the rivals of most battles, at about half a kilobyte each
const TOP = 150;

// Like the usage ranking, kept for an hour or until tournaments change
const cachedCommonSets = unstable_cache(
  async (key: string): Promise<GET_COMMON_SETS> => {
    const { tournaments, teams } =
      await new TournamentRepository().getTeamsOfFormat(key);
    const teamService = new TeamService();
    return {
      tournaments,
      teams: teams.length,
      sets: new MetagameService({ top: TOP }).commonSets(
        teams.map((team) => teamService.parseTeam(team)),
      ),
    };
  },
  ['format-common-sets'],
  { revalidate: 60 * 60, tags: [TOURNAMENTS_CACHE_TAG] },
);

export const GET = async (
  req: NextRequest,
): Promise<NextResponse<GET_COMMON_SETS | ErrorResponse>> => {
  try {
    await DBConnection.connect();
    await verifyUserAuth(req);

    const query = commonSetsQuerySchema.safeParse(
      Object.fromEntries(req.nextUrl.searchParams),
    );
    if (!query.success) {
      return NextResponse.json({ message: 'Invalid format' }, { status: 400 });
    }

    return NextResponse.json(
      await cachedCommonSets(formatKey(query.data.format)),
    );
  } catch (error) {
    console.error('Failed to get the common sets of a format', error);
    return baseErrorHandler(error, req);
  }
};
