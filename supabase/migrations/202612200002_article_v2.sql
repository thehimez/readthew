-- Add a public editorial payload without changing the established article,
-- research-input, publication, or protected-gap records.
create table if not exists public.story_article_v2 (
  story uuid primary key references public.stories(id) on delete cascade,
  payload jsonb not null,
  version integer not null default 2 check (version = 2),
  updated_at timestamptz not null default now()
);
alter table public.story_article_v2 enable row level security;
revoke all on public.story_article_v2 from public, anon, authenticated;
grant all on public.story_article_v2 to service_role;

create or replace function public.article_v2_for(sid uuid, u uuid, preview boolean default false)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare s public.stories; result jsonb;
begin
  select * into s from public.stories where id = sid;
  if s.id is null or s.kind = 'Gap' then return null; end if;
  if not public.readable(s, u) and not coalesce(preview and exists (
    select 1 from public.user_roles where user_id = u and
      (role in ('owner','editor') or (role = 'contributor' and s.author = u))
  ), false) then return null; end if;
  select payload into result from public.story_article_v2 where story = sid;
  return result;
end;
$$;
revoke all on function public.article_v2_for(uuid,uuid,boolean) from public, anon, authenticated;
grant execute on function public.article_v2_for(uuid,uuid,boolean) to service_role;

create or replace function public.save_story_article_v2(p_story uuid, p_payload jsonb, p_actor uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare s public.stories; role_name text;
begin
  select * into strict s from public.stories where id = p_story for update;
  select role into strict role_name from public.user_roles where user_id = p_actor;
  if not (role_name in ('owner','editor') or (role_name = 'contributor' and s.author = p_actor)) then
    raise exception 'Forbidden';
  end if;
  if s.kind = 'Gap' then raise exception 'Private gaps do not accept public article payloads'; end if;
  if p_payload->>'version' <> '2' or p_payload ? 'market_gaps' or p_payload ? 'gap_content' then
    raise exception 'Invalid public article payload';
  end if;
  insert into public.story_article_v2(story,payload,updated_at)
  values(p_story,p_payload,now())
  on conflict(story) do update set payload=excluded.payload,updated_at=now();
end;
$$;
revoke all on function public.save_story_article_v2(uuid,jsonb,uuid) from public, anon, authenticated;
grant execute on function public.save_story_article_v2(uuid,jsonb,uuid) to service_role;

comment on table public.story_article_v2 is 'Versioned public article presentation data; retrieved only through article_v2_for after body_for-equivalent access checks.';

-- Keep structured payload persistence in the existing atomic editorial save.
create or replace function public.save_story(d jsonb,u uuid,j uuid default null) returns uuid language plpgsql as $$
declare sid uuid:=coalesce((d->>'id')::uuid,gen_random_uuid()); old public.stories; st text:=coalesce(d->>'status','draft'); dom text[]; k text:=d->>'kind'; r text; approved boolean:=coalesce((d->>'approved')::boolean,false);
begin
 select role into strict r from public.user_roles where user_id=u;
 select * into old from public.stories where id=sid for update;
 if old.deleted_at is not null then raise exception 'Restore story before editing'; end if;
 if r='contributor' and (st not in ('draft','review') or (old.id is not null and (old.author is distinct from u or old.status not in ('draft','review')))) then raise exception 'Forbidden';end if;
 if old.id is not null and old.kind<>k then raise exception 'Template type is immutable';end if;
 if st in ('scheduled','published') and (j is not null or not approved) then raise exception 'Review required';end if;
 if k='Gap' and d ? 'article_v2' and d->'article_v2' <> 'null'::jsonb then raise exception 'Private gaps cannot have a public structured payload';end if;
 if d ? 'article_v2' and d->'article_v2' <> 'null'::jsonb and (d->'article_v2'->>'version' <> '2' or d->'article_v2' ? 'market_gaps' or d->'article_v2' ? 'gap_content') then raise exception 'Invalid public article payload';end if;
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
  delete from public.story_article_v2 where story=sid;
  insert into public.market_gaps values(sid) on conflict do nothing;
  insert into public.market_gap_content values(sid,d->'sections') on conflict(gap) do update set body=excluded.body;
  delete from public.gap_references where gap=sid; insert into public.gap_references select sid,ordinality,value from jsonb_array_elements(d->'refs') with ordinality;
 else
  delete from public.story_sections where story=sid; insert into public.story_sections select sid,ordinality,value from jsonb_array_elements(d->'sections') with ordinality;
  insert into public.comparison_items values(sid,d->'matrix') on conflict(story) do update set items=excluded.items;
  delete from public.story_references where story=sid; insert into public.story_references select sid,ordinality,value from jsonb_array_elements(d->'refs') with ordinality;
  delete from public.story_gap_links where story=sid; insert into public.story_gap_links select sid,value::uuid from jsonb_array_elements_text(d->'gaps');
  if d ? 'article_v2' and d->'article_v2' <> 'null'::jsonb then
    insert into public.story_article_v2(story,payload,updated_at) values(sid,d->'article_v2',now()) on conflict(story) do update set payload=excluded.payload,updated_at=now();
  end if;
 end if;
 insert into public.audit_logs(actor,action,subject) values(u,case when old.status='published' and st='published' then 'story_update_publication' else st end,sid::text);
 return sid;
end $$;
