import { NextRequest, NextResponse } from 'next/server';

import { verifyUserAuth } from '@/src/actions/auth';
import { baseErrorHandler } from '@/src/actions/error-handlers';
import DBConnection from '@/src/db/DBConnection';
import UserRepository from '@/src/db/models/user';
import { TeamVersionService } from '@/src/services/pokemon/team-versions';
import { ErrorResponse } from '@/src/types/api';
import { GET_TEAM_VERSIONS } from '@/src/types/endpoints';

export const GET = async (
  req: NextRequest,
  ctx: RouteContext<'/api/user/team/[id]/versions'>,
): Promise<NextResponse<GET_TEAM_VERSIONS | ErrorResponse>> => {
  try {
    await DBConnection.connect();
    const userRepo = new UserRepository();

    const { id: userId } = await verifyUserAuth(req);
    const { id: teamId } = await ctx.params;
    const { versions, results } = await userRepo.getTeamVersions(
      userId,
      teamId,
    );

    return NextResponse.json({
      versions: new TeamVersionService().summarize(versions, results),
    });
  } catch (error) {
    console.error(`Failed to get team versions`, error);
    return baseErrorHandler(error, req);
  }
};
