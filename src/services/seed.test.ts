import SeedService, { SeedAccount } from './seed';

const accounts: SeedAccount[] = [
  { username: 'arceus', role: 'admin' },
  { username: 'mew', role: 'admin' },
  { username: 'dialga', role: 'admin' },
  { username: 'pikachu', role: 'user' },
];

const passwords = {
  arceus: 'a-long-admin-password',
  mew: 'mew-password-1234',
  dialga: 'short',
  pikachu: 'a-long-user-password',
};

const createUsers = () => ({
  isUsernameTaken: jest.fn((username: string) =>
    Promise.resolve(username === 'dialga'),
  ),
  create: jest.fn(),
});

const createdUsernames = (users: ReturnType<typeof createUsers>) =>
  users.create.mock.calls.map(([account]) => (account as SeedAccount).username);

describe('SeedService', () => {
  it('only creates admins with strong passwords in production', async () => {
    const users = createUsers();
    const service = new SeedService(users, { production: true });

    // mew's password contains the username; dialga already exists
    await expect(
      service.createAccounts(accounts, passwords),
    ).rejects.toMatchObject({ usernames: ['mew'] });
    expect(createdUsernames(users)).toEqual(['arceus']);
  });

  it('creates every account with a password outside production', async () => {
    const users = createUsers();
    const service = new SeedService(users, { production: false });

    await service.createAccounts(accounts, { ...passwords, arceus: '' });

    expect(createdUsernames(users)).toEqual(['mew', 'pikachu']);
  });
});
