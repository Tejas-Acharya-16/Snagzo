// Writes contracts/vectors/*.json: fixed inputs and the outputs the TypeScript store produces for them.
// The Java ops-service tests read the same files, so both sides must agree on prices, encryption and
// order-history hashes. Run `npm run contracts` after changing any of those rules, then commit the files.
import { writeFileSync } from "node:fs";
import { seal, phoneHash, piiKeys } from "../src/lib/server/pii";
import { eventHash, GENESIS, pgJsonbText } from "../src/lib/events/chain";
import { priceFor, offShown, GRADES } from "../src/lib/pricing";

const key = Buffer.alloc(32, 7).toString("base64");
const hashKey = Buffer.alloc(32, 9).toString("base64");
const keys = piiKeys({ PII_KEY: key, PII_HASH_KEY: hashKey })!;
const address = { name: "Asha Rao", phone: "9876543210", email: "", line1: "12, 4th Cross, Jayanagar", line2: "", city: "Bengaluru", state: "Karnataka", pincode: "560041" };
const iv = Buffer.from("000102030405060708090a0b", "hex");

const write = (name: string, data: unknown) => writeFileSync(`contracts/vectors/${name}.json`, JSON.stringify(data, null, 2) + "\n");

write("pii", {
  note: "AES-256-GCM sealing of customer details. Format: <first 8 hex of sha256(key)>.<base64url(iv | tag | ciphertext)>; AAD is the context.",
  key, hashKey, ivHex: iv.toString("hex"), context: "order:SZVECTOR0001",
  plaintext: JSON.stringify(address),
  sealed: seal(address, "order:SZVECTOR0001", keys, iv),
  phone: "98765 43210", phoneHash: phoneHash("98765 43210", keys),
});

const data = { total: 1299, pieces: ["a"], payment: "cod", from: null };
write("chain", {
  note: "SHA-256 order-event hash: prev|orderId|seq|type|status|jsonb text|epoch microseconds. Same vector as supabase/tests/05_events.sql.",
  prev: GENESIS, orderId: "SZTEST", seq: 1, type: "order.created", status: "pending_payment",
  dataText: pgJsonbText(data), createdAt: "2026-12-19T10:00:00.123456+00:00", epochMicros: "1797674400123456",
  hash: eventHash(GENESIS, "SZTEST", 1, "order.created", "pending_payment", data, "2026-12-19T10:00:00.123456+00:00"),
});

const cases: { mrp: number; off: number; price: number; offShown: number }[] = [];
for (const mrp of [499, 999, 1299, 1999, 2499, 2999, 3499, 4999, 7999, 12999]) {
  for (const off of [70, 72, 75, 77, 78, 80, 83, 85, 88, 90]) {
    const price = priceFor(mrp, off);
    cases.push({ mrp, off, price, offShown: offShown(mrp, price) });
  }
}
write("pricing", {
  note: "Price rounds DOWN to end in 9 so the buyer always gets at least the stated discount.",
  grades: Object.fromEntries(Object.entries(GRADES).map(([g, v]) => [g, { min: v.min, max: v.max }])),
  cases,
});
console.log("contracts/vectors written");

// ---- Commerce Core (core-service): the shop rules it loads, and carts it must price exactly like quoteCart ----
import { createHash, createHmac } from "node:crypto";
import { offers, REFERRAL_PATTERN } from "../src/config/offers";
import { site } from "../src/config/site";
import { FIXES, FIXES_ON } from "../src/config/fixes";
import { quoteCart } from "../src/lib/cart";
import type { Product } from "../src/lib/products";
import { HOLD_MINUTES } from "../src/lib/server/orders";

writeFileSync("contracts/commerce.json", JSON.stringify({
  note: "Written by `npm run contracts` from src/config/offers.ts, site.ts and fixes.ts. The Java Commerce Core loads this file; never edit it by hand.",
  rules: {
    multiBuy: { active: offers.multiBuy.active, minItems: offers.multiBuy.minItems, extraPercent: offers.multiBuy.extraPercent },
    coupons: offers.coupons.map((c) => ({ code: c.code, kind: c.kind, value: c.value, maxDiscount: c.maxDiscount ?? null, minSubtotal: c.minSubtotal,
      firstOrderOnly: c.firstOrderOnly, label: c.label, active: c.active, startsAt: c.startsAt ?? null, endsAt: c.endsAt ?? null })),
    referral: { active: offers.referral.active, friendDiscount: offers.referral.friendDiscount, friendMinSubtotal: offers.referral.friendMinSubtotal,
      pattern: REFERRAL_PATTERN.source },
    shipping: { flat: site.shipping.flat, freeAbove: site.shipping.freeAbove },
    codFee: site.codFee,
    fixesOn: FIXES_ON,
    fixPrices: Object.fromEntries(Object.entries(FIXES).map(([k, f]) => [k, f.price])),
    fixLabels: Object.fromEntries(Object.entries(FIXES).map(([k, f]) => [k, f.label])),
    maxPerSize: site.maxPerSize,
    cod: site.cod,
    onlyKarnataka: site.shipping.onlyKarnataka,
    holdMinutes: HOLD_MINUTES,
  },
}, null, 2) + "\n");

