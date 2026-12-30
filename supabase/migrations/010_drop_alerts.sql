-- 010: Friday drop alerts (web push). A browser's push address and the sizes it asked about; no name, phone or email.
-- The Java Commerce Core reads and writes this table; the storefront never shows it. Run after 009.

create table if not exists drop_alerts (
  id           bigint generated always as identity primary key,
  endpoint     text not null unique check (endpoint like 'https://%' and length(endpoint) <= 600),
  fit          text not null default 'any' check (fit in ('men', 'women', 'any')),
  sizes        text[] not null default '{}' check (cardinality(sizes) <= 12),
  created_at   timestamptz not null default now(),
  last_sent_at timestamptz
);

alter table drop_alerts enable row level security;  -- no policies: only the server key reaches it
revoke all on drop_alerts from anon, authenticated;

comment on table drop_alerts is 'Friday drop alerts: a browser push address and the sizes asked for. Deleted when the push service says the address is gone.';
