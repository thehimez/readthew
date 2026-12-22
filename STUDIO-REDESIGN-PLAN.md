# Studio redesign: remaining workflow plan

The Studio navigation and shell now use the six requested destinations. Existing stories, AI queue, company/source records, feedback, applications, and settings remain database-backed. Prototype-only sample content and simulated metrics are intentionally excluded.

## Schema and backend gaps before implementing the rest

- **Story lifecycle:** add soft-delete/trash metadata that preserves prior status and publication timestamps; version snapshots for structured story fields, sections, references, and comparison data; transactional restore/delete operations with dependency checks. Keep published edits staged until an explicit update action. Existing `stories` status has no trash state or snapshot table.
- **Editor model:** add stable IDs to comparison rows/cells and references, with a migration/backfill that preserves current content and resolves citation links. Review current `story_sections` JSON payloads before changing editor serialization.
- **Inbox:** add a unified inbox view model and explicit contributor submission states/actions. Existing feedback is read-only and application workflow has a separate status history.
- **Analytics:** replace Studio's capped client-side counts with server-side aggregates, date/time-zone filters, explicit pageview/unique-reader definitions, and measurable AI duration/failure/fallback/cost fields. Do not chart unrecorded metrics.
- **AI pipeline:** audit worker stages, cancellation, idempotency, retries, validation and checkpoint persistence. Do not add fake stages or success labels. Improve source-domain verification and asset provenance before claiming a company logo is verified.
- **Security/configuration:** add an audit log for settings and content changes; review provider configuration and secret storage before exposing connection tests or usage.

## Safe migration and verification sequence

1. Inspect current local schema, row-level policies, storage policies, worker functions, and representative structured story bodies; do not reset, seed, or modify production data.
2. Write additive migrations with backfills, constraints, owner/editor authorization, transactional RPCs, and rollback notes. Validate migrations against a disposable local Supabase database and existing fixtures.
3. Implement trash/restore/versioning and stable reference IDs first; test draft, review, scheduled and published stories, linked gaps, shared sources, and storage objects. Verify public pages keep current content until explicit publish/update.
4. Implement the six-section editor and library views against current records, then durable inbox actions, then server-aggregated analytics and AI observability.
5. Exercise both real AI sample paths using authorized test fixtures and the configured provider only when explicitly enabled. Test missing assets, provider errors, retry idempotency, draft persistence, and no automatic publishing.
6. Run typecheck, lint, unit, migration/integration, and authenticated browser tests for roles, access modes, responsive navigation, keyboard/focus, dark theme, and public-route regression.

No production migration or database mutation was performed as part of this UI pass.
