import { isValidObjectId, Model, models, Schema } from 'mongoose';

import TeamService from '@/src/services/pokemon/team';
import {
  CreateTournamentData,
  Tournament,
  TournamentTeam,
} from '@/src/types/api';
import { PaginationParams } from '@/src/types/endpoints';

import DBConnection from '../DBConnection';
import { BaseRepository } from '../repository';

export const TournamentModelName = 'Tournament';
const teamsService = new TeamService();

const TournamentTeamSchema = new Schema<TournamentTeam>(
  {
    player: { type: String },
    data: { type: String, required: true },
  },
  {
    id: true,
    virtuals: {
      team: {
        get: function (this: TournamentTeam) {
          return teamsService.parseTeam(this.data);
        },
      },
    },
  },
);

export const TournamentSchema = new Schema<Tournament>(
  {
    name: { type: String },
    season: { type: Number, required: true },
    format: { type: String, required: true },
    teams: [{ type: TournamentTeamSchema, required: true }],
  },
  {
    id: true,
    timestamps: true,
    virtuals: {
      statSystem: {
        get: function (this: Tournament) {
          return (
            teamsService.statSystemOfFormat(this.format) ??
            teamsService.statSystemOfSets(
              this.teams.flatMap(({ team }) => team),
            )
          );
        },
      },
    },
  },
);

TournamentSchema.path('createdAt').get((val?: Date) => val?.toISOString?.());
TournamentSchema.path('updatedAt').get((val?: Date) => val?.toISOString?.());

TournamentSchema.index({ createdAt: -1 });

export default class TournamentRepository
  implements BaseRepository<Tournament, CreateTournamentData>
{
  protected model: Model<Tournament>;

  constructor() {
    this.model =
      (models.Tournament as Model<Tournament>) ||
      DBConnection.getConnection().model(TournamentModelName, TournamentSchema);
  }

  async getById(id: string): Promise<Tournament> {
    const tournament = isValidObjectId(id)
      ? await this.model.findById(id)
      : null;
    if (!tournament) {
      throw new TournamentNotFoundError(id);
    }
    return tournament.toObject();
  }

  async create(tournament: CreateTournamentData): Promise<Tournament> {
    return (await this.model.create(tournament)).toObject();
  }

  async deleteById(id: string) {
    const deleted = isValidObjectId(id)
      ? await this.model.findByIdAndDelete(id)
      : null;
    if (!deleted) {
      throw new TournamentNotFoundError(id);
    }
  }

  async updateUnknownFormat(id: string, format: string): Promise<void> {
    await this.model.updateOne(
      { _id: id, format: 'unknown' },
      { $set: { format } },
      { runValidators: true },
    );
  }

  async getAll(
    params?: PaginationParams,
  ): Promise<{ tournaments: Tournament[]; totalItems: number }> {
    const limit = params?.limit;
    const offset = params?.offset ?? 0;

    let query = this.model.find().sort({ createdAt: -1 });

    if (limit !== undefined) {
      query = query.skip(offset).limit(limit);
    }

    const [tournaments, totalItems] = await Promise.all([
      query,
      this.model.countDocuments(),
    ]);

    return {
      tournaments: tournaments.map((t) => t.toObject()),
      totalItems,
    };
  }

  async findByName(name: string): Promise<Tournament | null> {
    const tournament = await this.model.findOne({ name });
    if (!tournament) return null;
    return tournament.toObject();
  }
}

export class TournamentNotFoundError extends Error {
  id: string;

  constructor(id: string) {
    super(`Could not find tournament with id ${id}`);
    this.id = id;
  }
}
