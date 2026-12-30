import { z, ZodType } from 'zod';

import DBConnection from '@/src/db/DBConnection';
import UserRepository from '@/src/db/models/user';
import { ChangePasswordData } from '@/src/types/api';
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

export const changePasswordForUser = async (
  userId: string,
  data: ChangePasswordData,
) => {
  await DBConnection.connect();
  await new UserRepository().changePassword(userId, data);
};
