import { NextRequest, NextResponse } from 'next/server';

import { verifyUserAuth } from '@/src/actions/auth';
import { baseErrorHandler } from '@/src/actions/error-handlers';
import { restoreTeamVersionSchema } from '@/src/actions/team';
import DBConnection from '@/src/db/DBConnection';
import UserRepository from '@/src/db/models/user';
import { ErrorResponse } from '@/src/types/api';
import { POST_TEAM_RESTORE } from '@/src/types/endpoints';
import { readJsonBody } from '@/src/utils/request';

/** Makes an earlier version's paste the current one, as a new version */
export const POST = async (
  req: NextRequest,
  ctx: RouteContext<'/api/user/team/[id]/restore'>,
): Promise<NextResponse<POST_TEAM_RESTORE | ErrorResponse>> => {
  try {
    await DBConnection.connect();
    const { id: userId } = await verifyUserAuth(req);
    const validatedFields = restoreTeamVersionSchema.safeParse(
      await readJsonBody(req),
    );
    if (!validatedFields.success) {
      return NextResponse.json(
        { message: 'Invalid input data' },
        { status: 400 },
      );
    }

    const { id: teamId } = await ctx.params;
    const { version } = validatedFields.data;
    const team = await new UserRepository().restoreTeamVersion(
      userId,
      teamId,
      version,
    );
    console.log(`Team ${teamId} restored to version ${version}`);

    return NextResponse.json({ team });
  } catch (error) {
    console.error('Failed to restore team version', error);
    return baseErrorHandler(error, req);
  }
};
