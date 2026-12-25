import { afterEach, describe, expect, it, vi } from "vitest";

// The live site runs on Cloudflare Workers, which has no file system, so banner pictures are listed at
// build time (next.config.mjs sets SNAGZO_LOOKS) instead of being looked up while a page renders.
describe("look()", () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

  it("finds a picture the build listed", async () => {
    vi.stubEnv("SNAGZO_LOOKS", "hero.webp,men.jpg");
    const { look } = await import("@/lib/looks");
    expect(look("hero")).toBe("/look/hero.webp");
    expect(look("men")).toBe("/look/men.jpg");
    expect(look("women")).toBeNull();
  });

  it("falls back to no picture when the build listed none", async () => {
    vi.stubEnv("SNAGZO_LOOKS", "");
    const { look } = await import("@/lib/looks");
    expect(look("hero")).toBeNull();
  });

  it("offers the 800 px copy to phones only when the build listed it", async () => {
    vi.stubEnv("SNAGZO_LOOKS", "hero.webp,hero-800.webp,men.webp");
    const { lookSrcSet, look } = await import("@/lib/looks");
    expect(look("hero")).toBe("/look/hero.webp"); // the small copy never replaces the main file
    expect(lookSrcSet("hero", 1024)).toBe("/look/hero-800.webp 800w, /look/hero.webp 1024w");
    expect(lookSrcSet("men", 960)).toBeUndefined();
    expect(lookSrcSet("women", 960)).toBeUndefined();
  });
});
