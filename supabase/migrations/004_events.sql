-- Snagzo 004: order events (transactional outbox), a tamper-evident order history, and idempotency keys.
-- Run after 003_reviews.sql (SQL editor, or `supabase db push`). Safe to run twice.
--
-- Why
--  * Things that should happen after an order changes (tell the owner, send the buyer a message, ask for a review)
--    must never be lost and must never slow the checkout. A trigger writes one row to order_events in the SAME
--    transaction as the status change, so an event exists if and only if the change happened (the outbox pattern).
--    A Worker cron reads new events and puts them on a Cloudflare Queue; consumers act on them. Delivery is
--    at-least-once, so every consumer records a receipt and skips events it has already handled.
--  * Each event carries the SHA-256 of the one before it for the same order. Editing or deleting an old event
--    breaks every hash after it, and verify_order_chain() says so.
--  * Events hold no phone number and no address: only the order id, status, payment method, total and piece ids.

create table if not exists order_events (
  id bigint generated always as identity primary key,
  order_id text not null references orders(id),
  seq int not null,
  type text not null,
  status text not null,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  prev_hash text not null,
  hash text not null,
  published_at timestamptz,
  unique (order_id, seq)
);
create index if not exists order_events_unpublished_idx on order_events (id) where published_at is null;

create table if not exists event_receipts (
  event_id bigint not null references order_events(id),
  consumer text not null,
  done_at timestamptz not null default now(),
  primary key (event_id, consumer)
);

create table if not exists idempotency_keys (
  key text primary key,
  route text not null,
  request_hash text not null,
  status int,                 -- null while the first request is still running
  response jsonb,
  created_at timestamptz not null default now()
);

alter table order_events enable row level security;
alter table event_receipts enable row level security;
alter table idempotency_keys enable row level security;

-- The recipe for one event's hash. verify_order_chain() and src/lib/events/chain.ts use the same one.
create or replace function order_event_hash(p_prev text, p_order text, p_seq int, p_type text, p_status text, p_data jsonb, p_at timestamptz)
returns text language sql immutable set search_path = public as $$
  select encode(sha256(convert_to(concat_ws('|', p_prev, p_order, p_seq::text, p_type, p_status, p_data::text,
                (extract(epoch from p_at) * 1000000)::bigint::text), 'UTF8')), 'hex');
$$;

-- Runs inside the transaction that inserts an order or changes its status. The UPDATE already holds the
-- order's row lock, so two events for one order can never get the same seq or the same prev_hash.
create or replace function record_order_event()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  last_hash text; last_seq int; ev_type text; d jsonb; at timestamptz := now();
begin
  if tg_op = 'UPDATE' and new.status is not distinct from old.status then return new; end if;
  ev_type := case when tg_op = 'INSERT' then 'order.created' else 'order.' || new.status end;
  d := jsonb_build_object(
    'payment', new.payment,
    'total', new.total,
    'pieces', coalesce((select jsonb_agg(it->>'id') from jsonb_array_elements(new.items) it), '[]'::jsonb),
    'from', case when tg_op = 'UPDATE' then old.status end
  );
  select e.hash, e.seq into last_hash, last_seq from order_events e where e.order_id = new.id order by e.seq desc limit 1;
  last_hash := coalesce(last_hash, repeat('0', 64));
  last_seq := coalesce(last_seq, 0) + 1;
  insert into order_events (order_id, seq, type, status, data, created_at, prev_hash, hash)
  values (new.id, last_seq, ev_type, new.status, d, at, last_hash,
          order_event_hash(last_hash, new.id, last_seq, ev_type, new.status, d, at));
  return new;
end $$;

drop trigger if exists orders_record_event on orders;
create trigger orders_record_event after insert or update of status on orders
  for each row execute function record_order_event();

-- True when every event of the order links to the one before it and every hash matches its contents.
create or replace function verify_order_chain(p_order text)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare
  e record; prev text := repeat('0', 64); n int := 0;
