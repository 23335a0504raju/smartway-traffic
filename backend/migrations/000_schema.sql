-- The app's tables, for setting up a new Supabase project.
-- Run this first, then 001_security.sql. On an existing project it changes nothing.

create extension if not exists "uuid-ossp" with schema extensions;

create table if not exists public.videos (
    id               uuid primary key default gen_random_uuid(),
    created_at       timestamptz not null default timezone('utc', now()),
    filename         text not null,          -- name shown to the user
    filepath         text not null,          -- stored file name
    size_bytes       bigint,
    status           text default 'uploaded', -- processing, processed, analysis_failed
    analysis_summary jsonb,
    address_line     text,
    city             text,
    state            text,
    country          text,
    pincode          text,
    road_name        text,
    email            text                    -- where alerts are sent
);

create table if not exists public.traffic_logs (
    id                 uuid primary key default extensions.uuid_generate_v4(),
    created_at         timestamptz not null default timezone('utc', now()),
    video_id           uuid references public.videos (id) on delete set null,
    vehicle_count      integer,
    emergency_detected boolean,
    signal_status      text,
    detailed_analysis  jsonb,
    analysis_data      jsonb,
    snapshot_url       text
);
create index if not exists idx_traffic_logs_video_id on public.traffic_logs (video_id);

create table if not exists public.alert_messages (
    id              uuid primary key default extensions.uuid_generate_v4(),
    created_at      timestamptz not null default timezone('utc', now()),
    video_id        uuid references public.videos (id) on delete set null,
    type            text not null,
    message         text not null,
    recipient       text,
    delivery_status text default 'pending'   -- sent, partial, failed, skipped
);
create index if not exists idx_alert_messages_created_at on public.alert_messages (created_at);

create table if not exists public.sumo_sessions (
    id                 uuid primary key default gen_random_uuid(),
    created_at         timestamptz not null default timezone('utc', now()),
    session_id         text,
    network_name       text,
    junction_count     integer,
    total_vehicles     integer,
    emergency_detected boolean,
    vehicle_summary    jsonb,
    junction_data      jsonb
);
