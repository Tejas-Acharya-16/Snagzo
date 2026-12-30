/**
 * Fit Studio, the storefront copy. The Java Commerce Core (core-service, FitEngine and FlawPlacer) is the source;
 * this copy answers when the Core is asleep or slow, and tests/fit.test.ts checks it against
 * contracts/vectors/fit.json, which the Java tests write. Change both together, never one.
 *
 * Height and weight are used for one answer and never stored or sent anywhere else.
 */
import type { Defect, Product } from "./products";

export type Shape = "male" | "female";
export type Prefer = "snug" | "regular" | "relaxed" | "oversized";
export const PREFERENCES: Prefer[] = ["snug", "regular", "relaxed", "oversized"];
export const LIMITS = { minHeight: 140, maxHeight: 210, minWeight: 35, maxWeight: 160 } as const;

export type Body = { shape: Shape; heightCm: number; weightKg: number; chest: number; waist: number; hip: number;
  shoulder: number; topLength: number; sleeve: number; inseam: number; thigh: number };
export type Tone = "good" | "ok" | "bad";
export type FitLine = { dim: string; diffCm: number; band: string; text: string; tone: Tone };
export type SizeFit = { id: string; size: string; available: boolean; score: number; fits: boolean; summary: string; lines: FitLine[] };
export type Visibility = "hidden" | "partly" | "seen";
export type FlawOnYou = { index: number; part: string; zone: string; theta: number; h: number; cmFromHem: number | null;
  visibility: Visibility; text: string; note: string };
export type FitResult = { pieceId: string; category: string; body: Body; prefer: Prefer; recommended: string | null; thisPiece: SizeFit;
  sizes: SizeFit[]; garment: Record<string, number>; flaws: FlawOnYou[]; allHidden: boolean; catalogVersion: string; source?: "core" | "edge" };

type FitPiece = Pick<Product, "id" | "category" | "size" | "measurements" | "status"> & { defects: Pick<Defect, "note" | "side" | "at">[] & { zone?: string }[] };

const round1 = (v: number) => Math.round(v * 10) / 10;
const clampN = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function estimateBody(heightCm: number, weightKg: number, shape: Shape): Body {
  const h = clampN(heightCm, LIMITS.minHeight, LIMITS.maxHeight);
  const w = clampN(weightKg, LIMITS.minWeight, LIMITS.maxWeight);
  const female = shape === "female";
  const dh = h - (female ? 162 : 175);
  const dw = w - (female ? 58 : 70);
  let chest, waist, hip, shoulder, topLength, sleeve, thigh: number;
  if (female) {
    chest = 88 + 0.70 * dw - 0.20 * dh;
    waist = 72 + 0.85 * dw - 0.25 * dh;
    hip = 96 + 0.75 * dw - 0.15 * dh;
    shoulder = 39 + 0.24 * dh + 0.06 * dw;
    topLength = 0.40 * h;
    sleeve = 0.345 * h;
    thigh = 54 + 0.45 * dw - 0.10 * dh;
  } else {
    chest = 96 + 0.62 * dw - 0.20 * dh;
    waist = 82 + 0.85 * dw - 0.25 * dh;
    hip = 96 + 0.60 * dw - 0.10 * dh;
    shoulder = 45.5 + 0.26 * dh + 0.06 * dw;
    topLength = 0.415 * h;
    sleeve = 0.355 * h;
    thigh = 56 + 0.40 * dw - 0.10 * dh;
  }
  return { shape: female ? "female" : "male", heightCm: round1(h), weightKg: round1(w),
    chest: round1(Math.max(chest, 70)), waist: round1(Math.max(waist, 56)), hip: round1(Math.max(hip, 76)),
    shoulder: round1(Math.max(shoulder, 32)), topLength: round1(topLength), sleeve: round1(sleeve), inseam: round1(0.45 * h),
    thigh: round1(Math.max(thigh, 42)) };
}

