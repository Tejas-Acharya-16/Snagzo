import "server-only";
import { testMode } from "@/config/site";

/**
 * Where listings are saved. The shop's pages are built ahead of time from src/data/products.json, so the admin page
 * saves a change the same way a developer would: one commit to the repository with the new products.json and any new
 * photos. Cloudflare Workers Builds then rebuilds and deploys the site (about two minutes). If that build fails, the
 * old site stays up. Git keeps the full history, so any change can be undone.
 *
 * Needs a fine-grained GitHub token for this one repository with "Contents: read and write" (secret GITHUB_TOKEN).
 */

export const PRODUCTS_PATH = "src/data/products.json";

export type NewFile = { path: string; base64: string };
export type Catalogue = { products: unknown[]; version: string };

export class CatalogueError extends Error {
  constructor(public kind: "not-set-up" | "busy" | "upstream", message: string) { super(message); }
}

export interface CatalogueRepo {
  read(): Promise<Catalogue>;
  /** edit runs on the newest catalogue; if someone else saved in between, it runs again on theirs */
  save(message: string, edit: (products: unknown[]) => unknown[], files: NewFile[]): Promise<{ commit: string }>;
}

export function formatProducts(products: unknown[]): string {
  return JSON.stringify(products, null, 2) + "\n";
}

const toBase64 = (s: string) => Buffer.from(s, "utf8").toString("base64");

export class GitHubCatalogue implements CatalogueRepo {
  constructor(
    private token: string,
    private repo: string,
    private branch: string,
    private fetchFn: typeof fetch = fetch,
  ) {}

  private async gh<T>(path: string, init: RequestInit = {}): Promise<{ status: number; body: T }> {
    const fetchFn = this.fetchFn; // plain call: Workers refuse fetch with another `this` (Illegal invocation)
    const res = await fetchFn(`https://api.github.com/repos/${this.repo}/${path}`, {
      ...init,
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${this.token}`,
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "snagzo-admin",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
      },
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
    const text = await res.text();
    return { status: res.status, body: (text ? JSON.parse(text) : null) as T };
  }

  private must<T>(r: { status: number; body: T }, what: string): T {
    if (r.status === 401 || r.status === 403 || r.status === 404) {
      throw new CatalogueError("not-set-up", `GitHub refused ${what} (${r.status}). Check the GITHUB_TOKEN secret.`);
    }
    if (r.status >= 300) throw new CatalogueError("upstream", `GitHub ${what} failed (${r.status})`);
    return r.body;
  }

  async read(): Promise<Catalogue> {
    const head = this.must(await this.gh<{ object: { sha: string } }>(`git/ref/heads/${this.branch}`), "reading the branch");
    const file = this.must(
      await this.gh<{ content: string; encoding: string }>(`contents/${PRODUCTS_PATH}?ref=${head.object.sha}`),
      "reading products.json",
    );
    const text = Buffer.from(file.content, "base64").toString("utf8");
    return { products: JSON.parse(text) as unknown[], version: head.object.sha };
  }

  async save(message: string, edit: (products: unknown[]) => unknown[], files: NewFile[]) {
    // Photos first: their blobs do not depend on the branch, so a retry reuses them.
    const blobs: { path: string; sha: string }[] = [];
    for (const f of files) {
      const b = this.must(
        await this.gh<{ sha: string }>("git/blobs", { method: "POST", body: JSON.stringify({ content: f.base64, encoding: "base64" }) }),
        "uploading a photo",
      );
      blobs.push({ path: f.path, sha: b.sha });
    }
    for (let attempt = 0; attempt < 3; attempt++) {
      const { products, version } = await this.read();
      const next = edit(products);
      const commit = this.must(await this.gh<{ tree: { sha: string } }>(`git/commits/${version}`), "reading the last commit");
      const tree = this.must(
        await this.gh<{ sha: string }>("git/trees", {
          method: "POST",
          body: JSON.stringify({
            base_tree: commit.tree.sha,
            tree: [
              ...blobs.map((b) => ({ path: b.path, mode: "100644", type: "blob", sha: b.sha })),
              { path: PRODUCTS_PATH, mode: "100644", type: "blob", content: formatProducts(next) },
            ],
          }),
        }),
        "building the change",
      );
      const made = this.must(
        await this.gh<{ sha: string }>("git/commits", {
          method: "POST",
          body: JSON.stringify({ message, tree: tree.sha, parents: [version] }),
        }),
        "making the commit",
      );
      // Fast-forward only: if someone pushed in between, start again on top of their change.
      const moved = await this.gh<unknown>(`git/refs/heads/${this.branch}`, {
        method: "PATCH",
        body: JSON.stringify({ sha: made.sha, force: false }),
      });
      if (moved.status === 200) return { commit: made.sha };
      if (moved.status !== 422 && moved.status !== 409) this.must(moved, "saving the change");
    }
    throw new CatalogueError("busy", "The catalogue changed three times while saving. Try again.");
  }
}

/** Test mode: the catalogue the site was built with, kept in memory. Nothing is committed anywhere. */
export class MemoryCatalogue implements CatalogueRepo {
  commits: { message: string; files: string[] }[] = [];
  constructor(private products: unknown[]) {}
  async read() { return { products: structuredClone(this.products), version: `mem-${this.commits.length}` }; }
  async save(message: string, edit: (products: unknown[]) => unknown[], files: NewFile[]) {
    this.products = edit(structuredClone(this.products));
    this.commits.push({ message, files: files.map((f) => f.path) });
    return { commit: `mem-${this.commits.length}` };
  }
}

declare global {
  var __snagzoCatalogue: CatalogueRepo | undefined;
}

export function catalogueRepo(seed: () => unknown[]): CatalogueRepo | null {
  if (globalThis.__snagzoCatalogue) return globalThis.__snagzoCatalogue;
  const token = process.env.GITHUB_TOKEN;
  // test mode never commits anywhere, even when a token happens to be in the environment
  if (testMode) {
    globalThis.__snagzoCatalogue = new MemoryCatalogue(seed());
  } else if (token) {
    globalThis.__snagzoCatalogue = new GitHubCatalogue(
      token,
      process.env.GITHUB_REPO || "Tejas-Acharya-16/snagzo",
      process.env.GITHUB_BRANCH || "main",
    );
  } else if (process.env.NODE_ENV === "development") {
    globalThis.__snagzoCatalogue = new MemoryCatalogue(seed());
  }
  return globalThis.__snagzoCatalogue ?? null;
}

export { toBase64 };
