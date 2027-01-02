import { Model, models, Schema, Types } from 'mongoose';

import {
  MAX_TEAM_SHEET_MEMBERS,
  MAX_TEAM_SHEET_MOVES,
} from '@/src/constants/training-limits';
import { TupleUnion } from '@/src/types';
import {
  Action,
  Battle,
  CreateBattleData,
  CreateTrainingData,
  Team,
  TeamSheet,
  TeamSheetMember,
  TeamSheets,
  TeamVersionResults,
  Training,
  Turn,
} from '@/src/types/api';

import DBConnection from '../DBConnection';
import { CRUDRepository, orUndo } from '../repository';
import { TeamModelName } from './team';

export const TrainingModelName = 'Training';
export const BattleModelName = 'Battle';

const ActionTypeEnumList: TupleUnion<Action['type']> = [
  'move',
  'switch',
  'ability',
  'effect',
];

const PlayerEnumList: TupleUnion<Exclude<Action['player'], undefined>> = [
  'p1',
  'p2',
  'p3',
  'p4',
];

const ActionSchema = new Schema<Action>({
  index: { type: Number, required: true },
  type: {
    type: String,
    enum: ActionTypeEnumList,
  },
  user: { type: String },
  player: { type: String, enum: PlayerEnumList },
  targets: [{ type: String, required: true }],
  name: { type: String },
});

const TurnSchema = new Schema<Turn>({
  index: { type: Number, required: true },
  actions: [{ type: ActionSchema, required: true }],
});

const BattleResultEnumList: TupleUnion<Exclude<Battle['result'], undefined>> = [
  'win',
  'loose',
  'tie',
];

const TeamSheetSourceEnumList: TupleUnion<TeamSheet['source']> = [
  'team-preview',
  'open-team-sheet',
];

const TeamSheetMemberSchema = new Schema<TeamSheetMember>(
  {
    species: { type: String, required: true },
    item: { type: String },
    ability: { type: String },
    moves: {
      type: [String],
      default: undefined,
      validate: {
        validator: (moves: string[]) => moves.length <= MAX_TEAM_SHEET_MOVES,
        message: `A set has at most ${MAX_TEAM_SHEET_MOVES} moves`,
      },
    },
    nature: { type: String },
    teraType: { type: String },
    level: { type: Number },
  },
  { _id: false },
);

const TeamSheetSchema = new Schema<TeamSheet>(
  {
    source: { type: String, enum: TeamSheetSourceEnumList, required: true },
    members: {
      type: [TeamSheetMemberSchema],
      validate: {
        validator: (members: TeamSheetMember[]) =>
          members.length <= MAX_TEAM_SHEET_MEMBERS,
        message: `A team sheet has at most ${MAX_TEAM_SHEET_MEMBERS} Pokémon`,
      },
    },
  },
  { _id: false },
);

const TeamSheetsSchema = new Schema<TeamSheets>(
  {
    p1: { type: TeamSheetSchema },
    p2: { type: TeamSheetSchema },
  },
  { _id: false },
);

const BaseBattleFields = {
  team: { ref: TeamModelName, type: Schema.Types.ObjectId },
  season: { type: Number },
  format: { type: String },
};

export const BattleSchema = new Schema<Battle>(
  {
    name: { type: String, required: true },
    notes: { type: String },
    turns: [{ type: TurnSchema, required: true }],
    result: {
      type: String,
      enum: BattleResultEnumList,
    },
    ...BaseBattleFields,
    teamVersion: { type: Number, min: 1 },
    teamSheets: { type: TeamSheetsSchema },
  },
  {
    id: true,
    timestamps: true,
  },
);

BattleSchema.path('createdAt').get((val?: Date) => val?.toISOString?.());
BattleSchema.path('updatedAt').get((val?: Date) => val?.toISOString?.());

export type UpdateBattleData = Partial<Omit<Battle, 'team'>> & {
  team?: Team | null;
};

/**
 * What a reference to the team stores. Updates are given its id, not the
 * team: Mongoose 9 casts a populated team through our `toObject` options,
 * which leave its `_id` out
 */
const teamRef = (team: Team | null | undefined) => team && team.id;

