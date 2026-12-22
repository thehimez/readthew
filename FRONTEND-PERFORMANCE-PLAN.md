# Read the W — Frontend Performance and UI Responsiveness Plan

## Scope and guardrails

This is an audit and implementation plan only. No application behavior or architecture has been changed for this plan. Preserve current URLs, SEO, branding, layouts, editorial rules, membership and credit enforcement, payments, and server-side authorization. Do not introduce infrastructure or dependencies without measurements that justify them.

Priority means expected user impact balanced against implementation effort and risk: **P0** is an evident interaction defect or measurement prerequisite; **P1** is a likely high-impact improvement; **P2** is a targeted optimization dependent on evidence; **P3** is optional polish.

## 1. Current architecture assessment

- The app uses Next.js 16 App Router with a root layout, a public optional catch-all route in `app/[[...path]]/page.tsx`, a dedicated `/studio` route, server actions, and a mixture of server and client components. There are no route-level `loading.tsx` files in the current file tree.
- Public article and listing rendering is mostly server-side. `lib/content.ts` has cached public listing/story reads, while protected article bodies go through `body_for` and `article_v2_for` with user context. Public reads and protected member-specific reads therefore need different loading and caching paths.
- Authentication and application context are in `lib/db.ts`. The shared context is React request-cached; public settings, signed asset URLs and public feed/story data have Next cache wrappers. Supabase requests are instrumented when `PERFORMANCE_LOGS=1`.
- Studio navigation is client-side through `StudioShell`; it immediately marks a selected tab pending, then hides current children behind a loading indicator until the next server response. The server page is dynamic and obtains staff context. Studio forms generally submit to the shared `change` server action.
- Demo switching is a client confirmation dialog calling `changeMode`, then closing and invoking `router.refresh()`. The switch receives its state from the server. The status indicator is in the Studio shell and also receives server state. This confirms one avoidable perceived-delay point after server success: visible confirmation waits for a second route refresh.
- The general `Refresh` client component polls `router.refresh()` every eight seconds while visible. Its placement and whether it is mounted on current routes should be verified before retaining or removing it; polling can re-fetch server components and create background network work.
- Many controls are plain server-action forms, which have strong server-side semantics but need review for pending feedback. Some interactive components are deliberately client-side: navigation, article interactions, modal/search, editing fields, queue controls, uploads, and analytics charts.
- The root layout is minimal and has no explicit font loader. `app/ui.tsx` uses raw `<img>` elements for covers and logos. Actual image origin, dimensions, cache headers, duplicate requests, and LCP impact need browser/network evidence before migration to `next/image` or other changes.
- Existing tests include Playwright specs and a performance capture script, but the latter records a few navigation/resource metrics at a fixed local URL. It does not currently provide reliable LCP (observer is installed after navigation), INP, interaction timing, server-success-to-visible timing, or representative Studio authenticated flows.

## 2. Confirmed causes and suspected causes

### Confirmed from code

1. **Demo mode has an extra post-success refresh** (P0). `app/studio/mode-switch.tsx` waits for `changeMode`, closes the dialog, and calls `router.refresh()`. The server action already persists and verifies the mode, invalidates paths/tags and redirects/refreshes through its action flow. The second refresh is a likely source of delayed confirmation and duplicate data work. Measure before changing the protocol; preserving authoritative persisted state and access-policy invalidation is mandatory.
2. **Studio tab navigation hides all current page children while a route transition is pending** (P1). `app/studio/studio-shell.tsx` shows a generic loading region in place of `children`. Keeping the shell and possibly the prior tab content visible with an explicit pending indication may improve perceived response, but stale protected/admin content and URL-state consistency must be reviewed.
3. **A periodic full router refresh exists** (P1 investigation). `app/client.tsx` refreshes every eight seconds when mounted and visible. Confirm mount locations and purpose, request count and resulting UI behavior. If it is only being used for stale content, replace it with targeted refresh or event-driven state only after proving equivalent freshness.
4. **No route-level loading boundaries exist** (P1). Slow server work can delay useful content on routes without a nearer Suspense/loading boundary. Adding boundaries is safe only around independently fetchable sections; access checks must finish before any protected content is streamed.
5. **The primary public route contains many page families and query-sensitive branches** (P1 investigation). Its page body and metadata read public context, and selected pages read `searchParams`; article routes use a shared server component. Public cached data does not alone prove the complete route is statically renderable. Check current Next build route output and dynamic reasons before changing it.
6. **Images use raw `<img>` tags** (P2 investigation). There is no evidence yet that image transfer or decode is a top bottleneck, nor that configured Supabase URLs fit Next image optimization safely.
7. **Most Studio changes use broad path/layout invalidation** (P1 investigation). Settings writes invalidate `revalidatePath("/", "layout")`; broad invalidation can cause extra reads. Determine which components and caches depend on each setting before narrowing invalidation.

