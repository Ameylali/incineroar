import { Action, Battle, CreateTrainingData, Tournament } from './api';

export type FormActionState<T> =
  | {
      success: false;
      data: T;
      errors?: {
        [key in keyof T]?: { errors: string[] };
      };
      error?: string[] | string;
    }
  | {
      success: true;
    };

export type TournamentDataSource = 'pokedata';

export type AddTournamentFormData = Pick<
  Tournament,
  'name' | 'season' | 'format'
> & {
  source: 'pokedata' | 'pokedata_url';
  data: string;
};

export type AddTrainingFormData = Omit<CreateTrainingData, 'team'> & {
  teamId?: string;
};

export type EditTrainingFormData = AddTrainingFormData & { id: string };

export type EditBattleFormData = Omit<
  Battle,
  'team' | 'createdAt' | 'teamSheets'
> & {
  teamId?: string;
  trainingId: string;
};

export type BattleDataSource = 'showdown-sim-protocol';

export type ImportBattlesFormData = {
  source: BattleDataSource;
  trainingId: string;
  battles: {
    name: string;
    data: string;
    playerTag?: Action['player'];
    notes?: string;
  }[];
};
