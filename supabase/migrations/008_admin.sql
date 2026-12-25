-- Snagzo 008: the owner's admin page (/admin) on the storefront. Run after 007_many_stock.sql. Safe to run twice.
--
-- 1. admins: who may open /admin. A row per Supabase Auth user. The Worker checks this table with the service
--    role on every admin request; nobody else can read or change it (RLS on, no policies).
-- 2. stock_counts: how many of a "many" listing the owner has. Private: it lives only here, never in the public
--    repository or on a shop page. A placed order takes one off; the owner still marks a size sold out himself.
-- 3. page_views + visit_salts: a visitor count with no cookies and no personal data. The Worker sends a one-way hash
--    of address + browser; this database mixes it with a random salt that is made fresh every day and deleted
--    after two days, so a visitor can be counted once a day but never followed from one day to the next.
-- 4. admin_move_order: the back office's fulfilment steps (pack, ship, deliver, mark refunded) as a compare-and-set.
-- 5. admin_dashboard: visitors, views, orders, revenue, conversion and top pieces for a range of days.
--
-- Days are India days (Asia/Kolkata), the same as the back office's read model.

create table if not exists admins (
  user_id uuid primary key,
  email text not null,
  added_at timestamptz not null default now()
);

create table if not exists stock_counts (
  listing_id text primary key check (listing_id ~ '^[a-z0-9-]{3,32}$'),
  units integer not null check (units >= 0),
  updated_at timestamptz not null default now()
);

create table if not exists page_views (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  day date not null,
  path text not null check (char_length(path) between 1 and 200),
  piece_id text check (piece_id ~ '^[a-z0-9-]{3,32}$'),
  visitor text not null check (char_length(visitor) = 32),
  referrer text check (char_length(referrer) <= 100),
  device text not null check (device in ('phone', 'tablet', 'computer'))
);
create index if not exists page_views_day_idx on page_views (day);
create index if not exists page_views_piece_idx on page_views (piece_id, day) where piece_id is not null;

create table if not exists visit_salts (
  day date primary key,
  salt text not null
);

-- Same columns as the back office's Flyway V1, so either side can create it first.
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

alter table admins enable row level security;
alter table stock_counts enable row level security;
alter table page_views enable row level security;
alter table visit_salts enable row level security;
alter table ops_shipments enable row level security;
revoke all on admins, stock_counts, page_views, visit_salts, ops_shipments from anon, authenticated;

create or replace function india_today() returns date language sql stable as $$
  select (now() at time zone 'Asia/Kolkata')::date
$$;

-- Run by record_view on the first view of each day. Salts older than yesterday go, so old hashes can never be matched again.
create or replace function analytics_housekeeping()
returns void language sql security definer set search_path = public as $$
  delete from visit_salts where day < india_today() - 1;
  delete from page_views where day < india_today() - 400;
$$;

-- One page view. p_fp is sha256(address + browser) made by the Worker; the address itself never reaches the database.
create or replace function record_view(p_path text, p_piece text, p_fp text, p_referrer text, p_device text)
returns void language plpgsql security definer set search_path = public as $$
declare
  d date := india_today();
  s text;
begin
  if p_fp !~ '^[0-9a-f]{64}$' then raise exception 'bad visitor hash'; end if;
  insert into visit_salts (day, salt)
  values (d, replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''))
  on conflict (day) do nothing;
  if found then perform analytics_housekeeping(); end if; -- first view of a new day: yesterday's-but-one salt goes
  select salt into s from visit_salts where day = d;
  insert into page_views (day, path, piece_id, visitor, referrer, device)
  values (d, left(p_path, 200), p_piece, left(encode(sha256(convert_to(s || p_fp, 'UTF8')), 'hex'), 32),
          nullif(left(p_referrer, 100), ''), p_device);
end $$;

-- A placed order takes one unit off each listing that has a private count. Never below zero; never sells out by
-- itself (the owner decides when a size is gone, because a count can be wrong).
create or replace function take_stock_on_order()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status in ('paid', 'cod_placed') and old.status in ('pending_payment', 'failed') then
    update stock_counts c set units = greatest(c.units - 1, 0), updated_at = now()
      from jsonb_array_elements(new.items) it
     where c.listing_id = it->>'id';
  end if;
  return new;
end $$;

drop trigger if exists orders_take_stock on orders;
create trigger orders_take_stock after update of status on orders
  for each row when (old.status is distinct from new.status) execute function take_stock_on_order();

-- The fulfilment steps, the same as ops-service's FulfilmentAction. Returns 'ok', 'stale' (someone else moved it
-- first, or it is not in that status), 'bad' (a step that is not allowed) or 'missing'.
create or replace function admin_move_order(p_order text, p_action text, p_expected text, p_by text,
                                            p_courier text default null, p_tracking text default null)
returns text language plpgsql security definer set search_path = public as $$
declare
  nxt text;
  n int;
