create table profiles(id uuid primary key references auth.users on delete cascade, email text, created_at timestamptz default now());
create table user_roles(user_id uuid primary key references auth.users, role text not null check(role in ('owner','editor','contributor')));
create table platform_settings(id boolean primary key default true check(id), demo boolean not null default true, articles_login boolean not null default true,gaps_login boolean not null default true,payments boolean not null default false,restrictions boolean not null default true,pricing boolean not null default true,delay_days int not null default 7 check(delay_days>=0), funding boolean not null default false,applications boolean not null default false,index_articles boolean not null default false,index_gaps boolean not null default false,timezone text not null default 'Asia/Kolkata', model text default 'openai/gpt-oss-20b',fallback boolean default false,ai_enabled boolean default false,retries int default 3 check(retries between 0 and 6),timeout_seconds int default 35 check(timeout_seconds between 5 and 45),check(not demo or not payments));
insert into platform_settings default values;
create table plans(id text primary key,monthly int check(monthly>=0),annual int check(annual>=0),credits int check(credits>=0),hours int check(hours>0),library boolean not null);
insert into plans values ('Free',0,0,3,24,false),('Plus',299,2512,15,24,true),('Pro',799,6712,29,168,true),('Elite',null,11999,200,null,true),('Enterprise',null,null,null,null,true);
create table organizations(id uuid primary key default gen_random_uuid(),name text not null,credits int check(credits>=0),unlimited boolean default false,expires_at timestamptz not null);
create table organization_members(user_id uuid primary key references auth.users,organization_id uuid references organizations);
create table subscriptions(user_id uuid primary key references auth.users,plan text references plans not null check(plan<>'Enterprise'),expires_at timestamptz not null,provider_reference text unique);
create table companies(domain text primary key,name text not null,category text default '',description text default '',visible boolean default false);
create table company_assets(domain text primary key references companies,filename text unique not null,path text unique not null,source text not null,rights text not null);
create table research_inputs(id uuid primary key,author uuid references auth.users,raw text not null,template text not null,created_at timestamptz default now());
create table generation_jobs(id uuid primary key references research_inputs,state text default 'queued',stage int default 0,attempts int default 0,lease uuid,until_at timestamptz,output jsonb,error text,created_at timestamptz default now());
create table generation_job_events(id bigint generated always as identity primary key,job uuid references generation_jobs,event text,created_at timestamptz default now());
create table notifications(id uuid primary key default gen_random_uuid(),job uuid unique references generation_jobs,message text,created_at timestamptz default now());
create table stories(id uuid primary key default gen_random_uuid(),job uuid references generation_jobs,author uuid references auth.users,slug text unique not null,title text not null,kind text not null check(kind in ('Comparison','Breakdown','Perspective','Gap')),summary text not null,category text not null,tags text[] default '{}',domains text[] default '{}',cover text,seo_title text,seo_description text,notes text,status text not null default 'draft' check(status in ('draft','review','scheduled','published','archived')),published_at timestamptz,updated_at timestamptz default now(),featured boolean default false,check(status not in ('published','scheduled') or published_at is not null));
create index on stories(status,published_at desc);
create index on stories(job);
create index on stories using gin(domains);
create table redirects(slug text primary key,story uuid references stories);
create table story_sections(story uuid references stories on delete cascade,position int,section jsonb,primary key(story,position));
create table story_companies(story uuid references stories,domain text references companies,primary key(story,domain));
create table comparison_items(story uuid primary key references stories,items jsonb);
create table market_gaps(id uuid primary key references stories);
create table market_gap_content(gap uuid primary key references market_gaps,body jsonb not null);
create table story_gap_links(story uuid references stories,gap uuid references market_gaps,primary key(story,gap),check(story<>gap));
create table sources(id uuid primary key default gen_random_uuid(),title text,url text,evidence text,notes text);
create table story_references(story uuid references stories,position int,reference jsonb,primary key(story,position));
create table gap_references(gap uuid references market_gaps,position int,reference jsonb,primary key(gap,position));
create table credit_wallets(user_id uuid references auth.users,period date,used int not null default 0 check(used>=0),primary key(user_id,period));
create table gap_unlocks(user_id uuid references auth.users,gap uuid references market_gaps,expires_at timestamptz not null,plan text references plans,primary key(user_id,gap));
create table credit_transactions(id uuid primary key default gen_random_uuid(),user_id uuid references auth.users,gap uuid references market_gaps,created_at timestamptz default now(),expires_at timestamptz);
create table bookmarks(user_id uuid references auth.users,story uuid references stories,primary key(user_id,story));
create table follows(user_id uuid references auth.users,domain text references companies,primary key(user_id,domain));
create table founder_applications(id uuid primary key default gen_random_uuid(),user_id uuid references auth.users,payload jsonb not null,status text default 'Submitted',created_at timestamptz default now());
create index on founder_applications(user_id);
create table founder_application_history(id uuid primary key default gen_random_uuid(),application uuid references founder_applications,status text,message text,created_at timestamptz default now());
create table analytics_events(id bigint generated always as identity primary key,visitor uuid,event text,subject text,category text,created_at timestamptz default now());
create index on analytics_events(created_at);
create table feedback(id uuid primary key default gen_random_uuid(),user_id uuid references auth.users,message text,created_at timestamptz default now());
create table premium_interest(user_id uuid references auth.users,plan text references plans,primary key(user_id,plan));
create table audit_logs(id bigint generated always as identity primary key,actor uuid,action text,subject text,created_at timestamptz default now());
create table newsletter(id uuid primary key default gen_random_uuid(),subject text,body text,created_at timestamptz default now());
create table rate_limits(key text primary key,at_time timestamptz default now(),hits int default 1);
create function throttle(k text, maximum int) returns boolean language sql as $$
 insert into rate_limits(key) values(k) on conflict(key) do update set hits=case when rate_limits.at_time<now()-interval '1 minute' then 1 else rate_limits.hits+1 end, at_time=case when rate_limits.at_time<now()-interval '1 minute' then now() else rate_limits.at_time end returning hits<=maximum
