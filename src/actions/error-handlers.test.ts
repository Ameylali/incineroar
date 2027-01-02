/**
 * @jest-environment node
 */
import { NextRequest } from 'next/server';

import { TeamNotFoundError, TeamVersionNotFoundError } from '../db/models/team';
import { TournamentNotFoundError } from '../db/models/tournament';
import {
  BattleNotFoundError,
  TrainingNotFoundError,
  TrainingStorageExceededError,
} from '../db/models/training';
import {
  UserNotFoundError,
  UserStorageLimitExceededError,
} from '../db/models/user';
import {
  DisallowedUrlError,
  InvalidJsonError,
  MissingDBConnectionError,
} from '../utils/errors';
import { UnauthenticatedError, UnauthorizedError } from './auth';
import { baseErrorHandler, baseFormActionErrorHandler } from './error-handlers';

// the real module pulls in jose, which only ships ES modules
jest.mock('./auth', () => ({
  UnauthenticatedError: class UnauthenticatedError extends Error {},
  UnauthorizedError: class UnauthorizedError extends Error {},
}));

const req = new NextRequest('http://localhost/api/test');
const disallowedUrl = new DisallowedUrlError();

const named = <T extends { error: unknown }>(cases: T[]) =>
  cases.map((c) => ({
    ...c,
    name: c.error instanceof Error ? c.error.constructor.name : typeof c.error,
  }));

describe('baseErrorHandler', () => {
  it.each(
    named([
      { error: disallowedUrl, status: 400, message: disallowedUrl.message },
      {
        error: new InvalidJsonError(),
        status: 400,
        message: 'Invalid JSON data',
      },
      {
        error: new TeamNotFoundError('1'),
        status: 404,
        message: 'Team not found',
      },
      {
        error: new TeamVersionNotFoundError('1', 2),
        status: 404,
        message: 'Team version not found',
      },
      {
        error: new TrainingNotFoundError('1'),
        status: 404,
        message: 'Training not found',
      },
      {
        error: new BattleNotFoundError('1'),
        status: 404,
        message: 'Battle not found',
      },
      {
        error: new TournamentNotFoundError('1'),
        status: 404,
        message: 'Tournament not found',
      },
      {
        error: new UnauthenticatedError(),
        status: 401,
        message: 'User not authenticaded',
      },
      {
        error: new UnauthorizedError(),
        status: 403,
        message: 'User not authorized',
      },
      {
        error: new MissingDBConnectionError(),
        status: 500,
        message: 'DB not available',
      },
      {
        error: new UserStorageLimitExceededError('Create team', 30),
        status: 507,
        message: 'Limit of 30 exceeded.',
      },
      {
        error: new TrainingStorageExceededError(200),
        status: 507,
        message: 'Limit of 200 exceeded.',
      },
      {
        error: new Error('internal'),
        status: 500,
        message: 'Unexpected error',
      },
      { error: 'not an error', status: 500, message: 'Unexpected error' },
    ]),
  )('answers $status to $name', async ({ error, status, message }) => {
    const res = baseErrorHandler(error, req);

    expect(res.status).toBe(status);
    expect(await res.json()).toEqual({ message });
  });
});

describe('baseFormActionErrorHandler', () => {
  const data = { name: 'My team' };

  it.each(
    named([
      { error: new UserNotFoundError('1'), message: 'User not found' },
      { error: new UnauthorizedError(), message: 'User not found' },
      { error: disallowedUrl, message: disallowedUrl.message },
      { error: new TeamNotFoundError('1'), message: 'Team not found' },
      {
        error: new TeamVersionNotFoundError('1', 2),
        message: 'Team version not found',
      },
      { error: new TrainingNotFoundError('1'), message: 'Training not found' },
      { error: new BattleNotFoundError('1'), message: 'Battle not found' },
      {
        error: new TournamentNotFoundError('1'),
        message: 'Tournament not found',
      },
      { error: new MissingDBConnectionError(), message: 'DB not available' },
      {
        error: new UserStorageLimitExceededError('Create team', 30),
        message: 'Can not create, exceeded limit of 30',
      },
      {
        error: new TrainingStorageExceededError(200),
        message: 'Can not create, exceeded limit of 200',
      },
      { error: new Error('internal'), message: 'Failed to save' },
    ]),
  )(
    'reports "$message" for $name and keeps the form data',
    ({ error, message }) => {
      expect(baseFormActionErrorHandler(error, data, 'Failed to save')).toEqual(
        { success: false, data, error: message },
      );
    },
  );
});
