import { NextRequest, NextResponse } from 'next/server';

import { baseErrorHandler } from '@/src/actions/error-handlers';
import { importTournamentData } from '@/src/actions/scrap';
import { TournamentImportInProgressError } from '@/src/db/tournament-import-lock';
import { ErrorResponse } from '@/src/types/api';
import { GET_IMPORT_TOURNAMENT } from '@/src/types/endpoints';
import { expireTournamentReads } from '@/src/utils/tournament-cache';

export const maxDuration = 300;

// Vercel runs no more code once maxDuration ends, so the import stops early
// enough to finish its current step and release the lock.
const cleanupMs = 30_000;

const cancelBeforeTimeLimit = (request: AbortSignal) => {
  const controller = new AbortController();
  const timer = setTimeout(
    () =>
      controller.abort(
        new Error(
          `Stopped ${cleanupMs / 1000} seconds before the ${maxDuration}-second time limit`,
        ),
      ),
    maxDuration * 1000 - cleanupMs,
  );
  const onSigterm = () =>
    controller.abort(new Error('Stopped because the server is shutting down'));
  process.once('SIGTERM', onSigterm);
  return {
    signal: AbortSignal.any([request, controller.signal]),
    dispose: () => {
      clearTimeout(timer);
      process.off('SIGTERM', onSigterm);
    },
  };
};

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

  const { signal, dispose } = cancelBeforeTimeLimit(req.signal);
  try {
    const tournaments = await importTournamentData({ signal });

    return NextResponse.json({
      message: `Imported ${tournaments.length} tournaments`,
    });
  } catch (error) {
    if (signal.aborted) {
      console.warn('Tournament import stopped', signal.reason);
      return NextResponse.json(
        {
          message:
            'Tournament import stopped before it finished; run it again to continue',
        },
        { status: 503 },
      );
    }
    console.error('Tournament import failed', error);
    if (error instanceof TournamentImportInProgressError) {
      return NextResponse.json({ message: error.message }, { status: 409 });
    }
    return baseErrorHandler(error, req);
  } finally {
    dispose();
    // A stopped or failed import may have saved some tournaments
    expireTournamentReads();
  }
};
