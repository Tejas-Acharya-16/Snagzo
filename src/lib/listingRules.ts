import { GRADES } from "./pricing";
import { imageUrl, offOf, priceOf, type Product } from "./products";

/**
 * The rules a listing must pass before it goes on the site. Used by `npm run validate` (files on disk) and by the
 * admin page (files in the change being saved). `file` answers the size in bytes of a public file, or null if missing.
 */
export type FileLookup = (publicPath: string) => number | null;

export function listingProblems(p: Product, file: FileLookup): string[] {
  const out: string[] = [];
  for (const f of p.images) {
    if (file("public" + imageUrl(p, f)) === null) out.push(`missing image public${imageUrl(p, f)}`);
  }
  for (const f of p.spin ?? []) {
    const path = "public" + imageUrl(p, f);
    const size = file(path);
    if (size === null) out.push(`missing 360° frame ${path}`);
    else if (size > 120 * 1024) out.push(`360° frame ${f} is over 120 KB; frames must stay small so the page stays fast (npm run spin)`);
  }
  if (!p.sample) {
    if (!p.labelPhoto) out.push("no brand-label photo (rule: no label photo, no listing)");
    else if (file("public" + imageUrl(p, p.labelPhoto)) === null) out.push("label photo file missing");
    if (p.images.length < 3) out.push("needs at least 3 photos: front, back and one close-up per flaw");
    if (p.brand.toLowerCase().includes("sample")) out.push('brand still says "Sample"');
    p.defects.forEach((d, i) => {
      if (d.image === 0) out.push(`flaw ${i + 1} is pinned on photo 1; photo 1 must be the clean piece (pin it on a close-up)`);
      if (!d.at) out.push(`flaw ${i + 1} has no "at": show where it is on photo 1 (listing maker: Show where on photo 1)`);
    });
    if (!p.origin) out.push("country of origin is missing (copy it from the label; it must be shown for garments sold online)");
    if (p.labelPhoto && !p.images.includes(p.labelPhoto)) out.push("label photo must also be one of the listed photos");
    if (Math.abs(p.aspect - 1.25) > 0.001) out.push("aspect should be 1.25 (photos made with npm run photos)");
    for (const f of p.images) {
      const size = file("public" + imageUrl(p, f));
      if (size !== null && size > 700 * 1024) out.push(`${f} is over 700 KB; run npm run photos to shrink it`);
    }
    for (const d of p.defects) {
      if (!/\d+(\.\d+)?\s?(mm|cm)\b/.test(d.note)) out.push(`flaw note needs a size in mm or cm: "${d.note}"`);
    }
  }
  const shown = offOf(p);
  if (shown !== null && shown > GRADES[p.grade].max) out.push(`rounding makes it ${shown}% off, above the ${GRADES[p.grade].label.toLowerCase()} range; lower "off" by 1`);
  if (p.images.length < 2) out.push("needs a clean first photo plus at least one more");
  for (const d of p.defects) {
    if (d.image >= p.images.length) out.push(`a flaw points at image ${d.image}, which does not exist`);
  }
  return out;
}

/**
 * A listed piece's price may go down but never up, and its tag price never changes: every product page promises
 * "Lowest price on Snagzo in the last 30 days", which a raise would make untrue (CLAUDE.md, pricing rule).
 */
export function priceChangeProblem(before: Product, after: Product): string | null {
  if (after.mrp !== before.mrp) {
    return before.mrp === null
      ? "A piece listed at a set price can't get a tag price later. List it again as a new piece."
      : "The tag price of a listed piece can't change. List it again as a new piece if the tag was wrong.";
  }
  if (priceOf(after) > priceOf(before)) return "The price of a listed piece can only go down, because the page promises the lowest price of the last 30 days.";
  return null;
}
