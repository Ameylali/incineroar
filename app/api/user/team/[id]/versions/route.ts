import { NextRequest, NextResponse } from 'next/server';

import { verifyUserAuth } from '@/src/actions/auth';
import { baseErrorHandler } from '@/src/actions/error-handlers';
import { saveTeamVersionSchema } from '@/src/actions/team';
import DBConnection from '@/src/db/DBConnection';
import UserRepository from '@/src/db/models/user';
import { TeamVersionService } from '@/src/services/pokemon/team-versions';
import { ErrorResponse } from '@/src/types/api';
import { GET_TEAM_VERSIONS, POST_TEAM_VERSION } from '@/src/types/endpoints';
import { readJsonBody } from '@/src/utils/request';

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

/** Makes a paste the current one, keeping the saved one as a version */
export const POST = async (
  req: NextRequest,
  ctx: RouteContext<'/api/user/team/[id]/versions'>,
): Promise<NextResponse<POST_TEAM_VERSION | ErrorResponse>> => {
  try {
    await DBConnection.connect();
    const { id: userId } = await verifyUserAuth(req);
    const validatedFields = saveTeamVersionSchema.safeParse(
      await readJsonBody(req),
    );
    if (!validatedFields.success) {
      return NextResponse.json(
        { message: 'Invalid input data' },
        { status: 400 },
      );
    }

    const { id: teamId } = await ctx.params;
    const team = await new UserRepository().updateTeam(
      userId,
      teamId,
      validatedFields.data,
      { newVersion: true },
    );
    console.log(`Team ${teamId} saved as version ${team.version}`);

    return NextResponse.json({ team });
  } catch (error) {
    console.error('Failed to save team version', error);
    return baseErrorHandler(error, req);
  }
};
