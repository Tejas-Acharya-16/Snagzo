import { z } from "zod";
import raw from "@/data/products.json";
import { GRADES, GRADE_ORDER, offInRange, offShown, priceFor, type Grade } from "./pricing";
import { site, testMode } from "@/config/site";

const Defect = z.object({
  /** position on the image, 0 to 100 (percent from the left / top) */
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
  /** which image the pin sits on (0 = first image) */
  image: z.number().int().min(0).default(0),
  /** one plain sentence: what it is and where, with a size in mm or cm */
  note: z.string().min(8).max(160),
  /** inside: on the inner side, not seen when worn (inner seam, lining, inside a hem). outside: on the face of the fabric */
  side: z.enum(["inside", "outside"]).default("outside"),
  /** size of the red marker ring, in percent of the picture width; leave out to size it by grade */
  r: z.number().min(2).max(40).optional(),
  /** where the flaw is on photo 1 (the whole piece), in percent, so buyers see how small it is on the garment */
  at: z.object({ x: z.number().min(0).max(100), y: z.number().min(0).max(100) }).optional(),
  /** a paid fix Snagzo can do before dispatch (see src/config/fixes.ts); null when it cannot be fixed */
  fix: z.enum(["thread", "snag", "stitch", "button", "darn", "clean"]).nullable().default(null),
});

export const CATEGORIES = ["shirt", "tee", "top", "kurta", "dress", "jeans", "trousers", "joggers", "skirt", "jacket", "hoodie", "other"] as const;
export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_LABEL: Record<Category, string> = {
  shirt: "Shirts", tee: "T-shirts", top: "Tops", kurta: "Kurtas", dress: "Dresses", jeans: "Jeans",
  trousers: "Trousers", joggers: "Joggers", skirt: "Skirts", jacket: "Jackets", hoodie: "Hoodies", other: "More",
};

export const ProductSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{3,32}$/),
  sample: z.boolean(),
  title: z.string().min(3).max(80),
  brand: z.string().min(1).max(40),
  category: z.enum(CATEGORIES),
  /** who it is for: decides whether it shows under Men, Women or both */
  fit: z.enum(["men", "women", "unisex"]),
  size: z.string().min(1).max(12),
  /** flat measurements in cm; keys vary by category */
  measurements: z.record(z.string(), z.number().positive()),
  material: z.string().max(60).nullable(),
  /** country of origin as printed on the label; must be shown for garments sold online (Legal Metrology) */
  origin: z.string().max(40).nullable().default(null),
  /** price printed on the original tag, in rupees; null when the owner sells at a set price with no tag price shown */
  mrp: z.number().int().positive().nullable(),
  grade: z.enum(["small", "medium", "large"]),
  /** percent off the tag price, chosen by the owner inside the grade's range; null with a set price */
  off: z.number().int().nullable(),
  /** a set selling price in rupees, used only when mrp and off are null (the owner's call, 25 Dec 2026) */
  price: z.number().int().positive().nullable().default(null),
  defects: z.array(Defect).min(1),
  /** file names inside /public/products/<id>/ (or /public/sample for samples) */
  images: z.array(z.string()).min(1).max(8),
  /**
   * Optional 360° turn: photos taken every 360/n degrees as the piece turns (8 is plenty),
   * starting from the front. Photo 1 (images[0]) stays the clean model photo; the frames load
   * only after the page has loaded, or when the buyer opens the 360° view.
   */
  spin: z.array(z.string()).min(4).max(24).nullable().default(null),
  /** height / width of the images, one value for the set */
  aspect: z.number().min(0.6).max(2),
  /** photo of the brand label; required for real (non-sample) pieces */
  labelPhoto: z.string().nullable(),
  status: z.enum(["available", "reserved", "sold"]),
  /**
   * one: a single piece, sold once (the default). many: the owner has several of this exact listing, so it can be
   * ordered again and again until the owner sets status to "sold". The count is never shown or stored.
   */
  stock: z.enum(["one", "many"]).default("one"),
  addedAt: z.string(),
  note: z.string().max(300).nullable(),
  /** the same model in other sizes: listings that share a group show size buttons and one card in grids */
  group: z.string().regex(/^[a-z0-9-]{3,32}$/).nullable().default(null),
  /** use the photos of another listing in the same group (same model, photographed once); null: its own folder */
  photosFrom: z.string().regex(/^[a-z0-9-]{3,32}$/).nullable().default(null),
}).refine((p) => (p.mrp === null ? p.off === null && p.price !== null : p.off !== null && p.price === null && offInRange(p.grade, p.off)), {
  message: "give mrp with off inside the grade's range (small 70-80, medium 75-80, large 80-90), or a set price with mrp and off null",
  path: ["off"],
});

export type Product = z.infer<typeof ProductSchema>;
export type Defect = z.infer<typeof Defect>;

