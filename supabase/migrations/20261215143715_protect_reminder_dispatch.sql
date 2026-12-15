-- The public/anon key only gets the request past the function gateway. The
-- separate random token is never exposed to the browser or unauthenticated RPCs.
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'refflow_cron_token') then
    perform vault.create_secret(encode(gen_random_bytes(32), 'hex'), 'refflow_cron_token');
  end if;
end;
$$;

create or replace function public.is_valid_refflow_cron_token(provided text)
returns boolean
language sql
security definer
set search_path = ''
as $$
  select provided is not null
    and length(provided) = 64
    and provided = (select decrypted_secret from vault.decrypted_secrets where name = 'refflow_cron_token' limit 1);
$$;

revoke all on function public.is_valid_refflow_cron_token(text) from public, anon, authenticated;
grant execute on function public.is_valid_refflow_cron_token(text) to service_role;

select cron.schedule(
  'send-match-reminders',
  '*/5 * * * *',
  $job$
    select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'refflow_project_url' limit 1) || '/functions/v1/send-match-reminders',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'refflow_anon_key' limit 1),
        'apikey', (select decrypted_secret from vault.decrypted_secrets where name = 'refflow_anon_key' limit 1),
        'x-refflow-cron-token', (select decrypted_secret from vault.decrypted_secrets where name = 'refflow_cron_token' limit 1)
      ),
      body := '{}'::jsonb
    );
  $job$
);
