"""Run against a disposable, migrated test DB with PGHOST, PGUSER, PGPORT set."""
import uuid,subprocess,concurrent.futures,os
assert os.environ.get('W_DISPOSABLE_DB')=='yes'
def sql(query,check=True):
 return subprocess.run(['psql','-XAtq','-v','ON_ERROR_STOP=1','-c',query],check=check,text=True,capture_output=True)
u,a=[str(uuid.uuid4()) for _ in range(2)]
gs=[str(uuid.uuid4()) for _ in range(6)]
sql(f"""insert into auth.users(id) values('{u}');
update platform_settings set demo=false;
insert into stories(id,title,kind,slug,summary,category,status,published_at) values('{a}','test','Comparison','{a}','','AI','published',now()-interval '9 days');"""+''.join(f"""insert into stories(id,title,kind,slug,summary,category,status,published_at) values('{g}','test','Gap','{g}','','AI','published',now());
insert into market_gaps values('{g}');insert into story_gap_links values('{a}','{g}');""" for g in gs))
def attempt(g):
 return sql(f"select unlock_gap('{u}','{g}','{a}')",False)
with concurrent.futures.ThreadPoolExecutor(12) as pool:
 first=list(pool.map(attempt,[gs[0]]*8))
 assert all(r.returncode==0 for r in first) and len(set(r.stdout for r in first))==1
 rest=list(pool.map(attempt,gs[1:]*3))
 assert all(not r.returncode or 'No credits remaining' in r.stderr for r in rest)
 assert sql(f"select spent from membership('{u}')").stdout.strip()=='3'
 assert sql(f"select count(*) from credit_transactions where user_id='{u}'").stdout.strip()=='3'
print('23 concurrent requests, 3 unique charges, repeated unlocks share expiry')
