# Finish setup: Neon, GitHub and Vercel

The code and local checks are prepared. Private `DATABASE_URL` and `CRON_SECRET` settings are saved in ignored `.env.local`; they are not printed in logs or included in a repository. The user-provided Neon database has been initialized with 3,156 records through 26 November 2026. On 27 November 2026 at 05:34:26 UTC (11:04:26 IST), the real Neon end-to-end check passed: readiness, authenticated source update, persistence and saved-publication readback. The latest saved result remained 26 November. Earlier attempts returned database failures amid intermittent connection timeouts; their exact cause was not confirmed. The Neon instructions below are retained for reference; GitHub and Vercel setup remain outstanding. This was a local application check against the real database, not a deployed Vercel check. Verify the public deployment before launch.

## 1. Neon Free

1. Open [Neon Console](https://console.neon.tech) and sign in, using GitHub if convenient.
2. Create a **new Free** project named `sridevi-charts`. Leave defaults unless you already know the intended Vercel region. Do not enable a paid upgrade or reuse the old website's database.
3. Click **Connect** and choose the PostgreSQL connection string. Copy only the `postgresql://…` URL, including its `sslmode=require` setting, not a surrounding `psql` command.
4. Open `.env.local` in this project and paste it after `DATABASE_URL=`. Preserve the generated `CRON_SECRET` and existing `PUBLIC_SITE_URL`. Do not paste secret values into chat, GitHub issues, workflow files or source code.
5. Run the following from this workspace:

```powershell
npm.cmd run ready:check
npm.cmd run db:setup
npm.cmd run ready:check -- --database
```

The first check validates private settings without displaying them. Database setup applies the schema and seeds the new database without overwriting existing results. The last command reads the saved schema/state back. No automatic database setup runs in GitHub CI or a Vercel preview build.

## 2. GitHub

Use a new repository for **Sridevi Charts**, separate from the existing Night project. Upload/commit this source project, including `api/`, `src/`, `public/`, `data/`, `migrations/`, `scripts/`, `tests/`, the two saved `fixtures/source-*.html` test fixtures, `generated/build.json`, `generated/live-seed.json`, package files and `vercel.json`. Keep `.github/workflows/validate.yml` if you want CI checks.

Do not upload `.env.local`, `.local`, `node_modules`, `.npm-cache`, `.vercel`, `dist`, `audit`, `test-results` or logs. The ignore files already exclude private settings, local databases, raw audit downloads and generated preview artifacts. Only `generated/build.json` and `generated/live-seed.json` are retained for runtime packaging; the build regenerates them. Do not blindly upload the whole Desktop folder via a web form, because that bypasses Git's ignore rules.

The prepared CI workflow checks build, result rules, PostgreSQL persistence, Node API bundles, browser behavior and SEO. It has read-only repository permissions. It does not use database credentials, call the live publishers, push changes, initialize a cloud database or deploy the site. It has not been run on GitHub yet.

## 3. Vercel

Import the new GitHub repository as a new Vercel project:

| Setting | Value |
| --- | --- |
| Framework preset | Other |
| Root directory | Project root |
| Node | 22.x |
| Build command | `npm run build` |
| Output directory | `dist` |
| Plan | Hobby, as selected |

Privately add these in **Settings → Environment Variables**:

- `DATABASE_URL`: the new Neon connection string.
- `CRON_SECRET`: the existing generated value from `.env.local`.
- `PUBLIC_SITE_URL`: `https://sridevicharts.com`.

Production must use the seeded production database. Preview deployments must use a separate development database or omit `DATABASE_URL` and show the seed fallback. Do not let an unreviewed branch write to production results.

Preparing/importing a repository is not proof that a deployment works. After explicit deployment approval, deploy this new project, inspect its logs, then verify its API and stored result before connecting the domain. Do not aim it at the old website's Vercel project.

## 4. Check the approved public deployment

After the domain is correctly connected and HTTPS/redirects work:

```powershell
npm.cmd run verify:production
# Deliberately checks sources and persists only verified changes:
npm.cmd run results:trigger
npm.cmd run verify:production
```

The verifier is read-only and does not invoke publishers. `results:trigger` is a deliberate authenticated production update, so run it only once the intended production deployment is approved and configured. It refuses to send the secret to a different hostname or follow redirects. Do not put the secret in a URL query string.

Vercel Hobby's built-in cron remains daily catch-up. Frequent unattended production checks still need an approved external scheduler or suitable plan. Local `preview:automatic` works only while this computer/process runs. A green local test suite does not establish production quota capacity at 7,000 visits/day.

Once live, verify the site in Google Search Console and submit `https://sridevicharts.com/sitemap.xml`.
