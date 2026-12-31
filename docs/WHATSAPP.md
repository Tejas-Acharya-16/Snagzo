# WhatsApp order updates (OFF until the owner switches them on)

Buyers who tick **"Send my order updates on WhatsApp"** at checkout (never pre-ticked) get:

| When | Template | Buttons |
|---|---|---|
| Cash on delivery order placed | `snagzo_cod_confirm` | Confirm order / Cancel order (the answer reaches the owner as a Telegram alert; nothing changes the order by itself) |
| Owner marks packed | `snagzo_order_packed` | See my order |
| Owner marks shipped (with tracking) | `snagzo_order_shipped` | Track my order |
| Owner marks delivered | `snagzo_order_delivered` | Rate my piece |
| Online order not paid after 1 hour (one reminder, within 24 h) | `snagzo_cart_reminder` (marketing) | Open my bag |

Each kind goes at most once per order (`wa_sent`, claimed before sending). A buyer who replies STOP gets no more.
No discount codes and no countdowns in these messages (CLAUDE.md "Never"); a code needs the owner's call first.
There is no "out for delivery" message yet: the back office has no such status.

Code: `src/lib/whatsapp/` (Cloud API client, templates, buyer jobs, Worker database calls), `src/app/api/whatsapp/route.ts`
(webhook), `supabase/migrations/011_whatsapp.sql`, tests in `tests/whatsapp.test.ts`.

## Turning it on (owner)
1. In Meta Business Suite, create a WhatsApp Business account and add a phone number that is **not** on the WhatsApp app
   (Meta charges per template message; check the current India rates in WhatsApp Manager before turning it on).
2. In WhatsApp Manager > Message templates, submit the five templates with the exact names, categories, bodies and
   buttons in `src/lib/whatsapp/templates.ts` (language: English). URL buttons: dynamic URL ending in `{{1}}` for the
   order page ones, static for the bag one.
3. Run `supabase/migrations/011_whatsapp.sql` in the Supabase SQL editor.
4. Add Cloudflare secrets: `WHATSAPP_TOKEN` (system-user token), `WHATSAPP_PHONE_ID` (Phone number ID),
   `WHATSAPP_APP_SECRET` (app secret), `WHATSAPP_VERIFY_TOKEN` (any long random text), then `WHATSAPP_ON` = `1`.
5. In the Meta app's WhatsApp > Configuration, set the webhook URL to `<site>/api/whatsapp`, the verify token to the
   same text, and subscribe to `messages`.
6. Set `whatsappUpdates: true` in `src/config/site.ts` so the checkout shows the box. Deploy.

Turning it off: set `WHATSAPP_ON` to `0` (messages stop at once) and `whatsappUpdates` to `false`.
