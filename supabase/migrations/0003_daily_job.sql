-- Daily job: rent reminders, owner digest, and deleting ID documents after 7 years.
-- Already applied to the live project. Kept here for reference.
create table if not exists public.cron_secret (id int primary key default 1, value text not null);
alter table public.cron_secret enable row level security;
revoke all on public.cron_secret from anon, authenticated;
insert into public.cron_secret (id, value) values (1, encode(gen_random_bytes(24), 'hex')) on conflict do nothing;
create extension if not exists pg_net;
create extension if not exists pg_cron;
select cron.schedule('good-karma-daily', '0 14 * * *', $$
  select net.http_post(
    url := 'https://mqkgicjjhhiwnueuviik.supabase.co/functions/v1/daily',
    headers := jsonb_build_object('content-type','application/json','x-cron-secret',(select value from public.cron_secret where id = 1)),
    body := '{}'::jsonb)
$$);
