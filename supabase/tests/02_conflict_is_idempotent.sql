-- After the late-payment clash: the loser is flagged for refund, and repeated webhooks change nothing.
insert into orders (id, status, payment, items, quote, address, phone, total) values
  ('A', 'pending_payment', 'prepaid', '[{"id":"p1"}]', '{}', '{}', '9000000001', 100),
  ('B', 'pending_payment', 'prepaid', '[{"id":"p1"}]', '{}', '{}', '9000000002', 100);
select hold_pieces(array['p1'], 'A', 15);
update piece_holds set expires_at = now() - interval '1 minute' where order_id = 'A';
select hold_pieces(array['p1'], 'B', 15);
do $$ begin
  assert mark_paid('A', 'pay_A') = 'ok', 'first payment wins the piece';
  assert mark_paid('B', 'pay_B') = 'conflict', 'second payment for the same piece is a conflict';
  assert (select status from orders where id = 'B') = 'needs_refund', 'the loser is flagged for refund';
  assert (select payment_id from orders where id = 'B') = 'pay_B', 'the payment id is kept so the owner can refund it';
  assert mark_paid('B', 'pay_B') = 'conflict', 'a repeated webhook gives the same answer';
  assert mark_paid('A', 'pay_A') = 'already', 'a repeated webhook for the winner changes nothing';
  assert (select count(*) from sold_pieces where piece_id = 'p1' and order_id = 'A') = 1, 'p1 stays with A';
  assert (select count(*) from piece_holds) = 0, 'no hold is left behind';
end $$;
