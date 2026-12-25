// Makes the home-screen icons for the installable web app from the stitched-Z mark (src/app/icon.svg).
// Run after the logo changes: npm run app-icons. Writes public/icons/* and src/app/apple-icon.png.
//   icon-*.png      rounded ink square on a clear background (browsers show it as is)
//   maskable-*.png  full-bleed ink square, the Z inside the middle 80% (Android cuts it to a circle or squircle)
//   apple-icon.png  full-bleed ink square, 180 px (iPhone rounds the corners itself)
import sharp from "sharp";
import { mkdirSync } from "node:fs";

const INK = "#0D100E";
const LIME = "#C8F135";
const Z = "M13 14H35L13 34H35";

// the same mark as src/components/Logo.tsx: a dashed stitch over a faint solid line
const mark = (scale = 1) => {
  const t = (48 - 48 * scale) / 2;
  return `<g transform="translate(${t} ${t}) scale(${scale})">
    <path d="${Z}" fill="none" stroke="${LIME}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="1 7.5"/>
    <path d="${Z}" fill="none" stroke="${LIME}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" opacity=".55"/>
  </g>`;
};
const rounded = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" rx="11" fill="${INK}"/>${mark()}</svg>`;
// maskable: Android keeps only a circle 80% wide; at 1x the corners of the Z sit 31% from the middle, inside it
const fullBleed = (scale) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" fill="${INK}"/>${mark(scale)}</svg>`;

const out = async (svg, size, file) => {
  await sharp(Buffer.from(svg), { density: 72 * Math.ceil(size / 48) }).resize(size, size).png({ compressionLevel: 9 }).toFile(file);
  console.log("wrote", file);
};

mkdirSync("public/icons", { recursive: true });
for (const s of [96, 192, 512]) await out(rounded, s, `public/icons/icon-${s}.png`);
for (const s of [192, 512]) await out(fullBleed(1), s, `public/icons/maskable-${s}.png`);
await out(fullBleed(1.1), 180, "src/app/apple-icon.png");
