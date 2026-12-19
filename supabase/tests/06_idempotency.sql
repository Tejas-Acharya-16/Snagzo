-- Checkout idempotency keys: same key + same body gives the saved answer; a different body is refused.
do $$ declare r jsonb; begin
  assert idem_claim('k1', 'checkout', 'h1')->>'state' = 'new';
  assert idem_claim('k1', 'checkout', 'h1')->>'state' = 'busy', 'a repeat while the first is running waits';
  perform idem_save('k1', 200, '{"orderId":"SZ1"}');
  r := idem_claim('k1', 'checkout', 'h1');
  assert r->>'state' = 'done' and (r->>'status')::int = 200 and r->'response'->>'orderId' = 'SZ1', 'a repeat gets the saved answer';
  assert idem_claim('k1', 'checkout', 'h2')->>'state' = 'mismatch', 'the same key with a different body is refused';
  assert idem_claim('k2', 'checkout', 'h1')->>'state' = 'new';
  perform idem_drop('k2');
  assert idem_claim('k2', 'checkout', 'h1')->>'state' = 'new', 'a dropped key can be used again';
  update idempotency_keys set created_at = now() - interval '25 hours' where key = 'k1';
  assert idem_claim('k1', 'checkout', 'h9')->>'state' = 'new', 'keys older than a day are forgotten';
  assert (housekeeping()->>'old_keys')::int = 0;
end $$;
