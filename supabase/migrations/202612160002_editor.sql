create function save_story(d jsonb,u uuid,j uuid default null) returns uuid language plpgsql as $$
declare sid uuid:=coalesce((d->>'id')::uuid,gen_random_uuid()); old stories; st text:=coalesce(d->>'status','draft'); dom text[]; k text:=d->>'kind'; r text;
begin
 select role into strict r from user_roles where user_id=u;
 select * into old from stories where id=sid for update;
 if r='contributor' and (st not in ('draft','review') or (old.id is not null and (old.author is distinct from u or old.status not in ('draft','review')))) then raise exception 'Forbidden';end if;
 if old.id is not null and old.kind<>k then raise exception 'Template type is immutable';end if;
 if st in ('scheduled','published') and (j is not null or d->'approved' is distinct from 'true'::jsonb) then raise exception 'Review required';end if;
 dom:=array(select jsonb_array_elements_text(d->'domains'));
 if st in ('scheduled','published') and exists(select from unnest(dom) x where not exists(select from company_assets where domain=x)) then raise exception 'Missing SVG';end if;
 if exists(select from redirects where slug=d->>'slug' and story<>sid) then raise exception 'Reserved slug';end if;
 if old.slug<>d->>'slug' then insert into redirects values(old.slug,sid) on conflict do nothing;end if;
 insert into stories(id,job,author,slug,title,kind,summary,category,tags,domains,cover,seo_title,seo_description,notes,status,published_at,featured)
 values(sid,j,u,d->>'slug',d->>'title',k,d->>'summary',d->>'category',array(select jsonb_array_elements_text(d->'tags')),dom,d->>'cover',d->>'seo_title',d->>'seo_description',d->>'notes',st,case when st='scheduled' then (d->>'published_at')::timestamptz when st='published' then least(old.published_at,now()) else old.published_at end,coalesce((d->>'featured')::boolean,false))
 on conflict(id) do update set slug=excluded.slug,title=excluded.title,summary=excluded.summary,category=excluded.category,tags=excluded.tags,domains=excluded.domains,cover=excluded.cover,seo_title=excluded.seo_title,seo_description=excluded.seo_description,notes=excluded.notes,status=excluded.status,published_at=excluded.published_at,featured=excluded.featured,updated_at=now();
 delete from story_companies where story=sid;
 insert into story_companies select sid,unnest(dom);
 if st='published' then update companies set visible=true where domain=any(dom);end if;
 if k='Gap' then
 insert into market_gaps values(sid) on conflict do nothing;
 insert into market_gap_content values(sid,d->'sections') on conflict(gap) do update set body=excluded.body;
 delete from gap_references where gap=sid;
 insert into gap_references select sid,ordinality,value from jsonb_array_elements(d->'refs') with ordinality;
 else
 delete from story_sections where story=sid;
 insert into story_sections select sid,ordinality,value from jsonb_array_elements(d->'sections') with ordinality;
 insert into comparison_items values(sid,d->'matrix') on conflict(story) do update set items=excluded.items;
 delete from story_references where story=sid;
 insert into story_references select sid,ordinality,value from jsonb_array_elements(d->'refs') with ordinality;
 delete from story_gap_links where story=sid;
 insert into story_gap_links select sid,value::uuid from jsonb_array_elements_text(d->'gaps');
 end if;
 insert into audit_logs(actor,action,subject) values(u,st,sid::text);
 return sid;
end $$;
create function publish_due() returns void language plpgsql as $$
declare s stories;
begin
 for s in update stories set status='published' where status='scheduled' and published_at<=now() returning * loop
 update companies set visible=true where domain=any(s.domains);
 insert into audit_logs(action,subject) values('scheduled publication',s.id::text);
 end loop;
end $$;
create function update_founder(a uuid,st text,msg text,u uuid) returns void language plpgsql as $$
begin
 if not exists(select from user_roles where user_id=u and role='owner') then raise exception 'Forbidden';end if;
 update founder_applications set status=st where id=a;
 insert into founder_application_history(application,status,message) values(a,st,msg);
 insert into audit_logs(actor,action,subject) values(u,st,a::text);
end $$;
