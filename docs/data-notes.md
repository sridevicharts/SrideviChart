# Imported data and audit limits

## 27 November 2026 refresh

The local seed now contains **3,156 dated entries through 26 November 2026**. Nine missing recent dates, 18–26 November, were added from fresh approved Day source comparisons. Saved full results were not overwritten. Source agreement, panna ordering, jodi arithmetic and explicit week/date ownership were checked. Evidence is under `audit/chart-refresh-2026-11-27T04-49-16-500Z/` and `audit/chart-refresh-2026-11-27T04-50-22-792Z/`.

The final comparison found matching dated results for 23–25 November after handling a source layout that omits today's not-yet-open cells and, on another page, the final row end tag. Only complete past-day triples are retained; today's omitted cell is not treated as a closure. Regression tests cover both layouts. The latest result remains **880-68-369 on 26 November**, not assigned to 27 November from an undated hero.

The 33 previously unresolved historical dates remain unverified. The report's 34 missing dates includes 27 November, which was still before the configured Day opening at the time of this check. The scan also retains 18 disputed historical candidates and 56 existing dates where at least one comparison source differs; it does not silently replace settled records.

Automatic collection remains inactive in the default local preview. At this review there was no `.env.local`, process `DATABASE_URL`/`CRON_SECRET`, or linked `.vercel/project.json`. This does not establish the state of any deployment configured outside this workspace. The Vercel/Neon runtime is implemented but needs actual private settings, database initialization and an approved deployment.

## 17 November 2026 refresh

The current local archive now has **3,147 dated entries through 17 November 2026**. Added 16 November `577-99-667` and 17 November `115-73-229` after fresh comparison of the approved live pair and the listed historical comparison sources. The 16 November full result agrees across three dated panel sources. The 17 November result has dated panel agreement and agreement from both approved live blocks. Both pass zero-last panna ordering and jodi arithmetic. No previously saved record was overwritten.

Raw source evidence and per-date comparisons are under `audit/chart-refresh-2026-11-17T09-00-00-260Z/` and `audit/chart-refresh-2026-11-17T09-02-45-069Z/`. Some source tables omit future weekday cells or closing row tags; the parser now accepts an exact current-week elapsed-day prefix and stops at the next row start. Historical short rows remain rejected. Regression tests cover both layouts.

The scan found 18 currently disputed candidate dates and 56 existing dates for which at least one source differs from the stored record. Existing results remain unchanged; disagreement is recorded for review, not resolved by majority guessing. **33 historical dates remain missing.** This refresh does not establish an error-free or fully independently verified historical archive. The section below describes the original imported snapshot before this refresh.

Read-only input: `C:\Users\Hamza Computer\Downloads\sridevi-night-chart\sridevi\data\sridevi-day.json`.

The new project's copied seed has **3,145 entries**, 5 March 2018–15 November 2026. All entries pass date uniqueness, panna ordering, digit sums and status validation. Original date strings, status and per-record provenance were retained. The first jodi is `08`, kept as a string. Future dates are not displayed as results.

The reference audit document describes the earlier 3,143-entry snapshot through 13 November. The accessible dataset additionally includes 14 November `279-81-236` and 15 November `699-41-560`, with dated-source-agreement provenance. That explains the count difference; the old audit was not rewritten to imply an independent re-audit. A preserved copy is [archive-audit-reference.md](archive-audit-reference.md).

That audit documents 3,015 matching dated-panel entries and 127 entries with a valid panel and corroborating jodi, plus explicit closure information. Matching a jodi does not independently validate both pannas. It lists 33 withheld dates. Those dates were preserved as gaps. No template numbers, source predictions, old branding, old IDs or old credentials were imported. Raw current-source fixtures contain publisher HTML and are test evidence only; they are not served in `dist/`.

On 16 November the two live source blocks both returned `699-41-560`; it matches the 15 November seed. The parser accepts the publisher's identical top/bottom live blocks but rejects conflicting duplicates. The fresh check made no dataset changes. A web-search snapshot earlier in the task had a different, older hero; fetched local HTML is recorded in `fixtures/source-*.html` and the dated check report in `generated/source-check.json`.

The current-source comparison is not a re-audit of every historical entry. Unknown historical cells remain `–`. Confirmed closure records show `**`. Legacy jodi-only entries can be preserved without invented pannas. New automated closure publication requires explicit dated no-result evidence from both approved sources; a starred or blank chart cell is insufficient. Source outages cannot create closures.
