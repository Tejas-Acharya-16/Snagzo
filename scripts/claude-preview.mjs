// Turns preview-out/ (built with SNAGZO_PREVIEW_BASE=/_f/XVERX) into files a Claude artifact can serve.
// The artifact host serves files under /_f/<version>/, and the version changes on every publish,
// so the base path is worked out in the browser (self.__B) instead of being fixed at build time.
// It also refuses names that start with "_", so _next/ becomes nx/.
// Usage: SNAGZO_PREVIEW_BASE=/_f/XVERX npm run preview:static && node scripts/claude-preview.mjs
import { readFileSync, writeFileSync, readdirSync, statSync, renameSync, rmSync, existsSync } from "node:fs";
import { join, relative, dirname, sep } from "node:path";

const OUT = join(process.cwd(), "preview-out");
const P = "/_f/XVERX";
if (!existsSync(join(OUT, "_next"))) throw new Error("run with a fresh preview-out built with SNAGZO_PREVIEW_BASE=" + P);

const walk = (d) => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));

// 1. names the host refuses or the preview does not need
renameSync(join(OUT, "_next"), join(OUT, "nx"));
for (const f of ["_not-found", "_headers", "__next.__PAGE__.txt", "__next._tree.txt"]) rmSync(join(OUT, f), { recursive: true, force: true });
const keepSvg = /^(tee-ink.*|shirt-white|hero-rack)\.svg$/;
for (const n of readdirSync(join(OUT, "sample"))) if (n.endsWith(".svg") && !keepSvg.test(n)) rmSync(join(OUT, "sample", n));

// runs first on every page: the base path, and page data (.txt) fetched later gets the same base
const HEAD = `<script>self.__B=(location.pathname.match(/^\\/_f\\/[^/]+/)||[""])[0];(function(f){self.fetch=function(i,o){return f.call(this,i,o).then(function(r){try{var u=new URL(r.url||(typeof i=="string"?i:i.url),location.href);if(u.origin!==location.origin||!/\\.txt$/.test(u.pathname))return r;return r.text().then(function(t){var n=new Response(t.split("${P}").join(self.__B),{status:r.status,statusText:r.statusText,headers:r.headers});Object.defineProperty(n,"url",{value:r.url});return n})}catch(e){return r}})}})(self.fetch);</script>`;
const SEARCH = `<meta name="claude:search" content="A preview of the Snagzo online store: branded clothes for men and women at factory-second prices, each with one small flaw shown up close. Browse pieces, check delivery by pincode, save pieces and add them to the bag; payments are not on yet. Dark ink and lime green shop design, like a fashion e-commerce site."/>`;

const assetRoots = /(?<=["'`(])\/(sample|look|fonts|products)\//g;
let left = 0;
for (const file of walk(OUT)) {
  const ext = file.split(".").pop();
  if (!["html", "txt", "js", "css"].includes(ext)) continue;
  let s = readFileSync(file, "utf8");
  s = s.split(`${P}/_next/`).join(`${P}/nx/`);
  if (ext === "css") {
    // CSS urls resolve against the CSS file itself
    const up = relative(dirname(file), OUT).split(sep).join("/");
    s = s.replace(/url\((["']?)\/(fonts|sample|look)\//g, (_, q, d) => `url(${q}${up}/${d}/`);
    writeFileSync(file, s);
    continue;
  }
  s = s.replace(assetRoots, `${P}/$1/`);
  if (ext === "js") {
    s = s.replace(/"\/_f\/XVERX([^"\\]*)"/g, '(self.__B+"$1")').replace(/'\/_f\/XVERX([^'\\]*)'/g, "(self.__B+'$1')").replace(/`\/_f\/XVERX/g, "`${self.__B}");
  } else if (ext === "html") {
    // inline page data: the base goes into the JS string at run time
    s = s.replace(/<script>(self\.__next_f[\s\S]*?)<\/script>/g, (_, body) => `<script>${body.split(P).join('"+self.__B+"')}</script>`);
    // scripts and stylesheets: written with the real base, because the chunk loader matches them by their exact src
    s = s.replace(/<script src="\/_f\/XVERX(\/nx\/[^"]+)"([^>]*)><\/script>/g, (_, src, rest) => `<script>document.write('<script src="'+self.__B+'${src}"${rest}><\\/script>')</script>`);
    s = s.replace(/<link rel="stylesheet" href="\/_f\/XVERX(\/nx\/[^"]+)"([^>]*?)\/?>/g, (_, href, rest) => `<script>document.write('<link rel="stylesheet" href="'+self.__B+'${href}"${rest}/>')</script>`);
    // tags: relative to this page's folder
    const depth = relative(OUT, dirname(file)).split(sep).filter(Boolean).length;
    const rel = depth ? "../".repeat(depth) : "./";
    s = s.split(`${P}/`).join(rel).split(`${P}"`).join(`${rel}"`);
    s = s.replace("<head>", "<head>" + HEAD);
    if (depth === 0 && file.endsWith(`${sep}index.html`)) s = s.replace("</title>", "</title>" + SEARCH);
  }
  if (ext !== "txt" && s.replace(HEAD, "").includes(P)) left++;
  writeFileSync(file, s);
}
if (left) throw new Error(`${left} files still hold the placeholder base`);
console.log(`ready for a Claude artifact: ${walk(OUT).length} files in ${OUT}`);
