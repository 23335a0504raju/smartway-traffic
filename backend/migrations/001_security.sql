-- Phase 1: roles and row level security.
--
-- Run once in the Supabase SQL Editor. Safe to run again.
-- It does not delete or modify any existing rows. It:
--   * adds an app_users table (who may use the app, and as what)
--   * adds an is_demo flag (default false) to videos and sumo_sessions
--   * turns RLS on and replaces existing policies on the app's tables:
--     the browser can only read, and only as an allowed user.
--     All writes go through the backend, which uses the service role key.
--
-- AFTER running it, add yourself (see the bottom of this file).

begin;

create table if not exists public.app_users (
    email      text primary key check (email = lower(email)),
    role       text not null check (role in ('admin', 'operator', 'viewer')),
    created_at timestamptz not null default now()
);

alter table public.videos        add column if not exists is_demo boolean not null default false;
alter table public.sumo_sessions add column if not exists is_demo boolean not null default false;

-- Role of the logged-in user, or null if they are not allowed in.
create or replace function public.app_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
    select a.role
    from auth.users u
    join public.app_users a on a.email = lower(u.email)
    where u.id = auth.uid()
      and u.email_confirmed_at is not null
$$;

revoke all on function public.app_role() from public, anon;
grant execute on function public.app_role() to authenticated, service_role;

-- Drop whatever policies exist today, so no old permissive one survives.
do $$
declare p record;
begin
    for p in
        select policyname, tablename from pg_policies
        where schemaname = 'public'
          and tablename in ('app_users', 'videos', 'traffic_logs', 'alert_messages', 'sumo_sessions')
    loop
        execute format('drop policy %I on public.%I', p.policyname, p.tablename);
    end loop;
end $$;

alter table public.app_users      enable row level security;
alter table public.videos         enable row level security;
alter table public.traffic_logs   enable row level security;
alter table public.alert_messages enable row level security;
alter table public.sumo_sessions  enable row level security;

-- app_users has no policies on purpose: only the backend can read it.
grant select, insert, update, delete on public.app_users to service_role;

create policy videos_read on public.videos for select to authenticated
    using (
        (select public.app_role()) in ('admin', 'operator')
        or ((select public.app_role()) = 'viewer' and is_demo)
    );

create policy traffic_logs_read on public.traffic_logs for select to authenticated
    using (
        (select public.app_role()) in ('admin', 'operator')
        or ((select public.app_role()) = 'viewer'
            and exists (select 1 from public.videos v where v.id = video_id and v.is_demo))
    );

-- Contains recipient email addresses, so viewers do not get it.
create policy alert_messages_read on public.alert_messages for select to authenticated
    using ((select public.app_role()) in ('admin', 'operator'));

create policy sumo_sessions_read on public.sumo_sessions for select to authenticated
    using (
        (select public.app_role()) in ('admin', 'operator')
        or ((select public.app_role()) = 'viewer' and is_demo)
    );

commit;

-- Add yourself as admin: replace the address with the Google account you log in
-- with, in lowercase, remove the two dashes, and run it.
-- insert into public.app_users (email, role) values ('you@example.com', 'admin');
