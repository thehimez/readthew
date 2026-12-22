create or replace function checkpoint_job(token uuid, result jsonb) returns void language plpgsql as $$
begin
 update generation_jobs set output=result,until_at=now()+interval '95 seconds'
 where lease=token and state='working' and until_at>now();
 if not found then raise exception 'Job lease expired'; end if;
 perform pgmq.set_vt('content',(select message_id from generation_jobs where lease=token),100);
end $$;
revoke execute on function checkpoint_job(uuid,jsonb) from public,anon,authenticated;
grant execute on function checkpoint_job(uuid,jsonb) to service_role;
