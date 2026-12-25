// Draws the sample pieces shown while the shop is in preview, and writes their listings.
//
//   npm run samples
//
// For each sample it makes: a clean front view (the first photo never shows the flaw),
// a back view, and one close-up per flaw with the flaw drawn in. These are flat
// illustrations, not photos of real stock. Real pieces use real photos.
// Brand names are brands the owner actually stocks (Levi's, Allen Solly, Puma); the pieces are still samples.
// It rewrites only the sample entries (sample: true) in src/data/products.json and keeps real ones.
import { writeFileSync, mkdirSync, readFileSync, existsSync, readdirSync, unlinkSync } from "node:fs";

const INK = "#0D100E";
const W = 600;
const H = 720;
mkdirSync("public/sample", { recursive: true });
for (const f of readdirSync("public/sample")) if (f.endsWith(".svg")) unlinkSync(`public/sample/${f}`);

// ---------- garment drawings (600 x 720) ----------
const hem = (y, x1 = 196, x2 = 404) => `<path d="M${x1} ${y} H${x2}" stroke="${INK}" stroke-width="3" stroke-dasharray="9 7" fill="none"/>`;

const tee = (fill, { back = false, pattern = "" } = {}) => `
  <path d="M190 120 L250 92 C270 ${back ? 112 : 140} 330 ${back ? 112 : 140} 350 92 L410 120 L520 215 L452 285 L410 246 L410 650 L190 650 L190 246 L148 285 L80 215 Z" fill="${fill}" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>
  ${pattern}
  <path d="M250 92 C270 ${back ? 112 : 140} 330 ${back ? 112 : 140} 350 92" fill="none" stroke="${INK}" stroke-width="12" stroke-linecap="round"/>
  ${hem(626)}
  <path d="M97 222 L152 275 M503 222 L448 275" stroke="${INK}" stroke-width="3" stroke-dasharray="8 6" fill="none"/>`;

const shirt = (fill, { back = false, pattern = "" } = {}) => `
  <path d="M185 120 L245 95 L300 ${back ? 112 : 150} L355 95 L415 120 L525 300 L470 330 L410 250 L410 660 L190 660 L190 250 L130 330 L75 300 Z" fill="${fill}" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>
  ${pattern}
  ${back
    ? `<path d="M245 95 Q300 128 355 95" fill="none" stroke="${INK}" stroke-width="10" stroke-linecap="round"/><path d="M190 200 Q300 226 410 200" fill="none" stroke="${INK}" stroke-width="3" stroke-dasharray="8 6"/>`
    : `<path d="M245 95 L300 150 L262 192 L222 120 Z M355 95 L300 150 L338 192 L378 120 Z" fill="${fill}" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>
       <path d="M300 150 V660" stroke="${INK}" stroke-width="3" fill="none"/>
       ${[225, 300, 375, 450, 525, 600].map((y) => `<circle cx="300" cy="${y}" r="7" fill="${INK}"/>`).join("")}
       <path d="M336 258 H396 V318 L366 332 L336 318 Z" fill="none" stroke="${INK}" stroke-width="4" stroke-dasharray="8 6"/>`}
  ${hem(636)}`;

const jeans = (fill, { back = false, slim = false } = {}) => {
  const out = slim ? 18 : 0;
  return `
  <path d="M190 125 L410 125 L${442 - out} 660 L${318 + out / 3} 660 L300 285 L${282 - out / 3} 660 L${158 + out} 660 Z" fill="${fill}" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>
  <path d="M190 92 H410 V128 H190 Z" fill="${fill}" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>
  ${back
    ? `<path d="M210 190 H280 V250 L245 262 L210 250 Z M320 190 H390 V250 L355 262 L320 250 Z" fill="none" stroke="${INK}" stroke-width="3" stroke-dasharray="8 6"/>`
    : `<path d="M300 128 V250 Q300 275 322 268" fill="none" stroke="${INK}" stroke-width="3" stroke-dasharray="8 6"/>
       <path d="M196 132 Q226 215 286 170 M404 132 Q374 215 314 170" fill="none" stroke="${INK}" stroke-width="3" stroke-dasharray="8 6"/>
       <circle cx="300" cy="110" r="7" fill="${INK}"/>`}
  ${[215, 262, 338, 385].map((x) => `<rect x="${x - 6}" y="86" width="12" height="44" rx="3" fill="${INK}"/>`).join("")}
  <path d="M${168 + out} 636 H280 M320 636 H${432 - out}" stroke="${INK}" stroke-width="3" stroke-dasharray="9 7" fill="none"/>`;
};

