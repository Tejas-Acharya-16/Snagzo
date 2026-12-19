-- Snagzo 005: customer details encrypted at rest. Run after 004_events.sql. Safe to run twice.
--
-- With PII_KEY and PII_HASH_KEY set as Cloudflare secrets, the site stores:
--   orders.pii          name, phone, email and address, sealed with AES-256-GCM (src/lib/server/pii.ts)
--   orders.phone_hash   HMAC-SHA256 of the phone number, for "is this a first order?" lookups
-- and leaves orders.phone and orders.address empty. Referral codes keep the owner's phone the same way.
-- Rows written before the keys were set keep their plain columns and still work; the site reads both.
-- To read orders for packing, run `npm run orders` on your laptop (it needs PII_KEY in your shell).

alter table orders alter column phone drop not null;
alter table orders alter column address drop not null;
alter table orders add column if not exists pii text;
alter table orders add column if not exists phone_hash text;
create index if not exists orders_phone_hash_idx on orders (phone_hash);
alter table orders drop constraint if exists orders_contact_check;
alter table orders add constraint orders_contact_check
  check ((phone is not null and address is not null) or (pii is not null and phone_hash is not null));

alter table referral_codes alter column phone drop not null;
alter table referral_codes add column if not exists phone_hash text unique;
alter table referral_codes add column if not exists phone_sealed text;
alter table referral_codes drop constraint if exists referral_codes_contact_check;
alter table referral_codes add constraint referral_codes_contact_check
  check (phone is not null or (phone_hash is not null and phone_sealed is not null));

alter table referral_uses alter column friend_phone drop not null;
alter table referral_uses add column if not exists friend_phone_hash text;
