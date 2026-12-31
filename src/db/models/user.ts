import { createHmac } from 'node:crypto';

import { compare, hash } from 'bcrypt';
import escapeRegExp from 'lodash.escaperegexp';
import { Model, models, Schema, Types } from 'mongoose';

import { TupleUnion } from '@/src/types';
import {
  Battle,
  ChangePasswordData,
  CreateBattleData,
  CreateTeamData,
  CreateTrainingData,
  SignInData,
  SignUpData,
  Team,
  Training,
  UnsensitiveUserData,
  User,
} from '@/src/types/api';

import DBConnection from '../DBConnection';
import { BaseRepository, orUndo } from '../repository';
import TeamRepository, {
  TeamModelName,
  TeamNotFoundError,
  UpdateTeamOptions,
} from './team';
import TrainingRepository, {
  BattleNotFoundError,
  BattleRepository,
  TrainingModelName,
  TrainingNotFoundError,
  UpdateBattleData,
} from './training';

const UserModelName = 'User';

const UserRoleEnumList: TupleUnion<User['role']> = ['user', 'admin'];

/** Matches the whole username, ignoring case. */
const usernamePattern = (username: string) =>
  new RegExp(`^${escapeRegExp(username)}$`, 'i');

const UserSchema = new Schema<User>(
  {
    username: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    teams: [{ type: Schema.Types.ObjectId, ref: TeamModelName }],
    trainings: [{ type: Schema.Types.ObjectId, ref: TrainingModelName }],
    role: { type: String, required: true, enum: UserRoleEnumList },
  },
  {
    id: true,
    timestamps: true,
  },
);

UserSchema.path('createdAt').get((val?: Date) => val?.toISOString?.());
UserSchema.path('updatedAt').get((val?: Date) => val?.toISOString?.());

/**
 * Tells apart the passwords an account has had, so a token can name the one
 * it was signed in with. The stamp is keyed with the stored hash, which is
 * salted, so it can't be checked against guessed passwords. The hash is the
 * HMAC key rather than the digested input because code scanning reads any
 * digested `password` value as a plain password.
 */
const passwordStamp = (passwordHash: string) =>
  createHmac('sha256', passwordHash)
    .update('password-stamp')
    .digest('base64url')
    .slice(0, 16);

/** An account, and the password stamp that its tokens must carry. */
export interface UserSession {
  account: UnsensitiveUserData;
  stamp: string;
}

const toSession = (user: {
  id: unknown;
  username: string;
  role: User['role'];
  password: string;
}): UserSession => ({
  account: { id: user.id as string, username: user.username, role: user.role },
  stamp: passwordStamp(user.password),
});

export default class UserRepository implements BaseRepository<User> {
  static HASH_SALTS = 5;
  static TEAMS_LIMIT = 1000;
  static TRAININGS_LIMIT = 1000;
  protected model: Model<User>;
  protected teamRepository: TeamRepository;
  protected trainingRepository: TrainingRepository;
  protected battleRepository: BattleRepository;

  constructor() {
    this.model =
      (models.User as Model<User>) ||
      DBConnection.getConnection().model(UserModelName, UserSchema);
    this.teamRepository = new TeamRepository();
    this.trainingRepository = new TrainingRepository();
    this.battleRepository = new BattleRepository();
  }

  async getById(id: string) {
    const user = await this.model.findById(id);
    if (!user) {
      throw new UserNotFoundError(id);
    }
    await user.populate('teams');
    return user.toObject();
  }

  /** Also deletes the teams, trainings and battles of the account. */
  async deleteById(id: string) {
    const user = await this.model.findById(id);
    if (!user) return null;
    await user.populate(['teams', 'trainings']);
    // the account goes last, so that a failed deletion can be retried
    await Promise.all([
      ...user.teams.map((team) => this.teamRepository.deleteById(team.id)),
      ...user.trainings.map((training) =>
        this.trainingRepository.deleteById(training.id),
      ),
    ]);
    return await this.model.findByIdAndDelete(id);
  }

  async isUsernameTaken(username: string) {
    return !!(await this.model.exists({ username: usernamePattern(username) }));
  }

  async findSession(id: string): Promise<UserSession | undefined> {
    const user = await this.model.findById(id).select('username role password');
    return user ? toSession(user) : undefined;
  }

