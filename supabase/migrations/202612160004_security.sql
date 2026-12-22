-- Dedicated W project. All browser access goes through authenticated server handlers.
do $$ declare t record;begin
 for t in select tablename from pg_tables where schemaname='public' loop
 execute format('alter table public.%I enable row level security',t.tablename);
 end loop;
end $$;
revoke all on all tables in schema public from public,anon,authenticated;
revoke execute on all functions in schema public from public,anon,authenticated;
grant all on all tables in schema public to service_role;
grant usage,select on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