const BOTTOMS = new Set(["jeans", "trousers", "joggers", "skirt"]);
export function kindOf(category: string): "top" | "bottom" | "dress" {
  if (BOTTOMS.has(category)) return "bottom";
  if (category === "dress") return "dress";
  return "top";
}

const cm = (v: number) => `${Math.round(v)} cm`;
const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

export function fitPiece(p: FitPiece, b: Body, prefer: Prefer): SizeFit {
  const pref = Math.max(0, PREFERENCES.indexOf(prefer));
  const lines: FitLine[] = [];
  let score = 0;
  const kind = kindOf(p.category);
  const m = (k: string): number | undefined => p.measurements[k];
  const chestFlat = m("chest") !== undefined ? m("chest") : m("bust");

  if (kind !== "bottom" && chestFlat !== undefined) {
    const extra = p.category === "jacket" || p.category === "hoodie" ? 4 : 0;
    const ease = round1(chestFlat * 2 - b.chest);
    const e = ease - extra;
    const idx = e < 2 ? -1 : e < 8 ? 0 : e < 16 ? 1 : e < 26 ? 2 : 3;
    const dimName = b.shape === "female" ? "bust" : "chest";
    if (idx < 0) {
      lines.push({ dim: "chest", diffCm: ease, band: "tight", text: `Tight across the ${dimName}.`, tone: "bad" });
      score += 10;
    } else {
      const band = PREFERENCES[idx]!;
      const off = Math.abs(idx - pref);
      const lead = band === "snug" ? "Close to the body," : band === "regular" ? "A regular fit," : band === "relaxed" ? "A relaxed fit," : "An oversized fit,";
      lines.push({ dim: "chest", diffCm: ease, band, text: `${lead} ${cm(ease)} of room at the ${dimName}.`, tone: off === 0 ? "good" : "ok" });
      score += off * 3;
    }
  }

  if (kind === "top" && m("shoulder") !== undefined) {
    const d = round1(m("shoulder")! - b.shoulder);
    if (d < -2.5) { lines.push({ dim: "shoulder", diffCm: d, band: "tight", text: "Tight at the shoulders.", tone: "bad" }); score += 8; }
    else if (d <= 3) lines.push({ dim: "shoulder", diffCm: d, band: "good", text: "The shoulder seams sit on your shoulders.", tone: "good" });
    else if (d <= 8) { lines.push({ dim: "shoulder", diffCm: d, band: "dropped", text: "The shoulder seams drop a little past your shoulders.", tone: "ok" }); score += pref >= 2 ? 0 : 1; }
    else { lines.push({ dim: "shoulder", diffCm: d, band: "dropped", text: "A dropped shoulder, for a loose look.", tone: "ok" }); score += pref === 3 ? 0 : 2; }
  }

  if (kind === "top" && m("length") !== undefined) {
    const ideal = p.category === "jacket" ? b.topLength - 2 : b.topLength;
    const d = round1(m("length")! - ideal);
    if (d < -8) { lines.push({ dim: "length", diffCm: d, band: "short", text: "Short on you, it ends above the waist.", tone: "ok" }); score += 3; }
    else if (d < -3) { lines.push({ dim: "length", diffCm: d, band: "short", text: "A little short, it ends just above the hips.", tone: "ok" }); score += 1; }
    else if (d <= 5) lines.push({ dim: "length", diffCm: d, band: "good", text: "Ends at your hips.", tone: "good" });
    else if (d <= 10) { lines.push({ dim: "length", diffCm: d, band: "long", text: "A little long, it covers the top of the hips.", tone: "ok" }); score += pref === 3 ? 0 : 1; }
    else { lines.push({ dim: "length", diffCm: d, band: "long", text: "Long on you, past the hips.", tone: "ok" }); score += 2; }
  }

  if (kind === "top" && m("sleeve") !== undefined) {
    const d = round1(m("sleeve")! - b.sleeve);
    if (d < -5) { lines.push({ dim: "sleeve", diffCm: d, band: "short", text: "Sleeves end well above your wrists.", tone: "ok" }); score += 2; }
    else if (d < -2) { lines.push({ dim: "sleeve", diffCm: d, band: "short", text: "Sleeves end a little above your wrists.", tone: "ok" }); score += 1; }
    else if (d <= 3) lines.push({ dim: "sleeve", diffCm: d, band: "good", text: "Sleeves end at your wrists.", tone: "good" });
    else { lines.push({ dim: "sleeve", diffCm: d, band: "long", text: "Sleeves a little long, roll them once.", tone: "ok" }); score += 1; }
  }

  if (kind !== "top" && m("waist") !== undefined) {
    const elastic = p.category === "joggers";
    const ease = round1(m("waist")! * 2 - b.waist);
    const tight = elastic ? -8 : -2;
    if (ease < tight) { lines.push({ dim: "waist", diffCm: ease, band: "tight", text: "Too tight at the waist.", tone: "bad" }); score += 10; }
    else if (ease <= 4 || (elastic && ease <= 10)) lines.push({ dim: "waist", diffCm: ease, band: "good", text: "Fits your waist.", tone: "good" });
    else if (ease <= 9) { lines.push({ dim: "waist", diffCm: ease, band: "loose", text: "A little loose at the waist, wear a belt.", tone: "ok" }); score += 2; }
    else { lines.push({ dim: "waist", diffCm: ease, band: "loose", text: "Loose at the waist.", tone: "ok" }); score += 5; }
  }

  if (kind === "bottom" && m("inseam") !== undefined) {
    const d = round1(m("inseam")! - b.inseam);
    if (d < -6) { lines.push({ dim: "inseam", diffCm: d, band: "short", text: "Ends above the ankle.", tone: "ok" }); score += 2; }
    else if (d < -2) lines.push({ dim: "inseam", diffCm: d, band: "ankle", text: "Ankle length.", tone: "good" });
    else if (d <= 4) lines.push({ dim: "inseam", diffCm: d, band: "good", text: "Full length.", tone: "good" });
    else { lines.push({ dim: "inseam", diffCm: d, band: "long", text: "Long, it will stack at the ankle or need a hem.", tone: "ok" }); score += 1; }
  }

  if (kind === "bottom" && m("thigh") !== undefined) {
    const ease = round1(m("thigh")! * 2 - b.thigh);
    if (ease < 0) { lines.push({ dim: "thigh", diffCm: ease, band: "tight", text: "Tight on the thighs.", tone: "bad" }); score += 8; }
    else if (ease <= 6) lines.push({ dim: "thigh", diffCm: ease, band: "slim", text: "Slim through the thigh.", tone: "good" });
    else lines.push({ dim: "thigh", diffCm: ease, band: "room", text: "Room through the thigh.", tone: "good" });
  }

  const fits = lines.length > 0 && !lines.some((l) => l.tone === "bad");
  return { id: p.id, size: p.size, available: p.status === "available", score, fits, summary: summary(lines, fits), lines };
}

