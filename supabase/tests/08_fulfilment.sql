-- Fulfilment statuses are accepted, recorded as chained events, and nonsense statuses are still refused.
insert into orders (id, status, payment, items, quote, address, phone, total) values
  ('F1', 'pending_payment', 'cod', '[{"id":"f1"}]', '{}', '{"name":"A"}', '9000000031', 900);
do $$ begin
  assert mark_cod_placed('F1') = 'ok';
  update orders set status = 'packed' where id = 'F1' and status = 'cod_placed';
  update orders set status = 'shipped' where id = 'F1' and status = 'packed';
  update orders set status = 'delivered' where id = 'F1' and status = 'shipped';
  assert (select string_agg(type, ',' order by seq) from order_events where order_id = 'F1')
         = 'order.created,order.cod_placed,order.packed,order.shipped,order.delivered', 'every fulfilment step is an event';
  assert verify_order_chain('F1');
  -- compare-and-set: a second "ship" against an order that is no longer packed changes nothing
  update orders set status = 'shipped' where id = 'F1' and status = 'packed';
  assert (select count(*) from order_events where order_id = 'F1') = 5;
  begin
    update orders set status = 'lost_in_space' where id = 'F1';
    raise exception 'an unknown status was accepted';
  exception when check_violation then null;
  end;
end $$;

-- A repeated payment report for an order that already moved on answers 'already' and changes nothing.
insert into orders (id, status, payment, items, quote, address, phone, total) values
  ('F2', 'pending_payment', 'prepaid', '[{"id":"f2"}]', '{}', '{"name":"B"}', '9000000032', 700);
do $$ begin
  assert mark_paid('F2', 'pay_f2') = 'ok';
  update orders set status = 'packed' where id = 'F2' and status = 'paid';
  assert mark_paid('F2', 'pay_f2') = 'already', 'a retried webhook for a packed order is not a refund case';
  assert (select status from orders where id = 'F2') = 'packed';
  update orders set status = 'shipped' where id = 'F2';
  assert mark_paid('F2', 'pay_f2') = 'already';
  -- the COD path does the same for its own orders, and a prepaid order is never "placed for cash" afterwards
  assert mark_cod_placed('F1') = 'already';
  assert mark_cod_placed('F2') = 'conflict';
  assert (select count(*) from order_events where order_id = 'F2') = 4, 'no extra events from the repeats';
end $$;
