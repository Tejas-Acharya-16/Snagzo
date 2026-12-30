import { describe, expect, it } from "vitest";
import vectors from "../contracts/vectors/fit.json";
import { estimateBody, fitPiece, garmentOf, placeFlaws, type Prefer, type Shape } from "@/lib/fit";
import type { Product } from "@/lib/products";

// The Java Commerce Core writes these answers; the storefront's fallback must give every one of them exactly.
const pieces = Object.fromEntries((vectors.pieces as unknown as Product[]).map((p) => [p.id, p]));
type Case = { pieceId: string; flawsOnly?: boolean; heightCm?: number; weightKg?: number; shape?: Shape; prefer?: Prefer; body?: unknown; fit?: unknown; garment?: unknown; flaws?: unknown };

describe("Fit Studio fallback matches the Java Core", () => {
  const cases = vectors.cases as Case[];
  it("has vectors for every category", () => {
    expect(cases.length).toBeGreaterThan(300);
  });
  it("estimates bodies and fits every size the same way", () => {
    let n = 0;
    for (const c of cases) {
      if (c.flawsOnly) continue;
      const body = estimateBody(c.heightCm!, c.weightKg!, c.shape!);
      expect(body, `${c.pieceId} ${c.heightCm}/${c.weightKg} ${c.shape}`).toEqual(c.body);
      expect(fitPiece(pieces[c.pieceId]!, body, c.prefer!), `${c.pieceId} ${c.heightCm}/${c.weightKg} ${c.shape} ${c.prefer}`).toEqual(c.fit);
      n++;
    }
    expect(n).toBeGreaterThan(300);
  });
  it("places every flaw on the body the same way", () => {
    for (const c of cases) {
      if (!c.flawsOnly) continue;
      expect(garmentOf(pieces[c.pieceId]!), c.pieceId).toEqual(c.garment);
      expect(placeFlaws(pieces[c.pieceId]!), c.pieceId).toEqual(c.flaws);
    }
  });
});