function summary(lines: FitLine[], fits: boolean): string {
  if (lines.length === 0) return "Not enough measurements to tell.";
  if (!fits) return lines.find((l) => l.tone === "bad")?.text ?? "Does not fit.";
  const parts: string[] = [];
  for (const l of lines) {
    if (l.dim === "chest") parts.push(`${cap(l.band)} fit`);
    else if (l.dim === "length") parts.push(l.band === "good" ? "ends at your hips" : l.band === "short" ? "a little short" : "a little long");
    else if (l.dim === "waist") parts.push(l.band === "good" ? "fits your waist" : "loose at the waist");
    else if (l.dim === "inseam") parts.push(l.band === "good" ? "full length" : l.band === "ankle" ? "ankle length" : l.band === "short" ? "short" : "long");
  }
  if (parts.length === 0) return "Fits you.";
  return `${cap(parts.slice(0, 2).join(", "))}.`;
}

export function garmentOf(p: Pick<Product, "measurements">): Record<string, number> {
  const m = p.measurements;
  const g: Record<string, number> = {};
  const chest = m.chest !== undefined ? m.chest : m.bust;
  if (chest !== undefined) g.chest = round1(chest * 2);
  if (m.waist !== undefined) g.waist = round1(m.waist * 2);
  if (m.thigh !== undefined) g.thigh = round1(m.thigh * 2);
  for (const k of ["shoulder", "length", "sleeve", "inseam", "rise"]) if (m[k] !== undefined) g[k] = m[k];
  return g;
}