/** Samples show as sold out once real pieces are on sale (site.samplesSoldOut), except in test mode. */
export function withSampleStock(list: Product[], soldOut: boolean): Product[] {
  return soldOut ? list.map((p) => (p.sample && p.status !== "sold" ? { ...p, status: "sold" as const } : p)) : list;
}

/**
 * The unit tests and the browser tests of the shop pages buy and browse sample pieces, so their builds set
 * NEXT_PUBLIC_SNAGZO_KEEP_SAMPLE_STOCK=1 (vitest.config.ts, npm run build:e2e). The real build never does.
 */
const keepSampleStock = testMode || process.env.NEXT_PUBLIC_SNAGZO_KEEP_SAMPLE_STOCK === "1";
/** True on the real store: samples are shown, labelled "Sample", and never offered for sale. */
export const samplesNotForSale = site.samplesSoldOut && !keepSampleStock;
/**
 * Test builds only: real pieces the owner marked sold count as in stock again, so the buying paths stay tested
 * while the live store is sold out between drops. The real build never sets the flag (see keepSampleStock).
 */
export function withTestStock(list: Product[], on: boolean): Product[] {
  return on ? list.map((p) => (!p.sample && p.status === "sold" ? { ...p, status: "available" as const } : p)) : list;
}
const parsed = withSampleStock(withTestStock(z.array(ProductSchema).parse(raw), keepSampleStock), samplesNotForSale);

/** A sample on the real store: shown so the rows look full, never sold, never called sold out. */
export const isShownSample = (p: Product) => p.sample && samplesNotForSale;

/**
 * Buyers can fill a bag once ordering is open, or once a real piece is in stock. Placing an order still waits
 * for site.orderingOpen (payments set up), and the bag and checkout say so plainly.
 */
export const cartOpen = site.orderingOpen || parsed.some((p) => !p.sample && p.status === "available");

/** A row of cards that never looks empty: pieces you can buy first, then sold-out pieces and samples, never ones on hold. */
export function fillRow(list: Product[], n: number): Product[] {
  const open = oneCardPerGroup(list.filter((p) => p.status === "available"));
  const rest = oneCardPerGroup(list.filter((p) => p.status === "sold"));
  return [...open, ...rest].slice(0, n);
}

export function imageUrl(p: Product, file: string): string {
  return p.sample ? `/sample/${file}` : `/products/${p.photosFrom ?? p.id}/${file}`;
}

export function priceOf(p: Product): number {
  if (p.mrp === null || p.off === null) return p.price as number;   // the schema guarantees a set price here
  return priceFor(p.mrp, p.off);
}

/** Discount shown to the buyer, from the real price, never rounded up. Null when no tag price is shown. */
export function offOf(p: Product): number | null {
  return p.mrp === null ? null : offShown(p.mrp, priceOf(p));
}

/** Saving against the tag price; 0 when no tag price is shown. */
export function savingOf(p: Product): number {
  return p.mrp === null ? 0 : p.mrp - priceOf(p);
}

export type Gender = "men" | "women";

/** "Levi's" -> "levis", "U.S. Polo Assn." -> "us-polo-assn" */
export function brandSlug(brand: string): string {
  return brand.toLowerCase().replace(/['’.]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

/** Unisex pieces show in both sections. */
export function forGender(p: Product, g: Gender): boolean {
  return p.fit === g || p.fit === "unisex";
}

export function gradeLabel(p: Product): string {
  return GRADES[p.grade].label;
}

export function allProducts(includeSamples = true): Product[] {
  return parsed
    .filter((p) => includeSamples || !p.sample)
    .slice()
    .sort((a, b) => b.addedAt.localeCompare(a.addedAt));
}

export function getProduct(id: string): Product | undefined {
  return parsed.find((p) => p.id === id);
}

const SIZE_ORDER = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "XXXL"];
function sizeRank(s: string): number {
  const i = SIZE_ORDER.indexOf(s.toUpperCase());
  return i >= 0 ? i : 100 + (Number(s) || 0);
}

/** Every listing of the same model (its group), smallest size first; just the piece itself when it has no group. */
export function sizesOf(p: Product): Product[] {
  if (!p.group) return [p];
  return parsed.filter((x) => x.group === p.group).sort((a, b) => sizeRank(a.size) - sizeRank(b.size));
}

/** Grids show a model once: the first listing of each group in the list's order (the list puts available pieces first). */
export function oneCardPerGroup(list: Product[]): Product[] {
  const seen = new Set<string>();
  return list.filter((p) => {
    if (!p.group) return true;
    if (seen.has(p.group)) return false;
    seen.add(p.group);
    return true;
  });
}

export function gradeIndex(g: Grade): number {
  return GRADE_ORDER.indexOf(g);
}
