# W Public Article V2 Implementation Plan

## Implementation status (2026-12-20)

- Implemented: shared public article renderer and Studio preview; Quick Read, Full Analysis and Compare modes; comparison filters; sourced-only pricing UI; timelines; profiles/metrics/founders; advantages, customer problems, future scenarios, editorial callouts; citations; protected-gap cards; theme, search, reading progress and responsive CSS.
- Implemented: versioned Zod payload validation, allowlisted visual specifications, numeric-evidence validation, citation cross-checking in worker and Studio save path, prompt file, additive private payload table/RPC, atomic Studio save, and legacy rendering fallback.
- Verified locally: typecheck, lint, unit suite and production compilation. A browser check was run against an isolated synthetic sample app only; it is not evidence about Querio/Tableau production content.
- Not yet complete: the worker still derives a limited V2 envelope from its existing chunk summaries instead of running the full staged extraction/classification/condensation/component-selection pipeline described below; Studio edits V2 through JSON rather than dedicated structured controls; donut visualization currently falls back to a labeled segment display; Querio/Tableau has not been converted because the local database is unavailable; migration and live public rendering have not been exercised against a local Supabase instance.
- This branch is therefore not ready to deploy as the complete acceptance-tested system. No production record, migration, or paid AI request was used.

## Existing architecture and findings

- Public stories resolve through `app/[[...path]]/page.tsx`; `findStory` only returns published records and `body_for` is the server-side gate for article bodies and protected gaps.
- Public bodies currently use `sections`, `refs`, and `matrix`. The Studio `save_story` RPC persists those fields; the worker parses research into this legacy editorial shape and stores recoverable raw research in `research_inputs`.
- `unlock_gap` enforces origin eligibility, membership credits, duration, and revisit rules transactionally. Keep this function and its plan semantics intact.
- The approved HTML uses a sticky brand header, a two-column article hero, sticky three-mode bar, brief/profile/comparison/pricing/timeline/advantages/problems/future/opinion/gaps/references sections, a sticky outline, citation dialogs, theme, save/share, responsive breakpoints, and a reading-progress indicator. The screenshot supplied with the request confirms the prototype’s overall layout. A browser executable is installed on the host, but browser automation must use its explicit application path because Playwright’s managed Chromium is not installed.
- Current generation validates a Markdown-derived editorial object, preserves jobs/checkpoints, and does not publish automatically. Keep bounded chunk/retry recovery and add structured payload validation alongside existing import compatibility.

## Problems to address

- The public reader renders plain section prose and a raw matrix; it has no reading modes, structured profile, comparison filters, citation drawer, or prototype layout.
- The current schema cannot express takeaways, typed claims, profiles, metrics, timelines, visual selection, verification state, or stable component/claim IDs.
- The legacy parser and editor must remain usable for unconverted stories. Private gap material must continue to be served only through the gated body RPC.
- Prototype-only sample pricing, dates, and statistics must not be copied into live records or presented as verified data.

## Frontend and reusable components

- Add a server-rendered `ArticleV2` that composes `ArticleHeader`, `ArticleHero`, `ReadingModeBar`, `QuickBrief`, `CompanyProfiles`, `ComparisonMatrix`, `MetricGrid`, `Timeline`, `AdvantageCards`, `ProblemCards`, `PerspectiveCallout`, `ProtectedGapCards`, `ReferenceDialog`, `ArticleOutline`, and `ReadingProgress`.
- Use one structured record for all modes; Quick Read condenses that record, Full Analysis reveals detailed sections, and Compare filters its comparison dimensions. Hydrate only the small interactive controls, not the article body.
- Render supported visual components from an allowlisted discriminated union. Avoid arbitrary HTML and scripts. Add responsive layouts, dark-mode variables, keyboard focus and accessible text alternatives.
- Keep the legacy reader as a Markdown-safe fallback until each story has a reviewed V2 payload.

## Structured content and database

- Add versioned Zod and TypeScript schemas for public article content, claims, sources, company/founder profiles, metrics, comparison dimensions, timeline entries, takeaways, component specs and review metadata.
- Add an additive `story_article_v2` table keyed by the existing story UUID. Keep it inaccessible to `anon` and `authenticated` table reads; expose it only from a `body_for`-gated RPC for public rendering and staff preview. Never include private market-gap content in this payload.
- Extend the Studio save RPC to persist the structured payload atomically with existing metadata and sections. Existing rows with no V2 record continue through legacy rendering. Raw research remains in `research_inputs`.
- Keep migration and rollback SQL documented. Do not run against production or rewrite/delete content.

## Worker and prompts

- Store a versioned structured-output prompt in `supabase/functions/process-content-jobs/prompts/` and import it into the worker. Retain the existing configured provider/model, checkpointing, idempotency and draft-only persistence.
- Add stages for evidence extraction, classification, condensation, typed structured extraction, component selection, and validation. Claims must cite source IDs, distinguish evidence from opinion, and keep task notes/gaps in the private output branch.
- Reject fabricated URLs, unsupported numeric values, missing units, invalid component data, and any public payload containing private gap text. Preserve original research and failed-job diagnostics. Keep existing Markdown imports as the ingestion path.
- Update Studio editing incrementally to accept/save the V2 JSON and show the shared public renderer in preview. Publishing still requires explicit human review.

## Existing Querio/Tableau article

- Use its current UUID, slug, companies, citations, SEO and gap links. Build a V2 payload from the database’s existing public body and source records only; avoid inserting prototype-only values. Save as a reviewable draft version, retaining published state until editorial review.
- Do not invent exact source URLs; preserve the references already stored. Flag missing claim associations and unsupported details for review.

## Security, SEO and performance

- Reuse `body_for`, `readable`, `unlock_gap` and current Demo Mode behavior. Do not change membership rules. Never fetch structured content from an ungated table on a public request.
- Preserve canonical slugs and current metadata. Add structured article metadata from the public payload only. Keep protected opportunity titles/details out of metadata, feeds and public search.
- Keep article text server rendered; isolate mode/filter/dialog/progress interactions in small client components. Avoid image/layout shifts and use verified assets or initials.

## Implementation phases and acceptance

1. Record architecture and prototype contract; add versioned schemas, prompt and additive migration.
2. Build reusable V2 renderer and interactions; preserve legacy fallback.
3. Extend worker validation and Studio save/preview without auto-publication.
4. Convert Querio/Tableau into a reviewable V2 version without changing its live publication.
5. Run typecheck, lint, unit/integration tests, local migration/security checks, generation validation, and desktop/mobile browser checks where local services and browser automation are available. Capture before/after screenshots.

Acceptance checks include all three modes from one record, dynamic filters, citations to stored sources, responsive/dark layouts, Markdown fallback, no fabricated pricing, no private-gap payload exposure, no automatic publication, and unchanged current access rules.

## Rollback

- Revert the additive migration by dropping the V2 RPC/table only after confirming no client depends on it; leave `stories`, existing section data, raw research, jobs and gap tables untouched. Restore the previous reader component. Do not remove or rewrite V2 draft versions as part of rollback.

## Scope and known limitations

- Interactive pricing is rendered only when a V2 record contains actual sourced pricing inputs; otherwise the article explains that comparable pricing is unavailable.
- A visual “verified” status requires editorial evidence review, not merely URL presence. Legacy article conversion remains a draft until reviewed.
