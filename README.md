# W · readthew.com

One Next.js App Router project. The original `readthew-v9.html` is preserved. See [PLAN.md](PLAN.md) and [INVENTORY.md](INVENTORY.md) for coverage.

## Local development

Use Node 22.12+ and npm. This checkout was tested with Node 26, Chrome, Deno and PostgreSQL. Run from the repository root.

```sh
npm ci
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000. With the Supabase URL empty, development shows read-only illustrative v9 content. Authentication, Studio, persistent mutations and processing need Supabase. Production needs all three Supabase connection variables. Never set W_TEST_FIXTURES on Vercel. The Playwright command uses it with a localhost site URL and no database. Scripts use Webpack because the local Turbopack CSS worker could not bind a socket.

## Architecture and trust boundaries

* Server Components handle pages, safe metadata and protected reads. React renders section strings as text with numbered citations. No research HTML executes. Client code handles theme, clipboard, keyboard search, editorial inputs, polling and anonymous event submission.
* Next server actions check the authenticated Google identity from Supabase, trusted roles and form values. Proxy refreshes cookies and applies a hashed IP limit when Vercel supplies x-vercel-forwarded-for. Use Vercel Firewall limits for public reads as an additional safeguard. Mutations use same-origin server actions or explicit Origin validation. No cross-origin action allowlist is required.
* PostgreSQL is authoritative for credits, publication state and body access. All public-schema tables use RLS with no client grants. RPC execution is server-only. Browser Supabase clients must never receive the service role. Use a dedicated project because the security migration revokes browser grants across the public schema.
* All published teaser fields, titles, slugs, public company domains, cover art, tags and SEO fields must be safe to disclose. Keep protected detail in gap sections and gap references. Editors must check every field before approval. Automated validation cannot establish truth or semantic confidentiality. Private evidence belongs in Sources. Signed object links expire after ten minutes.
* Reading and discovery are dynamic and private-cache controlled. Mode changes revalidate the layout. Demo always permits published content and skips charges. Commercial requires login by default. The independent login settings can relax that rule. Free readers receive a signed article-specific unlock form, and the database rechecks the story association and eligibility under a reader lock. Allowances use a local calendar month in the configured timezone. Plan changes keep the current month's spend. Enterprise organizations set per-member credits or unlimited access until expiry.
* No payment provider is connected. lib/policy.ts defines the guarded checkout contract. Paid tiers can be granted through verified server-side subscription records only. Never grant a tier from an interest event. Newsletter editions are saved for export, with no email delivery service.

## Supabase

Use a fresh Supabase project with Queues, Cron, pg_net and Vault available. Install the Supabase CLI or use npx. Do not run development seeds against production.

```sh
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase db push
```

For a disposable local stack, start Docker Desktop and run `npx supabase start` and `npx supabase status`. A fresh start applies migrations. `npx supabase db reset --local` destroys and rebuilds only local data. Set NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY and SUPABASE_SERVICE_ROLE_KEY from the appropriate project. Use the publishable key in the browser configuration and the server-only service role for privileged calls. Set NEXT_PUBLIC_SITE_URL to the exact origin without a trailing slash.

The migrations create private logos, covers and evidence buckets, the content queue, minute publication and generation schedules, and retention for rate counters and analytics. No public Storage policies are necessary. SVG uploads accept basic vector elements with inline geometry and color attributes. Convert text to paths and flatten gradients, styles and linked resources first. Use private PDF evidence under 1 MB and PNG, JPEG or WebP covers below 3.5 MB.

## Google sign-in and first owner

1. In Google Cloud configure the consent screen and a Web OAuth client. Use the Supabase callback as the authorized redirect URI, https://YOUR_PROJECT_REF.supabase.co/auth/v1/callback or http://127.0.0.1:54321/auth/v1/callback for a local Auth server.
2. Enable Google in Supabase Authentication and provide the client ID and secret. Disable unused providers, including email/password. For local Supabase set the auth.external.google configuration in supabase/config.toml using environment references for credentials and restart the stack.
3. Set the production Site URL to https://readthew.com and allow http://localhost:3000/auth/callback** and https://readthew.com/auth/callback** in Auth redirect URLs. The suffix allows the encoded local destination. Add only specific trusted preview origins. Sign in through Membership and confirm your UUID in Authentication.
4. Run the following in the trusted SQL editor with your own UUID, then open /studio.

```sql
insert into public.user_roles(user_id,role) values ('YOUR_AUTH_USER_UUID','owner');
```

Use Users & roles for subsequent changes. Contributors edit their own drafts and submit for review. Editors manage content, research and assets. Owners also manage mode, plans, roles, applications, feedback and model settings. The initial mode is Demo. Funding, payments, AI processing and article/gap indexing start disabled. Confirm legal copy, contact mailbox, data retention, company rights, investor consent and legal review before launch.

## Durable worker

Store GROQ_API_KEY, GROQ_MODEL and a random WORKER_SECRET (at least 32 random bytes) in a separate untracked .env.worker. The service role and URL are supplied by hosted Supabase Functions. Never use a NEXT_PUBLIC prefix on private keys. The database setting defaults to openai/gpt-oss-20b and takes precedence over the environment fallback. Optional 120b fallback can cost more.

```sh
npx supabase secrets set --env-file .env.worker
npx supabase functions deploy process-content-jobs
```

Configure Vault in a trusted project session. Replace placeholders and use the same secret as the function. Avoid saving the resulting SQL in project files.

```sql
select vault.create_secret('https://YOUR_PROJECT_REF.supabase.co/functions/v1/process-content-jobs','worker_url');
select vault.create_secret('YOUR_RANDOM_SECRET','worker_secret');
select jobname, schedule, active from cron.job where jobname like 'w-%';
```

The function verifies its own bearer secret because the cron credential is not an Auth JWT. For local testing run `npx supabase functions serve process-content-jobs --env-file .env.worker` and set worker_url to the reachable functions gateway inside the Docker network, typically http://kong:8000/functions/v1/process-content-jobs. See the [pgmq SQL reference](https://pgmq.github.io/pgmq/api/sql/functions/) for visibility semantics.

Enable AI in Studio only after approving Groq usage. Paste research, choose Auto or a template and submit. The action commits original input, job and queue message in one transaction. The queue page shows the ID and polls only while active. Cron claims one job with a 95-second lease and 100-second visibility. Each successful checkpoint renews visibility. Stale tokens cannot write. Initial generation can repeat after an interruption before its checkpoint, which may incur an additional API charge. Draft writes and stage advancement commit together. Backoff is bounded. Use Retry from checkpoint after resolving failures. A missing logo is an editorial state and leaves the queue. Uploading its SVG updates matching drafts by domain without another model call. Check function logs, generation_job_events and cron.job_run_details for operational errors.

## Verification

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run browser
(cd supabase/functions/process-content-jobs && deno check --node-modules-dir=manual index.ts)
```

