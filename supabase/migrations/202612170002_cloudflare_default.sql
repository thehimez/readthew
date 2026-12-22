update platform_settings
set model = '@cf/openai/gpt-oss-120b'
where id = true and (model is null or model = 'openai/gpt-oss-20b');
alter table platform_settings alter column model set default '@cf/openai/gpt-oss-120b';
