import { createHash } from "node:crypto";
import { z } from "zod";
import { CATEGORIES, ProductSchema, type Product } from "@/lib/products";
import { listingProblems, priceChangeProblem } from "@/lib/listingRules";
import type { NewFile } from "./catalogue";

/**
 * Turns what the owner types on the admin page into products.json listings, and back.
 *
 * A "model" is one piece of clothing as the owner thinks of it: brand, title, photos, grade, flaws and price, sold in
 * one or more sizes. On the site each size is its own listing (its own id, its own sold-out switch) and the sizes are
 * tied together by `group`; the photos live in the first size's folder and the others point at it with `photosFrom`.
 */

export const MEASURE_KEYS = ["chest", "length", "shoulder", "sleeve", "waist", "hip", "inseam"] as const;
export const SIZE_PRESETS = ["XS", "S", "M", "L", "XL", "XXL", "XXXL"] as const;
const MAX_PHOTO_BYTES = 700 * 1024;

const SizeInput = z.object({
  size: z.string().trim().min(1).max(12).regex(/^[A-Za-z0-9 ./-]+$/, "Use letters and numbers for the size"),
  status: z.enum(["available", "sold"]),
  /** private count; null when the owner does not want to track it */
  units: z.number().int().min(0).max(100_000).nullable(),
  measurements: z.partialRecord(z.enum(MEASURE_KEYS), z.number().positive().max(300)).default({}),
});

const Pin = z.object({ x: z.number().min(0).max(100), y: z.number().min(0).max(100) });

const FlawInput = z.object({
  image: z.number().int().min(0).max(7),
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
  at: Pin.nullable(),
  note: z.string().trim().min(8).max(160),
  side: z.enum(["inside", "outside"]),
  fix: z.enum(["thread", "snag", "stitch", "button", "darn", "clean"]).nullable(),
});

/** One photo in the order the owner wants them: a file already on the site, or a new upload (WebP, base64). */
const PhotoInput = z.union([
  z.object({ keep: z.string().regex(/^[a-zA-Z0-9._-]{1,60}\.(webp|jpg|jpeg|png|svg)$/) }),
  z.object({ upload: z.string().min(100).max(Math.ceil((MAX_PHOTO_BYTES * 4) / 3) + 8) }),
]);

export const ModelInput = z.object({
  /** the model being edited (its group, or the id of a single listing); absent for a new model */
  editing: z.string().regex(/^[a-z0-9-]{3,32}$/).nullable(),
  brand: z.string().trim().min(1).max(40),
  title: z.string().trim().min(3).max(80),
  category: z.enum(CATEGORIES),
  fit: z.enum(["men", "women", "unisex"]),
  material: z.string().trim().max(60).nullable(),
  origin: z.string().trim().min(2).max(40),
  /** tag price and discount, or (owner's call, 25 Dec 2026) a set price with no tag price shown */
  mrp: z.number().int().min(100).max(200_000).nullable(),
  grade: z.enum(["small", "medium", "large"]),
  off: z.number().int().min(70).max(90).nullable(),
  price: z.number().int().min(9).max(200_000).nullable().default(null),
  note: z.string().trim().max(300).nullable(),
  /** true: the owner has several of each size, so each size can be ordered again and again */
  many: z.boolean(),
  sizes: z.array(SizeInput).min(1).max(8),
  photos: z.array(PhotoInput).min(3).max(8),
  /** which photo (index) is the brand label */
  label: z.number().int().min(1).max(7),
  flaws: z.array(FlawInput).min(1).max(4),
}).refine((m) => (m.mrp === null ? m.off === null && m.price !== null : m.off !== null && m.price === null), {
  message: "Give the tag price and discount, or a set price",
  path: ["price"],
});
export type ModelInput = z.infer<typeof ModelInput>;

export type Model = {
  key: string;
  listings: Product[];
  first: Product;
};

/** Listings grouped into models, newest first, the way the admin list shows them. Samples are left out. */
export function modelsFrom(products: Product[]): Model[] {
  const byKey = new Map<string, Product[]>();
  for (const p of products) {
    if (p.sample) continue;
    const key = p.group ?? p.id;
    byKey.set(key, [...(byKey.get(key) ?? []), p]);
  }
  return [...byKey].map(([key, listings]) => {
    const first = listings.find((p) => !p.photosFrom) ?? listings[0]!;
    return { key, listings, first };
  }).sort((a, b) => b.first.addedAt.localeCompare(a.first.addedAt));
}

