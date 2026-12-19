-- With encryption on, an order carries sealed details and a phone hash instead of the plain columns.
-- An order with neither is refused; old plain rows still work; events still never hold contact details.
insert into orders (id, status, payment, items, quote, address, phone, total, pii, phone_hash) values
  ('P1', 'pending_payment', 'cod', '[{"id":"p1"}]', '{}', null, null, 500, 'abcd1234.sealed', 'hash-of-phone');
insert into orders (id, status, payment, items, quote, address, phone, total) values
  ('P2', 'pending_payment', 'cod', '[{"id":"p2"}]', '{}', '{"name":"Old row"}', '9000000020', 500);
do $$ begin
  begin
    insert into orders (id, status, payment, items, quote, total) values ('P3', 'pending_payment', 'cod', '[]', '{}', 1);
    raise exception 'an order with no contact details was accepted';
  exception when check_violation then null;
  end;
  assert mark_cod_placed('P1') = 'ok', 'a sealed order is placed like any other';
  assert (select count(*) from orders where phone_hash = 'hash-of-phone' or phone = '9000000020') = 2, 'lookups find sealed and plain rows';
  assert not exists (select 1 from order_events where data::text ~ 'sealed|hash-of-phone'), 'events never copy contact details';
end $$;
insert into referral_codes (code, phone, phone_hash, phone_sealed) values ('R-SEAL', null, 'h1', 'abcd1234.x');
do $$ begin
  begin
    insert into referral_codes (code) values ('R-NONE');
    raise exception 'a referral code with no owner was accepted';
  exception when check_violation then null;
  end;
end $$;
