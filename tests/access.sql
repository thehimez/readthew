begin;
do $$
declare
 u uuid:=gen_random_uuid();editor uuid:=gen_random_uuid();a uuid;g uuid;draft uuid;expiry timestamptz; i int; tiername text; m record;
 data jsonb:='{"title":"safe","summary":"preview","category":"AI","domains":[],"kind":"Comparison","slug":"test-comparison","sections":[{"text":"article body"}],"matrix":[],"refs":[],"approved":true,"status":"published"}';
begin
 insert into auth.users(id) values(u),(editor);
 insert into user_roles values(editor,'editor');
 assert not has_table_privilege('authenticated','market_gap_content','select');
 assert not has_function_privilege('anon','body_for(uuid,uuid,boolean)','execute');
 begin perform save_story(data,u);raise exception 'Unauthorized';exception when no_data_found then null;end;
 a:=save_story(data,editor);
 draft:=save_story(data||'{"slug":"draft","status":"draft"}',editor);
 assert body_for(draft,null) is null and body_for(draft,u,true) is null and body_for(draft,editor,true) is not null;
 assert body_for(a,null) is not null;
 for i in 1..4 loop
 g:=save_story(data||jsonb_build_object('slug','test-gap-'||i,'kind','Gap','sections','[{"text":"private opportunity"}]'::jsonb),editor);
 insert into story_gap_links values(a,g);
 assert body_for(g,null)::text like '%private opportunity%';
 end loop;
 assert body_for(a,null)::text not like '%private opportunity%';
 update platform_settings set demo=false;
 assert body_for(g,null) is null and body_for(a,null) is null and body_for(a,u) is null;
 update stories set published_at=now()-interval '8 days' where id=a;
 assert body_for(a,u) is not null;
 begin perform unlock_gap(u,g,null);raise exception 'Bypass';exception when raise_exception then assert sqlerrm='Accessible article required';end;
 for g in select gap from story_gap_links where story=a limit 3 loop
 expiry:=unlock_gap(u,g,a);assert expiry=now()+interval '24 hours';
 assert unlock_gap(u,g,a)=expiry;assert body_for(g,u) is not null;
 end loop;
 assert (select spent from membership(u))=3;
 update gap_unlocks set expires_at=now()-interval '1 second' where user_id=u;
 assert body_for(g,u) is null;
 begin perform unlock_gap(u,g,a);raise exception 'Bypass';exception when raise_exception then assert sqlerrm='No credits remaining';end;
 update credit_wallets set period=period-interval '1 month' where user_id=u;
 assert (select spent from membership(u))=0;
 foreach tiername in array array['Plus','Pro','Elite'] loop
 insert into subscriptions values(u,tiername,now()+interval '1 year',null) on conflict(user_id) do update set plan=excluded.plan;
 select * into m from membership(u);
 assert m.allowance=(case tiername when 'Plus' then 15 when 'Pro' then 29 else 200 end);
 expiry:=unlock_gap(u,g,null);
 assert expiry=now()+(case tiername when 'Plus' then interval '24 hours' when 'Pro' then interval '168 hours' else interval '1 year' end);
 if tiername<>'Elite' then update gap_unlocks set expires_at=now()-interval '1 second' where user_id=u;end if;
 end loop;
 update subscriptions set expires_at=now() where user_id=u;
 assert body_for(g,u) is null;
end $$;
rollback;
