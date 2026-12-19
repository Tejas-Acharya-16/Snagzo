-- Every order change writes one event in the same transaction, chained by SHA-256; tampering is detected.
insert into orders (id, status, payment, items, quote, address, phone, total) values
  ('E1', 'pending_payment', 'prepaid', '[{"id":"e1"},{"id":"e2"}]', '{}', '{"name":"A"}', '9000000011', 1299);
select hold_pieces(array['e1','e2'], 'E1', 15);
do $$ begin
  assert (select count(*) from order_events where order_id = 'E1') = 1, 'creating an order writes order.created';
  assert mark_paid('E1', 'pay_E1') = 'ok';
  assert mark_paid('E1', 'pay_E1') = 'already';
  assert (select count(*) from order_events where order_id = 'E1') = 2, 'paying writes exactly one more event, a repeat writes none';
  assert (select string_agg(type, ',' order by seq) from order_events where order_id = 'E1') = 'order.created,order.paid';
  assert (select prev_hash from order_events where order_id = 'E1' and seq = 2) = (select hash from order_events where order_id = 'E1' and seq = 1),
    'each event points at the hash of the one before';
  assert verify_order_chain('E1'), 'an untouched history verifies';
  assert not exists (select 1 from order_events where data::text ~ '9000000011' or data ? 'address'), 'events never hold the phone or address';
  -- An update that does not change the status writes nothing.
  update orders set referral_code = 'R-TEST' where id = 'E1';
  assert (select count(*) from order_events where order_id = 'E1') = 2, 'non-status updates write no event';
  -- Someone edits an old event directly: the chain no longer verifies.
  update order_events set data = jsonb_set(data, '{total}', '1') where order_id = 'E1' and seq = 1;
  assert not verify_order_chain('E1'), 'an edited event is detected';
end $$;
-- Publisher and consumer receipts.
do $$ declare ids bigint[]; begin
  ids := array(select id from unpublished_events(10));
  assert cardinality(ids) = 2, 'both events wait for the queue';
  assert mark_events_published(ids) = 2;
  assert mark_events_published(ids) = 0, 'publishing twice changes nothing';
  assert (select count(*) from unpublished_events(10)) = 0;
  assert not event_handled(ids[2], 'notify');
  perform record_event_receipt(ids[2], 'notify');
  perform record_event_receipt(ids[2], 'notify');
  assert event_handled(ids[2], 'notify'), 'a handled event is remembered, a repeat receipt is ignored';
  assert not event_handled(ids[2], 'other'), 'receipts are per consumer';
end $$;
-- The hash recipe, for the TypeScript cross-check in tests/events.test.ts.
do $$ begin
  assert order_event_hash(repeat('0', 64), 'SZTEST', 1, 'order.created', 'pending_payment',
           '{"total": 1299, "pieces": ["a"], "payment": "cod", "from": null}'::jsonb, '2026-12-19T10:00:00.123456Z'::timestamptz)
         = 'be12b4e900783912c6783b1aa911755f53b5c3b5c05795732bc0f7ce174ade8a', 'hash vector changed: update tests/events.test.ts';
end $$;
