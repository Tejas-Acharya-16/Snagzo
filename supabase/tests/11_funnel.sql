-- 009: the drop-off funnel. Steps are salted per day like page views, counted once per visitor per day.
insert into orders (id, status, payment, items, quote, address, phone, total) values
  ('F1', 'pending_payment', 'prepaid', '[{"id":"hoalen-m","stock":"many"}]', '{}', '{}', '9000000031', 799),
  ('F2', 'pending_payment', 'prepaid', '[{"id":"hoalen-l","stock":"many"}]', '{}', '{}', '9000000032', 799);
do $$
declare f jsonb; a text := repeat('a', 64); b text := repeat('b', 64);
begin
  perform record_view('/', null, a, null, 'phone');
  perform record_view('/', null, b, null, 'phone');
  perform record_view('/p/hoalen-m', 'hoalen-m', a, null, 'phone');
  perform record_step('bag_add', a);
  perform record_step('bag_add', a);
  perform record_view('/checkout', null, a, null, 'phone');
  perform record_step('pay_click', a);
  perform record_step('pay_closed', a);
  perform record_step('area_blocked', b);
  assert mark_paid('F1', 'pay_F1') = 'ok';
  f := admin_funnel(india_today() - 6, india_today());
  assert (f->>'visitors')::int = 2, 'two people visited';
  assert (f->>'viewed_piece')::int = 1;
  assert (f->>'added_to_bag')::int = 1, 'two adds by one person count once';
  assert (f->>'opened_checkout')::int = 1;
  assert (f->>'pressed_pay')::int = 1;
  assert (f->>'placed')::int = 1, 'only placed orders count';
  assert (f->>'closed_payment')::int = 1;
  assert (f->>'payment_failed')::int = 0;
  assert (f->>'outside_area')::int = 1;
  assert (select count(*) from funnel_steps where visitor = left(a, 32)) = 0, 'the raw hash is never stored';
  begin
    perform record_step('steal_money', a);
    assert false, 'unknown steps are refused';
  exception when check_violation then null;
  end;
  begin
    perform record_step('bag_add', 'not-a-hash');
    assert false, 'a bad hash is refused';
  exception when raise_exception then null;
  end;
end $$;
