'use server';

import { z } from 'zod';

import {
  changePasswordDataSchema,
  changePasswordForUser,
} from '@/src/actions/account';
import { setSessionCookie, verifyUserAuth } from '@/src/actions/auth';
import { baseFormActionErrorHandler } from '@/src/actions/error-handlers';
import { IncorrectPasswordError } from '@/src/db/models/user';
import { ChangePasswordData } from '@/src/types/api';
import { FormActionState } from '@/src/types/form';

export type ChangePasswordActionState = FormActionState<ChangePasswordData>;

// passwords are never sent back to the browser
const EMPTY_DATA: ChangePasswordData = { currentPassword: '', newPassword: '' };

export const changePassword = async (
  _initialState: ChangePasswordActionState,
  formData: FormData,
): Promise<ChangePasswordActionState> => {
  const validatedFields = changePasswordDataSchema.safeParse({
    currentPassword: formData.get('currentPassword'),
    newPassword: formData.get('newPassword'),
  });

  if (!validatedFields.success) {
    return {
      success: false,
      data: EMPTY_DATA,
      errors: z.treeifyError(validatedFields.error).properties,
    };
  }

  try {
    const user = await verifyUserAuth();
    await setSessionCookie(
      await changePasswordForUser(user, validatedFields.data),
    );
  } catch (error) {
    console.error('Failed to change password', error);
    if (error instanceof IncorrectPasswordError) {
      return {
        success: false,
        data: EMPTY_DATA,
        errors: { currentPassword: { errors: [error.message] } },
      };
    }
    return baseFormActionErrorHandler(
      error,
      EMPTY_DATA,
      'Could not change the password. Try again later',
    );
  }

  return { success: true };
};
