import type UserRepository from '../db/models/user';
import type { SignUpData, User } from '../types/api';

export type SeedAccount = Pick<User, 'username' | 'role'>;

const MIN_PRODUCTION_PASSWORD_LENGTH = 12;

const isStrongPassword = ({ username, password }: SignUpData) =>
  password.length >= MIN_PRODUCTION_PASSWORD_LENGTH &&
  !password.toLowerCase().includes(username.toLowerCase());

export default class SeedService {
  constructor(
    private readonly users: Pick<UserRepository, 'create' | 'isUsernameTaken'>,
    private readonly options: { production: boolean },
  ) {}

  /**
   * Creates the missing accounts that have a password. Production only gets
   * admins, and their passwords must be strong.
   */
  async createAccounts(
    accounts: SeedAccount[],
    passwords: Partial<Record<string, string>>,
  ) {
    const failed: string[] = [];
    for (const { username, role } of accounts) {
      const password = passwords[username];
      if (this.options.production && role !== 'admin') {
        console.log(`Skipping user ${username}: not an admin`);
      } else if (!password) {
        console.warn(`Skipping user ${username} due to empty password`);
      } else {
        try {
          await this.createAccount({ username, password }, role);
        } catch (error) {
          console.error(`Failed to create user ${username}`, error);
          failed.push(username);
        }
      }
    }
    if (failed.length) {
      throw new SeedError(failed);
    }
  }

  private async createAccount(account: SignUpData, role: User['role']) {
    if (await this.users.isUsernameTaken(account.username)) {
      console.warn(`Skipping user ${account.username}: already exists`);
      return;
    }
    if (this.options.production && !isStrongPassword(account)) {
      throw new Error(
        `Password needs at least ${MIN_PRODUCTION_PASSWORD_LENGTH} characters and must not contain the username`,
      );
    }
    await this.users.create(account, role);
    console.log(`Created user ${account.username}`);
  }
}

export class SeedError extends Error {
  usernames: string[];
  constructor(usernames: string[]) {
    super(`Failed to create users: ${usernames.join(', ')}`);
    this.usernames = usernames;
  }
}
