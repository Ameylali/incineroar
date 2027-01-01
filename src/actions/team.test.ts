import { createTeamForUser, validateCreateTeamData } from './team';

const mockConnect = jest.fn<Promise<void>, []>();
const mockAddNewTeam = jest.fn();
jest.mock('../db/DBConnection', () => ({
  __esModule: true,
  default: { connect: () => mockConnect() },
}));
jest.mock('../db/models/user', () => ({
  __esModule: true,
  default: class {
    addNewTeam = mockAddNewTeam;
  },
}));

const teamData = {
  name: 'Sun',
  description: 'Torkoal and Lilligant',
  data: 'Torkoal @ Charcoal',
  season: 2025,
  format: 'reg i',
  tags: ['sun'],
};

describe('validateCreateTeamData', () => {
  it('accepts a team and trims its tags', () => {
    const result = validateCreateTeamData({ ...teamData, tags: [' sun '] });

    expect(result).toEqual({ success: true, data: teamData });
  });

  it('rejects more than five tags', () => {
    const tags = ['a', 'b', 'c', 'd', 'e', 'f'];

    expect(validateCreateTeamData({ ...teamData, tags }).success).toBe(false);
  });
});

describe('createTeamForUser', () => {
  it('connects, then adds the team to that user', async () => {
    const team = { id: 'team-1' };
    mockAddNewTeam.mockImplementation(() => {
      expect(mockConnect).toHaveBeenCalled();
      return Promise.resolve(team);
    });

    await expect(createTeamForUser('user-1', teamData)).resolves.toBe(team);
    expect(mockAddNewTeam).toHaveBeenCalledWith('user-1', teamData);
  });
});