### Suspected; measure before implementing

- Server component latency may dominate route loading because of authentication, IP throttling, Supabase round trips, sequential query chains, or cold starts. Existing `[perf]` logs help but lack trace/request correlation and cache hit/miss visibility.
- Client hydration or a large client bundle may delay usable interaction. A source scan alone cannot establish bundle cost or hydration delay.
- Article cover images, company logos, fonts, analytics, and below-the-fold content may compete with LCP or delay layout. Measure resource priority and element-level LCP attribution.
- Some forms may feel delayed because the UI waits for a redirect or full server response without a pending state. Audit the `Form` wrapper and each mutation’s semantics rather than applying optimistic updates universally.
- Dropdown and dialog delays may result from server data, event handlers, CSS, hydration, or browser/device constraints. Use a click-to-feedback trace to distinguish them.
- Vercel/Supabase region distance and Supabase query time could contribute, but require deployment configuration and request measurements; do not change regions based on assumption.

## 3. Route-by-route loading strategy

| Route family | Primary content | Supporting content | Safety/rendering strategy |
|---|---|---|---|
| `/` | Shell, heading, editorial feed text/cards | Logos, recommendations, secondary widgets | Keep public shell and safe teaser data server-rendered/cached. Stream independent widgets only after confirming they cannot include restricted bodies. |
| `/discover`, `/comparisons`, `/gaps`, `/breakdowns`, `/perspectives` | Heading and public feed | Company details, images, secondary recommendations | Reuse safe public feed cache. Stream or lazy-load secondary areas. Gap teasers remain subject to current launch/access policy; never cache protected gap bodies. |
| `/articles/[slug]` | Heading, summary, published article body when public access allows | Related market gaps, company sidebar, images/references | Public metadata and public article content can be cached only where access mode permits. Protected body must remain behind server authorization/RPC and cannot be included in shared cache. Render heading/summary before independent sidebar work when Next route composition permits. |
| `/gaps/[slug]` | Public teaser only when policy permits | Protected full gap body | Keep full body user- and entitlement-authorized, uncached across users. No stale-while-revalidate path may serve body after entitlement/mode changes. |
| `/companies`, `/companies/[domain]` | Company and relevant story text | Logos and related modules | Public cached company/editorial data; size and lazy-load logos except actual LCP image. |
| `/membership` | Heading, current mode, plan summary | Prices and registration actions | Plan configuration may be cached with targeted invalidation. Auth-dependent account CTA stays isolated. Respect demo/payment rules. |
| `/account`, `/saved`, `/unlocked`, `/tracking`, `/funding` | Authenticated identity and user-specific data | Lists and activity | Dynamic and private. Authorize before streaming any user data; no public/shared response caching. Paginate only if measurement shows large list costs. |
| `/search` | Query and result text | Logos | Query-dependent; avoid broad public cache keys or private result mixing. Debounce only if search is client-triggered and measured. |
| `/studio` overview/content/library/analytics/inbox/settings/editor/queue | Persistent Studio shell and current panel | Charts, previews, secondary counts | Keep server authorization on every request/action. Add route/panel-specific loading states; retain a stable shell and render panel boundaries independently where safe. Never optimistically report an administrative mutation as saved before server confirmation. |
| Auth callback/login | Action/result message | Provider redirect | Preserve provider security and local-destination validation; immediate form pending feedback, no unnecessary client rendering. |

## 4. Component and interaction inventory / strategy

Classifications:

- **Instant local UI:** theme toggle, mobile menu, sidebar collapse, opening/closing dialogs and tabs local to a view. Update locally on the click; respect reduced motion.
- **Safe optimistic mutation:** only reversible, user-specific changes whose server semantics are unambiguous, such as a bookmark toggle if the action returns authoritative outcome. Add rollback and stale-response protection. Do not include payment, credits, roles, subscriptions, publishing, deletion, or launch mode without server confirmation.
- **Server-confirmed sensitive mutation:** demo mode, publish/withdraw, story lifecycle, user role/subscription, organization assignment, credit unlock, payment-related settings, and access flags. Show immediate pending state, prevent duplicate submits, return authoritative result, then update the corresponding UI. Preserve errors/rollback and invalidate relevant caches.
- **Navigation:** standard Next `Link` where possible, with pending visual state and route-specific loading boundary. Preserve modifier-click/new-tab behavior and current URLs. Prefetch only a measured small set of likely destinations.
- **Long-running background work:** generation queue and uploads. Acknowledge the action immediately, expose durable job/upload state, and poll or subscribe only where needed. Avoid refreshing the entire Studio every few seconds.

| Component/file | Audit finding / proposed interaction treatment |
|---|---|
| `app/studio/mode-switch.tsx` | P0: remove the redundant client `router.refresh()` only if server-action return semantics already refresh server-rendered props; otherwise make `changeMode` return the saved settings and apply them after confirmation, followed by targeted reconciliation. Test demo and commercial transitions, failures, duplicate submits, and access invalidation. Dialog opens locally and immediately; pending state starts on confirm. |
| `app/studio/actions.ts` | P0/P1: map each operation to an explicit result and narrow invalidation matrix. Avoid redirects where inline confirmation is preferable, but retain redirect for create/edit flows where URL navigation is meaningful. Keep per-action authorization and rate limit. |
| `app/studio/page.tsx` | P1: split expensive tabs/panels only where independent and authorized; parallelize independent reads; avoid querying data for inactive panels. Maintain shared shell. Measure panel query duration/count. |
| `app/studio/studio-shell.tsx` | P1: preserve shell and possibly previous panel during pending navigation; use route/panel skeleton sized to avoid layout shift. Decide stale content behavior per sensitivity. Review Link prefetch cost and current manual transition. |
| `app/studio/form-feedback.tsx`, `app/studio/page.tsx` `Form` | P1: audit all forms for click-to-pending latency, duplicate submission, field reset, success/error placement, and server-action return/redirect behavior. Native forms can stay server-driven; do not migrate wholesale to client state. |
| `app/client.tsx` `Refresh` | P1: establish whether and where mounted. Measure its requests and visual effects. Remove/restrict only if a replacement retains freshness requirements. |
| `app/studio/content-table.tsx`, `inbox-screen.tsx`, `library-screen.tsx` | P2: local filter/sort/tab operations should update synchronously. Measure list sizes before pagination/virtualization. `useMemo` is appropriate only if measured render cost warrants it. |
| `app/studio/generation-queue.tsx`, `queue-page.tsx` | P2: separate queue action pending state from whole-page refresh and avoid repeated complete list reads. Preserve durable server status and authorized actions. |
| `app/studio/asset-upload.tsx` and story editor | P2: show immediate upload progress and clear completion/error; keep file validation and storage authorization on server. Do not optimize images by changing accepted formats without approval. |
| `app/article-v2.tsx` | P2: browser profile client hydration and event handlers. Keep article text server-rendered; load the interactive reader controls only where they materially help. Do not move protected content into a public client payload. |
| `app/ui.tsx` and public page components | P1/P2: isolate secondary widgets and below-fold content behind safe boundaries; ensure content body authorization precedes streaming. |
| `app/client.tsx` `Header`, `ThemeToggle`, `Copy`, `Track` | P2: local interactions should be immediate. Validate duplicate tracking effects under route transitions and keep analytics non-blocking. |

## 5. Recommended rendering and caching architecture