begin
  for e in select * from order_events where order_id = p_order order by seq loop
    n := n + 1;
    if e.seq <> n or e.prev_hash <> prev
       or e.hash <> order_event_hash(e.prev_hash, e.order_id, e.seq, e.type, e.status, e.data, e.created_at) then
      return false;
    end if;
    prev := e.hash;
  end loop;
  return true;
end $$;

-- Publisher: the oldest events not yet on the queue. Two publishers may read the same rows; consumers skip repeats.
create or replace function unpublished_events(p_limit int)
returns setof order_events language sql stable security definer set search_path = public as $$
  select * from order_events where published_at is null order by id limit greatest(1, least(p_limit, 100));
$$;

create or replace function mark_events_published(p_ids bigint[])
returns int language sql security definer set search_path = public as $$
  with done as (update order_events set published_at = now() where id = any (p_ids) and published_at is null returning 1)
  select count(*)::int from done;
$$;

-- Consumer receipts. done=true only after the work succeeded, so a crash means the event is tried again.
create or replace function event_handled(p_event bigint, p_consumer text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from event_receipts where event_id = p_event and consumer = p_consumer);
$$;

create or replace function record_event_receipt(p_event bigint, p_consumer text)
returns void language sql security definer set search_path = public as $$
  insert into event_receipts (event_id, consumer) values (p_event, p_consumer) on conflict do nothing;
$$;

-- Idempotency keys for checkout. Returns one of:
--   {"state":"new"}                      first time: run the request, then idem_save()
--   {"state":"done","status":..,"response":..}   seen before with the same body: send the saved answer
--   {"state":"busy"}                     the first request with this key is still running
--   {"state":"mismatch"}                 the key was used for a different body
create or replace function idem_claim(p_key text, p_route text, p_hash text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r idempotency_keys;
begin
  delete from idempotency_keys where key = p_key and created_at < now() - interval '24 hours';
  insert into idempotency_keys (key, route, request_hash) values (p_key, p_route, p_hash) on conflict (key) do nothing;
  if found then return '{"state":"new"}'::jsonb; end if;
  select * into r from idempotency_keys where key = p_key;
  if r.route <> p_route or r.request_hash <> p_hash then return '{"state":"mismatch"}'::jsonb; end if;
  if r.status is null then return '{"state":"busy"}'::jsonb; end if;
  return jsonb_build_object('state', 'done', 'status', r.status, 'response', r.response);
end $$;

create or replace function idem_save(p_key text, p_status int, p_response jsonb)
returns void language sql security definer set search_path = public as $$
  update idempotency_keys set status = p_status, response = p_response where key = p_key;
$$;

create or replace function idem_drop(p_key text)
returns void language sql security definer set search_path = public as $$
  delete from idempotency_keys where key = p_key and status is null;
$$;

-- Housekeeping for the cron: old keys and old receipts.
create or replace function housekeeping()
returns jsonb language plpgsql security definer set search_path = public as $$
declare holds int; keys int;
begin
  delete from piece_holds where expires_at < now();
  get diagnostics holds = row_count;
  delete from idempotency_keys where created_at < now() - interval '24 hours';
  get diagnostics keys = row_count;
  return jsonb_build_object('expired_holds', holds, 'old_keys', keys);
end $$;

revoke all on function order_event_hash(text, text, int, text, text, jsonb, timestamptz) from public, anon, authenticated;
revoke all on function record_order_event() from public, anon, authenticated;
revoke all on function verify_order_chain(text) from public, anon, authenticated;
revoke all on function unpublished_events(int) from public, anon, authenticated;
revoke all on function mark_events_published(bigint[]) from public, anon, authenticated;
revoke all on function event_handled(bigint, text) from public, anon, authenticated;
revoke all on function record_event_receipt(bigint, text) from public, anon, authenticated;
revoke all on function idem_claim(text, text, text) from public, anon, authenticated;
revoke all on function idem_save(text, int, jsonb) from public, anon, authenticated;
revoke all on function idem_drop(text) from public, anon, authenticated;
revoke all on function housekeeping() from public, anon, authenticated;
