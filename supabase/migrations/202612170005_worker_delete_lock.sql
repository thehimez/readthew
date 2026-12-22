-- Serialize worker checkpoints and stage writes with queue item deletion.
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