// ---- flaws on the body (same rules as FlawPlacer.java) ----

const esc = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const has = (text: string, ...words: string[]) => words.some((w) => new RegExp(`\\b${esc(w)}`).test(text));
const UNDER_ARM = /\bunder (?:the |an |your )?(?:left |right )?arm/;
const clamp2 = (v: number, lo: number, hi: number) => Math.round(Math.max(lo, Math.min(hi, v)) * 100) / 100;

type Spot = { part: string; zone: string; theta: number; h: number; visibility: Visibility };

function spot(f: { note: string; at?: { x: number; y: number }; zone?: string }, kind: string): Spot {
  const n = (f.zone && f.zone.trim() ? f.zone : f.note).toLowerCase();
  const ax = f.at ? f.at.x : 50;
  const ay = f.at ? f.at.y : 45;
  const wearersLeft = ax >= 50;
  const frontTheta = clamp2((ax - 50) * 1.6, -70, 70);
  const side = has(n, "left") ? "left" : has(n, "right") ? "right" : wearersLeft ? "left" : "right";
  const sideSign = side === "left" ? 1 : -1;
  const S = (part: string, zone: string, theta: number, h: number, visibility: Visibility): Spot => ({ part, zone, theta, h, visibility });

  if (kind === "bottom") {
    const legH = clamp2((95 - ay) / 50, 0.02, 0.98);
    const leg = `leg-${side}`;
    if (has(n, "waistband", "waist", "belt loop", "button", "zip", "fly")) return S("waistband", "waistband", frontTheta, 1, "partly");
    if (has(n, "back pocket", "seat", "back")) return S("torso", "back", 180, 0.9, "partly");
    if (has(n, "pocket")) return S("torso", "pocket", 25 * sideSign, 0.92, "seen");
    if (has(n, "knee")) return S(leg, "knee", 0, 0.45, "seen");
    if (has(n, "thigh")) return S(leg, "thigh", 0, 0.75, "seen");
    if (has(n, "inseam", "inner leg", "inside leg")) return S(leg, "inseam", 90 * -sideSign, legH, "partly");
    if (has(n, "hem", "ankle", "cuff")) return S(leg, "hem", 0, 0.03, "partly");
    return S(leg, "front", 0, legH, "seen");
  }

  const torsoH = clamp2((65 - ay) / 45, 0.04, 0.96);
  if (has(n, "collar", "neckline", "neck")) return S("collar", "collar", 0, 0.98, "seen");
  if (has(n, "cuff", "wrist")) return S(`sleeve-${side}`, "cuff", 0, 0.05, "partly");
  if (has(n, "underarm", "armpit") || UNDER_ARM.test(n)) return S("torso", "underarm", 85 * sideSign, 0.86, "partly");
  if (has(n, "elbow")) return S(`sleeve-${side}`, "elbow", 180, 0.45, "partly");
  if (has(n, "sleeve")) return S(`sleeve-${side}`, "sleeve", 0, 0.5, "seen");
  if (has(n, "shoulder")) return S("torso", "shoulder", 50 * sideSign, 0.97, "seen");
  if (has(n, "back")) return S("torso", "back", 180, torsoH, "partly");
  if (has(n, "hem")) return S("torso", "hem", frontTheta, 0.04, "partly");
  if (has(n, "pocket")) return S("torso", "pocket", 25 * sideSign, 0.72, "seen");
  if (has(n, "side seam")) return S("torso", "seam", 90 * sideSign, torsoH, "partly");
  if (has(n, "seam")) return S("torso", "seam", frontTheta, torsoH, "partly");
  if (has(n, "button", "placket")) return S("torso", "placket", 0, torsoH, "seen");
  return S("torso", torsoH > 0.55 ? "chest" : "front", frontTheta, torsoH, "seen");
}

