-- Additive Studio lifecycle support. Does not remove or rewrite existing content.
alter table public.stories
  add column if not exists deleted_at timestamptz,
  add column if not exists deleted_by uuid references auth.users(id),
  add column if not exists deleted_from_status text,
  add column if not exists version_number integer not null default 1;

create index if not exists stories_trash_idx
  on public.stories (deleted_at desc) where deleted_at is not null;

create table if not exists public.story_versions (
  id uuid primary key default gen_random_uuid(),
  story uuid not null references public.stories(id) on delete cascade,
  version_number integer not null,
  snapshot jsonb not null,
  actor uuid references auth.users(id),
  reason text not null default 'Manual save',
  created_at timestamptz not null default now(),
  unique(story, version_number)
);

alter table public.story_versions enable row level security;
revoke all on public.story_versions from public, anon, authenticated;
grant all on public.story_versions to service_role;

create or replace function public.studio_can_edit(p_story uuid, p_actor uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.user_roles r
    where r.user_id = p_actor
      and (r.role in ('owner','editor') or
           (r.role = 'contributor' and exists (
             select 1 from public.stories s where s.id=p_story and s.author=p_actor
           )))
  );
$$;

create or replace function public.save_story(d jsonb,u uuid,j uuid default null) returns uuid language plpgsql as $$
declare sid uuid:=coalesce((d->>'id')::uuid,gen_random_uuid()); old public.stories; st text:=coalesce(d->>'status','draft'); dom text[]; k text:=d->>'kind'; r text; approved boolean:=coalesce((d->>'approved')::boolean,false);
begin
 select role into strict r from public.user_roles where user_id=u;
 select * into old from public.stories where id=sid for update;
 if old.deleted_at is not null then raise exception 'Restore story before editing'; end if;
 if r='contributor' and (st not in ('draft','review') or (old.id is not null and (old.author is distinct from u or old.status not in ('draft','review')))) then raise exception 'Forbidden';end if;
 if old.id is not null and old.kind<>k then raise exception 'Template type is immutable';end if;
 if st in ('scheduled','published') and (j is not null or not approved) then raise exception 'Review required';end if;
 dom:=array(select jsonb_array_elements_text(d->'domains'));
 if st in ('scheduled','published') and exists(select from unnest(dom) x where not exists(select from public.company_assets where domain=x)) then raise exception 'Missing SVG';end if;
 if exists(select from public.redirects where slug=d->>'slug' and story<>sid) then raise exception 'Reserved slug';end if;
 if old.id is not null and old.slug<>d->>'slug' then insert into public.redirects values(old.slug,sid) on conflict do nothing;end if;
 insert into public.stories(id,job,author,slug,title,kind,summary,category,tags,domains,cover,seo_title,seo_description,notes,status,published_at,featured)
 values(sid,j,u,d->>'slug',d->>'title',k,d->>'summary',d->>'category',array(select jsonb_array_elements_text(d->'tags')),dom,d->>'cover',d->>'seo_title',d->>'seo_description',d->>'notes',st,case when st='scheduled' then (d->>'published_at')::timestamptz when st='published' then coalesce(old.published_at,now()) else null end,coalesce((d->>'featured')::boolean,false))
 on conflict(id) do update set slug=excluded.slug,title=excluded.title,summary=excluded.summary,category=excluded.category,tags=excluded.tags,domains=excluded.domains,cover=excluded.cover,seo_title=excluded.seo_title,seo_description=excluded.seo_description,notes=excluded.notes,
 status=case when old.status='published' and st='published' then 'published' else st end,
 published_at=case when old.status='published' and st='published' then old.published_at when st='scheduled' then excluded.published_at when st='published' then now() else null end,
 featured=excluded.featured,updated_at=now();
 delete from public.story_companies where story=sid; insert into public.story_companies select sid,unnest(dom);
 if st='published' then update public.companies set visible=true where domain=any(dom);end if;
 if k='Gap' then
  insert into public.market_gaps values(sid) on conflict do nothing;
  insert into public.market_gap_content values(sid,d->'sections') on conflict(gap) do update set body=excluded.body;
  delete from public.gap_references where gap=sid; insert into public.gap_references select sid,ordinality,value from jsonb_array_elements(d->'refs') with ordinality;
 else
  delete from public.story_sections where story=sid; insert into public.story_sections select sid,ordinality,value from jsonb_array_elements(d->'sections') with ordinality;
  insert into public.comparison_items values(sid,d->'matrix') on conflict(story) do update set items=excluded.items;
  delete from public.story_references where story=sid; insert into public.story_references select sid,ordinality,value from jsonb_array_elements(d->'refs') with ordinality;
  delete from public.story_gap_links where story=sid; insert into public.story_gap_links select sid,value::uuid from jsonb_array_elements_text(d->'gaps');
 end if;
 insert into public.audit_logs(actor,action,subject) values(u,case when old.status='published' and st='published' then 'story_update_publication' else st end,sid::text);
 return sid;
