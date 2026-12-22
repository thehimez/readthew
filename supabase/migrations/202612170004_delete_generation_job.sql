create or replace function public.delete_generation_job(
  p_job_id uuid,
  p_delete_related boolean,
  p_actor_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pgmq
as $$
declare
  job_row public.generation_jobs;
  story_ids uuid[];
  protected_story_ids uuid[];
  cover_paths text[] := '{}'::text[];
begin
  if not exists (
    select 1 from public.user_roles
    where user_id = p_actor_id and role in ('owner', 'editor')
  ) then
    raise exception 'Forbidden';
  end if;

  -- Serialize deletes with queue claims, then with worker checkpoint writes.
  perform pg_advisory_xact_lock(817375);
  select * into job_row
  from public.generation_jobs
  where id = p_job_id
  for update;
  if not found then raise exception 'Queue item not found'; end if;

  if job_row.message_id is not null then
    perform pgmq.delete('content', job_row.message_id);
  end if;

  if p_delete_related then
    select coalesce(array_agg(id), '{}'::uuid[])
      into story_ids
    from public.stories
    where job = p_job_id;

    -- A generated gap may already be linked to another article. Preserve it
    -- and its content if another story still references it.
    select coalesce(array_agg(distinct links.gap), '{}'::uuid[])
      into protected_story_ids
    from public.story_gap_links links
    where links.gap = any(story_ids)
      and not (links.story = any(story_ids));
    story_ids := array(
      select story_id from unnest(story_ids) as story_id
      where not (story_id = any(protected_story_ids))
    );

    select coalesce(array_agg(distinct s.cover), '{}'::text[])
      into cover_paths
    from public.stories s
    where s.id = any(story_ids)
      and s.cover is not null
      and not exists (
        select 1 from public.stories other
        where other.cover = s.cover and not (other.id = any(story_ids))
      )
      and not exists (
        select 1 from public.story_sections sec
        where sec.story = any(story_ids)
          and sec.section->>'image' = s.cover
          and not (sec.story = any(story_ids))
      );

    delete from public.story_gap_links
      where story = any(story_ids) or gap = any(story_ids);
    delete from public.gap_unlocks where gap = any(story_ids);
    update public.credit_transactions set gap = null where gap = any(story_ids);
    delete from public.bookmarks where story = any(story_ids);
    delete from public.redirects where story = any(story_ids);
    delete from public.story_companies where story = any(story_ids);
    delete from public.comparison_items where story = any(story_ids);
    delete from public.story_references where story = any(story_ids);
    delete from public.gap_references where gap = any(story_ids);
    delete from public.market_gap_content where gap = any(story_ids);
    delete from public.market_gaps where id = any(story_ids);
    delete from public.stories where id = any(story_ids);
  else
    -- Keep the generated content, but remove its link to queue history.
    update public.stories set job = null where job = p_job_id;
  end if;

  delete from public.generation_job_events where job = p_job_id;
  delete from public.notifications where job = p_job_id;
  delete from public.generation_jobs where id = p_job_id;
  delete from public.research_inputs where id = p_job_id;
  insert into public.audit_logs(actor, action, subject)
    values (p_actor_id, 'delete generation job', p_job_id::text);

  return jsonb_build_object(
    'deleted_related', p_delete_related,
    'cover_paths', to_jsonb(cover_paths)
  );
end;
$$;

-- Serialize each worker write with deletion using the same job row lock. Once
-- deletion commits, an in-flight worker's stale lease is rejected here.
create or replace function public.checkpoint_job(token uuid, result jsonb)
returns void language plpgsql as $$
declare
  job_id uuid;
begin
  select id into job_id from public.generation_jobs
  where lease = token and state = 'working' and until_at > now()
  for update;
  if not found then raise exception 'Job lease expired'; end if;
  update public.generation_jobs
    set output = result, until_at = now() + interval '95 seconds'
    where id = job_id and lease = token;
  perform pgmq.set_vt('content', (select message_id from public.generation_jobs where id = job_id), 100);
end;
$$;

create or replace function public.advance_job(
  token uuid,
  label text,
  result jsonb default null,
  failure text default null
) returns void language plpgsql as $$
declare
  j public.generation_jobs;
  u uuid;
  x jsonb;
  parent uuid;
  child uuid;
  final_state text;
begin
  select * into strict j from public.generation_jobs
  where lease = token and state = 'working' and until_at > now()
  for update;
  if failure is not null then
    final_state := case when j.attempts > (select retries from public.platform_settings) then 'failed' else 'queued' end;
    update public.generation_jobs set error = left(failure,300), state = final_state, lease = null where id = j.id;
    if final_state = 'failed' then perform pgmq.delete('content', j.message_id);
    else perform pgmq.set_vt('content', j.message_id, (30 * power(2,j.attempts))::int); end if;
  else
    if j.stage = 6 then
      select author into strict u from public.research_inputs where id = j.id;
      for x in select jsonb_array_elements(result->'companies') loop
        insert into public.companies(domain,name) values(x->>'domain',x->>'name') on conflict do nothing;
      end loop;
      if result->>'story' is not null then parent := public.save_story(result->'story',u,j.id); end if;
      for x in select jsonb_array_elements(result->'gaps') loop
        child := public.save_story(x,u,j.id);
        if parent is not null then insert into public.story_gap_links values(parent,child); end if;
      end loop;
    end if;
    if j.stage = 8 then
      final_state := case when exists(
        select from public.stories s, unnest(s.domains) d
        where s.job = j.id and not exists(select from public.company_assets where domain = d)
      ) then 'missing assets' else 'review' end;
      update public.generation_jobs set state = final_state, lease = null, error = null, stage = 9 where id = j.id;
      insert into public.notifications(job,message) values(j.id,'Draft ready · '||final_state);
      perform pgmq.delete('content', j.message_id);
    else
      update public.generation_jobs set stage = stage + 1, output = coalesce(result,output), attempts = 0, error = null, until_at = now() + interval '95 seconds' where id = j.id;
      perform pgmq.set_vt('content', j.message_id, 100);
    end if;
  end if;
  insert into public.generation_job_events(job,event) values(j.id,label);
end;
$$;

revoke execute on function public.checkpoint_job(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.checkpoint_job(uuid,jsonb) to service_role;
revoke execute on function public.advance_job(uuid,text,jsonb,text) from public,anon,authenticated;
grant execute on function public.advance_job(uuid,text,jsonb,text) to service_role;

revoke all on function public.delete_generation_job(uuid, boolean, uuid)
  from public, anon, authenticated;
grant execute on function public.delete_generation_job(uuid, boolean, uuid)
  to service_role;
