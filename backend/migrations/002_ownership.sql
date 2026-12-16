-- Super admin, admins and private data.
--
-- Run once in the Supabase SQL Editor, after 001_security.sql. Safe to run again.
-- It does not delete any rows. It:
--   * adds app_members (super_admin / admin, waiting until approved) and usage_events
--   * gives every record an owner; existing records go to the super admin
--   * changes the read policies so each person only reads their own records
--
-- The super admin is copied from the existing 'admin' row in app_users.
-- app_users is left alone, so the previous version of the app keeps working.

begin;

create table if not exists public.app_members (
    email      text primary key check (email = lower(email)),
    role       text not null default 'admin' check (role in ('super_admin', 'admin')),
    -- a new person waits as 'pending' until the super admin approves them
    status     text not null default 'pending' check (status in ('pending', 'approved', 'blocked')),
    notified_at timestamptz,             -- when the approval email was sent
    created_at timestamptz not null default now()
);
create unique index if not exists app_members_one_super
    on public.app_members (role) where role = 'super_admin';

insert into public.app_members (email, role, status)
select email, 'super_admin', 'approved' from public.app_users
where role = 'admin' and not exists (select 1 from public.app_members where role = 'super_admin')
order by created_at
limit 1
on conflict (email) do update set role = 'super_admin', status = 'approved';

do $$
begin
    if not exists (select 1 from public.app_members where role = 'super_admin') then
        raise exception 'No super admin. Add your email to app_users with role admin, then run this again.';
    end if;
end $$;

-- Used for the daily limits on admins.
create table if not exists public.usage_events (
    id         bigint generated always as identity primary key,
    email      text not null,
    kind       text not null,
    created_at timestamptz not null default now()
);
create index if not exists idx_usage_events on public.usage_events (email, kind, created_at);

-- Rows written without an owner (by the previous version) belong to the super admin.
create or replace function public.default_owner()
returns text
language sql
stable
security definer
set search_path = ''
as $$ select email from public.app_members where role = 'super_admin' $$;

-- Email of the logged-in user if they may use the app, otherwise null.
create or replace function public.app_email()
returns text
language sql
stable
security definer
set search_path = ''
as $$
    select m.email
    from auth.users u
    join public.app_members m on m.email = lower(u.email)
    where u.id = auth.uid()
      and u.email_confirmed_at is not null
      and m.status = 'approved'
$$;

revoke all on function public.default_owner() from public, anon, authenticated;
revoke all on function public.app_email() from public, anon;
grant execute on function public.default_owner() to service_role;
grant execute on function public.app_email() to authenticated, service_role;

do $$
declare t text; p record;
begin
    foreach t in array array['videos', 'traffic_logs', 'alert_messages', 'sumo_sessions'] loop
        execute format('alter table public.%I add column if not exists owner_email text', t);
        execute format('update public.%I set owner_email = public.default_owner() where owner_email is null', t);
        execute format('alter table public.%I alter column owner_email set default public.default_owner()', t);
        execute format('alter table public.%I alter column owner_email set not null', t);
        execute format('create index if not exists %I on public.%I (owner_email)', 'idx_' || t || '_owner', t);

        for p in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
            execute format('drop policy %I on public.%I', p.policyname, t);
        end loop;
        execute format('alter table public.%I enable row level security', t);
        execute format(
            'create policy %I on public.%I for select to authenticated using (owner_email = (select public.app_email()))',
            t || '_own', t);
    end loop;
end $$;

-- No policies on purpose: only the backend can read or write these.
alter table public.app_members  enable row level security;
alter table public.usage_events enable row level security;
grant select, insert, update, delete on public.app_members, public.usage_events to service_role;

commit;