1. Preserve one application and all public URL paths. Separate public-safe, member-only, and Studio data functions by policy; route groups are optional implementation detail, not a prerequisite for streaming.
2. Render safe public editorial text on the server from the existing shared public cache. Cache only fields and records safe for anonymous access. Ensure cache keys include any policy dimension that changes teaser visibility.
3. Keep public full article bodies cacheable only if the access policy explicitly makes them public in that mode. If `articles_login`, paid delay, restrictions, or demo mode affect body visibility, resolve policy server-side before serving a body; use a safe public shell/teaser cache independently.
4. Keep paid market-gap bodies, member library, credits, saved items, account data, membership status, Studio responses and user-specific body reads out of shared caches. Continue using authorized DB/RPC paths for body reads and unlocks.
5. Use Suspense/streaming around genuinely independent secondary regions after proving each boundary cannot leak data. Error boundaries should not convert authorization/query failures into public content.
6. Build an explicit invalidation map: story publish/edit/withdraw → public story/feed/sitemap tags; demo and access-setting changes → policy-sensitive public caches and route state; membership plan changes → plan display; individual subscription/organization assignment → user-specific membership read only. Continue invalidating server-rendered Studio state after server confirmation.
7. Prefer request-level dedupe for identical reads in one render. Avoid stale public-while-revalidate for private/protected payloads. Measure cache hit/miss at the app layer; Supabase query timings alone do not reveal a cache hit.

## 6. Images, fonts, motion and layout

- First capture image request/response bytes, cache headers, dimensions, decode time, duplicate URL occurrences and LCP element. Optimize only confirmed large/critical images.
- If using `next/image`, document allowed remote Supabase image hosts and confirm signed URL expiry/caching behavior. Set responsive `sizes`, intrinsic dimensions, and lazy load below-fold assets. Prioritize only the actual LCP image; do not mark all cards eager.
- Consider converting public immutable image URLs to stable public storage URLs only when storage policy proves they are public. Keep private signed URLs isolated and avoid generating them in public feed render paths.
- No `next/font` configuration is currently present. Inspect computed font files and network waterfall. If remote fonts are requested, assess self-hosting/subsetting and fallback metrics; do not alter brand typography by assumption.
- Standardize control transitions around 100–200 ms using transform/opacity where appropriate; avoid delaying content with entrance animation. Add `prefers-reduced-motion` behavior and preserve existing motion where users rely on it.
- Give skeletons/image frames stable dimensions only for sections with measurable loading/layout shift. Never use a skeleton in place of primary text that is already available.

## 7. Measurement and test strategy

### Baseline and instrumentation

- Run the same browser and device profiles before and after each phase: desktop and 390px mobile, cold and warm navigation, signed-in Studio owner and anonymous reader. Use production telemetry or a production-like deployment for claims about actual users; local timings are not production evidence.
- Record TTFB, FCP, LCP with LCP observer registered before navigation, INP/event duration, CLS, DOM-ready/load, route transition click-to-first-feedback and click-to-stable-content, and server action success-to-visible-state.
- Capture request count, resource type/bytes, image timing and priority, JS bytes, Supabase request count/duration, auth/settings/membership RPCs, throttle time, app cache hit/miss, cold/warm server duration, and Vercel function region/cold-start where available.
- Add a correlation/request ID across page render, server action, Supabase instrumentation and browser trace where supported. Log operation/route/duration/status and cache status, never secrets, tokens, private body data, or user identifiers that are not necessary.
- Use React Profiler and browser Performance panel on the largest routes and controls. Capture a trace for Studio mode confirmation, publishing, form save, article navigation, image loading and an authenticated member route.
- Baseline is currently **not established**: existing `tests/performance.capture.mjs` provides limited local resource metrics and does not reliably capture post-navigation LCP/INP or action latency. No performance improvement is claimed here.

### Automated coverage

- Existing: `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`, and Playwright specs under `tests/*.spec.ts`.
- Extend Playwright with traceable assertions for shell/primary-text visibility, navigation pending feedback, no duplicate submission, mode server success reflected without full-page reload, mode failure rollback, protected gap/body non-disclosure after demo-to-commercial switch, and anonymous/free/paid/admin access. Keep tests deterministic with controlled network delays.
- Add performance budgets only after representative baselines exist. Candidate budgets: no regression in p75 click-to-feedback, route TTFB/LCP, JS bytes, query count and CLS. Set numeric thresholds from the measured baseline and product target, not guessed values.

## 8. Prioritized implementation phases

### Phase 0 — Measurement foundation (P0, low risk)

- Correct and extend the Playwright capture to install observers before navigation and collect Web Vitals plus interaction timings.
- Record the exact mounted routes for `Refresh`, current cache and query behavior, browser resource waterfall, server logs, Vercel deployment region, and representative anonymous/member/owner sessions.
- Acceptance: repeatable baseline artifact with cold/warm and desktop/mobile runs; no sensitive content in logs; each major route and interaction represented.

### Phase 1 — Immediate interaction feedback and mode switching (P0, medium risk)

