// Makes the frames for a 360° view. Two ways in:
//
// 1. A real piece, photographed turning (see docs/PHOTO_GUIDE.md, "360° view"):
//      npm run spin -- <id> <front> <photo 2> ... <photo 8>
//    Photos in turn order, each about 45 degrees further to the right. The first is the clean front.
//    Writes public/products/<id>/spin-1.webp ... (metadata removed, 960 x 1200, small enough to load fast).
//
// 2. A sample: one picture with the same model several times in a row (a "turnaround sheet"):
//      npm run spin -- --sheet <picture> <name> <angles>
//      npm run spin -- --sheet sheet.png jeans-baggy 0,315,90,225,180
//    <angles>: the angle of each figure, left to right (0 front, 90 facing right, 180 back,
//    270 facing left). Missing angles are made by mirroring (45 from 315, 135 from 225 ...).
//    Writes public/sample/spin/<name>-0.webp ... <name>-7.webp.
//
// Every frame is 960 x 1200 (the site's 4:5 photo shape) and has to stay under 120 KB
// (npm run validate checks it), so 8 frames weigh about as much as one normal photo.
import { mkdirSync, existsSync, statSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";

const W = 960;
const H = 1200;
const BG = { r: 229, g: 232, b: 222, alpha: 1 }; // --stone

const args = process.argv.slice(2);
if (args[0] === "--sheet") await fromSheet(args.slice(1));
else await fromPhotos(args);

async function fromPhotos([id, ...files]) {
  if (!id || !/^[a-z0-9-]{3,32}$/.test(id) || files.length < 4 || files.length > 24) {
    console.error("Usage: npm run spin -- <id> <front> <photo 2> ... (4 to 24 photos, in turn order)");
    console.error("   or: npm run spin -- --sheet <picture> <name> <angles>");
    process.exit(1);
  }
  for (const f of files) if (!existsSync(f)) { console.error(`Not found: ${f}`); process.exit(1); }
  const dir = join("public", "products", id);
  mkdirSync(dir, { recursive: true });
  const names = [];
  for (const [i, f] of files.entries()) {
    const name = `spin-${i + 1}.webp`;
    const out = join(dir, name);
    await sharp(f, { failOn: "error" }).rotate().resize(W, H, { fit: "contain", background: BG }).webp({ quality: 74, effort: 6 }).toFile(out);
    names.push(name);
    console.log(`  ${f} -> ${out} (${Math.round(statSync(out).size / 1024)} KB)`);
  }
  console.log(`
Done. In products.json, for "${id}":
  "spin": ${JSON.stringify(names)}`);
}

async function fromSheet([file, name, anglesArg]) {
  if (!file || !existsSync(file) || !/^[a-z0-9-]{2,32}$/.test(name ?? "") || !anglesArg) {
    console.error("Usage: npm run spin -- --sheet <picture> <name> <angles, e.g. 0,315,90,225,180>");
    process.exit(1);
  }
  const angles = anglesArg.split(",").map((a) => ((Number(a) % 360) + 360) % 360);
  const { data: px, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const at = (x, y, c) => px[(y * w + x) * 3 + c];

  // Figures are found by their edges: a studio backdrop is smooth (even with a vignette),
  // people and clothes are not.
  const lum = (x, y) => at(x, y, 0) + at(x, y, 1) + at(x, y, 2);
  const edge = new Uint8Array(w * h);
  for (let y = 0; y < h - 1; y++) {
    for (let x = 0; x < w - 1; x++) {
      const g = Math.abs(lum(x + 1, y) - lum(x, y)) + Math.abs(lum(x, y + 1) - lum(x, y));
      edge[y * w + x] = g > 18 ? 1 : 0;
    }
  }
  const colCount = new Array(w).fill(0);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) colCount[x] += edge[y * w + x];
  const segs = [];
  let start = -1;
  for (let x = 0; x <= w; x++) {
    const on = x < w && colCount[x] > 8;
    if (on && start < 0) start = x;
    if (!on && start >= 0) { if (x - start > 40) segs.push([start, x]); start = -1; }
  }
  if (segs.length !== angles.length) {
    console.error(`Found ${segs.length} figures but got ${angles.length} angles. Figures at: ${JSON.stringify(segs)}`);
    process.exit(1);
  }
  const segWidth = segs.reduce((n, [a, b]) => n + b - a, 0);
  const rows = [];
  for (let y = 0; y < h; y++) {
    let n = 0;
    for (const [a, b] of segs) for (let x = a; x < b; x++) n += edge[y * w + x];
    if (n > segWidth * 0.02) rows.push(y);
  }
  const y0 = rows[0];
  const y1 = rows[rows.length - 1];
  const fg = edge;
  const TOP = 72;
  const BOTTOM = 64;
  const s = (H - TOP - BOTTOM) / (y1 - y0);
  const top = Math.round(y0 * s) - TOP;
  // each figure gets the backdrop up to halfway to its neighbours; the outer ones the same width
  // on their open side, so empty corners of the sheet are not carried into a frame
  const gaps = segs.slice(1).map(([a], i) => a - segs[i][1]).sort((x, y) => x - y);
  const half = gaps.length ? gaps[gaps.length >> 1] >> 1 : 40;
  const bounds = [Math.max(0, segs[0][0] - half), ...segs.slice(0, -1).map(([, b], i) => (b + segs[i + 1][0]) >> 1), Math.min(w, segs[segs.length - 1][1] + half)];
  const outDir = join("public", "sample", "spin");
  mkdirSync(outDir, { recursive: true });
  const frames = new Map();
  for (const [i, [a, b]] of segs.entries()) {
    const left = bounds[i];
    const right = bounds[i + 1];
    // torso centre: the turning axis stays in the middle of every frame
    let sum = 0;
    let n = 0;
    for (let y = Math.round(y0 + 0.15 * (y1 - y0)); y < y0 + 0.55 * (y1 - y0); y++) for (let x = a; x < b; x++) if (fg[y * w + x]) { sum += x; n++; }
    const cx = (n ? sum / n : (a + b) / 2) - left;
    const sw = Math.round((right - left) * s);
    const strip = await sharp(px, { raw: { width: w, height: h, channels: 3 } })
      .extract({ left, top: 0, width: right - left, height: h })
      .resize(sw, Math.round(h * s), { kernel: "lanczos3" })
      .raw()
      .toBuffer();
    const sh = Math.round(h * s);
    // this figure's own backdrop, per row: the median of the strip's backdrop pixels (outside the
    // figure and away from any edge), so a neighbour's hand or arm never tints the fill
    const stripBg = [];
    for (let y = 0; y < h; y++) {
      const vals = [[], [], []];
      for (let x = left; x < right; x++) {
        if (x >= a && x < b) continue;
        if (edge[y * w + x] || (y > 0 && edge[(y - 1) * w + x])) continue;
        for (let ch = 0; ch < 3; ch++) vals[ch].push(at(x, y, ch));
      }
      if (vals[0].length < 4) { stripBg.push(stripBg.length ? stripBg[stripBg.length - 1] : [at(left, y, 0), at(left, y, 1), at(left, y, 2)]); continue; }
      stripBg.push(vals.map((v) => { v.sort((p, q) => p - q); return v[v.length >> 1]; }));
    }
    const out = Buffer.alloc(W * H * 3);
    const ox = Math.round(W / 2 - cx * s);
    const feather = 24;
    for (let y = 0; y < H; y++) {
      const yy = Math.min(sh - 1, Math.max(0, y + top));
      const bg = stripBg[Math.min(h - 1, Math.round(yy / s))];
      for (let x = 0; x < W; x++) {
        const sx = x - ox;
        let r = bg[0], g = bg[1], bl = bg[2];
        if (sx >= 0 && sx < sw) {
          const al = Math.min(1, (sx + 1) / feather, (sw - sx) / feather);
          const k = (yy * sw + sx) * 3;
          r = strip[k] * al + r * (1 - al);
          g = strip[k + 1] * al + g * (1 - al);
          bl = strip[k + 2] * al + bl * (1 - al);
        }
        const o = (y * W + x) * 3;
        out[o] = r;
        out[o + 1] = g;
        out[o + 2] = bl;
      }
    }
    frames.set(angles[i], out);
  }
  const want = [0, 45, 90, 135, 180, 225, 270, 315];
  const mirrored = new Set();
  for (const a of want) if (!frames.has(a) && frames.has((360 - a) % 360)) mirrored.add(a);
  const missing = want.filter((a) => !frames.has(a) && !mirrored.has(a));
  if (missing.length) {
    console.error(`No figure for ${missing.join(", ")} degrees, even by mirroring. Add more views to the sheet.`);
    process.exit(1);
  }
  for (const [k, a] of want.entries()) {
    const src = frames.get(a) ?? frames.get((360 - a) % 360);
    let img = sharp(src, { raw: { width: W, height: H, channels: 3 } });
    if (mirrored.has(a)) img = img.flop();
    const file = join(outDir, `${name}-${k}.webp`);
    await img.webp({ quality: 82, effort: 6 }).toFile(file);
    console.log(`  ${a} degrees${mirrored.has(a) ? " (mirrored)" : ""} -> ${file} (${Math.round(statSync(file).size / 1024)} KB)`);
  }
  console.log(`\nDone. In scripts/make-samples.mjs, give the sample spin: "${name}".`);
}
