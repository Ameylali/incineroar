import { NextRequest, NextResponse } from 'next/server';

import {
  authenticateUser,
  signInDataSchema,
  UnauthorizedError,
} from '@/src/actions/auth';
import { ErrorResponse } from '@/src/types/api';
import { POST_AUTH } from '@/src/types/endpoints';

export const POST = async (
  req: NextRequest,
): Promise<NextResponse<POST_AUTH | ErrorResponse>> => {
  try {
    const body: unknown = await req.json();
    const credentials = signInDataSchema.safeParse(body);
    if (!credentials.success) {
      return NextResponse.json(
        { message: 'Missing or invalid username or password' },
        { status: 400 },
      );
    }
    const jwt = await authenticateUser(credentials.data);
    return NextResponse.json({ jwt });
  } catch (error) {
    console.error('Failed to authenticate credentials', error);
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 403 });
    }

    return NextResponse.json({ message: 'Unexpected error' }, { status: 500 });
  }
};
