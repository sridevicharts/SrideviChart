# Final local launch audit — 27 November 2026

**Verdict: local technical SEO passes. Production results infrastructure and public-host verification are still required before an unattended live launch.** Nothing has been pushed, deployed or connected to the domain by this task.

## Verified locally

| Check | Result |
| --- | --- |
| Production build | Passed |
| Result-policy and PostgreSQL tests | 49 passed |
| Node 22-targeted API bundles | All four compile and execute safely |
| Browser suite | Years, All, date search, shared archive downloads, retries, manual refresh, automatic polling, mobile, legal navigation and 404 passed |
| Indexable pages | All six return 200 locally |
| Titles and descriptions | Present and unique on every indexable page; requested homepage metadata preserved |
| Canonicals | One self-referencing HTTPS non-www canonical per indexable page |
| Social metadata | Page-specific titles/descriptions/URLs, supplied 1200×630 PNG preview |
| Headings and content | One H1 per page; ordered H2/H3; current-year charts, article copy and FAQ answers exist without JavaScript |
| robots.txt | Present; main pages/assets and public rendering APIs allowed, administrative API paths blocked |
| sitemap.xml | Valid XML containing exactly the six canonical indexable URLs; no 404/API URLs |
| Structured data | Valid JSON; WebSite, WebPage, AboutPage, ContactPage and FAQ content match their pages |
| Links and images | Discovered internal links and supplied logo, icon, social and font assets load |
| Mobile | No body overflow at 320, 390 or 760 pixels; hamburger and centered H1 work |
| Unknown routes | Real HTTP 404, noindex, no homepage fallback |
| Console/CSP | No normal-page JavaScript exceptions or CSP/browser errors observed |
| Local automatic fetching | Active with durable local PostgreSQL; successful checks and timer ticks verified; saved state survived a preview restart |

The machine-readable report is `test-results/launch-audit.json`. Run `node scripts/audit-launch.mjs` against the running preview to repeat the audit. Browser results and API bundle details are also under `test-results/`.

## Fixes made during this audit

- Allowed `/api/live` and `/api/archive` in robots.txt so search renderers can retrieve fresh chart data. Their JSON responses still carry `X-Robots-Tag: noindex`. Authentication, not robots.txt, protects the cron route.
- Added permanent-redirect configuration for root and informational-page `index.html` alternatives. The existing non-www and trailing-slash configuration remains. These redirects have been inspected in configuration; they still require testing on Vercel itself.
- Added the supplied brand icon at conventional `/favicon.ico` and `/favicon.svg` fallback URLs.
- Added social preview dimensions and made the outer API-error response noindex.
- Qualified unsupported claims about complete history, a fixed annual holiday calendar, guaranteed instant publication and routine human checking. Removed the unsupported Morning alias. The archive's real gaps, partial-open publication and corroboration limits are now explained consistently, including in the FAQ schema.
- Removed the leftover source-verification footer label previously requested to be removed, and replaced prelaunch-only privacy wording with a description of the production configuration.
- Added graceful local automatic-preview shutdown to close its saved database.

The FAQ markup describes visible content; it is not a promise of a Google FAQ rich result. Google has retired that search feature. See [Google's documentation update](https://developers.google.com/search/updates#june_2026). Robots.txt controls crawling, not security or guaranteed indexing; see [Google's robots.txt explanation](https://developers.google.com/search/docs/crawling-indexing/robots/intro).

## Required before production go-live

1. Create the new site's Neon Free database, privately configure `DATABASE_URL` and `CRON_SECRET`, and run the idempotent database setup. No such settings or linked Vercel project were found in this workspace during this audit. Do not paste secret values into chat.
2. After explicit owner approval, deploy this new project to Vercel and verify its actual build, saved result, cron authentication, edge caching and public result update. The local PostgreSQL instance is not the production Neon database.
3. Connect the approved domain and verify HTTPS, www/non-www and index/trailing-slash redirects, canonical responses, robots.txt, sitemap and real 404 on the final hostname.
4. For frequent checks when there are no visitors, configure an approved external scheduler or review a suitable Vercel plan. Hobby's configured daily cron is catch-up, not a minute-precision live schedule. See [Vercel's current cron limits](https://vercel.com/docs/cron-jobs/usage-and-pricing).
5. Check actual usage against the requested 7,000 visits/day. Vercel Hobby and Neon Free capacity is not guaranteed for this workload; no paid upgrade has been enabled. See [architecture and budget](architecture.md).
6. Verify ownership in Google Search Console and submit `https://sridevicharts.com/sitemap.xml` after the public site works. No Search Console ID or verification record has been invented or installed.

The static seed has 3,156 dated entries through 26 November 2026. The 33 unresolved older historical gaps remain unverified. Successful technical checks do not establish that every historical result is independently correct, nor do they prove that an unconfigured production deployment is operational.
