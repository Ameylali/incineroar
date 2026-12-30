import { NextRequest, NextResponse } from 'next/server';

import {
  changePasswordDataSchema,
  changePasswordForUser,
} from '@/src/actions/account';
import { verifyUserAuth } from '@/src/actions/auth';
import { baseErrorHandler } from '@/src/actions/error-handlers';
import { ErrorResponse } from '@/src/types/api';
import { PUT_PASSWORD } from '@/src/types/endpoints';
import { readJsonBody } from '@/src/utils/request';

export const PUT = async (
  req: NextRequest,
): Promise<NextResponse<PUT_PASSWORD | ErrorResponse>> => {
  try {
    const user = await verifyUserAuth(req);
    const validatedFields = changePasswordDataSchema.safeParse(
      await readJsonBody(req),
    );
    if (!validatedFields.success) {
      return NextResponse.json(
        { message: 'Invalid input data' },
        { status: 400 },
      );
    }

    // the old token stops working, so the client needs this one
    const jwt = await changePasswordForUser(user, validatedFields.data);
    return NextResponse.json({ jwt });
  } catch (error) {
    console.error('Failed to change password', error);
    return baseErrorHandler(error, req);
  }
};
