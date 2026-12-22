# W implementation checklist
- [x] Inventory v9 (see INVENTORY.md generated across all 300 lines). Preserve original.
- [x] Port typography, breakpoints, navigation, daily drop, filters, feature tiles, radar and cards to React.
- [x] Build database, protected reading, identity, unlock ledger and account.
- [x] Add Studio editorial review, research queue, storage and owner controls.
- [x] Connect discovery, search, funding, feedback and analytics.
- [x] Exercise local tests, document provisioning.

Prototype simulations (clock, role switches, fake purchases and browser job timers) are excluded per brief. V6–9 override earlier routes. Demo overrides early-access registration and credit gates.

## Implementation and verification
- [x] Responsive public pages, authenticated actions, My W and founder tracking
- [x] Schema, RLS, protected reads, membership, transactional unlocks and publication
- [x] Studio forms, structured generation, checkpoint worker and private asset handling
- [x] Local lint, types, unit, SQL integration, browser tests and production build
- [ ] Connected Supabase Storage upload, real pgmq/Cron, Google OAuth and opt-in Groq smoke tests
- [ ] Production credentials, legal and editorial review, provider integration and deployment

## Known differences and limits
Search is a dedicated page. Article sections use structured plain text and citation links. Comparisons use a single editable table. Studio uses forms and lists, with a scheduled list for the calendar. Suggestions and contributor inquiries use email. Saved editions support copying. Analytics presents counts. Earlier simulated date overrides, purchases, administrator bypasses, local backups and clock controls are intentionally excluded. Catalog filtering currently covers the most recent 500 published entries and up to 500 companies. Analytics is capped at 1,000 rows per source. Full visual parity, live payment collection, newsletter sends and hosted end-to-end validation are outstanding.

## Local connected test follow-up
- [x] Local Supabase PostgreSQL, pgmq, Storage, authenticated owner/reader, live GPT-OSS prompts A and B, missing logo upload and reuse, Studio navigation and editing, commercial gate and founder tracking
- [ ] Hosted worker invocation through Vault/Cron, Google OAuth and production environment verification
