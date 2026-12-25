-- A listing the owner has many of ("stock": "many" on the order item) can be ordered again and again.
-- Single pieces in the same basket still sell once.
insert into orders (id, status, payment, items, quote, address, phone, total) values
  ('M1', 'pending_payment', 'prepaid', '[{"id":"many1","stock":"many"}]',                    '{}', '{}', '9000000011', 799),
  ('M2', 'pending_payment', 'prepaid', '[{"id":"many1","stock":"many"}]',                    '{}', '{}', '9000000012', 799),
  ('M3', 'pending_payment', 'cod',     '[{"id":"many1","stock":"many"}]',                    '{}', '{}', '9000000013', 799),
  ('M4', 'pending_payment', 'cod',     '[{"id":"many1","stock":"many"},{"id":"one1"}]',      '{}', '{}', '9000000014', 1598),
  ('M5', 'pending_payment', 'prepaid', '[{"id":"many1","stock":"many"},{"id":"one1"}]',      '{}', '{}', '9000000015', 1598),
  ('M6', 'pending_payment', 'prepaid', '[{"id":"many2"}]',                                   '{}', '{}', '9000000016', 799),
  ('M7', 'pending_payment', 'prepaid', '[{"id":"many2"}]',                                   '{}', '{}', '9000000017', 799);
do $$ begin
  assert mark_paid('M1', 'pay_M1') = 'ok', 'first order of a many listing is paid';
  assert mark_paid('M2', 'pay_M2') = 'ok', 'a second order of the same many listing is paid too';
  assert mark_cod_placed('M3') = 'ok', 'a COD order of the same many listing is placed';
  assert mark_paid('M2', 'pay_M2') = 'already', 'a repeated report is still idempotent';
  assert not exists (select 1 from sold_pieces where piece_id = 'many1'), 'a many listing never shows as sold';
  assert not ('many1' = any (unavailable_pieces())), 'a many listing never shows as unavailable';

  assert mark_cod_placed('M4') = 'ok', 'a basket with a many listing and a single piece is placed';
  assert (select order_id from sold_pieces where piece_id = 'one1') = 'M4', 'the single piece is sold to that order';
  assert mark_paid('M5', 'pay_M5') = 'conflict', 'the single piece in another basket is still refused';
  assert (select status from orders where id = 'M5') = 'needs_refund';

  -- an order item without the flag (every order before 007) is still one piece
  assert mark_paid('M6', 'pay_M6') = 'ok';
  assert mark_paid('M7', 'pay_M7') = 'conflict', 'an item without "stock" keeps the old one-piece rule';
end $$;
