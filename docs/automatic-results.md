# Vercel daily results and durable history

The live pair remains exactly:

- `https://matka-tips.org/record-chart/sridevi-jodi`
- `https://sattamatkajodi.com/record/sridevi-satta-penal-chart.php`

Named Day hero blocks are isolated from ads, scripts, comments and hidden examples. Identical duplicated hero blocks on one page still count as one publisher. Pannas must follow zero-last ordering and their digit sums must reproduce the jodi. Shared opens can publish before their closes. Close digits remain unknown until corroborated.

All market dates use Asia/Kolkata. Undated new opens need fresh same-day observations at/after 11:35 and through 15:00 IST. A verified pending open can accept its corroborated close later that day. After midnight, dated evidence is required for an old pending close. Genuine repeats require explicit dated support. Future dates and conflicting settled records are not published. Empty/star cells and timeouts do not establish a closure.

## Save flow

1. A visitor live request or authenticated daily cron attempts the PostgreSQL lease.
2. Only a due lease owner fetches sources. Other requests read saved state.
3. The daily cron also compares the preceding two days on `suratmatka.in` and `sattamatkaoffice.com`, the approved historical comparison sources. Both explicit dates and full results must agree. These dated recoveries become the baseline before live inference.
4. Changed rows, provenance, chart overlays and the compact public snapshot are written in one PostgreSQL transaction. A fencing token rejects old lease owners, and database checks also reject settled-result conflicts.
5. The saved publication is read back and its version checked. No unchanged result rows or identical snapshots are repeatedly rewritten. Small check timestamps and leases are separate operational writes.
6. Browser polling refreshes the result card and both charts from the same saved records. No deployment or Git commit is needed for daily results.

Raw full source archives are never cached in the live store. Parsed source records are trimmed to today and the two preceding days before live reconciliation. The public snapshot is capped below 8 KB. Full history lives in PostgreSQL and static archive assets, not server memory, `/tmp`, an evictable cache or a serverless filesystem.

## Schedule and outages

Hobby has one configured daily catch-up cron at 10:15 UTC / 15:45 IST nominally. Its timing may vary within the hour. Live requests remove dependence on that job's exact time while visitors are present. Frequent unattended checks need an external scheduler or a suitable Vercel plan; none is configured. The authenticated endpoint can be called by such a scheduler later without changing result rules.

Source failure retains the saved publication and marks verification unavailable. Database failure serves the static seed as an explicitly unavailable fallback rather than claiming it is the latest verified result. The readiness endpoint fails when storage is not configured/initialized. Retry/catch-up remains bounded to three dates; do not invent missing older results after a long outage.

Deployment verification uses `/api/status` followed by `/api/live?read_saved=1`, comparing the reviewed build, actual durable version and public saved payload without invoking source fetching. After approved deployment, separately exercise a source check and confirm an accepted result is visible in PostgreSQL and an open public browser tab.
