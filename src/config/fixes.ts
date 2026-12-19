/**
 * "Fix it before we ship": the buyer can pay to have the flaw repaired or cleaned before dispatch.
 *
 * DRAFT prices for the owner to approve. How they were set: a local tailor or spot cleaner's
 * charge for the job (owner to confirm), plus handling, checking, and before/after photos,
 * kept low enough that a fixed piece is still far cheaper than the tag price. Prices end in 9 like the rest of the shop.
 *
 * Only list a fix the owner can actually do well. Fading, dye runs and bleach marks are in the
 * fabric itself and cannot be fixed, so they have no fix.
 */
export type FixKind = "thread" | "snag" | "stitch" | "button" | "darn" | "clean";

export type Fix = {
  /** what we do, as the buyer reads it */
  label: string;
  price: number;
  /** what the buyer should expect afterwards, honestly */
  expect: string;
  /** false when the result can vary (cleaning): the fee is refunded if it does not help */
  sure: boolean;
};

export const FIXES: Record<FixKind, Fix> = {
  thread: { label: "Trim and secure the loose thread", price: 29, expect: "Done neatly. Nothing left to see.", sure: true },
  snag: { label: "Ease the snag back into the fabric", price: 49, expect: "Usually close to invisible. A faint line can remain up close.", sure: true },
  stitch: { label: "Re-stitch the open seam with matching thread", price: 79, expect: "Strong and neat, like the original stitching.", sure: true },
  button: { label: "Sew on a matching button", price: 49, expect: "The closest match we have, sewn on firmly.", sure: true },
  darn: { label: "Darn the hole with matching thread", price: 149, expect: "Closed and strong. The repair can be seen up close.", sure: true },
  clean: { label: "Professional spot cleaning", price: 149, expect: "Many stains fade or go. Some do not. If it does not get better, we refund the fee.", sure: false },
};

export const FIX_KINDS = Object.keys(FIXES) as FixKind[];


/** Master switch: turn off if the owner cannot take fix orders for a while. */
export const FIXES_ON = true;
