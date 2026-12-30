import { NextRequest, NextResponse } from 'next/server';

import {
  changePasswordDataSchema,
  changePasswordForUser,
} from '@/src/actions/account';
import { verifyUserAuth } from '@/src/actions/auth';
import { baseErrorHandler } from '@/src/actions/error-handlers';
import { ErrorResponse } from '@/src/types/api';
import { readJsonBody } from '@/src/utils/request';

export const PUT = async (
  req: NextRequest,
): Promise<NextResponse<void | ErrorResponse>> => {
  try {
    const { id } = await verifyUserAuth(req);
    const validatedFields = changePasswordDataSchema.safeParse(
      await readJsonBody(req),
    );
    if (!validatedFields.success) {
      return NextResponse.json(
        { message: 'Invalid input data' },
        { status: 400 },
      );
    }

    await changePasswordForUser(id, validatedFields.data);
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    console.error('Failed to change password', error);
    return baseErrorHandler(error, req);
  }
};
