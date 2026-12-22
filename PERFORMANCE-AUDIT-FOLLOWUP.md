# Read the W performance audit follow-up

## Confirmed code changes

- Public route code no longer runs `auth.getUser()` or the `membership` RPC for anonymous public reads. Protected routes and `body_for` remain server-authorized.
- A separate public feed returns only published, currently available non-Gap stories and visible companies. It contains no bookmarks, follows, member data, or Gap content.
- Public GET routes skip Supabase cookie refresh only for an explicit allowlist. The Vercel IP throttle remains active for all requests. Article and Gap detail routes are not in the bypass list.
- Removed global `private, no-store` headers for allowlisted public reads. Private responses keep `private, no-store`.
- Studio team and membership section queries run concurrently. Studio data is not placed in a shared cache.
- Demo mode action still requires the owner role, writes `platform_settings`, checks the persisted `demo`/`payments` values, and revalidates affected public routes. It returns an action error if persistence is not observed.
- FormFeedback now tracks the pending transition in a ref, preserving its post-save scroll behavior without a synchronous effect state update.
- Opt-in structured timing logs are emitted with `PERFORMANCE_LOGS=1`: Supabase HTTP category/status/duration, auth context, public settings, protected body, public feed, signed URL, staff authorization, and mode change. No IDs, SQL values, or content are logged.

## Static rendering and cache safety

The catch-all stays dynamic. `app/layout.tsx` reads the theme cookie, and the route reads `searchParams`; both vary per request. It also covers account, membership, search, and Gap routes. Enabling static rendering for the entire catch-all would be unsafe. The separate public feed and current public route allowlist narrow data exposure, and the blanket no-store headers are removed only there. Static/ISR content delivery is not claimed: the build still reports `ƒ /[[...path]]` because no public-only route shell has been split from the cookie and query dependent root route.

A follow-up can move static editorial and public article routes into their own route group/layout, with explicit public metadata and `revalidateTag` calls on publish/edit/withdrawal and mode changes. Do that only after adding route-level tests proving paywalled articles and market-gap bodies are never captured in that cache. Current `body_for` authorization remains in Postgres and should continue to protect every body fetch.

## Studio and database notes

Studio page and actions already share a request-scoped React `cache()` context, so nested `staff()` calls in a render reuse the same auth/settings/membership work. Server actions are separate requests and must authenticate again. Settings team queries (2 calls) and membership queries (3 calls) were serial and are now parallel. Many other tab queries are already in `Promise.all`.

Candidate indexes to verify with production query plans:

- `generation_job_events(job, created_at)` for job event joins/history; `generation_job_events.job` currently has no index.
- `story_gap_links(gap)` for reverse gap lookup; the existing primary key covers `(story, gap)` only.
- `audit_logs(created_at desc)` for the recent audit view.
- `generation_jobs(created_at desc)` for queue views and recent-job lists.
- `feedback(created_at desc)` and `founder_applications(created_at desc)` for Inbox ordering.
- Partial `stories(updated_at desc) where status='review'` for review queues; current status/published index does not match this query.

Do not add them without `EXPLAIN (ANALYZE, BUFFERS)` evidence and table-size/write-cost review. Existing primary keys cover common user-ID lookups in bookmarks, follows, subscriptions, organization membership, and gap unlocks. Current migration includes `stories(status,published_at desc)`, GIN `stories(domains)`, and `founder_applications(user_id)`.

## Vercel and Supabase regions

No `regions` setting is present in `next.config.mjs` or Vercel project config. The Supabase project ref is present, but region metadata is not. No region change was made.

## Production measurements to collect

1. In Vercel Project → Settings → Environment Variables, set `PERFORMANCE_LOGS=1` for Preview first, deploy, and repeat the exact same route tests. Query Runtime Logs for `[perf]`, recording p50/p95 by `area` and status. Then enable in Production only for a short controlled window if acceptable.
2. In Vercel Runtime Logs/Functions, record route, region, duration, cold start, status, and request ID for `/`, a published article, `/studio?tab=Overview`, `/studio?tab=Settings`, and the mode action. Preserve timestamps in UTC.
3. In Supabase Dashboard → Reports → Query Performance, inspect slow query and RPC latency for PostgREST, especially `membership`, `body_for`, `article_v2_for`, `throttle`, and settings/story reads. Use Query Performance/SQL editor to run `EXPLAIN (ANALYZE, BUFFERS)` for observed SQL. Avoid logging service-role headers or user content.
4. Compare Vercel Function region from Runtime Logs with Supabase project region from Project Settings → General. Record both and observed network/DB duration before proposing a region change.
5. Use the existing Playwright capture after starting the built app in an environment where localhost bind is allowed: `npm run start -- --hostname 127.0.0.1 --port 3168`; then run `node tests/performance.capture.mjs` (it currently records navigation/resource metrics for home at two viewport sizes). Extend it for published article, Studio, and mode switch only with authenticated test credentials and a disposable project.
6. For mode switching, correlate the browser Server Action request ID and `[perf] area=mode_change` with the settings update and read-back; check Supabase Postgres logs for the `platform_settings` update and verify `demo` after the action. A read-back mismatch or failed update will now return an error from the action.

Production network tests and actual before/after p50/p95 measurements were unavailable in this workspace, so no production speed improvement or root cause is asserted.
