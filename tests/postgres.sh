#!/bin/sh
set -eu
# Use a NEW throwaway vanilla PostgreSQL cluster only.
test "${W_DISPOSABLE_DB:-}" = yes
test -n "$PGHOST"
psql -X -v ON_ERROR_STOP=1 -q -c 'create schema auth;create table auth.users(id uuid primary key);create role anon;create role authenticated;create role service_role bypassrls;' -f supabase/migrations/*core.sql -f supabase/migrations/*editor.sql -f tests/queue-stub.sql
sed -n '/^alter table generation_jobs/,/^select cron.schedule/{ /^select cron.schedule/!p; }; /^create function retry_job/,/^end \$\$;/p' supabase/migrations/*queue.sql | psql -X -v ON_ERROR_STOP=1 -q
psql -X -v ON_ERROR_STOP=1 -q -f supabase/migrations/*security.sql -f tests/access.sql -f tests/jobs.sql
python3 tests/concurrency.py