const sideWord = (part: string, theta?: number) =>
  part.endsWith("left") ? "left" : part.endsWith("right") ? "right" : theta === undefined ? "" : theta >= 0 ? "left" : "right";

function sentence(inside: boolean, s: Spot, visibility: Visibility): string {
  const where: Record<string, string> = {
    collar: "at the collar", cuff: `at the ${sideWord(s.part)} cuff`, underarm: `under the ${sideWord(s.part, s.theta)} arm`,
    elbow: `at the ${sideWord(s.part)} elbow`, sleeve: `on the ${sideWord(s.part)} sleeve`, shoulder: `on the ${sideWord(s.part, s.theta)} shoulder`,
    back: "on the back", hem: "near the hem", pocket: "by the pocket", seam: "on a seam", placket: "by the buttons",
    waistband: "at the waistband", knee: `at the ${sideWord(s.part)} knee`, thigh: `on the ${sideWord(s.part)} thigh`,
    inseam: "on the inner leg", chest: "on the chest",
  };
  const at = where[s.zone] ?? "on the front";
  const what = inside ? `On the inside, ${at}` : `Sits ${at}`;
  let tail: string;
  if (visibility === "hidden") tail = ". Nobody sees it when you wear it.";
  else if (visibility === "partly") {
    tail = s.zone === "underarm" ? ". Hidden when your arms are down."
      : s.zone === "hem" ? (s.part.startsWith("leg") ? ". Hidden if you roll them up." : ". Hidden when you tuck it in.")
      : s.zone === "back" ? ". Only seen from behind."
      : s.zone === "cuff" ? ". Hidden if you roll the sleeves."
      : ". Hard to notice when worn.";
  } else tail = ". Can be seen when worn.";
  return what + tail;
}

export function placeFlaws(p: Pick<Product, "category" | "measurements"> & { defects: { note: string; side?: string; at?: { x: number; y: number }; zone?: string }[] }): FlawOnYou[] {
  const kind = kindOf(p.category);
  const length = kind === "bottom" ? p.measurements.inseam : p.measurements.length;
  return p.defects.map((f, index) => {
    const s = spot(f, kind);
    const inside = f.side === "inside";
    const visibility: Visibility = inside ? "hidden" : s.visibility;
    const fromHem = (s.part === "torso" || s.part.startsWith("leg")) && length !== undefined ? Math.round(s.h * length) : null;
    return { index, part: s.part, zone: s.zone, theta: s.theta, h: s.h, cmFromHem: fromHem, visibility, text: sentence(inside, s, visibility), note: f.note };
  });
}

export const allHidden = (flaws: FlawOnYou[]) => flaws.length > 0 && flaws.every((f) => f.visibility === "hidden");

/** The whole Fit Studio answer for a piece and its sizes, as the Core gives it. */
export function fitFor(piece: Product, sizes: Product[], heightCm: number, weightKg: number, shape: Shape, prefer: Prefer, catalogVersion: string): FitResult {
  const body = estimateBody(Math.round(heightCm), Math.round(weightKg), shape);
  const fits = sizes.map((p) => fitPiece(p, body, prefer));
  const mine = fits.find((s) => s.id === piece.id) ?? fitPiece(piece, body, prefer);
  let best: SizeFit | null = null;
  for (const s of fits) {
    const sp = sizes.find((x) => x.id === s.id)!;
    if (!s.fits || !s.available || (sp.sample && !piece.sample)) continue;
    if (!best || s.score < best.score) best = s;
  }
  const flaws = placeFlaws(piece);
  return { pieceId: piece.id, category: piece.category, body, prefer, recommended: best?.id ?? null, thisPiece: mine, sizes: fits,
    garment: garmentOf(piece), flaws, allHidden: allHidden(flaws), catalogVersion };
}