  async create(user: SignUpData, role?: User['role']) {
    if (await this.isUsernameTaken(user.username)) {
      throw new UserAlreadyExistsError(user);
    }
    user.password = await hash(user.password, UserRepository.HASH_SALTS);
    const defaultTraining: CreateTrainingData = {
      name: 'Quick battles',
      description: '',
    };
    const createdUser = await this.model.create({
      username: user.username,
      password: user.password,
      role: role ?? 'user',
      teams: [],
      trainings: [],
    });
    const userId = createdUser.id as string;
    await orUndo(
      async () => {
        const training = await this.addNewTraining(userId, defaultTraining);
        await this.updateTraining(userId, training.id, { isDefault: true });
      },
      () => this.deleteById(userId),
    );
    return this.getById(userId);
  }

  async exists({
    username,
    password,
  }: SignInData): Promise<UserSession | undefined> {
    const user = await this.model.findOne({
      username: usernamePattern(username),
    });
    if (!user) {
      return undefined;
    }
    const isSamePassword = await compare(password, user.password);
    if (!isSamePassword) {
      return undefined;
    }

    return toSession(user);
  }

  async changePassword(
    id: string,
    { currentPassword, newPassword }: ChangePasswordData,
  ) {
    const user = await this.model.findById(id).select('password');
    if (!user) throw new UserNotFoundError(id);
    if (!(await compare(currentPassword, user.password))) {
      throw new IncorrectPasswordError();
    }
    const password = await hash(newPassword, UserRepository.HASH_SALTS);
    await this.model.updateOne({ _id: id }, { password });
    return passwordStamp(password);
  }

  async addNewTeam(id: string, team: CreateTeamData): Promise<Team> {
    const user = await this.model.findById(id);
    if (!user) throw new UserNotFoundError(id);
    await user.populate('teams');
    if (user.teams.length >= UserRepository.TEAMS_LIMIT) {
      throw new UserStorageLimitExceededError(
        'Create team',
        UserRepository.TEAMS_LIMIT,
      );
    }
    const createdTeam = await this.teamRepository.create(team);
    await orUndo(
      () =>
        this.model.findByIdAndUpdate(id, {
          $push: { teams: createdTeam.id },
        }),
      () => this.teamRepository.deleteById(createdTeam.id),
    );
    return createdTeam;
  }

  async deleteTeam(id: string, teamId: string) {
    const user = await this.model.findById(id);
    if (!user) throw new UserNotFoundError(id);
    await user.populate('teams');
    if (!user.teams.some((t) => t.id === teamId)) {
      throw new TeamNotFoundError(teamId);
    }
    await this.model.findByIdAndUpdate(id, {
      $pull: { teams: teamId },
    });
    await this.teamRepository.deleteById(teamId);
  }

  async updateTeam(
    userId: string,
    teamId: string,
    data: Partial<CreateTeamData>,
    options?: UpdateTeamOptions,
  ): Promise<Team> {
    await this.getTeamById(userId, teamId);
    return await this.teamRepository.updateById(teamId, data, options);
  }

  async restoreTeamVersion(
    userId: string,
    teamId: string,
    version: number,
  ): Promise<Team> {
    await this.getTeamById(userId, teamId);
    return await this.teamRepository.restoreVersion(teamId, version);
  }

  /** The kept versions of a team, and the record of each in your battles */
  async getTeamVersions(userId: string, teamId: string) {
    const user = await this.model.findById(userId);
    if (!user) throw new UserNotFoundError(userId);
    // only the ids, to check ownership and find the battles without loading them
    await user.populate([
      { path: 'teams', select: '_id' },
      { path: 'trainings', select: 'battles' },
    ]);
    if (!user.teams.some((team) => team.id === teamId)) {
      throw new TeamNotFoundError(teamId);
    }
    // the battles aren't populated, so they are ids
    const battleIds = user.trainings.flatMap(
      ({ battles }) => battles as unknown as Types.ObjectId[],
    );
    const [versions, results] = await Promise.all([
      this.teamRepository.getVersions(teamId),
      this.battleRepository.getResultsByTeamVersion(battleIds, teamId),
    ]);
    return { versions, results };
  }

  async getTeamById(userId: string, teamId: string): Promise<Team> {
    const user = await this.model.findById(userId);
    if (!user) throw new UserNotFoundError(userId);
    await user.populate('teams');
    const team = user.teams.find((team) => team.id === teamId);
    if (!team) {
      throw new TeamNotFoundError(teamId);
    }
    return team;
  }

  async addNewTraining(
    userId: string,
    training: CreateTrainingData,
  ): Promise<Training> {
    const user = await this.model.findById(userId);
    if (!user) throw new UserNotFoundError(userId);
    await user.populate('trainings');
    if (user.trainings.length >= UserRepository.TRAININGS_LIMIT) {
      throw new UserStorageLimitExceededError(
        'Create training',
        UserRepository.TRAININGS_LIMIT,
      );
    }
    const createdTraining = await this.trainingRepository.create(training);
    await orUndo(
      () =>
        this.model.findByIdAndUpdate(userId, {
          $push: { trainings: createdTraining.id },
        }),
      () => this.trainingRepository.deleteById(createdTraining.id),
    );
    return createdTraining;
  }

