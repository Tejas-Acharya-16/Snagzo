import { afterEach, describe, expect, it, vi } from "vitest";

// The live site runs on Cloudflare Workers, which has no file system, so banner pictures are listed at
// build time (next.config.mjs sets SNAGZO_LOOKS) instead of being looked up while a page renders.
describe("look()", () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

  it("finds a picture the build listed", async () => {
    vi.stubEnv("SNAGZO_LOOKS", "hero.webp,men.jpg");
    const { look } = await import("@/lib/looks");
    expect(look("hero")).toBe("/look/hero.webp?v=2");
    expect(look("men")).toBe("/look/men.jpg?v=2");
    expect(look("women")).toBeNull();
  });

  it("falls back to no picture when the build listed none", async () => {
    vi.stubEnv("SNAGZO_LOOKS", "");
    const { look } = await import("@/lib/looks");
    expect(look("hero")).toBeNull();
  });
});
