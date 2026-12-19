-- After the race: no piece was won by two different buyers, and nothing was won twice by one order.
do $$ begin
  assert (select count(*) from attempts) > 0, 'the race did not run';
  assert (select count(*) from (select piece from attempts where won group by piece having count(distinct buyer) > 1) t) = 0,
    'a piece was held by two different buyers';
  assert not exists (select 1 from piece_holds h where not exists
            (select 1 from attempts a where a.piece = h.piece_id and a.buyer = h.order_id and a.won)),
    'a hold exists for a buyer who did not win it';
  assert not exists (select 1 from attempts a where a.won and not exists (select 1 from piece_holds h where h.piece_id = a.piece)),
    'a winner has no hold';
end $$;