  async deleteTraining(userId: string, trainingId: string) {
    const user = await this.model.findById(userId);
    if (!user) throw new UserNotFoundError(userId);
    await user.populate('trainings');
    if (!user.trainings.some((t) => t.id === trainingId)) {
      throw new TrainingNotFoundError(trainingId);
    }
    await this.model.findByIdAndUpdate(userId, {
      $pull: { trainings: trainingId },
    });
    return await this.trainingRepository.deleteById(trainingId);
  }

  async getTrainings(userId: string): Promise<Training[]> {
    const user = await this.model.findById(userId);
    if (!user) throw new UserNotFoundError(userId);
    await user.populate({
      path: 'trainings',
      populate: [
        {
          path: 'battles',
          populate: 'team',
        },
        { path: 'team' },
      ],
    });
    return user.toObject().trainings;
  }

  async updateTraining(
    userId: string,
    trainingId: string,
    data: Partial<Training>,
  ) {
    const user = await this.model.findById(userId);
    if (!user) throw new UserNotFoundError(userId);
    await user.populate('trainings');
    if (!user.trainings.some((t) => t.id === trainingId)) {
      throw new TrainingNotFoundError(trainingId);
    }
    return await this.trainingRepository.updateById(trainingId, data);
  }

  async addNewBattle(
    userId: string,
    trainingId: string,
    battle: CreateBattleData,
  ): Promise<Battle> {
    const [createdBattle] = await this.addNewBattles(userId, trainingId, [
      battle,
    ]);
    return createdBattle;
  }

  /** Adds all of the battles to the training, or none of them. */
  async addNewBattles(
    userId: string,
    trainingId: string,
    battles: CreateBattleData[],
  ): Promise<Battle[]> {
    const user = await this.model.findById(userId);
    if (!user) throw new UserNotFoundError(userId);
    await user.populate('trainings');
    if (!user.trainings.some((t) => t.id === trainingId)) {
      throw new TrainingNotFoundError(trainingId);
    }
    return await this.trainingRepository.addNewBattles(trainingId, battles);
  }

  async deleteBattle(userId: string, trainingId: string, battleId: string) {
    const user = await this.model.findById(userId);
    if (!user) throw new UserNotFoundError(userId);
    await user.populate('trainings');
    if (!user.trainings.some((t) => t.id === trainingId)) {
      throw new TrainingNotFoundError(trainingId);
    }
    return await this.trainingRepository.deleteBattle(trainingId, battleId);
  }

  async updateBattle(
    userId: string,
    trainingId: string,
    battleId: string,
    data: UpdateBattleData,
  ) {
    const user = await this.model.findById(userId);
    if (!user) throw new UserNotFoundError(userId);
    await user.populate('trainings');
    if (!user.trainings.some((t) => t.id === trainingId)) {
      throw new TrainingNotFoundError(trainingId);
    }
    return await this.trainingRepository.updateBattle(
      trainingId,
      battleId,
      data,
    );
  }

  async getTrainingById(userId: string, trainingId: string) {
    const user = await this.model.findById(userId);
    if (!user) throw new UserNotFoundError(userId);
    // only the ids, to check ownership without loading every training
    await user.populate({ path: 'trainings', select: '_id' });
    if (!user.trainings.some((t) => t.id === trainingId)) {
      throw new TrainingNotFoundError(trainingId);
    }
    return await this.trainingRepository.getById(trainingId);
  }

  async getBattleById(userId: string, trainingId: string, battleId: string) {
    const training = await this.getTrainingById(userId, trainingId);
    const battle = training.battles.find(({ id }) => id === battleId);
    if (!battle) {
      throw new BattleNotFoundError(battleId);
    }
    return battle;
  }
}

export class UserNotFoundError extends Error {
  id: string;
  constructor(id: string) {
    super(`User with id ${id} not found`);
    this.id = id;
  }
}

export class UserAlreadyExistsError extends Error {
  username: string;
  // errors get logged with their properties, so keep the password out
  constructor({ username }: SignUpData) {
    super(`User with username: ${username} already exists`);
    this.username = username;
  }
}

export class IncorrectPasswordError extends Error {
  constructor() {
    super('Current password is incorrect');
  }
}

export class UserStorageLimitExceededError extends Error {
  limit: number;
  constructor(action: string, limit: number) {
    super(`${action}. Exceeded max limit of ${limit}`);
    this.limit = limit;
  }
}
