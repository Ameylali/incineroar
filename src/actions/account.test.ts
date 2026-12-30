import { z } from 'zod';

import { changePasswordDataSchema, changePasswordForUser } from './account';

const mockChangePassword = jest.fn();
jest.mock('../db/DBConnection', () => ({
  __esModule: true,
  default: { connect: jest.fn() },
}));
jest.mock('../db/models/user', () => ({
  __esModule: true,
  default: class {
    changePassword = mockChangePassword;
  },
}));
jest.mock('../services/auth', () => ({
  __esModule: true,
  default: class {
    createUserJwt = (user: { id: string }, stamp: string) =>
      Promise.resolve(`token of ${user.id} with ${stamp}`);
  },
}));

const errorsOf = (data: unknown) => {
  const result = changePasswordDataSchema.safeParse(data);
  return result.success ? undefined : z.treeifyError(result.error).properties;
};

describe('changePasswordDataSchema', () => {
  it('accepts a new password that follows the sign-up rules', () => {
    expect(
      errorsOf({ currentPassword: 'seeded', newPassword: 'a-new-one' }),
    ).toBeUndefined();
  });

  it.each([
    ['too short', '12345', 'Password must be at least 6 characters'],
    ['too long', 'x'.repeat(26), 'Password must be at most 25 characters'],
    [
      'the current one',
      'old-secret',
      'Use a password different from the current one',
    ],
  ])('rejects a new password that is %s', (_case, newPassword, message) => {
    expect(
      errorsOf({ currentPassword: 'old-secret', newPassword })?.newPassword,
    ).toEqual({ errors: [message] });
  });

  it('requires the current password', () => {
    expect(
      errorsOf({ currentPassword: '', newPassword: 'a-new-one' })
        ?.currentPassword,
    ).toEqual({ errors: ['Please input your current password'] });
  });
});

describe('changePasswordForUser', () => {
  it('changes the password of that user only, and signs them in again', async () => {
    const data = { currentPassword: 'old-secret', newPassword: 'new-secret' };
    mockChangePassword.mockResolvedValue('new-stamp');

    const jwt = await changePasswordForUser(
      { id: 'user-1', username: 'hilda', role: 'user' },
      data,
    );

    expect(mockChangePassword).toHaveBeenCalledWith('user-1', data);
    expect(jwt).toBe('token of user-1 with new-stamp');
  });
});