end $$;

create or replace function public.studio_trash_story(p_story uuid, p_actor uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare s public.stories;
begin
  select * into strict s from public.stories where id=p_story for update;
  if not public.studio_can_edit(p_story,p_actor) then raise exception 'Forbidden'; end if;
  if s.deleted_at is not null then raise exception 'Story is already in trash'; end if;
  update public.stories set deleted_at=now(), deleted_by=p_actor,
    deleted_from_status=s.status, status='archived', updated_at=now()
  where id=p_story;
  insert into public.audit_logs(actor,action,subject)
  values(p_actor,'story_trash',p_story::text);
end;
$$;

create or replace function public.studio_restore_story(p_story uuid, p_actor uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare s public.stories;
begin
  select * into strict s from public.stories where id=p_story for update;
  if not public.studio_can_edit(p_story,p_actor) then raise exception 'Forbidden'; end if;
  if s.deleted_at is null then raise exception 'Story is not in trash'; end if;
  -- Previously public stories return as drafts, so restoration never republishes.
  update public.stories set deleted_at=null, deleted_by=null, deleted_from_status=null,
    status=case when s.deleted_from_status in ('published','scheduled') then 'draft'
                else coalesce(s.deleted_from_status,'draft') end,
    published_at=case when s.deleted_from_status in ('published','scheduled') then null else s.published_at end,
    updated_at=now()
  where id=p_story;
  insert into public.audit_logs(actor,action,subject)
  values(p_actor,'story_restore',p_story::text);
end;
$$;

create or replace function public.studio_delete_story(p_story uuid, p_actor uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare s public.stories;
begin
  select * into strict s from public.stories where id=p_story for update;
  if not public.studio_can_edit(p_story,p_actor) then raise exception 'Forbidden'; end if;
  if s.deleted_at is null then raise exception 'Move story to trash before permanent deletion'; end if;
  if exists (select 1 from public.story_gap_links where gap=p_story)
     or exists (select 1 from public.story_gap_links where story=p_story) then
    raise exception 'Story has linked content; review dependencies before deletion';
  end if;
  if exists (select 1 from public.redirects where story=p_story) then
    raise exception 'Story has slug redirects; review dependencies before deletion';
  end if;
  insert into public.audit_logs(actor,action,subject)
  values(p_actor,'story_permanent_delete',p_story::text);
  delete from public.stories where id=p_story;
end;
$$;

create or replace function public.studio_save_version(p_story uuid, p_actor uuid, p_reason text default 'Manual save')
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare s public.stories; n integer; version_id uuid;
begin
  select * into strict s from public.stories where id=p_story for update;
  if not public.studio_can_edit(p_story,p_actor) then raise exception 'Forbidden'; end if;
  select coalesce(max(version_number),0)+1 into n from public.story_versions where story=p_story;
  insert into public.story_versions(story,version_number,actor,reason,snapshot)
  values(p_story,n,p_actor,left(coalesce(p_reason,'Manual save'),120),jsonb_build_object(
    'story',to_jsonb(s),
    'sections',(select coalesce(jsonb_agg(to_jsonb(x) order by position),'[]'::jsonb) from public.story_sections x where x.story=p_story),
    'comparison',(select to_jsonb(x) from public.comparison_items x where x.story=p_story),
    'references',(select coalesce(jsonb_agg(to_jsonb(x) order by position),'[]'::jsonb) from public.story_references x where x.story=p_story),
    'gaps',(select coalesce(jsonb_agg(gap order by gap),'[]'::jsonb) from public.story_gap_links where story=p_story)
  )) returning id into version_id;
  update public.stories set version_number=n,updated_at=now() where id=p_story;
  insert into public.audit_logs(actor,action,subject)
  values(p_actor,'story_version',p_story::text||':'||n::text);
  return version_id;
end;
$$;

create or replace function public.studio_duplicate_story(p_story uuid, p_actor uuid)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare s public.stories; new_id uuid:=gen_random_uuid(); new_slug text; sections jsonb; refs jsonb; matrix jsonb; gaps jsonb;
begin
  select * into strict s from public.stories where id=p_story for share;
  if not public.studio_can_edit(p_story,p_actor) then raise exception 'Forbidden'; end if;
  new_slug:=left(regexp_replace(s.slug||'-copy-'||substr(new_id::text,1,8),'[^a-z0-9-]','','g'),180);
  insert into public.stories(id,job,author,slug,title,kind,summary,category,tags,domains,cover,seo_title,seo_description,notes,status,published_at,updated_at,featured)
  select new_id,null,p_actor,new_slug,'Copy of '||s.title,s.kind,s.summary,s.category,s.tags,s.domains,s.cover,s.seo_title,s.seo_description,s.notes,'draft',null,now(),false;
  insert into public.story_sections select new_id,position,section from public.story_sections where story=p_story;
  insert into public.story_companies select new_id,domain from public.story_companies where story=p_story;
  insert into public.comparison_items select new_id,items from public.comparison_items where story=p_story;
  if s.kind='Gap' then
    insert into public.market_gaps values(new_id);
    insert into public.market_gap_content select new_id,body from public.market_gap_content where gap=p_story;
    insert into public.gap_references select new_id,position,reference from public.gap_references where gap=p_story;
  else
    insert into public.story_references select new_id,position,reference from public.story_references where story=p_story;
    insert into public.story_gap_links select new_id,gap from public.story_gap_links where story=p_story;
  end if;
  insert into public.audit_logs(actor,action,subject) values(p_actor,'story_duplicate',p_story::text||'>'||new_id::text);
  return new_id;
end;
$$;

revoke all on function public.studio_can_edit(uuid,uuid) from public,anon,authenticated;
revoke all on function public.save_story(jsonb,uuid,uuid) from public,anon,authenticated;
revoke all on function public.studio_trash_story(uuid,uuid) from public,anon,authenticated;
revoke all on function public.studio_restore_story(uuid,uuid) from public,anon,authenticated;
revoke all on function public.studio_delete_story(uuid,uuid) from public,anon,authenticated;
revoke all on function public.studio_save_version(uuid,uuid,text) from public,anon,authenticated;
revoke all on function public.studio_duplicate_story(uuid,uuid) from public,anon,authenticated;
grant execute on function public.studio_trash_story(uuid,uuid) to service_role;
grant execute on function public.save_story(jsonb,uuid,uuid) to service_role;
grant execute on function public.studio_restore_story(uuid,uuid) to service_role;
grant execute on function public.studio_delete_story(uuid,uuid) to service_role;
grant execute on function public.studio_save_version(uuid,uuid,text) to service_role;
grant execute on function public.studio_duplicate_story(uuid,uuid) to service_role;
