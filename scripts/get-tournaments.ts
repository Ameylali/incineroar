import { importTournamentData } from '@/src/actions/scrap';
import DBConnection from '@/src/db/DBConnection';

const main = async () => {
  await importTournamentData();
};

const timeout = setTimeout(() => {
  console.error('Tournament import exceeded 300 seconds');
  process.exit(1);
}, 300_000);

main()
  .then(() => console.log('Done'))
  .catch((err: unknown) => {
    console.error('Failed', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    clearTimeout(timeout);
    await DBConnection.close();
  });
