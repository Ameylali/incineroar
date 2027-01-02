import { Model, models, Schema } from 'mongoose';

import TeamService from '@/src/services/pokemon/team';
import { CreateTeamData, Team, TeamVersion } from '@/src/types/api';

import DBConnection from '../DBConnection';
import { CRUDRepository } from '../repository';

export const TeamModelName = 'Team';

type StoredTeamVersion = Omit<TeamVersion, 'createdAt'> & { createdAt: Date };

/** Earlier versions are only read through `select('+versions')` */
type TeamDocument = Team & { versions: StoredTeamVersion[] };

const TeamVersionSchema = new Schema<StoredTeamVersion>(
  {
    version: { type: Number, required: true, min: 1 },
    data: { type: String, required: true },
    createdAt: { type: Date, required: true },
  },
  { _id: false, id: false },
);

export const TeamSchema = new Schema<TeamDocument>(
  {
    data: { type: String, required: true },
    season: { type: Number, required: true },
    format: { type: String, required: true },
    tags: [{ type: String, required: true }],
    name: { type: String, required: true },
    description: { type: String },
    // Teams saved before versions existed read as version 1
    version: { type: Number, default: 1, min: 1 },
    versionCreatedAt: { type: Date },
    versions: { type: [TeamVersionSchema], select: false },
  },
  {
    id: true,
    timestamps: true,
    virtuals: {
      parsedTeam: {
        get: function (this: Team) {
          const teamsService = new TeamService();
          return teamsService.parseTeam(this.data);
        },
      },
      statSystem: {
        get: function (this: Team) {
          const teamsService = new TeamService();
          return teamsService.statSystem(this.parsedTeam, this.format);
        },
      },
    },
  },
);

TeamSchema.path('createdAt').get((val?: Date) => val?.toISOString?.());
TeamSchema.path('updatedAt').get((val?: Date) => val?.toISOString?.());
TeamSchema.path('versionCreatedAt').get((val?: Date) => val?.toISOString?.());

export interface UpdateTeamOptions {
  /** Keep the saved paste as an earlier version, if the paste changes */
  newVersion?: boolean;
}

export default class TeamRepository implements CRUDRepository<Team> {
  /** Earlier versions kept per team; older ones lose their paste */
  static readonly VERSIONS_LIMIT: number = 100;
  private static readonly SAVE_ATTEMPTS = 3;

  protected model: Model<TeamDocument>;
  private teamService = new TeamService();

  constructor() {
    this.model =
      (models.Team as Model<TeamDocument>) ||
      DBConnection.getConnection().model(TeamModelName, TeamSchema);
  }

  async getById(id: string): Promise<Team> {
    const team = await this.model.findById(id);
    if (!team) {
      throw new TeamNotFoundError(id);
    }
    return team.toObject();
  }

  async create(team: CreateTeamData): Promise<Team> {
    return (await this.model.create(team)).toObject();
  }

  /**
   * A changed paste is saved as a new version, keeping the saved one, unless
   * `newVersion` is false. The saved paste and version are checked again as
   * they are replaced, so concurrent saves can't lose a version.
   */
  async updateById(
    id: string,
    updateData: Partial<CreateTeamData>,
    { newVersion = true }: UpdateTeamOptions = {},
  ): Promise<Team> {
    for (let attempt = 0; attempt < TeamRepository.SAVE_ATTEMPTS; attempt++) {
      const saved = await this.model.findById(id);
      if (!saved) {
        throw new TeamNotFoundError(id);
      }
      const changesPaste =
        updateData.data !== undefined &&
        !this.teamService.samePaste(updateData.data, saved.data);
      if (!newVersion || !changesPaste) {
        return this.replaceFields(id, updateData);
      }

      const team = await this.model.findOneAndUpdate(
        {
          _id: id,
          data: saved.data,
          version: saved.version === 1 ? { $in: [1, null] } : saved.version,
        },
        {
          ...updateData,
          version: saved.version + 1,
          versionCreatedAt: new Date(),
          $push: {
            versions: {
              $each: [
                {
                  version: saved.version,
                  data: saved.data,
                  createdAt: saved.versionCreatedAt ?? saved.createdAt,
                },
              ],
              $slice: -TeamRepository.VERSIONS_LIMIT,
            },
          },
        },
        { returnDocument: 'after' },
      );
      if (team) {
        return team.toObject();
      }
    }
    throw new Error(`Team ${id} kept changing while it was being saved`);
  }

  /** The kept earlier versions and the current one, oldest first */
  async getVersions(id: string): Promise<TeamVersion[]> {
    const team = await this.model.findById(id).select('+versions');
    if (!team) {
      throw new TeamNotFoundError(id);
    }
    const { versions, version, data, versionCreatedAt, createdAt } =
      team.toObject();
    return [
      ...versions.map((kept) => ({
        version: kept.version,
        data: kept.data,
        createdAt: kept.createdAt.toISOString(),
      })),
      {
        version,
        data,
        createdAt: new Date(versionCreatedAt ?? createdAt).toISOString(),
      },
    ];
  }

  /** Makes an earlier paste the current one again, as a new version */
  async restoreVersion(id: string, version: number): Promise<Team> {
    const restored = (await this.getVersions(id)).find(
      (saved) => saved.version === version,
    );
    if (!restored) {
      throw new TeamVersionNotFoundError(id, version);
    }
    return await this.updateById(id, { data: restored.data });
  }

  async deleteById(id: string) {
    await this.model.findByIdAndDelete(id);
  }

  private async replaceFields(
    id: string,
    updateData: Partial<CreateTeamData>,
  ): Promise<Team> {
    const team = await this.model.findByIdAndUpdate(id, updateData, {
      returnDocument: 'after',
    });
    if (!team) {
      throw new TeamNotFoundError(id);
    }
    return team.toObject();
  }
}

export class TeamNotFoundError extends Error {
  id: string;
  constructor(id: string) {
    super(`Team with id ${id} not found`);
    this.id = id;
  }
}

export class TeamVersionNotFoundError extends Error {
  id: string;
  version: number;
  constructor(id: string, version: number) {
    super(`Team with id ${id} has no version ${version}`);
    this.id = id;
    this.version = version;
  }
}
