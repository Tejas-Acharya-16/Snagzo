// Builds a static copy of the site to show people: `npm run preview:static`.
// It works on a copy, without the API routes, so the real project is never changed.
// Output: preview-out/ (plain files; open with any static file server).
import { cpSync, existsSync, mkdtempSync, rmSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = process.cwd();
const work = mkdtempSync(join(tmpdir(), "snagzo-preview-"));
const skip = new Set(["node_modules", ".git", "preview-out", "tests", "e2e", "supabase", "test-results", "shots", "playwright-report", ".open-next", ".wrangler"]);

for (const name of readdirSync(root)) {
  if (skip.has(name) || name.startsWith(".next")) continue;
  cpSync(join(root, name), join(work, name), { recursive: true });
}
// hard links: fast, and real files (the bundler refuses symlinked node_modules)
execFileSync("cp", ["-al", join(root, "node_modules"), join(work, "node_modules")]);
// no server parts: API routes, and robots/sitemap (a preview is not for search engines)
for (const f of ["src/app/api", "src/app/robots.ts", "src/app/sitemap.ts"]) rmSync(join(work, f), { recursive: true, force: true });

try {
  execFileSync("npx", ["next", "build"], {
    cwd: work,
    stdio: "inherit",
    env: { ...process.env, NEXT_PUBLIC_SNAGZO_PREVIEW: "1", NEXT_PUBLIC_SNAGZO_TEST: "", NEXT_TELEMETRY_DISABLED: "1" },
  });
  const out = join(root, "preview-out");
  rmSync(out, { recursive: true, force: true });
  if (!existsSync(join(work, "out"))) throw new Error("next build made no out/ folder");
  cpSync(join(work, "out"), out, { recursive: true });
  console.log(`\nPreview ready in ${out}`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
