import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import edge from "../contracts/vectors/edge.json";
import { differences, edgeSignature } from "@/lib/server/core";
import { quoteCart } from "@/lib/cart";
import vectors from "../contracts/vectors/quote.json";
import type { Product } from "@/lib/products";

describe("Commerce Core client", () => {
  it("signs requests exactly like the Java Core checks them", async () => {
    expect(await edgeSignature(edge.secret, edge.t, edge.method, edge.path, edge.body)).toBe(edge.signature);
  });
  it("finds the fields where two quotes differ", () => {
    const pieces = vectors.pieces as unknown as Product[];
    const a = quoteCart([pieces[0]!]);
    expect(differences(a, { ...a })).toEqual([]);
    expect(differences(a, { ...a, total: a.total + 1, nudges: ["x"] })).toEqual(["total", "nudges"]);
  });
});

describe("quote vectors", () => {
  it("still match the TypeScript store (run npm run contracts after changing offers)", () => {
    const pieces = Object.fromEntries((vectors.pieces as unknown as Product[]).map((p) => [p.id, p]));
    for (const c of vectors.cases as { ids: string[]; code?: string; payment?: "prepaid" | "cod"; ctx?: object; fixes?: string[]; now: string; quote: unknown; name: string }[]) {
      expect(quoteCart(c.ids.map((id) => pieces[id]!), { code: c.code, payment: c.payment, ctx: c.ctx, fixes: c.fixes, now: new Date(c.now) }), c.name).toEqual(c.quote);
    }
  });
});

describe("order ids for the Core", () => {
  it("are stable per idempotency key and shaped like the Worker's own", async () => {
    const { orderIdFor } = await import("@/lib/server/core");
    const a = await orderIdFor("bag-v1-0123456789abcdef");
    expect(a).toMatch(/^SZ[A-Z0-9x]{8,20}$/);
    expect(await orderIdFor("bag-v1-0123456789abcdef")).toBe(a);
    expect(await orderIdFor("bag-v2-0123456789abcdef")).not.toBe(a);
  });
});
