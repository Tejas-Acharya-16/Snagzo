import type { Product } from "./products";

/** A plain name for each photo, used for alt text and the gallery. */
export function photoName(p: Product, i: number): string {
  const file = p.images[i];
  if (i === 0) return "Front";
  if (p.defects.some((d) => d.image === i)) return "Close-up of the flaw";
  if (file && file === p.labelPhoto) return "Brand label";
  if (i === 1) return "Back";
  return `Photo ${i + 1}`;
}