const top = (fill, { back = false, pattern = "" } = {}) => `
  <path d="M205 120 L255 100 C272 ${back ? 118 : 165} 328 ${back ? 118 : 165} 345 100 L395 120 Q470 150 478 235 L425 255 L405 215 L415 610 Q300 632 185 610 L195 215 L175 255 L122 235 Q130 150 205 120 Z" fill="${fill}" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>
  ${pattern}
  <path d="M255 100 C272 ${back ? 118 : 165} 328 ${back ? 118 : 165} 345 100" fill="none" stroke="${INK}" stroke-width="10" stroke-linecap="round"/>
  <path d="M132 228 Q150 238 172 245 M468 228 Q450 238 428 245" stroke="${INK}" stroke-width="3" stroke-dasharray="7 6" fill="none"/>
  <path d="M192 588 Q300 608 408 588" stroke="${INK}" stroke-width="3" stroke-dasharray="9 7" fill="none"/>`;

const dress = (fill, { back = false, pattern = "" } = {}) => `
  <path d="M235 95 L265 88 C278 ${back ? 104 : 140} 322 ${back ? 104 : 140} 335 88 L365 95 L372 175 Q360 250 372 300 L470 640 Q300 672 130 640 L228 300 Q240 250 228 175 Z" fill="${fill}" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>
  <clipPath id="dress-clip"><path d="M235 95 L265 88 L335 88 L365 95 L372 175 Q360 250 372 300 L470 640 Q300 672 130 640 L228 300 Q240 250 228 175 Z"/></clipPath>
  <g clip-path="url(#dress-clip)">${pattern}</g>
  <path d="M232 300 Q300 316 368 300" fill="none" stroke="${INK}" stroke-width="3" stroke-dasharray="8 6"/>
  <path d="M265 88 C278 ${back ? 104 : 140} 322 ${back ? 104 : 140} 335 88" fill="none" stroke="${INK}" stroke-width="8" stroke-linecap="round"/>
  ${back ? `<path d="M300 104 V290" stroke="${INK}" stroke-width="3"/>` : ""}
  <path d="M142 618 Q300 648 458 618" stroke="${INK}" stroke-width="3" stroke-dasharray="9 7" fill="none"/>`;

const kurta = (fill, { back = false, pattern = "" } = {}) => `
  <path d="M200 112 L262 92 L300 104 L338 92 L400 112 L500 300 L452 322 L405 240 L412 520 L430 680 L170 680 L188 520 L195 240 L148 322 L100 300 Z" fill="${fill}" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>
  ${pattern}
  ${back ? "" : `<path d="M285 104 V220 H315 V104" fill="none" stroke="${INK}" stroke-width="4"/>${[130, 160, 190].map((y) => `<circle cx="300" cy="${y}" r="5" fill="${INK}"/>`).join("")}`}
  <path d="M262 92 Q300 112 338 92" fill="none" stroke="${INK}" stroke-width="6"/>
  <path d="M188 520 L178 680 M412 520 L422 680" stroke="${INK}" stroke-width="3" fill="none"/>
  <path d="M180 656 H420" stroke="${INK}" stroke-width="3" stroke-dasharray="9 7" fill="none"/>
  <path d="M112 292 L158 314 M488 292 L442 314" stroke="${INK}" stroke-width="3" stroke-dasharray="7 6" fill="none"/>`;

