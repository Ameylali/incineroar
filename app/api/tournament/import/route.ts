import { NextRequest, NextResponse } from 'next/server';

import { baseErrorHandler } from '@/src/actions/error-handlers';
import { importTournamentData } from '@/src/actions/scrap';
import { TournamentImportInProgressError } from '@/src/db/tournament-import-lock';
import { ErrorResponse } from '@/src/types/api';
import { GET_IMPORT_TOURNAMENT } from '@/src/types/endpoints';

export const maxDuration = 300;

export const GET = async (
  req: NextRequest,
): Promise<NextResponse<GET_IMPORT_TOURNAMENT | ErrorResponse>> => {
  const authHeader = req.headers.get('authorization');
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json(
      { message: 'Unauthorized' },
      {
        status: 401,
      },
    );
  }

  try {
    const tournaments = await importTournamentData({
      aiGatewayToken: req.headers.get('x-vercel-oidc-token') ?? undefined,
    });

    return NextResponse.json({
      message: `Imported ${tournaments.length} tournaments`,
    });
  } catch (error) {
    console.error('Tournament import failed', error);
    if (error instanceof TournamentImportInProgressError) {
      return NextResponse.json({ message: error.message }, { status: 409 });
    }
    return baseErrorHandler(error, req);
  }
};
