// Prepares the photos for one real piece.
//
//   npm run photos -- <id> <front> <back> <label> [flaw close-ups...]
//   npm run photos -- levis-511-blue-32 ~/Pictures/IMG_201.jpg ~/Pictures/IMG_202.jpg ~/Pictures/IMG_203.jpg ~/Pictures/IMG_204.jpg
//
// What it does, for every photo:
//  - turns it the right way up (phone rotation), then removes ALL metadata,
//    including the GPS location phones save inside photos;
//  - pads it (never crops, so a flaw at the edge is never cut off) to 1200 x 1500,
//    the same shape for every photo, which the flaw pins and the zoom lens rely on;
//  - saves it as WebP in public/products/<id>/ with a predictable name.
// Then it prints the lines to paste into src/data/products.json (or use tools/listing-maker.html).
import { mkdirSync, existsSync, statSync } from "node:fs";
import { basename, extname, join } from "node:path";
import sharp from "sharp";

const W = 1200;
const H = 1500;
const BG = { r: 229, g: 232, b: 222, alpha: 1 }; // --stone, the same backdrop the site uses

const [id, ...files] = process.argv.slice(2);
if (!id || !/^[a-z0-9-]{3,32}$/.test(id) || files.length < 3) {
  console.error("Usage: npm run photos -- <id> <front> <back> <label> [flaw close-ups...]");
  console.error("  id: 3 to 32 characters, lowercase letters, digits and dashes, e.g. levis-511-blue-32");
  console.error("  at least 3 photos: front, back and the brand label. Add one close-up per flaw.");
  process.exit(1);
}

const OK = new Set([".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif"]);
for (const f of files) {
  if (!existsSync(f)) { console.error(`Not found: ${f}`); process.exit(1); }
  if (!OK.has(extname(f).toLowerCase())) { console.error(`Not a photo this script reads: ${f}`); process.exit(1); }
  if (statSync(f).size > 40 * 1024 * 1024) { console.error(`Too big (over 40 MB): ${f}`); process.exit(1); }
}

const names = files.map((_, i) => (i === 0 ? "1-front.webp" : i === 1 ? "2-back.webp" : i === 2 ? "3-label.webp" : `${i + 1}-closeup.webp`));
const dir = join("public", "products", id);
mkdirSync(dir, { recursive: true });

for (const [i, f] of files.entries()) {
  const out = join(dir, names[i]);
  await sharp(f, { failOn: "error" })
    .rotate() // apply the phone's rotation before the metadata is dropped
    .resize(W, H, { fit: "contain", background: BG })
    .webp({ quality: 82 })
    .toFile(out); // sharp writes no EXIF/GPS unless asked to
  const kb = Math.round(statSync(out).size / 1024);
  console.log(`  ${basename(f)} -> ${out} (${kb} KB)`);
}

console.log(`
Done. In products.json, for "${id}" use:
  "images": ${JSON.stringify(names)},
  "labelPhoto": "3-label.webp",
  "aspect": ${H / W},
Next: open tools/listing-maker.html in a browser, load these photos, tap each flaw, and copy the result.`);
