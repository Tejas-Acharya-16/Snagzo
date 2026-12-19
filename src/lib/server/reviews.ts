import "server-only";
import { z } from "zod";
import { PLACED_STATUSES, type Store } from "./store";

/**
 * A review sent from the order page. Only the buyer of a confirmed order can send one, one per piece.
 * Nothing shows on the site until the owner approves it (see src/data/REVIEWS_HOWTO.md).
 */
export const ReviewIn = z.object({
  orderId: z.string().regex(/^SZ[A-Z0-9x]{8,20}$/i),
  phoneLast4: z.string().regex(/^\d{4}$/, "Enter the last 4 digits of your phone number."),
  pieceId: z.string().regex(/^[a-z0-9-]{3,32}$/),
  name: z.string().trim().min(1, "Enter the name to show.").max(40),
  rating: z.number().int().min(1, "Pick a rating.").max(5),
  text: z
    .string()
    .trim()
    .min(10, "Write at least 10 characters.")
    .max(400)
    .refine((t) => !/https?:\/\/|www\./i.test(t), "Leave out links."),
  consent: z.literal(true, { error: "Tick the box so we can show your review." }),
});
export type ReviewInput = z.infer<typeof ReviewIn>;

export type ReviewResult = { ok: true } | { ok: false; status: number; error: string };

/** A buyer can review once the order is confirmed; the owner checks delivery before approving. */
const REVIEWABLE = PLACED_STATUSES;

export async function submitReview(store: Store, input: ReviewInput, now = new Date()): Promise<ReviewResult> {
  const o = await store.getOrder(input.orderId);
  // one answer for a wrong order number and a wrong phone, so neither can be guessed one at a time
  if (!o || !o.phone.endsWith(input.phoneLast4)) return { ok: false, status: 404, error: "That order number and phone number don't match." };
  if (!REVIEWABLE.has(o.status)) return { ok: false, status: 409, error: "You can review a piece once your order is confirmed." };
  const item = o.items.find((i) => i.id === input.pieceId);
  if (!item) return { ok: false, status: 400, error: "That piece is not in this order." };
  const saved = await store.addReview({
    orderId: o.id,
    pieceId: item.id,
    piece: `${item.brand} ${item.title}`,
    name: input.name,
    rating: input.rating,
    text: input.text,
    createdAt: now.toISOString(),
  });
  if (saved === "duplicate") return { ok: false, status: 409, error: "You have already reviewed this piece. Thank you." };
  return { ok: true };
}
