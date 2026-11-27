# Validation status: Vercel migration

The runtime implementation is now Vercel Node.js with Neon PostgreSQL, replacing the earlier Worker/D1 setup. Historical data and the supplied site design/copy remain intact. The missing workerd binary is no longer a dependency or a deployment blocker.

## Local checks

The migration passes **47 automated tests**. All four Node 22-targeted function bundles compile and execute locally with missing settings handled safely. The browser suite also passes against the current static preview. These are local validations; they are not a claim that a hosted Vercel build or real Neon connection has run.

- Static production generation and esbuild browser bundling.
- Compact generated live seed in function bundles; the full historical import is not embedded in each runtime endpoint.
- Existing result-policy tests: exact approved sources, actual downloaded fixtures, open-only trailing-dash variants, arithmetic, zero-last ordering, source disagreement, stale/pre-window observations, midnight, late catch-up, repeats, future dates and settled-history protection.
- PostgreSQL integration tests run the actual migration and PL/pgSQL publication function in PGlite. They cover the shared lease under concurrent visitors, open-to-close persistence, atomic read-back, fencing of stale owners, settled-row rollback, non-overwriting seed, outage recovery, authenticated cron, dated catch-up, storage-unconfigured behavior and cache/window boundaries.
- Vercel configuration checks enforce a daily Hobby-compatible schedule, correct static directory, narrow legal-page rewrites, real 404 and absence of Wrangler.
- Browser checks cover all year tabs, All, date search, shared archive requests, failed archive retry, refresh/polling resume, mobile layout, legal links, metadata, CSP and real 404. The responsive header/menu and supplied logo/icon assets have separate browser verification.

Generated current measurements are in `generated/measurements.json`. Screenshots and browser reports are under `test-results/`. Source audit evidence remains under `audit/` and `fixtures/`, excluded from deployment. Secrets and local database files are ignored.

## Not yet externally verified

No Neon project or Vercel deployment has been created. Actual Neon account connectivity, Vercel build/runtime packaging, CDN HIT behavior, deployed cron execution, production DNS/SSL/redirects and real account usage remain unverified. They require the new database/private environment settings and an explicitly approved deployment. Local PostgreSQL tests do not establish that a remote Neon project is configured.

The selected free plan is **not certified for 7,000 visits/day**. The detailed request and database-compute calculations are in [architecture](architecture.md). No paid service, plan change, domain registration, external scheduler or old-site change has been made.