Browser tests require Chrome and an empty Supabase URL. Run the built app with `npm start` only after configuring production variables. For a live provider smoke test only, export GROQ_API_KEY and run `TEST_GROQ=1 npm test`. This sends a billable request. Default tests mock the HTTP response.

For SQL integration use a fresh **disposable vanilla PostgreSQL cluster** with an empty postgres database and a superuser. Set PGHOST, PGPORT and PGUSER to that instance. Run `W_DISPOSABLE_DB=yes sh tests/postgres.sh`. This creates test roles, auth and queue stubs, runs migrations without hosted extensions, checks access, expiration, publication, role isolation, queue leases, asset transitions and concurrent spending, and leaves test records. Do not target an existing application database.

### SVG acceptance on local Supabase

After Google sign-in and owner bootstrap run `npm run seed` with localhost or 127.0.0.1 port 54321. It replaces matching sample slugs and installs three illustrative logos. Run `npm run reset-assets` to remove the Metabase record and its local upload before repeating. Never use test assets as official marks.

1. Submit tests/fixtures/A.md in Content Engine. Check both filenames, draft article and linked gap, and review notification.
2. Submit B.md. Confirm querio-ai.svg is present and metabase-com.svg missing. In Company assets upload tests/fixtures/upload.svg with illustrative rights. Check the original drafts become reviewable. Resubmit B and confirm reuse. A live worker requires approved Groq usage. The automated SQL suite simulates the persisted AI payload and asset record transition.
3. Check Demo and Commercial modes with separate Google accounts, follow OAuth back to an article, verify raw HTML and RSC responses for locked content, then test scheduling and a real background job with the browser closed before release.

## Vercel

Import this root as one Next.js project, use npm ci and npm run build, and set the four application variables from .env.example (the two public Supabase values, private service role, and public site URL) for each deployment environment. Keep worker secrets in Supabase only. Use separate preview data. Attach readthew.com, configure DNS and TLS, recheck Google redirects and test access before enabling indexing. No Vercel cron or persistent Mac process is needed.

## Local full-stack test session

Use http://localhost:3169 and http://localhost:3169/studio. The local login page supports real Supabase email/password sessions only in development with W_LOCAL_LOGIN=1, a loopback site URL and the local Supabase endpoint. Select Studio owner or Reader and enter the matching password in the private .env.accounts file. Google OAuth remains the production flow. The Groq secret belongs only in .env.worker.

To resume after restarting Docker Desktop, run the following from the repository root. Keep the app and worker running in separate terminals.

```sh
npx supabase start -x studio,logflare,vector,realtime,imgproxy,postgres-meta,mailpit,edge-runtime
npm run dev -- --hostname 127.0.0.1 --port 3169
# second terminal
npm run local-worker
```

The local worker polls the real queue every five seconds and runs the same Deno handler as the deployed Edge Function. The hosted w-process cron invocation is paused in the local database only because there is no hosted worker URL or Vault secret here. Scheduled publication is independent. Local processing stops while the computer or Docker is off. Reconnect to a hosted project for always-on execution.

For a new isolated stack only, run node tests/local-setup.mjs then npm run seed after the migrations. This provisions development users and enables Groq in local settings. Each submitted job may use paid API capacity. Use tests/fixtures/A.md and B.md as sample inputs, one explicit opportunity per line under Market Gaps. The worker requires the quoted source line, rejects additional unsupported gaps and uses neutral teaser fields for editor review.

Run node tests/local-flow.mjs screens to check Studio navigation. The submit variant sends both prompts to the queue. The upload variant adds the illustrative Metabase logo. tests/local-modes.mjs temporarily changes local settings and writes test data with the reader account. Use it only with a fresh test reader. Build isolated fixture tests with NEXT_PUBLIC_SUPABASE_URL="" npm run build before npm run browser if a local database is configured.

### Large research submissions

The complete research is always stored in `research_inputs`. For submissions above 30,000 characters, the worker assembles an unpublished draft directly from the submitted Markdown headings, comparison table, references and Market Gaps bullets. This avoids Groq's request limit and labels the draft for full editorial verification. For medium submissions, a Groq JSON error can trigger the same source parsing path. The job event records that fallback. The editor should check copied claims, references, gap boundaries and the illustrative asset before publishing.
