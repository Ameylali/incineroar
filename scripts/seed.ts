import data from '@/data/users.json';
import DBConnection from '@/src/db/DBConnection';
import UserRepository from '@/src/db/models/user';
import SeedService, { SeedAccount } from '@/src/services/seed';

const parsePasswords = () => {
  try {
    return JSON.parse(process.env.BASE_USER_PASSWORDS_MAP ?? '{}') as Partial<
      Record<string, string>
    >;
  } catch {
    // the parser's message would quote part of the secret
    throw new Error('BASE_USER_PASSWORDS_MAP is not valid JSON');
  }
};

const main = async () => {
  const passwords = parsePasswords();
  await DBConnection.connect();
  const seedService = new SeedService(new UserRepository(), {
    production: process.env.NEXT_PUBLIC_ENVIRONMENT === 'prod',
  });

  console.log('Creating users...');
  await seedService.createAccounts(data.users as SeedAccount[], passwords);
  console.log('Created users');
};

main()
  .then(() => console.log('Done'))
  .catch((err) => {
    console.error('Failed', err);
    process.exitCode = 1;
  })
  .finally(async () => await DBConnection.close());
