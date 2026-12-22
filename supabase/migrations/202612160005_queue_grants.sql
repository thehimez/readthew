-- The queue RPCs are invoker functions. Restrict transport access to the server.
grant usage on schema pgmq to service_role;
grant select,insert,update,delete on table pgmq.q_content to service_role;
grant usage,select on sequence pgmq.q_content_msg_id_seq to service_role;
grant execute on all functions in schema pgmq to service_role;