const checks = (c) => `<g opacity=".55" stroke="${c}" stroke-width="5" fill="none">${[-2, -1, 0, 1, 2].map((i) => `<path d="M${300 + i * 56} 180 V650"/>`).join("")}${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<path d="M192 ${210 + i * 58} H408"/>`).join("")}</g>`;
const dots = (c) => `<g fill="${c}" opacity=".7">${Array.from({ length: 60 }, (_, i) => `<circle cx="${170 + (i % 10) * 28 + ((Math.floor(i / 10) % 2) * 14)}" cy="${330 + Math.floor(i / 10) * 50}" r="5"/>`).join("")}</g>`;

const DRAW = { shirt, tee, jeans, top, dress, kurta };

// ---------- flaws drawn on close-ups ----------
const flawArt = (kind, x, y, r) => {
  switch (kind) {
    case "stain":
      return `<path d="M${x - r} ${y} q${r * 0.3} ${-r * 1.1} ${r} ${-r * 0.9} q${r * 0.9} ${-r * 0.2} ${r * 0.9} ${r * 0.7} q${r * 0.1} ${r * 1.1} ${-r * 0.9} ${r * 1.0} q${-r * 1.2} ${r * 0.1} ${-r} ${-r * 0.8} z" fill="#1B2A55" opacity=".55"/>`;
    case "fade":
      return `<ellipse cx="${x}" cy="${y}" rx="${r * 1.3}" ry="${r}" fill="#FFFFFF" opacity=".55"/>`;
    case "hole":
      return `<ellipse cx="${x}" cy="${y}" rx="${r * 0.7}" ry="${r * 0.5}" fill="${INK}" opacity=".85"/>${[0, 60, 120, 180, 240, 300].map((a) => { const t = (a * Math.PI) / 180; return `<path d="M${x + Math.cos(t) * r * 0.6} ${y + Math.sin(t) * r * 0.45} l${Math.cos(t) * r * 0.5} ${Math.sin(t) * r * 0.4}" stroke="#F3F4EF" stroke-width="2"/>`; }).join("")}`;
    case "snag":
      return `<path d="M${x - r} ${y + r * 0.2} c${r * 0.4} ${-r * 1.2} ${r * 1.2} ${-r * 1.2} ${r * 0.8} ${r * 0.1} s${r * 0.9} ${r * 0.7} ${r * 1.2} ${-r * 0.3}" fill="none" stroke="${INK}" stroke-width="3"/>`;
    case "thread":
      return `<path d="M${x} ${y} c${r} ${r * 0.3} ${-r * 0.6} ${r} ${r * 0.5} ${r * 1.6} s${-r * 0.8} ${r * 0.6} ${r * 0.2} ${r * 1.2}" fill="none" stroke="${INK}" stroke-width="2.5"/>`;
    case "button":
      return `<circle cx="${x}" cy="${y}" r="${r * 0.55}" fill="none" stroke="${INK}" stroke-width="2" stroke-dasharray="3 3"/><path d="M${x - 4} ${y - 4} l8 8 M${x + 4} ${y - 4} l-8 8" stroke="${INK}" stroke-width="2"/>`;
    default:
      return "";
  }
};

const svg = (body, viewBox = `0 0 ${W} ${H}`) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="${W}" height="${H}" role="img" aria-hidden="true"><rect x="-1000" y="-1000" width="3000" height="3000" fill="#E5E8DE"/>${body}</svg>\n`;

