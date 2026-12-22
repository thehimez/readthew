create extension if not exists pgmq;
create extension if not exists pg_cron;
create extension if not exists pg_net;
select pgmq.create('content');
alter table generation_jobs add column message_id bigint;
create function submit_research(u uuid,request_id uuid,raw_text text,format text) returns uuid language plpgsql as $$
declare mid bigint;
begin
 if not exists(select from user_roles where user_id=u and role in ('owner','editor')) then raise exception 'Forbidden';end if;
 insert into research_inputs values(request_id,u,raw_text,format,now()) on conflict do nothing;
 if found then
 mid:=pgmq.send('content',jsonb_build_object('id',request_id));
 insert into generation_jobs(id,message_id) values(request_id,mid);
 insert into generation_job_events(job,event) values(request_id,'Research received');
 elsif not exists(select from research_inputs where id=request_id and author=u) then raise exception 'Duplicate';end if;
 return request_id;
end $$;
create function claim_job() returns jsonb language plpgsql as $$
declare msg record; j generation_jobs; cfg platform_settings;
begin
 if not pg_try_advisory_xact_lock(817375) then return null;end if;
 select * into cfg from platform_settings;
 if not cfg.ai_enabled or exists(select from generation_jobs where state='working' and until_at>now()) then return null;end if;
 select * into msg from pgmq.read('content',100,1);
 if msg.msg_id is null then return null;end if;
 update generation_jobs set lease=gen_random_uuid(),until_at=now()+interval '95 seconds',state='working',attempts=attempts+1 where message_id=msg.msg_id and state in ('queued','working') returning * into j;
 if not found or j.attempts>cfg.retries+1 then
 perform pgmq.delete('content',msg.msg_id);
 update generation_jobs set state='failed',error='Lease retry limit reached',lease=null where id=j.id;
 return null;end if;
 return jsonb_build_object('job',to_jsonb(j),'input',(select to_jsonb(i) from research_inputs i where i.id=j.id),'config',to_jsonb(cfg));
end $$;
create function advance_job(token uuid,label text,result jsonb default null,failure text default null) returns void language plpgsql as $$
declare j generation_jobs; u uuid; x jsonb; parent uuid; child uuid; final_state text;
begin
 select * into strict j from generation_jobs where lease=token and state='working' and until_at>now() for update;
 if failure is not null then
 final_state:=case when j.attempts>(select retries from platform_settings) then 'failed' else 'queued' end;
 update generation_jobs set error=left(failure,300),state=final_state,lease=null where id=j.id;
 if final_state='failed' then perform pgmq.delete('content',j.message_id);
 else perform pgmq.set_vt('content',j.message_id,(30*power(2,j.attempts))::int);end if;
 else
 if j.stage=6 then
 select author into strict u from research_inputs where id=j.id;
 for x in select jsonb_array_elements(result->'companies') loop
 insert into companies(domain,name) values(x->>'domain',x->>'name') on conflict do nothing;
 end loop;
 if result->>'story' is not null then parent:=save_story(result->'story',u,j.id);end if;
 for x in select jsonb_array_elements(result->'gaps') loop
 child:=save_story(x,u,j.id);
 if parent is not null then insert into story_gap_links values(parent,child);end if;
 end loop;
 end if;
 if j.stage=8 then
 final_state:=case when exists(select from stories s,unnest(s.domains) d where s.job=j.id and not exists(select from company_assets where domain=d)) then 'missing assets' else 'review' end;
 update generation_jobs set state=final_state,lease=null,error=null,stage=9 where id=j.id;
 insert into notifications(job,message) values(j.id,'Draft ready · '||final_state);
 perform pgmq.delete('content',j.message_id);
 else
 update generation_jobs set stage=stage+1,output=coalesce(result,output),attempts=0,error=null,until_at=now()+interval '95 seconds' where id=j.id;
 perform pgmq.set_vt('content',j.message_id,100);
 end if;
 end if;
 insert into generation_job_events(job,event) values(j.id,label);
end $$;
create function refresh_assets() returns void language plpgsql as $$
begin
 with ready as (update generation_jobs j set state='review' where state='missing assets' and not exists(select from stories s,unnest(s.domains) d where s.job=j.id and not exists(select from company_assets where domain=d)) returning id)
 update notifications set message='Draft ready · review' where job in (select id from ready);
end $$;
select cron.schedule('w-publish','* * * * *','select public.publish_due()');
select cron.schedule('w-process','* * * * *',$cron$
 select net.http_post(url:=(select decrypted_secret from vault.decrypted_secrets where name='worker_url'),
 headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='worker_secret')),body:='{}'::jsonb,timeout_milliseconds:=60000)
 where exists(select from public.generation_jobs where state in ('queued','working'));
$cron$);
insert into storage.buckets(id,name,public) values('logos','logos',false),('covers','covers',false),('evidence','evidence',false) on conflict do nothing;
create function retry_job(jid uuid) returns void language plpgsql as $$
begin
 perform from generation_jobs where id=jid and state='failed' for update;
 if not found then raise exception 'Not failed';end if;
 update generation_jobs set message_id=pgmq.send('content',jsonb_build_object('id',jid)),attempts=0,state='queued',error=null,lease=null where id=jid;
end $$;
select cron.schedule('w-retention','15 3 * * *',$retention$
 delete from public.rate_limits where at_time<now()-interval '1 day';
 delete from public.analytics_events where created_at<now()-interval '90 days';
$retention$);
