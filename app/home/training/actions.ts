'use server';

import { decode } from '@razr/formdata';
import z, { ZodType } from 'zod';

import { verifyUserAuth } from '@/src/actions/auth';
import { battleSchema } from '@/src/actions/battle';
import { baseFormActionErrorHandler } from '@/src/actions/error-handlers';
import {
  addTrainingFormDataSchema,
  createTrainingForUser,
  validateCreateTrainingData,
} from '@/src/actions/training';
import {
  MAX_BATTLE_FORMAT_LENGTH,
  MAX_BATTLE_LOG_LENGTH,
  MAX_BATTLE_NAME_LENGTH,
  MAX_BATTLE_NOTES_LENGTH,
  MAX_BATTLES_PER_IMPORT,
} from '@/src/constants/training-limits';
import DBConnection from '@/src/db/DBConnection';
import { TeamVersionNotFoundError } from '@/src/db/models/team';
import { TrainingStorageExceededError } from '@/src/db/models/training';
import UserRepository from '@/src/db/models/user';
import BattleParserFactory, {
  BattleMetadata,
} from '@/src/services/pokemon/battle';
import { CalcNamesFactory } from '@/src/services/pokemon/calc-names';
import { TupleUnion } from '@/src/types';
import { Team } from '@/src/types/api';
import {
  AddTrainingFormData,
  BattleDataSource,
  EditBattleFormData,
  EditTrainingFormData,
  FormActionState,
  ImportBattlesFormData,
} from '@/src/types/form';

export type AddTrainingActionState = FormActionState<AddTrainingFormData>;

export const createTraining = async (
  _state: AddTrainingActionState,
  formData: FormData,
): Promise<AddTrainingActionState> => {
  const rawData = {
    name: formData.get('name') as string,
    season: formData.get('season') ? Number(formData.get('season')) : undefined,
    format: (formData.get('format') as string) ?? undefined,
    teamId: (formData.get('teamId') as string) ?? undefined,
    description: formData.get('description') as string,
  };

  const validatedFields = validateCreateTrainingData(rawData);

  if (!validatedFields.success) {
    return {
      success: false,
      data: rawData,
      errors: z.treeifyError(validatedFields.error).properties,
    };
  }

  try {
    const { id: userId } = await verifyUserAuth();
    const training = await createTrainingForUser(userId, validatedFields.data);
    console.log('Training created successfully', training);
  } catch (error) {
    return baseFormActionErrorHandler<AddTrainingFormData>(
      error,
      validatedFields.data,
      'Unexpected error',
    );
  }

  return { success: true };
};

export type EditTrainingActionState = FormActionState<EditTrainingFormData>;

const updateTrainingFormDataSchema = addTrainingFormDataSchema.extend({
  id: z.string().trim().min(1, 'Invalid trianing ID'),
}) satisfies ZodType<EditTrainingFormData>;

export const editTraining = async (
  _state: EditTrainingActionState,
  formData: FormData,
): Promise<EditTrainingActionState> => {
  const rawData = {
    id: formData.get('id') as string,
    name: formData.get('name') as string,
    season: formData.get('season') ? Number(formData.get('season')) : undefined,
    format: (formData.get('format') as string) ?? undefined,
    teamId: (formData.get('teamId') as string) ?? undefined,
    description: formData.get('description') as string,
  };

  const validatedFields = updateTrainingFormDataSchema.safeParse(rawData);

  if (!validatedFields.success) {
    return {
      success: false,
      data: rawData,
      errors: z.treeifyError(validatedFields.error).properties,
    };
  }

  try {
    await DBConnection.connect();
    const { id: userId } = await verifyUserAuth();

    const userRepo = new UserRepository();
    let team: Team | undefined = undefined;
    if (validatedFields.data.teamId) {
      team = await userRepo.getTeamById(userId, validatedFields.data.teamId);
    }
    const updateData = {
      ...validatedFields.data,
      id: undefined,
      team,
    };
    const training = await userRepo.updateTraining(
      userId,
      validatedFields.data.id,
      updateData,
    );

    console.log('Training updated successfully', training);
  } catch (error) {
    return baseFormActionErrorHandler<EditTrainingFormData>(
      error,
      validatedFields.data,
      'Unexpected error',
    );
  }

  return { success: true };
};

export type EditBattleFormActionState = FormActionState<EditBattleFormData>;

const battleFormDataSchema = battleSchema.extend({
  id: z.string().min(1, 'Invalid id').max(50, 'Invalid id'),
  trainingId: z.string().min(1, 'Invalid id').max(50, 'Invalid id'),
  teamId: z.string().min(1, 'Invalid id').max(50, 'Invalid id').optional(),
  teamVersion: z.number().int().min(1, 'Invalid version').optional(),
  season: z
    .number()
    .min(2008)
    .max(new Date().getFullYear() + 1)
    .optional(),
  format: z
    .string()
    .max(
      MAX_BATTLE_FORMAT_LENGTH,
      `Format must be at most ${MAX_BATTLE_FORMAT_LENGTH} characters`,
    )
    .optional(),
}) satisfies ZodType<EditBattleFormData>;

