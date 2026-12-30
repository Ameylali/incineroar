import { z, ZodType } from 'zod';

import DBConnection from '@/src/db/DBConnection';
import UserRepository from '@/src/db/models/user';
import AuthService from '@/src/services/auth';
import { ChangePasswordData, UnsensitiveUserData } from '@/src/types/api';
import { validators } from '@/src/utils/validators';

export const changePasswordDataSchema = z
  .object({
    currentPassword: z
      .string()
      .min(1, 'Please input your current password')
      .max(200),
    newPassword: validators.password,
  })
  .refine(
    ({ currentPassword, newPassword }) => currentPassword !== newPassword,
    {
      message: 'Use a password different from the current one',
      path: ['newPassword'],
    },
  ) satisfies ZodType<ChangePasswordData>;

/**
 * Changes the password, which ends every session of the account, and returns
 * a token that keeps the caller signed in.
 */
export const changePasswordForUser = async (
  user: UnsensitiveUserData,
  data: ChangePasswordData,
) => {
  await DBConnection.connect();
  const stamp = await new UserRepository().changePassword(user.id, data);
  return new AuthService().createUserJwt(user, stamp);
};
