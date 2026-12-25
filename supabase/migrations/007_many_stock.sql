-- Snagzo 007: listings the owner has many of. Run after 006_fulfilment.sql (SQL editor, or `supabase db push`).
-- Safe to run twice. Run it BEFORE the shop code that sells "many" listings goes live.
--
-- Until now every listing was one piece: the first paid order wrote its id to sold_pieces and every later order for
-- the same id became 'needs_refund' (prepaid) or 'cancelled' (COD). Some listings are now a size the owner has
-- several of (products.json "stock": "many"). The server marks those order items with "stock": "many" and never
-- holds them; these functions now leave them out of the sold and held checks, so they can be ordered again and
-- again until the owner sets the listing to sold in products.json. No stock count is stored anywhere.
-- Orders created before this change have no "stock" field, so they behave exactly as before.
--
-- Same bodies as 006, with only the line that collects the ids changed.

create or replace function mark_paid(p_order text, p_payment text)
returns text language plpgsql security definer set search_path = public as $$
declare
  itm jsonb; ids text[]; st text; pay text;
begin
  select items into itm from orders where id = p_order;       -- items never change after the order is created
  if itm is null then return 'missing'; end if;
  ids := array(select it->>'id' from jsonb_array_elements(itm) it where coalesce(it->>'stock', 'one') <> 'many');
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
  delete from piece_holds where piece_id = any (ids) or order_id = p_order;
  return 'ok';
end $$;

create or replace function mark_cod_placed(p_order text)
returns text language plpgsql security definer set search_path = public as $$
declare
  itm jsonb; ids text[]; st text; pay text;
begin
  select items into itm from orders where id = p_order;
  if itm is null then return 'missing'; end if;
  ids := array(select it->>'id' from jsonb_array_elements(itm) it where coalesce(it->>'stock', 'one') <> 'many');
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
  delete from piece_holds where piece_id = any (ids) or order_id = p_order;
  return 'ok';
end $$;

revoke all on function mark_paid(text, text) from public, anon, authenticated;
revoke all on function mark_cod_placed(text) from public, anon, authenticated;
