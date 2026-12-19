-- Snagzo orders, stock holds and referrals.
-- Run once in the Supabase SQL editor (or `supabase db push`).
-- Only the server talks to these tables, with the service role key. Row level security is ON
-- with no policies, so the public anon key can read or write nothing.

create table if not exists orders (
  id text primary key,
  created_at timestamptz not null default now(),
  status text not null check (status in ('pending_payment','paid','cod_placed','failed','cancelled')),
  payment text not null check (payment in ('prepaid','cod')),
  items jsonb not null,
  quote jsonb not null,
  address jsonb not null,
  phone text not null,
  total integer not null,
  razorpay_order_id text unique,
  payment_id text unique,
  referral_code text
);
create index if not exists orders_phone_idx on orders (phone);

create table if not exists sold_pieces (
  piece_id text primary key,
  order_id text not null references orders(id),
  sold_at timestamptz not null default now()
);

create table if not exists piece_holds (
  piece_id text primary key,
  order_id text not null,
  expires_at timestamptz not null
);

create table if not exists referral_codes (
  code text primary key,
  phone text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists referral_uses (
  order_id text primary key references orders(id),
  code text not null references referral_codes(code),
  friend_phone text not null,
  created_at timestamptz not null default now(),
  reward_sent boolean not null default false
);

alter table orders enable row level security;
alter table sold_pieces enable row level security;
alter table piece_holds enable row level security;
alter table referral_codes enable row level security;
alter table referral_uses enable row level security;

-- All or nothing: returns the ids that are not available. Empty array = all held.
create or replace function hold_pieces(p_ids text[], p_order text, p_minutes int)
returns text[] language plpgsql security definer set search_path = public as $$
declare
  taken text[];
begin
  perform pg_advisory_xact_lock(hashtext('snagzo_holds'));
  delete from piece_holds where expires_at < now();
  select coalesce(array_agg(id), '{}') into taken from unnest(p_ids) as id
   where exists (select 1 from sold_pieces s where s.piece_id = id)
      or exists (select 1 from piece_holds h where h.piece_id = id and h.order_id <> p_order);
  if array_length(taken, 1) > 0 then
    return taken;
  end if;
  insert into piece_holds (piece_id, order_id, expires_at)
  select id, p_order, now() + make_interval(mins => p_minutes) from unnest(p_ids) as id
  on conflict (piece_id) do update set order_id = excluded.order_id, expires_at = excluded.expires_at;
  return '{}';
end $$;

create or replace function unavailable_pieces()
returns text[] language sql security definer set search_path = public as $$
  select coalesce(array_agg(piece_id), '{}') from (
    select piece_id from sold_pieces
    union select piece_id from piece_holds where expires_at > now()
  ) t;
$$;

-- Idempotent: the browser and the webhook may both report the same payment.
create or replace function mark_paid(p_order text, p_payment text)
returns text language plpgsql security definer set search_path = public as $$
declare
  st text;
begin
  select status into st from orders where id = p_order for update;
  if st is null then return 'missing'; end if;
  if st = 'paid' then return 'already'; end if;
  update orders set status = 'paid', payment_id = p_payment where id = p_order;
  insert into sold_pieces (piece_id, order_id)
    select it->>'id', p_order from orders o, jsonb_array_elements(o.items) it where o.id = p_order
  on conflict (piece_id) do nothing;
  delete from piece_holds where order_id = p_order;
  return 'ok';
end $$;

create or replace function mark_cod_placed(p_order text)
returns void language plpgsql security definer set search_path = public as $$
begin
  update orders set status = 'cod_placed' where id = p_order and status = 'pending_payment';
  insert into sold_pieces (piece_id, order_id)
    select it->>'id', p_order from orders o, jsonb_array_elements(o.items) it where o.id = p_order
  on conflict (piece_id) do nothing;
  delete from piece_holds where order_id = p_order;
end $$;

create or replace function mark_failed(p_order text)
returns void language plpgsql security definer set search_path = public as $$
begin
  update orders set status = 'failed' where id = p_order and status = 'pending_payment';
  delete from piece_holds where order_id = p_order;
end $$;

-- These functions run as their owner; keep them away from the public roles.
revoke all on function hold_pieces(text[], text, int) from public, anon, authenticated;
revoke all on function unavailable_pieces() from public, anon, authenticated;
revoke all on function mark_paid(text, text) from public, anon, authenticated;
revoke all on function mark_cod_placed(text) from public, anon, authenticated;
revoke all on function mark_failed(text) from public, anon, authenticated;
