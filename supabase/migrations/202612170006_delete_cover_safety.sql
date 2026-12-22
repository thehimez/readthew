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
  ) then raise exception 'Forbidden'; end if;

  perform pg_advisory_xact_lock(817375);
  select * into job_row from public.generation_jobs where id = p_job_id for update;
  if not found then raise exception 'Queue item not found'; end if;
  if job_row.message_id is not null then perform pgmq.delete('content', job_row.message_id); end if;

  if p_delete_related then
    select coalesce(array_agg(id), '{}'::uuid[]) into story_ids
      from public.stories where job = p_job_id;
    select coalesce(array_agg(distinct links.gap), '{}'::uuid[]) into protected_story_ids
      from public.story_gap_links links
      where links.gap = any(story_ids) and not (links.story = any(story_ids));
    story_ids := array(
      select story_id from unnest(story_ids) as story_id
      where not (story_id = any(protected_story_ids))
    );
    select coalesce(array_agg(distinct s.cover), '{}'::text[]) into cover_paths
      from public.stories s
      where s.id = any(story_ids) and s.cover is not null
        and not exists (
          select 1 from public.stories other
          where other.cover = s.cover and not (other.id = any(story_ids))
        )
        and not exists (
          select 1 from public.story_sections sec
          where sec.section->>'image' = s.cover
            and not (sec.story = any(story_ids))
        );
    delete from public.story_gap_links where story = any(story_ids) or gap = any(story_ids);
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
    update public.stories set job = null where job = p_job_id;
  end if;

  delete from public.generation_job_events where job = p_job_id;
  delete from public.notifications where job = p_job_id;
  delete from public.generation_jobs where id = p_job_id;
  delete from public.research_inputs where id = p_job_id;
  insert into public.audit_logs(actor, action, subject)
    values (p_actor_id, 'delete generation job', p_job_id::text);
  return jsonb_build_object('deleted_related', p_delete_related, 'cover_paths', to_jsonb(cover_paths));
end;
$$;

revoke all on function public.delete_generation_job(uuid, boolean, uuid) from public, anon, authenticated;
grant execute on function public.delete_generation_job(uuid, boolean, uuid) to service_role;
