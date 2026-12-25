import { existsSync, statSync } from "node:fs";
import { allProducts } from "../src/lib/products";
import { listingProblems, type FileLookup } from "../src/lib/listingRules";
import { BUYER_PHOTOS } from "../src/lib/buyerPhotos";

// Run with: npm run validate
// Fails (exit 1) on anything that would put a wrong or unsafe listing on the site.
let problems = 0;
const fail = (id: string, msg: string) => {
  problems++;
  console.error(`  FAIL ${id}: ${msg}`);
};

const ids = new Set<string>();
const onDisk: FileLookup = (path) => (existsSync(path) ? statSync(path).size : null);
for (const p of allProducts()) {
  if (ids.has(p.id)) fail(p.id, "duplicate id");
  ids.add(p.id);
  for (const msg of listingProblems(p, onDisk)) fail(p.id, msg);
}
for (const b of BUYER_PHOTOS) {
  if (!ids.has(b.piece)) fail(b.file, `buyer photo for unknown piece ${b.piece}`);
  if (!existsSync(`public/customers/${b.file}`)) fail(b.file, "buyer photo file missing in public/customers");
}
console.log(problems === 0 ? `ok: ${ids.size} products valid` : `${problems} problem(s)`);
process.exit(problems === 0 ? 0 : 1);