export const TrainingSchema = new Schema<Training>(
  {
    name: { type: String, required: true },
    description: { type: String },
    isDefault: { type: Boolean, required: true },
    battles: [{ type: Schema.Types.ObjectId, ref: BattleModelName }],
    ...BaseBattleFields,
  },
  {
    id: true,
    timestamps: true,
  },
);

TrainingSchema.path('createdAt').get((val?: Date) => val?.toISOString?.());
TrainingSchema.path('updatedAt').get((val?: Date) => val?.toISOString?.());

export class BattleRepository implements CRUDRepository<Battle> {
  protected model: Model<Battle>;

  constructor() {
    this.model =
      (models[BattleModelName] as Model<Battle>) ||
      DBConnection.getConnection().model(BattleModelName, BattleSchema);
  }

  async updateById(
    id: string,
    { team, ...updateData }: UpdateBattleData,
  ): Promise<Battle> {
    const battle = await this.model.findByIdAndUpdate(
      id,
      { ...updateData, team: teamRef(team) },
      { returnDocument: 'after' },
    );
    if (!battle) {
      throw new BattleNotFoundError(id);
    }
    return battle.toObject();
  }

  async deleteById(id: string): Promise<void> {
    await this.model.findByIdAndDelete(id);
  }

  async getById(id: string): Promise<Battle> {
    const battle = await this.model.findById(id);
    if (!battle) {
      throw new BattleNotFoundError(id);
    }
    return battle.toObject();
  }

  async create(battle: CreateBattleData): Promise<Battle> {
    const createdBattle = await this.model.create({ ...battle });
    await createdBattle.populate('team');
    return createdBattle.toObject();
  }

  /** Creates all of the battles, or none of them. */
  async createMany(battles: CreateBattleData[]): Promise<Battle[]> {
    const documents = battles.map((battle) => new this.model({ ...battle }));
    await orUndo(
      // validates every battle before inserting any
      () => this.model.insertMany(documents),
      () => this.deleteMany(documents.map(({ id }) => id)),
    );
    await this.model.populate(documents, 'team');
    return documents.map((document) => document.toObject());
  }

  async deleteMany(ids: string[]): Promise<void> {
    await this.model.deleteMany({ _id: { $in: ids } });
  }

  /**
   * The record of each version of a team, in the given battles. Battles saved
   * before team versions count as version 1.
   */
  async getResultsByTeamVersion(
    ids: Types.ObjectId[],
    teamId: string,
  ): Promise<TeamVersionResults[]> {
    const count = (result: Battle['result']) => ({
      $sum: { $cond: [{ $eq: ['$result', result] }, 1, 0] },
    });
    return await this.model.aggregate<TeamVersionResults>([
      { $match: { _id: { $in: ids }, team: new Types.ObjectId(teamId) } },
      {
        $group: {
          _id: { $ifNull: ['$teamVersion', 1] },
          battles: { $sum: 1 },
          wins: count('win'),
          losses: count('loose'),
          ties: count('tie'),
        },
      },
      {
        $project: {
          _id: 0,
          version: '$_id',
          battles: 1,
          wins: 1,
          losses: 1,
          ties: 1,
        },
      },
      { $sort: { version: 1 } },
    ]);
  }
}

export class BattleNotFoundError extends Error {
  id: string;
  constructor(id: string) {
    super(`Battle with id ${id} not found`);
    this.id = id;
  }
}

export default class TrainingRepository implements CRUDRepository<Training> {
  protected model: Model<Training>;
  protected battleRepository: BattleRepository;
  static BATTLES_PER_TRAININGS_LIMIT = 1000;

  constructor() {
    this.model =
      (models[TrainingModelName] as Model<Training>) ||
      DBConnection.getConnection().model(TrainingModelName, TrainingSchema);
    this.battleRepository = new BattleRepository();
  }

  async updateById(
    id: string,
    { team, ...updateData }: Partial<Training>,
  ): Promise<Training> {
    const training = await this.model.findByIdAndUpdate(
      id,
      { ...updateData, team: teamRef(team) },
      { returnDocument: 'after' },
    );
    if (!training) {
      throw new TrainingNotFoundError(id);
    }
    return training.toObject();
  }