// ---------- the sample pieces ----------
// flaws: kind, x/y on the front drawing (px), r size in px, note
const SAMPLES = [
  { id: "smp-shirt-sky", brand: "Allen Solly", title: "Sky cotton shirt", category: "shirt", fit: "men", size: "M", mrp: 1799, grade: "small", off: 78, art: ["shirt", "#BFD9E6"],
    measurements: { chest: 56, length: 74, shoulder: 46, sleeve: 63 }, material: "100% cotton", origin: "India",
    flaws: [{ kind: "snag", x: 486, y: 302, r: 16, side: "outside", note: "Snag about 4 mm on the outer side of the left cuff." }] },
  { id: "smp-shirt-check", brand: "Allen Solly", title: "Green check shirt", category: "shirt", fit: "men", size: "L", mrp: 2499, grade: "medium", off: 77, art: ["shirt", "#E9ECE4", { pattern: checks("#2E6B4E") }],
    measurements: { chest: 59, length: 77, shoulder: 48, sleeve: 65 }, material: "Cotton blend", origin: "India",
    flaws: [{ kind: "fade", x: 360, y: 560, r: 30, note: "Faded patch about 2 cm wide, right of the buttons near the hem." }] },
  { id: "smp-shirt-white", brand: "Allen Solly", title: "White formal shirt", category: "shirt", fit: "men", size: "M", mrp: 2799, grade: "large", off: 85, art: ["shirt", "#FAFAF7"],
    measurements: { chest: 56, length: 75, shoulder: 46, sleeve: 64 }, material: "Cotton", origin: "Bangladesh",
    flaws: [
      { kind: "stain", x: 240, y: 360, r: 34, note: "Ink-coloured stain about 4 cm across on the left front panel." },
      { kind: "hole", x: 380, y: 630, r: 14, note: "Small tear about 1 cm at the bottom hem, right side." },
    ] },
  { id: "smp-tee-grey", brand: "Puma", title: "Grey crew tee", category: "tee", fit: "men", size: "M", mrp: 999, grade: "small", off: 75, art: ["tee", "#C9CCC6"],
    measurements: { chest: 53, length: 70, shoulder: 44 }, material: "100% cotton", origin: "India",
    flaws: [{ kind: "thread", x: 300, y: 150, r: 12, side: "inside", note: "Loose thread about 1 cm inside the neckline." }] },
  { id: "smp-tee-olive", brand: "Puma", title: "Olive crew tee", category: "tee", fit: "unisex", size: "L", mrp: 1299, grade: "medium", off: 78, status: "reserved", art: ["tee", "#8C9A62"],
    measurements: { chest: 56, length: 72, shoulder: 46 }, material: "Cotton", origin: "India",
    flaws: [{ kind: "fade", x: 250, y: 420, r: 24, note: "Bleach-like fade about 2.5 cm on the front, left side." }] },
  { id: "smp-tee-ink", brand: "Puma", title: "Black boxy tee", category: "tee", fit: "men", size: "S", mrp: 1199, grade: "small", off: 72, status: "sold", art: ["tee", "#2A2F2B"],
    measurements: { chest: 50, length: 68, shoulder: 42 }, material: "Cotton", origin: "India",
    flaws: [{ kind: "snag", x: 120, y: 240, r: 12, note: "Pulled thread about 5 mm on the right sleeve." }] },
  { id: "smp-jeans-indigo", brand: "Levi's", title: "Indigo straight jeans", category: "jeans", fit: "men", size: "32", mrp: 3299, grade: "medium", off: 79, art: ["jeans", "#3B5B8C"],
    measurements: { waist: 41, rise: 28, inseam: 78, thigh: 31 }, material: "98% cotton, 2% elastane", origin: "India",
    flaws: [{ kind: "hole", x: 230, y: 420, r: 16, note: "Small hole about 1.5 cm on the left knee." }] },
  { id: "smp-jeans-black", brand: "Levi's", title: "Black slim jeans", category: "jeans", fit: "men", size: "30", mrp: 2799, grade: "large", off: 82, art: ["jeans", "#2B2E2D", { slim: true }],
    measurements: { waist: 38, rise: 26, inseam: 76, thigh: 29 }, material: "Cotton, elastane", origin: "Bangladesh",
    flaws: [{ kind: "fade", x: 370, y: 380, r: 40, note: "Paint-like mark about 5 cm on the right thigh." }] },

  { id: "smp-top-blush", brand: "Allen Solly", title: "Blush puff-sleeve top", category: "top", fit: "women", size: "S", mrp: 1599, grade: "small", off: 76, art: ["top", "#F1C9C3"],
    measurements: { bust: 46, length: 58, shoulder: 36 }, material: "Viscose", origin: "India",
    flaws: [{ kind: "thread", x: 400, y: 560, r: 12, side: "inside", note: "Loose thread about 8 mm inside the hem, right side." }] },
  { id: "smp-dress-navy", brand: "Allen Solly", title: "Navy polka midi dress", category: "dress", fit: "women", size: "M", mrp: 2999, grade: "medium", off: 78, art: ["dress", "#2F3F66", { pattern: "" }],
    measurements: { bust: 46, waist: 38, length: 118 }, material: "Polyester crepe", origin: "India",
    flaws: [{ kind: "snag", x: 330, y: 150, r: 14, note: "Small pull about 8 mm near the neckline, right side." }] },
  { id: "smp-kurta-teal", brand: "Sample Brand", title: "Teal cotton kurta", category: "kurta", fit: "women", size: "L", mrp: 1899, grade: "medium", off: 76, art: ["kurta", "#2F7F7A"],
    measurements: { bust: 51, length: 112, shoulder: 39 }, material: "100% cotton", origin: "India",
    flaws: [{ kind: "stain", x: 360, y: 470, r: 20, note: "Light stain about 2 cm on the front, right side." }] },
  { id: "smp-jeans-ice", brand: "Levi's", title: "Ice-blue mom jeans", category: "jeans", fit: "women", size: "28", mrp: 2599, grade: "small", off: 74, art: ["jeans", "#A9C3DD"],
    measurements: { waist: 36, rise: 30, inseam: 70, thigh: 30 }, material: "100% cotton", origin: "India",
    flaws: [{ kind: "snag", x: 360, y: 600, r: 12, note: "Small snag about 6 mm near the right hem." }] },
  { id: "smp-tee-lilac", brand: "Puma", title: "Lilac relaxed tee", category: "tee", fit: "women", size: "M", mrp: 999, grade: "large", off: 86, art: ["tee", "#C9B8DE"],
    measurements: { bust: 52, length: 64, shoulder: 46 }, material: "Cotton", origin: "India",
    flaws: [{ kind: "stain", x: 300, y: 380, r: 36, note: "Dye mark about 4 cm in the middle of the front." }] },
];

