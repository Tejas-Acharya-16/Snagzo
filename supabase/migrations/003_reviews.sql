-- Buyers' reviews from the order page. Run after 001 and 002.
-- A review is saved as 'pending'. The owner sets status to 'approved' (or 'rejected') in the Supabase table editor,
-- then runs `npm run reviews:pull` to copy approved ones into src/data/reviews.json for the next deploy.

create table if not exists reviews (
  id uuid primary key default gen_random_uuid(),
  order_id text not null references orders(id),
  piece_id text not null,
  piece text not null,
  name text not null check (char_length(name) between 1 and 40),
  rating smallint not null check (rating between 1 and 5),
  text text not null check (char_length(text) between 10 and 400),
  consented boolean not null default true check (consented),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  unique (order_id, piece_id)
);

create index if not exists reviews_status_idx on reviews (status, created_at);

-- Only the server (service role) reads or writes reviews.
alter table reviews enable row level security;
