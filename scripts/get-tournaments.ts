import { importTournamentData } from '@/src/actions/scrap';
import DBConnection from '@/src/db/DBConnection';

const controller = new AbortController();
const cancel = (signal: NodeJS.Signals) => {
  if (controller.signal.aborted) return;
  console.error(`Tournament import cancelled by ${signal}; releasing lock`);
  process.exitCode = signal === 'SIGINT' ? 130 : 143;
  controller.abort(new Error(`Tournament import cancelled by ${signal}`));
};
const onSigint = () => cancel('SIGINT');
const onSigterm = () => cancel('SIGTERM');
process.on('SIGINT', onSigint);
process.on('SIGTERM', onSigterm);

const timeout = setTimeout(() => {
  if (controller.signal.aborted) return;
  console.error('Tournament import exceeded 300 seconds');
  process.exitCode = 1;
  controller.abort(new Error('Tournament import exceeded 300 seconds'));
}, 300_000);

const main = async () => {
  try {
    await importTournamentData({ signal: controller.signal });
    controller.signal.throwIfAborted();
    console.log('Done');
  } catch (err) {
    console.error(controller.signal.aborted ? 'Cancelled' : 'Failed', err);
    process.exitCode ??= 1;
  } finally {
    clearTimeout(timeout);
    process.off('SIGINT', onSigint);
    process.off('SIGTERM', onSigterm);
    await DBConnection.close();
  }
};

void main().catch((err: unknown) => {
  console.error('Failed to close tournament import database connection', err);
  process.exitCode = 1;
});
