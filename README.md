# Incineroar

A Next.js application for Pokémon competitive battle analysis, team building, and training management.

## Features

- **Team Management**: Create and manage Pokémon competitive teams, and keep
  each version of a team with its own win rate, charted from one version to
  the next. See how a team matches up with any Pokémon or the most used ones
  in their format or another: its speed tiers under Tailwind, Trick Room,
  boosts, items and abilities, and the damage each member does and takes
  against their most common tournament builds. Preview how changing a set's
  nature, spread, item, ability or Tera type would change both, then save the
  changes as a new version
- **Battle Analysis**: Analyze Pokémon battles and performance
- **Tournament Tracking**: Track tournament participation and results
- **Training Management**: Manage training sessions and progress, importing
  battles from Showdown replay files or links

## Prerequisites

Before running this project, make sure you have the following installed:

- **Node.js** (version 18 or higher) - [Download Node.js](https://nodejs.org/)
- **npm** or **yarn** - Comes with Node.js
- **Docker** - [Install Docker](https://docs.docker.com/get-docker/)
- **MongoDB** - Either local installation or Docker container

## Installation

1. **Set up environment variables**
   ```bash
   cp example.env .env
   ```
   
   Edit the `.env` file and configure the following variables:
   - `NEXT_PUBLIC_APP_URL`: Your application URL (default: http://localhost:3000)
   - `MONGODB_URI`: MongoDB connection string
   - `JWT_PRIVATE_KEY`: RSA private key for JWT signing
   - `JWT_PUBLIC_KEY`: RSA public key for JWT verification
   - `BASE_USER_PASSWORDS_MAP`: JSON map of default user passwords
   - `ALLOWED_ORIGINS`: Comma-separated list of allowed origins for server actions

2. **Set up the database**
   
   Build and run the MongoDB Docker container:
   ```bash
   npm run db:build
   npm run db:run
   ```

3. **Seed the database** (optional)
   ```bash
   npm run seed
   ```
   This creates the accounts in `data/users.json` that have a password in
   `BASE_USER_PASSWORDS_MAP` and don't exist yet. With
   `NEXT_PUBLIC_ENVIRONMENT=prod` (the production seed workflow) only admin
   accounts are created, and their passwords need at least 12 characters and
   must not contain the username. The script exits with an error if any account
   fails.

## Development

### Available Scripts

- **`npm run dev`** - Start the development server
- **`npm run build`** - Build the application for production
- **`npm run start`** - Start the production server
- **`npm run lint`** - Run ESLint
- **`npm run test`** - Run Jest unit tests with coverage. It fails below the
  coverage floors in `jest.config.ts`; the report is in `coverage/`. Run one
  file without coverage with `npx jest <path>`.
- **`npm run test:integration`** - Run tests against a real MongoDB server
  (`MONGODB_TEST_URI`, default `mongodb://127.0.0.1:27017`). Each
  `*.integration.test.ts` file uses its own temporary database and drops it
  afterwards. It fails below the coverage floor in
  `jest.integration.config.ts`; the report is in `coverage/integration/`.
- **`npm run test:e2e`** - Run end-to-end tests
- **`npm run compile`** - Type check with TypeScript
- **`npm run genmocks`** - Generate Ant Design mocks for testing
- **`npm run tournament:run`** - Import VGC tournaments from Pokedata's current
  standings and roster data, then backfill its legacy standings. Requires
  `MONGODB_URI`; import failure emails also require `ADMIN_EMAIL` and
  `SENDWITH_API_KEY`.

### Scheduled tournament import

The Vercel schedule runs the import on Tuesdays at 00:00 UTC, with Vercel's
schedule jitter. Set `CRON_SECRET` and `MONGODB_URI` in each deployment
environment and redeploy after changing them. Set `ADMIN_EMAIL` and
`SENDWITH_API_KEY` to receive import failure emails. Partial import failures
detected by the importer return a non-success response and are logged.

Test a preview schedule with an isolated database before deploying to production.
In Vercel, check **Observability > Schedules** and the function logs for the
run outcome; verify the imported tournaments in the database. A new production
schedule starts enabled even if legacy Cron Jobs were disabled. Path schedules
do not automatically retry failed runs.

The importer uses a MongoDB lease to reject overlapping runs. The route and
local script have a 300-second limit. Vercel ends the function at its limit
without running any more code, so the route stops the import 30 seconds
earlier, releases the lease and answers 503. It also stops on SIGTERM and,
under `next start`, when the caller disconnects. Locally, Ctrl+C, SIGTERM, and
the timeout cancel the script's import and release its lease before closing
MongoDB. In both cases cleanup waits for any active parsing or database
operation to settle. Cancellation stops further writes and is not emailed as an
import failure. Tournaments imported before the stop are kept, and the next run
skips them, so run the import again to continue.
An uncatchable termination (such as SIGKILL or a crash) can still leave a lease
behind; a later run can acquire it after 15 minutes from acquisition. Do not
delete an unexpired lease unless you have confirmed its owner is no longer
running, since the local script and deployed job share this lock. Keep the
execution limit shorter than the lease, and set the route's limit only with
`maxDuration` in `app/api/tournament/import/route.ts`, which also decides when
it stops (see [decision 11](docs/decisions/0011-scheduled-import-time-limit.md)).
Verify the duration and imported data after deployment: historical backfills
may need additional runs, and path schedules do not retry failures
automatically.

### Database Management

- **`npm run db:build`** - Build the MongoDB Docker image
- **`npm run db:run`** - Start the MongoDB container
