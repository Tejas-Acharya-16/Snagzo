-- A basket is held whole or not at all, expired holds are ignored even before any clean-up, and an order can re-hold its own pieces.
insert into orders (id, status, payment, items, quote, address, phone, total) values
  ('S', 'pending_payment', 'prepaid', '[{"id":"p1"}]', '{}', '{}', '9000000003', 100);
select mark_paid('S', 'pay_S');                                  -- p1 is sold
do $$ begin
  assert hold_pieces(array['p1','p2'], 'C', 15) = array['p1'], 'a sold piece blocks the whole basket';
  assert (select count(*) from piece_holds) = 0, 'p2 must not be held when p1 is not available';
  assert hold_pieces(array['p2','p3'], 'C', 15) = '{}', 'free pieces can be held';
  assert hold_pieces(array['p2','p3'], 'C', 15) = '{}', 'the same order can hold its own pieces again';
  assert hold_pieces(array['p3'], 'D', 15) = array['p3'], 'another order cannot take a held piece';
  assert 'p2' = any (unavailable_pieces()), 'held pieces show as unavailable';
end $$;
update piece_holds set expires_at = now() - interval '1 second';
do $$ begin
  assert not ('p2' = any (unavailable_pieces())), 'expired holds are not unavailable';
  assert hold_pieces(array['p3'], 'D', 15) = '{}', 'an expired hold does not block, with no clean-up job needed';
end $$;
