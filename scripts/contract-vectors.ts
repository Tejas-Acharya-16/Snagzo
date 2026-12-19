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
