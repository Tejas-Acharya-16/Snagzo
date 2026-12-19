-- A buyer's 15 minute hold runs out while they are still on their UPI app. Someone else takes the piece.
-- Both payments then arrive. The piece can only go to one of them; the other must be flagged for a refund.
insert into orders (id, status, payment, items, quote, address, phone, total) values
  ('A', 'pending_payment', 'prepaid', '[{"id":"p1"}]', '{}', '{}', '9000000001', 100),
  ('B', 'pending_payment', 'prepaid', '[{"id":"p1"}]', '{}', '{}', '9000000002', 100);

select hold_pieces(array['p1'], 'A', 15);
update piece_holds set expires_at = now() - interval '1 minute' where order_id = 'A';
do $$ begin assert hold_pieces(array['p1'], 'B', 15) = '{}', 'B should get the piece once A''s hold has run out'; end $$;

select mark_paid('A', 'pay_A');   -- A's money arrives late, through the webhook
select mark_paid('B', 'pay_B');

do $$ begin
  assert (select count(*) from orders o where o.status = 'paid'
            and exists (select 1 from jsonb_array_elements(o.items) it
                         where not exists (select 1 from sold_pieces s where s.piece_id = it->>'id' and s.order_id = o.id))) = 0,
    'an order is marked paid for a piece that is sold to someone else';
end $$;
