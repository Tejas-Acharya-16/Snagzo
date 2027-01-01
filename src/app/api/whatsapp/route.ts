import { getStore } from "@/lib/server/store";
import { api, json } from "@/lib/server/http";
import { validSignature } from "@/lib/whatsapp/cloud";
import { handleCodReply, type WaStore } from "@/lib/whatsapp/buyer";
import { makeNotifier } from "@/lib/events/handlers";

// Meta's webhook for the WhatsApp number (docs/WHATSAPP.md). Set the callback URL to <site>/api/whatsapp,
// the verify token to WHATSAPP_VERIFY_TOKEN, and subscribe to "messages".
// It only listens for two things: a tap on Confirm order / Cancel order, and a STOP. It never changes an order:
// the owner gets the answer as an alert and acts in /admin.

export const GET = api("whatsapp-verify", async (req: Request) => {
  const u = new URL(req.url);
  const want = process.env.WHATSAPP_VERIFY_TOKEN?.trim();
  if (want && u.searchParams.get("hub.mode") === "subscribe" && u.searchParams.get("hub.verify_token") === want) {
    return new Response(u.searchParams.get("hub.challenge") ?? "", { status: 200, headers: { "content-type": "text/plain" } });
  }
  return json({ error: "Forbidden." }, 403);
});

type Incoming = { from?: string; type?: string; button?: { payload?: string }; text?: { body?: string };
                  interactive?: { button_reply?: { id?: string } } };
type Hook = { entry?: { changes?: { value?: { messages?: Incoming[] } }[] }[] };

export const POST = api("whatsapp-webhook", async (req: Request) => {
  const raw = await req.text();
  if (raw.length > 128 * 1024) return json({ error: "Too large." }, 413);
  if (!validSignature(raw, req.headers.get("x-hub-signature-256"), process.env.WHATSAPP_APP_SECRET?.trim())) {
    return json({ error: "Bad signature." }, 401);
  }
  const store = getStore();
  if (!store) return json({ error: "Store not set up." }, 503);
  let hook: Hook;
  try { hook = JSON.parse(raw) as Hook; } catch { return json({ error: "Bad JSON." }, 400); }

  const notify = makeNotifier({ TELEGRAM_BOT_TOKEN: process.env.TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID: process.env.TELEGRAM_CHAT_ID });
  const db = store as unknown as WaStore;
  const msgs = (hook.entry ?? []).flatMap((e) => (e.changes ?? []).flatMap((c) => c.value?.messages ?? [])).slice(0, 20);
  for (const m of msgs) {
    const from = String(m.from ?? "").replace(/\D/g, "");
    if (!/^91[6-9]\d{9}$/.test(from)) continue;
    const payload = m.button?.payload ?? m.interactive?.button_reply?.id;
    if (payload) {
      const r = await handleCodReply(db, from, payload);
      if (r) {
        await notify(r.action === "confirmed"
          ? `Buyer confirmed cash on delivery order ${r.orderId} on WhatsApp. Pack it.`
          : `Buyer asked to CANCEL cash on delivery order ${r.orderId} on WhatsApp. Cancel it in /admin before packing.`).catch(() => {});
      }
      continue;
    }
    if (m.type === "text" && /^\s*stop\s*$/i.test(m.text?.body ?? "")) {
      await store.waOptOut(from.slice(2));
    }
  }
  return json({ ok: true });                         // always 200 to Meta for signed calls, or it retries for days
});