$$;
create function membership(u uuid) returns table(tier text, allowance int, duration int, library boolean, ends timestamptz,period date,spent int) language sql stable as $$
 with org as (select * from organizations join organization_members on organization_id=id where user_id=u and expires_at>now() and (unlimited or credits is not null)),
 active as (select 'Enterprise' as plan,expires_at from org union all select plan,expires_at from subscriptions where user_id=u and expires_at>now() and not exists(select from org)),
 m as (select date_trunc('month',now() at time zone timezone)::date as start from platform_settings)
 select p.id,case when p.id='Enterprise' then (select case when unlimited then null else credits end from org) else p.credits end,p.hours,p.library,a.expires_at,m.start,coalesce(w.used,0)
 from m left join active a on true join plans p on p.id=coalesce(a.plan,'Free') left join credit_wallets w on w.user_id=u and w.period=m.start
$$;
create function readable(s stories,u uuid) returns boolean language sql stable as $$
 select coalesce(s.status='published' and s.published_at<=now() and (cfg.demo or
 case when s.kind='Gap' then
 (u is not null or not cfg.gaps_login) and (not cfg.restrictions or exists(select from gap_unlocks where user_id=u and gap=s.id and expires_at>now() and (plan not in ('Elite','Enterprise') or (plan=m.tier and m.ends>now()))))
 else (u is not null or not cfg.articles_login) and (not cfg.restrictions or s.kind<>'Comparison' or m.tier<>'Free' or s.published_at+cfg.delay_days*interval '1 day'<=now()) end),false)
 from platform_settings cfg cross join membership(u) m
$$;
create function unlock_gap(u uuid,g uuid,origin uuid) returns timestamptz language plpgsql as $$
declare m record; s stories; expiry timestamptz;
begin
 if u is null then raise exception 'Login required'; end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text,0));
 if not exists(select from platform_settings where not demo and restrictions for share) then raise exception 'Credits disabled';end if;
 select * into strict s from stories where id=g and kind='Gap' and status='published' and published_at<=now() for share;
 if readable(s,u) then return (select expires_at from gap_unlocks where user_id=u and gap=g); end if;
 select * into strict m from membership(u);
 if not m.library and not exists(select from story_gap_links l join stories a on a.id=l.story where l.story=origin and l.gap=g and a.kind<>'Gap' and readable(a,u)) then raise exception 'Accessible article required';end if;
 if m.spent>=m.allowance then raise exception 'No credits remaining';end if;
 expiry:=coalesce(now()+m.duration*interval '1 hour',m.ends);
 insert into credit_wallets values(u,m.period,1) on conflict(user_id,period) do update set used=credit_wallets.used+1;
 insert into gap_unlocks values(u,g,expiry,m.tier) on conflict(user_id,gap) do update set expires_at=expiry,plan=m.tier;
 insert into credit_transactions(user_id,gap,expires_at) values(u,g,expiry);
 insert into analytics_events(event,subject) values('unlock',g::text);
 return expiry;
end $$;
create function body_for(sid uuid,u uuid,preview boolean default false) returns jsonb language plpgsql stable as $$
declare s stories;
begin
 select * into strict s from stories where id=sid;
 if not readable(s,u) and not coalesce(preview and exists(select from user_roles where user_id=u and (role in ('owner','editor') or s.author=u)),false) then return null;end if;
 return jsonb_build_object('sections',case when s.kind='Gap' then (select body from market_gap_content where gap=sid) else (select jsonb_agg(section order by position) from story_sections where story=sid) end,
 'matrix',(select items from comparison_items where story=sid),'refs',case when s.kind='Gap' then (select jsonb_agg(reference order by position) from gap_references where gap=sid) else (select jsonb_agg(reference order by position) from story_references where story=sid) end);
end $$;
