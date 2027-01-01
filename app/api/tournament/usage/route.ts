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
import { GET_FORMAT_USAGE } from '@/src/types/endpoints';
import { TOURNAMENTS_CACHE_TAG } from '@/src/utils/tournament-cache';
import { validators } from '@/src/utils/validators';

const usageQuerySchema = z.object({ format: validators.format });

// Ranking a format parses all of its teams, so each ranking is kept for an
// hour, or until tournaments are added or deleted
const cachedFormatUsage = unstable_cache(
  async (key: string): Promise<GET_FORMAT_USAGE> => {
    const { tournaments, teams } =
      await new TournamentRepository().getTeamsOfFormat(key);
    const teamService = new TeamService();
    return {
      tournaments,
      teams: teams.length,
      pokemon: new MetagameService().topPokemon(
        teams.map((team) => teamService.parseTeam(team)),
      ),
    };
  },
  ['format-usage'],
  { revalidate: 60 * 60, tags: [TOURNAMENTS_CACHE_TAG] },
);

export const GET = async (
  req: NextRequest,
): Promise<NextResponse<GET_FORMAT_USAGE | ErrorResponse>> => {
  try {
    await DBConnection.connect();
    await verifyUserAuth(req);

    const query = usageQuerySchema.safeParse(
      Object.fromEntries(req.nextUrl.searchParams),
    );
    if (!query.success) {
      return NextResponse.json({ message: 'Invalid format' }, { status: 400 });
    }

    return NextResponse.json(
      await cachedFormatUsage(formatKey(query.data.format)),
    );
  } catch (error) {
    console.error('Failed to get the usage of a format', error);
    return baseErrorHandler(error, req);
  }
};
