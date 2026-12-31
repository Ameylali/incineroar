import { isValidObjectId, Model, models, Schema } from 'mongoose';

import TeamService from '@/src/services/pokemon/team';
import { formatKey } from '@/src/services/pokemon/tournament-format';
import {
  CreateTournamentData,
  FormatSummary,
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

  /** The teams of the tournaments in a format, however it was typed */
  async getTeamsOfFormat(
    format: string,
  ): Promise<{ tournaments: number; teams: string[] }> {
    const key = formatKey(format);
    const formats =
      key && key !== 'unknown'
        ? (await this.model.distinct('format')).filter(
            (each) => formatKey(each) === key,
          )
        : [];
    if (!formats.length) return { tournaments: 0, teams: [] };
    const tournaments = await this.model
      .find({ format: { $in: formats } }, { 'teams.data': 1 })
      .lean();
    return {
      tournaments: tournaments.length,
      teams: tournaments.flatMap(({ teams }) => teams.map(({ data }) => data)),
    };
  }

  /** The formats tournaments were played in, as `getTeamsOfFormat` matches them */
  async getFormats(): Promise<FormatSummary[]> {
    const spellings = await this.model.aggregate<{
      _id: string | null;
      tournaments: number;
      season: number;
    }>([
      {
        $group: {
          _id: '$format',
          tournaments: { $sum: 1 },
          season: { $max: '$season' },
        },
      },
    ]);
    const formats = new Map<
      string,
      FormatSummary & { season: number; spelled: number }
    >();
    for (const { _id: format, tournaments, season } of spellings) {
      const key = formatKey(format ?? '');
      if (!format || !key || key === 'unknown') continue;
      const known = formats.get(key);
      if (!known) {
        formats.set(key, { format, tournaments, season, spelled: tournaments });
        continue;
      }
      known.tournaments += tournaments;
      known.season = Math.max(known.season, season);
      // The most common spelling names it, whatever order they come in
      if (
        tournaments > known.spelled ||
        (tournaments === known.spelled && format < known.format)
      ) {
        known.format = format;
        known.spelled = tournaments;
      }
    }
    return [...formats.values()]
      .sort(
        (a, b) =>
          b.season - a.season ||
          b.tournaments - a.tournaments ||
          a.format.localeCompare(b.format),
      )
      .map(({ format, tournaments }) => ({ format, tournaments }));
  }
}

export class TournamentNotFoundError extends Error {
  id: string;

  constructor(id: string) {
    super(`Could not find tournament with id ${id}`);
    this.id = id;
  }
}