- Refactor demo mode mutation to return authoritative persisted state, avoid redundant refresh where framework action reconciliation suffices, and update all affected UI only after server confirmation. Keep targeted invalidation and per-action owner checks.
- Audit shared form feedback; add pending and duplicate-submit behavior consistently without changing form outcomes. Add rollback/error UI for any optimistic low-risk interaction.
- Acceptance: dialog appears immediately; confirmation produces a pending indication on the same interaction; on success labels and switch show the persisted mode without an unnecessary second request; on failure the prior state remains and a clear error appears; cache/access tests pass.

### Phase 2 — Shell-first routes and streaming (P1, medium/high risk)

- Add route/panel loading boundaries and split independently fetched secondary sections. Keep heading and public text first. Keep protected data behind authorization before streaming.
- Improve Studio panel pending strategy and only add prefetching for likely routes after network-cost tests.
- Acceptance: useful text/shell appears before slow secondary work; stable layout; no private content in anonymous HTML/RSC/cache; route URLs, metadata, responsive layout and SEO unchanged.

### Phase 3 — Query/cache/invalidation alignment (P1, medium risk)

- Produce an operation-to-query and invalidation matrix. Narrow broad path invalidation where correctness tests prove safe. Add cache telemetry and request correlation.
- Verify public editorial cache by launch mode and content state; retain authoritative checks for article/gap access and membership. Review all `router.refresh()` and periodic refresh uses.
- Acceptance: no regression in publication/withdrawal/demo/membership visibility; fewer duplicate requests or measured lower wait for changed routes; protected payload never appears in shared cache.

### Phase 4 — Asset, bundle and render work (P2, medium risk)

- Optimize only identified LCP images, duplicate downloads, font transfers, oversized client modules or expensive lists. Prefer server components for static text and targeted dynamic imports for below-fold nonessential interactions when bundle/profile evidence supports it.
- Acceptance: documented before/after bytes/timing/render profile on representative devices with unchanged visual QA and accessibility.

### Phase 5 — Motion and polish (P3, low risk)

- Harmonize press, pending, modal, dropdown and reduced-motion feedback; tune perceived transitions without delaying content or introducing route entrance effects.
- Acceptance: keyboard/assistive behavior remains correct; 100–200 ms interaction motion where suitable; reduced-motion path verified.

## 9. Security and regression risks

- Streaming can reveal a protected component if authorization is postponed inside the boundary; authorize before emitting any protected markup or serialized props.
- Shared cache keys that omit demo/access settings or content status can expose stale paid bodies or withdrawn stories. Keep private content uncached and invalidate policy-sensitive public views.
- Optimistic updates can falsely imply publication, payment, subscription, credits, roles or launch mode changed. Use server-confirmed state for these operations and reconcile failures.
- Broad revalidation reduction can leave stale pages, metadata, feeds or access modes visible. Validate publication, edit, withdrawal, mode transition and membership updates in automated tests.
- Keeping old Studio panel content while navigating risks confusing stale admin state; do not retain content across user or role changes.
- Aggressive prefetching can create more Supabase work and bandwidth. Measure requests per navigation.
- Image host configuration can unintentionally permit arbitrary remote fetches or break expiring signed URLs. Restrict hosts and preserve current storage policies.
- Removing `Refresh` without discovering its freshness contract may leave queue/activity indicators stale. Replace only with proven targeted refresh/event semantics.

## 10. Rollback plan

- Ship each phase independently behind existing behavior or a narrowly scoped feature flag when practical. Keep the old server-authoritative mutation path available until mode transition and access tests pass.
- For rendering and cache work, revert only the affected boundary/data loader and keep existing secure RPC authorization intact. Never roll back by exposing protected data or disabling rate limits.
- Compare the same metrics and access tests before and after. Roll back a phase if protected-content tests fail, mode/entitlement state diverges, core URL/SEO/layout behavior regresses, or agreed performance budgets worsen.
- Record deployment/build identifier, environment, route, browser profile, trace/log links and cache state with every performance comparison.

## 11. Review decision requested

Recommended order is Phase 0 measurement, then Phase 1 demo/form responsiveness, then Phase 2 safe shell-first streaming, followed by invalidation and evidence-led asset work. This document is the requested review artifact; major architectural changes should wait until the plan is reviewed.
