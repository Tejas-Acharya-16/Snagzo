/**
 * Lifestyle pictures for banners and tiles: made-up models wearing unbranded clothes.
 * They are never used as product photos: a real listing shows the real piece and its flaw.
 */
export type LookName = "hero" | "men" | "women" | "quality";

export const LOOK_ALT: Record<LookName, string> = {
  hero: "Two friends in their late twenties walking and laughing on a Bengaluru street at sunset, one in an oversized black bomber jacket and baggy light jeans, one in an oversized olive utility jacket and wide-leg dark jeans",
  men: "A man in his late twenties in an oversized tan suede bomber jacket, black tee and baggy charcoal cargo pants",
  women: "A woman in her late twenties in an oversized cropped denim jacket, white top and baggy wide-leg jeans by a cafe wall",
  quality: "Hands checking the seam of a light-blue shirt next to a measuring tape",
};

/** Files in public/look, listed by next.config.mjs at build time (the Worker that serves the site has no file system). */
const FILES = (process.env.SNAGZO_LOOKS ?? "").split(",").filter(Boolean);

export function look(name: LookName): string | null {
  for (const ext of ["webp", "jpg", "png"]) {
    if (FILES.includes(`${name}.${ext}`)) return `/look/${name}.${ext}`;
  }
  return null;
}
