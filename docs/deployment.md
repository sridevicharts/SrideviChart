# Vercel Hobby deployment handoff — not deployed

The owner selected **Vercel Hobby/free and a new Neon Free database**. Cloudflare files and tooling have been removed. No external database, project, scheduler, domain connection, push or deployment has been performed. Explicit approval remains required before pushing/deploying or connecting production.

## Account settings to prepare

1. Create a new Neon **Free** PostgreSQL project for Sridevi Charts. Select a region close to the chosen Vercel function region. Keep scale-to-zero enabled. Do not enable a paid plan or use the old website's database.
2. Copy the Neon connection string privately into Vercel's server-only `DATABASE_URL` environment variable. Do not put it in browser code, commit it, paste it into chat, or expose it in logs. A local ignored `.env.local` may hold it for the one-time setup.
3. Generate a random `CRON_SECRET` of at least 32 characters and set it in the server environment. Vercel sends `Authorization: Bearer <CRON_SECRET>` to the scheduled endpoint. Use distinct preview/production secrets where appropriate. Changing an environment value requires a new deployment to take effect.
4. Set `PUBLIC_SITE_URL=https://sridevicharts.com` for the post-deployment verifier. It is a public URL, not a secret.
5. Preview deployments must use an isolated database or omit `DATABASE_URL` and show the saved seed. Never run development fixtures against production storage.

No OpenAI key, Cloudflare credential, deploy hook, old analytics ID or source credential is needed.

## Initialize storage

After privately configuring the new database and checking the target:

```powershell
npm.cmd ci
# DATABASE_URL belongs only in ignored .env.local / secure environment.
npm.cmd run db:setup
npm.cmd run build
npm.cmd test
npm.cmd run preview
npm.cmd run test:browser
```

`db:setup` applies `migrations/001-results.sql`, seeds the imported dated results without overwriting existing rows and reads the state back. It prints a count/date, never a connection string. The normal build does not connect to or modify a database. Setup/seed is idempotent, not a script to reset live history.

## Vercel project configuration

Use a new project for this workspace. Framework preset: **Other** (`framework: null`). Node: **22.x**. Build: `npm run build`. Output: `dist`. The `api/*.js` functions stay at the repository root; do not upload only `dist` if you need live results.

`vercel.json` contains:

- Static output and four Node endpoints, each with a 60-second maximum.
- Only the daily Hobby-compatible cron: `/api/cron`, `15 10 * * *` (nominally 15:45 IST). No minute-frequency Hobby cron.
- Non-www canonical redirect, canonical trailing slashes for the five informational routes, and narrow directory-index rewrites.
- CSP/security headers and immutable historical archive caching. Unknown routes use the real `404.html`; there is no homepage/SPA catch-all rewrite.

The exported build version hashes source/assets/configuration and is distinct from the data version. Metadata/branding changes therefore change the deployment-verification value even if the result numbers did not change. No secret is part of either version.

## Approval and final checks

Before production cutover, review the local preview, test results and [capacity limits](architecture.md). In particular, 7,000 daily visits can exceed both Vercel Hobby request quotas and Neon's Free compute allowance. Do not promise free operation at that traffic or enable a paid upgrade silently.

After explicit deployment approval, import/push this **new** repository to Vercel or use its CLI with the correct new project. Configure the private variables, deploy and inspect build/runtime logs. This task has not run those external actions. Source format and local tests do not prove the Vercel-hosted build passed.

Only after the approved deployment works, add `sridevicharts.com` and the `www` alias to the correct Vercel project. Apply Vercel's exact DNS records. Verify HTTPS and permanent redirects. A checked-in redirect cannot create DNS or a certificate. Unknown routes must return HTTP 404 and noindex on the final host.

```powershell
$env:PUBLIC_SITE_URL='https://sridevicharts.com'
npm.cmd run verify:production
```

This checks the real build version, PostgreSQL readiness, cron-secret configuration and publicly served saved version without fetching sources. Then verify an authenticated cron invocation and a live due check. Confirm source extraction, an accepted result's durable row/overlay/snapshot, and the public card/charts. Test CDN HIT/MISS and freshness headers, source/database outage fallback, mobile menu, page metadata, sitemap, robots, CSP and 404 on the deployed hostname.

## Optional frequent scheduler

If timely source checks are needed when nobody visits, configure an external scheduler to GET `/api/cron` with the bearer secret, especially around 11:35–15:00 IST and for pending late closes. This is optional infrastructure and has not been configured. Check that service's limits/costs and obtain approval before provisioning anything billable. Hobby's built-in daily cron cannot provide this frequency. GitHub schedules alone are not a precise live-results mechanism.
