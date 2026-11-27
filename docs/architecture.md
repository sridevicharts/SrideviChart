# Vercel Hobby + Neon: architecture, costs and limits

Checked against official documentation on 17 November 2026:

- [Vercel Hobby included usage](https://vercel.com/docs/plans/hobby): 1 million CDN requests, 1 million function invocations, 100 GB fast data transfer, 10 GB fast origin transfer, 4 active CPU hours and 360 provisioned-memory GB-hours per usage cycle.
- [Hobby cron limits](https://vercel.com/docs/cron-jobs/usage-and-pricing): each cron runs at most daily and can execute anywhere within its scheduled hour. A minute-frequency cron is not Hobby-compatible.
- [Vercel Function usage](https://vercel.com/docs/functions/usage-and-pricing) and [Node runtime](https://vercel.com/docs/functions/runtimes/node-js): this site uses Node functions with a configured 60-second maximum. Source fetches have separate 10-second timeouts. CPU, memory and invocations remain metered.
- [Neon Free](https://neon.com/pricing): 100 CU-hours/month, 1 GB PostgreSQL storage and 5 GB public network transfer per project; compute scales to zero after five idle minutes. At 0.25 CU, 100 CU-hours covers about 400 active hours/month. A continuously awake 0.25-CU database uses about 180 CU-hours in a 30-day month, exceeding Free. Limits can suspend compute without deleting the data.
- [Neon serverless driver](https://neon.com/docs/serverless/serverless-driver): parameterized SQL over HTTP; database functions provide atomic multi-row publication.

## Request path

HTML articles, legal pages, fonts, brand assets and historical chart JSON are static. There is no SSR framework or ISR. Panel and jodi charts share each requested year file. Current-year tables are present in initial HTML.

`GET /api/live` checks the database's shared due time and attempts a 90-second lease. Only one instance fetches sources; other invocations return saved state. No process cache is the result authority. Due checks are normally every minute during 11:35–15:00 IST or while a recent close is pending. A fully saved today and yesterday allow a 30-minute check interval; other idle checks use 15 minutes. Cooldowns end at the next publication-window boundary or IST midnight, preventing a pre-window check from hiding the next open.

Browser polling remains every two minutes during publication/pending-close periods, every 15 minutes idle and every 30 minutes after completion. Hidden tabs do not poll. Visibility changes and manual refresh still work. CDN freshness uses `Vercel-CDN-Cache-Control`, 10 seconds during the active period and at most five minutes outside it, clipped at publication/midnight boundaries. Browser freshness is zero, downstream CDN caching is disabled and there is no stale-while-revalidate. Vercel CDN HIT behavior must still be measured in an approved deployment. Never assume all requests are cache hits or that CDN requests are unmetered.

At publication, planned freshness is the next shared source check (normally <=60 seconds), plus the next browser poll (<=120 seconds), plus up to 10 seconds of CDN freshness and actual fetch/processing time. External source delays/outages are additional; no exact update time is guaranteed.

`GET /api/archive` returns database publications added since the original static import, including gap-filling dates; one download is shared by both charts. It has a 30-second CDN freshness cap. Rebuild static archives and prune overlay rows only after exact content has been verified in the deployed static seed. Do not prune by date alone.

`GET /api/status` and `/api/live?read_saved=1` never fetch sources. They expose the actual build and durable publication version for lightweight deployment verification. Missing database configuration or schema/seed fails readiness; a public seed fallback is marked unavailable and is not proof that automation works.

## Daily automation on Hobby

The configured daily job is nominally 15:45 IST (`15 10 * * *` UTC), after the usual watch period. It uses a bearer `CRON_SECRET`, checks both live sources, and checks two approved historical panel sources for the preceding two days. Dated catch-up is merged into the stale baseline before an undated live date can be inferred. Concurrent cron/visitor updates share the same lease. Vercel's daily job may start during the following hour; it is catch-up, not the live timing mechanism.

Without visitors, this setup has only that daily check. Timely unattended late-close retries require an external scheduler calling `/api/cron` with the bearer secret, or a suitable Vercel plan. The endpoint is ready for that integration; no external scheduler, paid plan or account has been enabled. Outages beyond the bounded three-day source window need evidence-reviewed import.

## 7,000 visits/day calculation

For a ten-minute visible publication-period visit, allow one initial live request, five polls and one archive overlay: **49,000 dynamic HTTP requests/day**, or **1.47 million over 30 days** before extra manual refreshes and visible-tab events. Without CDN hits, this is above Hobby's 1 million function invocations. Real CDN hits reduce function invocations, not the CDN request count. At this traffic, only about **4.76 CDN requests/visit** fit a 1 million monthly CDN-request allowance, before any operational allowance.

A fresh page also requests HTML, CSS, JavaScript, navigation code, fonts, a logo and icons. Thus even if source checks and functions cache well, the total delivery workload can exceed Free. Browser asset reuse reduces repeat transfer/requests but cannot be assumed for all visits. Long publication-period sessions cost more. The previous Cloudflare daily-request budget does not apply to Vercel.

Neon is the second capacity gate: frequent multi-region cache misses can keep PostgreSQL awake all day. A small dataset alone does not establish free compute compatibility. Database request/response transfer, active CU-hours, function wall time and memory must be measured. The database seed is small relative to 1 GB storage, but PostgreSQL overhead, indexes, overlays and backups also consume storage. Export backups; short Free restore windows are not a permanent backup strategy.

**Conclusion:** the requested Hobby/Neon Free implementation is available for a measured launch, not guaranteed free capacity at 7,000 daily visits. If measured/requested usage exceeds a free quota, alternatives are reducing polling/session requests, redesigning static live-data delivery with separately checked quotas, or reviewing paid Vercel/Neon plans. The owner must approve any paid change. No account, domain, paid plan or billable resource has been created.