export function slug(s: string, max = 32): string {
  return s.toLowerCase().normalize("NFKD").replace(/[^\x00-\x7f]/g, "").replace(/['’.]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, max).replace(/-+$/g, "");
}

/** A new model's key: brand + title words, short enough that "-xxl" still fits in 32 characters. */
export function newModelKey(brand: string, title: string, taken: Set<string>): string {
  const base = slug(`${brand} ${title}`, 24) || "piece";
  let key = base;
  for (let n = 2; taken.has(key) || [...taken].some((t) => t.startsWith(key + "-")); n++) key = `${base.slice(0, 21)}-${n}`;
  return key;
}

export function sizeId(key: string, size: string, single: boolean): string {
  return single ? key : `${key}-${slug(size, 6) || "x"}`.slice(0, 32);
}

/**
 * Decodes an uploaded photo and checks that it really is an image the browser made (WebP, or JPEG from browsers that
 * cannot write WebP), small enough for the site.
 */
export function decodePhoto(b64: string): { buf: Buffer; ext: "webp" | "jpg" } | string {
  const clean = b64.replace(/^data:image\/(webp|jpeg);base64,/, "");
  if (!/^[A-Za-z0-9+/]+=*$/.test(clean)) return "A photo did not upload properly. Add it again.";
  const buf = Buffer.from(clean, "base64");
  if (buf.length > MAX_PHOTO_BYTES) return "A photo is over 700 KB. Add it again (it is shrunk before upload).";
  if (buf.length >= 12 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return { buf, ext: "webp" };
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { buf, ext: "jpg" };
  return "A photo is not in a format the site uses. Add it again from the photo picker.";
}

export type BuildResult =
  | { ok: true; listings: Product[]; replaced: string[]; files: NewFile[]; units: Record<string, number | null>; key: string }
  | { ok: false; problems: string[] };

/**
 * Builds the listings for a model and the photo files to save. `current` is the catalogue as it is now.
 * `now` and `rand` are passed in so the tests can pin them.
 */
export function buildModel(input: ModelInput, current: Product[], now: string, rand: () => string): BuildResult {
  const problems: string[] = [];
  const models = modelsFrom(current);
  const old = input.editing ? models.find((m) => m.key === input.editing) : undefined;
  if (input.editing && !old) return { ok: false, problems: ["This piece is no longer in the catalogue. Reload the page."] };

  const takenIds = new Set(current.map((p) => p.id));
  const key = old?.key ?? newModelKey(input.brand, input.title, new Set([...takenIds, ...current.flatMap((p) => (p.group ? [p.group] : []))]));
  const sizes = input.sizes;
  const sizeNames = sizes.map((s) => s.size.toUpperCase());
  if (new Set(sizeNames).size !== sizeNames.length) problems.push("Each size can be added once.");

  // Sizes keep their ids when edited; new sizes get new ones. A single size uses the model key itself.
  const oldBySize = new Map((old?.listings ?? []).map((p) => [p.size.toUpperCase(), p]));
  const single = sizes.length === 1 && (!old || old.listings.length === 1);
  const ids = sizes.map((s) => oldBySize.get(s.size.toUpperCase())?.id ?? sizeId(key, s.size, single));
  for (const [i, id] of ids.entries()) {
    const mine = oldBySize.get(sizes[i]!.size.toUpperCase());
    if (!mine && takenIds.has(id)) problems.push(`The id ${id} is already used. Change the title a little.`);
  }
  const removed = (old?.listings ?? []).filter((p) => !sizeNames.includes(p.size.toUpperCase()));
  if (removed.length) problems.push(`Sizes can't be removed once listed (${removed.map((p) => p.size).join(", ")}). Mark them sold out instead.`);

  // The photos live in one folder: the existing model's, or the first size's.
  const folder = old ? (old.first.photosFrom ?? old.first.id) : ids[0];
  const files: NewFile[] = [];
  const images: string[] = [];
  const existing = new Set(old?.first.images ?? []);
  const onSite = new Set([...existing, ...(old?.first.spin ?? [])]);
  for (const [i, ph] of input.photos.entries()) {
    if ("keep" in ph) {
      if (!existing.has(ph.keep)) problems.push(`Photo ${i + 1} is not one of this piece's photos. Reload the page.`);
      images.push(ph.keep);
      continue;
    }
    const photo = decodePhoto(ph.upload);
    if (typeof photo === "string") { problems.push(`Photo ${i + 1}: ${photo}`); continue; }
    const name = `${i + 1}-${i === input.label ? "label" : i === 0 ? "front" : "photo"}-${rand()}.${photo.ext}`;
    files.push({ path: `public/products/${folder}/${name}`, base64: photo.buf.toString("base64") });
    images.push(name);
  }
  if (input.label >= input.photos.length) problems.push("Pick which photo shows the brand label.");
  for (const [i, f] of input.flaws.entries()) {
    if (f.image >= input.photos.length) problems.push(`Flaw ${i + 1} is pinned on a photo that is not there any more.`);
  }
  if (problems.length) return { ok: false, problems };

  const sizes2 = new Map(files.map((f) => [f.path, Math.floor((f.base64.length * 3) / 4)]));
  const listings: Product[] = [];
  for (const [i, s] of sizes.entries()) {
    const before = oldBySize.get(s.size.toUpperCase());
    const candidate = {
      id: ids[i],
      brand: input.brand,
      title: input.title,
      category: input.category,
      fit: input.fit,
      size: s.size.toUpperCase(),
      mrp: input.mrp,
      grade: input.grade,
      off: input.off,
      price: input.price,
      // keys the form does not show (added by hand) are kept
      measurements: { ...extraMeasures(before), ...s.measurements },
      material: input.material || null,
      origin: input.origin,
      sample: false,
      defects: input.flaws.map((f, n) => ({
        x: round1(f.x), y: round1(f.y), image: f.image, note: f.note, side: f.side, fix: f.fix,
        ...(before?.defects[n]?.r !== undefined && before.defects[n].note === f.note ? { r: before.defects[n].r } : {}),
        ...(f.at ? { at: { x: round1(f.at.x), y: round1(f.at.y) } } : {}),
      })),
      images,
      spin: before?.spin ?? null,
      aspect: 1.25,
      labelPhoto: images[input.label],
      status: s.status,
      stock: input.many ? "many" : "one",
      addedAt: before?.addedAt ?? now,
      // a size's own note (added by hand, like "Photos show size M") stays while the model's note is unchanged
      note: before && old && before.note !== old.first.note && (input.note || null) === old.first.note ? before.note : input.note || null,
      group: sizes.length > 1 || (old && old.listings.length > 1) ? key : null,
      photosFrom: ids[i] === folder ? null : folder,
    };
    const parsed = ProductSchema.safeParse(candidate);
    if (!parsed.success) {
      problems.push(...parsed.error.issues.map((x) => `Size ${s.size}: ${x.path.join(".") || "listing"}: ${x.message}`));
      continue;
    }
    const p = parsed.data;
    const lookup = (path: string) => {
      if (sizes2.has(path)) return sizes2.get(path)!;
      // a kept photo or 360° frame is already on the site, in the model's folder (frames sit in spin/)
      const prefix = `public/products/${folder}/`;
      return path.startsWith(prefix) && onSite.has(path.slice(prefix.length)) ? 0 : null;
    };
    for (const msg of listingProblems(p, lookup)) problems.push(`Size ${p.size}: ${msg}`);
    if (before) {
      const priceMsg = priceChangeProblem(before, p);
      if (priceMsg) problems.push(priceMsg);
    }
    listings.push(p);
  }
  if (problems.length) return { ok: false, problems: [...new Set(problems)] };
  const units = Object.fromEntries(sizes.map((s, i) => [ids[i], s.units]));
  return { ok: true, listings, replaced: old?.listings.map((p) => p.id) ?? [], files, units, key };
}

function extraMeasures(p: Product | undefined): Record<string, number> {
  if (!p) return {};
  return Object.fromEntries(Object.entries(p.measurements).filter(([k]) => !(MEASURE_KEYS as readonly string[]).includes(k)));
}

function round1(n: number) {
  return Math.round(n * 10) / 10;
}

/** products.json after saving a model: the model's listings replace its old ones, a new model goes at the top. */
export function applyModel(raw: unknown[], listings: Product[], replaced: string[]): unknown[] {
  const gone = new Set(replaced);
  const at = raw.findIndex((r) => gone.has((r as { id?: string }).id ?? ""));
  const rest = raw.filter((r) => !gone.has((r as { id?: string }).id ?? ""));
  const insertAt = at < 0 ? 0 : Math.min(at, rest.length);
  return [...rest.slice(0, insertAt), ...listings, ...rest.slice(insertAt)];
}

/** products.json with one listing's status changed (the sold-out switch). Null if the listing is not there. */
export function applyStatus(raw: unknown[], id: string, status: "available" | "sold"): unknown[] | null {
  let found = false;
  const next = raw.map((r) => {
    const x = r as { id?: string };
    if (x.id !== id) return r;
    found = true;
    return { ...(r as object), status };
  });
  return found ? next : null;
}

/** The admin form's starting values for an existing model. */
export function inputFor(m: Model, units: Record<string, number>): ModelInput {
  const f = m.first;
  return {
    editing: m.key,
    brand: f.brand, title: f.title, category: f.category, fit: f.fit, material: f.material, origin: f.origin ?? "",
    mrp: f.mrp, grade: f.grade, off: f.off, price: f.price, note: f.note, many: f.stock === "many",
    sizes: m.listings.map((p) => ({
      size: p.size,
      status: p.status === "sold" ? "sold" : "available",
      units: units[p.id] ?? null,
      measurements: Object.fromEntries(Object.entries(p.measurements).filter(([k]) => (MEASURE_KEYS as readonly string[]).includes(k))) as ModelInput["sizes"][number]["measurements"],
    })),
    photos: f.images.map((keep) => ({ keep })),
    label: Math.max(1, f.labelPhoto ? f.images.indexOf(f.labelPhoto) : 1),
    flaws: f.defects.map((d) => ({ image: d.image, x: d.x, y: d.y, at: d.at ?? null, note: d.note, side: d.side, fix: d.fix })),
  };
}

/** A short fingerprint of a listing, so the admin page can tell when the running site has the saved version. */
export function listingSig(p: Product): string {
  return createHash("sha256").update(JSON.stringify(p)).digest("hex").slice(0, 12);
}
