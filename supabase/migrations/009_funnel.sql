-- 009: the drop-off funnel on the admin dashboard (owner's ask, 25 Dec 2026: "where they stop purchasing").
-- Page views (008) already show visits, piece views and checkout opens. This adds the steps a page view cannot show:
-- added to bag, pressed Pay, closed the payment window, payment failed, pincode outside the delivery area.
-- Same privacy as page_views: the Worker sends a one-way hash of address + browser, the database salts it with the
-- day's random salt (visit_salts, deleted after two days), so a step is counted once per visitor per day and can never
-- be followed from one day to the next. No cookies, nothing on the device. Safe to run twice.

create table if not exists funnel_steps (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  day date not null,
  step text not null check (step in ('bag_add', 'pay_click', 'pay_closed', 'pay_failed', 'area_blocked')),
  visitor text not null check (char_length(visitor) = 32)
);
create index if not exists funnel_steps_day_idx on funnel_steps (day, step);

alter table funnel_steps enable row level security;
revoke all on funnel_steps from anon, authenticated;

-- applied by hand on 25 Dec; kept here so a fresh database matches
alter function india_today() set search_path = public;

create or replace function analytics_housekeeping()
returns void language sql security definer set search_path = public as $$
  delete from visit_salts where day < india_today() - 1;
  delete from page_views where day < india_today() - 400;
  delete from funnel_steps where day < india_today() - 400;
$$;

-- One funnel step. p_fp is sha256(address + browser) made by the Worker, exactly as for record_view.
create or replace function record_step(p_step text, p_fp text)
returns void language plpgsql security definer set search_path = public as $$
declare
  d date := india_today();
  s text;
begin
  if p_fp !~ '^[0-9a-f]{64}$' then raise exception 'bad visitor hash'; end if;
  insert into visit_salts (day, salt)
  values (d, replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''))
  on conflict (day) do nothing;
  if found then perform analytics_housekeeping(); end if;
  select salt into s from visit_salts where day = d;
  insert into funnel_steps (day, step, visitor)
  values (d, p_step, left(encode(sha256(convert_to(s || p_fp, 'UTF8')), 'hex'), 32));
end $$;

-- The funnel for India days p_from..p_to. Each step counts visitors once per day; "placed" counts orders, because an
-- order is not tied to a visitor hash (and should not be).
create or replace function admin_funnel(p_from date, p_to date)
returns jsonb language sql stable security definer set search_path = public as $$
  with
  v as (select day, visitor, piece_id, path from page_views where day between p_from and p_to),
  s as (select day, visitor, step from funnel_steps where day between p_from and p_to)
  select jsonb_build_object(
    'from', p_from, 'to', p_to,
    'visitors', (select count(distinct (day, visitor)) from v),
    'viewed_piece', (select count(distinct (day, visitor)) from v where piece_id is not null),
    'added_to_bag', (select count(distinct (day, visitor)) from s where step = 'bag_add'),
    'opened_checkout', (select count(distinct (day, visitor)) from v where path = '/checkout'),
    'pressed_pay', (select count(distinct (day, visitor)) from s where step = 'pay_click'),
    'placed', (select count(*) from orders
                where status in ('paid', 'cod_placed', 'packed', 'shipped', 'delivered')
                  and (created_at at time zone 'Asia/Kolkata')::date between p_from and p_to),
    'closed_payment', (select count(distinct (day, visitor)) from s where step = 'pay_closed'),
    'payment_failed', (select count(distinct (day, visitor)) from s where step = 'pay_failed'),
    'outside_area', (select count(distinct (day, visitor)) from s where step = 'area_blocked')
  )
$$;

revoke all on function record_step(text, text) from public, anon, authenticated;
revoke all on function admin_funnel(date, date) from public, anon, authenticated;
revoke all on function analytics_housekeeping() from public, anon, authenticated;
