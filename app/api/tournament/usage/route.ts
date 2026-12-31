import { NextRequest, NextResponse } from 'next/server';
import z from 'zod';

import { verifyUserAuth } from '@/src/actions/auth';
import { baseErrorHandler } from '@/src/actions/error-handlers';
import { getCachedFormatUsage } from '@/src/actions/tournament';
import DBConnection from '@/src/db/DBConnection';
import { ErrorResponse } from '@/src/types/api';
import { GET_FORMAT_USAGE } from '@/src/types/endpoints';
import { validators } from '@/src/utils/validators';

const usageQuerySchema = z.object({ format: validators.format });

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

    return NextResponse.json(await getCachedFormatUsage(query.data.format));
  } catch (error) {
    console.error('Failed to get the usage of a format', error);
    return baseErrorHandler(error, req);
  }
};