  async deleteById(id: string): Promise<void> {
    const training = await this.model.findById(id);
    if (!training) return;
    await training.populate('battles');

    const promises = training.battles.map(({ id: battleId }) =>
      this.battleRepository.deleteById(battleId),
    );
    await Promise.all(promises);

    await this.model.findByIdAndDelete(id);
  }

  async getById(id: string): Promise<Training> {
    const training = await this.model.findById(id);
    if (!training) {
      throw new TrainingNotFoundError(id);
    }
    await training.populate({ path: 'battles', populate: 'team' });
    await training.populate('team');
    return training.toObject();
  }

  async create(model: CreateTrainingData): Promise<Training> {
    const training = await this.model.create({
      ...model,
      battles: [],
      isDefault: false,
    });
    await training.populate('team');
    return training.toObject();
  }

  async addNewBattle(
    trainingId: string,
    battle: CreateBattleData,
  ): Promise<Battle> {
    const [createdBattle] = await this.addNewBattles(trainingId, [battle]);
    return createdBattle;
  }

  /** Adds all of the battles to the training, or none of them. */
  async addNewBattles(
    trainingId: string,
    battles: CreateBattleData[],
  ): Promise<Battle[]> {
    const training = await this.model.findById(trainingId);
    if (!training) throw new TrainingNotFoundError(trainingId);
    // the id, as populating the team below replaces it with the document
    const team = training.team;
    await training.populate([
      { path: 'battles', select: '_id' },
      { path: 'team', select: 'version' },
    ]);
    if (
      training.battles.length + battles.length >
      TrainingRepository.BATTLES_PER_TRAININGS_LIMIT
    ) {
      throw new TrainingStorageExceededError(
        TrainingRepository.BATTLES_PER_TRAININGS_LIMIT,
      );
    }
    const createdBattles = await this.battleRepository.createMany(
      battles.map(({ format, ...battle }) => ({
        team,
        teamVersion: training.team?.version,
        season: training.season,
        // the user chose the training's; a log's format only fills in
        format: training.format || format,
        ...battle,
      })),
    );
    const ids = createdBattles.map(({ id }) => id);
    await orUndo(
      () =>
        this.model.findByIdAndUpdate(trainingId, {
          $push: { battles: { $each: ids } },
        }),
      () => this.battleRepository.deleteMany(ids),
    );
    return createdBattles;
  }

  async deleteBattle(trainingId: string, battleId: string) {
    const training = await this.model.findById(trainingId);
    if (!training) throw new TrainingNotFoundError(trainingId);
    await training.populate('battles');
    if (!training.battles.some((b) => b.id === battleId)) {
      throw new BattleNotFoundError(battleId);
    }
    await this.model.findByIdAndUpdate(trainingId, {
      $pull: { battles: battleId },
    });
    return await this.battleRepository.deleteById(battleId);
  }

  /**
   * A battle keeps its team version when the update doesn't give one, unless
   * it moves to another team: then it was played with that team's current one.
   */
  async updateBattle(
    trainingId: string,
    battleId: string,
    data: UpdateBattleData,
  ) {
    const training = await this.model.findById(trainingId);
    if (!training) throw new TrainingNotFoundError(trainingId);
    await training.populate('battles');
    const battle = training.battles.find((b) => b.id === battleId);
    if (!battle) {
      throw new BattleNotFoundError(battleId);
    }
    // the battle's team isn't populated, so it is the team's id
    const storedTeam = battle.team as unknown as Types.ObjectId | undefined;
    const movesTeam = !!data.team && !storedTeam?.equals(data.team.id);
    return await this.battleRepository.updateById(battleId, {
      ...data,
      teamVersion:
        data.teamVersion ?? (movesTeam ? data.team?.version : undefined),
    });
  }
}

export class TrainingNotFoundError extends Error {
  id: string;
  constructor(id: string) {
    super(`Training with id ${id} not found`);
    this.id = id;
  }
}

export class TrainingStorageExceededError extends Error {
  limit: number;
  constructor(limit: number) {
    super(`Failed to add battle. Exceeded limit of ${limit}`);
    this.limit = limit;
  }
}
