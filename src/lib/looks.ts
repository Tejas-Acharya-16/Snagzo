/**
 * Lifestyle pictures for banners and tiles: made-up models wearing unbranded clothes.
 * They are never used as product photos: a real listing shows the real piece and its flaw.
 */
export type LookName = "hero" | "men" | "women" | "quality";

export const LOOK_ALT: Record<LookName, string> = {
  hero: "Two friends walking and laughing on a Bengaluru street, one in a black bomber jacket and light-wash jeans, one in a white off-shoulder crop top and wide-leg jeans",
  men: "A man in a black bomber jacket, white T-shirt and light-wash jeans",
  women: "A woman in a pink puff-sleeve top and light-blue jeans by a cafe wall",
  quality: "Hands checking the seam of a light-blue shirt next to a measuring tape",
};

/** Raise this when a picture in public/look changes: browsers keep the old file for 7 days. */
const VERSION = 2;

/** Files in public/look, listed by next.config.mjs at build time (the Worker that serves the site has no file system). */
const FILES = (process.env.SNAGZO_LOOKS ?? "").split(",").filter(Boolean);

export function look(name: LookName): string | null {
  for (const ext of ["webp", "jpg", "png"]) {
    if (FILES.includes(`${name}.${ext}`)) return `/look/${name}.${ext}?v=${VERSION}`;
  }
  return null;
}
