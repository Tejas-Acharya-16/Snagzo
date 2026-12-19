// The owner's packing list. Customer details are encrypted in the database, so the Supabase table editor
// shows sealed text; this prints them readable, on your own laptop only.
//
//   export SUPABASE_URL=...  SUPABASE_SERVICE_ROLE_KEY=...  PII_KEY=...  PII_HASH_KEY=...
//   npm run orders                 paid and cash-on-delivery orders from the last 14 days
//   npm run orders -- --days 3     a shorter window
//   npm run orders -- --referrals  referral rewards still to send
//   npm run orders -- --verify     check every recent order's history has not been edited
//
// Set the variables in the terminal for this session only. Never save them in a file inside this folder.
import { open, piiKeys } from "../src/lib/server/pii";
import { verifyChain, type ChainEvent } from "../src/lib/events/chain";

type Row = Record<string, unknown>;

const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in this terminal first (see the top of scripts/orders.ts).");
  process.exit(1);
}
const keys = piiKeys();
const args = process.argv.slice(2);
const days = Number(args[args.indexOf("--days") + 1]) || 14;

async function get<T = Row[]>(path: string): Promise<T> {
  const res = await fetch(`${url}/rest/v1/${path}`, { headers: { apikey: key!, Authorization: `Bearer ${key}` } });
  if (!res.ok) throw new Error(`Supabase replied ${res.status} for ${path.split("?")[0]}`);
  return (await res.json()) as T;
}

function contact(o: Row): { name: string; phone: string; lines: string } {
  let a = o.address as Row | null;
  if (typeof o.pii === "string") {
    if (!keys) return { name: "(encrypted: set PII_KEY and PII_HASH_KEY)", phone: "", lines: "" };
    a = open<Row>(o.pii, `order:${String(o.id)}`, keys);
  }
  if (!a) return { name: "(no details)", phone: "", lines: "" };
  const lines = [a.line1, a.line2, a.city, a.state, a.pincode].filter(Boolean).join(", ");
  return { name: String(a.name ?? ""), phone: String(a.phone ?? ""), lines };
}

async function packingList() {
  const since = new Date(Date.now() - days * 86_400_000).toISOString();
  const rows = await get(`orders?status=in.(paid,cod_placed,needs_refund)&created_at=gte.${encodeURIComponent(since)}&order=created_at.asc&select=*`);
  if (!rows.length) return console.log(`No paid or cash-on-delivery orders in the last ${days} days.`);
  for (const o of rows) {
    const c = contact(o);
    const items = (o.items as { brand: string; title: string; size: string; fix?: { jobs: string[] } | null }[]) ?? [];
    const flag = o.status === "needs_refund" ? "  REFUND, DO NOT SHIP" : o.payment === "cod" ? "  COLLECT CASH" : "";
    console.log(`\n${o.id}  ${String(o.created_at).slice(0, 16).replace("T", " ")}  Rs ${o.total}  ${o.status}${flag}`);
    console.log(`  ${c.name}  ${c.phone}`);
    console.log(`  ${c.lines}`);
    for (const it of items) console.log(`  - ${it.brand} ${it.title}, size ${it.size}${it.fix ? `  FIX FIRST: ${it.fix.jobs.join(", ")}` : ""}`);
  }
  console.log(`\n${rows.length} order${rows.length === 1 ? "" : "s"}.`);
}

async function referrals() {
  const rows = await get(`referral_uses?reward_sent=eq.false&select=order_id,code,created_at,referral_codes(phone,phone_sealed),orders(status)&order=created_at.asc`);
  if (!rows.length) return console.log("No referral rewards waiting.");
  for (const r of rows) {
    const rc = r.referral_codes as { phone: string | null; phone_sealed: string | null } | null;
    const phone = rc?.phone_sealed ? (keys ? open<string>(rc.phone_sealed, `referral:${String(r.code)}`, keys) : "(encrypted)") : rc?.phone ?? "";
    const status = (r.orders as { status?: string } | null)?.status ?? "?";
    console.log(`${r.code}  referrer ${phone}  friend's order ${r.order_id} (${status})  -> send the coupon after delivery, then tick reward_sent`);
  }
}

async function verify() {
  const since = new Date(Date.now() - days * 86_400_000).toISOString();
  const evs = await get<(ChainEvent & { id: number })[]>(`order_events?created_at=gte.${encodeURIComponent(since)}&order=order_id.asc,seq.asc&select=*`);
  const byOrder = new Map<string, ChainEvent[]>();
  for (const e of evs) byOrder.set(e.order_id, [...(byOrder.get(e.order_id) ?? []), e]);
  let bad = 0;
  for (const [id, list] of byOrder) {
    const r = verifyChain(list);
    if (!r.ok) { bad++; console.log(`EDITED  ${id}: event ${r.seq} (${r.reason})`); }
  }
  console.log(bad ? `${bad} order histories do not verify.` : `All ${byOrder.size} order histories verify.`);
  if (bad) process.exitCode = 2;
}

(args.includes("--referrals") ? referrals() : args.includes("--verify") ? verify() : packingList()).catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
