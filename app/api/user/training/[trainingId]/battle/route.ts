import { NextRequest, NextResponse } from 'next/server';

import { verifyUserAuth } from '@/src/actions/auth';
import {
  createBattleForTraining,
  validateCreateBattleData,
} from '@/src/actions/battle';
import { baseErrorHandler } from '@/src/actions/error-handlers';
import { ErrorResponse } from '@/src/types/api';
import { POST_BATTLE } from '@/src/types/endpoints';
import { readJsonBody } from '@/src/utils/request';

export const POST = async (
  req: NextRequest,
  ctx: RouteContext<'/api/user/training/[trainingId]/battle'>,
): Promise<NextResponse<POST_BATTLE | ErrorResponse>> => {
  try {
    const { id: userId } = await verifyUserAuth(req);
    const { trainingId } = await ctx.params;
    const body = await readJsonBody(req);
    const validatedFields = validateCreateBattleData(body);

    if (!validatedFields.success) {
      return NextResponse.json(
        { message: 'Invalid input data' },
        { status: 400 },
      );
    }

    const battle = await createBattleForTraining(
      userId,
      trainingId,
      validatedFields.data,
    );
    console.log('Battle created successfully', battle);

    return NextResponse.json({ battle }, { status: 201 });
  } catch (error) {
    console.error('Failed to create battle', error);
    return baseErrorHandler(error, req);
  }
};
