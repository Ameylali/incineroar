import z, { ZodType } from 'zod';

import {
  MAX_ACTION_TEXT_LENGTH,
  MAX_ACTIONS_PER_TURN,
  MAX_BATTLE_NAME_LENGTH,
  MAX_BATTLE_NOTES_LENGTH,
  MAX_TURNS_PER_BATTLE,
} from '@/src/constants/training-limits';
import DBConnection from '@/src/db/DBConnection';
import UserRepository from '@/src/db/models/user';
import { TupleUnion } from '@/src/types';
import { Action, Battle, CreateBattleData, Turn } from '@/src/types/api';

const actionTypes: TupleUnion<Action['type']> = [
  'move',
  'switch',
  'ability',
  'effect',
];
const playerTypes: TupleUnion<Exclude<Action['player'], undefined>> = [
  'p1',
  'p2',
  'p3',
  'p4',
];
const battleResults: TupleUnion<Exclude<Battle['result'], undefined>> = [
  'win',
  'loose',
  'tie',
];

const actionFormDataSchema = z.object({
  index: z.number(),
  player: z
    .union(
      playerTypes.map((val) => z.literal(val)),
      'Invalid player',
    )
    .optional(),
  type: z.union(
    actionTypes.map((val) => z.literal(val)),
    'Invalid action type',
  ),
  name: z
    .string()
    .max(
      MAX_ACTION_TEXT_LENGTH,
      `At most ${MAX_ACTION_TEXT_LENGTH} characters`,
    ),
  user: z
    .string()
    .max(
      MAX_ACTION_TEXT_LENGTH,
      `At most ${MAX_ACTION_TEXT_LENGTH} characters`,
    ),
  targets: z
    .array(z.string().max(50, 'At most 50 characters'))
    .max(10, 'At most 10 targets'),
}) satisfies ZodType<Action>;

const turnFormDataSchema = z.object({
  index: z.number(),
  actions: z
    .array(actionFormDataSchema)
    .max(MAX_ACTIONS_PER_TURN, `At most ${MAX_ACTIONS_PER_TURN} actions`),
}) satisfies ZodType<Turn>;

// Shared by the API and the battle editor, so both accept the same battles
export const battleSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'At least one character')
    .max(
      MAX_BATTLE_NAME_LENGTH,
      `At most ${MAX_BATTLE_NAME_LENGTH} characters`,
    ),
  result: z
    .union(
      battleResults.map((val) => z.literal(val)),
      'Invalid result',
    )
    .optional(),
  notes: z
    .string()
    .max(
      MAX_BATTLE_NOTES_LENGTH,
      `At most ${MAX_BATTLE_NOTES_LENGTH} characters`,
    ),
  turns: z
    .array(turnFormDataSchema)
    .max(MAX_TURNS_PER_BATTLE, `At most ${MAX_TURNS_PER_BATTLE} turns`),
}) satisfies ZodType<CreateBattleData>;

export const validateCreateBattleData = (data: unknown) => {
  return battleSchema.safeParse(data);
};

export const createBattleForTraining = async (
  userId: string,
  trainingId: string,
  battleData: CreateBattleData,
) => {
  await DBConnection.connect();

  const userRepo = new UserRepository();

  return await userRepo.addNewBattle(userId, trainingId, battleData);
};
