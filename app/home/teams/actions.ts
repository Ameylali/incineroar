'use server';

import { decode } from '@razr/formdata';
import z, { ZodType } from 'zod';

import { verifyUserAuth } from '@/src/actions/auth';
import { baseFormActionErrorHandler } from '@/src/actions/error-handlers';
import {
  createTeamDataSchema,
  createTeamForUser,
  validateCreateTeamData,
} from '@/src/actions/team';
import DBConnection from '@/src/db/DBConnection';
import UserRepository from '@/src/db/models/user';
import {
  CreateTeamData,
  RestoreTeamVersionData,
  UpdateTeamData,
} from '@/src/types/api';
import { FormActionState } from '@/src/types/form';

export type CreateTeamActionState = FormActionState<CreateTeamData>;

export const createTeam = async (
  _initialState: CreateTeamActionState,
  formData: FormData,
): Promise<CreateTeamActionState> => {
  const rawData = decode(formData) as unknown as CreateTeamData;
  rawData.tags = rawData.tags ?? [];
  rawData.season = Number(rawData.season ?? 0);

  const validatedFields = validateCreateTeamData(rawData);

  if (!validatedFields.success) {
    return {
      success: false,
      data: JSON.parse(JSON.stringify(rawData)) as CreateTeamData,
      errors: z.treeifyError(validatedFields.error).properties,
    };
  }

  try {
    const { id: userId } = await verifyUserAuth();
    const team = await createTeamForUser(userId, validatedFields.data);
    console.log('Team created successfully', team);
  } catch (error) {
    console.error('Failed to create team', error);
    return baseFormActionErrorHandler(
      error,
      validatedFields.data,
      'Could not import team. Try again later',
    );
  }

  return {
    success: true,
  };
};

export type UpdateTeamActionState = FormActionState<UpdateTeamData>;

const updateTeamDataSchema = createTeamDataSchema.extend({
  id: z.string().trim().min(1, 'Invalid team ID'),
  newVersion: z.boolean().optional(),
}) satisfies ZodType<UpdateTeamData>;

export const updateTeam = async (
  _initialState: UpdateTeamActionState,
  formData: FormData,
): Promise<UpdateTeamActionState> => {
  const rawData = decode(formData) as unknown as UpdateTeamData;
  rawData.tags = rawData.tags ?? [];
  rawData.season = Number(rawData.season ?? 0);
  // FormData sends booleans as text
  rawData.newVersion = String(rawData.newVersion ?? true) !== 'false';

  const validatedFields = updateTeamDataSchema.safeParse(rawData);

  if (!validatedFields.success) {
    return {
      success: false,
      data: JSON.parse(JSON.stringify(rawData)) as UpdateTeamData,
      errors: z.treeifyError(validatedFields.error).properties,
    };
  }

  try {
    await DBConnection.connect();
    const { id: userId } = await verifyUserAuth();

    const userRepo = new UserRepository();
    const { id, newVersion, ...data } = validatedFields.data;
    await userRepo.updateTeam(userId, id, data, { newVersion });
    console.log(`Team ${id} updated succesfully`, data);
  } catch (error) {
    console.error('Failed to update team', error);
    return baseFormActionErrorHandler(
      error,
      validatedFields.data,
      'Could not update team. Try again later',
    );
  }

  return {
    success: true,
  };
};

export type RestoreTeamVersionActionState =
  FormActionState<RestoreTeamVersionData>;

const restoreTeamVersionSchema = z.object({
  id: z.string().trim().min(1, 'Invalid team ID').max(50, 'Invalid team ID'),
  version: z.number().int('Invalid version').min(1, 'Invalid version'),
}) satisfies ZodType<RestoreTeamVersionData>;

export const restoreTeamVersion = async (
  data: RestoreTeamVersionData,
): Promise<RestoreTeamVersionActionState> => {
  const validatedFields = restoreTeamVersionSchema.safeParse(data);

  if (!validatedFields.success) {
    return {
      success: false,
      data: JSON.parse(JSON.stringify(data ?? {})) as RestoreTeamVersionData,
      errors: z.treeifyError(validatedFields.error).properties,
    };
  }

  try {
    await DBConnection.connect();
    const { id: userId } = await verifyUserAuth();

    const { id, version } = validatedFields.data;
    await new UserRepository().restoreTeamVersion(userId, id, version);
    console.log(`Team ${id} restored to version ${version}`);
  } catch (error) {
    console.error('Failed to restore team version', error);
    return baseFormActionErrorHandler(
      error,
      validatedFields.data,
      'Could not restore this version. Try again later',
    );
  }

  return {
    success: true,
  };
};
