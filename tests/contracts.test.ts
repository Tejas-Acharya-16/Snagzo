import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { open, phoneHash, piiKeys, seal } from "@/lib/server/pii";
import { eventHash } from "@/lib/events/chain";
import { offShown, priceFor, GRADES } from "@/lib/pricing";

// The Java ops-service checks the same files (ops-service/src/test/java/.../contracts). If a rule changes here,
// run `npm run contracts`, commit the files, and the Java tests tell you whether Java still agrees.
const read = (n: string) => JSON.parse(readFileSync(`contracts/vectors/${n}.json`, "utf8"));

describe("cross-language contracts", () => {
  it("seals and opens customer details exactly as the vector says", () => {
    const v = read("pii");
    const keys = piiKeys({ PII_KEY: v.key, PII_HASH_KEY: v.hashKey })!;
    expect(seal(JSON.parse(v.plaintext), v.context, keys, Buffer.from(v.ivHex, "hex"))).toBe(v.sealed);
    expect(JSON.stringify(open(v.sealed, v.context, keys))).toBe(v.plaintext);
    expect(phoneHash(v.phone, keys)).toBe(v.phoneHash);
  });
  it("hashes order events exactly as the vector says", () => {
    const v = read("chain");
    expect(eventHash(v.prev, v.orderId, v.seq, v.type, v.status, JSON.parse(v.dataText), v.createdAt)).toBe(v.hash);
  });
  it("prices every case exactly as the vector says", () => {
    const v = read("pricing");
    for (const c of v.cases) {
      expect(priceFor(c.mrp, c.off), `${c.mrp} at ${c.off}%`).toBe(c.price);
      expect(offShown(c.mrp, c.price)).toBe(c.offShown);
    }
    expect(v.grades).toEqual(Object.fromEntries(Object.entries(GRADES).map(([g, x]) => [g, { min: x.min, max: x.max }])));
  });
});
