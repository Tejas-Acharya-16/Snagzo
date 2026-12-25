// Rebuilds public/og.png, the 1200x630 card that WhatsApp, Instagram, X and others show when someone shares a
// Snagzo link. Uses the site's own fonts and colours. Every line on it must stay true for every listing:
// no "up to X% off" (a listing may have no tag price), no delivery times, no prices.
//   CHROME_PATH=/path/to/chromium node scripts/make-og.mjs
import { chromium } from "playwright";
import { readFileSync } from "node:fs";

// inlined: a page made with setContent cannot load file:// fonts
const font = (f) => `data:font/woff2;base64,${readFileSync(`public/fonts/${f}`).toString("base64")}`;
const html = `<!doctype html><html><head><style>
@font-face { font-family: A; src: url("${font("archivo-latin.woff2")}"); font-weight: 600 900; font-stretch: 62% 100%; }
@font-face { font-family: I; src: url("${font("instrument-latin.woff2")}"); font-weight: 400 700; }
html, body { margin: 0; width: 1200px; height: 630px; background: #0D100E; overflow: hidden; }
.card { position: relative; box-sizing: border-box; width: 1200px; height: 630px; padding: 64px 72px; color: #F3F4EF; }
.brand { display: flex; align-items: center; gap: 18px; }
.brand span { font: 800 46px/1 A; font-stretch: 75%; letter-spacing: -0.01em; }
h1 { margin: 40px 0 0; font: 800 118px/0.97 A; font-stretch: 72%; letter-spacing: -0.005em; max-width: 820px; }
p { position: absolute; left: 72px; bottom: 58px; margin: 0; font: 500 30px/1.3 I; color: #C8F135; }
.z { position: absolute; right: 72px; top: 176px; }
</style></head><body><div class="card">
<div class="brand"><svg width="64" height="64" viewBox="0 0 48 48"><rect x="1" y="1" width="46" height="46" rx="11" fill="#0D100E" stroke="#C8F135" stroke-width="1.5"/><path d="M13 14H35L13 34H35" fill="none" stroke="#C8F135" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="1 7.5"/></svg><span>snagzo</span></div>
<h1>Branded clothes with one honest flaw.</h1>
<p>Original brands at factory-second prices. Every flaw photographed up close.</p>
<svg class="z" width="210" height="190" viewBox="0 0 210 190"><path d="M14 14H190L20 176H196" fill="none" stroke="#C8F135" stroke-opacity="0.55" stroke-width="20" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="20 32"/></svg>
</div></body></html>`;

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.setContent(html, { waitUntil: "load" });
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: "public/og.png", type: "png" });
await browser.close();
console.log("wrote public/og.png");
