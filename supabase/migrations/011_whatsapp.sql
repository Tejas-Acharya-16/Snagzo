-- 011: WhatsApp order updates (OFF until the owner switches them on, see docs/WHATSAPP.md). Run after 010. Safe to run twice.
--
-- orders.wa_updates: the buyer ticked "Send my order updates on WhatsApp" at checkout (never pre-ticked).
-- wa_sent: one row per message kind per order, claimed BEFORE sending, so a retried queue message or a second
-- cron run can never send the same message twice. No phone number or message text is stored here.

alter table orders add column if not exists wa_updates boolean not null default false;

create table if not exists wa_sent (
  order_id   text not null references orders(id) on delete cascade,
  kind       text not null check (kind in ('cod_confirm', 'packed', 'shipped', 'delivered', 'cart_reminder',
                                           'reply_cod_confirmed', 'reply_cod_cancel')),
  created_at timestamptz not null default now(),
  primary key (order_id, kind)
);

alter table wa_sent enable row level security;  -- no policies: only the server key reaches it
revoke all on wa_sent from anon, authenticated;

-- true the first time a kind is claimed for an order, false every time after
create or replace function wa_claim(p_order text, p_kind text)
returns boolean language plpgsql security definer set search_path = public as $$
declare n int;
begin
  insert into wa_sent (order_id, kind) values (p_order, p_kind) on conflict do nothing;
  get diagnostics n = row_count;
  return n = 1;
end $$;

-- online-payment orders that were started but not paid, 1 to 24 hours ago, whose buyer asked for WhatsApp updates
-- and who have not had a reminder yet. Ids only: the Worker opens each order itself (contact details are sealed).
create or replace function wa_cart_candidates(p_limit int)
returns setof text language sql security definer set search_path = public as $$
  select o.id from orders o
   where o.wa_updates and o.payment = 'prepaid' and o.status in ('pending_payment', 'failed')
     and o.created_at between now() - interval '24 hours' and now() - interval '60 minutes'
     and not exists (select 1 from wa_sent s where s.order_id = o.id and s.kind = 'cart_reminder')
   order by o.created_at
   limit least(greatest(p_limit, 1), 50);
$$;

revoke all on function wa_claim(text, text) from public, anon, authenticated;
revoke all on function wa_cart_candidates(int) from public, anon, authenticated;

comment on table wa_sent is 'Which WhatsApp message kinds went to which order (dedupe). No phone numbers or text.';
