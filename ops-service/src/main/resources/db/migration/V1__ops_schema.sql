-- Tables owned by the ops-service (applied by Flyway; history in ops_schema_history).
-- The storefront's tables (orders, reviews, order_events, ...) come from supabase/migrations and must exist first.
-- Every table here has row level security ON with no policies and no grants for the public roles, so the
-- storefront's public anon key can read none of it. The storefront reads ops_shipments with its service key.

create table if not exists ops_users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  display_name text not null,
  password_hash text not null,
  role text not null check (role in ('OWNER', 'PACKER')),
  active boolean not null default true,
  failed_logins int not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now()
);

-- Refresh tokens are stored as SHA-256 hashes. Each use replaces the token; reusing an old one revokes the family.
create table if not exists ops_refresh_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references ops_users(id) on delete cascade,
  family uuid not null,
  token_hash text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists ops_refresh_tokens_family_idx on ops_refresh_tokens (family);

create table if not exists ops_shipments (
  order_id text primary key references orders(id),
  courier text,
  tracking_number text,
  packed_at timestamptz,
  packed_by text,
  shipped_at timestamptz,
  delivered_at timestamptz,
  updated_at timestamptz not null default now()
);

-- Consumer positions in the order_events log: Kafka consumer-group semantics on Postgres.
create table if not exists ops_consumer_offsets (
  consumer text primary key,
  last_event_id bigint not null default 0,
  updated_at timestamptz not null default now()
);

-- Read model built from order events (CQRS): one row per day in India time.
create table if not exists ops_daily_sales (
  day date primary key,
  orders int not null default 0,
  prepaid_revenue bigint not null default 0,
  cod_revenue bigint not null default 0,
  pieces int not null default 0,
  packed int not null default 0,
  shipped int not null default 0,
  delivered int not null default 0,
  refunds int not null default 0
);

create table if not exists ops_audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor text not null,
  action text not null,
  target text not null,
  detail jsonb not null default '{}'::jsonb
);
create index if not exists ops_audit_log_target_idx on ops_audit_log (target, at desc);

do $$
declare t text;
begin
  foreach t in array array['ops_users','ops_refresh_tokens','ops_shipments','ops_consumer_offsets','ops_daily_sales','ops_audit_log'] loop
    execute format('alter table %I enable row level security', t);
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('revoke all on %I from anon', t);
    end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then
      execute format('revoke all on %I from authenticated', t);
    end if;
  end loop;
end $$;
