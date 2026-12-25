import { existsSync, statSync } from "node:fs";
import { allProducts, imageUrl, offOf } from "../src/lib/products";
import { GRADES } from "../src/lib/pricing";
import { BUYER_PHOTOS } from "../src/lib/buyerPhotos";

// Run with: npm run validate
// Fails (exit 1) on anything that would put a wrong or unsafe listing on the site.
let problems = 0;
const fail = (id: string, msg: string) => {
  problems++;
  console.error(`  FAIL ${id}: ${msg}`);
};

const ids = new Set<string>();
for (const p of allProducts()) {
  if (ids.has(p.id)) fail(p.id, "duplicate id");
  ids.add(p.id);
  for (const f of p.images) {
    if (!existsSync("public" + imageUrl(p, f))) fail(p.id, `missing image public${imageUrl(p, f)}`);
  }
  for (const f of p.spin ?? []) {
    const path = "public" + imageUrl(p, f);
    if (!existsSync(path)) fail(p.id, `missing 360° frame ${path}`);
    else if (statSync(path).size > 120 * 1024) fail(p.id, `360° frame ${f} is over 120 KB; frames must stay small so the page stays fast (npm run spin)`);
  }
  if (!p.sample) {
    if (!p.labelPhoto) fail(p.id, "no brand-label photo (rule: no label photo, no listing)");
    else if (!existsSync("public" + imageUrl(p, p.labelPhoto))) fail(p.id, "label photo file missing");
    if (p.images.length < 3) fail(p.id, "needs at least 3 photos: front, back and one close-up per flaw");
    if (p.brand.toLowerCase().includes("sample")) fail(p.id, 'brand still says "Sample"');
    p.defects.forEach((d, i) => {
      if (d.image === 0) fail(p.id, `flaw ${i + 1} is pinned on photo 1; photo 1 must be the clean piece (pin it on a close-up)`);
      if (!d.at) fail(p.id, `flaw ${i + 1} has no "at": show where it is on photo 1 (listing maker: Show where on photo 1)`);
    });
    if (!p.origin) fail(p.id, "country of origin is missing (copy it from the label; it must be shown for garments sold online)");
    if (p.labelPhoto && !p.images.includes(p.labelPhoto)) fail(p.id, "label photo must also be one of the listed photos");
    if (Math.abs(p.aspect - 1.25) > 0.001) fail(p.id, "aspect should be 1.25 (photos made with npm run photos)");
    for (const f of p.images) {
      const path = "public" + imageUrl(p, f);
      if (existsSync(path) && statSync(path).size > 700 * 1024) fail(p.id, `${f} is over 700 KB; run npm run photos to shrink it`);
    }
    for (const d of p.defects) {
      if (!/\d+(\.\d+)?\s?(mm|cm)\b/.test(d.note)) fail(p.id, `flaw note needs a size in mm or cm: "${d.note}"`);
    }
  }
  const shown = offOf(p);
  if (shown !== null && shown > GRADES[p.grade].max) fail(p.id, `rounding makes it ${shown}% off, above the ${GRADES[p.grade].label.toLowerCase()} range; lower "off" by 1`);
  if (p.images.length < 2) fail(p.id, "needs a clean first photo plus at least one more");
  for (const d of p.defects) {
    if (d.image >= p.images.length) fail(p.id, `a flaw points at image ${d.image}, which does not exist`);
  }
}
for (const b of BUYER_PHOTOS) {
  if (!ids.has(b.piece)) fail(b.file, `buyer photo for unknown piece ${b.piece}`);
  if (!existsSync(`public/customers/${b.file}`)) fail(b.file, "buyer photo file missing in public/customers");
}
console.log(problems === 0 ? `ok: ${ids.size} products valid` : `${problems} problem(s)`);
process.exit(problems === 0 ? 0 : 1);
