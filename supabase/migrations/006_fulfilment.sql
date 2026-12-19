-- Snagzo 006: fulfilment statuses, for the Java back office (ops-service). Run after 005_pii.sql. Safe to run twice.
--
-- After payment an order now moves on: paid / cod_placed -> packed -> shipped -> delivered, and
-- needs_refund -> refunded once the owner has refunded it in Razorpay. The ops-service changes the status with a
-- compare-and-set (update ... where status = <expected>), so two people can never ship the same order twice.
-- The 004 trigger records every change as a chained order event, so the history covers fulfilment too.
-- The ops-service creates its own ops_* tables (shipments, users, offsets, read models) with Flyway.

alter table orders drop constraint if exists orders_status_check;
alter table orders add constraint orders_status_check
  check (status in ('pending_payment','paid','cod_placed','failed','cancelled','needs_refund',
                    'packed','shipped','delivered','refunded'));

create index if not exists orders_status_created_idx on orders (status, created_at desc);

-- Razorpay retries webhooks and buyers reload the confirmation page. Once an order is packed, shipped or delivered,
-- a repeated report of the same payment must answer 'already', not 'conflict' (which raises a refund alarm).
-- Same bodies as 002, with only the 'already' line widened.
create or replace function mark_paid(p_order text, p_payment text)
returns text language plpgsql security definer set search_path = public as $$
declare
  itm jsonb; ids text[]; st text; pay text;
begin
  select items into itm from orders where id = p_order;       -- items never change after the order is created
  if itm is null then return 'missing'; end if;
  ids := array(select it->>'id' from jsonb_array_elements(itm) it);
  perform lock_pieces(ids);

  select status, payment into st, pay from orders where id = p_order for update;
  if st = 'paid' or (st in ('packed', 'shipped', 'delivered') and pay = 'prepaid') then return 'already'; end if;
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

create or replace function mark_cod_placed(p_order text)
returns text language plpgsql security definer set search_path = public as $$
declare
  itm jsonb; ids text[]; st text; pay text;
begin
  select items into itm from orders where id = p_order;
  if itm is null then return 'missing'; end if;
  ids := array(select it->>'id' from jsonb_array_elements(itm) it);
  perform lock_pieces(ids);

  select status, payment into st, pay from orders where id = p_order for update;
  if st = 'cod_placed' or (st in ('packed', 'shipped', 'delivered') and pay = 'cod') then return 'already'; end if;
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

revoke all on function mark_paid(text, text) from public, anon, authenticated;
revoke all on function mark_cod_placed(text) from public, anon, authenticated;
