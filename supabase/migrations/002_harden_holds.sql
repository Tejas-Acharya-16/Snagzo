-- Snagzo 002: safer stock holds and payments.
-- Run after 001_init.sql (SQL editor, or `supabase db push`). Safe to run twice.
--
-- What was wrong in 001
--  1. mark_paid never checked who owned the piece. If a buyer's 15 minute hold ran out while they were still
--     paying, a second buyer could take the piece, and when both payments arrived both orders became "paid"
--     for one piece. supabase/tests/01_late_payment.sql shows it.
--  2. One global lock made every buyer wait for every other buyer. Fine for 60 pieces, wrong as a habit.
--  3. hold_pieces relied on a delete to ignore expired holds; the check itself now ignores them.
--
-- What this does
--  * One lock per piece, always taken in the same order, so two baskets can never deadlock.
--  * mark_paid and mark_cod_placed take the same locks, so holding and paying a piece cannot interleave.
--  * First captured payment wins a piece. A later payment for the same piece is kept on record and the
--    order becomes 'needs_refund' so the owner can refund it. It is never silently marked paid.
--  * Expired holds are ignored by every check; clean-up is housekeeping, not correctness.

alter table orders drop constraint if exists orders_status_check;
alter table orders add constraint orders_status_check
  check (status in ('pending_payment','paid','cod_placed','failed','cancelled','needs_refund'));

-- Locks every piece in the list, ordered by lock key (a total order over the real locks), so two sessions
-- that want overlapping sets always queue in the same direction. Released when the transaction ends.
create or replace function lock_pieces(p_ids text[])
returns void language plpgsql set search_path = public as $$
declare k bigint;
begin
  for k in
    select distinct hashtextextended('snagzo:piece:' || x, 0) as key from unnest(p_ids) as x order by 1
  loop
    perform pg_advisory_xact_lock(k);
  end loop;
end $$;

create or replace function hold_pieces(p_ids text[], p_order text, p_minutes int)
returns text[] language plpgsql security definer set search_path = public as $$
declare
  taken text[];
begin
  if p_ids is null or cardinality(p_ids) = 0 then return '{}'; end if;
  perform lock_pieces(p_ids);
  select coalesce(array_agg(distinct id), '{}') into taken from unnest(p_ids) as id
   where exists (select 1 from sold_pieces s where s.piece_id = id)
      or exists (select 1 from piece_holds h
                  where h.piece_id = id and h.order_id <> p_order and h.expires_at > now());
  if cardinality(taken) > 0 then
    return taken;
  end if;
  insert into piece_holds (piece_id, order_id, expires_at)
  select distinct id, p_order, now() + make_interval(mins => p_minutes) from unnest(p_ids) as id   -- a basket may repeat an id
  on conflict (piece_id) do update set order_id = excluded.order_id, expires_at = excluded.expires_at;
  return '{}';
end $$;

create or replace function unavailable_pieces()
returns text[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(piece_id), '{}') from (
    select piece_id from sold_pieces
    union select piece_id from piece_holds where expires_at > now()
  ) t;
$$;

-- Housekeeping only. Call it from a Supabase scheduled job (pg_cron) if you like; nothing depends on it.
create or replace function expire_holds()
returns int language sql security definer set search_path = public as $$
  with gone as (delete from piece_holds where expires_at < now() returning 1) select count(*)::int from gone;
$$;

-- Returns: 'ok' | 'already' | 'missing' | 'conflict'.
-- Idempotent: the browser and the webhook may both report the same payment, and Razorpay retries webhooks.
create or replace function mark_paid(p_order text, p_payment text)
returns text language plpgsql security definer set search_path = public as $$
declare
  itm jsonb; ids text[]; st text;
begin
  select items into itm from orders where id = p_order;       -- items never change after the order is created
  if itm is null then return 'missing'; end if;
  ids := array(select it->>'id' from jsonb_array_elements(itm) it);
  perform lock_pieces(ids);

  select status into st from orders where id = p_order for update;
  if st = 'paid' then return 'already'; end if;
  if st = 'needs_refund' then return 'conflict'; end if;

  -- Money has been captured, so write the payment id down in every case below.
  if st not in ('pending_payment', 'failed') then
    -- cancelled by the owner, or a COD order that somehow received a payment: record it, change nothing else
    update orders set payment_id = coalesce(payment_id, p_payment),
                      status = case when st = 'cancelled' then 'needs_refund' else st end
     where id = p_order;
    return 'conflict';
  end if;

  if exists (select 1 from sold_pieces s where s.piece_id = any (ids) and s.order_id <> p_order) then
    update orders set status = 'needs_refund', payment_id = p_payment where id = p_order;
    delete from piece_holds where order_id = p_order;
    return 'conflict';
  end if;

  update orders set status = 'paid', payment_id = p_payment where id = p_order;
  insert into sold_pieces (piece_id, order_id) select x, p_order from unnest(ids) as x on conflict (piece_id) do nothing;
  delete from piece_holds where piece_id = any (ids);          -- ours, or a stale one from someone whose time ran out
  return 'ok';
end $$;

-- Was void in 001. Returns 'ok' | 'already' | 'missing' | 'conflict'. A conflict cancels the order.
drop function if exists mark_cod_placed(text);
create or replace function mark_cod_placed(p_order text)
returns text language plpgsql security definer set search_path = public as $$
declare
  itm jsonb; ids text[]; st text;
begin
  select items into itm from orders where id = p_order;
  if itm is null then return 'missing'; end if;
  ids := array(select it->>'id' from jsonb_array_elements(itm) it);
  perform lock_pieces(ids);

  select status into st from orders where id = p_order for update;
  if st = 'cod_placed' then return 'already'; end if;
  if st <> 'pending_payment' then return 'conflict'; end if;

  if exists (select 1 from sold_pieces s where s.piece_id = any (ids) and s.order_id <> p_order)
     or exists (select 1 from piece_holds h where h.piece_id = any (ids) and h.order_id <> p_order and h.expires_at > now()) then
    update orders set status = 'cancelled' where id = p_order;
    delete from piece_holds where order_id = p_order;
    return 'conflict';
  end if;

  update orders set status = 'cod_placed' where id = p_order;
  insert into sold_pieces (piece_id, order_id) select x, p_order from unnest(ids) as x on conflict (piece_id) do nothing;
  delete from piece_holds where piece_id = any (ids);
  return 'ok';
end $$;

create or replace function mark_failed(p_order text)
returns void language plpgsql security definer set search_path = public as $$
begin
  update orders set status = 'failed' where id = p_order and status = 'pending_payment';
  delete from piece_holds where order_id = p_order;
end $$;

revoke all on function lock_pieces(text[]) from public, anon, authenticated;
revoke all on function hold_pieces(text[], text, int) from public, anon, authenticated;
revoke all on function unavailable_pieces() from public, anon, authenticated;
revoke all on function expire_holds() from public, anon, authenticated;
revoke all on function mark_paid(text, text) from public, anon, authenticated;
revoke all on function mark_cod_placed(text) from public, anon, authenticated;
revoke all on function mark_failed(text) from public, anon, authenticated;