const products = [];
const base = new Date("2026-12-15T09:00:00+05:30").getTime();
for (const [i, s] of SAMPLES.entries()) {
  const [kind, fill, opts = {}] = s.art;
  const name = s.id.replace(/^smp-/, "");
  const pattern = s.id === "smp-dress-navy" ? dots("#F3F4EF") : opts.pattern ?? "";
  const front = DRAW[kind](fill, { ...opts, pattern });
  const back = DRAW[kind](fill, { ...opts, pattern, back: true });
  writeFileSync(`public/sample/${name}.svg`, svg(front));
  writeFileSync(`public/sample/${name}-back.svg`, svg(back));
  const images = [`${name}.svg`, `${name}-back.svg`];
  const defects = [];
  for (const [j, f] of s.flaws.entries()) {
    // close-up: a 3x zoom around the flaw, kept inside the drawing
    const vw = W / 3, vh = H / 3;
    const vx = Math.min(Math.max(f.x - vw / 2, 0), W - vw);
    const vy = Math.min(Math.max(f.y - vh / 2, 0), H - vh);
    const file = `${name}-flaw${j + 1}.svg`;
    const ruler = `<g transform="translate(${vx + 10} ${vy + vh - 26})"><rect width="${vw * 0.45}" height="16" fill="#F3F4EF" stroke="${INK}" stroke-width="1"/>${Array.from({ length: 11 }, (_, k) => `<path d="M${(k * vw * 0.45) / 10} 0 v${k % 5 === 0 ? 10 : 6}" stroke="${INK}" stroke-width="1"/>`).join("")}</g>`;
    writeFileSync(`public/sample/${file}`, svg(front + flawArt(f.kind, f.x, f.y, f.r) + ruler, `${vx} ${vy} ${vw} ${vh}`));
    images.push(file);
    defects.push({ x: Math.round(((f.x - vx) / vw) * 1000) / 10, y: Math.round(((f.y - vy) / vh) * 1000) / 10, image: images.length - 1, note: f.note, side: f.side ?? "outside" });
  }
  products.push({
    id: s.id, sample: true, title: s.title, brand: s.brand ?? "Sample Brand", category: s.category, fit: s.fit, size: s.size,
    measurements: s.measurements, material: s.material, origin: s.origin, mrp: s.mrp, grade: s.grade, off: s.off,
    defects, images, aspect: 1.2, labelPhoto: null, status: s.status ?? "available",
    addedAt: new Date(base - i * 3600_000).toISOString(), note: "Sample piece. Shows how a listing works.",
  });
}