export const editBattle = async (
  _state: EditBattleFormActionState,
  formData: FormData,
): Promise<EditBattleFormActionState> => {
  const rawData = decode(formData) as unknown as EditBattleFormData;
  rawData.season = rawData?.season ? Number(rawData.season) : undefined;
  rawData.teamVersion = rawData.teamVersion
    ? Number(rawData.teamVersion)
    : undefined;
  rawData.turns = rawData.turns ?? [];
  rawData?.turns.forEach((turn) => {
    if (!turn) return;
    turn.index = Number(turn.index);
    turn.actions?.forEach((action) => {
      if (!action) return;
      action.index = Number(action.index);
      if (!action.targets) {
        action.targets = [];
      }
    });
  });
  const validatedFields = battleFormDataSchema.safeParse(rawData);

  if (!validatedFields.success) {
    return {
      success: false,
      data: JSON.parse(JSON.stringify(rawData)) as EditBattleFormData,
      errors: z.treeifyError(validatedFields.error).properties,
    };
  }

  try {
    await DBConnection.connect();

    const userRepo = new UserRepository();
    const { id: userId } = await verifyUserAuth();
    const {
      id: battleId,
      trainingId,
      teamId,
      teamVersion,
      ...updateData
    } = validatedFields.data;
    let team: Team | null = null;
    if (teamId) {
      team = await userRepo.getTeamById(userId, teamId);
      if (teamVersion !== undefined && teamVersion > team.version) {
        throw new TeamVersionNotFoundError(teamId, teamVersion);
      }
    }

    const updatedBattle = await userRepo.updateBattle(
      userId,
      trainingId,
      battleId,
      {
        team,
        teamVersion: team ? teamVersion : undefined,
        ...updateData,
      },
    );
    console.log('Updated battle', updatedBattle);
  } catch (error) {
    console.error('Faild to update battle', error);
    return baseFormActionErrorHandler<EditBattleFormData>(
      error,
      validatedFields.data,
      'Unexpected error',
    );
  }

  return { success: true };
};

export const createBattle = async (trainingId: string) => {
  try {
    await DBConnection.connect();

    const userRepo = new UserRepository();
    const { id: userId } = await verifyUserAuth();
    const battle = await userRepo.addNewBattle(userId, trainingId, {
      name: `Battle on ${new Date().toLocaleDateString()}`,
      notes: '',
      turns: [],
    });
    console.log(`Successfully created battle`, battle);
    return { battle };
  } catch (error) {
    if (error instanceof TrainingStorageExceededError) {
      return {
        battle: null,
        message: `Can not create. Exceeded limit of battles: ${error.limit}`,
      };
    }
    console.error('Error creating battle', error);
    return { battle: null, message: 'Error creating battle. Try again' };
  }
};

export type ImportBattlesFormActionState =
  FormActionState<ImportBattlesFormData>;

const dataSources: TupleUnion<BattleDataSource> = ['showdown-sim-protocol'];
const playerOptions: TupleUnion<
  Exclude<ImportBattlesFormData['battles'][0]['playerTag'], undefined>
> = ['p1', 'p2', 'p3', 'p4'];

const importBattlesFormDataSchema = z.object({
  trainingId: z.string().min(1, 'Invalid id').max(50, 'Invalid id'),
  source: z.union(
    dataSources.map((val) => z.literal(val)),
    'Invalid source',
  ),
  battles: z
    .array(
      z.object({
        name: z
          .string()
          .min(1, 'At leat 1 character')
          .max(
            MAX_BATTLE_NAME_LENGTH,
            `At most ${MAX_BATTLE_NAME_LENGTH} characters`,
          ),
        data: z
          .string()
          .min(1, 'At leat 1 character')
          .max(
            MAX_BATTLE_LOG_LENGTH,
            `At most ${MAX_BATTLE_LOG_LENGTH} characters`,
          ),
        playerTag: z.union(playerOptions.map((p) => z.literal(p))).optional(),
        notes: z
          .string()
          .max(
            MAX_BATTLE_NOTES_LENGTH,
            `At most ${MAX_BATTLE_NOTES_LENGTH} characters`,
          )
          .optional(),
      }),
    )
    .max(
      MAX_BATTLES_PER_IMPORT,
      `Import at most ${MAX_BATTLES_PER_IMPORT} battles at a time`,
    ),
}) satisfies ZodType<ImportBattlesFormData>;

export const importBattles = async (
  _state: ImportBattlesFormActionState,
  formData: FormData,
): Promise<ImportBattlesFormActionState> => {
  const rawData = decode(formData) as unknown as ImportBattlesFormData;

  const validatedFields = importBattlesFormDataSchema.safeParse(rawData);
  if (!validatedFields.success) {
    return {
      success: false,
      data: JSON.parse(JSON.stringify(rawData)) as ImportBattlesFormData,
      errors: z.treeifyError(validatedFields.error).properties,
    };
  }

  try {
    await DBConnection.connect();
    const { id: userId } = await verifyUserAuth();

    const userRepo = new UserRepository();
    const parser = BattleParserFactory.getParser(
      validatedFields.data.source,
      // every Champions move, item and ability is in Gen 9
      CalcNamesFactory.forGeneration(9),
    );
    const trainingId = validatedFields.data.trainingId;
    const battles = validatedFields.data.battles.map((battle) => {
      console.log('battle playerTag', battle.playerTag);
      const battleMetadata: BattleMetadata = {
        name: battle.name,
        notes: battle.notes ?? '',
        playerTag: battle.playerTag ?? 'p1',
      };
      return parser.parse(battleMetadata, battle.data);
    });
    await userRepo.addNewBattles(userId, trainingId, battles);
    console.log('Successfully imported battles');
  } catch (error) {
    console.error('Failed to import battles', error);
    return baseFormActionErrorHandler<ImportBattlesFormData>(
      error,
      validatedFields.data,
      'Unexpected error',
    );
  }
  return {
    success: true,
  };
};
