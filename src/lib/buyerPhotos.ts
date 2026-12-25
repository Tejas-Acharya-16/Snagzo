import raw from "@/data/customer-photos.json";
import { z } from "zod";
import { sizesOf, type Product } from "./products";

const BuyerPhoto = z.object({
  /** the piece the buyer bought; the photo shows on every size of the same model */
  piece: z.string().regex(/^[a-z0-9-]{3,32}$/),
  /** file name inside /public/customers/ */
  file: z.string().regex(/^[a-z0-9-]+\.(webp|jpg|jpeg|png)$/),
  /** first name as the buyer gave it */
  name: z.string().min(1).max(40),
  city: z.string().min(1).max(40).optional(),
  date: z.string(),
  /** only true when the buyer agreed to have the photo on the site */
  consented: z.literal(true),
});
export type BuyerPhoto = z.infer<typeof BuyerPhoto>;

export const BUYER_PHOTOS: BuyerPhoto[] = z.array(BuyerPhoto).parse(raw);

/** Real buyers' photos for this model (any of its sizes), newest first. */
export function buyerPhotosFor(p: Product, list: BuyerPhoto[] = BUYER_PHOTOS): BuyerPhoto[] {
  const ids = new Set(sizesOf(p).map((x) => x.id));
  return list.filter((x) => ids.has(x.piece)).sort((a, b) => b.date.localeCompare(a.date));
}