// ---------- home banner art: pieces hanging on a rail ----------
{
  const items = [["shirt", "#BFD9E6"], ["dress", "#2F3F66", { pattern: dots("#F3F4EF") }], ["tee", "#C8F135"], ["kurta", "#2F7F7A"], ["shirt", "#FAFAF7"], ["top", "#F1C9C3"]];
  const sc = 0.4;
  const step = 250;
  const hangers = items.map(([k, fill, o = {}], i) => {
    const cx = 150 + i * step;
    const g = DRAW[k](fill, o).replace(/id="dress-clip"/g, `id="dress-clip-${i}"`).replace(/url\(#dress-clip\)/g, `url(#dress-clip-${i})`);
    return `<g transform="translate(${cx} 70)">
      <path d="M0 0 v18 M-46 52 L0 18 L46 52 Z" fill="none" stroke="#F3F4EF" stroke-width="5" stroke-linejoin="round"/>
      <path d="M0 0 c0 -14 16 -14 16 -2" fill="none" stroke="#F3F4EF" stroke-width="5" stroke-linecap="round"/>
      <g transform="translate(${-300 * sc} ${40 - 90 * sc}) scale(${sc})">${g}</g>
    </g>`;
  }).join("");
  const width = 150 * 2 + step * (items.length - 1);
  writeFileSync("public/sample/hero-rack.svg", `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} 420" role="img" aria-hidden="true">
  <path d="M10 66 H${width - 10}" stroke="#F3F4EF" stroke-width="8" stroke-linecap="round"/>
  <path d="M10 66 H${width - 10}" stroke="${INK}" stroke-width="3" stroke-dasharray="14 10"/>
  ${hangers}</svg>\n`);
}

// ---------- photo samples (made-up models, for the preview and pitching) ----------
// Pictures in public/sample/photos/<name>-1.webp (clean model photo) and -2.webp (flaw close-up with a ruler).
// A sample with spin: "<name>" also gets the 360° frames in public/sample/spin/<name>-0..7.webp
// (npm run spin -- --sheet ...); its first photo stays the posed model photo. Gen Z direction (18 Dec): streetwear first, few formal shirts.
// Made in the Figma file "Snagzo website photos (AI)". Flaw x/y/r were measured on the close-ups
// (percent of the picture width/height; r = marker radius in percent of the width, kept tight to the real flaw)
// and sizes read off the ruler. "at" is where the flaw sits on the model photo; "fix" is the paid fix on offer.
const PHOTO_SAMPLES = [
  // Realistic Gemini studio shoots with a 360° turn, shown first. Remade 25 Dec with models aged
  // 26 to 31, baggier fits and premium jackets (the owner found the 19 Dec models too young).
  { id: "smp-bomber-black", brand: "Zara", title: "Oversized bomber jacket, black", category: "jacket", fit: "men", size: "L", mrp: 4990, grade: "small", off: 78,
    measurements: { chest: 62, length: 66, shoulder: 52, sleeve: 62 }, material: "Polyester twill, rib-knit cuffs", origin: "Bangladesh", spin: "bomber",
    flaw: { x: 50, y: 48.7, r: 4.5, side: "outside", note: "Snag about 5 mm on the outer side of the left cuff.", at: { x: 62, y: 49 }, fix: "snag" } },
  { id: "smp-jeans-ice", brand: "Levi's", title: "Wide-leg jeans, light blue", category: "jeans", fit: "women", size: "28", mrp: 3599, grade: "medium", off: 76,
    measurements: { waist: 35, rise: 32, inseam: 76, thigh: 32 }, material: "100% cotton denim", origin: "Bangladesh", spin: "wideleg",
    flaw: { x: 51.2, y: 48, r: 7, side: "outside", note: "Snag about 1.3 cm just above the right hem.", at: { x: 36, y: 86 }, fix: "snag" } },
  { id: "smp-overshirt-olive", brand: "Allen Solly", title: "Cotton overshirt, olive", category: "shirt", fit: "men", size: "L", mrp: 2999, grade: "small", off: 77,
    measurements: { chest: 60, length: 76, shoulder: 49, sleeve: 64 }, material: "100% cotton twill", origin: "India", spin: "overshirt",
    flaw: { x: 51, y: 49, r: 7, side: "outside", note: "Uneven stitching about 1 cm along the top of the left chest pocket.", at: { x: 46, y: 34 }, fix: "stitch" } },
  { id: "smp-shirt-satin", brand: "Zara", title: "Satin shirt, champagne", category: "shirt", fit: "women", size: "M", mrp: 3590, grade: "small", off: 75,
    measurements: { bust: 50, length: 66, shoulder: 40, sleeve: 58 }, material: "Polyester satin", origin: "Turkey", spin: "satin",
    flaw: { x: 50, y: 45.5, r: 4.5, side: "outside", note: "Tiny pulled thread about 4 mm beside the third button.", at: { x: 47, y: 33 }, fix: "snag" } },
  { id: "smp-jeans-indigo", brand: "Levi's", title: "Baggy jeans, dark indigo", category: "jeans", fit: "men", size: "32", mrp: 3299, grade: "medium", off: 79,
    measurements: { waist: 42, rise: 31, inseam: 80, thigh: 35 }, material: "100% cotton denim", origin: "Bangladesh", spin: "jeans-baggy",
    flaw: { x: 48.5, y: 46.9, r: 10, side: "outside", note: "Small hole about 2 cm on the left knee.", at: { x: 44, y: 69 }, fix: "darn" } },
  { id: "smp-tee-grey", brand: "Puma", title: "Oversized tee, heather grey", category: "tee", fit: "unisex", size: "M", mrp: 1499, grade: "small", off: 75,
    measurements: { chest: 58, length: 72, shoulder: 54 }, material: "100% cotton, heavyweight", origin: "India", spin: "tee-oversized",
    flaw: { x: 50.6, y: 40.5, r: 15, side: "inside", note: "Loose thread about 2 cm inside the neckline.", at: { x: 50, y: 20 }, fix: "thread" } },
  // Earlier studio photos (no 360° yet)
  { id: "smp-shirt-sky", brand: "U.S. Polo Assn.", title: "Oxford shirt, sky blue", category: "shirt", fit: "men", size: "L", mrp: 2299, grade: "small", off: 78,
    measurements: { chest: 58, length: 76, shoulder: 47, sleeve: 64 }, material: "100% cotton oxford", origin: "India",
    flaw: { x: 49.1, y: 47.4, r: 4.5, side: "outside", note: "Snag about 4 mm on the outer side of the left cuff.", at: { x: 65, y: 46 }, fix: "snag" } },
  { id: "smp-joggers-black", brand: "Adidas", title: "Track joggers, black", category: "joggers", fit: "men", size: "M", mrp: 3299, grade: "small", off: 76,
    measurements: { waist: 38, length: 100, inseam: 74 }, material: "Cotton blend fleece", origin: "Cambodia",
    flaw: { x: 50.3, y: 46.1, r: 4.5, side: "outside", note: "Faded spot about 6 mm on the right thigh.", at: { x: 43, y: 63 }, fix: null } },
  { id: "smp-top-blush", brand: "H&M", title: "Puff-sleeve top, blush pink", category: "top", fit: "women", size: "S", mrp: 1499, grade: "small", off: 76,
    measurements: { bust: 46, length: 56, shoulder: 36 }, material: "Cotton", origin: "Bangladesh",
    flaw: { x: 50.6, y: 53.0, r: 16, side: "inside", note: "Loose thread about 2 cm inside the bottom hem.", at: { x: 50, y: 38 }, fix: "thread" } },
  { id: "smp-dress-navy", brand: "Zara", title: "Polka-dot midi dress, navy", category: "dress", fit: "women", size: "M", mrp: 3990, grade: "medium", off: 78,
    measurements: { bust: 46, waist: 38, length: 118 }, material: "Polyester crepe", origin: "Turkey",
    flaw: { x: 50, y: 46, r: 5.5, side: "outside", note: "Small fabric pull about 9 mm just below the neckline.", at: { x: 50, y: 24 }, fix: "snag" } },
];
// Sold-out pieces: the same style in another size, already sold. Stocklot often has one style in
// several sizes, each a separate piece; these reuse that style's photos and show the "Sold out" state.
const SOLD_VARIANTS = [
  { from: "smp-jeans-indigo", id: "smp-jeans-indigo-30", size: "30", off: 80, measurements: { waist: 39, rise: 29, inseam: 79, thigh: 33 } },
  { from: "smp-dress-navy", id: "smp-dress-navy-s", size: "S", off: 77, measurements: { bust: 43, waist: 35, length: 116 } },
  { from: "smp-tee-grey", id: "smp-tee-grey-l", size: "L", off: 74, measurements: { chest: 61, length: 74, shoulder: 56 } },
];
// Kept from the drawn set: one sold piece, so the sold state has an example.
const KEEP_DRAWN = new Set(["smp-tee-ink"]);
const DRAWN_BRAND = { "smp-tee-ink": "H&M" };

const photoProducts = PHOTO_SAMPLES.map((s, i) => {
  const name = s.id.replace(/^smp-/, "");
  const { flaw, spin: spinName, ...rest } = s;
  const spin = spinName ? Array.from({ length: 8 }, (_, k) => `spin/${spinName}-${k}.webp`) : null;
  for (const f of spin ?? []) if (!existsSync(`public/sample/${f}`)) throw new Error(`missing ${f}: run npm run spin -- --sheet ...`);
  return {
    ...rest, sample: true,
    defects: [{ x: flaw.x, y: flaw.y, r: flaw.r, at: flaw.at, image: 1, note: flaw.note, side: flaw.side, fix: flaw.fix }],
    images: [`photos/${name}-1.webp`, `photos/${name}-2.webp`], spin, aspect: 1.25, labelPhoto: null, status: "available",
    addedAt: new Date(base + 3600_000 - i * 3600_000).toISOString(),
    note: "Sample listing. It shows how a real listing looks.",
  };
});
// The same style in another size, still on the rack.
const SIZE_VARIANTS = [
  { from: "smp-jeans-indigo", id: "smp-jeans-indigo-34", size: "34", off: 78, measurements: { waist: 44, rise: 32, inseam: 81, thigh: 36 } },
];
const sizeProducts = SIZE_VARIANTS.map((v, i) => {
  const parent = photoProducts.find((p) => p.id === v.from);
  if (!parent) throw new Error(`no sample ${v.from}`);
  const { from, ...rest } = v;
  return { ...parent, ...rest, addedAt: new Date(base - 3600_000 * (PHOTO_SAMPLES.length + i)).toISOString() };
});
const soldProducts = SOLD_VARIANTS.map((v, i) => {
  const parent = photoProducts.find((p) => p.id === v.from);
  if (!parent) throw new Error(`no sample ${v.from}`);
  const { from, ...rest } = v;
  return { ...parent, ...rest, status: "sold", addedAt: new Date(base - 86_400_000 * (2 + i)).toISOString() };
});
const drawnProducts = products.filter((p) => KEEP_DRAWN.has(p.id)).map((p) => ({ ...p, brand: DRAWN_BRAND[p.id] ?? p.brand, title: "Boxy T-shirt, black" }));

const path = "src/data/products.json";
const real = existsSync(path) ? JSON.parse(readFileSync(path, "utf8")).filter((p) => !p.sample) : [];
const all = [...photoProducts, ...sizeProducts, ...soldProducts, ...drawnProducts];
writeFileSync(path, JSON.stringify([...all, ...real], null, 2) + "\n");
console.log(`wrote ${all.length} sample pieces (${photoProducts.length} with photos), kept ${real.length} real`);
