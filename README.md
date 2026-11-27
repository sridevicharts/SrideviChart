# Sridevi Charts — Vercel Hobby + Neon PostgreSQL

Independent Sridevi Day website for `https://sridevicharts.com`. The supplied scoreboard design, logos, homepage copy, legal pages and existing chart records are preserved. The user-provided Neon database has been initialized with 3,156 records through 26 November 2026. Nothing has been pushed, deployed or connected to the production domain. No external scheduler or paid service has been created.

## Run locally

Use Node 22 for deployment (Node 24 also runs the local tests):

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd run preview
```

Open http://127.0.0.1:4173. Default local preview uses the saved snapshot through **17 November 2026**; it does not pretend that a remote database or scheduled job is configured.

For automatic local collection without remote credentials, run `npm.cmd run preview:automatic`. It starts the site and a minute timer, saves verified results to durable `.local/results` PostgreSQL files, and performs dated catch-up on startup and daily. Actual source fetching respects the shared service cooldowns. `/api/status` reports `active-local` and the last timer tick. This runs only while the local process/computer is running; it does not activate production or create a Neon database. Stop another preview on port 4173 before starting it.

After connecting an isolated development Neon database, `npm.cmd run preview:runtime` runs the actual Vercel handlers locally. It reads private settings from ignored `.env.local`; a due live request can fetch sources and save verified results to that development database. It does not install a background scheduler.

```powershell
npm.cmd test
npm.cmd run test:browser
npm.cmd run sources:check
node scripts/refresh-chart-data.mjs
# Save only corroborated missing dates, with local audit evidence:
node scripts/refresh-chart-data.mjs --apply
```

## Deployment implementation

- Static HTML, content-addressed historical year assets and a small browser bundle.
- Vercel Node.js endpoints: `/api/live`, `/api/archive`, `/api/status`, `/api/cron`.
- Neon PostgreSQL stores dated results, audit provenance, chart overlays, compact publication state and a distributed refresh lease.
- Live visitors trigger a shared source check when due. New live numbers require agreement from the two approved Day sources. An open can publish before its close.
- One **Hobby-compatible daily cron** at `15 10 * * *` (10:15 UTC / 15:45 IST nominally) performs additional dated catch-up. Hobby scheduling can be delayed within the hour. It is not a minute-by-minute scheduler.
- A separate optional external scheduler can call the authenticated cron endpoint for unattended frequent checks. None is configured. Visitor traffic is not required for the daily job, but timely minute-by-minute checks without visitors require an external scheduler or a suitable paid Vercel plan.
- Database transactions save results, chart overlays and publication state together. No ephemeral filesystem, in-memory cache, Git push or deployment is used as durable result storage.
- Cloudflare Worker, D1 schema and Wrangler tooling have been removed.

## Before deployment

Create a **new Neon Free project for this site**, supply `DATABASE_URL` privately and generate `CRON_SECRET` with at least 32 random characters. Use [.env.example](.env.example) as a naming reference; do not paste secrets into chat. Set the two values in Vercel's server environment, then initialize the database once:

```powershell
# Put DATABASE_URL privately in ignored .env.local first.
npm.cmd run db:setup
```

The setup uses `ON CONFLICT DO NOTHING`, preserves newer results and reads the saved state back. Build scripts do not connect to the database or migrate production during a preview build.

See [deployment steps](docs/deployment.md), [daily result flow](docs/automatic-results.md), [architecture and free-tier limits](docs/architecture.md), [validation](docs/validation.md) and [data audit notes](docs/data-notes.md).

For step-by-step account setup, use [Connect Neon, GitHub and Vercel](docs/connect-accounts.md). `npm.cmd run setup:local` prepares ignored private settings and generates a cron secret without printing it. `npm.cmd run ready:check` reports missing setup without exposing credentials. The GitHub validation workflow runs tests and SEO checks only; it never deploys or accesses a production database.

**Capacity qualification:** the selected free setup is implemented, but it is not certified for 7,000 visits/day. Vercel's monthly CDN/function quotas and Neon's compute allowance can be exceeded by that workload. Platform provisioning, real Neon connectivity, actual edge caching and a scheduled public result update still need verification after explicit deployment approval.
