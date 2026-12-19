-- Demo data for a local back office: about 45 made-up orders over the last 30 days, a few reviews and referrals.
-- Only for `docker compose --profile demo up`. Every id starts with SZDEMO and every phone with 90000.
-- Never run this against a real database.
--
-- Order events are written with past timestamps so the dashboard has a month of history. The trigger normally
-- stamps now(), so it is switched off for the insert and each event is hashed with the same order_event_hash()
-- the trigger uses: the tamper-evident chain still verifies for every demo order.

do $$
declare
  brands text[] := array['Levi''s', 'Allen Solly', 'Puma', 'U.S. Polo Assn.', 'H&M', 'Zara', 'Adidas'];
  items text[] := array['511 slim jeans', 'Oxford shirt', 'Running tee', 'Polo t-shirt', 'Overshirt', 'Cargo trousers', 'Hoodie'];
  names text[] := array['Asha Rao', 'Karthik N', 'Meera S', 'Rahul K', 'Divya P', 'Nikhil G', 'Sneha R', 'Arjun M', 'Pooja B', 'Varun T'];
  cities text[] := array['Bengaluru', 'Bengaluru', 'Bengaluru', 'Mysuru', 'Mangaluru', 'Hubballi'];
  i int; n int := 45; demo_id text; placed timestamptz; pay text; st text; final text; total int; b int;
  path text[]; step text; seq int; prev text; h text; d jsonb; at timestamptz; frm text;
begin
  if exists (select 1 from orders where id like 'SZDEMO%') then
    raise notice 'demo data already there';
    return;
  end if;
  alter table orders disable trigger orders_record_event;

  for i in 1..n loop
    demo_id := 'SZDEMO' || lpad(i::text, 4, '0');
    placed := now() - make_interval(days => (n - i) * 30 / n, hours => (i * 7) % 11, mins => (i * 13) % 60);
    pay := case when i % 3 = 0 then 'cod' else 'prepaid' end;
    b := 1 + (i % 7);
    total := 499 + ((i * 137) % 9) * 100;
    -- older orders are further along; the newest wait to be packed
    final := case
      when i = 7 then 'needs_refund'
      when i > n - 4 then case when pay = 'cod' then 'cod_placed' else 'paid' end
      when i > n - 7 then 'packed'
      when i > n - 11 then 'shipped'
      when i % 13 = 0 then 'failed'
      else 'delivered' end;
    path := case final
      when 'failed' then array['pending_payment', 'failed']
      when 'needs_refund' then array['pending_payment', 'needs_refund']
      else array['pending_payment', case when pay = 'cod' then 'cod_placed' else 'paid' end]
           || (case final when 'packed' then array['packed']
                          when 'shipped' then array['packed', 'shipped']
                          when 'delivered' then array['packed', 'shipped', 'delivered']
                          else array[]::text[] end) end;

    insert into orders (id, created_at, status, payment, items, quote, address, phone, total)
    values (demo_id, placed, final, pay,
      jsonb_build_array(jsonb_build_object('id', 'demo-' || i, 'brand', brands[b], 'title', items[b], 'size', (array['S','M','L','XL','32'])[1 + i % 5], 'price', total, 'image', '', 'fixJobs', '[]'::jsonb)),
      jsonb_build_object('total', total),
      jsonb_build_object('name', names[1 + i % 10], 'phone', '90000' || lpad(i::text, 5, '0'), 'email', '', 'line1', i || ', 4th Cross, Jayanagar', 'line2', '',
                         'city', cities[1 + i % 6], 'state', 'Karnataka', 'pincode', '5600' || lpad((i % 99)::text, 2, '0')),
      '90000' || lpad(i::text, 5, '0'), total);

    prev := repeat('0', 64); seq := 0; frm := null;
    foreach step in array path loop
      seq := seq + 1;
      at := placed + make_interval(hours => (seq - 1) * 9);
      d := jsonb_build_object('payment', pay, 'total', total, 'pieces', jsonb_build_array('demo-' || i), 'from', frm);
      h := order_event_hash(prev, demo_id, seq, case when seq = 1 then 'order.created' else 'order.' || step end, step, d, at);
      insert into order_events (order_id, seq, type, status, data, created_at, prev_hash, hash)
      values (demo_id, seq, case when seq = 1 then 'order.created' else 'order.' || step end, step, d, at, prev, h);
      prev := h; frm := step;
    end loop;

    if final in ('shipped', 'delivered') and to_regclass('public.ops_shipments') is not null then
      execute 'insert into ops_shipments (order_id, courier, tracking_number, packed_at, packed_by, shipped_at, delivered_at)
               values ($1, $2, $3, $4, $5, $6, $7) on conflict do nothing'
        using demo_id, (array['Shadowfax', 'Delhivery', 'Porter'])[1 + i % 3], 'DEMO-' || lpad(i::text, 6, '0'),
              placed + interval '9 hours', 'demo packer', placed + interval '18 hours',
              case when final = 'delivered' then placed + interval '27 hours' end;
    end if;
  end loop;

  alter table orders enable trigger orders_record_event;

  insert into reviews (order_id, piece_id, piece, name, rating, text, status) values
    ('SZDEMO0003', 'demo-3', 'U.S. Polo Assn. Polo t-shirt', 'Karthik', 4, 'The stitch near the hem is loose like the photo showed, but nobody notices it. Fits well.', 'pending'),
    ('SZDEMO0005', 'demo-5', 'Zara Cargo trousers', 'Meera', 5, 'Flaw was exactly where the ring on the photo was. Great price for the brand.', 'pending'),
    ('SZDEMO0010', 'demo-10', 'Allen Solly Oxford shirt', 'Rahul', 3, 'Collar mark is a bit bigger than I expected. Still worth it at this price.', 'approved');

  insert into referral_codes (code, phone) values ('DEMOASHA', '9000000011') on conflict do nothing;
  insert into referral_uses (order_id, code, friend_phone) values
    ('SZDEMO0012', 'DEMOASHA', '9000000012'),
    ('SZDEMO0040', 'DEMOASHA', '9000000040')
  on conflict do nothing;
end $$;

-- Every demo order's history must still check out.
do $$ begin
  assert (select bool_and(verify_order_chain(id)) from orders where id like 'SZDEMO%'), 'a demo chain does not verify';
end $$;
