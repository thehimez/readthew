# Read the W performance architecture migration

## Existing route shape

`app/[[...path]]/page.tsx` handles editorial, membership, account and search routes; `/studio` is separate. The catch-all reads `searchParams`. `Reader` gets bodies through `body_for` and `article_v2_for`, which enforce access. `/studio` authenticates the user and role server-side.

## Target route architecture

1. Keep the same URL paths while moving public editorial pages into a public route group, member/account pages into a member group, and Studio into its existing protected group.
2. Keep public static editorial routes free of cookie and search parameter reads. Query driven listing and search UI should be isolated behind client or Suspense boundaries for only those routes.
3. Keep member pages request-bound. Do not share cache entries for membership, credits, bookmarks, unlocks, account state, or role data.
4. Cache only published public teaser/list records. Keep all article and Gap bodies behind per-request server-side authorization (`body_for`); never cache the whole Reader response.
5. Invalidate public editorial data on publish, edit, withdrawal, company visibility and launch-mode changes. Invalidate public image URLs when assets change.

## Implemented stages

- **Stage A:** Public feed cache has a cache key for whether Gap teasers are anonymously readable. Story teaser, settings and public image URL caching are separate from user data. Public signed URLs are generated outside the feed cache and cached for 20 hours against 24-hour tokens. `body_for`, member state, bookmarks and follows are not persistently cached. Studio writes invalidate the public editorial, asset and launch-settings tags.
- **Stage B (partial):** Root layout no longer reads the theme cookie on the server; a small inline boot script applies the saved theme. Catch-all `searchParams` are resolved only on routes that use query values. `/[member]` in the `(members)` group now owns account, saved, unlocked, tracking, and funding URLs, with an authenticated server check and the same existing renderer. `/studio` stays isolated. Public routes remain in the catch-all and still need their own physical route split.
- **Stage C (deferred):** Fully static/ISR route rendering requires completing the physical separation and checking Vercel CDN behavior. The current catch-all still serves multiple access classes and is still reported dynamic by `next build`.

## Rate-limit replacement gate

The Supabase IP throttle remains the default and adds one blocking RPC to each Vercel request with a forwarded IP. `VERCEL_FIREWALL_PUBLIC_RATE_LIMIT=1` bypasses that RPC only for the current explicit public GET allowlist. Enable it only after configuring and verifying a Vercel Firewall rate-limit rule for the same public routes and request methods. Keep the flag unset otherwise; no replacement is active automatically.

No database indexes or deployment regions have been changed. No production speedup is claimed without measurements.