begin
  if not exists (select 1 from orders where id = p_order) then return 'missing'; end if;
  nxt := case
    when p_action = 'pack' and p_expected in ('paid', 'cod_placed') then 'packed'
    when p_action = 'ship' and p_expected = 'packed' then 'shipped'
    when p_action = 'deliver' and p_expected = 'shipped' then 'delivered'
    when p_action = 'refunded' and p_expected = 'needs_refund' then 'refunded'
  end;
  if nxt is null then return 'bad'; end if;
  if p_action = 'ship' and (coalesce(btrim(p_courier), '') = '' or coalesce(btrim(p_tracking), '') = '') then
    return 'bad';
  end if;

  update orders set status = nxt where id = p_order and status = p_expected;
  get diagnostics n = row_count;
  if n = 0 then return 'stale'; end if;

  insert into ops_shipments (order_id) values (p_order) on conflict (order_id) do nothing;
  update ops_shipments set
    packed_at = case when nxt = 'packed' then now() else packed_at end,
    packed_by = case when nxt = 'packed' then left(p_by, 120) else packed_by end,
    shipped_at = case when nxt = 'shipped' then now() else shipped_at end,
    courier = case when nxt = 'shipped' then left(btrim(p_courier), 60) else courier end,
    tracking_number = case when nxt = 'shipped' then left(btrim(p_tracking), 60) else tracking_number end,
    delivered_at = case when nxt = 'delivered' then now() else delivered_at end,
    updated_at = now()
   where order_id = p_order;
  return 'ok';
end $$;

-- Everything the dashboard shows, for India days p_from..p_to. Placed = paid or COD and anything after it.
create or replace function admin_dashboard(p_from date, p_to date)
returns jsonb language sql stable security definer set search_path = public as $$
  with
  days as (select generate_series(p_from, p_to, interval '1 day')::date as day),
  v as (select * from page_views where day between p_from and p_to),
  o as (
    select id, (created_at at time zone 'Asia/Kolkata')::date as day, total, payment, items
      from orders
     where status in ('paid', 'cod_placed', 'packed', 'shipped', 'delivered')
       and (created_at at time zone 'Asia/Kolkata')::date between p_from and p_to
  ),
  daily_visitors as (select day, count(distinct visitor) as visitors, count(*) as views from v group by day),
  daily_orders as (select day, count(*) as orders, coalesce(sum(total), 0) as revenue from o group by day)
  select jsonb_build_object(
    'from', p_from, 'to', p_to,
    'visitors', coalesce((select sum(visitors) from daily_visitors), 0),
    'views', coalesce((select sum(views) from daily_visitors), 0),
    'orders', (select count(*) from o),
    'revenue', coalesce((select sum(total) from o), 0),
    'prepaid', (select count(*) from o where payment = 'prepaid'),
    'cod', (select count(*) from o where payment = 'cod'),
    'daily', coalesce((select jsonb_agg(jsonb_build_object(
        'day', d.day, 'visitors', coalesce(dv.visitors, 0), 'views', coalesce(dv.views, 0),
        'orders', coalesce(dor.orders, 0), 'revenue', coalesce(dor.revenue, 0)) order by d.day)
      from days d left join daily_visitors dv using (day) left join daily_orders dor using (day)), '[]'::jsonb),
    'pieces_viewed', coalesce((select jsonb_agg(x order by n desc) from (
        select jsonb_build_object('id', piece_id, 'views', count(*), 'visitors', count(distinct (day, visitor))) as x,
               count(*) as n
          from v where piece_id is not null group by piece_id order by n desc limit 10) t), '[]'::jsonb),
    'pieces_ordered', coalesce((select jsonb_agg(x order by n desc) from (
        select jsonb_build_object('id', it->>'id', 'orders', count(*)) as x, count(*) as n
          from o, jsonb_array_elements(o.items) it group by it->>'id' order by n desc limit 10) t), '[]'::jsonb),
    'pages', coalesce((select jsonb_agg(x order by n desc) from (
        select jsonb_build_object('path', path, 'views', count(*)) as x, count(*) as n
          from v group by path order by n desc limit 10) t), '[]'::jsonb),
    'referrers', coalesce((select jsonb_agg(x order by n desc) from (
        select jsonb_build_object('host', referrer, 'visitors', count(distinct (day, visitor))) as x,
               count(distinct (day, visitor)) as n
          from v where referrer is not null group by referrer order by n desc limit 8) t), '[]'::jsonb),
    'devices', coalesce((select jsonb_object_agg(device, n) from (
        select device, count(distinct (day, visitor)) as n from v group by device) t), '{}'::jsonb)
  )
$$;

revoke all on function record_view(text, text, text, text, text) from public, anon, authenticated;
revoke all on function analytics_housekeeping() from public, anon, authenticated;
revoke all on function admin_move_order(text, text, text, text, text, text) from public, anon, authenticated;
revoke all on function admin_dashboard(date, date) from public, anon, authenticated;
revoke all on function take_stock_on_order() from public, anon, authenticated;
