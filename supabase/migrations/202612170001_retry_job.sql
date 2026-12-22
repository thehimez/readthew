create or replace function retry_job(jid uuid) returns void language plpgsql as $$
declare mid bigint;
begin
 perform 1 from generation_jobs where id=jid and state='failed' for update;
 if not found then raise exception 'Job is not failed'; end if;
 mid:=pgmq.send('content',jsonb_build_object('id',jid));
 update generation_jobs
 set message_id=mid,attempts=0,state='queued',error=null,lease=null,until_at=null
 where id=jid;
 insert into generation_job_events(job,event) values(jid,'Retry requested');
end $$;
revoke execute on function retry_job(uuid) from public,anon,authenticated;
grant execute on function retry_job(uuid) to service_role;
