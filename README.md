# Incineroar

A Next.js application for Pokémon competitive battle analysis, team building, and training management.

## Features

- **Team Management**: Create and manage Pokémon competitive teams
- **Battle Analysis**: Analyze Pokémon battles and performance
- **Tournament Tracking**: Track tournament participation and results
- **Training Management**: Manage training sessions and progress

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

## Development

### Available Scripts

- **`npm run dev`** - Start the development server
- **`npm run build`** - Build the application for production
- **`npm run start`** - Start the production server
- **`npm run lint`** - Run ESLint
- **`npm run test`** - Run Jest unit tests
- **`npm run test:e2e`** - Run end-to-end tests
- **`npm run compile`** - Type check with TypeScript
- **`npm run genmocks`** - Generate Ant Design mocks for testing
- **`npm run tournament:run`** - Import VGC tournaments from Pokedata's current
  standings and roster data, then backfill its legacy standings. Requires
  `MONGODB_URI`; import failure emails also require `ADMIN_EMAIL` and
  `SENDWITH_API_KEY`.

### Scheduled tournament import

The importer makes educated guesses of VGC formats using Vercel AI Gateway's
`nvidia/nemotron-3.5-lightning-free` model. It uses public event titles and dates,
not verified regulation sources or private user data. Formats are estimates,
not authoritative labels. Existing listed tournaments with `unknown` formats
are enriched in place;
known formats are not overwritten, and a guess is reused across divisions and
matching old/new events.

Enable Vercel OIDC in the project's Security settings, or set
`AI_GATEWAY_API_KEY` for the deployed function and local `tournament:run` script.
The selected model currently has zero token pricing, but access and pricing
can change; the provider may retain prompts and responses for model improvement.
Before inference, the job checks the public model catalog for zero input/output
token prices; if unavailable or nonzero, it logs/reports the issue and does not
send inference requests. No paid-model fallback is configured, and Vercel
function usage is separate.
Each run makes at most 20 AI requests, each with a 10-second timeout, spending
at most 60 seconds on AI. Remaining unknown records are deferred to later runs.
AI failures keep the tournament import running with `unknown` and are included
in failure logging/email. Missing credentials are reported once per run.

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
local script have a 300-second limit. Locally, Ctrl+C, SIGTERM, and the timeout
cancel the import and release its own lease before closing MongoDB; cleanup
waits for any active parsing or database operation to settle. Cancellation
stops further writes and is not emailed as an import failure.
An uncatchable termination (such as SIGKILL or a crash) can still leave a lease
behind; a later run can acquire it after 15 minutes from acquisition. Do not
delete an unexpired lease unless you have confirmed its owner is no longer
running, since the local script and deployed job share this lock. Keep the
execution limit shorter than the lease. Verify the duration and imported data after
deployment: historical backfills may need additional runs, and path schedules
do not retry failures automatically.

### Database Management

- **`npm run db:build`** - Build the MongoDB Docker image
- **`npm run db:run`** - Start the MongoDB container
