-- Isolated PostgreSQL only. Stand-in for pgmq transport.
create schema pgmq;
create table pgmq.messages(msg_id bigint generated always as identity,message jsonb,vt timestamptz default now());
create function pgmq.send(text,jsonb) returns bigint language sql as $$insert into pgmq.messages(message) values($2) returning msg_id$$;
create function pgmq.read(text,int,int) returns setof pgmq.messages language sql as $$update pgmq.messages set vt=now()+$2*interval '1 second' where msg_id in (select msg_id from pgmq.messages where vt<=now() order by msg_id limit $3 for update skip locked) returning *$$;
create function pgmq.delete(text,bigint) returns void language sql as $$delete from pgmq.messages where msg_id=$2$$;
create function pgmq.set_vt(text,bigint,int) returns void language sql as $$update pgmq.messages set vt=now()+$3*interval '1 second' where msg_id=$2$$;
