-- Cash on delivery claims its pieces; a payment landing on a cancelled order is flagged, not silently accepted.
insert into orders (id, status, payment, items, quote, address, phone, total) values
  ('K', 'pending_payment', 'cod',     '[{"id":"c1"}]', '{}', '{}', '9000000004', 100),
  ('L', 'pending_payment', 'cod',     '[{"id":"c1"}]', '{}', '{}', '9000000005', 100),
  ('X', 'cancelled',       'prepaid', '[{"id":"c2"}]', '{}', '{}', '9000000006', 100);
select hold_pieces(array['c1'], 'K', 15);
do $$ begin
  assert mark_cod_placed('K') = 'ok', 'COD order claims its piece';
  assert (select status from orders where id = 'K') = 'cod_placed';
  assert mark_cod_placed('L') = 'conflict', 'a second COD order for the same piece is refused';
  assert (select status from orders where id = 'L') = 'cancelled', 'the refused COD order is cancelled';
  assert mark_paid('X', 'pay_X') = 'conflict', 'money for a cancelled order is flagged';
  assert (select status from orders where id = 'X') = 'needs_refund';
  assert not exists (select 1 from sold_pieces where piece_id = 'c2'), 'a cancelled order must not sell its piece';
end $$;
