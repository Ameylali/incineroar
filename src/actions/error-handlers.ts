import { NextRequest, NextResponse } from 'next/server';

import { TeamNotFoundError, TeamVersionNotFoundError } from '../db/models/team';
import { TournamentNotFoundError } from '../db/models/tournament';
import {
  BattleNotFoundError,
  TrainingNotFoundError,
  TrainingStorageExceededError,
} from '../db/models/training';
import {
  IncorrectPasswordError,
  UserNotFoundError,
  UserStorageLimitExceededError,
} from '../db/models/user';
import { ErrorResponse } from '../types/api';
import {
  DisallowedUrlError,
  InvalidJsonError,
  MissingDBConnectionError,
} from '../utils/errors';
import { UnauthenticatedError, UnauthorizedError } from './auth';

const notFoundMessage = (error: unknown) => {
  if (error instanceof TeamNotFoundError) return 'Team not found';
  if (error instanceof TeamVersionNotFoundError)
    return 'Team version not found';
  if (error instanceof TrainingNotFoundError) return 'Training not found';
  if (error instanceof BattleNotFoundError) return 'Battle not found';
  if (error instanceof TournamentNotFoundError) return 'Tournament not found';
};

export const baseErrorHandler = (
  error: unknown,
  _req: NextRequest,
): NextResponse<ErrorResponse> => {
  if (
    error instanceof DisallowedUrlError ||
    error instanceof InvalidJsonError
  ) {
    return NextResponse.json<ErrorResponse>(
      { message: error.message },
      { status: 400 },
    );
  }
  const notFound = notFoundMessage(error);
  if (notFound) {
    return NextResponse.json<ErrorResponse>(
      { message: notFound },
      { status: 404 },
    );
  }
  if (error instanceof UnauthenticatedError) {
    return NextResponse.json<ErrorResponse>(
      { message: 'User not authenticaded' },
      {
        status: 401,
      },
    );
  }
  if (error instanceof IncorrectPasswordError) {
    return NextResponse.json<ErrorResponse>(
      { message: error.message },
      { status: 403 },
    );
  }
  if (error instanceof UnauthorizedError) {
    return NextResponse.json<ErrorResponse>(
      { message: 'User not authorized' },
      {
        status: 403,
      },
    );
  }
  if (error instanceof MissingDBConnectionError) {
    return NextResponse.json<ErrorResponse>(
      { message: 'DB not available' },
      {
        status: 500,
      },
    );
  }
  if (error instanceof UserStorageLimitExceededError) {
    return NextResponse.json<ErrorResponse>(
      {
        message: `Limit of ${error.limit} exceeded.`,
      },
      { status: 507 },
    );
  }
  if (error instanceof TrainingStorageExceededError) {
    return NextResponse.json<ErrorResponse>(
      {
        message: `Limit of ${error.limit} exceeded.`,
      },
      { status: 507 },
    );
  }
  return NextResponse.json<ErrorResponse>(
    { message: 'Unexpected error' },
    {
      status: 500,
    },
  );
};

export const baseFormActionErrorHandler = <T>(
  error: unknown,
  data: T,
  defaultErrorMessage: string,
) => {
  if (
    error instanceof UserNotFoundError ||
    error instanceof UnauthorizedError
  ) {
    return {
      success: false,
      data: data,
      error: 'User not found',
    };
  }
  if (error instanceof DisallowedUrlError) {
    return {
      success: false,
      data,
      error: error.message,
    };
  }
  const notFound = notFoundMessage(error);
  if (notFound) {
    return {
      success: false,
      data,
      error: notFound,
    };
  }
  if (error instanceof MissingDBConnectionError) {
    return {
      success: false,
      data,
      error: 'DB not available',
    };
  }
  if (error instanceof UserStorageLimitExceededError) {
    return {
      success: false,
      data,
      error: `Can not create, exceeded limit of ${error.limit}`,
    };
  }
  if (error instanceof TrainingStorageExceededError) {
    return {
      success: false,
      data,
      error: `Can not create, exceeded limit of ${error.limit}`,
    };
  }
  return {
    success: false,
    data: data,
    error: defaultErrorMessage,
  };
};
