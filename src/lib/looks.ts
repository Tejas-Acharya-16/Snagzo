import { existsSync } from "node:fs";
import path from "node:path";

/**
 * Lifestyle pictures for banners and tiles: made-up models wearing unbranded clothes.
 * They are never used as product photos: a real listing shows the real piece and its flaw.
 */
export type LookName = "hero" | "men" | "women" | "quality";

export const LOOK_ALT: Record<LookName, string> = {
  hero: "Two college friends walking and laughing on a Bengaluru street, one in a black bomber jacket and baggy jeans, one in a white off-shoulder crop top and wide-leg jeans",
  men: "A young man in a black bomber jacket, white T-shirt and light-wash baggy jeans",
  women: "A woman in a pink puff-sleeve top and light-blue jeans by a cafe wall",
  quality: "Hands checking the seam of a light-blue shirt next to a measuring tape",
};

export function look(name: LookName): string | null {
  for (const ext of ["webp", "jpg", "png"]) {
    if (existsSync(path.join(process.cwd(), "public", "look", `${name}.${ext}`))) return `/look/${name}.${ext}`;
  }
  return null;
}