const piece = (id: string, o: Partial<Product>): Product => ({
  id, sample: false, title: id, brand: "Test", category: "shirt", fit: "men", size: "M", measurements: {}, material: null, origin: null,
  mrp: 2499, grade: "small", off: 75, price: null, defects: [{ x: 50, y: 50, image: 1, note: "A small mark near the hem, about 1 cm.", side: "outside", fix: null }],
  images: ["1.webp"], spin: null, aspect: 1.25, labelPhoto: "label.webp", status: "available", stock: "one", addedAt: "2026-12-01T00:00:00Z",
  note: null, group: null, photosFrom: null, ...o,
} as Product);
const pieces = [
  piece("v-shirt", {}),
  piece("v-jeans", { category: "jeans", mrp: 3999, off: 80, grade: "small" }),
  piece("v-jacket", { category: "jacket", mrp: 6999, off: 85, grade: "large", defects: [{ x: 1, y: 1, image: 1, note: "An open seam under the left arm, 3 cm.", side: "outside", fix: "stitch" }, { x: 1, y: 1, image: 1, note: "A loose thread at the cuff, 2 cm.", side: "outside", fix: "thread" }] }),
  piece("v-set", { mrp: null, off: null, price: 799, stock: "many" }),
  piece("v-cheap", { mrp: 999, off: 80 }),
];
const byId = Object.fromEntries(pieces.map((p) => [p.id, p]));
const before = "2027-01-01T12:00:00+05:30";
const after = "2027-01-10T12:00:00+05:30";
type QCase = { name: string; ids: string[]; code?: string; payment?: "prepaid" | "cod"; ctx?: { firstOrder?: boolean; referralValid?: boolean }; fixes?: string[]; now: string };
const qcases: QCase[] = [
  { name: "one piece, no code", ids: ["v-shirt"], now: before },
  { name: "welcome code, first order", ids: ["v-shirt", "v-jeans"], code: "welcome100", ctx: { firstOrder: true }, now: before },
  { name: "welcome code, not first order", ids: ["v-shirt", "v-jeans"], code: "WELCOME100", ctx: { firstOrder: false }, now: before },
  { name: "welcome code under minimum", ids: ["v-cheap"], code: "WELCOME100", ctx: { firstOrder: true }, now: before },
  { name: "three pieces get multi-buy plus New Year code", ids: ["v-shirt", "v-jeans", "v-jacket"], code: "NEWYEAR27", now: before },
  { name: "New Year code after it ends", ids: ["v-shirt", "v-jeans", "v-jacket"], code: "NEWYEAR27", now: after },
  { name: "percent code capped", ids: ["v-jacket", "v-jeans", "v-shirt", "v-set"], code: "SNAG5", now: after },
  { name: "friend's referral", ids: ["v-set"], code: "r-abc234", ctx: { firstOrder: true, referralValid: true }, now: before },
  { name: "referral that does not exist", ids: ["v-set"], code: "R-ABC234", ctx: { firstOrder: true, referralValid: false }, now: before },
  { name: "garbage code", ids: ["v-shirt"], code: "FREESTUFF", now: before },
  { name: "cash on delivery with two fixes", ids: ["v-jacket", "v-shirt"], payment: "cod", fixes: ["v-jacket", "v-shirt"], now: before },
  { name: "same size twice", ids: ["v-set", "v-set"], now: before },
];
write("quote", {
  note: "Carts priced by src/lib/cart.ts quoteCart. core-service QuoteEngine must give the same quote for each.",
  pieces,
  cases: qcases.map((c) => ({ ...c, quote: quoteCart(c.ids.map((id) => byId[id]!), { code: c.code, payment: c.payment, ctx: c.ctx, fixes: c.fixes, now: new Date(c.now) }) })),
});

const edgeSecret = "test-edge-secret-0123456789abcdef0123456789";
const edgeBody = JSON.stringify({ pieceId: "v-shirt", heightCm: 175, weightKg: 70, shape: "male", prefer: "regular" });
const edgeT = 1798000000;
write("edge", {
  note: "x-snagzo-edge: t=<unix>,s=<hex HMAC-SHA256(secret, t\\nMETHOD\\n/path\\nsha256hex(body))>",
  secret: edgeSecret, t: edgeT, method: "POST", path: "/api/v1/fit", body: edgeBody,
  signature: createHmac("sha256", edgeSecret).update(`${edgeT}\nPOST\n/api/v1/fit\n${createHash("sha256").update(edgeBody).digest("hex")}`).digest("hex"),
});
