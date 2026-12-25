// Puts the AI lifestyle pictures into the site.
// 1. Export the images from Figma (file "Snagzo website photos (AI)") or your AI tool.
// 2. Save them in incoming/looks/ as hero.png, men.png, women.png, quality.png (jpg or webp also fine).
// 3. npm run looks
// Each is resized to at most 1600 px, metadata removed, saved as public/look/<name>.webp,
// plus an 800 px copy (<name>-800.webp) that phones load instead of the big one.
import { existsSync, mkdirSync, readdirSync, statSync } from "node:fs";
import sharp from "sharp";

const NAMES = ["hero", "men", "women", "quality"];
const dir = "incoming/looks";
if (!existsSync(dir)) { console.error(`Put the images in ${dir}/ first (hero, men, women, quality).`); process.exit(1); }
mkdirSync("public/look", { recursive: true });
let n = 0;
for (const f of readdirSync(dir)) {
  const name = f.replace(/\.(png|jpe?g|webp)$/i, "");
  if (!NAMES.includes(name)) { console.log(`skipped ${f} (name must be one of ${NAMES.join(", ")})`); continue; }
  const out = `public/look/${name}.webp`;
  await sharp(`${dir}/${f}`).rotate().resize(1600, 1600, { fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toFile(out);
  const small = `public/look/${name}-800.webp`;
  await sharp(`${dir}/${f}`).rotate().resize({ width: 800, withoutEnlargement: true }).webp({ quality: 78 }).toFile(small);
  console.log(`${f} -> ${out} (${Math.round(statSync(out).size / 1024)} KB), ${small} (${Math.round(statSync(small).size / 1024)} KB)`);
  n++;
}
console.log(n ? "Done. Rebuild the site to see them." : "No images found.");
