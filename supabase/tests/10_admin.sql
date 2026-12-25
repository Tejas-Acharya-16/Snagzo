-- 008: private stock counts, the fulfilment steps, the visitor count and the dashboard.
insert into orders (id, status, payment, items, quote, address, phone, total) values
  ('A1', 'pending_payment', 'prepaid', '[{"id":"hoalen-m","stock":"many"}]', '{}', '{}', '9000000021', 799),
  ('A2', 'pending_payment', 'cod',     '[{"id":"hoalen-m","stock":"many"}]', '{}', '{}', '9000000022', 799),
  ('A3', 'pending_payment', 'prepaid', '[{"id":"hoalen-m","stock":"many"}]', '{}', '{}', '9000000023', 799),
  ('A4', 'pending_payment', 'prepaid', '[{"id":"hoalen-l","stock":"many"}]', '{}', '{}', '9000000024', 799);
insert into stock_counts (listing_id, units) values ('hoalen-m', 1);
do $$ begin
  -- stock: a placed order takes one off, never below zero; a failed or cancelled order takes nothing
  assert mark_paid('A1', 'pay_A1') = 'ok';
  assert (select units from stock_counts where listing_id = 'hoalen-m') = 0, 'a paid order takes one unit off';
  assert mark_cod_placed('A2') = 'ok';
  assert (select units from stock_counts where listing_id = 'hoalen-m') = 0, 'never below zero';
  perform mark_failed('A3');
  assert (select units from stock_counts where listing_id = 'hoalen-m') = 0;
  assert mark_paid('A4', 'pay_A4') = 'ok', 'a listing without a count is still sold';
  assert not exists (select 1 from stock_counts where listing_id = 'hoalen-l'), 'no count is made up';
  update stock_counts set units = 5 where listing_id = 'hoalen-m';
  assert mark_paid('A1', 'pay_A1') = 'already';
  assert (select units from stock_counts where listing_id = 'hoalen-m') = 5, 'a repeated payment report takes nothing';

  -- fulfilment: compare-and-set along pack -> ship -> deliver
  assert admin_move_order('nope', 'pack', 'paid', 'owner') = 'missing';
  assert admin_move_order('A1', 'ship', 'paid', 'owner') = 'bad', 'cannot ship before packing';
  assert admin_move_order('A1', 'pack', 'cod_placed', 'owner') = 'stale', 'the expected status must match';
  assert admin_move_order('A1', 'pack', 'paid', 'owner') = 'ok';
  assert admin_move_order('A1', 'pack', 'paid', 'owner') = 'stale', 'a second press changes nothing';
  assert admin_move_order('A1', 'ship', 'packed', 'owner', 'Shiprocket', ' ') = 'bad', 'shipping needs a tracking number';
  assert admin_move_order('A1', 'ship', 'packed', 'owner', 'Shiprocket', 'SR123') = 'ok';
  assert (select courier || ':' || tracking_number from ops_shipments where order_id = 'A1') = 'Shiprocket:SR123';
  assert admin_move_order('A1', 'deliver', 'shipped', 'owner') = 'ok';
  assert (select status from orders where id = 'A1') = 'delivered';
  assert (select packed_at is not null and shipped_at is not null and delivered_at is not null from ops_shipments where order_id = 'A1');
  assert admin_move_order('A2', 'refunded', 'cod_placed', 'owner') = 'bad';

  -- visitors: the same visitor twice in a day counts once; the stored hash is not the one sent
  perform record_view('/', null, repeat('a', 64), 'instagram.com', 'phone');
  perform record_view('/p/hoalen-m', 'hoalen-m', repeat('a', 64), null, 'phone');
  perform record_view('/p/hoalen-m', 'hoalen-m', repeat('b', 64), null, 'computer');
  assert (select count(*) from page_views) = 3;
  assert (select count(distinct visitor) from page_views) = 2;
  assert not exists (select 1 from page_views where visitor = left(repeat('a', 64), 32)), 'the hash is salted';
  begin
    perform record_view('/', null, 'not-a-hash', null, 'phone');
    assert false, 'a bad hash is refused';
  exception when raise_exception then null;
  end;
end $$;

-- the dashboard adds it all up
do $$ declare d jsonb := admin_dashboard(india_today() - 6, india_today()); begin
  assert (d->>'visitors')::int = 2, 'two visitors today';
  assert (d->>'views')::int = 3;
  assert (d->>'orders')::int = 3, 'A1, A2 and A4 are placed';
  assert (d->>'revenue')::int = 2397;
  assert (d->>'cod')::int = 1;
  assert jsonb_array_length(d->'daily') = 7, 'one row per day, empty days included';
  assert (d->'pieces_viewed'->0->>'id') = 'hoalen-m' and (d->'pieces_viewed'->0->>'views')::int = 2;
  assert (d->'pieces_ordered'->0->>'id') = 'hoalen-m' and (d->'pieces_ordered'->0->>'orders')::int = 2;
  assert (d->'referrers'->0->>'host') = 'instagram.com';
  assert (d->'devices'->>'phone')::int = 1;
end $$;

-- old salts go, so yesterday's visitors can never be matched with today's
insert into visit_salts (day, salt) values (india_today() - 5, 'old');
select analytics_housekeeping();
do $$ begin
  assert not exists (select 1 from visit_salts where day < india_today() - 1);
  assert exists (select 1 from visit_salts where day = india_today());
end $$;
