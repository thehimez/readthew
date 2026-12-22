begin;
do $$
declare
 u uuid:=gen_random_uuid(); jid uuid; j jsonb; token uuid; stage int; scenario int; payload jsonb; d text;
 item jsonb:='{"title":"Teaser","summary":"public","category":"AI","kind":"Comparison","sections":[{"text":"mock"}],"matrix":[],"refs":[]}';
begin
 insert into auth.users(id) values(u);
 insert into user_roles values(u,'editor');
 update platform_settings set ai_enabled=true;
 foreach d in array array['lumier.ai','higgsfield.ai','querio.ai'] loop
 insert into companies(domain,name) values(d,d);
 insert into company_assets values(d,replace(d,'.','-')||'.svg',d,'test','illustration');
 end loop;
 for scenario in 1..3 loop
 jid:=gen_random_uuid();
 perform submit_research(u,jid,'original research','Auto');
 perform submit_research(u,jid,'original research','Auto');
 end loop;
 assert (select count(*) from generation_jobs)=3;
 for scenario in 1..3 loop
 j:=claim_job();assert j is not null;
 jid:=(j#>>'{job,id}')::uuid;
 token:=(j#>>'{job,lease}')::uuid;
 assert claim_job() is null;
 item:=item||jsonb_build_object('domains',case when scenario=1 then array['lumier.ai','higgsfield.ai'] else array['querio.ai','metabase.com'] end);
 payload:=jsonb_build_object('companies','[{"domain":"metabase.com","name":"Metabase"}]'::jsonb,'story',item||jsonb_build_object('slug','article-'||scenario),'gaps',jsonb_build_array(item||jsonb_build_object('kind','Gap','slug','gap-'||scenario)));
 for stage in 0..8 loop
 perform advance_job(token,'checkpoint',payload);
 if stage=6 and scenario=1 then
 update generation_jobs set until_at=now()-interval '1 second' where id=jid;
 update pgmq.messages set vt=now() where msg_id=(select message_id from generation_jobs where id=jid);
 j:=claim_job();assert (j#>>'{job,stage}')::int=7;
 begin perform advance_job(token,'stale');raise exception 'stale lease';exception when no_data_found then null;end;
 token:=(j#>>'{job,lease}')::uuid;
 end if;
 end loop;
 assert (select count(*) from stories where job=jid and status='draft')=2;
 if scenario=2 then
 assert (select state from generation_jobs where id=jid)='missing assets';
 insert into company_assets values('metabase.com','metabase-com.svg','upload','test','illustration');
 perform refresh_assets();
 end if;
 assert (select state from generation_jobs where id=jid)='review';
 end loop;
 assert (select count(*) from story_gap_links)=3;
end $$;
rollback;
